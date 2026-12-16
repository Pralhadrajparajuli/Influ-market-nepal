"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Filter,
  LockKeyhole,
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
import { formControlClassName } from "./tailwind-classes";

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
  const canUnlockMore = Boolean(
    activeSubscription &&
    activeSubscription.unlockedProfileCount < activeSubscription.profileLimit,
  );

  return (
    <section className="mt-7 rounded-2xl border border-stone-200 bg-gradient-to-b from-white to-[#fbfcf8] p-5 shadow-[0_20px_55px_rgba(38,42,32,.08)] sm:p-7" aria-label="Creator discovery">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-[#e8f0db] px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-green-900">
            <Sparkles size={13} aria-hidden="true" /> CREATOR DISCOVERY
          </p>
          <p className="mt-2 max-w-[620px] text-[11px] leading-6 text-stone-500">
            Find creators by category, platform, and audience size. Two eligible profiles rotate into free access each day; packages unlock additional profiles without using free-access slots.
          </p>
        </div>
        <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-4 py-2.5 text-[9px] font-bold ${hasPackage ? "border-green-200 bg-green-50 text-green-900" : "border-[#eedcae] bg-[#fff9e9] text-[#805d19]"}`}>
          {hasPackage ? <Check size={13} aria-hidden="true" /> : <LockKeyhole size={13} aria-hidden="true" />}
          {hasPackage ? `${activeSubscription?.packageName ?? "Package"} access active` : `Up to ${FREE_CREATOR_PROFILE_LIMIT} free profiles`}
        </span>
      </div>

      {activeSubscription && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-[10px] text-green-950">
          <span>
            <strong>{activeSubscription.packageName}</strong> access is active until{" "}
            {new Date(activeSubscription.expiresAt).toLocaleString()}.
          </span>
          <span className="font-semibold">
            {activeSubscription.unlockedProfileCount} / {activeSubscription.profileLimit} new profiles unlocked
          </span>
        </div>
      )}

      <div className="mt-6 grid gap-3 rounded-2xl border border-[#e3e8dc] bg-[#f6f9f2] p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Search
          <span className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} aria-hidden="true" />
            <input
              className={`${formControlClassName} pl-10 font-normal`}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, category, location"
            />
          </span>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Content category
          <select className={`${formControlClassName} font-normal`} value={contentCategory} onChange={(event) => setContentCategory(event.target.value)}>
            {contentCategories.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Platform
          <select className={`${formControlClassName} font-normal`} value={platform} onChange={(event) => setPlatform(event.target.value)}>
            {platforms.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Minimum followers
          <select className={`${formControlClassName} font-normal`} value={minimumFollowers} onChange={(event) => setMinimumFollowers(event.target.value)}>
            <option value="0">Any audience size</option>
            <option value="50000">50K+</option>
            <option value="100000">100K+</option>
            <option value="150000">150K+</option>
            <option value="200000">200K+</option>
          </select>
        </label>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[9px] text-stone-500">
          <Filter size={13} aria-hidden="true" /> {filteredCreators.length} visible match · {lockedCreators.length} locked
        </p>
        {(query || contentCategory !== "All categories" || platform !== "All platforms" || minimumFollowers !== "0") && (
          <button className="text-[9px] font-bold text-green-900 underline underline-offset-4" type="button" onClick={() => {
            setQuery("");
            setContentCategory("All categories");
            setPlatform("All platforms");
            setMinimumFollowers("0");
          }}>
            Clear filters
          </button>
        )}
      </div>

      {isLoadingCreators ? (
        <p className="mt-4 rounded border border-stone-200 bg-stone-50 p-5 text-center text-[10px] text-stone-500" role="status">
          Loading creator profiles…
        </p>
      ) : filteredCreators.length > 0 || lockedCreators.length > 0 ? (
        <>
        {filteredCreators.length === 0 && creators.length > 0 && (
          <p className="mt-4 rounded-lg border border-stone-200 bg-stone-50 p-4 text-center text-[10px] text-stone-500">
            No available creators match these filters. Locked profiles remain listed below.
          </p>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCreators.map((creator) => {
            const creatorIndex = creators.findIndex((item) => item.username === creator.username);
            const canView = creator.hasAccess;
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
                ? "bg-[#14251b] text-lime"
                : activeRating?.tone === "good"
                  ? "bg-[#e3f0d3] text-green-950"
                  : activeRating?.tone === "average"
                    ? "bg-stone-200 text-stone-700"
                    : "bg-amber-100 text-amber-900";

            return (
              <article key={creator.username} className={`flex flex-col overflow-hidden rounded-xl border bg-white transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(38,42,32,.12)] ${canView ? "border-stone-200" : "border-stone-200/70"}`}>
                <div className="relative h-[170px] overflow-hidden bg-stone-100">
                  {canView && creator.profilePicture ? (
                    <div className="absolute inset-0">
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
                        className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[rgba(21,22,25,.72)]"
                      />
                    </div>
                  ) : canView ? (
                    <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-stone-100 to-stone-200">
                      <span className="grid size-16 place-items-center rounded-full border border-stone-300 bg-white text-stone-400">
                        <Users size={22} aria-hidden="true" />
                      </span>
                    </div>
                  ) : (
                    <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-stone-100 to-stone-200">
                      <span className="grid size-16 place-items-center rounded-full border border-stone-300 bg-white text-stone-400">
                        <LockKeyhole size={22} aria-hidden="true" />
                      </span>
                    </div>
                  )}
                  {canView && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[8px] font-bold text-ink backdrop-blur">
                      {creator.contentCategory}
                    </span>
                  )}
                  {creator.isFreeAccess && (
                    <span className="absolute right-3 top-3 rounded-full bg-lime px-2.5 py-1 text-[8px] font-bold text-[#14231a]">
                      FREE
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[17px] font-semibold tracking-[-.5px] text-ink">
                        {canView ? creator.displayName : `Creator ${creatorIndex + 1}`}
                      </h3>
                      {canView && <p className="mt-1 truncate text-[9px] text-stone-500">{creator.location}</p>}
                    </div>
                    {!canView && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#edf4df] px-2.5 py-1 text-[9px] font-bold text-green-950">
                        <Users size={11} aria-hidden="true" /> {creator.followerLabel}
                      </span>
                    )}
                  </div>

                  {!canView && (
                    <p className="mt-3 line-clamp-2 text-[10px] leading-5 text-stone-500">
                      {hasPackage
                        ? "Use one profile from your active package to view these details."
                        : "Choose a package to unlock creator details."}
                    </p>
                  )}

                  {canView && creator.socialAccounts.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5" role="tablist" aria-label={`Social media platforms for ${creator.displayName}`}>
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
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-[9px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14251b] ${
                              isSelected
                                ? "border-[#14251b] bg-[#14251b] text-white shadow-xs"
                                : "border-stone-200 bg-[#fafbf8] text-stone-700 hover:border-stone-300 hover:bg-stone-100"
                            }`}
                          >
                            <SocialPlatformLogo platform={account.platform} size="sm" />
                            <span>{account.platform}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {canView && activeAccount && (
                    <div
                      role="tabpanel"
                      aria-label={`${activeAccount.platform} metrics for ${creator.displayName}`}
                      className="relative mt-3 overflow-hidden rounded-xl border border-[#e3e8dc] bg-[#f7faf4] p-2.5"
                    >
                      <div
                        aria-hidden="true"
                        className={`absolute inset-x-0 top-0 h-[2px] ${getPlatformAccentBarClass(activeAccount.platform)}`}
                      />
                      <div className="mb-2 flex items-center justify-between gap-2 px-0.5 pt-0.5">
                        <span className="text-[9px] font-bold text-ink">{activeAccount.platform}</span>
                        {activeAccount.handle && (
                          <span className="truncate text-[9px] text-stone-500">{activeAccount.handle}</span>
                        )}
                      </div>
                      <dl className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-white px-2.5 py-2 shadow-2xs">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-400">
                            {getFollowerMetricLabel(activeAccount.platform).toUpperCase()}
                          </dt>
                          <dd className="mt-0.5 font-display text-[13px] font-bold text-ink">
                            {activeMetrics?.followerCount !== null && activeMetrics?.followerCount !== undefined
                              ? formatCompactCount(activeMetrics.followerCount)
                              : "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-white px-2.5 py-2 shadow-2xs">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-400">AVG. VIEWS</dt>
                          <dd className="mt-0.5 font-display text-[13px] font-bold text-ink">
                            {activeMetrics?.averageViews !== null && activeMetrics?.averageViews !== undefined
                              ? formatCompactCount(activeMetrics.averageViews)
                              : "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-white px-2.5 py-2 shadow-2xs">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-400">AVG. LIKES</dt>
                          <dd className="mt-0.5 font-display text-[13px] font-bold text-ink">
                            {activeMetrics?.averageLikes !== null && activeMetrics?.averageLikes !== undefined
                              ? formatCompactCount(activeMetrics.averageLikes)
                              : "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-white px-2.5 py-2 shadow-2xs">
                          <dt className="text-[8px] font-bold tracking-wide text-stone-400">ENGAGEMENT</dt>
                          <dd className="mt-0.5 flex flex-wrap items-center gap-1 font-display text-[13px] font-bold text-ink">
                            <span>
                              {activeMetrics?.engagementRate !== null && activeMetrics?.engagementRate !== undefined
                                ? formatMetricPercent(activeMetrics.engagementRate)
                                : "—"}
                            </span>
                            {activeRating && (
                              <span className={`rounded-full px-1.5 py-0.5 font-sans text-[7px] font-bold ${activePillClass}`}>
                                {activeRating.label}
                              </span>
                            )}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}

                  <div className="mt-auto pt-4">
                    {canView ? (
                      <Link className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#14251b] px-3.5 text-[10px] font-bold text-white transition hover:bg-green-900" href={`/influencers/${encodeURIComponent(creator.username)}`}>
                        View creator profile <ArrowUpRight size={13} aria-hidden="true" />
                      </Link>
                    ) : (
                      hasPackage && creator.profileId ? (
                        <button
                          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-3 text-[9px] font-bold text-ink transition hover:border-green-700 hover:bg-[#f6f9f2] disabled:cursor-not-allowed disabled:opacity-60"
                          type="button"
                          disabled={unlockingCreatorId !== null}
                          onClick={() => void unlockCreatorProfile(creator.profileId!)}
                        >
                          <LockKeyhole size={13} aria-hidden="true" />
                          {unlockingCreatorId === creator.profileId ? "Unlocking…" : "Unlock profile"}
                        </button>
                      ) : (
                        <Link className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-3 text-[9px] font-bold text-ink transition hover:border-green-700 hover:bg-[#f6f9f2]" href="/brand/dashboard/subscriptions#package-access">
                          <LockKeyhole size={13} aria-hidden="true" /> View package options
                        </Link>
                      )
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {lockedCreators.length > 0 && (
          <section className="mt-7" aria-labelledby="locked-creators-title">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[8px] font-bold tracking-[1.4px] text-stone-400">MORE TO DISCOVER</p>
                <h3 id="locked-creators-title" className="mt-1 font-display text-[18px] font-semibold text-ink">
                  Locked creator profiles
                </h3>
              </div>
              <span className="rounded-full bg-stone-100 px-3 py-1 text-[8px] font-semibold text-stone-500">
                {lockedCreators.length} hidden until unlocked
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {lockedCreators.map((creator) => {
                const card = (
                  <>
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#edf1e8] text-stone-500">
                      <LockKeyhole size={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10px] font-bold text-ink">Influencer profile</span>
                      <span className="mt-1 block text-[9px] leading-4 text-stone-500">
                        {canUnlockMore
                          ? "Use an available profile unlock to view this creator."
                          : hasPackage
                            ? "Your package limit is used. Upgrade to unlock more."
                            : "Choose a package to view this creator."}
                      </span>
                      <span className="mt-2 inline-flex items-center gap-1 text-[8px] font-bold text-green-900">
                        {canUnlockMore ? "Unlock profile" : "View access plans"}
                        <ArrowUpRight size={11} aria-hidden="true" />
                      </span>
                    </span>
                  </>
                );

                if (canUnlockMore && !creator.isUnlocked) {
                  return (
                    <article
                      key={creator.profileId}
                      className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
                    >
                      {card}
                      <button
                        className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-[#d8e2d0] bg-[#f2f6ec] px-3 text-[8px] font-bold text-green-900 transition hover:bg-[#e8f0db] disabled:cursor-not-allowed disabled:opacity-60"
                        type="button"
                        disabled={unlockingCreatorId !== null}
                        onClick={() => void unlockCreatorProfile(creator.profileId)}
                      >
                        {unlockingCreatorId === creator.profileId ? "Unlocking…" : "Unlock"}
                      </button>
                    </article>
                  );
                }

                return (
                  <Link
                    key={creator.profileId}
                    href="/brand/dashboard/subscriptions#package-access"
                    aria-label={hasPackage
                      ? "View subscription plans to upgrade and unlock a creator profile"
                      : "View subscription plans to unlock a creator profile"}
                    className="flex items-center gap-3 rounded-xl border border-dashed border-stone-300 bg-white/80 p-4 transition hover:border-green-800 hover:bg-white hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
                  >
                    {card}
                  </Link>
                );
              })}
            </div>
          </section>
        )}
        </>
      ) : (
        <p className="mt-4 rounded border border-stone-200 bg-stone-50 p-5 text-center text-[10px] text-stone-500">
          {creators.length === 0
            ? "No public creator profiles are available yet. Influencers must complete a profile and make it public to appear here."
            : "No creators match these filters. Try widening your search."}
        </p>
      )}

      {notice && <p className="mt-4 rounded border border-lime-strong bg-lime/15 px-3 py-2 text-[10px] text-green-900" role="status">{notice}</p>}
    </section>
  );
}
