"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  LockKeyhole,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { z } from "zod";
import { FREE_CREATOR_PROFILE_LIMIT } from "@/lib/creator-access-rules";
import {
  formatCompactCount,
  formatMetricPercent,
  getEngagementRating,
  getFollowerMetricLabel,
} from "@/lib/social-metrics";
import { creatorPlatforms, type CreatorProfile } from "./creator-profile-data";
import SocialPlatformLogo, { getPlatformAccentBarClass } from "./social-platform-logo";

const socialMetricsSchema = z.object({
  followerCount: z.number().nullable().optional(),
  averageViews: z.number().nullable().optional(),
  averageLikes: z.number().nullable().optional(),
  engagementRate: z.number().nullable().optional(),
});

const databaseCreatorSchema = z.object({
  id: z.string(),
  isUnlocked: z.boolean(),
  hasAccess: z.boolean(),
  isFreeAccess: z.boolean(),
  username: z.string().optional(),
  displayName: z.string().optional(),
  location: z.string().optional(),
  contentCategory: z.string().optional(),
  bio: z.string().optional(),
  contactEmail: z.string().optional(),
  showContactEmail: z.boolean().optional(),
  profilePicture: z.string().optional(),
  totalFollowers: z.number().nullable().optional(),
  averageViewsPerPost: z.number().nullable().optional(),
  averageLikesPerPost: z.number().nullable().optional(),
  engagementRate: z.number().nullable().optional(),
  socialAccounts: z.array(z.object({
    platform: z.enum(creatorPlatforms),
    handle: z.string(),
    profileUrl: z.string(),
    metrics: socialMetricsSchema.optional(),
  })).default([]),
});

const databaseCreatorsResponseSchema = z.object({
  creators: z.array(databaseCreatorSchema),
  hasPackage: z.boolean(),
  activeSubscription: z.object({
    packageId: z.string(),
    packageName: z.string(),
    expiresAt: z.string(),
    profileLimit: z.number(),
    unlockedProfileCount: z.number(),
  }).nullable().optional(),
});

type CreatorCard = CreatorProfile & {
  profileId: string;
  isUnlocked: boolean;
  hasAccess: boolean;
  isFreeAccess: boolean;
  totalFollowers: number;
  followerLabel: string;
  displayTotalFollowers: number | null;
  averageViewsPerPost: number | null;
  averageLikesPerPost: number | null;
  engagementRate: number | null;
};

const filterControlClassName =
  "h-10 w-full rounded-xl border border-[#d9e2ce] bg-[#fbfcf9] px-3.5 text-[13px] text-ink placeholder:text-stone-400 transition focus:border-[#14231a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-lime/30";

