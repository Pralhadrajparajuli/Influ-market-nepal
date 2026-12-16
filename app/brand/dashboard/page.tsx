import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { MapPin } from "lucide-react";
import AuthShell from "../../components/auth-shell";
import ConversationInbox from "../../components/conversation-inbox";
import CreatorMarketplace from "../../components/creator-marketplace";
import DeleteAccountButton from "../../components/delete-account-button";
import SignOutButton from "../../components/sign-out-button";
import SubscriptionCenter from "../../components/subscription-center";
import { isAuthorizedAdmin } from "@/lib/admin";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";

export const metadata: Metadata = {
  title: "Brand dashboard | Influ Market",
  description: "Manage your Influ Market brand account.",
  robots: { index: false, follow: false },
};

export default async function BrandDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ conversationId?: string; payment?: string }>;
}) {
  const { conversationId, payment } = await searchParams;
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login/brand");
  if (session.user.role !== "brand") redirect("/influencer/dashboard");

  const [profile] = await getDatabase()
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);

  if (!profile) redirect("/register/brand?complete=profile");

  return (
    <AuthShell backHref="/" backLabel="Marketplace home">
      <section className="mx-auto w-full max-w-[1160px]" aria-labelledby="brand-dashboard-title">
        <div className="relative overflow-hidden rounded-xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-6 shadow-[0_24px_70px_rgba(20,35,26,.22)] sm:p-9">
          <div className="pointer-events-none absolute -right-20 -top-24 size-80 rounded-full bg-lime/20 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-28 right-[28%] size-56 rounded-full bg-[#9c7aa8]/15 blur-3xl" aria-hidden="true" />
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <span className="inline-flex rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-lime">
                BRAND & HIRING SPACE
              </span>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {isAuthorizedAdmin(session.user.email, session.user.emailVerified) && (
                  <Link className="inline-flex min-h-9 items-center rounded-md border border-white/20 px-3 text-[9px] font-bold text-white" href="/admin/subscriptions">
                    Admin subscriptions
                  </Link>
                )}
                <DeleteAccountButton />
                <SignOutButton />
              </div>
            </div>
            <h1 id="brand-dashboard-title" className="mb-3 mt-4 font-display text-[clamp(34px,5vw,48px)] font-semibold leading-tight tracking-[-2px] text-white">
              Welcome, {profile?.companyName ?? session.user.name}.
            </h1>
            <p className="max-w-[540px] text-[12px] leading-7 text-white/65">
              Your brand account is ready. Your profile details are saved to Influ Market.
            </p>

            {profile ? (
              <dl className="mt-7 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-white/10 bg-white/[0.07] p-4 shadow-sm backdrop-blur-sm">
                  <dt className="text-[9px] font-bold tracking-wide text-lime/80">USERNAME</dt>
                  <dd className="mt-2 text-[13px] font-semibold text-white">{session.user.name}</dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.07] p-4 shadow-sm backdrop-blur-sm">
                  <dt className="text-[9px] font-bold tracking-wide text-lime/80">CONTENT CATEGORY</dt>
                  <dd className="mt-2 text-[13px] font-semibold text-white">{profile.industry}</dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.07] p-4 shadow-sm backdrop-blur-sm">
                  <dt className="text-[9px] font-bold tracking-wide text-lime/80">LOCATION</dt>
                  <dd className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-white">
                    <MapPin size={13} aria-hidden="true" /> {profile.location}
                  </dd>
                </div>
                {profile.website && (
                  <div className="rounded-lg border border-white/10 bg-white/[0.07] p-4 shadow-sm backdrop-blur-sm sm:col-span-3">
                    <dt className="text-[9px] font-bold tracking-wide text-lime/80">WEBSITE</dt>
                    <dd className="mt-2">
                      <a className="text-[12px] font-semibold text-lime underline underline-offset-4" href={profile.website} target="_blank" rel="noreferrer">
                        {profile.website}
                      </a>
                    </dd>
                  </div>
                )}
              </dl>
            ) : null}
          </div>

        </div>

        <CreatorMarketplace paymentStatus={payment} />
        <SubscriptionCenter />
        <ConversationInbox viewerUserId={session.user.id} viewerRole="brand" initialConversationId={conversationId} />
      </section>
    </AuthShell>
  );
}
