export const SUBSCRIPTION_PACKAGES = [
  { id: "starter", name: "Basic", amount: 10, durationDays: 2, profileLimit: 2, popular: false },
  { id: "growth", name: "Premium", amount: 20, durationDays: 3, profileLimit: 4, popular: true },
  { id: "agency", name: "Business", amount: 30, durationDays: 6, profileLimit: 6, popular: false },
] as const;

export type SubscriptionPackage = (typeof SUBSCRIPTION_PACKAGES)[number];
export type SubscriptionPackageId = SubscriptionPackage["id"];
export type ConfiguredSubscriptionPackage = Omit<SubscriptionPackage, "amount" | "durationDays" | "profileLimit"> & {
  amount: number;
  durationDays: number;
  profileLimit: number;
  enabled: boolean;
};

export function getSubscriptionPackage(packageId: unknown): SubscriptionPackage | undefined {
  if (typeof packageId !== "string") return undefined;
  return SUBSCRIPTION_PACKAGES.find((item) => item.id === packageId);
}

export function getSubscriptionPackageDisplayName(packageId: string, storedName: string) {
  return getSubscriptionPackage(packageId)?.name ?? storedName;
}

const legacyPackageNames: Record<SubscriptionPackageId, string> = {
  starter: "Starter",
  growth: "Growth",
  agency: "Agency",
};

export function matchesSubscriptionPackageName(packageId: string, packageName: string) {
  const plan = getSubscriptionPackage(packageId);
  return plan !== undefined && (plan.name === packageName || legacyPackageNames[plan.id] === packageName);
}
