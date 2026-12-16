import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { eq, isNotNull } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowUpRight, MapPin, PencilLine, UserRound } from "lucide-react";
import AuthShell from "../../components/auth-shell";
import ConversationInbox from "../../components/conversation-inbox";
import DeleteAccountButton from "../../components/delete-account-button";
import ProfileVisibilityToggle from "../../components/profile-visibility-toggle";
import SignOutButton from "../../components/sign-out-button";
import SocialAccountVisibilityToggle from "../../components/social-account-visibility-toggle";
import SocialPlatformLogo, { getPlatformAccentBarClass } from "../../components/social-platform-logo";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles, socialAccounts } from "@/lib/db/schema";
import {
  formatCompactCount,
  formatMetricPercent,
  getEngagementMetricLabel,
  getEngagementRating,
  getFollowerMetricLabel,
  parseSocialMetrics,
} from "@/lib/social-metrics";

function formatSocialPlatform(platform: string) {
  const platformNames: Record<string, string> = {
    youtube: "YouTube",
    facebook: "Facebook",
    instagram: "Instagram",
    tiktok: "TikTok",
  };
  return platformNames[platform.toLowerCase()] ?? platform;
}

export const metadata: Metadata = {
  title: "Creator dashboard | Influ Market",
  description: "Manage your creator profile and partnership messages.",
  robots: { index: false, follow: false },
};

