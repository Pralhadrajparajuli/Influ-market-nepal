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
});

type CreatorPublicProfileProps = {
  username: string;
  isOwner?: boolean;
  isHiringTeam?: boolean;
  viewerUserId?: string;
  initialProfile?: CreatorProfile;
  isLocked?: boolean;
  hasActivePackage?: boolean;
  canUnlockWithPackage?: boolean;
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
  canUnlockWithPackage = hasActivePackage,
  creatorProfileId,
}: CreatorPublicProfileProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<CreatorProfile | null>(
    isLocked ? null : initialProfile ?? null,
  );
  const [loadError, setLoadError] = useState("");
  const [isLoadingProfile, setIsLoadingProfile] = useState(!isLocked && !initialProfile);
  const [isStartingConversation, setIsStartingConversation] = useState(false);
  const [isUnlockingProfile, setIsUnlockingProfile] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isChatWidgetOpen, setIsChatWidgetOpen] = useState(false);
  const [conversationNotice, setConversationNotice] = useState("");
  const [unlockNotice, setUnlockNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoadError("");
    setActiveConversationId(null);
    setIsChatWidgetOpen(false);
    setConversationNotice("");
    setUnlockNotice("");
    if (isLocked) {
      setProfile(null);
      setIsLoadingProfile(false);
      return () => {
        active = false;
      };
    }
    setProfile(initialProfile ?? null);

    if (initialProfile) {
      setIsLoadingProfile(false);
      return () => {
        active = false;
      };
    }

    setIsLoadingProfile(true);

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
        const creator = parsed.data.creators[0];

        if (creator) {
          setProfile({
            ...creator,
            socialAccounts: creator.socialAccounts,
          });
        } else {
          setProfile(null);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error("Could not load creator profile from the account database.", error);
        setLoadError(error instanceof Error ? error.message : "Creator profile could not be loaded.");
        setProfile(null);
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
    <div className="flex min-h-svh flex-col bg-[#f5f7f2] text-ink">
      <header className="sticky top-0 z-30 border-b border-[#dfe6d5] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-[1140px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandMark />
          <Link
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#d5dec9] bg-[#fafcf8] px-3.5 text-[13px] font-semibold text-[#14231a] transition hover:border-[#14231a] hover:bg-[#edf4df]"
            href={isOwner ? "/influencer/dashboard" : isHiringTeam ? "/brand/dashboard/creators" : "/login"}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            {isOwner ? "Creator dashboard" : isHiringTeam ? "Back to discovery" : "Sign in"}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1140px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {isLocked ? (
          <section className="mx-auto max-w-[540px] overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_10px_28px_rgba(20,35,26,0.07)]">
            <div className="bg-gradient-to-br from-[#14231a] via-[#1b3124] to-[#101c15] px-8 py-8 text-center text-white">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-lime/30 bg-white/10 text-lime">
                <LockKeyhole size={22} aria-hidden="true" />
              </span>
              <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-white">
                Creator profile locked
              </h1>
            </div>
            <div className="p-7 text-center">
              <p className="text-sm leading-6 text-stone-600">
                {canUnlockWithPackage
                  ? "Unlock this creator using an available profile from your active package. Unlocks from expired packages do not carry over."
                  : hasActivePackage
                    ? "Your current package profile limit has been reached. Purchase another package to unlock more creators."
                    : "Purchase a package to unlock this profile. Your previous unlock history and existing conversations remain available."}
              </p>
              {isHiringTeam && canUnlockWithPackage ? (
                <button
                  className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#14231a] px-5 text-[13px] font-semibold text-white transition hover:bg-[#1f3729] disabled:cursor-not-allowed disabled:opacity-60"
                  type="button"
                  onClick={() => void unlockCreatorProfile()}
                  disabled={isUnlockingProfile}
                >
                  <LockKeyhole size={14} className="text-lime" aria-hidden="true" />
                  {isUnlockingProfile ? "Unlocking..." : "Unlock creator profile"}
                </button>
              ) : (
                <Link
                  className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-lime px-5 text-[13px] font-bold text-[#14231a] transition hover:bg-[#e5ff85]"
                  href={isHiringTeam ? "/brand/dashboard/subscriptions#package-access" : "/login/brand"}
                >
                  {isHiringTeam ? "View package options" : "Sign in to continue"} <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              )}
              {unlockNotice && <p className="mt-4 text-[13px] text-red-700" role="alert">{unlockNotice}</p>}
            </div>
          </section>
        ) : profile ? (
          <div className="space-y-6">
            {loadError && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900" role="status">
                {loadError}
              </p>
            )}

            <section
              className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_6px_24px_rgba(20,35,26,0.06)]"
              aria-label="Creator overview"
            >
              <div className="grid gap-6 bg-gradient-to-br from-[#14231a] via-[#1b3124] to-[#101c15] p-6 text-white sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center sm:gap-8 sm:p-8">
                <div className="relative mx-auto size-44 overflow-hidden rounded-full border-4 border-lime/35 bg-white/10 shadow-lg sm:mx-0 sm:size-48">
                  {profile.profilePicture ? (
                    <Image
                      src={profile.profilePicture}
                      alt={`${profile.displayName} profile picture`}
                      fill
                      sizes="192px"
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-white/60">
                      <UserRound size={42} aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 text-center sm:text-left">
                  <span className="inline-flex rounded-full bg-lime px-3 py-1 text-xs font-bold text-[#14231a]">
                    {profile.contentCategory}
                  </span>
                  <h1 className="mt-3 font-display text-3xl font-semibold tracking-[-0.025em] text-white sm:text-4xl">
                    {profile.displayName}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-white/80 sm:justify-start">
                    <span>@{profile.username}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={14} className="text-lime" aria-hidden="true" />
                      {profile.location}
                    </span>
                  </div>
                  <p className="mt-4 max-w-[680px] whitespace-pre-line border-t border-white/15 pt-4 text-sm leading-6 text-white/85">
                    {profile.bio}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 border-t border-[#edf1e7] bg-[#fafcf8] p-5 sm:flex sm:items-center sm:justify-between sm:px-8 sm:py-5">
                <div>
                  <h2 id="partnership-title" className="text-sm font-semibold text-ink">
                    Collaborate with {profile.displayName.split(" ")[0]}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-stone-500">
                    Reach out via email or send a direct message inside Influ Market.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {profile.showContactEmail ? (
                    <a
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d5dec9] bg-white px-4 text-[13px] font-semibold text-[#14231a] transition hover:border-[#14231a] hover:bg-[#edf4df]"
                      href={`mailto:${profile.contactEmail}`}
                    >
                      <Mail size={15} className="text-[#14231a]" aria-hidden="true" />
                      {profile.contactEmail}
                    </a>
                  ) : (
                    <span className="rounded-xl border border-[#dfe6d5] bg-white px-3.5 py-2 text-xs font-medium text-stone-500">
                      Contact email hidden
                    </span>
                  )}

                  {!isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsChatWidgetOpen(true);
                        setConversationNotice("");
                        if (!isHiringTeam || !viewerUserId) {
                          setConversationNotice("Sign in as a hiring team to message this creator.");
                          return;
                        }
                        if (!activeConversationId) void startConversation();
                      }}
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#1f3729]"
                    >
                      <MessageCircle size={15} className="text-lime" aria-hidden="true" />
                      Message creator
                    </button>
                  )}
                </div>
              </div>
            </section>

            <section aria-labelledby="platforms-title">
              <div className="mb-4">
                <h2 id="platforms-title" className="font-display text-lg font-semibold text-ink">
                  Connected channels &amp; audience metrics
                </h2>
                <p className="mt-0.5 text-[13px] text-stone-500">
                  Verified or creator-reported metrics per platform.
                </p>
              </div>

              {profile.socialAccounts.length ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {profile.socialAccounts.map((account) => {
                    const hasAccountMetrics =
                      account.metrics &&
                      ((account.metrics.followerCount !== null && account.metrics.followerCount !== undefined) ||
                        (account.metrics.averageViews !== null && account.metrics.averageViews !== undefined) ||
                        (account.metrics.averageLikes !== null && account.metrics.averageLikes !== undefined));
                    const rating = getEngagementRating(account.metrics?.engagementRate);
                    const engagementPillClass =
                      rating?.tone === "excellent"
                        ? "bg-emerald-100 text-emerald-900"
                        : rating?.tone === "good"
                          ? "bg-[#edf4df] text-[#14231a]"
                          : rating?.tone === "average"
                            ? "bg-stone-200 text-stone-700"
                            : "bg-amber-100 text-amber-900";

                    return (
                      <article
                        key={account.platform}
                        className="relative overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white p-5 shadow-[0_4px_18px_rgba(20,35,26,0.04)]"
                      >
                        <div
                          aria-hidden="true"
                          className={`absolute inset-x-0 top-0 h-[3px] ${getPlatformAccentBarClass(account.platform)}`}
                        />
                        <header className="flex items-center justify-between gap-4 border-b border-[#edf1e7] pb-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <SocialPlatformLogo platform={account.platform} />
                            <div className="min-w-0">
                              <h3 className="font-display text-base font-semibold text-ink">
                                {account.platform}
                              </h3>
                              {account.handle && (
                                <p className="truncate text-[13px] text-stone-500">{account.handle}</p>
                              )}
                            </div>
                          </div>
                          {account.profileUrl && (
                            <a
                              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-[#d5dec9] bg-[#fafcf8] px-3 text-xs font-semibold text-[#14231a] transition hover:border-[#14231a] hover:bg-[#14231a] hover:text-white"
                              href={account.profileUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Open profile <ArrowUpRight size={12} aria-hidden="true" />
                            </a>
                          )}
                        </header>

                        {hasAccountMetrics && account.metrics ? (
                          <dl className="mt-4 grid grid-cols-2 gap-3">
                            <div className="rounded-xl border border-[#e3e9da] bg-[#f7faf3] px-3.5 py-3">
                              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                                {getFollowerMetricLabel(account.platform)}
                              </dt>
                              <dd className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                                {account.metrics.followerCount !== null && account.metrics.followerCount !== undefined
                                  ? formatCompactCount(account.metrics.followerCount)
                                  : "—"}
                              </dd>
                            </div>
                            <div className="rounded-xl border border-[#e3e9da] bg-[#f7faf3] px-3.5 py-3">
                              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                                Avg. views / post
                              </dt>
                              <dd className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                                {account.metrics.averageViews !== null && account.metrics.averageViews !== undefined
                                  ? formatCompactCount(account.metrics.averageViews)
                                  : "—"}
                              </dd>
                            </div>
                            <div className="rounded-xl border border-[#e3e9da] bg-[#f7faf3] px-3.5 py-3">
                              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                                Avg. likes / post
                              </dt>
                              <dd className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                                {account.metrics.averageLikes !== null && account.metrics.averageLikes !== undefined
                                  ? formatCompactCount(account.metrics.averageLikes)
                                  : "—"}
                              </dd>
                            </div>
                            <div className="rounded-xl border border-[#e3e9da] bg-[#f7faf3] px-3.5 py-3">
                              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                                {getEngagementMetricLabel()}
                              </dt>
                              <dd className="mt-1 flex flex-wrap items-center gap-2 font-display text-lg font-bold tabular-nums text-ink">
                                <span>
                                  {account.metrics.engagementRate !== null && account.metrics.engagementRate !== undefined
                                    ? formatMetricPercent(account.metrics.engagementRate)
                                    : "—"}
                                </span>
                                {rating && (
                                  <span className={`rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold ${engagementPillClass}`}>
                                    {rating.label}
                                  </span>
                                )}
                              </dd>
                            </div>
                          </dl>
                        ) : (
                          <div className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-[#d5dec9] bg-[#fafcf8] px-3.5 py-3 text-[13px] text-stone-500">
                            <span>Audience metrics have not been added for {account.platform} yet.</span>
                            {isOwner && (
                              <Link className="shrink-0 font-semibold text-[#14231a] underline underline-offset-4" href="/influencer/profile?edit=1">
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
                <p className="rounded-2xl border border-[#dfe6d5] bg-white p-5 text-[13px] text-stone-500">
                  No social platforms added yet.{" "}
                  {isOwner && (
                    <Link className="font-semibold text-[#14231a] underline underline-offset-4" href="/influencer/profile?edit=1">
                      Edit your profile
                    </Link>
                  )}
                </p>
              )}
            </section>

            {profile.videoLinks?.length ? (
              <section aria-labelledby="videos-title">
                <h2 id="videos-title" className="font-display text-lg font-semibold text-ink">
                  Featured work
                </h2>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {profile.videoLinks.map((videoLink) => (
                    <li className="rounded-2xl border border-[#dfe6d5] bg-white p-4 shadow-[0_2px_10px_rgba(20,35,26,0.03)] transition hover:border-[#b9c8a7]" key={videoLink}>
                      <a
                        className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#14231a] underline underline-offset-4 hover:opacity-80"
                        href={videoLink}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View featured video <ArrowUpRight size={14} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        ) : isLoadingProfile ? (
          <section className="mx-auto max-w-[520px] rounded-2xl border border-[#dfe6d5] bg-white p-8 text-center shadow-[0_4px_18px_rgba(20,35,26,0.04)]" role="status" aria-live="polite">
            <p className="text-sm text-stone-500">Loading creator profile...</p>
          </section>
        ) : (
          <section className="mx-auto max-w-[520px] rounded-2xl border border-[#dfe6d5] bg-white p-8 text-center shadow-[0_4px_18px_rgba(20,35,26,0.04)]">
            <h1 className="font-display text-2xl font-semibold text-ink">No creator profile found</h1>
            <p className="mt-2 text-sm leading-6 text-stone-500">
              {loadError || "This creator profile could not be found in the database."}
            </p>
            <Link className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#1f3729]" href="/influencer/profile">
              Create a profile <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </section>
        )}
      </main>

      {profile && !isOwner && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
          {isChatWidgetOpen && (
            <section
              className="flex h-[min(560px,calc(100vh-7rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-2xl"
              id="creator-chat-widget"
              aria-label={`Chat with ${profile.displayName}`}
            >
              <header className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#14231a] to-[#1d3426] px-4 py-3 text-white">
                <div className="flex min-w-0 items-center gap-2.5">
                  <MessageCircle size={17} className="shrink-0 text-lime" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="truncate text-[13.5px] font-semibold">
                      {profile.displayName}
                    </h2>
                    <p className="text-[11px] text-white/70">Direct message</p>
                  </div>
                </div>
                <button
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-white/80 transition hover:bg-white/10 hover:text-white"
                  type="button"
                  aria-label="Close chat"
                  onClick={() => setIsChatWidgetOpen(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </header>

              {activeConversationId && viewerUserId ? (
                <div className="min-h-0 flex-1">
                  <CreatorChat
                    conversationId={activeConversationId}
                    viewerUserId={viewerUserId}
                    participantName={profile.displayName}
                    embedded
                  />
                </div>
              ) : isStartingConversation ? (
                <p className="grid flex-1 place-items-center px-6 text-center text-sm text-stone-500" role="status">
                  Opening your conversation...
                </p>
              ) : conversationNotice ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                  <p className="text-[13px] leading-5 text-stone-600" role="alert">{conversationNotice}</p>
                  {conversationNotice.includes("Sign in") ? (
                    <Link className="mt-3 text-[13px] font-semibold text-[#14231a] underline underline-offset-4" href="/login/brand">
                      Sign in as a hiring team
                    </Link>
                  ) : isHiringTeam ? (
                    <button
                      className="mt-4 inline-flex h-9 items-center rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white hover:bg-[#1f3729]"
                      type="button"
                      onClick={() => void startConversation()}
                    >
                      Try again
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                  <p className="font-display text-lg font-semibold text-ink">Start a conversation</p>
                  <p className="mt-1.5 text-[13px] leading-5 text-stone-500">
                    Send a private message to {profile.displayName.split(" ")[0]} about a campaign or collaboration.
                  </p>
                  <button
                    className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#1f3729] disabled:cursor-not-allowed disabled:opacity-60"
                    type="button"
                    disabled={isStartingConversation}
                    onClick={() => void startConversation()}
                  >
                    <MessageCircle size={14} className="text-lime" aria-hidden="true" />
                    Message creator
                  </button>
                </div>
              )}
            </section>
          )}

          <button
            className="grid size-13 place-items-center rounded-full border border-lime/25 bg-[#14231a] text-lime shadow-xl transition hover:bg-[#1f3729]"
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
            {isChatWidgetOpen ? <X size={19} aria-hidden="true" /> : <MessageCircle size={20} aria-hidden="true" />}
          </button>
        </div>
      )}

      <footer className="border-t border-[#dfe6d5] bg-white">
        <div className="mx-auto flex h-12 max-w-[1140px] items-center justify-between px-4 text-xs text-stone-500 sm:px-6 lg:px-8">
          <span className="font-semibold text-[#14231a]">Influ Market</span>
          <span>Where brands meet influencers</span>
        </div>
      </footer>
    </div>
  );
}
