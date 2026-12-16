import { and, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getEligibleCreatorProfiles } from "@/lib/creator-access";
import { selectFreeCreatorProfileIds } from "@/lib/creator-access-rules";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  brandSubscriptions,
  subscriptionProfileUnlocks,
  unlockedCreatorProfiles,
} from "@/lib/db/schema";

const unlockSchema = z.object({ creatorProfileId: z.string().uuid() });

type UnlockAttempt =
  | { status: "inactive" }
  | { status: "limit" }
  | { status: "already-unlocked" }
  | { status: "unlocked"; previouslySaved: boolean };

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in as a hiring team to unlock creator profiles." }, { status: 401 });
  }
  if (session.user.role !== "USER" || session.user.accountType !== "ADVERTISER") {
    return NextResponse.json({ error: "Only hiring team accounts can unlock creator profiles." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = unlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a valid creator profile." }, { status: 400 });
  }

  const db = getDatabase();
  const [brandProfile] = await db
    .select({ id: brandProfiles.id })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!brandProfile) {
    return NextResponse.json({ error: "Complete your hiring profile before unlocking creators." }, { status: 409 });
  }
  const eligibleCreators = await getEligibleCreatorProfiles();
  const creator = eligibleCreators.find((profile) => profile.id === parsed.data.creatorProfileId);
  if (!creator) {
    return NextResponse.json({ error: "This creator profile is not available." }, { status: 404 });
  }
  if (selectFreeCreatorProfileIds(eligibleCreators).has(parsed.data.creatorProfileId)) {
    return NextResponse.json(
      { error: "This profile is already included in your free creator access and does not use a package unlock." },
      { status: 409 },
    );
  }

  let attempt: UnlockAttempt;
  try {
    attempt = await db.transaction(async (tx): Promise<UnlockAttempt> => {
      const [subscription] = await tx
        .select({
          id: brandSubscriptions.id,
          profileLimit: brandSubscriptions.profileLimit,
          unlockedProfileCount: brandSubscriptions.unlockedProfileCount,
          expiresAt: brandSubscriptions.expiresAt,
        })
        .from(brandSubscriptions)
        .where(and(
          eq(brandSubscriptions.brandProfileId, brandProfile.id),
          eq(brandSubscriptions.status, "active"),
          sql`${brandSubscriptions.expiresAt} > now()`,
        ))
        .orderBy(desc(brandSubscriptions.expiresAt))
        .limit(1)
        .for("update");

      if (!subscription || subscription.expiresAt <= new Date()) {
        return { status: "inactive" };
      }

      const [currentUnlock] = await tx
        .select({ id: subscriptionProfileUnlocks.id })
        .from(subscriptionProfileUnlocks)
        .where(and(
          eq(subscriptionProfileUnlocks.subscriptionId, subscription.id),
          eq(subscriptionProfileUnlocks.creatorProfileId, creator.id),
        ))
        .limit(1);
      if (currentUnlock) return { status: "already-unlocked" };

      if (subscription.unlockedProfileCount >= subscription.profileLimit) {
        return { status: "limit" };
      }

      const [savedProfile] = await tx
        .insert(unlockedCreatorProfiles)
        .values({
          brandProfileId: brandProfile.id,
          creatorProfileId: creator.id,
          creatorUsername: creator.username,
          creatorName: creator.displayName,
        })
        .onConflictDoNothing()
        .returning({ id: unlockedCreatorProfiles.id });

      await tx.insert(subscriptionProfileUnlocks).values({
        subscriptionId: subscription.id,
        creatorProfileId: creator.id,
      });

      const [updatedSubscription] = await tx
        .update(brandSubscriptions)
        .set({
          unlockedProfileCount: sql`${brandSubscriptions.unlockedProfileCount} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(brandSubscriptions.id, subscription.id))
        .returning({ id: brandSubscriptions.id });
      if (!updatedSubscription) {
        throw new Error("The active subscription quota could not be updated.");
      }

      return { status: "unlocked", previouslySaved: !savedProfile };
    });
  } catch (error) {
    console.error("Failed to unlock creator profile with the active package.", error);
    return NextResponse.json({ error: "Unable to unlock this creator profile right now." }, { status: 500 });
  }

  if (attempt.status === "inactive") {
    return NextResponse.json({ error: "Purchase or renew a package before unlocking creator profiles." }, { status: 402 });
  }
  if (attempt.status === "limit") {
    return NextResponse.json({ error: "Your package's unique profile limit has been reached." }, { status: 409 });
  }

  return NextResponse.json({
    unlocked: true,
    previouslyUnlocked: attempt.status === "already-unlocked" ||
      (attempt.status === "unlocked" && attempt.previouslySaved),
  }, { headers: { "Cache-Control": "no-store" } });
}
