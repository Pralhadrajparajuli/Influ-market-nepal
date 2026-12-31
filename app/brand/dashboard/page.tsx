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
  Sparkles,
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
  successful: "Payment verified and your package is now active.",
  pending: "Payment is still pending. Creator access remains locked until payment verification completes.",
  failed: "The payment was not completed. No package was activated.",
  cancelled: "The payment was cancelled. No package was activated.",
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
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13px] shadow-xs ${
            payment === "successful"
              ? "border-emerald-200 bg-emerald-50 text-emerald-950"
              : "border-amber-200 bg-amber-50 text-amber-950"
          }`}
          role="status"
        >
          <div className="flex items-center gap-2.5">
            {payment === "successful"
              ? <CheckCircle2 size={16} className="shrink-0 text-emerald-700" aria-hidden="true" />
              : <Info size={16} className="shrink-0 text-amber-700" aria-hidden="true" />}
            <span className="font-medium">{paymentMessage}</span>
          </div>
          <div className="flex items-center gap-3 text-[13px] font-semibold">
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

      <section
        className="relative overflow-hidden rounded-2xl border border-[#2a3f32] bg-gradient-to-br from-[#14231a] via-[#1a3023] to-[#111e16] p-6 text-white shadow-[0_14px_38px_rgba(20,35,26,0.14)] sm:p-7"
        aria-labelledby="overview-hero-title"
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold tracking-[0.06em] text-lime">
              <span className="size-1.5 rounded-full bg-lime" aria-hidden="true" />
              HIRING WORKSPACE
            </p>
            <h1
              id="overview-hero-title"
              className="mt-3.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.03em] text-white sm:text-[32px]"
            >
              Welcome back, {profile.companyName}
            </h1>
            <p className="mt-1.5 text-sm text-white/70">
              {profile.industry} · {profile.location}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/brand/dashboard/creators"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-lime px-4 text-[13.5px] font-semibold text-[#14231a] shadow-xs transition hover:bg-[#e5ff85]"
              >
                <Search size={15} aria-hidden="true" />
                Discover creators
              </Link>
              <Link
                href="/brand/dashboard/subscriptions"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-[13.5px] font-medium text-white transition hover:bg-white/15"
              >
                <CreditCard size={15} aria-hidden="true" />
                Manage plan
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-white/12 bg-white/[0.07] p-4 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/60">
                Access plan
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  activeSubscription
                    ? "bg-lime text-[#14231a]"
                    : "border border-white/20 bg-white/10 text-white"
                }`}
              >
                {activeSubscription ? "Active" : "Free tier"}
              </span>
            </div>
            <p className="mt-2 font-display text-xl font-semibold text-white">
              {activeSubscription ? activeSubscription.packageName : "Free daily access"}
            </p>
            {activeSubscription ? (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-xs text-white/75 tabular-nums">
                  <span>{unlocksRemaining} unlocks remaining</span>
                  <span>{unlocksUsed} / {unlockLimit}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-lime transition-all"
                    style={{ width: `${unlockUsagePercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-white/60">
                  Active until {formatShortDate(new Date(activeSubscription.expiresAt))}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs leading-5 text-white/70">
                Explore {dailyFreeCount} rotating creators daily, or pick an eSewa / Khalti package to unlock more.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Workspace summary">
        <article className="rounded-2xl border border-[#dfe6d5] bg-white p-5 shadow-[0_2px_10px_rgba(20,35,26,0.03)] transition hover:border-[#c2d1b1]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-stone-500">Current plan</p>
            <span className="grid size-8 place-items-center rounded-lg bg-[#edf4df] text-[#14231a]">
              <Sparkles size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">
            {activeSubscription ? activeSubscription.packageName : "Free access"}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {activeSubscription
              ? `Expires ${formatShortDate(new Date(activeSubscription.expiresAt))}`
              : `${dailyFreeCount} rotating profiles daily`}
          </p>
        </article>

        <article className="rounded-2xl border border-[#dfe6d5] bg-white p-5 shadow-[0_2px_10px_rgba(20,35,26,0.03)] transition hover:border-[#c2d1b1]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-stone-500">Profile unlocks</p>
            <span className="grid size-8 place-items-center rounded-lg bg-[#eef2fb] text-[#28427a]">
              <CreditCard size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
            {activeSubscription ? `${unlocksRemaining} left` : "0 paid"}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {activeSubscription ? (
              `${unlocksUsed} of ${unlockLimit} package unlocks used`
            ) : (
              <Link href="/brand/dashboard/subscriptions#package-access" className="font-semibold text-[#14231a] underline underline-offset-4">
                Compare packages
              </Link>
            )}
          </p>
        </article>

        <article className="rounded-2xl border border-[#dfe6d5] bg-white p-5 shadow-[0_2px_10px_rgba(20,35,26,0.03)] transition hover:border-[#c2d1b1]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-stone-500">Creator directory</p>
            <span className="grid size-8 place-items-center rounded-lg bg-[#f3effb] text-[#4c3896]">
              <Users size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
            {totalPublicCreators}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {totalPublicCreators === 1 ? "Eligible public profile" : "Eligible public profiles"} · {dailyFreeCount} free today
          </p>
        </article>

        <article className="rounded-2xl border border-[#dfe6d5] bg-white p-5 shadow-[0_2px_10px_rgba(20,35,26,0.03)] transition hover:border-[#c2d1b1]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-stone-500">Unread updates</p>
            <span className="grid size-8 place-items-center rounded-lg bg-[#fff3ec] text-[#9a3d20]">
              <Bell size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
            {unreadCount}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            <Link href="/brand/dashboard/notifications" className="font-semibold text-[#14231a] underline underline-offset-4">
              {unreadCount > 0 ? "Review alerts" : "Notification history"}
            </Link>
          </p>
        </article>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
        <section
          className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_2px_10px_rgba(20,35,26,0.03)]"
          aria-labelledby="recent-conversations-title"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#edf1e7] bg-[#fafcf8] px-5 py-4">
            <div>
              <h2 id="recent-conversations-title" className="font-display text-base font-semibold text-ink">
                Recent conversations
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Direct outreach threads with creators.
              </p>
            </div>
            <Link
              href="/brand/dashboard/messages"
              className="inline-flex items-center gap-1 rounded-lg border border-[#dbe3d1] bg-white px-3 py-1.5 text-xs font-semibold text-[#14231a] transition hover:border-[#b7c7a5]"
            >
              Open inbox <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {recentConversations.length > 0 ? (
            <ul className="divide-y divide-[#eef2e8]">
              {recentConversations.map((thread) => (
                <li key={thread.id}>
                  <Link
                    href={`/brand/dashboard/messages?conversationId=${encodeURIComponent(thread.id)}`}
                    className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-[#f7faf2]"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14231a] text-xs font-bold text-lime">
                        {thread.creatorName.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-ink">{thread.creatorName}</p>
                          <span className="hidden rounded-md bg-[#edf4df] px-2 py-0.5 text-[11px] font-medium text-[#14231a] sm:inline-block">
                            {thread.contentCategory}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[13px] text-stone-500">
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
            <div className="px-5 py-12 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-xl bg-[#edf4df] text-[#14231a]">
                <MessageSquareText size={20} aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">No conversations started yet</p>
              <p className="mx-auto mt-1 max-w-[340px] text-[13px] text-stone-500">
                Open any accessible creator profile from discovery to send your first collaboration message.
              </p>
              <Link
                href="/brand/dashboard/creators"
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#14231a] px-4 text-xs font-semibold text-white transition hover:bg-[#1e3528]"
              >
                Explore creators <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section
            className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_2px_10px_rgba(20,35,26,0.03)]"
            aria-labelledby="company-details-title"
          >
            <div className="border-b border-[#edf1e7] bg-[#fafcf8] px-5 py-3.5">
              <h2 id="company-details-title" className="font-display text-base font-semibold text-ink">
                Hiring profile
              </h2>
            </div>
            <dl className="divide-y divide-[#eef2e8] px-5 py-1 text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-stone-500">Organization</dt>
                <dd className="truncate font-semibold text-ink">{profile.companyName}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-stone-500">Category</dt>
                <dd className="truncate rounded-md bg-[#edf4df] px-2 py-0.5 text-xs font-semibold text-[#14231a]">
                  {profile.industry}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-stone-500">Location</dt>
                <dd className="inline-flex items-center gap-1.5 truncate font-medium text-ink">
                  <MapPin size={13} className="text-stone-400" aria-hidden="true" />
                  {profile.location}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-stone-500">Website</dt>
                <dd className="truncate">
                  {profile.website ? (
                    <a
                      href={profile.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#14231a] underline underline-offset-4 hover:opacity-80"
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

          <section
            className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_2px_10px_rgba(20,35,26,0.03)]"
            aria-labelledby="quick-links-title"
          >
            <div className="border-b border-[#edf1e7] bg-[#fafcf8] px-5 py-3.5">
              <h2 id="quick-links-title" className="font-display text-base font-semibold text-ink">
                Quick actions
              </h2>
            </div>
            <div className="divide-y divide-[#eef2e8]">
              <Link
                href="/brand/dashboard/messages"
                className="flex items-center justify-between px-5 py-3 text-[13px] font-medium text-stone-700 transition hover:bg-[#f7faf2] hover:text-[#14231a]"
              >
                <span>Open creator messages</span>
                <ArrowUpRight size={14} className="text-stone-400" aria-hidden="true" />
              </Link>
              <Link
                href="/brand/dashboard/subscriptions#package-access"
                className="flex items-center justify-between px-5 py-3 text-[13px] font-medium text-stone-700 transition hover:bg-[#f7faf2] hover:text-[#14231a]"
              >
                <span>Compare eSewa &amp; Khalti plans</span>
                <ArrowUpRight size={14} className="text-stone-400" aria-hidden="true" />
              </Link>
              <Link
                href="/brand/dashboard/notifications"
                className="flex items-center justify-between px-5 py-3 text-[13px] font-medium text-stone-700 transition hover:bg-[#f7faf2] hover:text-[#14231a]"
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
