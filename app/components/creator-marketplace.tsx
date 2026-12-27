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
import SocialPlatformLogo from "./social-platform-logo";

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
  "h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-[13px] text-ink placeholder:text-stone-400 transition focus:border-[#14231a] focus:outline-none focus:ring-2 focus:ring-[#14231a]/10";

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
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
            Discover creators
          </h1>
          <p className="mt-1 max-w-[640px] text-sm text-stone-500">
            Filter available creators by category, platform, and audience reach. {FREE_CREATOR_PROFILE_LIMIT} profiles rotate into free access daily.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium ${
              hasPackage
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-stone-200 bg-white text-stone-700"
            }`}
          >
            {hasPackage ? <CheckCircle2 size={14} aria-hidden="true" /> : <LockKeyhole size={14} aria-hidden="true" />}
            {hasPackage
              ? `${activeSubscription?.packageName ?? "Package"} · ${remainingUnlocks} of ${activeSubscription?.profileLimit ?? 0} unlocks left`
              : `${FREE_CREATOR_PROFILE_LIMIT} free profiles daily`}
          </span>
          <Link
            href="/brand/dashboard/subscriptions#package-access"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-ink transition hover:border-stone-300 hover:bg-stone-50"
          >
            {hasPackage ? "Manage plan" : "View plans"}
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>

      {activeSubscription && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/90 bg-white px-4 py-3 text-[13px] text-stone-600 shadow-[0_1px_2px_rgba(16,24,18,0.03)]">
          <span>
            <strong className="font-semibold text-ink">{activeSubscription.packageName}</strong> package active until{" "}
            <span className="tabular-nums text-ink">{new Date(activeSubscription.expiresAt).toLocaleDateString()}</span>.
          </span>
          <span className="font-medium tabular-nums text-ink">
            {activeSubscription.unlockedProfileCount} / {activeSubscription.profileLimit} additional unlocks used
          </span>
        </div>
      )}

      <div className="rounded-xl border border-stone-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-stone-600">Search</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={15} aria-hidden="true" />
              <input
                className={`${filterControlClassName} pl-9`}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, category, or location"
              />
            </span>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-stone-600">Content category</span>
            <select
              className={filterControlClassName}
              value={contentCategory}
              onChange={(event) => setContentCategory(event.target.value)}
            >
              {contentCategories.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-stone-600">Platform</span>
            <select
              className={filterControlClassName}
              value={platform}
              onChange={(event) => setPlatform(event.target.value)}
            >
              {platforms.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-stone-600">Minimum followers</span>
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

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3 text-xs text-stone-500">
          <p className="tabular-nums">
            Showing <span className="font-semibold text-ink">{filteredCreators.length}</span> visible{" "}
            {filteredCreators.length === 1 ? "creator" : "creators"}
            {lockedCreators.length > 0 ? ` · ${lockedCreators.length} locked` : ""}
          </p>
          {hasActiveFilters && (
            <button
              className="inline-flex items-center gap-1.5 font-medium text-[#14231a] hover:underline"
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
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-950" role="status">
          {notice}
        </p>
      )}

      {isLoadingCreators ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading creator profiles">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-[390px] animate-pulse rounded-xl border border-stone-200 bg-white p-4">
              <div className="h-44 rounded-lg bg-stone-100" />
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
            <p className="rounded-xl border border-stone-200 bg-white px-4 py-3.5 text-[13px] text-stone-600">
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
                  ? "bg-emerald-100 text-emerald-900"
                  : activeRating?.tone === "good"
                    ? "bg-[#edf4df] text-[#14231a]"
                    : activeRating?.tone === "average"
                      ? "bg-stone-200 text-stone-700"
                      : "bg-amber-100 text-amber-900";

              return (
                <article
                  key={creator.username}
                  className="flex flex-col overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)] transition hover:border-stone-300 hover:shadow-sm"
                >
                  <div className="relative h-48 overflow-hidden bg-stone-100">
                    {creator.profilePicture ? (
                      <>
                        <Image
                          src={creator.profilePicture}
                          alt={`${creator.displayName} profile picture`}
                          fill
                          sizes="(max-width: 768px) 100vw, 33vw"
                          unoptimized
                          className="object-cover object-center"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent"
                        />
                      </>
                    ) : (
                      <div className="grid h-full w-full place-items-center bg-stone-100">
                        <span className="grid size-14 place-items-center rounded-full border border-stone-200 bg-white text-stone-400">
                          <Users size={22} aria-hidden="true" />
                        </span>
                      </div>
                    )}
                    <span className="absolute bottom-3 left-3 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-medium text-ink shadow-xs">
                      {creator.contentCategory}
                    </span>
                    {creator.isFreeAccess && (
                      <span className="absolute right-3 top-3 rounded-md bg-[#14231a]/90 px-2 py-1 text-[11px] font-medium text-lime">
                        Free daily
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-[17px] font-semibold tracking-[-0.015em] text-ink">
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
                              className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14231a] ${
                                isSelected
                                  ? "border-[#14231a] bg-[#14231a] text-white"
                                  : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100"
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
                        className="mt-3.5 rounded-lg border border-stone-200/80 bg-[#f9faf8] p-3"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ink">{activeAccount.platform}</span>
                          {activeAccount.handle && (
                            <span className="truncate text-stone-500">{activeAccount.handle}</span>
                          )}
                        </div>
                        <dl className="grid grid-cols-2 gap-2">
                          <div className="rounded-md border border-stone-200/70 bg-white px-2.5 py-2">
                            <dt className="text-[11px] font-medium text-stone-500">
                              {getFollowerMetricLabel(activeAccount.platform)}
                            </dt>
                            <dd className="mt-0.5 font-display text-sm font-semibold tabular-nums text-ink">
                              {activeMetrics?.followerCount !== null && activeMetrics?.followerCount !== undefined
                                ? formatCompactCount(activeMetrics.followerCount)
                                : "—"}
                            </dd>
                          </div>
                          <div className="rounded-md border border-stone-200/70 bg-white px-2.5 py-2">
                            <dt className="text-[11px] font-medium text-stone-500">Avg. views</dt>
                            <dd className="mt-0.5 font-display text-sm font-semibold tabular-nums text-ink">
                              {activeMetrics?.averageViews !== null && activeMetrics?.averageViews !== undefined
                                ? formatCompactCount(activeMetrics.averageViews)
                                : "—"}
                            </dd>
                          </div>
                          <div className="rounded-md border border-stone-200/70 bg-white px-2.5 py-2">
                            <dt className="text-[11px] font-medium text-stone-500">Avg. likes</dt>
                            <dd className="mt-0.5 font-display text-sm font-semibold tabular-nums text-ink">
                              {activeMetrics?.averageLikes !== null && activeMetrics?.averageLikes !== undefined
                                ? formatCompactCount(activeMetrics.averageLikes)
                                : "—"}
                            </dd>
                          </div>
                          <div className="rounded-md border border-stone-200/70 bg-white px-2.5 py-2">
                            <dt className="text-[11px] font-medium text-stone-500">Engagement</dt>
                            <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-display text-sm font-semibold tabular-nums text-ink">
                              <span>
                                {activeMetrics?.engagementRate !== null && activeMetrics?.engagementRate !== undefined
                                  ? formatMetricPercent(activeMetrics.engagementRate)
                                  : "—"}
                              </span>
                              {activeRating && (
                                <span className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${activePillClass}`}>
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
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#14231a] px-4 text-[13px] font-medium text-white transition hover:bg-[#1e3528]"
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
              <article className="flex flex-col overflow-hidden rounded-xl border border-dashed border-stone-300 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.03)] transition hover:border-stone-400">
                <div className="relative grid h-48 place-items-center bg-[#f4f6f1]">
                  <span className="grid size-14 place-items-center rounded-full border border-stone-200 bg-white text-[#14231a] shadow-xs">
                    <LockKeyhole size={21} aria-hidden="true" />
                  </span>
                  <span className="absolute right-3 top-3 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600">
                    {canUnlockMore && nextUnlockableCreator ? `${remainingUnlocks} left` : "Package required"}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-ink">
                    Explore more influencers
                  </h2>
                  <p className="mt-2 text-[13px] leading-6 text-stone-600">
                    {canUnlockMore && nextUnlockableCreator
                      ? `Use 1 of your ${remainingUnlocks} remaining profile ${remainingUnlocks === 1 ? "unlock" : "unlocks"} in ${activeSubscription?.packageName ?? "your package"} to view another creator.`
                      : hasPackage
                        ? "Your current package unlock limit is used. Buy a package to explore more influencers."
                        : "To explore more influencers, buy a package."}
                  </p>
                  <div className="mt-auto pt-5">
                    {canUnlockMore && nextUnlockableCreator ? (
                      <button
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#14231a] px-4 text-[13px] font-medium text-white transition hover:bg-[#1e3528] disabled:cursor-not-allowed disabled:opacity-60"
                        type="button"
                        disabled={unlockingCreatorId !== null}
                        onClick={() => void unlockCreatorProfile(nextUnlockableCreator.profileId)}
                      >
                        <LockKeyhole size={14} aria-hidden="true" />
                        {unlockingCreatorId === nextUnlockableCreator.profileId ? "Unlocking..." : "Unlock an influencer"}
                      </button>
                    ) : (
                      <Link
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#14231a] px-4 text-[13px] font-medium text-white transition hover:bg-[#1e3528]"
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
        <div className="rounded-xl border border-stone-200 bg-white px-5 py-12 text-center">
          <Users size={24} className="mx-auto text-stone-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-ink">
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