export default function CreatorMarketplace() {
  const [databaseCreators, setDatabaseCreators] = useState<CreatorCard[]>([]);
  const [isLoadingCreators, setIsLoadingCreators] = useState(true);
  const [query, setQuery] = useState("");
  const [contentCategory, setContentCategory] = useState("All categories");
  const [platform, setPlatform] = useState("All platforms");
  const [minimumFollowers, setMinimumFollowers] = useState("0");
  const [hasPackage, setHasPackage] = useState(false);
  const [activeSubscription, setActiveSubscription] = useState<z.infer<typeof databaseCreatorsResponseSchema>["activeSubscription"]>(null);
  const [selectedPlatforms, setSelectedPlatforms] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [unlockingCreatorId, setUnlockingCreatorId] = useState<string | null>(null);

  const loadCreators = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/creators", { signal, cache: "no-store" });
    const result: unknown = await response.json();
    if (!response.ok) {
      const errorMessage =
        typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "Unable to load creator profiles.";
      throw new Error(errorMessage);
    }

    const parsed = databaseCreatorsResponseSchema.safeParse(result);
    if (!parsed.success) throw new Error("The creator profiles response was invalid.");

    setHasPackage(parsed.data.hasPackage);
    setActiveSubscription(parsed.data.activeSubscription ?? null);
    setDatabaseCreators(parsed.data.creators.map((creator) => ({
      username: creator.username ?? `locked-${creator.id}`,
      displayName: creator.displayName ?? "",
      location: creator.location ?? "",
      contentCategory: creator.contentCategory ?? "",
      bio: creator.bio ?? "",
      contactEmail: creator.contactEmail ?? "",
      showContactEmail: creator.showContactEmail ?? false,
      profilePicture: creator.profilePicture ?? "",
      socialAccounts: creator.socialAccounts ?? [],
      profileId: creator.id,
      isUnlocked: creator.isUnlocked,
      hasAccess: creator.hasAccess,
      isFreeAccess: creator.isFreeAccess,
      totalFollowers: creator.totalFollowers ?? 0,
      displayTotalFollowers: creator.totalFollowers ?? null,
      averageViewsPerPost: creator.averageViewsPerPost ?? null,
      averageLikesPerPost: creator.averageLikesPerPost ?? null,
      engagementRate: creator.engagementRate ?? null,
      followerLabel: creator.totalFollowers === null || creator.totalFollowers === undefined
        ? "Not listed"
        : formatCompactCount(creator.totalFollowers),
    })));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadCreators(controller.signal)
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Could not load creator profiles for the hiring dashboard.", error);
        setNotice(error instanceof Error ? error.message : "Unable to load creator profiles.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingCreators(false);
      });

    return () => controller.abort();
  }, [loadCreators]);

  async function unlockCreatorProfile(creatorProfileId: string) {
    setUnlockingCreatorId(creatorProfileId);
    setNotice("");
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
        throw new Error(errorMessage);
      }

      await loadCreators();
      setNotice("Creator profile unlocked for your active package.");
    } catch (error) {
      console.error("Could not unlock creator profile.", error);
      setNotice(error instanceof Error ? error.message : "Unable to unlock this creator profile.");
    } finally {
      setUnlockingCreatorId(null);
    }
  }

  const creators = databaseCreators;
  const contentCategories = useMemo(
    () => ["All categories", ...Array.from(new Set(creators
      .filter((creator) => creator.hasAccess)
      .map((creator) => creator.contentCategory)))],
    [creators],
  );
  const platforms = useMemo(
    () => ["All platforms", ...Array.from(new Set(creators
      .filter((creator) => creator.hasAccess)
      .flatMap((creator) => creator.socialAccounts.map((account) => account.platform))))],
    [creators],
  );
  const filteredCreators = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const minimum = Number(minimumFollowers);

    return creators.filter((creator) => {
      if (!creator.hasAccess) return false;
      const matchesQuery =
        !normalizedQuery ||
        creator.displayName.toLowerCase().includes(normalizedQuery) ||
        creator.contentCategory.toLowerCase().includes(normalizedQuery) ||
        creator.location.toLowerCase().includes(normalizedQuery);
      const matchesCategory = contentCategory === "All categories" || creator.contentCategory === contentCategory;
      const matchesPlatform =
        platform === "All platforms" ||
        creator.socialAccounts.some((account) => account.platform === platform);
      const matchesFollowers = creator.totalFollowers >= minimum;

      return matchesQuery && matchesCategory && matchesPlatform && matchesFollowers;
    });
  }, [contentCategory, creators, minimumFollowers, platform, query]);

  const lockedCreators = useMemo(
    () => creators.filter((creator) => !creator.hasAccess),
    [creators],
  );
  const remainingUnlocks = activeSubscription
    ? Math.max(0, activeSubscription.profileLimit - activeSubscription.unlockedProfileCount)
    : 0;
  const canUnlockMore = Boolean(activeSubscription && remainingUnlocks > 0);
  const nextUnlockableCreator = useMemo(
    () => lockedCreators.find((creator) => !creator.isUnlocked) ?? lockedCreators[0] ?? null,
    [lockedCreators],
  );
  const showExploreMoreCard = creators.length > 0 && (!hasPackage || lockedCreators.length > 0);
  const hasActiveFilters =
    Boolean(query) ||
    contentCategory !== "All categories" ||
    platform !== "All platforms" ||
    minimumFollowers !== "0";

  return (
    <section className="space-y-6" aria-label="Creator discovery">
      <div className="rounded-2xl border border-[#dfe6d5] bg-white p-5 shadow-[0_2px_12px_rgba(20,35,26,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#edf4df] px-2.5 py-1 text-[11px] font-semibold tracking-[0.04em] text-[#14231a]">
              <Sparkles size={12} aria-hidden="true" />
              CREATOR DIRECTORY
            </div>
            <h1 className="mt-2.5 font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
              Discover creators
            </h1>
            <p className="mt-1 max-w-[620px] text-sm text-stone-500">
              Filter creators by niche, social platform, and reach. {FREE_CREATOR_PROFILE_LIMIT} profiles rotate into free access each day.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold ${
                hasPackage
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-[#e6dcc0] bg-[#fffaf0] text-[#7c5812]"
              }`}
            >
              {hasPackage ? <CheckCircle2 size={14} aria-hidden="true" /> : <LockKeyhole size={14} aria-hidden="true" />}
              {hasPackage
                ? `${activeSubscription?.packageName ?? "Package"} · ${remainingUnlocks} of ${activeSubscription?.profileLimit ?? 0} unlocks left`
                : `${FREE_CREATOR_PROFILE_LIMIT} free profiles daily`}
            </span>
            <Link
              href="/brand/dashboard/subscriptions#package-access"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#14231a] px-3.5 text-xs font-semibold text-white transition hover:bg-[#1e3528]"
            >
              {hasPackage ? "Manage plan" : "Upgrade access"}
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-[#edf1e7] pt-5 md:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1.5">
            <span className="block text-xs font-semibold text-stone-600">Search</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" size={15} aria-hidden="true" />
              <input
                className={`${filterControlClassName} pl-10`}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, category, or location"
              />
            </span>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-semibold text-stone-600">Content category</span>
            <select
              className={filterControlClassName}
              value={contentCategory}
              onChange={(event) => setContentCategory(event.target.value)}
            >
              {contentCategories.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-semibold text-stone-600">Platform</span>
            <select
              className={filterControlClassName}
              value={platform}
              onChange={(event) => setPlatform(event.target.value)}
            >
              {platforms.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-semibold text-stone-600">Minimum followers</span>
            <select
              className={filterControlClassName}
              value={minimumFollowers}
              onChange={(event) => setMinimumFollowers(event.target.value)}
            >
              <option value="0">Any audience size</option>
              <option value="50000">50K+</option>
              <option value="100000">100K+</option>
              <option value="150000">150K+</option>
              <option value="200000">200K+</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
          <p className="tabular-nums">
            Showing <span className="font-semibold text-ink">{filteredCreators.length}</span> visible{" "}
            {filteredCreators.length === 1 ? "creator" : "creators"}
            {lockedCreators.length > 0 ? ` · ${lockedCreators.length} locked` : ""}
          </p>
          {hasActiveFilters && (
            <button
              className="inline-flex items-center gap-1.5 font-semibold text-[#14231a] hover:underline"
              type="button"
              onClick={() => {
                setQuery("");
                setContentCategory("All categories");
                setPlatform("All platforms");
                setMinimumFollowers("0");
              }}
            >
              <RotateCcw size={12} aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      {notice && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-950" role="status">
          {notice}
        </p>
      )}

      {isLoadingCreators ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading creator profiles">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-[410px] animate-pulse rounded-2xl border border-[#dfe6d5] bg-white p-4">
              <div className="h-48 rounded-xl bg-stone-100" />
              <div className="mt-4 h-5 w-2/3 rounded bg-stone-100" />
              <div className="mt-2 h-4 w-1/3 rounded bg-stone-100" />
              <div className="mt-5 grid grid-cols-2 gap-2">
                <div className="h-14 rounded-lg bg-stone-100" />
                <div className="h-14 rounded-lg bg-stone-100" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredCreators.length > 0 || showExploreMoreCard ? (
        <div className="space-y-4">
          {filteredCreators.length === 0 && creators.length > 0 && (
            <p className="rounded-xl border border-[#dfe6d5] bg-white px-4 py-3.5 text-[13px] text-stone-600">
              No visible creators match these filters. Try clearing filters or explore more creators below.
            </p>
          )}

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredCreators.map((creator) => {
              const preferredPlatform = selectedPlatforms[creator.username];
              const activeAccount =
                creator.socialAccounts.find((account) => account.platform === preferredPlatform) ??
                (platform !== "All platforms"
                  ? creator.socialAccounts.find((account) => account.platform === platform)
                  : undefined) ??
                creator.socialAccounts[0];
              const activeMetrics = activeAccount?.metrics;
              const activeRating = getEngagementRating(activeMetrics?.engagementRate);
              const activePillClass =
                activeRating?.tone === "excellent"
                  ? "bg-[#14231a] text-lime"
                  : activeRating?.tone === "good"
                    ? "bg-[#e3f0d3] text-[#14231a]"
                    : activeRating?.tone === "average"
                      ? "bg-stone-200 text-stone-700"
                      : "bg-amber-100 text-amber-900";

              return (
                <article
                  key={creator.username}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_4px_18px_rgba(20,35,26,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#b9c9a7] hover:shadow-[0_14px_34px_rgba(20,35,26,0.10)]"
                >
                  <div className="relative h-52 overflow-hidden bg-stone-100">
                    {creator.profilePicture ? (
                      <>
                        <Image
                          src={creator.profilePicture}
                          alt={`${creator.displayName} profile picture`}
                          fill
                          sizes="(max-width: 768px) 100vw, 33vw"
                          unoptimized
                          className="object-cover object-center transition duration-300 group-hover:scale-[1.03]"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent"
                        />
                      </>
                    ) : (
                      <div className="grid h-full w-full place-items-center bg-gradient-to-br from-[#edf2e6] to-[#e2ead7]">
                        <span className="grid size-16 place-items-center rounded-full border border-[#d0dcc2] bg-white text-stone-400">
                          <Users size={24} aria-hidden="true" />
                        </span>
                      </div>
                    )}
                    <span className="absolute bottom-3 left-3 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-ink shadow-xs backdrop-blur-xs">
                      {creator.contentCategory}
                    </span>
                    {creator.isFreeAccess ? (
                      <span className="absolute right-3 top-3 rounded-lg bg-lime px-2.5 py-1 text-[11px] font-bold text-[#14231a] shadow-xs">
                        FREE DAILY
                      </span>
                    ) : (
                      <span className="absolute right-3 top-3 rounded-lg bg-[#14231a]/90 px-2.5 py-1 text-[11px] font-semibold text-lime shadow-xs">
                        UNLOCKED
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-[18px] font-semibold tracking-[-0.02em] text-ink">
                        {creator.displayName}
                      </h2>
                      <p className="mt-0.5 truncate text-[13px] text-stone-500">{creator.location}</p>
                    </div>

                    {creator.socialAccounts.length > 0 && (
                      <div
                        className="mt-3.5 flex flex-wrap items-center gap-1.5"
                        role="tablist"
                        aria-label={`Social media platforms for ${creator.displayName}`}
                      >
                        {creator.socialAccounts.map((account) => {
                          const isSelected = activeAccount?.platform === account.platform;
                          return (
                            <button
                              key={`${creator.username}-${account.platform}`}
                              type="button"
                              role="tab"
                              aria-selected={isSelected}
                              onClick={() =>
                                setSelectedPlatforms((current) => ({
                                  ...current,
                                  [creator.username]: account.platform,
                                }))
                              }
                              className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border pl-1 pr-2.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14231a] ${
                                isSelected
                                  ? "border-[#14231a] bg-[#14231a] text-white shadow-2xs"
                                  : "border-stone-200 bg-[#fafbf8] text-stone-700 hover:border-stone-300 hover:bg-stone-100"
                              }`}
                            >
                              <SocialPlatformLogo platform={account.platform} size="xs" />
                              <span>{account.platform}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {activeAccount && (
                      <div
                        role="tabpanel"
                        aria-label={`${activeAccount.platform} metrics for ${creator.displayName}`}
                        className="relative mt-3.5 overflow-hidden rounded-xl border border-[#e3e9da] bg-[#f7faf3] p-3"
                      >
                        <div
                          aria-hidden="true"
                          className={`absolute inset-x-0 top-0 h-[2.5px] ${getPlatformAccentBarClass(activeAccount.platform)}`}
                        />
                        <div className="mb-2 flex items-center justify-between gap-2 pt-0.5 text-xs">
                          <span className="font-semibold text-ink">{activeAccount.platform}</span>
                          {activeAccount.handle && (
                            <span className="truncate text-stone-500">{activeAccount.handle}</span>
                          )}
                        </div>
                        <dl className="grid grid-cols-2 gap-2">
                          <div className="rounded-lg bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                            <dt className="text-[11px] font-medium text-stone-500">
                              {getFollowerMetricLabel(activeAccount.platform)}
                            </dt>
                            <dd className="mt-0.5 font-display text-sm font-bold tabular-nums text-ink">
                              {activeMetrics?.followerCount !== null && activeMetrics?.followerCount !== undefined
                                ? formatCompactCount(activeMetrics.followerCount)
                                : "—"}
                            </dd>
                          </div>
                          <div className="rounded-lg bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                            <dt className="text-[11px] font-medium text-stone-500">Avg. views</dt>
                            <dd className="mt-0.5 font-display text-sm font-bold tabular-nums text-ink">
                              {activeMetrics?.averageViews !== null && activeMetrics?.averageViews !== undefined
                                ? formatCompactCount(activeMetrics.averageViews)
                                : "—"}
                            </dd>
                          </div>
                          <div className="rounded-lg bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                            <dt className="text-[11px] font-medium text-stone-500">Avg. likes</dt>
                            <dd className="mt-0.5 font-display text-sm font-bold tabular-nums text-ink">
                              {activeMetrics?.averageLikes !== null && activeMetrics?.averageLikes !== undefined
                                ? formatCompactCount(activeMetrics.averageLikes)
                                : "—"}
                            </dd>
                          </div>
                          <div className="rounded-lg bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                            <dt className="text-[11px] font-medium text-stone-500">Engagement</dt>
                            <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-display text-sm font-bold tabular-nums text-ink">
                              <span>
                                {activeMetrics?.engagementRate !== null && activeMetrics?.engagementRate !== undefined
                                  ? formatMetricPercent(activeMetrics.engagementRate)
                                  : "—"}
                              </span>
                              {activeRating && (
                                <span className={`rounded-full px-1.5 py-0.5 font-sans text-[10px] font-semibold ${activePillClass}`}>
                                  {activeRating.label}
                                </span>
                              )}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    )}

                    <div className="mt-auto pt-4">
                      <Link
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#1f3729]"
                        href={`/influencers/${encodeURIComponent(creator.username)}`}
                      >
                        View profile <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}

            {showExploreMoreCard && (
              <article className="flex flex-col overflow-hidden rounded-2xl border border-[#cfd9c1] bg-white shadow-[0_4px_18px_rgba(20,35,26,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#9eb388] hover:shadow-[0_14px_34px_rgba(20,35,26,0.10)]">
                <div className="relative grid h-52 place-items-center bg-gradient-to-br from-[#14231a] via-[#1b3124] to-[#101c15]">
                  <span className="grid size-16 place-items-center rounded-2xl border border-lime/30 bg-white/10 text-lime shadow-sm">
                    <LockKeyhole size={24} aria-hidden="true" />
                  </span>
                  <span className="absolute right-3 top-3 rounded-lg border border-lime/30 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-lime">
                    {canUnlockMore && nextUnlockableCreator ? `${remainingUnlocks} LEFT` : "PACKAGE"}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-ink">
                    Explore more influencers
                  </h2>
                  <p className="mt-2 text-[13.5px] leading-6 text-stone-600">
                    {canUnlockMore && nextUnlockableCreator
                      ? `Use 1 of your ${remainingUnlocks} remaining profile ${remainingUnlocks === 1 ? "unlock" : "unlocks"} in ${activeSubscription?.packageName ?? "your package"} to reveal another creator.`
                      : hasPackage
                        ? "Your current package unlock limit is used. Buy a package to explore more influencers."
                        : "To explore more influencers, buy a package."}
                  </p>
                  <div className="mt-auto pt-5">
                    {canUnlockMore && nextUnlockableCreator ? (
                      <button
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#1f3729] disabled:cursor-not-allowed disabled:opacity-60"
                        type="button"
                        disabled={unlockingCreatorId !== null}
                        onClick={() => void unlockCreatorProfile(nextUnlockableCreator.profileId)}
                      >
                        <LockKeyhole size={14} aria-hidden="true" />
                        {unlockingCreatorId === nextUnlockableCreator.profileId ? "Unlocking..." : "Unlock an influencer"}
                      </button>
                    ) : (
                      <Link
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-lime px-4 text-[13px] font-bold text-[#14231a] transition hover:bg-[#e5ff85]"
                        href="/brand/dashboard/subscriptions#package-access"
                      >
                        Buy a package <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#dfe6d5] bg-white px-5 py-14 text-center">
          <Users size={26} className="mx-auto text-stone-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-ink">
            {creators.length === 0 ? "No public creator profiles yet" : "No creators match these filters"}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {creators.length === 0
              ? "Influencers must complete a profile and make it public to appear here."
              : "Try widening your search criteria or resetting filters."}
          </p>
        </div>
      )}
    </section>
  );
}
