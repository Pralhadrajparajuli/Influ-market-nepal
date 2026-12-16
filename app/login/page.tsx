import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, UserRound } from "lucide-react";
import AuthShell from "../components/auth-shell";

export const metadata: Metadata = {
  title: "Choose your account | Influ Market",
  description: "Choose whether you're joining Influ Market as a creator or a brand and hiring team.",
  robots: { index: false, follow: true },
};

export default function LoginPage() {
  return (
    <AuthShell>
      <div className="mx-auto mb-8 max-w-[675px] text-center">
        <span className="inline-flex rounded-full bg-[#e8f0db] px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-green-900">WELCOME TO INFLU MARKET</span>
        <h1 className="mb-3 mt-3 font-display text-[clamp(34px,5vw,48px)] font-semibold leading-[1.08] tracking-[-2.5px] text-ink">
          First, what brings you here?
        </h1>
        <p className="mx-auto max-w-[470px] text-[13px] leading-7 text-stone-500">
          Choose your path. We’ll take you to the right place to get started.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <article className="group relative isolate flex min-h-[300px] flex-col overflow-hidden rounded-2xl border border-[#dce5d2] bg-gradient-to-br from-white to-[#f2f7e9] p-6 shadow-[0_16px_44px_rgba(38,42,32,.06)] transition duration-200 hover:-translate-y-1 hover:border-[#bbdf43] hover:shadow-[0_22px_55px_rgba(29,33,28,.12)] sm:p-7" aria-labelledby="creator-role-title">
          <div aria-hidden="true" className="absolute -right-11 -top-11 -z-10 size-[160px] rounded-full bg-lime/20 blur-sm transition-transform group-hover:scale-110" />
          <div className="flex items-center justify-between">
            <span className="grid size-[48px] place-items-center rounded-xl bg-[#14231a] text-lime shadow-sm">
              <UserRound size={20} aria-hidden="true" />
            </span>
            <span className="text-[8px] font-bold tracking-[1.2px] text-green-900">FOR CREATORS</span>
          </div>
          <h2 id="creator-role-title" className="mb-2 mt-6 font-display text-[22px] font-bold tracking-[-.8px] text-ink">
            I’m an influencer
          </h2>
          <p className="mb-6 max-w-[360px] text-[11px] leading-7 text-stone-500">
            Showcase your work, share your story, and meet brands that fit your voice.
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-4">
            <Link className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#14231a] px-4 text-[10px] font-bold text-white transition hover:bg-green-900" href="/register/influencer">
              Create creator account <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link className="text-[10px] font-semibold text-green-900 underline decoration-green-300 underline-offset-4 hover:text-green-700" href="/login/influencer">Log in</Link>
          </div>
        </article>

        <article className="group relative isolate flex min-h-[300px] flex-col overflow-hidden rounded-2xl border border-[#ddd5e2] bg-gradient-to-br from-white to-[#f5f0f8] p-6 shadow-[0_16px_44px_rgba(38,42,32,.06)] transition duration-200 hover:-translate-y-1 hover:border-[#b89abc] hover:shadow-[0_22px_55px_rgba(29,33,28,.12)] sm:p-7" aria-labelledby="brand-role-title">
          <div aria-hidden="true" className="absolute -right-11 -top-11 -z-10 size-[160px] rounded-full bg-lavender/25 blur-sm transition-transform group-hover:scale-110" />
          <div className="flex items-center justify-between">
            <span className="grid size-[48px] place-items-center rounded-xl bg-[#342438] text-[#e8dced] shadow-sm">
              <BriefcaseBusiness size={20} aria-hidden="true" />
            </span>
            <span className="text-[8px] font-bold tracking-[1.2px] text-stone-500">FOR BRANDS & HIRING TEAMS</span>
          </div>
          <h2 id="brand-role-title" className="mb-2 mt-6 font-display text-[22px] font-bold tracking-[-.8px] text-ink">
            I’m hiring influencers
          </h2>
          <p className="mb-6 max-w-[360px] text-[11px] leading-7 text-stone-500">
            Find the right creators for your brand, agency, investment team, or next campaign.
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-4">
            <Link className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#342438] px-4 text-[10px] font-bold text-white transition hover:bg-[#4b3652]" href="/register/brand">
              Create hiring account <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link className="text-[10px] font-semibold text-[#704b76] underline decoration-[#b89abc] underline-offset-4 hover:text-[#4b3652]" href="/login/brand">Log in</Link>
          </div>
        </article>

      </div>
      <p className="mt-6 text-center text-[10px] text-stone-500">
        Not sure yet? You can change your profile details later.
      </p>
      <p className="mt-3 text-center text-[10px] text-stone-500">
        Administrator?{" "}
        <Link className="font-semibold text-green-900 underline underline-offset-4" href="/login/admin">
          Admin sign in
        </Link>
      </p>
    </AuthShell>
  );
}
