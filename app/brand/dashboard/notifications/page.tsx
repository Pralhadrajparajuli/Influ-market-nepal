import type { Metadata } from "next";
import NotificationsCenter from "../../../components/notifications-center";

export const metadata: Metadata = {
  title: "Notifications | Hiring Workspace | Influ Market",
  description: "Review payment, subscription, and message notifications.",
  robots: { index: false, follow: false },
};

export default function BrandNotificationsPage() {
  return (
    <section className="space-y-6" aria-labelledby="brand-notifications-title">
      <div>
        <h1 id="brand-notifications-title" className="font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          Updates for eSewa payments, plan expiration reminders, and new messages.
        </p>
      </div>
      <NotificationsCenter />
    </section>
  );
}
