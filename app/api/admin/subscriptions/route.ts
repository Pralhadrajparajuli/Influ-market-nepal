import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeAdmin } from "@/lib/admin";
import { getConfiguredSubscriptionPackages } from "@/lib/configured-subscription-packages";
import { getDatabase } from "@/lib/db";
import {
  billingPayments,
  brandProfiles,
  brandSubscriptions,
  creatorProfiles,
  subscriptionAdminAuditLogs,
  unlockedCreatorProfiles,
  user,
} from "@/lib/db/schema";
import {
  getSubscriptionPackageDisplayName,
} from "@/lib/subscription-packages";

const adminActionSchema = z.object({
  action: z.literal("cancel"),
  subscriptionId: z.string().uuid(),
  reason: z.string().trim().min(5).max(500),
});

async function getAdminSession(request: Request) {
  return authorizeAdmin(request);
}

export async function GET(request: Request) {
  const authorization = await getAdminSession(request);
  if ("error" in authorization) return authorization.error;

  const db = getDatabase();
  const [advertisers, subscriptions, payments, unlockedProfiles, auditLogs] = await Promise.all([
    db
      .select({
        brandProfileId: brandProfiles.id,
        userId: user.id,
        companyName: brandProfiles.companyName,
        email: user.email,
        createdAt: brandProfiles.createdAt,
      })
      .from(brandProfiles)
      .innerJoin(user, eq(user.id, brandProfiles.userId))
      .orderBy(desc(brandProfiles.createdAt))
      .limit(250),
    db
      .select({
        id: brandSubscriptions.id,
        brandProfileId: brandSubscriptions.brandProfileId,
        companyName: brandProfiles.companyName,
        advertiserEmail: user.email,
        packageId: brandSubscriptions.packageId,
        packageName: brandSubscriptions.packageName,
        amount: brandSubscriptions.amount,
        paymentMethod: brandSubscriptions.paymentMethod,
        transactionUuid: brandSubscriptions.transactionUuid,
        startsAt: brandSubscriptions.startsAt,
        expiresAt: brandSubscriptions.expiresAt,
        profileLimit: brandSubscriptions.profileLimit,
        unlockedProfileCount: brandSubscriptions.unlockedProfileCount,
        status: brandSubscriptions.status,
        createdAt: brandSubscriptions.createdAt,
      })
      .from(brandSubscriptions)
      .innerJoin(brandProfiles, eq(brandProfiles.id, brandSubscriptions.brandProfileId))
      .innerJoin(user, eq(user.id, brandProfiles.userId))
      .orderBy(desc(brandSubscriptions.createdAt))
      .limit(250),
    db
      .select({
        id: billingPayments.id,
        brandProfileId: billingPayments.brandProfileId,
        companyName: brandProfiles.companyName,
        advertiserEmail: user.email,
        packageId: billingPayments.packageId,
        packageName: billingPayments.packageName,
        amount: billingPayments.amount,
        currency: billingPayments.currency,
        paymentMethod: billingPayments.paymentMethod,
        transactionUuid: billingPayments.transactionUuid,
        productCode: billingPayments.productCode,
        status: billingPayments.status,
        gatewayStatus: billingPayments.gatewayStatus,
        esewaReferenceId: billingPayments.esewaReferenceId,
        gatewayPidx: billingPayments.gatewayPidx,
        gatewayTransactionId: billingPayments.gatewayTransactionId,
        failureReason: billingPayments.failureReason,
        verifiedAt: billingPayments.verifiedAt,
        createdAt: billingPayments.createdAt,
      })
      .from(billingPayments)
      .innerJoin(brandProfiles, eq(brandProfiles.id, billingPayments.brandProfileId))
      .innerJoin(user, eq(user.id, brandProfiles.userId))
      .orderBy(desc(billingPayments.createdAt))
      .limit(250),
    db
      .select({
        brandProfileId: unlockedCreatorProfiles.brandProfileId,
        companyName: brandProfiles.companyName,
        advertiserEmail: user.email,
        creatorProfileId: unlockedCreatorProfiles.creatorProfileId,
        creatorUsername: sql<string>`coalesce(${creatorProfiles.username}, ${unlockedCreatorProfiles.creatorUsername})`,
        creatorName: sql<string>`coalesce(${creatorProfiles.displayName}, ${unlockedCreatorProfiles.creatorName})`,
        unlockedAt: unlockedCreatorProfiles.unlockedAt,
      })
      .from(unlockedCreatorProfiles)
      .innerJoin(brandProfiles, eq(brandProfiles.id, unlockedCreatorProfiles.brandProfileId))
      .innerJoin(user, eq(user.id, brandProfiles.userId))
      .leftJoin(creatorProfiles, eq(creatorProfiles.id, unlockedCreatorProfiles.creatorProfileId))
      .orderBy(desc(unlockedCreatorProfiles.unlockedAt))
      .limit(500),
    db
      .select({
        id: subscriptionAdminAuditLogs.id,
        actorEmail: user.email,
        brandProfileId: subscriptionAdminAuditLogs.brandProfileId,
        subscriptionId: subscriptionAdminAuditLogs.subscriptionId,
        action: subscriptionAdminAuditLogs.action,
        reason: subscriptionAdminAuditLogs.reason,
        createdAt: subscriptionAdminAuditLogs.createdAt,
      })
      .from(subscriptionAdminAuditLogs)
      .innerJoin(user, eq(user.id, subscriptionAdminAuditLogs.actorUserId))
      .orderBy(desc(subscriptionAdminAuditLogs.createdAt))
      .limit(100),
  ]);

  const now = new Date();
  const packages = await getConfiguredSubscriptionPackages();
  return NextResponse.json({
    packages,
    advertisers,
    subscriptions: subscriptions.map((subscription) => ({
      ...subscription,
      packageName: getSubscriptionPackageDisplayName(subscription.packageId, subscription.packageName),
      isExpired: subscription.expiresAt <= now || subscription.status === "expired",
    })),
    payments: payments.map((payment) => ({
      ...payment,
      packageName: getSubscriptionPackageDisplayName(payment.packageId, payment.packageName),
    })),
    unlockedProfiles,
    auditLogs,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const authorization = await getAdminSession(request);
  if ("error" in authorization) return authorization.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = adminActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid subscription cancellation reason." }, { status: 400 });
  }

  const result = await getDatabase().execute(sql<{ subscriptionId: string }>`
    WITH cancelled_subscription AS (
      UPDATE brand_subscriptions
      SET status = 'cancelled', updated_at = now()
      WHERE id = ${parsed.data.subscriptionId}
        AND status = 'active'
        AND expires_at > now()
      RETURNING id, brand_profile_id
    ),
    inserted_audit AS (
      INSERT INTO subscription_admin_audit_logs (
        actor_user_id,
        brand_profile_id,
        subscription_id,
        action,
        reason
      )
      SELECT
        ${authorization.session.user.id},
        brand_profile_id,
        id,
        'cancelled',
        ${parsed.data.reason}
      FROM cancelled_subscription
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
        brand_profiles.user_id,
        users.email,
        'subscription_cancelled',
        jsonb_build_object('subscriptionId', cancelled_subscription.id::text, 'reason', ${parsed.data.reason})
      FROM cancelled_subscription
      INNER JOIN brand_profiles ON brand_profiles.id = cancelled_subscription.brand_profile_id
      INNER JOIN "user" AS users ON users.id = brand_profiles.user_id
      RETURNING id
    )
    SELECT id::text AS "subscriptionId" FROM cancelled_subscription
  `);
  if (!result.rows[0]) {
    return NextResponse.json({ error: "Active subscription not found. Only active access can be cancelled." }, { status: 409 });
  }

  return NextResponse.json({ cancelled: true });
}
