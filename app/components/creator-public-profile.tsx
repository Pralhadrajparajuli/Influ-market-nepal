"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Eye,
  Facebook,
  Heart,
  Instagram,
  LockKeyhole,
  Mail,
  MapPin,
  MessageCircle,
  Music2,
  PencilLine,
  Users,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import CreatorChat from "./creator-chat";
import BrandMark from "./brand-mark";
import {
  CREATOR_PROFILE_STORAGE_KEY,
  DEMO_CREATOR_USERNAME,
  demoCreatorProfile,
  isCreatorProfile,
  type CreatorPlatform,
  type CreatorProfile,
} from "./creator-profile-data";
import { getMarketplaceCreator, marketplaceCreators } from "./creator-marketplace-data";

const platformIcons: Record<CreatorPlatform, LucideIcon> = {
  YouTube: Youtube,
  Facebook,
  Instagram,
  TikTok: Music2,
};

type CreatorPublicProfileProps = {
  username: string;
};

export default function CreatorPublicProfile({ username }: CreatorPublicProfileProps) {
  const [profile, setProfile] = useState<CreatorProfile | null>(
    getMarketplaceCreator(username) ?? (username === DEMO_CREATOR_USERNAME ? demoCreatorProfile : null),
  );
  const [isSavedProfile, setIsSavedProfile] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [hasPackage, setHasPackage] = useState(false);
  const marketplaceIndex = marketplaceCreators.findIndex((creator) => creator.username === username);
  const isLockedMarketplaceProfile = marketplaceIndex >= 2 && !hasPackage;

  useEffect(() => {
    setHasPackage(window.localStorage.getItem("influ-market.demo-package") === "active");
    try {
      const savedProfile = window.localStorage.getItem(CREATOR_PROFILE_STORAGE_KEY);
      if (savedProfile) {
        const parsedProfile: unknown = JSON.parse(savedProfile);
        if (!isCreatorProfile(parsedProfile)) {
          setLoadError("Saved profile data could not be read. You can reopen Edit Profile to replace it.");
          setProfile(username === DEMO_CREATOR_USERNAME ? demoCreatorProfile : null);
          return;
        }
        if (parsedProfile.username === username) {
          setProfile(parsedProfile);
          setIsSavedProfile(true);
          return;
        }
      }

      const marketplaceCreator = getMarketplaceCreator(username);
      if (marketplaceCreator) {
        setProfile(marketplaceCreator);
        setIsSavedProfile(false);
      } else if (username === DEMO_CREATOR_USERNAME) {
        setProfile(demoCreatorProfile);
        setIsSavedProfile(false);
      } else {
        setProfile(null);
      }
    } catch {
      setLoadError("Browser storage is unavailable. Showing the sample profile instead.");
      setProfile(getMarketplaceCreator(username) ?? (username === DEMO_CREATOR_USERNAME ? demoCreatorProfile : null));
    }
  }, [username]);

  return (
    <div className="min-h-svh bg-paper">
      <header className="mx-auto flex h-[76px] w-full max-w-[1160px] items-center justify-between border-b border-stone-200 px-5 sm:px-8">
        <BrandMark />
        <Link className="inline-flex items-center gap-2 text-[10px] font-semibold text-stone-600 transition hover:text-ink" href="/login">
          <ArrowLeft size={14} aria-hidden="true" /> Sign in
        </Link>
      </header>

      <main className="mx-auto max-w-[1160px] px-5 py-8 sm:px-8 sm:py-12">
        {isLockedMarketplaceProfile ? (
          <section className="mx-auto max-w-[540px] rounded-md border border-stone-200 bg-white p-7 text-center sm:p-9">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-stone-100 text-stone-500">
              <LockKeyhole size={21} aria-hidden="true" />
            </span>
            <p className="mt-5 text-[9px] font-bold tracking-[1.6px] text-green-900">FULL PROFILE LOCKED</p>
            <h1 className="mt-2 font-display text-[28px] font-semibold tracking-[-1px] text-ink">Unlock creator details</h1>
            <p className="mt-3 text-[11px] leading-6 text-stone-500">
              Activate the demo access package from your hiring dashboard to reveal this creator’s name, photo, and full profile.
            </p>
            <Link className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-sm bg-ink px-4 text-[10px] font-bold text-white" href="/brand/dashboard">
              Go to dashboard <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </section>
        ) : profile ? (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[9px] font-bold tracking-[1.7px] text-green-900">
                {isSavedProfile ? "CREATOR PROFILE · LOCAL PREVIEW" : "CREATOR PROFILE · SAMPLE PREVIEW"}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <p className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-[8px] font-semibold text-stone-500">
                  {isSavedProfile ? "Saved on this device only" : "Demo profile and metrics — not connected to a creator account"}
                </p>
                <Link
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-stone-300 bg-white px-3 text-[9px] font-bold text-ink transition hover:border-stone-500"
                  href="/influencer/profile?edit=1"
                >
                  <PencilLine size={13} aria-hidden="true" /> Edit profile
                </Link>
              </div>
            </div>

            {loadError && (
              <p className="mb-4 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[10px] text-amber-900" role="status">{loadError}</p>
            )}

            <section className="grid items-start gap-5 lg:grid-cols-[1.3fr_.7fr]" aria-label="Creator profile and partnership contact">
              <article className="overflow-hidden rounded-md border border-stone-200 bg-white">
                <div className="relative h-[170px] bg-[#dfe8cf] sm:h-[210px]">
                  <div
                    className="absolute inset-0 bg-cover bg-center"
                    role="img"
                    aria-label={`${profile.displayName} profile cover`}
                    style={{ backgroundImage: `linear-gradient(90deg, rgba(20,25,17,.23), transparent 70%), url("${profile.profilePicture}")` }}
                  />
                  <span className="absolute bottom-4 left-5 rounded-full border border-white/40 bg-white/90 px-3 py-1.5 text-[8px] font-bold tracking-[1px] text-ink">
                    {profile.contentCategory.toUpperCase()}
                  </span>
                </div>

                <div className="px-5 pb-6 sm:px-7">
                  <div className="-mt-9 mb-4 flex items-end justify-between gap-3">
                    <div
                      className="size-[76px] rounded-full border-4 border-white bg-cover bg-center shadow-sm sm:size-[88px]"
                      role="img"
                      aria-label={`${profile.displayName} profile picture`}
                      style={{ backgroundImage: `url("${profile.profilePicture}")` }}
                    />
                    <span className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-lime/35 px-3 py-1.5 text-[8px] font-bold text-green-950">
                      <BadgeCheck size={13} aria-hidden="true" /> {isSavedProfile ? "YOUR PROFILE" : "PROFILE PREVIEW"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h1 className="font-display text-[clamp(25px,4vw,36px)] font-semibold tracking-[-1.4px] text-ink">{profile.displayName}</h1>
                      <p className="mt-1 text-[10px] text-stone-500">@{profile.username}</p>
                    </div>
                    <p className="inline-flex items-center gap-1.5 pt-1 text-[9px] text-stone-500">
                      <MapPin size={13} aria-hidden="true" /> {profile.location}
                    </p>
                  </div>

                  <p className="mt-5 max-w-[650px] whitespace-pre-line text-[11px] leading-6 text-stone-600">{profile.bio}</p>
                </div>
              </article>

              <aside className="space-y-4">
                <section className="rounded-md border border-stone-200 bg-white p-5" aria-labelledby="partnership-title">
                  <p className="text-[8px] font-bold tracking-[1.5px] text-green-900">LET’S MAKE SOMETHING GOOD</p>
                  <h2 id="partnership-title" className="mb-2 mt-2 font-display text-[21px] font-semibold tracking-[-.7px] text-ink">Work with {profile.displayName.split(" ")[0]}</h2>
                  <p className="mb-4 text-[10px] leading-5 text-stone-500">
                    For campaign ideas, product partnerships, and thoughtful collaborations.
                  </p>
                  {profile.showContactEmail ? (
                    <>
                      <a className="flex min-h-[43px] items-center justify-center gap-2 rounded-sm bg-ink px-4 text-[10px] font-bold text-white transition hover:bg-neutral-700" href={`mailto:${profile.contactEmail}`}>
                        <Mail size={14} aria-hidden="true" /> {profile.contactEmail} <ArrowUpRight size={13} aria-hidden="true" />
                      </a>
                      {!isSavedProfile && <p className="mt-2 text-center text-[8px] leading-4 text-stone-400">Sample contact address for this demo profile.</p>}
                    </>
                  ) : (
                    <p className="rounded border border-stone-200 bg-stone-50 px-3 py-3 text-center text-[10px] text-stone-500">
                      Collaboration email is hidden.
                    </p>
                  )}
                </section>

                <CreatorChat />
              </aside>
            </section>

            <section className="mt-8" aria-labelledby="platforms-title">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[8px] font-bold tracking-[1.5px] text-green-900">COMMUNITY & PERFORMANCE</p>
                  <h2 id="platforms-title" className="mt-1 font-display text-[22px] font-semibold tracking-[-.8px] text-ink">Social platforms</h2>
                </div>
                <p className="text-[8px] text-stone-400">{isSavedProfile ? "Manually entered preview metrics" : "Sample metrics for layout preview only"}</p>
              </div>

              {profile.socialAccounts.length ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {profile.socialAccounts.map((account) => {
                    const PlatformIcon = platformIcons[account.platform];
                    return (
                      <article className="rounded-md border border-stone-200 bg-white p-5 sm:p-6" key={account.platform}>
                        <header className="flex items-center justify-between gap-4 border-b border-stone-100 pb-4">
                          <div className="flex items-center gap-3">
                            <span className="grid size-10 place-items-center rounded-full bg-lime/30 text-green-950">
                              <PlatformIcon size={18} aria-hidden="true" />
                            </span>
                            <div>
                              <h3 className="text-[12px] font-bold text-ink">{account.platform}</h3>
                              <p className="mt-1 text-[9px] text-stone-500">{account.handle}</p>
                            </div>
                          </div>
                          {account.profileUrl && (
                            <a className="inline-flex items-center gap-1 text-[9px] font-semibold text-green-900 hover:underline" href={account.profileUrl} target="_blank" rel="noreferrer">
                              View profile <ArrowUpRight size={12} aria-hidden="true" />
                            </a>
                          )}
                        </header>

                        <dl className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4">
                          <div className="rounded bg-stone-50 p-3">
                            <dt className="flex items-center gap-1 text-[8px] text-stone-500"><Users size={11} aria-hidden="true" /> Community</dt>
                            <dd className="mt-1.5 text-[15px] font-bold tracking-tight text-ink">{account.followers || "—"}</dd>
                          </div>
                          <div className="rounded bg-stone-50 p-3">
                            <dt className="flex items-center gap-1 text-[8px] text-stone-500"><Heart size={11} aria-hidden="true" /> Engagement</dt>
                            <dd className="mt-1.5 text-[15px] font-bold tracking-tight text-ink">{account.engagement || "—"}</dd>
                          </div>
                          <div className="rounded bg-stone-50 p-3">
                            <dt className="flex items-center gap-1 text-[8px] text-stone-500"><Eye size={11} aria-hidden="true" /> Avg. views</dt>
                            <dd className="mt-1.5 text-[15px] font-bold tracking-tight text-ink">{account.averageViews || "—"}</dd>
                          </div>
                          <div className="rounded bg-stone-50 p-3">
                            <dt className="flex items-center gap-1 text-[8px] text-stone-500"><MessageCircle size={11} aria-hidden="true" /> Avg. likes</dt>
                            <dd className="mt-1.5 text-[15px] font-bold tracking-tight text-ink">{account.averageLikes || "—"}</dd>
                          </div>
                        </dl>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-md border border-stone-200 bg-white p-5 text-[11px] text-stone-500">
                  No social platforms added yet. <Link className="font-bold text-green-900 underline underline-offset-4" href="/influencer/profile?edit=1">Edit your profile</Link> to add them.
                </p>
              )}
            </section>

            <section className="mt-8 flex flex-col items-start justify-between gap-4 rounded-md bg-ink p-5 text-white sm:flex-row sm:items-center sm:p-7">
              <div>
                <p className="text-[8px] font-bold tracking-[1.5px] text-lime">YOUR NEXT COLLABORATION STARTS HERE</p>
                <h2 className="mt-2 font-display text-[21px] font-semibold tracking-[-.8px]">Find creators who fit your brand.</h2>
              </div>
              <Link className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-sm bg-lime px-4 text-[10px] font-bold text-ink transition hover:bg-white" href="/login">
                Get started <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </section>
          </>
        ) : (
          <section className="mx-auto max-w-[520px] rounded-md border border-stone-200 bg-white p-7 text-center">
            <h1 className="font-display text-2xl font-semibold text-ink">No creator profile found</h1>
            <p className="mt-3 text-[11px] leading-6 text-stone-500">
              This profile is stored only in the browser where it was created. Open the profile editor on that device to view it.
            </p>
            <Link className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-sm bg-ink px-4 text-[10px] font-bold text-white" href="/influencer/profile">
              Create a profile <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </section>
        )}
      </main>

      <footer className="mx-auto flex min-h-[58px] max-w-[1160px] items-center justify-between border-t border-stone-200 px-5 text-[9px] text-stone-500 sm:px-8">
        <BrandMark />
        <span>Where Brands Meet Influencers.</span>
      </footer>
    </div>
  );
}
