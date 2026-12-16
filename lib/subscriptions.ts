import { and, eq, gt, desc } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import { brandProfiles, brandSubscriptions, unlockedCreatorProfiles } from "@/lib/db/schema";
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

  return subscription;
}

export async function hasUnlockedCreatorProfile(brandProfileId: string, creatorProfileId: string) {
  const [unlock] = await getDatabase()
    .select({ id: unlockedCreatorProfiles.id })
    .from(unlockedCreatorProfiles)
    .where(and(
      eq(unlockedCreatorProfiles.brandProfileId, brandProfileId),
      eq(unlockedCreatorProfiles.creatorProfileId, creatorProfileId),
    ))
    .limit(1);
  return Boolean(unlock);
}
