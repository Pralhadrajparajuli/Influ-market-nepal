"use client";

import { useEffect, useMemo, useState } from "react";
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
import { marketplaceCreators, type MarketplaceCreator } from "./creator-marketplace-data";
import { creatorPlatforms } from "./creator-profile-data";

const databaseCreatorSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  location: z.string(),
  contentCategory: z.string(),
  bio: z.string(),
  contactEmail: z.string(),
  showContactEmail: z.boolean(),
  profilePicture: z.string(),
  totalFollowers: z.number().nullable(),
  socialAccounts: z.array(z.object({
    platform: z.enum(creatorPlatforms),
    handle: z.string(),
    profileUrl: z.string(),
  })),
});

const databaseCreatorsResponseSchema = z.object({
  creators: z.array(databaseCreatorSchema),
  hasPackage: z.boolean(),
});

const creatorAccessPlans = [
  { name: "Starter", price: 999, access: "Up to 10 full creator profiles each month" },
  { name: "Growth", price: 2499, access: "Up to 50 full creator profiles each month" },
  { name: "Agency", price: 4999, access: "Unlimited full creator profiles each month" },
] as const;

type CreatorCard = MarketplaceCreator & {
  isDatabaseProfile: boolean;
};

export default function CreatorMarketplace() {
  const [databaseCreators, setDatabaseCreators] = useState<CreatorCard[]>([]);
  const [isLoadingCreators, setIsLoadingCreators] = useState(true);
  const [query, setQuery] = useState("");
  const [contentCategory, setContentCategory] = useState("All categories");
  const [platform, setPlatform] = useState("All platforms");
  const [minimumFollowers, setMinimumFollowers] = useState("0");
  const [hasPackage, setHasPackage] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/creators", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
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
        setDatabaseCreators(parsed.data.creators.map((creator) => ({
          ...creator,
          socialAccounts: creator.socialAccounts,
          totalFollowers: creator.totalFollowers ?? 0,
          followerLabel: creator.totalFollowers === null
            ? "Not listed"
            : new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(creator.totalFollowers),
          isDatabaseProfile: true,
        })));
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Could not load creator profiles for the hiring dashboard.", error);
        setNotice(error instanceof Error ? error.message : "Unable to load creator profiles.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingCreators(false);
      });

    return () => controller.abort();
  }, []);

  const creators = useMemo(() => {
    const storedCreatorUsernames = new Set(databaseCreators.map((creator) => creator.username));
    const sampleCreators = marketplaceCreators
      .filter((creator) => !storedCreatorUsernames.has(creator.username))
      .map((creator) => ({ ...creator, isDatabaseProfile: false }));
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
            Find creators by category, platform, and audience size. Preview available profiles, then open a creator to learn more and start a conversation.
          </p>
        </div>
        <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-4 py-2.5 text-[9px] font-bold ${hasPackage ? "border-green-200 bg-green-50 text-green-900" : "border-[#eedcae] bg-[#fff9e9] text-[#805d19]"}`}>
          {hasPackage ? <Check size={13} aria-hidden="true" /> : <LockKeyhole size={13} aria-hidden="true" />}
          {hasPackage ? "Full access active" : "Preview access"}
        </span>
      </div>

      <div className="mt-6 grid gap-3 rounded-2xl border border-[#e3e8dc] bg-[#f6f9f2] p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Search
          <span className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} aria-hidden="true" />
            <input
              className="market-form-control pl-10 font-normal"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, category, location"
            />
          </span>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Content category
          <select className="market-form-control font-normal" value={contentCategory} onChange={(event) => setContentCategory(event.target.value)}>
            {contentCategories.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Platform
          <select className="market-form-control font-normal" value={platform} onChange={(event) => setPlatform(event.target.value)}>
            {platforms.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Minimum followers
          <select className="market-form-control font-normal" value={minimumFollowers} onChange={(event) => setMinimumFollowers(event.target.value)}>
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
            const canView = hasPackage || creatorIndex < 2;
            return (
              <article key={creator.username} className={`overflow-hidden rounded-xl border bg-white transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(38,42,32,.12)] ${canView ? "border-stone-200" : "border-stone-200/70"}`}>
                <div className="relative h-[170px] overflow-hidden bg-stone-100">
                  {canView && creator.profilePicture ? (
                    <div
                      className="absolute inset-0 bg-cover bg-center"
                      role="img"
                      aria-label={`${creator.displayName} profile picture`}
                      style={{ backgroundImage: `linear-gradient(180deg, transparent 45%, rgba(21,22,25,.72)), url("${creator.profilePicture}")` }}
                    />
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
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-[17px] font-semibold tracking-[-.5px] text-ink">
                        {canView ? creator.displayName : `Creator ${creatorIndex + 1}`}
                      </h3>
                      {canView && <p className="mt-1 text-[9px] text-stone-500">{creator.location}</p>}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded bg-stone-100 px-2 py-1 text-[9px] font-bold text-ink">
                      <Users size={12} aria-hidden="true" /> {creator.followerLabel}
                    </span>
                  </div>
                  <p className="mt-3 line-clamp-2 text-[10px] leading-5 text-stone-500">
                    {canView ? creator.bio : "Full profile details will be available after paid packages launch."}
                  </p>
                  {canView ? (
                    <Link className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-sm bg-ink px-3 text-[9px] font-bold text-white transition hover:bg-neutral-700" href={`/influencers/${encodeURIComponent(creator.username)}`}>
                      View creator profile <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-md border border-stone-300 bg-white px-3 text-[9px] font-bold text-ink transition hover:border-green-700 hover:bg-[#f6f9f2]" href="#package-access">
                      <LockKeyhole size={13} aria-hidden="true" /> View package options
                    </Link>
                  )}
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

      {!hasPackage && (
        <section id="package-access" className="relative mt-7 scroll-mt-6 overflow-hidden rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 text-white shadow-[0_18px_50px_rgba(20,35,26,.18)] sm:p-7" aria-labelledby="package-access-title">
          <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-lime/20 blur-3xl" aria-hidden="true" />
          <div className="relative">
            <div className="mb-5">
              <p className="inline-flex items-center gap-2 rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-lime">
                <Sparkles size={14} aria-hidden="true" /> CREATOR ACCESS PLANS
              </p>
              <h3 id="package-access-title" className="mt-3 font-display text-[26px] font-semibold tracking-[-.8px] text-white">
                Choose a package
              </h3>
              <p className="mt-2 max-w-[650px] text-[10px] leading-5 text-white/65">
                Proposed monthly pricing in NPR. eSewa checkout is not connected yet, so these plans do not charge or unlock profiles.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {creatorAccessPlans.map((plan, index) => (
                <article
                  className={`flex flex-col rounded-xl border bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-xl ${
                    index === 1 ? "border-lime/70 ring-2 ring-lime/25" : "border-white/70"
                  }`}
                  key={plan.name}
                >
                  {index === 1 && <span className="mb-2 text-[8px] font-bold tracking-[1.2px] text-green-800">MOST POPULAR</span>}
                  <h4 className="font-display text-[18px] font-semibold text-ink">{plan.name}</h4>
                  <p className="mt-3">
                    <span className="font-display text-[25px] font-semibold tracking-[-.8px] text-ink">
                      NPR {plan.price.toLocaleString("en-NP")}
                    </span>
                    <span className="ml-1 text-[9px] text-stone-500">/ month</span>
                  </p>
                  <p className="mt-3 min-h-10 text-[10px] leading-5 text-stone-600">{plan.access}</p>
                  <button
                    className="mt-4 inline-flex min-h-10 items-center justify-center rounded-md border border-[#d8e2d0] bg-[#f2f6ec] px-3 text-[9px] font-bold text-green-900"
                    type="button"
                    disabled
                  >
                    eSewa checkout coming soon
                  </button>
                </article>
              ))}
            </div>
            <p className="mt-4 text-[9px] text-white/55">
              Plan limits and pricing are proposals and can be adjusted before payments launch.
            </p>
          </div>
        </section>
      )}

      {notice && <p className="mt-4 rounded border border-lime-strong bg-lime/15 px-3 py-2 text-[10px] text-green-900" role="status">{notice}</p>}
    </section>
  );
}
