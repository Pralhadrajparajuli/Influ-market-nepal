import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  MapPin,
  MessageSquareText,
  Search,
} from "lucide-react";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";
import { getActiveSubscriptionForBrand } from "@/lib/subscriptions";

export const metadata: Metadata = {
  title: "Advertiser dashboard | Influ Market",
  description: "Manage your Influ Market advertiser account.",
  robots: { index: false, follow: false },
};

const paymentStatusMessages: Record<string, string> = {
  successful: "eSewa verified your payment and activated your package.",
  pending: "Payment is still pending. Creator access remains locked until eSewa verifies it.",
  failed: "eSewa did not complete the payment. No package was activated.",
  cancelled: "The eSewa payment was cancelled. No package was activated.",
  unverified: "We could not verify this payment yet. No package was activated; verification will retry.",
};

const dashboardLinks = [
  {
    href: "/brand/dashboard/creators",
    label: "Discover creators",
    description: "Browse profiles by category, platform, and audience size.",
    icon: Search,
  },
  {
    href: "/brand/dashboard/messages",
    label: "Open messages",
    description: "Continue conversations and campaign discussions.",
    icon: MessageSquareText,
  },
  {
    href: "/brand/dashboard/subscriptions",
    label: "Plans & billing",
    description: "Manage creator access, payments, and conversations.",
    icon: CreditCard,
  },
];

export default async function BrandDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string }>;
}) {
  const [{ payment }, session] = await Promise.all([
    searchParams,
    getAuth().api.getSession({ headers: await headers() }),
  ]);
  if (!session) redirect("/login/brand");

  const [profile] = await getDatabase()
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!profile) redirect("/register/brand?complete=profile");

  const activeSubscription = await getActiveSubscriptionForBrand(profile.id);
  const paymentMessage = payment ? paymentStatusMessages[payment] : undefined;

  return (
    <div className="space-y-5">
      {paymentMessage && (
        <p
          className={`rounded-xl border px-4 py-3 text-[10px] leading-5 ${
            payment === "successful"
              ? "border-green-200 bg-green-50 text-green-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
          role="status"
        >
          {paymentMessage}{" "}
          <Link className="ml-1 font-bold underline underline-offset-2" href="/brand/dashboard/subscriptions">
            View billing
          </Link>
          {payment === "successful" && (
            <Link className="ml-2 font-bold underline underline-offset-2" href="/brand/dashboard/creators">
              Discover creators
            </Link>
          )}
        </p>
      )}

      <section className="relative overflow-hidden rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 text-white shadow-[0_24px_70px_rgba(20,35,26,.14)] sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-lime/15 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <p className="inline-flex rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[8px] font-bold tracking-[1.4px] text-lime">
            ADVERTISER OVERVIEW
          </p>
          <h1 className="mt-4 font-display text-[clamp(28px,4vw,40px)] font-semibold leading-tight tracking-[-1.5px]">
            Welcome back, {profile.companyName}.
          </h1>
          <p className="mt-2 max-w-[600px] text-[10px] leading-5 text-white/65 sm:text-[11px]">
            Your hiring workspace is ready. Jump straight to creator discovery, conversations, or account billing.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <p className="text-[8px] font-bold tracking-wide text-lime/80">INDUSTRY</p>
              <p className="mt-2 text-[12px] font-semibold text-white">{profile.industry}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <p className="text-[8px] font-bold tracking-wide text-lime/80">LOCATION</p>
              <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-white">
                <MapPin size={13} aria-hidden="true" /> {profile.location}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <p className="text-[8px] font-bold tracking-wide text-lime/80">CREATOR ACCESS</p>
              <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-white">
                {activeSubscription ? (
                  <>
                    <CheckCircle2 size={13} className="text-lime" aria-hidden="true" />
                    {activeSubscription.packageName} active
                  </>
                ) : (
                  "Free public profiles"
                )}
              </p>
              {activeSubscription && (
                <p className="mt-1 text-[8px] text-white/60">
                  Until {new Date(activeSubscription.expiresAt).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>
          {profile.website && (
            <a
              className="mt-4 inline-block text-[9px] font-semibold text-lime underline underline-offset-4"
              href={profile.website}
              target="_blank"
              rel="noreferrer"
            >
              Visit company website
            </a>
          )}
        </div>
      </section>

      <section aria-labelledby="dashboard-shortcuts-title">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-[8px] font-bold tracking-[1.4px] text-green-800">YOUR WORKSPACE</p>
            <h2 id="dashboard-shortcuts-title" className="mt-1 font-display text-[20px] font-semibold tracking-[-.6px] text-ink">
              What would you like to do?
            </h2>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {dashboardLinks.map(({ href, label, description, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-xl border border-stone-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8bd] hover:shadow-md sm:p-5"
            >
              <span className="grid size-9 place-items-center rounded-lg bg-[#edf4df] text-green-900">
                <Icon size={17} aria-hidden="true" />
              </span>
              <h3 className="mt-4 flex items-center justify-between gap-2 text-[11px] font-bold text-ink">
                {label}
                <ArrowRight size={14} className="text-stone-400 transition group-hover:translate-x-0.5 group-hover:text-green-900" aria-hidden="true" />
              </h3>
              <p className="mt-1.5 text-[9px] leading-5 text-stone-500">{description}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
