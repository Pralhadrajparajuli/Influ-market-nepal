import type { Metadata } from "next";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Info,
  MapPin,
  MessageSquareText,
  Search,
  Users,
} from "lucide-react";
import { getAuth } from "@/lib/auth";
import { getEligibleCreatorProfiles } from "@/lib/creator-access";
import { FREE_CREATOR_PROFILE_LIMIT } from "@/lib/creator-access-rules";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  conversations,
  creatorProfiles,
  messages,
  userNotifications,
} from "@/lib/db/schema";
import { getActiveSubscriptionForBrand } from "@/lib/subscriptions";

export const metadata: Metadata = {
  title: "Overview | Hiring Workspace | Influ Market",
  description: "Manage your Influ Market advertiser workspace.",
  robots: { index: false, follow: false },
};

const paymentStatusMessages: Record<string, string> = {
  successful: "eSewa verified your payment and activated your package.",
  pending: "Payment is still pending. Creator access remains locked until eSewa verifies it.",
  failed: "eSewa did not complete the payment. No package was activated.",
  cancelled: "The eSewa payment was cancelled. No package was activated.",
  unverified: "We could not verify this payment yet. No package was activated; verification will retry.",
};

function formatShortDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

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

  const db = getDatabase();
  const [profile] = await db
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!profile) redirect("/register/brand?complete=profile");

  const [activeSubscription, eligibleCreators, unreadRows, recentConversations] = await Promise.all([
    getActiveSubscriptionForBrand(profile.id),
    getEligibleCreatorProfiles(),
    db
      .select({ count: sql<number>`count(*)::integer` })
      .from(userNotifications)
      .where(and(
        eq(userNotifications.userId, session.user.id),
        isNull(userNotifications.readAt),
      )),
    db
      .select({
        id: conversations.id,
        creatorName: creatorProfiles.displayName,
        creatorUsername: creatorProfiles.username,
        contentCategory: creatorProfiles.contentCategory,
        updatedAt: conversations.updatedAt,
        lastMessage: sql<string | null>`(
          select ${messages.body}
          from ${messages}
          where ${messages.conversationId} = ${conversations.id}
          order by ${messages.createdAt} desc
          limit 1
        )`,
      })
      .from(conversations)
      .innerJoin(creatorProfiles, eq(creatorProfiles.id, conversations.creatorProfileId))
      .where(eq(conversations.brandProfileId, profile.id))
      .orderBy(desc(conversations.updatedAt))
      .limit(4),
  ]);

  const unreadCount = unreadRows[0]?.count ?? 0;
  const totalPublicCreators = eligibleCreators.length;
  const dailyFreeCount = Math.min(FREE_CREATOR_PROFILE_LIMIT, totalPublicCreators);
  const unlocksUsed = activeSubscription?.unlockedProfileCount ?? 0;
  const unlockLimit = activeSubscription?.profileLimit ?? 0;
  const unlocksRemaining = Math.max(0, unlockLimit - unlocksUsed);
  const unlockUsagePercent = unlockLimit > 0 ? Math.min(100, Math.round((unlocksUsed / unlockLimit) * 100)) : 0;
  const paymentMessage = payment ? paymentStatusMessages[payment] : undefined;

  return (
    <div className="space-y-6">
      {paymentMessage && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13px] ${
            payment === "successful"
              ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
              : "border-amber-200 bg-amber-50/80 text-amber-950"
          }`}
          role="status"
        >
          <div className="flex items-center gap-2.5">
            {payment === "successful"
              ? <CheckCircle2 size={16} className="shrink-0 text-emerald-700" aria-hidden="true" />
              : <Info size={16} className="shrink-0 text-amber-700" aria-hidden="true" />}
            <span>{paymentMessage}</span>
          </div>
          <div className="flex items-center gap-3 text-[13px] font-medium">
            <Link className="underline underline-offset-4 hover:opacity-80" href="/brand/dashboard/subscriptions">
              View billing
            </Link>
            {payment === "successful" && (
              <Link className="underline underline-offset-4 hover:opacity-80" href="/brand/dashboard/creators">
                Discover creators
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
            Welcome back, {profile.companyName}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {profile.industry} · {profile.location}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/brand/dashboard/subscriptions"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-stone-200 bg-white px-4 text-[13px] font-medium text-ink transition hover:border-stone-300 hover:bg-stone-50"
          >
            <CreditCard size={15} className="text-stone-500" aria-hidden="true" />
            Manage plan
          </Link>
          <Link
            href="/brand/dashboard/creators"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#14231a] px-4 text-[13px] font-medium text-white transition hover:bg-[#1d3326]"
          >
            <Search size={15} aria-hidden="true" />
            Discover creators
          </Link>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Workspace summary">
        <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-stone-500">Current plan</p>
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
              activeSubscription ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80" : "bg-stone-100 text-stone-600"
            }`}>
              {activeSubscription ? "Active" : "Free tier"}
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">
            {activeSubscription ? activeSubscription.packageName : "Free access"}
          </p>
          <p className="mt-1.5 text-xs text-stone-500">
            {activeSubscription
              ? `Renews / expires ${formatShortDate(new Date(activeSubscription.expiresAt))}`
              : `${dailyFreeCount} rotating profiles daily`}
          </p>
        </article>

        <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-stone-500">Profile unlocks</p>
            <CreditCard size={15} className="text-stone-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
            {activeSubscription ? `${unlocksRemaining} remaining` : "0 paid"}
          </p>
          {activeSubscription ? (
            <div className="mt-2.5 space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-[#14231a] transition-all"
                  style={{ width: `${unlockUsagePercent}%` }}
                />
              </div>
              <p className="text-xs tabular-nums text-stone-500">
                {unlocksUsed} of {unlockLimit} package unlocks used
              </p>
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-stone-500">
              <Link href="/brand/dashboard/subscriptions#package-access" className="font-medium text-[#14231a] underline underline-offset-4">
                Choose a package
              </Link>{" "}
              for additional profiles
            </p>
          )}
        </article>

        <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-stone-500">Creator directory</p>
            <Users size={15} className="text-stone-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
            {totalPublicCreators}
          </p>
          <p className="mt-1.5 text-xs text-stone-500">
            {totalPublicCreators === 1 ? "Eligible public profile" : "Eligible public profiles"} · {dailyFreeCount} free today
          </p>
        </article>

        <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-stone-500">Unread notifications</p>
            <Bell size={15} className="text-stone-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
            {unreadCount}
          </p>
          <p className="mt-1.5 text-xs text-stone-500">
            <Link href="/brand/dashboard/notifications" className="font-medium text-[#14231a] underline underline-offset-4">
              {unreadCount > 0 ? "Review updates" : "View activity"}
            </Link>
          </p>
        </article>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)]">
        <section className="rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]" aria-labelledby="recent-conversations-title">
          <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
            <div>
              <h2 id="recent-conversations-title" className="text-[15px] font-semibold text-ink">
                Recent conversations
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Direct outreach threads with creators.
              </p>
            </div>
            <Link
              href="/brand/dashboard/messages"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-[#14231a] hover:underline"
            >
              Open inbox <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {recentConversations.length > 0 ? (
            <ul className="divide-y divide-stone-100">
              {recentConversations.map((thread) => (
                <li key={thread.id}>
                  <Link
                    href={`/brand/dashboard/messages?conversationId=${encodeURIComponent(thread.id)}`}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-stone-50/80"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-100 text-xs font-semibold text-ink">
                        {thread.creatorName.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-ink">{thread.creatorName}</p>
                          <span className="hidden rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600 sm:inline-block">
                            {thread.contentCategory}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-stone-500">
                          {thread.lastMessage ?? "No messages sent yet"}
                        </p>
                      </div>
                    </div>
                    <time
                      className="shrink-0 text-xs tabular-nums text-stone-400"
                      dateTime={thread.updatedAt.toISOString()}
                    >
                      {formatShortDate(thread.updatedAt)}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-10 text-center">
              <MessageSquareText size={22} className="mx-auto text-stone-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-ink">No conversations started yet</p>
              <p className="mt-1 text-xs text-stone-500">
                Open a creator profile from discovery to start a private thread.
              </p>
              <Link
                href="/brand/dashboard/creators"
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 text-[13px] font-medium text-ink transition hover:border-stone-300 hover:bg-stone-50"
              >
                Browse creators
              </Link>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]" aria-labelledby="company-details-title">
            <h2 id="company-details-title" className="text-[15px] font-semibold text-ink">
              Hiring profile
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4 border-b border-stone-100 pb-2.5">
                <dt className="text-xs font-medium text-stone-500">Organization</dt>
                <dd className="truncate font-medium text-ink">{profile.companyName}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-stone-100 pb-2.5">
                <dt className="text-xs font-medium text-stone-500">Category</dt>
                <dd className="truncate font-medium text-ink">{profile.industry}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-stone-100 pb-2.5">
                <dt className="text-xs font-medium text-stone-500">Location</dt>
                <dd className="inline-flex items-center gap-1.5 truncate font-medium text-ink">
                  <MapPin size={13} className="text-stone-400" aria-hidden="true" />
                  {profile.location}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-xs font-medium text-stone-500">Website</dt>
                <dd className="truncate">
                  {profile.website ? (
                    <a
                      href={profile.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#14231a] underline underline-offset-4 hover:opacity-80"
                    >
                      <Globe size={13} aria-hidden="true" />
                      Visit site
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-xs text-stone-400">Not added</span>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]" aria-labelledby="quick-links-title">
            <h2 id="quick-links-title" className="text-[15px] font-semibold text-ink">
              Quick actions
            </h2>
            <div className="mt-3 divide-y divide-stone-100">
              <Link
                href="/brand/dashboard/creators"
                className="flex items-center justify-between py-2.5 text-[13px] font-medium text-stone-700 transition hover:text-ink"
              >
                <span>Filter and unlock creator profiles</span>
                <ArrowUpRight size={14} className="text-stone-400" aria-hidden="true" />
              </Link>
              <Link
                href="/brand/dashboard/subscriptions#package-access"
                className="flex items-center justify-between py-2.5 text-[13px] font-medium text-stone-700 transition hover:text-ink"
              >
                <span>Compare discovery packages</span>
                <ArrowUpRight size={14} className="text-stone-400" aria-hidden="true" />
              </Link>
              <Link
                href="/brand/dashboard/notifications"
                className="flex items-center justify-between py-2.5 text-[13px] font-medium text-stone-700 transition hover:text-ink"
              >
                <span>Review payment &amp; expiry alerts</span>
                <ArrowUpRight size={14} className="text-stone-400" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
