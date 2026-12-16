import { and, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  conversations,
  creatorProfiles,
  messages,
  unlockedCreatorProfiles,
} from "@/lib/db/schema";
import { getActiveSubscriptionForBrand } from "@/lib/subscriptions";

const startConversationSchema = z.object({
  creatorUsername: z.string().trim().min(3).max(40).transform((username) => username.toLowerCase()),
});

export async function GET(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to view your messages." }, { status: 401 });
  }

  const db = getDatabase();
  if (session.user.role === "brand") {
    const items = await db
      .select({
        id: conversations.id,
        participantName: creatorProfiles.displayName,
        creatorUsername: creatorProfiles.username,
        updatedAt: conversations.updatedAt,
        lastMessage: sql<string | null>`(
          select ${messages.body}
          from ${messages}
          where ${messages.conversationId} = ${conversations.id}
          order by ${messages.createdAt} desc
          limit 1
        )`,
      })
      .from(conversations)
      .innerJoin(brandProfiles, eq(brandProfiles.id, conversations.brandProfileId))
      .innerJoin(creatorProfiles, eq(creatorProfiles.id, conversations.creatorProfileId))
      .where(eq(brandProfiles.userId, session.user.id))
      .orderBy(desc(conversations.updatedAt));

    return NextResponse.json({ conversations: items });
  }

  if (session.user.role === "influencer") {
    const items = await db
      .select({
        id: conversations.id,
        participantName: brandProfiles.companyName,
        creatorUsername: creatorProfiles.username,
        updatedAt: conversations.updatedAt,
        lastMessage: sql<string | null>`(
          select ${messages.body}
          from ${messages}
          where ${messages.conversationId} = ${conversations.id}
          order by ${messages.createdAt} desc
          limit 1
        )`,
      })
      .from(conversations)
      .innerJoin(creatorProfiles, eq(creatorProfiles.id, conversations.creatorProfileId))
      .innerJoin(brandProfiles, eq(brandProfiles.id, conversations.brandProfileId))
      .where(eq(creatorProfiles.userId, session.user.id))
      .orderBy(desc(conversations.updatedAt));

    return NextResponse.json({ conversations: items });
  }

  return NextResponse.json({ error: "This account cannot access messages." }, { status: 403 });
}

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in as a hiring team to contact a creator." }, { status: 401 });
  }
  if (session.user.role !== "brand") {
    return NextResponse.json({ error: "Only hiring team accounts can start a conversation." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = startConversationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Creator details are invalid." }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const [[brandProfile], [creatorProfile]] = await Promise.all([
      db.select({ id: brandProfiles.id }).from(brandProfiles).where(eq(brandProfiles.userId, session.user.id)).limit(1),
      db.select({ id: creatorProfiles.id }).from(creatorProfiles).where(and(
        sql`lower(${creatorProfiles.username}) = ${parsed.data.creatorUsername}`,
        eq(creatorProfiles.isPublic, true),
      )).limit(1),
    ]);

    if (!brandProfile) {
      return NextResponse.json({ error: "Complete your hiring profile before starting a conversation." }, { status: 409 });
    }
    if (!creatorProfile) {
      return NextResponse.json({ error: "This creator profile is not available for messaging yet." }, { status: 404 });
    }

    const activeSubscription = await getActiveSubscriptionForBrand(brandProfile.id);
    if (!activeSubscription) {
      return NextResponse.json({ error: "Purchase or renew a package before contacting creators." }, { status: 402 });
    }
    const [unlock] = await db
      .select({ id: unlockedCreatorProfiles.id })
      .from(unlockedCreatorProfiles)
      .where(and(
        eq(unlockedCreatorProfiles.brandProfileId, brandProfile.id),
        eq(unlockedCreatorProfiles.creatorProfileId, creatorProfile.id),
      ))
      .limit(1);
    if (!unlock) {
      return NextResponse.json({ error: "Unlock this creator profile before starting a conversation." }, { status: 402 });
    }

    await db.insert(conversations).values({
      creatorProfileId: creatorProfile.id,
      brandProfileId: brandProfile.id,
    }).onConflictDoNothing({
      target: [conversations.creatorProfileId, conversations.brandProfileId],
    });

    const [conversation] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(
        eq(conversations.creatorProfileId, creatorProfile.id),
        eq(conversations.brandProfileId, brandProfile.id),
      ))
      .limit(1);

    if (!conversation) {
      throw new Error("Conversation could not be created.");
    }

    return NextResponse.json({ conversationId: conversation.id }, { status: 201 });
  } catch (error) {
    console.error("Failed to start creator conversation.", error);
    return NextResponse.json({ error: "Unable to start a conversation right now." }, { status: 500 });
  }
}
