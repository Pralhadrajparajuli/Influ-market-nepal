import { and, desc, eq, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  getSubscriptionPackageDisplayName,
} from "@/lib/subscription-packages";
import {
  billingPayments,
  brandProfiles,
  brandSubscriptions,
} from "@/lib/db/schema";

export async function GET(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to view your subscription." }, { status: 401 });
  }
  if (session.user.role !== "USER" || session.user.accountType !== "ADVERTISER") {
    return NextResponse.json({ error: "Only hiring team accounts have subscriptions." }, { status: 403 });
  }

  const db = getDatabase();
  const [brandProfile] = await db
    .select({ id: brandProfiles.id })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!brandProfile) {
    return NextResponse.json({ error: "Complete your hiring profile to manage subscriptions." }, { status: 409 });
  }

  const now = new Date();
  const [activeSubscription] = await db
    .select()
    .from(brandSubscriptions)
    .where(and(
      eq(brandSubscriptions.brandProfileId, brandProfile.id),
      eq(brandSubscriptions.status, "active"),
      gt(brandSubscriptions.expiresAt, now),
    ))
    .orderBy(desc(brandSubscriptions.expiresAt))
    .limit(1);

  const [subscriptions, payments] = await Promise.all([
    db
      .select()
      .from(brandSubscriptions)
      .where(eq(brandSubscriptions.brandProfileId, brandProfile.id))
      .orderBy(desc(brandSubscriptions.createdAt)),
    db
      .select({
        id: billingPayments.id,
        packageId: billingPayments.packageId,
        packageName: billingPayments.packageName,
        amount: billingPayments.amount,
        currency: billingPayments.currency,
        paymentMethod: billingPayments.paymentMethod,
        transactionUuid: billingPayments.transactionUuid,
        status: billingPayments.status,
        gatewayStatus: billingPayments.gatewayStatus,
        esewaReferenceId: billingPayments.esewaReferenceId,
        gatewayPidx: billingPayments.gatewayPidx,
        gatewayTransactionId: billingPayments.gatewayTransactionId,
        createdAt: billingPayments.createdAt,
        verifiedAt: billingPayments.verifiedAt,
      })
      .from(billingPayments)
      .where(eq(billingPayments.brandProfileId, brandProfile.id))
      .orderBy(desc(billingPayments.createdAt)),
  ]);

  return NextResponse.json({
    activeSubscription: activeSubscription
      ? {
          ...activeSubscription,
          packageName: getSubscriptionPackageDisplayName(activeSubscription.packageId, activeSubscription.packageName),
        }
      : null,
    subscriptions: subscriptions.map((subscription) => ({
      ...subscription,
      packageName: getSubscriptionPackageDisplayName(subscription.packageId, subscription.packageName),
      status: subscription.status === "active"
        ? subscription.expiresAt <= now ? "expired" : "active"
        : subscription.status === "superseded" ? "cancelled" : subscription.status,
    })),
    payments: payments.map((payment) => ({
      ...payment,
      packageName: getSubscriptionPackageDisplayName(payment.packageId, payment.packageName),
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
