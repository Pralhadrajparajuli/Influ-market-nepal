import type { Metadata } from "next";
import { Bell } from "lucide-react";
import NotificationsCenter from "../../../components/notifications-center";

export const metadata: Metadata = {
  title: "Notifications | Influ Market",
  description: "Review payment, subscription, and message notifications.",
  robots: { index: false, follow: false },
};

export default function BrandNotificationsPage() {
  return (
    <section aria-labelledby="brand-notifications-title">
      <header className="mb-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#edf4df] px-3 py-1.5 text-[8px] font-bold tracking-[1.2px] text-green-900">
          <Bell size={12} aria-hidden="true" /> ACCOUNT UPDATES
        </span>
        <h1 id="brand-notifications-title" className="mt-3 font-display text-[clamp(25px,3vw,34px)] font-semibold tracking-[-1px] text-ink">
          Notifications
        </h1>
        <p className="mt-2 text-[10px] leading-5 text-stone-500">
          Keep track of payments, package expiry, and new messages.
        </p>
      </header>
      <NotificationsCenter />
    </section>
  );
}
