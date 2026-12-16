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
import {
  formatCompactCount,
  formatMetricPercent,
  getEngagementRating,
  getFollowerMetricLabel,
} from "@/lib/social-metrics";
import { marketplaceCreators, type MarketplaceCreator } from "./creator-marketplace-data";
import { creatorPlatforms } from "./creator-profile-data";
import SocialPlatformLogo, { getPlatformAccentBarClass } from "./social-platform-logo";
import { formControlClassName } from "./tailwind-classes";
import { SUBSCRIPTION_PACKAGES } from "@/lib/subscription-packages";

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
  username: z.string().optional(),
  displayName: z.string().optional(),
  location: z.string().optional(),
  contentCategory: z.string(),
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

const checkoutResponseSchema = z.object({
  action: z.string().url(),
  fields: z.record(z.string(), z.string()),
});

type CreatorCard = MarketplaceCreator & {
  isDatabaseProfile: boolean;
  profileId: string | null;
  isUnlocked: boolean;
  hasAccess: boolean;
  displayTotalFollowers: number | null;
  averageViewsPerPost: number | null;
  averageLikesPerPost: number | null;
  engagementRate: number | null;
};

type CreatorMarketplaceProps = {
  paymentStatus?: string;
};

export default function CreatorMarketplace({ paymentStatus }: CreatorMarketplaceProps) {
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
  const [purchasingPackageId, setPurchasingPackageId] = useState<string | null>(null);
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
      contentCategory: creator.contentCategory,
      bio: creator.bio ?? "",
      contactEmail: creator.contactEmail ?? "",
      showContactEmail: creator.showContactEmail ?? false,
      profilePicture: creator.profilePicture ?? "",
      socialAccounts: creator.socialAccounts ?? [],
      profileId: creator.id,
      isUnlocked: creator.isUnlocked,
      hasAccess: creator.hasAccess,
      totalFollowers: creator.totalFollowers ?? 0,
      displayTotalFollowers: creator.totalFollowers ?? null,
      averageViewsPerPost: creator.averageViewsPerPost ?? null,
      averageLikesPerPost: creator.averageLikesPerPost ?? null,
      engagementRate: creator.engagementRate ?? null,
      followerLabel: creator.totalFollowers === null || creator.totalFollowers === undefined
        ? "Not listed"
        : formatCompactCount(creator.totalFollowers),
      isDatabaseProfile: true,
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

  async function beginCheckout(packageId: string) {
    setPurchasingPackageId(packageId);
    setNotice("");
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": globalThis.crypto.randomUUID(),
        },
        body: JSON.stringify({ packageId }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Unable to start eSewa checkout.";
        throw new Error(errorMessage);
      }

      const checkout = checkoutResponseSchema.safeParse(result);
      if (!checkout.success) throw new Error("The eSewa checkout response was invalid.");

      const form = document.createElement("form");
      form.method = "POST";
      form.action = checkout.data.action;
      for (const [name, value] of Object.entries(checkout.data.fields)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
    } catch (error) {
      console.error("Could not start eSewa checkout.", error);
      setNotice(error instanceof Error ? error.message : "Unable to start eSewa checkout.");
      setPurchasingPackageId(null);
    }
  }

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
      setNotice("Creator profile unlocked. You can reopen it from your saved history after renewing.");
    } catch (error) {
      console.error("Could not unlock creator profile.", error);
      setNotice(error instanceof Error ? error.message : "Unable to unlock this creator profile.");
    } finally {
      setUnlockingCreatorId(null);
    }
  }

  const creators = useMemo(() => {
    const storedCreatorUsernames = new Set(databaseCreators.map((creator) => creator.username));
    const sampleCreators = marketplaceCreators
      .filter((creator) => !storedCreatorUsernames.has(creator.username))
      .map((creator) => ({
        ...creator,
        isDatabaseProfile: false,
        profileId: null,
        isUnlocked: true,
        hasAccess: true,
        displayTotalFollowers: creator.totalFollowers,
        averageViewsPerPost: null,
        averageLikesPerPost: null,
        engagementRate: null,
      }));
    return [...databaseCreators, ...sampleCreators];
  }, [databaseCreators]);
  const contentCategories = useMemo(
    () => ["All categories", ...Array.from(new Set(creators.map((creator) => creator.contentCategory)))],
    [creators],
  );
  const platforms = useMemo(
    () => ["All platforms", ...Array.from(new Set(creators.flatMap((creator) => creator.socialAccounts.map((account) => account.platform))))],
    [creators],
  );
  const paymentStatusMessages: Record<string, string> = {
    successful: "eSewa verified your payment and activated your package.",
    pending: "Payment is still pending. Creator access will remain locked until eSewa verifies it.",
    failed: "eSewa did not complete the payment. No package was activated.",
    cancelled: "The eSewa payment was cancelled. No package was activated.",
    unverified: "We could not verify this payment yet. No package was activated; verification will retry.",
  };

  const filteredCreators = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const minimum = Number(minimumFollowers);

    return creators.filter((creator) => {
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

  return (
    <section className="mt-7 rounded-2xl border border-stone-200 bg-gradient-to-b from-white to-[#fbfcf8] p-5 shadow-[0_20px_55px_rgba(38,42,32,.08)] sm:p-7" aria-labelledby="creator-marketplace-title">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-[#e8f0db] px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-green-900">
            <Sparkles size={13} aria-hidden="true" /> CREATOR DISCOVERY
          </p>
          <h2 id="creator-marketplace-title" className="mt-3 font-display text-[clamp(28px,3vw,34px)] font-semibold tracking-[-1.2px] text-ink">
            Find your next collaborator.
          </h2>
          <p className="mt-2 max-w-[620px] text-[11px] leading-6 text-stone-500">
            Find creators by category, platform, and audience size. Unlock unique creator profiles with a package, then start a conversation.
          </p>
        </div>
        <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-4 py-2.5 text-[9px] font-bold ${hasPackage ? "border-green-200 bg-green-50 text-green-900" : "border-[#eedcae] bg-[#fff9e9] text-[#805d19]"}`}>
          {hasPackage ? <Check size={13} aria-hidden="true" /> : <LockKeyhole size={13} aria-hidden="true" />}
          {hasPackage ? `${activeSubscription?.packageName ?? "Package"} access active` : "Preview access"}
        </span>
      </div>

      {paymentStatus && paymentStatusMessages[paymentStatus] && (
        <p
          className={`mt-4 rounded-lg border px-4 py-3 text-[10px] ${
            paymentStatus === "successful"
              ? "border-green-200 bg-green-50 text-green-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
          role="status"
        >
          {paymentStatusMessages[paymentStatus]}
        </p>
      )}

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
          <Filter size={13} aria-hidden="true" /> {filteredCreators.length} creators match
        </p>
        {filteredCreators.length !== creators.length && (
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
      ) : filteredCreators.length > 0 ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCreators.map((creator) => {
            const creatorIndex = creators.findIndex((item) => item.username === creator.username);
            const canView = creator.isDatabaseProfile ? creator.hasAccess : true;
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
                      {creator.isUnlocked
                        ? "Previously unlocked and saved. Renew a package to restore access."
                        : hasPackage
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
                      creator.isDatabaseProfile && hasPackage && creator.profileId ? (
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
                        <Link className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-3 text-[9px] font-bold text-ink transition hover:border-green-700 hover:bg-[#f6f9f2]" href="#package-access">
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
      ) : (
        <p className="mt-4 rounded border border-stone-200 bg-stone-50 p-5 text-center text-[10px] text-stone-500">
          No creators match these filters. Try widening your search.
        </p>
      )}

      <section id="package-access" className="relative mt-7 scroll-mt-6 overflow-hidden rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 text-white shadow-[0_18px_50px_rgba(20,35,26,.18)] sm:p-7" aria-labelledby="package-access-title">
          <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-lime/20 blur-3xl" aria-hidden="true" />
          <div className="relative">
            <div className="mb-5">
              <p className="inline-flex items-center gap-2 rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-lime">
                <Sparkles size={14} aria-hidden="true" /> CREATOR ACCESS PLANS
              </p>
              <h3 id="package-access-title" className="mt-3 font-display text-[26px] font-semibold tracking-[-.8px] text-white">
                {hasPackage ? "Renew or upgrade your package" : "Choose a package"}
              </h3>
              <p className="mt-2 max-w-[650px] text-[10px] leading-5 text-white/65">
                Pay securely through eSewa. Package prices, durations, and unique profile limits are verified on the server.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {SUBSCRIPTION_PACKAGES.map((plan) => (
                <article
                  className={`flex flex-col rounded-xl border bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-xl ${
                    plan.popular ? "border-lime/70 ring-2 ring-lime/25" : "border-white/70"
                  }`}
                  key={plan.id}
                >
                  {plan.popular && <span className="mb-2 text-[8px] font-bold tracking-[1.2px] text-green-800">MOST POPULAR</span>}
                  <h4 className="font-display text-[18px] font-semibold text-ink">{plan.name}</h4>
                  <p className="mt-3">
                    <span className="font-display text-[25px] font-semibold tracking-[-.8px] text-ink">
                      NPR {plan.amount.toLocaleString("en-NP")}
                    </span>
                    <span className="ml-1 text-[9px] text-stone-500">/ package</span>
                  </p>
                  <p className="mt-3 min-h-10 text-[10px] leading-5 text-stone-600">
                    {plan.durationDays} days of access · Up to {plan.profileLimit} unique full influencer profiles
                  </p>
                  <button
                    className="mt-4 inline-flex min-h-10 items-center justify-center rounded-md border border-[#d8e2d0] bg-[#f2f6ec] px-3 text-[9px] font-bold text-green-900 disabled:cursor-wait disabled:opacity-60"
                    type="button"
                    disabled={purchasingPackageId !== null}
                    onClick={() => void beginCheckout(plan.id)}
                  >
                    {purchasingPackageId === plan.id ? "Redirecting to eSewa…" : "Continue with eSewa"}
                  </button>
                </article>
              ))}
            </div>
            <p className="mt-4 text-[9px] text-white/55">
              Upgrades take effect immediately and preserve any remaining active time. Saved profiles restore automatically and do not use the new package’s unlock limit.
            </p>
          </div>
      </section>

      {notice && <p className="mt-4 rounded border border-lime-strong bg-lime/15 px-3 py-2 text-[10px] text-green-900" role="status">{notice}</p>}
    </section>
  );
}