export default async function InfluencerDashboardPage() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login/influencer");
  if (session.user.role === "ADMIN") redirect("/admin");
  if (session.user.role !== "USER" || session.user.accountType !== "INFLUENCER") redirect("/brand/dashboard");

  const db = getDatabase();
  const [profile] = await db
    .select({
      id: creatorProfiles.id,
      username: creatorProfiles.username,
      displayName: creatorProfiles.displayName,
      location: creatorProfiles.location,
      contentCategory: creatorProfiles.contentCategory,
      bio: creatorProfiles.bio,
      contactEmail: creatorProfiles.contactEmail,
      showContactEmail: creatorProfiles.showContactEmail,
      isPublic: creatorProfiles.isPublic,
      videoLinks: creatorProfiles.videoLinks,
      hasProfileImage: isNotNull(creatorProfiles.profileImageData),
    })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.userId, session.user.id))
    .limit(1);

  if (!profile) {
    const usernameSuggestion = (session.user.name || session.user.email.split("@")[0])
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 30);
    const suggestedUsername = usernameSuggestion.length >= 3 ? usernameSuggestion : "creator";

    return (
      <AuthShell backHref="/" backLabel="Marketplace home">
        <main className="mx-auto w-full max-w-[1080px]" aria-labelledby="creator-dashboard-title">
          <section className="relative overflow-hidden rounded-xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-6 text-white shadow-[0_24px_70px_rgba(20,35,26,.22)] sm:p-9">
            <span className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-lime/20 blur-3xl" aria-hidden="true" />
            <div className="relative">
              <div className="flex items-start justify-between gap-4">
                <span className="inline-flex rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-lime">YOUR CREATOR SPACE</span>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <DeleteAccountButton />
                  <SignOutButton />
                </div>
              </div>
              <h1 id="creator-dashboard-title" className="mb-3 mt-4 font-display text-[clamp(34px,5vw,48px)] font-semibold leading-tight tracking-[-2px] text-white">
                Welcome, {session.user.name}.
              </h1>
              <p className="max-w-[570px] text-[12px] leading-7 text-white/65">
                Your account is ready, but brands cannot discover you until you create a profile and make it public.
              </p>
              <div className="mt-6 max-w-[500px] rounded-xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
                <span className="text-[8px] font-bold tracking-[1.2px] text-lime/80">SUGGESTED USERNAME</span>
                <p className="mt-1 text-[15px] font-semibold text-white">@{suggestedUsername}</p>
                <p className="mt-1 text-[9px] text-white/60">You can change this when creating your public profile.</p>
              </div>
              <Link
                className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-md bg-lime px-4 text-[10px] font-bold text-[#14231a] transition hover:bg-white"
                href="/influencer/profile?create=1"
              >
                Create public profile <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </section>
          <ConversationInbox viewerUserId={session.user.id} viewerRole="influencer" />
        </main>
      </AuthShell>
    );
  }

  const accounts = await db
    .select({
      platform: socialAccounts.platform,
      handle: socialAccounts.handle,
      profileUrl: socialAccounts.profileUrl,
      isVisible: socialAccounts.isVisible,
      metrics: socialAccounts.metrics,
    })
    .from(socialAccounts)
    .where(eq(socialAccounts.creatorProfileId, profile.id));
  const parsedAccounts = accounts.map((account) => ({
    ...account,
    platformLabel: formatSocialPlatform(account.platform),
    parsedMetrics: parseSocialMetrics(account.metrics),
  }));
  const hasAnyMetrics = parsedAccounts.some(
    ({ parsedMetrics }) =>
      (parsedMetrics.followerCount !== null && parsedMetrics.followerCount !== undefined) ||
      (parsedMetrics.averageViews !== null && parsedMetrics.averageViews !== undefined) ||
      (parsedMetrics.averageLikes !== null && parsedMetrics.averageLikes !== undefined),
  );
  const profilePicture = profile.hasProfileImage
    ? `/api/creators/${encodeURIComponent(profile.username)}/image`
    : null;

  return (
    <AuthShell backHref="/" backLabel="Marketplace home">
      <main className="mx-auto w-full max-w-[1160px]" aria-labelledby="creator-dashboard-title">
        <header className="relative mb-6 flex flex-wrap items-end justify-between gap-5 overflow-hidden rounded-xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-6 text-white shadow-[0_24px_70px_rgba(20,35,26,.2)] sm:p-8">
          <span className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-lime/20 blur-3xl" aria-hidden="true" />
          <div className="relative flex w-full items-start justify-between gap-4">
            <div className="pr-2">
              <span className="inline-flex rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-lime">YOUR CREATOR SPACE</span>
              <h1 id="creator-dashboard-title" className="mb-3 mt-4 font-display text-[clamp(34px,5vw,48px)] font-semibold leading-tight tracking-[-2px] text-white">
                Welcome, {profile.displayName}.
              </h1>
              <p className="max-w-[570px] text-[12px] leading-7 text-white/65">
                Manage your profile visibility and keep up with partnership messages from hiring teams.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <DeleteAccountButton />
              <SignOutButton />
            </div>
          </div>
          <div className="relative flex flex-wrap gap-2">
            <ProfileVisibilityToggle isPublic={profile.isPublic} />
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 text-[9px] font-bold text-white transition hover:bg-white/20" href={`/influencers/${encodeURIComponent(profile.username)}`}>
              Preview profile <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-md bg-lime px-3 text-[9px] font-bold text-[#14231a] transition hover:bg-white" href="/influencer/profile?edit=1">
              <PencilLine size={13} aria-hidden="true" /> Manage profile &amp; handles
            </Link>
          </div>
        </header>

        <section className="relative isolate overflow-hidden rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 text-white shadow-[0_24px_70px_rgba(20,35,26,.2)] sm:p-8">
          <span className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-lime/15 blur-3xl" aria-hidden="true" />
          <div className="relative z-10 grid items-center gap-8 sm:grid-cols-[minmax(220px,300px)_minmax(0,1fr)]">
            <div className="relative mx-auto">
              <span className="absolute -inset-7 rounded-full bg-lime/20 blur-2xl" aria-hidden="true" />
              <span className="absolute -inset-3 translate-x-3 rounded-full bg-[#d5c1dc]/30 blur-xl" aria-hidden="true" />
              <span className="absolute -inset-3 rotate-[6deg] rounded-full border border-white/25" aria-hidden="true" />
              <span className="relative grid size-[230px] place-items-center overflow-hidden rounded-full border-[7px] border-white bg-[#f3edf4] text-stone-400 shadow-[0_24px_60px_rgba(0,0,0,.35)] ring-1 ring-white/30 sm:size-[270px]">
                {profilePicture ? (
                  <Image
                    src={profilePicture}
                    alt={`${profile.displayName} profile picture`}
                    fill
                    sizes="(max-width: 640px) 230px, 270px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <UserRound size={36} aria-hidden="true" />
                )}
              </span>
              {!profilePicture && (
                <p className="relative mt-3 max-w-[260px] text-center text-[9px] leading-5 text-white/65">
                  Add a profile photo with Manage profile &amp; handles.
                </p>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[8px] font-bold tracking-[1.5px] text-lime">
                  {profile.isPublic ? "YOUR PUBLIC PROFILE" : "PRIVATE · ONLY YOU CAN SEE THIS"}
                </p>
                <span className="rounded-full border border-lime/25 bg-lime/15 px-3 py-1.5 text-[8px] font-bold tracking-wide text-lime">
                  {profile.contentCategory.toUpperCase()}
                </span>
              </div>
              <h2 className="mt-3 font-display text-[clamp(28px,4vw,40px)] font-semibold leading-tight tracking-[-1.4px] text-white">
                {profile.displayName}
              </h2>
              <p className="mt-1 text-[11px] text-white/65">@{profile.username}</p>
              <p className="mt-4 inline-flex items-center gap-1.5 text-[10px] text-white/65">
                <MapPin size={14} aria-hidden="true" /> {profile.location}
              </p>
              <p className="mt-5 border-t border-white/15 pt-4 whitespace-pre-line text-[11px] leading-6 text-white/80">
                {profile.bio || "Add a bio to tell hiring teams what you create."}
              </p>
              <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
                <p className="text-[8px] font-bold tracking-[1.2px] text-lime/80">COLLABORATION EMAIL</p>
                <p className="mt-1 break-all text-[10px] font-semibold text-white">{profile.contactEmail}</p>
                <p className="mt-1 text-[9px] text-white/55">{profile.showContactEmail ? "Shown on your public profile" : "Private on your public profile"}</p>
              </div>
            </div>
          </div>
        </section>

        <div className={`mt-5 grid gap-5 ${profile.videoLinks.length ? "lg:grid-cols-[1.1fr_.9fr]" : ""}`}>
          <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_16px_44px_rgba(38,42,32,.06)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[8px] font-bold tracking-[1.5px] text-green-800">CONNECTED CHANNELS</p>
                <h2 className="mt-1 font-display text-[21px] font-semibold tracking-[-.6px] text-ink">
                  Social media &amp; metrics
                </h2>
              </div>
              {parsedAccounts.length > 0 && !hasAnyMetrics && (
                <Link
                  className="rounded-full border border-[#dce6cf] bg-[#f6f9f2] px-3 py-1.5 text-[9px] font-bold text-green-900 transition hover:bg-[#eaf2df]"
                  href="/influencer/profile?edit=1"
                >
                  Add metrics
                </Link>
              )}
            </div>

            {parsedAccounts.length ? (
              <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                {parsedAccounts.map((account) => {
                  const rating = getEngagementRating(account.parsedMetrics.engagementRate);
                  const pillClass =
                    rating?.tone === "excellent"
                      ? "bg-[#14251b] text-lime"
                      : rating?.tone === "good"
                        ? "bg-[#e3f0d3] text-green-950"
                        : rating?.tone === "average"
                          ? "bg-stone-200 text-stone-700"
                          : "bg-amber-100 text-amber-900";

                  return (
                    <li
                      className="relative overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-4 shadow-[0_10px_28px_rgba(20,37,27,.04)] transition hover:border-stone-300 hover:shadow-[0_16px_38px_rgba(20,37,27,.08)]"
                      key={account.platform}
                    >
                      <div
                        aria-hidden="true"
                        className={`absolute inset-x-0 top-0 h-[3px] ${getPlatformAccentBarClass(account.platformLabel)}`}
                      />

                      <div className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <SocialPlatformLogo platform={account.platformLabel} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-display text-[13px] font-bold text-ink">
                              {account.platformLabel}
                            </p>
                            {account.handle && (
                              <p className="mt-0.5 truncate text-[10px] text-stone-500">{account.handle}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-2">
                          <SocialAccountVisibilityToggle
                            platform={account.platformLabel}
                            isVisible={account.isVisible}
                          />
                          {account.profileUrl && (
                            <a
                              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-[#fafbf8] px-2.5 py-1 text-[9px] font-bold text-ink transition hover:border-stone-300 hover:bg-stone-100"
                              href={account.profileUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              View <ArrowUpRight size={11} aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </div>

                      <dl className="mt-3 grid grid-cols-2 gap-2 text-[9px]">
                        <div className="rounded-lg border border-[#e3e8dc] bg-[#f8faf5] px-2.5 py-2">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-500">
                            {getFollowerMetricLabel(account.platformLabel).toUpperCase()}
                          </dt>
                          <dd className="mt-0.5 font-display text-[15px] font-bold text-ink">
                            {account.parsedMetrics.followerCount !== null && account.parsedMetrics.followerCount !== undefined
                              ? formatCompactCount(account.parsedMetrics.followerCount)
                              : "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-[#e3e8dc] bg-[#f8faf5] px-2.5 py-2">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-500">AVG. VIEWS</dt>
                          <dd className="mt-0.5 font-display text-[15px] font-bold text-ink">
                            {account.parsedMetrics.averageViews !== null && account.parsedMetrics.averageViews !== undefined
                              ? formatCompactCount(account.parsedMetrics.averageViews)
                              : "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-[#e3e8dc] bg-[#f8faf5] px-2.5 py-2">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-500">AVG. LIKES</dt>
                          <dd className="mt-0.5 font-display text-[15px] font-bold text-ink">
                            {account.parsedMetrics.averageLikes !== null && account.parsedMetrics.averageLikes !== undefined
                              ? formatCompactCount(account.parsedMetrics.averageLikes)
                              : "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-[#e3e8dc] bg-[#f8faf5] px-2.5 py-2">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-500">
                            {getEngagementMetricLabel().toUpperCase()}
                          </dt>
                          <dd className="mt-0.5 flex flex-wrap items-center gap-1 font-display text-[15px] font-bold text-ink">
                            <span>
                              {account.parsedMetrics.engagementRate !== null && account.parsedMetrics.engagementRate !== undefined
                                ? formatMetricPercent(account.parsedMetrics.engagementRate)
                                : "—"}
                            </span>
                            {rating && (
                              <span className={`rounded-full px-1.5 py-0.5 font-sans text-[8px] font-bold ${pillClass}`}>
                                {rating.label}
                              </span>
                            )}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-[10px] leading-5 text-stone-500">Add social media links to help hiring teams find your work.</p>
            )}
          </article>

          {profile.videoLinks.length > 0 && (
            <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_16px_44px_rgba(38,42,32,.06)] sm:p-6">
              <p className="text-[8px] font-bold tracking-[1.5px] text-green-800">FEATURED WORK</p>
              <h2 className="mt-1 font-display text-[21px] font-semibold tracking-[-.6px] text-ink">Video links</h2>
              <ul className="mt-4 space-y-3">
                {profile.videoLinks.map((videoLink) => (
                  <li className="rounded-xl border border-[#e3e8dc] bg-[#f7faf4] p-4" key={videoLink}>
                    <a className="inline-flex items-center gap-1.5 text-[9px] font-semibold text-green-900 underline underline-offset-4" href={videoLink} target="_blank" rel="noreferrer">
                      View featured video <ArrowUpRight size={12} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </article>
          )}
        </div>

        <ConversationInbox viewerUserId={session.user.id} viewerRole="influencer" />
      </main>
    </AuthShell>
  );
}
