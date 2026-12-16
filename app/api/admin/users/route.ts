import { desc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeAdmin } from "@/lib/admin";
import { getDatabase } from "@/lib/db";
import {
  adminActivityLogs,
  brandProfiles,
  creatorProfiles,
  socialAccounts,
  user,
} from "@/lib/db/schema";

const userActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_status"),
    userId: z.string().min(1),
    status: z.enum(["active", "suspended"]),
  }),
]);

export async function GET(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  const rawOffset = new URL(request.url).searchParams.get("offset") ?? "0";
  const offset = Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100_000) {
    return NextResponse.json({ error: "User list offset is invalid." }, { status: 400 });
  }

  const db = getDatabase();
  const [accounts, activity] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        role: user.role,
        accountType: user.accountType,
        status: user.status,
        createdAt: user.createdAt,
        creatorProfileId: creatorProfiles.id,
        creatorUsername: creatorProfiles.username,
        creatorName: creatorProfiles.displayName,
        creatorLocation: creatorProfiles.location,
        creatorCategory: creatorProfiles.contentCategory,
        creatorBio: creatorProfiles.bio,
        creatorPublic: creatorProfiles.isPublic,
        advertiserProfileId: brandProfiles.id,
        companyName: brandProfiles.companyName,
        advertiserLocation: brandProfiles.location,
        industry: brandProfiles.industry,
      })
      .from(user)
      .leftJoin(creatorProfiles, eq(creatorProfiles.userId, user.id))
      .leftJoin(brandProfiles, eq(brandProfiles.userId, user.id))
      .orderBy(desc(user.createdAt), desc(user.id))
      .limit(101)
      .offset(offset),
    db
      .select({
        id: adminActivityLogs.id,
        actorEmail: adminActivityLogs.actorEmail,
        targetUserEmail: adminActivityLogs.targetUserEmail,
        action: adminActivityLogs.action,
        details: adminActivityLogs.details,
        createdAt: adminActivityLogs.createdAt,
      })
      .from(adminActivityLogs)
      .orderBy(desc(adminActivityLogs.createdAt))
      .limit(100),
  ]);
  const hasMore = accounts.length > 100;
  const pageAccounts = accounts.slice(0, 100);
  const creatorIds = pageAccounts.flatMap((account) => account.creatorProfileId ? [account.creatorProfileId] : []);
  const socials = creatorIds.length
    ? await db
        .select({
          creatorProfileId: socialAccounts.creatorProfileId,
          platform: socialAccounts.platform,
          handle: socialAccounts.handle,
          profileUrl: socialAccounts.profileUrl,
          isVisible: socialAccounts.isVisible,
        })
        .from(socialAccounts)
        .where(inArray(socialAccounts.creatorProfileId, creatorIds))
    : [];
  const socialsByCreator = new Map<string, typeof socials>();
  for (const social of socials) {
    const existing = socialsByCreator.get(social.creatorProfileId) ?? [];
    existing.push(social);
    socialsByCreator.set(social.creatorProfileId, existing);
  }

  return NextResponse.json({
    users: pageAccounts.map((account) => ({
      ...account,
      socialAccounts: account.creatorProfileId ? socialsByCreator.get(account.creatorProfileId) ?? [] : [],
    })),
    activity,
    hasMore,
    nextOffset: offset + pageAccounts.length,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = userActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "The requested account change is invalid." }, { status: 400 });
  }

  const db = getDatabase();
  const [target] = await db
    .select({
      id: user.id,
      role: user.role,
    })
    .from(user)
    .where(eq(user.id, parsed.data.userId))
    .limit(1);
  if (!target) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  if (parsed.data.action === "set_status") {
    if (target.role !== "USER" || target.id === authorization.session.user.id) {
      return NextResponse.json({ error: "Administrator accounts cannot be changed here." }, { status: 403 });
    }

    const updated = await db.execute(sql<{ id: string }>`
      WITH updated_user AS (
        UPDATE "user"
        SET status = ${parsed.data.status}, "updatedAt" = now()
        WHERE id = ${target.id} AND role = 'USER'
        RETURNING id, email
      ),
      revoked_sessions AS (
        DELETE FROM "session"
        WHERE "userId" = (SELECT id FROM updated_user)
          AND ${parsed.data.status} = 'suspended'
        RETURNING id
      ),
      inserted_activity AS (
        INSERT INTO admin_activity_logs (
          actor_user_id,
          actor_email,
          target_user_id,
          target_user_email,
          action,
          details
        )
        SELECT
          ${authorization.session.user.id},
          ${authorization.session.user.email},
          id,
          email,
          ${parsed.data.status === "active" ? "user_activated" : "user_suspended"},
          jsonb_build_object('status', ${parsed.data.status})
        FROM updated_user
        RETURNING id
      )
      SELECT id FROM updated_user
    `);
    if (!updated.rows[0]) {
      return NextResponse.json({ error: "The account status could not be changed." }, { status: 409 });
    }
    return NextResponse.json({ updated: true });
  }
}
