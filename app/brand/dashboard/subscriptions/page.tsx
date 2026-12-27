import type { Metadata } from "next";
import SubscriptionCenter from "../../../components/subscription-center";

export const metadata: Metadata = {
  title: "Billing & History | Hiring Workspace | Influ Market",
  description: "Manage your current subscription and review payment and plan history.",
  robots: { index: false, follow: false },
};

export default function BrandSubscriptionsPage() {
  return (
    <section className="space-y-6" aria-labelledby="brand-subscriptions-title">
      <div>
        <h1 id="brand-subscriptions-title" className="font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
          Billing &amp; history
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          Manage your active discovery package, checkout plans, and payment records.
        </p>
      </div>
      <SubscriptionCenter />
    </section>
  );
}
