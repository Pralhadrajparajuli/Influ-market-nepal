import { and, desc, eq, gt } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  brandSubscriptions,
  subscriptionProfileUnlocks,
} from "@/lib/db/schema";
import { getSubscriptionPackageDisplayName } from "@/lib/subscription-packages";
export { getSubscriptionPackage, SUBSCRIPTION_PACKAGES } from "@/lib/subscription-packages";
export type { SubscriptionPackage, SubscriptionPackageId } from "@/lib/subscription-packages";

export async function getBrandProfileForUser(userId: string) {
  const [profile] = await getDatabase()
    .select({ id: brandProfiles.id })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, userId))
    .limit(1);
  return profile;
}

export async function getActiveSubscriptionForBrand(brandProfileId: string, now = new Date()) {
  const [subscription] = await getDatabase()
    .select({
      id: brandSubscriptions.id,
      packageId: brandSubscriptions.packageId,
      packageName: brandSubscriptions.packageName,
      amount: brandSubscriptions.amount,
      startsAt: brandSubscriptions.startsAt,
      expiresAt: brandSubscriptions.expiresAt,
      profileLimit: brandSubscriptions.profileLimit,
      unlockedProfileCount: brandSubscriptions.unlockedProfileCount,
      status: brandSubscriptions.status,
    })
    .from(brandSubscriptions)
    .where(and(
      eq(brandSubscriptions.brandProfileId, brandProfileId),
      eq(brandSubscriptions.status, "active"),
      gt(brandSubscriptions.expiresAt, now),
    ))
    .orderBy(desc(brandSubscriptions.expiresAt))
    .limit(1);

  return subscription
    ? {
        ...subscription,
        packageName: getSubscriptionPackageDisplayName(subscription.packageId, subscription.packageName),
      }
    : undefined;
}

export async function getSubscriptionUnlockedCreatorProfileIds(subscriptionId: string) {
  const unlockedProfiles = await getDatabase()
    .select({ creatorProfileId: subscriptionProfileUnlocks.creatorProfileId })
    .from(subscriptionProfileUnlocks)
    .innerJoin(
      brandSubscriptions,
      eq(brandSubscriptions.id, subscriptionProfileUnlocks.subscriptionId),
    )
    .where(and(
      eq(subscriptionProfileUnlocks.subscriptionId, subscriptionId),
      eq(brandSubscriptions.status, "active"),
      gt(brandSubscriptions.expiresAt, new Date()),
    ));
  return new Set(unlockedProfiles.map((profile) => profile.creatorProfileId));
}

export async function hasSubscriptionUnlockedCreatorProfile(
  subscriptionId: string,
  creatorProfileId: string,
) {
  const [unlock] = await getDatabase()
    .select({ id: subscriptionProfileUnlocks.id })
    .from(subscriptionProfileUnlocks)
    .innerJoin(
      brandSubscriptions,
      eq(brandSubscriptions.id, subscriptionProfileUnlocks.subscriptionId),
    )
    .where(and(
      eq(subscriptionProfileUnlocks.subscriptionId, subscriptionId),
      eq(subscriptionProfileUnlocks.creatorProfileId, creatorProfileId),
      eq(brandSubscriptions.status, "active"),
      gt(brandSubscriptions.expiresAt, new Date()),
    ))
    .limit(1);
  return Boolean(unlock);
}
