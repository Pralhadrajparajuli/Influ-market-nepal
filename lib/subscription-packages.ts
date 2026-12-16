export const SUBSCRIPTION_PACKAGES = [
  { id: "starter", name: "Starter", amount: 10, durationDays: 2, profileLimit: 2, popular: false },
  { id: "growth", name: "Growth", amount: 20, durationDays: 3, profileLimit: 4, popular: true },
  { id: "agency", name: "Agency", amount: 30, durationDays: 6, profileLimit: 6, popular: false },
] as const;

export type SubscriptionPackage = (typeof SUBSCRIPTION_PACKAGES)[number];
export type SubscriptionPackageId = SubscriptionPackage["id"];

export function getSubscriptionPackage(packageId: unknown): SubscriptionPackage | undefined {
  if (typeof packageId !== "string") return undefined;
  return SUBSCRIPTION_PACKAGES.find((item) => item.id === packageId);
}
