import { getDatabase } from "@/lib/db";
import { subscriptionPackageSettings } from "@/lib/db/schema";
import {
  getSubscriptionPackage,
  SUBSCRIPTION_PACKAGES,
  type ConfiguredSubscriptionPackage,
} from "@/lib/subscription-packages";

export async function getConfiguredSubscriptionPackages(): Promise<ConfiguredSubscriptionPackage[]> {
  const settings = await getDatabase()
    .select({
      packageId: subscriptionPackageSettings.packageId,
      enabled: subscriptionPackageSettings.enabled,
      amount: subscriptionPackageSettings.amount,
      durationDays: subscriptionPackageSettings.durationDays,
      profileLimit: subscriptionPackageSettings.profileLimit,
    })
    .from(subscriptionPackageSettings);
  const settingsById = new Map(settings.map((setting) => [setting.packageId, setting]));

  return SUBSCRIPTION_PACKAGES.map((plan) => {
    const setting = settingsById.get(plan.id);
    return {
      ...plan,
      amount: setting?.amount ?? plan.amount,
      durationDays: setting?.durationDays ?? plan.durationDays,
      profileLimit: setting?.profileLimit ?? plan.profileLimit,
      enabled: setting?.enabled ?? true,
    };
  });
}

export async function getConfiguredSubscriptionPackage(
  packageId: unknown,
): Promise<ConfiguredSubscriptionPackage | undefined> {
  if (!getSubscriptionPackage(packageId)) return undefined;
  return (await getConfiguredSubscriptionPackages()).find((plan) => plan.id === packageId);
}
