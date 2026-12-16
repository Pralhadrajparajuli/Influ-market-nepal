"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowUpRight,
  LockKeyhole,
  Mail,
  MapPin,
  MessageCircle,
  UserRound,
  X,
} from "lucide-react";
import {
  formatCompactCount,
  formatMetricPercent,
  getEngagementMetricLabel,
  getEngagementRating,
  getFollowerMetricLabel,
} from "@/lib/social-metrics";
import BrandMark from "./brand-mark";
import CreatorChat from "./creator-chat";
import { type CreatorProfile } from "./creator-profile-data";
import { getMarketplaceCreator, marketplaceCreators } from "./creator-marketplace-data";
import SocialPlatformLogo, { getPlatformAccentBarClass } from "./social-platform-logo";
import { z } from "zod";

const publicCreatorMetricsSchema = z.object({
  followerCount: z.number().nullable(),
  averageViews: z.number().nullable(),
  averageLikes: z.number().nullable(),
  engagementRate: z.number().nullable(),
});

const publicCreatorSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  location: z.string(),
  contactEmail: z.string(),
  showContactEmail: z.boolean(),
  bio: z.string(),
  contentCategory: z.string(),
  profilePicture: z.string(),
  videoLinks: z.array(z.string()),
  socialAccounts: z.array(z.object({
    platform: z.enum(["YouTube", "Facebook", "Instagram", "TikTok"]),
    handle: z.string(),
    profileUrl: z.string(),
    metrics: publicCreatorMetricsSchema.optional(),
  })),
});

const publicCreatorResponseSchema = z.object({
  creators: z.array(publicCreatorSchema),
  hasPackage: z.boolean().optional(),
});

type CreatorPublicProfileProps = {
  username: string;
  isOwner?: boolean;
  isHiringTeam?: boolean;
  viewerUserId?: string;
  initialProfile?: CreatorProfile;
  isLocked?: boolean;
  hasActivePackage?: boolean;
  creatorProfileId?: string;
};

