import type { Metadata } from "next";
import { CreditCard } from "lucide-react";
import SubscriptionCenter from "../../../components/subscription-center";

export const metadata: Metadata = {
  title: "Billing & History | Influ Market",
  description: "Manage your current subscription and review payment and plan history.",
  robots: { index: false, follow: false },
};

export default function BrandSubscriptionsPage() {
  return (
    <section aria-labelledby="brand-subscriptions-title">
      <header className="mb-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#edf4df] px-3 py-1.5 text-[8px] font-bold tracking-[1.2px] text-green-900">
          <CreditCard size={12} aria-hidden="true" /> ACCOUNT BILLING
        </span>
        <h1 id="brand-subscriptions-title" className="mt-3 font-display text-[clamp(25px,3vw,34px)] font-semibold tracking-[-1px] text-ink">
          Billing &amp; History
        </h1>
        <p className="mt-2 text-[10px] leading-5 text-stone-500">
          Review your current creator access, payments, and subscription records.
        </p>
      </header>
      <SubscriptionCenter />
    </section>
  );
}
