import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { brandProfiles, unlockedCreatorProfiles } from "@/lib/db/schema";

const unlockSchema = z.object({ creatorProfileId: z.string().uuid() });

type UnlockAttemptRow = {
  active: boolean;
  creatorAvailable: boolean;
  previouslyUnlocked: boolean;
  newlyUnlocked: boolean;
};

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in as a hiring team to unlock creator profiles." }, { status: 401 });
  }
  if (session.user.role !== "brand") {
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

  const result = await db.execute(sql<UnlockAttemptRow>`
    WITH current_subscription AS MATERIALIZED (
      SELECT subscriptions.id, subscriptions.brand_profile_id, subscriptions.profile_limit
      FROM brand_subscriptions AS subscriptions
      WHERE subscriptions.brand_profile_id = ${brandProfile.id}
        AND subscriptions.status = 'active'
        AND subscriptions.expires_at > now()
      ORDER BY subscriptions.expires_at DESC
      LIMIT 1
    ),
    target_creator AS MATERIALIZED (
      SELECT id, username, display_name
      FROM creator_profiles
      WHERE id = ${parsed.data.creatorProfileId}
        AND is_public = true
    ),
    existing_unlock AS MATERIALIZED (
      SELECT id
      FROM unlocked_creator_profiles
      WHERE brand_profile_id = (SELECT brand_profile_id FROM current_subscription)
        AND creator_profile_id = ${parsed.data.creatorProfileId}
    ),
    inserted_unlock AS (
      INSERT INTO unlocked_creator_profiles (
        brand_profile_id,
        creator_profile_id,
        creator_username,
        creator_name
      )
      SELECT
        current_subscription.brand_profile_id,
        target_creator.id,
        target_creator.username,
        target_creator.display_name
      FROM current_subscription
      CROSS JOIN target_creator
      ON CONFLICT (brand_profile_id, creator_profile_id) DO NOTHING
      RETURNING id, creator_profile_id
    ),
    quota_increment AS (
      UPDATE brand_subscriptions
      SET unlocked_profile_count = unlocked_profile_count + 1,
          updated_at = now()
      WHERE id = (SELECT id FROM current_subscription)
        AND status = 'active'
        AND expires_at > now()
        AND unlocked_profile_count < profile_limit
        AND EXISTS (SELECT 1 FROM inserted_unlock)
      RETURNING id
    ),
    rejected_unlock AS (
      DELETE FROM unlocked_creator_profiles
      WHERE id = (SELECT id FROM inserted_unlock)
        AND NOT EXISTS (SELECT 1 FROM quota_increment)
      RETURNING id
    ),
    inserted_subscription_unlock AS (
      INSERT INTO subscription_profile_unlocks (subscription_id, creator_profile_id)
      SELECT quota_increment.id, inserted_unlock.creator_profile_id
      FROM quota_increment
      CROSS JOIN inserted_unlock
      ON CONFLICT (subscription_id, creator_profile_id) DO NOTHING
      RETURNING id
    )
    SELECT
      EXISTS (SELECT 1 FROM current_subscription) AS active,
      EXISTS (SELECT 1 FROM target_creator) AS "creatorAvailable",
      (
        EXISTS (SELECT 1 FROM existing_unlock)
        OR EXISTS (SELECT 1 FROM inserted_subscription_unlock)
      ) AS "previouslyUnlocked",
      EXISTS (SELECT 1 FROM quota_increment) AS "newlyUnlocked"
  `);

  const attempt = result.rows[0];
  if (!attempt?.active) {
    return NextResponse.json({ error: "Purchase or renew a package before unlocking creator profiles." }, { status: 402 });
  }
  if (!attempt.creatorAvailable) {
    return NextResponse.json({ error: "This creator profile is not available." }, { status: 404 });
  }

  const [unlocked] = await db
    .select({ id: unlockedCreatorProfiles.id })
    .from(unlockedCreatorProfiles)
    .where(and(
      eq(unlockedCreatorProfiles.brandProfileId, brandProfile.id),
      eq(unlockedCreatorProfiles.creatorProfileId, parsed.data.creatorProfileId),
    ))
    .limit(1);

  if (!attempt.newlyUnlocked && !attempt.previouslyUnlocked && !unlocked) {
    return NextResponse.json({ error: "Your package's unique profile limit has been reached." }, { status: 409 });
  }

  return NextResponse.json({
    unlocked: true,
    previouslyUnlocked: attempt.previouslyUnlocked || Boolean(unlocked && !attempt.newlyUnlocked),
  }, { headers: { "Cache-Control": "no-store" } });
}
