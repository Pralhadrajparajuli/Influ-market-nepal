import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin";
import { getConfiguredSubscriptionPackages } from "@/lib/configured-subscription-packages";
import { getDatabase } from "@/lib/db";
import {
  creatorProfiles,
  user,
  userNotifications,
} from "@/lib/db/schema";

export async function GET(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  const db = getDatabase();
  const [metrics, categoryLocations, notifications, packages] = await Promise.all([
    db.execute<{
      users: number;
      influencers: number;
      advertisers: number;
      admins: number;
      suspendedUsers: number;
      activeSubscriptions: number;
      expiredSubscriptions: number;
      successfulPayments: number;
      totalRevenue: number;
      unlockedProfiles: number;
      queuedEmails: number;
    }>(sql`
      SELECT
        (SELECT count(*)::integer FROM "user") AS users,
        (SELECT count(*)::integer FROM "user" WHERE "accountType" = 'INFLUENCER' AND role = 'USER') AS influencers,
        (SELECT count(*)::integer FROM "user" WHERE "accountType" = 'ADVERTISER' AND role = 'USER') AS advertisers,
        (SELECT count(*)::integer FROM "user" WHERE role = 'ADMIN') AS admins,
        (SELECT count(*)::integer FROM "user" WHERE status = 'suspended') AS "suspendedUsers",
        (SELECT count(*)::integer FROM brand_subscriptions WHERE status = 'active' AND expires_at > now()) AS "activeSubscriptions",
        (SELECT count(*)::integer FROM brand_subscriptions WHERE status = 'expired' OR (status = 'active' AND expires_at <= now())) AS "expiredSubscriptions",
        (SELECT count(*)::integer FROM billing_payments WHERE status = 'successful') AS "successfulPayments",
        (SELECT coalesce(sum(amount), 0)::integer FROM billing_payments WHERE status = 'successful') AS "totalRevenue",
        (SELECT count(*)::integer FROM unlocked_creator_profiles) AS "unlockedProfiles",
        (SELECT count(*)::integer FROM user_notifications WHERE email_status IN ('pending', 'failed')) AS "queuedEmails"
    `),
    db
      .select({
        contentCategory: creatorProfiles.contentCategory,
        location: creatorProfiles.location,
      })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.isPublic, true)),
    db
      .select({
        id: userNotifications.id,
        userEmail: user.email,
        type: userNotifications.type,
        title: userNotifications.title,
        emailStatus: userNotifications.emailStatus,
        emailAttempts: userNotifications.emailAttempts,
        emailLastError: userNotifications.emailLastError,
        createdAt: userNotifications.createdAt,
      })
      .from(userNotifications)
      .innerJoin(user, eq(user.id, userNotifications.userId))
      .orderBy(desc(userNotifications.createdAt))
      .limit(100),
    getConfiguredSubscriptionPackages(),
  ]);
  const categoryCount = new Map<string, number>();
  const locationCount = new Map<string, number>();
  for (const profile of categoryLocations) {
    categoryCount.set(profile.contentCategory, (categoryCount.get(profile.contentCategory) ?? 0) + 1);
    locationCount.set(profile.location, (locationCount.get(profile.location) ?? 0) + 1);
  }

  return NextResponse.json({
    metrics: metrics.rows[0] ?? {},
    packages,
    categoryReport: [...categoryCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    locationReport: [...locationCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    notifications,
  }, { headers: { "Cache-Control": "no-store" } });
}
