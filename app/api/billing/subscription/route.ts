import { and, desc, eq, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  billingPayments,
  brandProfiles,
  brandSubscriptions,
  creatorProfiles,
  unlockedCreatorProfiles,
} from "@/lib/db/schema";

export async function GET(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to view your subscription." }, { status: 401 });
  }
  if (session.user.role !== "brand") {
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

  const [subscriptions, payments, unlockedProfiles] = await Promise.all([
    db
      .select()
      .from(brandSubscriptions)
      .where(eq(brandSubscriptions.brandProfileId, brandProfile.id))
      .orderBy(desc(brandSubscriptions.createdAt))
      .limit(50),
    db
      .select({
        id: billingPayments.id,
        packageId: billingPayments.packageId,
        packageName: billingPayments.packageName,
        amount: billingPayments.amount,
        currency: billingPayments.currency,
        transactionUuid: billingPayments.transactionUuid,
        status: billingPayments.status,
        gatewayStatus: billingPayments.gatewayStatus,
        esewaReferenceId: billingPayments.esewaReferenceId,
        createdAt: billingPayments.createdAt,
        verifiedAt: billingPayments.verifiedAt,
      })
      .from(billingPayments)
      .where(eq(billingPayments.brandProfileId, brandProfile.id))
      .orderBy(desc(billingPayments.createdAt))
      .limit(50),
    db
      .select({
        creatorProfileId: unlockedCreatorProfiles.creatorProfileId,
        username: creatorProfiles.username,
        displayName: creatorProfiles.displayName,
        contentCategory: creatorProfiles.contentCategory,
        isPublic: creatorProfiles.isPublic,
        creatorUsername: unlockedCreatorProfiles.creatorUsername,
        creatorName: unlockedCreatorProfiles.creatorName,
        unlockedAt: unlockedCreatorProfiles.unlockedAt,
      })
      .from(unlockedCreatorProfiles)
      .leftJoin(creatorProfiles, eq(creatorProfiles.id, unlockedCreatorProfiles.creatorProfileId))
      .where(eq(unlockedCreatorProfiles.brandProfileId, brandProfile.id))
      .orderBy(desc(unlockedCreatorProfiles.unlockedAt))
      .limit(200),
  ]);

  return NextResponse.json({
    activeSubscription: activeSubscription ?? null,
    subscriptions: subscriptions.map((subscription) => ({
      ...subscription,
      status: subscription.status === "active" && subscription.expiresAt <= now
        ? "expired"
        : subscription.status,
    })),
    payments,
    unlockedProfiles: unlockedProfiles.map((profile) => ({
      creatorProfileId: profile.creatorProfileId,
      username: profile.isPublic ? profile.username : null,
      displayName: profile.isPublic
        ? profile.displayName ?? profile.creatorName
        : profile.username === null
          ? profile.creatorName
          : "Private creator",
      contentCategory: profile.isPublic ? profile.contentCategory : null,
      unlockedAt: profile.unlockedAt,
      hasAccess: Boolean(activeSubscription && profile.isPublic),
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
