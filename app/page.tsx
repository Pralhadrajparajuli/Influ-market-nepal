import Link from "next/link";
import {
  ArrowRight,
  BriefcaseBusiness,
  MessageCircle,
  Search,
  Sparkles,
  UserRound,
} from "lucide-react";
import BrandMark from "./components/brand-mark";

const platformSteps = [
  {
    icon: Search,
    title: "Discover the right fit",
    description: "Browse creator profiles and filter by category, platform, and audience size.",
  },
  {
    icon: UserRound,
    title: "Show what makes you unique",
    description: "Creators can share their story, social channels, and the work they care about.",
  },
  {
    icon: MessageCircle,
    title: "Start a real conversation",
    description: "Connect directly and discuss a partnership in private messages.",
  },
];

export default function Home() {
  return (
    <div className="min-h-svh overflow-hidden bg-[#f6f7f1] text-ink">
      <header className="mx-auto flex h-[76px] w-full max-w-[1320px] items-center justify-between px-5 sm:px-8">
        <BrandMark />
        <p className="hidden items-center gap-2 text-[9px] font-bold tracking-[1.4px] text-stone-500 sm:flex">
          CREATORS <span className="text-green-800">×</span> BRANDS
        </p>
      </header>

      <main className="mx-auto w-full max-w-[1320px] px-4 pb-16 sm:px-8 sm:pb-20">
        <section
          className="relative isolate grid min-h-[560px] overflow-hidden rounded-[28px] bg-[#14251b] text-white shadow-[0_28px_90px_rgba(27,44,32,.16)] md:min-h-[590px] md:grid-cols-[1.03fr_.97fr] md:rounded-[36px]"
          aria-labelledby="home-title"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_48%,rgba(216,251,94,.16),transparent_35%),radial-gradient(ellipse_at_8%_100%,rgba(255,255,255,.07),transparent_40%)]"
          />

          <div className="relative z-10 flex flex-col items-start justify-center px-6 pb-2 pt-10 sm:px-10 md:py-10 lg:px-[72px]">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-3.5 py-2 text-[9px] font-bold tracking-[1.5px] text-white/75">
              <span className="size-1.5 rounded-full bg-lime shadow-[0_0_12px_rgba(216,251,94,.7)]" />
              A CREATOR + BRAND COMMUNITY
            </p>
            <h1
              id="home-title"
              className="max-w-[650px] font-display text-[clamp(38px,5.1vw,64px)] font-semibold leading-[1.02] tracking-[-.065em]"
            >
              Make your next partnership{" "}
              <span className="text-lime">a great one.</span>
            </h1>
            <p className="mt-5 max-w-[490px] text-[13px] leading-6 text-white/70 sm:text-[14px] sm:leading-7">
              A place for creators to show their work and for brands and hiring teams to find the voices that fit.
            </p>

            <div className="mt-6 flex w-full max-w-[490px] flex-col gap-3 lg:flex-row">
              <Link
                className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-lime px-4 text-[11px] font-bold text-ink shadow-[0_12px_30px_rgba(216,251,94,.14)] transition hover:-translate-y-0.5 hover:bg-[#e2ff83] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime sm:text-[12px]"
                href="/login/influencer"
              >
                <UserRound size={16} aria-hidden="true" />
                For creators
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/25 bg-white/[.06] px-4 text-[11px] font-bold text-white transition hover:-translate-y-0.5 hover:border-white/50 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:text-[12px]"
                href="/login/brand"
              >
                <BriefcaseBusiness size={16} aria-hidden="true" />
                For hiring teams
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <p className="mt-3 text-[9px] leading-5 text-white/50">
              Sign in or create your account on the next step.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-[9px] font-semibold tracking-[1.1px] text-white/55">
              <span>DISCOVER</span>
              <span className="text-lime">✳</span>
              <span>CONNECT</span>
              <span className="text-lime">✳</span>
              <span>CREATE</span>
            </div>
          </div>

          <figure
            className="relative mx-auto flex min-h-[350px] w-full max-w-[560px] items-center justify-center px-4 pb-7 sm:min-h-[420px] md:min-h-[590px] md:px-0 md:py-6"
            aria-label="Creator profile spotlight"
          >
            <div aria-hidden="true" className="absolute left-1/2 top-1/2 aspect-square w-[min(82vw,500px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10" />
            <div aria-hidden="true" className="absolute left-1/2 top-1/2 aspect-square w-[min(68vw,410px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/15" />
            <div aria-hidden="true" className="absolute left-1/2 top-1/2 size-[min(58vw,350px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime/80 shadow-[0_0_90px_rgba(216,251,94,.19)]" />

            <div className="relative z-10 w-[min(78%,350px)]">
              <div className="relative h-[315px] overflow-hidden rounded-t-[145px] rounded-b-2xl border border-white/50 bg-[#253b31] shadow-[0_30px_75px_rgba(0,0,0,.4)] sm:h-[370px] md:h-[420px]">
                <div
                  className="absolute inset-0 bg-cover bg-[center_24%]"
                  style={{
                    backgroundImage:
                      "linear-gradient(180deg,rgba(8,18,12,.02) 45%,rgba(8,18,12,.46) 100%),url('https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=960&q=90')",
                  }}
                  role="img"
                  aria-label="Creator portrait"
                />
                <span className="absolute left-4 top-4 rounded-full border border-white/35 bg-black/25 px-3 py-2 text-[8px] font-bold tracking-[1px] text-white backdrop-blur-md">
                  CREATOR PROFILE
                </span>
                <span className="absolute bottom-4 right-4 grid size-10 place-items-center rounded-full bg-lime text-green-950 shadow-lg">
                  <Sparkles size={17} aria-hidden="true" />
                </span>
              </div>
              <figcaption className="relative z-10 -mt-2 ml-auto flex w-[92%] items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 text-ink shadow-[0_18px_48px_rgba(0,0,0,.25)]">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#edf4df] text-green-900">
                  <UserRound size={20} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block font-display text-[13px] font-semibold tracking-[-.2px]">Creator spotlight</strong>
                  <small className="mt-1 block text-[9px] text-stone-500">Travel · Lifestyle · Stories</small>
                </span>
                <span className="hidden rounded-full bg-[#edf4df] px-2.5 py-1.5 text-[8px] font-bold text-green-900 sm:inline-flex">
                  PROFILE
                </span>
              </figcaption>
            </div>
          </figure>
        </section>

        <section className="mx-auto max-w-[1120px] pt-14 sm:pt-[72px]" aria-labelledby="how-title">
          <div className="mb-7 flex flex-col justify-between gap-3 sm:mb-8 sm:flex-row sm:items-end">
            <div>
              <p className="text-[9px] font-bold tracking-[1.5px] text-green-900">A BETTER WAY TO CONNECT</p>
              <h2 id="how-title" className="mt-2 font-display text-[clamp(25px,3vw,34px)] font-semibold tracking-[-1.2px] text-ink">
                Good things happen when the fit is right.
              </h2>
            </div>
            <p className="max-w-[360px] text-[11px] leading-6 text-stone-500">
              From discovering a profile to starting a conversation, make your next step feel simple.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {platformSteps.map(({ icon: Icon, title, description }, index) => (
              <article key={title} className="rounded-2xl border border-[#e3e8dc] bg-white p-5 shadow-[0_12px_35px_rgba(38,42,32,.04)] sm:p-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-[#edf4df] text-green-900">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="font-display text-[12px] font-bold tracking-wide text-[#9baa8f]">0{index + 1}</span>
                </div>
                <h3 className="mt-5 font-display text-[16px] font-semibold tracking-[-.3px] text-ink">{title}</h3>
                <p className="mt-2 text-[11px] leading-6 text-stone-500">{description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e3e8dc]">
        <div className="mx-auto flex min-h-[64px] w-full max-w-[1320px] items-center justify-between gap-4 px-5 text-[8px] font-bold tracking-[1.2px] text-stone-500 sm:px-8">
          <span>INFLU MARKET</span>
          <span>WHERE BRANDS MEET INFLUENCERS</span>
        </div>
      </footer>
    </div>
  );
}
