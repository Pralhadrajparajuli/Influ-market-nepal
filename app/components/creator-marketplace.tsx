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
import { marketplaceCreators } from "./creator-marketplace-data";

const PACKAGE_STORAGE_KEY = "influ-market.demo-package";

const contentCategories = ["All categories", ...Array.from(new Set(marketplaceCreators.map((creator) => creator.contentCategory)))];
const platforms = ["All platforms", ...Array.from(new Set(marketplaceCreators.flatMap((creator) => creator.socialAccounts.map((account) => account.platform))))];

export default function CreatorMarketplace() {
  const [query, setQuery] = useState("");
  const [contentCategory, setContentCategory] = useState("All categories");
  const [platform, setPlatform] = useState("All platforms");
  const [minimumFollowers, setMinimumFollowers] = useState("0");
  const [hasPackage, setHasPackage] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setHasPackage(window.localStorage.getItem(PACKAGE_STORAGE_KEY) === "active");
  }, []);

  const filteredCreators = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const minimum = Number(minimumFollowers);

    return marketplaceCreators.filter((creator) => {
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
  }, [contentCategory, minimumFollowers, platform, query]);

  function activateDemoPackage() {
    try {
      window.localStorage.setItem(PACKAGE_STORAGE_KEY, "active");
      setHasPackage(true);
      setNotice("Demo package activated. Full creator profiles are now available on this device.");
    } catch {
      setNotice("The demo package could not be saved. Check your browser storage settings and try again.");
    }
  }

  return (
    <section className="mt-7 rounded-md border border-stone-200 bg-white p-5 shadow-[0_14px_40px_rgba(38,42,32,.04)] sm:p-7" aria-labelledby="creator-marketplace-title">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[9px] font-bold tracking-[1.7px] text-green-800">CREATOR DISCOVERY</p>
          <h2 id="creator-marketplace-title" className="mt-2 font-display text-[28px] font-semibold tracking-[-1.2px] text-ink">
            Find your next collaborator.
          </h2>
          <p className="mt-2 max-w-[620px] text-[11px] leading-6 text-stone-500">
            Filter creators by content category, platform, audience size, or location. Two preview profiles are always visible.
          </p>
        </div>
        <span className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-2 text-[9px] font-bold ${hasPackage ? "bg-lime/30 text-green-950" : "bg-stone-100 text-stone-600"}`}>
          {hasPackage ? <Check size={13} aria-hidden="true" /> : <LockKeyhole size={13} aria-hidden="true" />}
          {hasPackage ? "Full access active" : "Preview access"}
        </span>
      </div>

      <div className="mt-6 grid gap-3 rounded border border-stone-200 bg-stone-50 p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Search
          <span className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} aria-hidden="true" />
            <input
              className="min-h-10 w-full rounded border border-stone-300 bg-white pl-9 pr-3 text-[10px] font-normal text-ink outline-none focus:border-green-700"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, category, location"
            />
          </span>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Content category
          <select className="min-h-10 rounded border border-stone-300 bg-white px-3 text-[10px] font-normal text-ink outline-none focus:border-green-700" value={contentCategory} onChange={(event) => setContentCategory(event.target.value)}>
            {contentCategories.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Platform
          <select className="min-h-10 rounded border border-stone-300 bg-white px-3 text-[10px] font-normal text-ink outline-none focus:border-green-700" value={platform} onChange={(event) => setPlatform(event.target.value)}>
            {platforms.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[9px] font-bold text-stone-600">
          Minimum followers
          <select className="min-h-10 rounded border border-stone-300 bg-white px-3 text-[10px] font-normal text-ink outline-none focus:border-green-700" value={minimumFollowers} onChange={(event) => setMinimumFollowers(event.target.value)}>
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
        {filteredCreators.length !== marketplaceCreators.length && (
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

      {filteredCreators.length > 0 ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCreators.map((creator, index) => {
            const marketplaceIndex = marketplaceCreators.findIndex((item) => item.username === creator.username);
            const canView = hasPackage || marketplaceIndex < 2;
            return (
              <article key={creator.username} className={`overflow-hidden rounded-md border bg-white ${canView ? "border-stone-200" : "border-stone-200/70"}`}>
                <div className="relative h-[155px] overflow-hidden bg-stone-100">
                  {canView ? (
                    <div
                      className="absolute inset-0 bg-cover bg-center"
                      role="img"
                      aria-label={`${creator.displayName} profile picture`}
                      style={{ backgroundImage: `linear-gradient(180deg, transparent 45%, rgba(21,22,25,.72)), url("${creator.profilePicture}")` }}
                    />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-stone-100 to-stone-200">
                      <span className="grid size-16 place-items-center rounded-full border border-stone-300 bg-white text-stone-400">
                        <LockKeyhole size={22} aria-hidden="true" />
                      </span>
                    </div>
                  )}
                  <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[8px] font-bold text-ink backdrop-blur">
                    {creator.contentCategory}
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-[17px] font-semibold tracking-[-.5px] text-ink">
                        {canView ? creator.displayName : `Creator ${index + 1}`}
                      </h3>
                      <p className="mt-1 text-[9px] text-stone-500">{creator.location}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded bg-stone-100 px-2 py-1 text-[9px] font-bold text-ink">
                      <Users size={12} aria-hidden="true" /> {creator.followerLabel}
                    </span>
                  </div>
                  <p className="mt-3 line-clamp-2 text-[10px] leading-5 text-stone-500">
                    {canView ? creator.bio : "Unlock the package to reveal the creator’s name, profile picture, and full bio."}
                  </p>
                  {canView ? (
                    <Link className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-sm bg-ink px-3 text-[9px] font-bold text-white transition hover:bg-neutral-700" href={`/influencers/${creator.username}`}>
                      View creator profile <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  ) : (
                    <button className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-sm border border-stone-300 bg-white px-3 text-[9px] font-bold text-ink transition hover:border-green-700" type="button" onClick={() => document.getElementById("package-access")?.scrollIntoView({ behavior: "smooth" })}>
                      <LockKeyhole size={13} aria-hidden="true" /> Unlock profile
                    </button>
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
        <aside id="package-access" className="mt-6 flex flex-col justify-between gap-5 rounded-md bg-ink p-5 text-white sm:flex-row sm:items-center sm:p-6">
          <div>
            <p className="flex items-center gap-2 text-[9px] font-bold tracking-[1.5px] text-lime">
              <Sparkles size={14} aria-hidden="true" /> CREATOR ACCESS PACKAGE
            </p>
            <h3 className="mt-2 font-display text-[21px] font-semibold tracking-[-.7px]">Unlock every creator profile.</h3>
            <p className="mt-2 max-w-[560px] text-[10px] leading-5 text-stone-300">
              Reveal names, photos, bios, and collaboration details. This demo activates access locally without a real payment.
            </p>
          </div>
          <button className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-sm bg-lime px-4 text-[10px] font-bold text-ink transition hover:bg-white" type="button" onClick={activateDemoPackage}>
            Activate demo package <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </aside>
      )}

      {notice && <p className="mt-4 rounded border border-lime-strong bg-lime/15 px-3 py-2 text-[10px] text-green-900" role="status">{notice}</p>}
    </section>
  );
}