export default function CreatorPublicProfile({
  username,
  isOwner = false,
  isHiringTeam = false,
  viewerUserId,
  initialProfile,
  isLocked = false,
  hasActivePackage = false,
  creatorProfileId,
}: CreatorPublicProfileProps) {
  const sampleProfile = getMarketplaceCreator(username);
  const router = useRouter();
  const [profile, setProfile] = useState<CreatorProfile | null>(
    isLocked ? null : initialProfile ?? sampleProfile ?? null,
  );
  const [loadError, setLoadError] = useState("");
  const [hasPackage, setHasPackage] = useState(false);
  const [isDatabaseProfile, setIsDatabaseProfile] = useState(Boolean(initialProfile));
  const [isLoadingProfile, setIsLoadingProfile] = useState(!isLocked && !initialProfile && !sampleProfile);
  const [isStartingConversation, setIsStartingConversation] = useState(false);
  const [isUnlockingProfile, setIsUnlockingProfile] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isChatWidgetOpen, setIsChatWidgetOpen] = useState(false);
  const [conversationNotice, setConversationNotice] = useState("");
  const [unlockNotice, setUnlockNotice] = useState("");
  const marketplaceIndex = marketplaceCreators.findIndex((creator) => creator.username === username);
  const isLockedMarketplaceProfile = !isDatabaseProfile && marketplaceIndex >= 2 && !hasPackage;

  useEffect(() => {
    let active = true;
    const currentSampleProfile = getMarketplaceCreator(username);
    setLoadError("");
    setActiveConversationId(null);
    setIsChatWidgetOpen(false);
    setConversationNotice("");
    setUnlockNotice("");
    if (isLocked) {
      setProfile(null);
      setIsLoadingProfile(false);
      setIsDatabaseProfile(true);
      return () => {
        active = false;
      };
    }
    setProfile(initialProfile ?? currentSampleProfile ?? null);
    setIsDatabaseProfile(Boolean(initialProfile));

    if (initialProfile) {
      setIsLoadingProfile(false);
      return () => {
        active = false;
      };
    }

    setIsLoadingProfile(!currentSampleProfile);

    void fetch(`/api/creators?username=${encodeURIComponent(username)}`, { cache: "no-store" })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          const errorMessage =
            typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
              ? result.error
              : "Creator profile could not be loaded.";
          throw new Error(errorMessage);
        }
        const parsed = publicCreatorResponseSchema.safeParse(result);
        if (!parsed.success) throw new Error("The creator profile response was invalid.");
        if (!active) return;
        setHasPackage(parsed.data.hasPackage ?? false);
        const creator = parsed.data.creators[0];

        if (creator) {
          setProfile({
            ...creator,
            socialAccounts: creator.socialAccounts,
          });
          setIsDatabaseProfile(true);
        } else {
          setProfile(currentSampleProfile ?? null);
          setIsDatabaseProfile(false);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error("Could not load creator profile from the account database.", error);
        setLoadError(error instanceof Error ? error.message : "Creator profile could not be loaded.");
        setProfile(currentSampleProfile ?? null);
        setIsDatabaseProfile(false);
      })
      .finally(() => {
        if (active) setIsLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [initialProfile, isLocked, username]);

  async function startConversation() {
    if (!isHiringTeam || !viewerUserId) {
      setConversationNotice("Sign in as a hiring team to message this creator.");
      return;
    }

    setIsStartingConversation(true);
    setConversationNotice("");
    try {
      const response = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorUsername: username }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Unable to start a conversation.";
        setConversationNotice(errorMessage);
        return;
      }
      if (typeof result !== "object" || result === null || !("conversationId" in result) || typeof result.conversationId !== "string") {
        setConversationNotice("The conversation response was invalid. Please try again.");
        return;
      }
      setActiveConversationId(result.conversationId);
    } catch (error) {
      console.error("Could not start creator conversation.", error);
      setConversationNotice("We couldn’t start a conversation. Check your connection and try again.");
    } finally {
      setIsStartingConversation(false);
    }
  }

  async function unlockCreatorProfile() {
    if (!creatorProfileId) return;
    setIsUnlockingProfile(true);
    setUnlockNotice("");
    try {
      const response = await fetch("/api/creator-unlocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorProfileId }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Unable to unlock this creator profile.";
        setUnlockNotice(errorMessage);
        return;
      }
      router.refresh();
    } catch (error) {
      console.error("Could not unlock creator profile.", error);
      setUnlockNotice("We couldn’t unlock this profile. Check your connection and try again.");
    } finally {
      setIsUnlockingProfile(false);
    }
  }

  return (
    <div className="min-h-svh bg-[#f5f7f2]">
      <header className="mx-auto flex h-[76px] w-full max-w-[1160px] items-center justify-between border-b border-[#dce5d2] px-5 sm:px-8">
        <BrandMark />
        <Link
          className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold text-stone-600 transition hover:bg-white hover:text-green-900"
          href={isOwner ? "/influencer/dashboard" : isHiringTeam ? "/brand/dashboard" : "/login"}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {isOwner ? "Creator dashboard" : isHiringTeam ? "Back to dashboard" : "Sign in"}
        </Link>
      </header>

      <main className="mx-auto max-w-[1160px] px-5 py-8 sm:px-8 sm:py-12">
        {isLocked ? (
          <section className="mx-auto max-w-[540px] rounded-md border border-stone-200 bg-white p-7 text-center sm:p-9">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-stone-100 text-stone-500">
              <LockKeyhole size={21} aria-hidden="true" />
            </span>
            <p className="mt-5 text-[9px] font-bold tracking-[1.6px] text-[#704b76]">FULL PROFILE LOCKED</p>
            <h1 className="mt-2 font-display text-[28px] font-semibold tracking-[-1px] text-ink">Unlock creator details</h1>
            <p className="mt-3 text-[11px] leading-6 text-stone-500">
              {hasActivePackage
                ? "Unlock this creator using your active package. Previously unlocked profiles are restored automatically after renewal."
                : "Purchase or renew a package to view this profile. Your previous unlock history is saved."}
            </p>
            {isHiringTeam && hasActivePackage ? (
              <button
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-sm bg-ink px-4 text-[10px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
                type="button"
                onClick={() => void unlockCreatorProfile()}
                disabled={isUnlockingProfile}
              >
                <LockKeyhole size={14} aria-hidden="true" />
                {isUnlockingProfile ? "Unlocking…" : "Unlock creator profile"}
              </button>
            ) : (
              <Link
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-sm bg-ink px-4 text-[10px] font-bold text-white"
                href={isHiringTeam ? "/brand/dashboard#package-access" : "/login/brand"}
              >
                {isHiringTeam ? "View package options" : "Sign in to continue"} <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            )}
            {unlockNotice && <p className="mt-4 text-[10px] text-red-700" role="alert">{unlockNotice}</p>}
          </section>
        ) : isLockedMarketplaceProfile ? (
          <section className="mx-auto max-w-[540px] rounded-md border border-stone-200 bg-white p-7 text-center sm:p-9">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-stone-100 text-stone-500">
              <LockKeyhole size={21} aria-hidden="true" />
            </span>
            <p className="mt-5 text-[9px] font-bold tracking-[1.6px] text-[#704b76]">FULL PROFILE LOCKED</p>
            <h1 className="mt-2 font-display text-[28px] font-semibold tracking-[-1px] text-ink">Unlock creator details</h1>
            <p className="mt-3 text-[11px] leading-6 text-stone-500">
              Paid creator packages are planned, but checkout is not available yet. Review the proposed plans from your hiring dashboard.
            </p>
            <Link className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-sm bg-ink px-4 text-[10px] font-bold text-white" href="/brand/dashboard">
              Go to dashboard <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </section>
        ) : profile ? (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <p className="inline-flex rounded-full bg-[#e8f0db] px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-green-900">
                {isDatabaseProfile ? "CREATOR PROFILE" : "CREATOR PROFILE · SAMPLE PREVIEW"}
              </p>
              {!isDatabaseProfile && (
                <p className="rounded-full border border-[#e9dfe8] bg-white px-3 py-1.5 text-[8px] font-semibold text-stone-500">
                  Demo profile preview — not connected to a creator account
                </p>
              )}
            </div>

            {loadError && (
              <p className="mb-4 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[10px] text-amber-900" role="status">{loadError}</p>
            )}

            <section className="space-y-7" aria-label="Creator profile and partnership contact">
              <div className="relative isolate grid items-center gap-6 overflow-hidden rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 shadow-[0_24px_70px_rgba(20,35,26,.2)] sm:gap-12 sm:p-8 lg:gap-14 lg:p-10 sm:grid-cols-[minmax(200px,240px)_minmax(0,1fr)] lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
                <span className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-lime/20 blur-3xl" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-24 left-[28%] size-60 rounded-full bg-[#9c7aa8]/15 blur-3xl" aria-hidden="true" />
                <div className="relative z-10 mx-auto sm:mx-0">
                  <span className="absolute -inset-8 rounded-full bg-lime/20 blur-2xl" aria-hidden="true" />
                  <span className="absolute -inset-3 translate-x-4 rounded-full bg-[#d5c1dc]/30 blur-xl" aria-hidden="true" />
                  <span className="absolute -inset-3 rotate-[6deg] rounded-full border border-white/25" aria-hidden="true" />
                  <div
                    className="relative grid h-[270px] w-[270px] place-items-center overflow-hidden rounded-full border-[7px] border-white bg-[#f3edf4] text-stone-400 shadow-[0_24px_60px_rgba(0,0,0,.35)] ring-1 ring-white/30 sm:h-[240px] sm:w-[240px] lg:h-[340px] lg:w-[340px] xl:h-[380px] xl:w-[380px]"
                  >
                    {profile.profilePicture ? (
                      <Image
                        src={profile.profilePicture}
                        alt={`${profile.displayName} profile picture`}
                        fill
                        sizes="(max-width: 640px) 270px, (max-width: 1024px) 240px, (max-width: 1280px) 340px, 380px"
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <UserRound size={44} aria-hidden="true" />
                    )}
                  </div>
                </div>

                <div className="relative z-10 min-w-0 text-center sm:text-left">
                  <span className="inline-flex rounded-full border border-lime/25 bg-lime/15 px-4 py-2 text-[8px] font-bold tracking-[1.3px] text-lime">
                    {profile.contentCategory.toUpperCase()}
                  </span>
                  <h1 className="mt-3 font-display text-[clamp(30px,4vw,42px)] font-semibold tracking-[-1.6px] text-white">{profile.displayName}</h1>
                  <p className="mt-1 text-[10px] text-white/65">@{profile.username}</p>
                  <p className="mt-3 inline-flex items-center gap-1.5 text-[9px] text-white/65">
                    <MapPin size={13} aria-hidden="true" /> {profile.location}
                  </p>
                  <p className="mt-5 border-t border-white/15 pt-4 whitespace-pre-line text-[11px] leading-6 text-white/80">
                    {profile.bio}
                  </p>
                </div>
              </div>

              <aside className={`grid gap-4 ${isDatabaseProfile && !isOwner ? "md:grid-cols-2" : ""}`}>
                <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_16px_44px_rgba(38,42,32,.06)] sm:p-6" aria-labelledby="partnership-title">
                  <p className="text-[8px] font-bold tracking-[1.5px] text-green-800">LET’S MAKE SOMETHING GOOD</p>
                  <h2 id="partnership-title" className="mb-2 mt-2 font-display text-[21px] font-semibold tracking-[-.7px] text-ink">Work with {profile.displayName.split(" ")[0]}</h2>
                  <p className="mb-4 text-[10px] leading-5 text-stone-500">
                    For campaign ideas, product partnerships, and thoughtful collaborations.
                  </p>
                  {profile.showContactEmail ? (
                    <>
                      <a className="flex min-h-[43px] items-center justify-center gap-2 rounded-md bg-[#14231a] px-4 text-[10px] font-bold text-white transition hover:bg-green-900" href={`mailto:${profile.contactEmail}`}>
                        <Mail size={14} aria-hidden="true" /> {profile.contactEmail} <ArrowUpRight size={13} aria-hidden="true" />
                      </a>
                      {!isDatabaseProfile && <p className="mt-2 text-center text-[8px] leading-4 text-stone-400">Sample contact address for this demo profile.</p>}
                    </>
                  ) : (
                    <p className="rounded-lg border border-[#e3e8dc] bg-[#f6f9f2] px-3 py-3 text-center text-[10px] text-stone-500">
                      Collaboration email is hidden.
                    </p>
                  )}
                </section>

                {!isDatabaseProfile ? (
                  <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_16px_44px_rgba(38,42,32,.06)]">
                    <p className="text-[10px] leading-5 text-stone-500">This is a sample profile and is not connected to a messaging account.</p>
                  </section>
                ) : null}
              </aside>
            </section>

            <section className="mt-8" aria-labelledby="platforms-title">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[8px] font-bold tracking-[1.5px] text-green-800">CONNECTED CHANNELS</p>
                  <h2 id="platforms-title" className="mt-1 font-display text-[22px] font-semibold tracking-[-.8px] text-ink">
                    Social media &amp; audience metrics
                  </h2>
                </div>
              </div>

              {profile.socialAccounts.length ? (
                <div className="grid gap-5 md:grid-cols-2">
                  {profile.socialAccounts.map((account) => {
                    const hasAccountMetrics =
                      account.metrics &&
                      ((account.metrics.followerCount !== null && account.metrics.followerCount !== undefined) ||
                        (account.metrics.averageViews !== null && account.metrics.averageViews !== undefined) ||
                        (account.metrics.averageLikes !== null && account.metrics.averageLikes !== undefined));
                    const rating = getEngagementRating(account.metrics?.engagementRate);
                    const engagementPillClass =
                      rating?.tone === "excellent"
                        ? "bg-[#14251b] text-lime"
                        : rating?.tone === "good"
                          ? "bg-[#e3f0d3] text-green-950"
                          : rating?.tone === "average"
                            ? "bg-stone-200 text-stone-700"
                            : "bg-amber-100 text-amber-900";

                    return (
                      <article
                        className="group relative overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-5 shadow-[0_14px_38px_rgba(20,37,27,.06)] transition-all duration-300 hover:-translate-y-1 hover:border-stone-300 hover:shadow-[0_22px_52px_rgba(20,37,27,.11)] sm:p-6"
                        key={account.platform}
                      >
                        <div
                          aria-hidden="true"
                          className={`absolute inset-x-0 top-0 h-[3px] ${getPlatformAccentBarClass(account.platform)}`}
                        />

                        <header className="flex items-center justify-between gap-4 border-b border-stone-100 pb-4">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <SocialPlatformLogo platform={account.platform} />
                            <div className="min-w-0">
                              <h3 className="font-display text-[15px] font-bold tracking-[-.2px] text-ink">
                                {account.platform}
                              </h3>
                              {account.handle && (
                                <p className="mt-0.5 truncate text-[11px] font-medium text-stone-500">
                                  {account.handle}
                                </p>
                              )}
                            </div>
                          </div>
                          {account.profileUrl && (
                            <a
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-stone-200 bg-[#fafbf8] px-3 py-1.5 text-[10px] font-bold text-ink transition hover:border-stone-300 hover:bg-stone-100"
                              href={account.profileUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Visit profile <ArrowUpRight size={12} aria-hidden="true" />
                            </a>
                          )}
                        </header>

                        {hasAccountMetrics && account.metrics ? (
                          <dl className="mt-4 grid grid-cols-2 gap-3">
                            <div className="rounded-xl border border-[#e3e8dc] bg-[#f8faf5] px-3.5 py-3">
                              <dt className="text-[9px] font-bold tracking-[0.8px] text-stone-500">
                                {getFollowerMetricLabel(account.platform).toUpperCase()}
                              </dt>
                              <dd className="mt-1 font-display text-[20px] font-bold tracking-[-.4px] text-ink">
                                {account.metrics.followerCount !== null && account.metrics.followerCount !== undefined
                                  ? formatCompactCount(account.metrics.followerCount)
                                  : "—"}
                              </dd>
                            </div>
                            <div className="rounded-xl border border-[#e3e8dc] bg-[#f8faf5] px-3.5 py-3">
                              <dt className="text-[9px] font-bold tracking-[0.8px] text-stone-500">
                                AVG. VIEWS / POST
                              </dt>
                              <dd className="mt-1 font-display text-[20px] font-bold tracking-[-.4px] text-ink">
                                {account.metrics.averageViews !== null && account.metrics.averageViews !== undefined
                                  ? formatCompactCount(account.metrics.averageViews)
                                  : "—"}
                              </dd>
                            </div>
                            <div className="rounded-xl border border-[#e3e8dc] bg-[#f8faf5] px-3.5 py-3">
                              <dt className="text-[9px] font-bold tracking-[0.8px] text-stone-500">
                                AVG. LIKES / POST
                              </dt>
                              <dd className="mt-1 font-display text-[20px] font-bold tracking-[-.4px] text-ink">
                                {account.metrics.averageLikes !== null && account.metrics.averageLikes !== undefined
                                  ? formatCompactCount(account.metrics.averageLikes)
                                  : "—"}
                              </dd>
                            </div>
                            <div className="rounded-xl border border-[#e3e8dc] bg-[#f8faf5] px-3.5 py-3">
                              <dt className="text-[9px] font-bold tracking-[0.8px] text-stone-500">
                                {getEngagementMetricLabel().toUpperCase()}
                              </dt>
                              <dd className="mt-1 flex flex-wrap items-center gap-2 font-display text-[20px] font-bold tracking-[-.4px] text-ink">
                                <span>
                                  {account.metrics.engagementRate !== null && account.metrics.engagementRate !== undefined
                                    ? formatMetricPercent(account.metrics.engagementRate)
                                    : "—"}
                                </span>
                                {rating && (
                                  <span className={`rounded-full px-2 py-0.5 font-sans text-[9px] font-bold ${engagementPillClass}`}>
                                    {rating.label}
                                  </span>
                                )}
                              </dd>
                            </div>
                          </dl>
                        ) : (
                          <div className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-stone-200 bg-stone-50/70 px-3.5 py-3 text-[11px] text-stone-500">
                            <span>Audience metrics have not been added for {account.platform} yet.</span>
                            {isOwner && (
                              <Link className="shrink-0 font-bold text-green-900 underline underline-offset-4" href="/influencer/profile?edit=1">
                                Add metrics
                              </Link>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-stone-200 bg-white p-5 text-[11px] text-stone-500">
                  No social platforms added yet. <Link className="font-bold text-green-900 underline underline-offset-4" href="/influencer/profile?edit=1">Edit your profile</Link> to add them.
                </p>
              )}
            </section>

            {profile.videoLinks?.length ? (
              <section className="mt-8" aria-labelledby="videos-title">
                <p className="text-[8px] font-bold tracking-[1.5px] text-green-800">FEATURED WORK</p>
                <h2 id="videos-title" className="mt-1 font-display text-[22px] font-semibold tracking-[-.8px] text-ink">Video links</h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {profile.videoLinks.map((videoLink) => (
                    <li className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm" key={videoLink}>
                      <a className="inline-flex items-center gap-2 text-[10px] font-semibold text-green-900 underline underline-offset-4" href={videoLink} target="_blank" rel="noreferrer">
                        View featured video <ArrowUpRight size={13} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {!isOwner && (
              <section className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 text-white shadow-[0_18px_50px_rgba(20,35,26,.18)] sm:flex-row sm:items-center sm:p-7">
                <div>
                  <p className="text-[8px] font-bold tracking-[1.5px] text-lime">
                    {isHiringTeam ? "KEEP DISCOVERING" : "YOUR NEXT COLLABORATION STARTS HERE"}
                  </p>
                  <h2 className="mt-2 font-display text-[21px] font-semibold tracking-[-.8px]">
                    {isHiringTeam ? "Find another creator." : "Find creators who fit your brand."}
                  </h2>
                </div>
                <Link
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-md bg-lime px-4 text-[10px] font-bold text-[#14231a] transition hover:bg-white"
                  href={isHiringTeam ? "/brand/dashboard#creator-marketplace-title" : "/login"}
                >
                  {isHiringTeam ? "Browse creators" : "Get started"} <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </section>
            )}
          </>
        ) : isLoadingProfile ? (
          <section className="mx-auto max-w-[520px] rounded-md border border-stone-200 bg-white p-7 text-center" role="status" aria-live="polite">
            <p className="text-[11px] text-stone-500">Loading creator profile…</p>
          </section>
        ) : (
          <section className="mx-auto max-w-[520px] rounded-md border border-stone-200 bg-white p-7 text-center">
            <h1 className="font-display text-2xl font-semibold text-ink">No creator profile found</h1>
            <p className="mt-3 text-[11px] leading-6 text-stone-500">
              {loadError || "This creator profile could not be found in the database."}
            </p>
            <Link className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-sm bg-ink px-4 text-[10px] font-bold text-white" href="/influencer/profile">
              Create a profile <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </section>
        )}
      </main>

      {profile && isDatabaseProfile && !isOwner && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
          {isChatWidgetOpen && (
            <section
              className="flex h-[min(580px,calc(100vh-7rem))] w-[min(380px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-xl border border-[#e9e0e5] bg-white shadow-[0_20px_60px_rgba(47,32,49,.24)]"
              id="creator-chat-widget"
              aria-label={`Chat with ${profile.displayName}`}
            >
              <header className="flex items-center justify-between gap-3 bg-ink px-4 py-3.5 text-white">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#f0e9f4] text-[#704b76]">
                    <MessageCircle size={17} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-[11px] font-bold">Chat with {profile.displayName.split(" ")[0]}</h2>
                    <p className="mt-0.5 text-[8px] text-white/70">Private creator conversation</p>
                  </div>
                </div>
                <button
                  className="grid size-8 shrink-0 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white"
                  type="button"
                  aria-label="Close chat"
                  onClick={() => setIsChatWidgetOpen(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </header>

              {activeConversationId && viewerUserId ? (
                <div className="min-h-0 flex-1 overflow-y-auto p-2">
                  <CreatorChat conversationId={activeConversationId} viewerUserId={viewerUserId} />
                </div>
              ) : isStartingConversation ? (
                <p className="grid flex-1 place-items-center px-6 text-center text-[10px] text-stone-500" role="status">
                  Opening your conversation…
                </p>
              ) : conversationNotice ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                  <p className="text-[10px] leading-5 text-stone-600" role="alert">{conversationNotice}</p>
                  {conversationNotice.includes("Sign in") ? (
                    <Link className="mt-3 text-[9px] font-bold text-[#704b76] underline underline-offset-4" href="/login/brand">
                      Sign in as a hiring team
                    </Link>
                  ) : isHiringTeam ? (
                    <button
                      className="mt-4 inline-flex min-h-9 items-center rounded-sm bg-ink px-4 text-[9px] font-bold text-white hover:bg-neutral-700"
                      type="button"
                      onClick={() => void startConversation()}
                    >
                      Try again
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                  <p className="font-display text-[18px] font-semibold text-ink">Start a conversation</p>
                  <p className="mt-2 text-[10px] leading-5 text-stone-500">
                    Send a private message to {profile.displayName.split(" ")[0]} about a campaign or collaboration.
                  </p>
                  <button
                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-sm bg-ink px-4 text-[9px] font-bold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
                    type="button"
                    disabled={isStartingConversation}
                    onClick={() => void startConversation()}
                  >
                    <MessageCircle size={13} aria-hidden="true" />
                    Message creator
                  </button>
                </div>
              )}
            </section>
          )}

          <button
            className="grid size-14 place-items-center rounded-full bg-ink text-white shadow-[0_12px_30px_rgba(47,32,49,.28)] transition hover:bg-neutral-700"
            type="button"
            aria-controls={isChatWidgetOpen ? "creator-chat-widget" : undefined}
            aria-expanded={isChatWidgetOpen}
            aria-label={isChatWidgetOpen ? "Close creator chat" : `Open chat with ${profile.displayName}`}
            onClick={() => {
              const nextOpenState = !isChatWidgetOpen;
              setIsChatWidgetOpen(nextOpenState);
              setConversationNotice("");
              if (!nextOpenState) return;
              if (!isHiringTeam || !viewerUserId) {
                setConversationNotice("Sign in as a hiring team to message this creator.");
                return;
              }
              if (!activeConversationId) void startConversation();
            }}
          >
            {isChatWidgetOpen ? <X size={19} aria-hidden="true" /> : <MessageCircle size={21} aria-hidden="true" />}
          </button>
        </div>
      )}

      <footer className="mx-auto flex min-h-[58px] max-w-[1160px] items-center justify-between border-t border-stone-200 px-5 text-[9px] text-stone-500 sm:px-8">
        <BrandMark />
        <span>Where Brands Meet Influencers.</span>
      </footer>
    </div>
  );
}
