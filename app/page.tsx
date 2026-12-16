import Link from "next/link";
import {
  ArrowRight,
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
    surfaceClass: "bg-gradient-to-br from-[#f8fbf1] via-white to-[#f2f7e8] border-[#d7e3c8] hover:border-[#9eb97d]",
    accentBarClass: "from-[#14251b] via-[#4a7c59] to-lime",
    glowClass: "bg-lime/35",
    iconClass: "bg-[#eaf3da] text-green-900 group-hover:bg-[#14251b] group-hover:text-lime",
    badgeClass: "bg-[#f2f7e8] text-green-900 border-[#dce7cc]",
    barActiveClass: "bg-[#14251b]",
  },
  {
    icon: UserRound,
    title: "Show what makes you unique",
    description: "Creators can share their story, social channels, and the work they care about.",
    surfaceClass: "bg-gradient-to-br from-[#faf8ff] via-white to-[#f3effe] border-[#dfd8f5] hover:border-[#b5a2ff]",
    accentBarClass: "from-[#14251b] via-[#6e59c9] to-lavender",
    glowClass: "bg-lavender/35",
    iconClass: "bg-[#efeafd] text-[#3f2c85] group-hover:bg-[#2a1f5c] group-hover:text-lavender",
    badgeClass: "bg-[#f4f0fe] text-[#3f2c85] border-[#e2daf9]",
    barActiveClass: "bg-[#3f2c85]",
  },
  {
    icon: MessageCircle,
    title: "Start a real conversation",
    description: "Connect directly and discuss a partnership in private messages.",
    surfaceClass: "bg-gradient-to-br from-[#fffaf8] via-white to-[#fef1ec] border-[#f2dad2] hover:border-[#ff9d8a]",
    accentBarClass: "from-[#14251b] via-[#c95b46] to-coral",
    glowClass: "bg-coral/25",
    iconClass: "bg-[#fdeee9] text-[#8d3322] group-hover:bg-[#5c2015] group-hover:text-coral",
    badgeClass: "bg-[#fef2ee] text-[#8d3322] border-[#f6ddd5]",
    barActiveClass: "bg-[#8d3322]",
  },
];

const featureAnimationDelays = [
  "[animation-delay:0ms]",
  "[animation-delay:120ms]",
  "[animation-delay:240ms]",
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

            <div className="mt-6">
              <Link
                className="inline-flex min-h-[52px] items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-lime px-7 text-[12px] font-bold text-ink shadow-[0_12px_30px_rgba(216,251,94,.16)] transition hover:-translate-y-0.5 hover:bg-[#e2ff83] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime sm:text-[13px]"
                href="/login"
              >
                Get started
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <p className="mt-3 text-[9px] leading-5 text-white/50">
              Choose creator or hiring team on the next step.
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
            className="relative mx-auto flex min-h-[360px] w-full max-w-[540px] items-center justify-center px-5 pb-8 pt-6 sm:min-h-[430px] sm:px-8 md:min-h-[590px] md:px-6 md:py-8 lg:pr-12"
            aria-label="Influ Market partnership card"
          >
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[min(80vw,480px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10" />
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[min(64vw,380px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-lime/25 motion-safe:animate-rotate-slow" />
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime/20 blur-3xl" />

            <div className="relative z-10 w-full max-w-[390px] motion-safe:animate-enter">
              {/* Layered depth card behind */}
              <div
                aria-hidden="true"
                className="absolute -right-3 -top-3 inset-x-3 bottom-6 -z-10 rotate-[3deg] rounded-[28px] border border-lime/25 bg-gradient-to-br from-lime/20 via-white/5 to-transparent backdrop-blur-sm"
              />

              {/* Main elevated glass card */}
              <div className="relative overflow-hidden rounded-[28px] border border-white/20 bg-gradient-to-br from-[#1f3b2b] via-[#14251b] to-[#0b1510] p-6 shadow-[0_34px_90px_rgba(0,0,0,0.52),0_0_55px_rgba(216,251,94,0.12)] sm:p-7">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-lime/20 blur-2xl"
                />

                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.2px] text-white backdrop-blur-md">
                    <span className="size-1.5 rounded-full bg-lime motion-safe:animate-pulse" />
                    CREATOR MARKETPLACE
                  </span>
                  <span className="grid size-9 place-items-center rounded-full bg-lime text-green-950 shadow-[0_6px_20px_rgba(216,251,94,0.35)]">
                    <Sparkles size={16} aria-hidden="true" />
                  </span>
                </div>

                <div className="mt-6">
                  <p className="font-display text-[22px] font-semibold leading-tight tracking-[-0.6px] text-white sm:text-[24px]">
                    Profiles built for{" "}
                    <span className="text-lime">real partnerships.</span>
                  </p>
                  <p className="mt-2 text-[12px] leading-6 text-white/70">
                    Showcase your reach across platforms and connect directly with teams ready to collaborate.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {["YouTube", "Instagram", "TikTok", "Facebook"].map((platform) => (
                    <span
                      key={platform}
                      className="rounded-full border border-white/15 bg-white/[.07] px-3 py-1 text-[10px] font-semibold text-white/85"
                    >
                      {platform}
                    </span>
                  ))}
                </div>

                <div className="mt-6 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-5">
                  <div className="rounded-xl border border-white/10 bg-white/[.05] px-3.5 py-2.5">
                    <p className="text-[9px] font-bold tracking-[1px] text-lime">PORTFOLIOS</p>
                    <p className="mt-1 text-[11px] font-medium text-white/85">Bio &amp; video links</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[.05] px-3.5 py-2.5">
                    <p className="text-[9px] font-bold tracking-[1px] text-lavender">OUTREACH</p>
                    <p className="mt-1 text-[11px] font-medium text-white/85">Private messages</p>
                  </div>
                </div>
              </div>

              {/* Floating bottom badge card */}
              <figcaption className="relative z-10 -mt-5 ml-auto flex w-[90%] items-center gap-3 rounded-2xl border border-stone-200/90 bg-white px-4 py-3.5 text-ink shadow-[0_22px_55px_rgba(0,0,0,.32)] motion-safe:animate-float-note">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#edf4df] to-[#d8fb5e]/45 text-green-950">
                  <MessageCircle size={19} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block font-display text-[13px] font-semibold tracking-[-.2px]">
                    Direct collaboration
                  </strong>
                  <small className="mt-0.5 block text-[10px] text-stone-500">
                    Creators · Brands · Hiring teams
                  </small>
                </span>
                <span className="hidden rounded-full bg-[#14251b] px-2.5 py-1 text-[8px] font-bold tracking-[.8px] text-lime sm:inline-flex">
                  READY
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
          <div className="grid gap-4 md:grid-cols-3">
            {platformSteps.map(
              (
                {
                  icon: Icon,
                  title,
                  description,
                  surfaceClass,
                  accentBarClass,
                  glowClass,
                  iconClass,
                  badgeClass,
                  barActiveClass,
                },
                index,
              ) => (
                <Link
                  key={title}
                  href="/login"
                  className={`group relative isolate flex flex-col justify-between overflow-hidden rounded-2xl border p-6 shadow-[0_14px_38px_rgba(20,37,27,.06),0_2px_8px_rgba(20,37,27,.03)] transition-all duration-300 ease-out hover:-translate-y-2 hover:shadow-[0_26px_60px_rgba(20,37,27,.14)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14251b] motion-safe:animate-enter-up sm:p-7 ${featureAnimationDelays[index] ?? ""} ${surfaceClass}`}
                >
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] w-12 bg-gradient-to-r transition-all duration-500 ease-out group-hover:w-full ${accentBarClass}`}
                  />
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -right-10 -top-10 -z-10 size-40 rounded-full opacity-50 blur-2xl transition-all duration-500 group-hover:scale-125 group-hover:opacity-100 ${glowClass}`}
                  />

                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={`grid size-12 place-items-center rounded-xl shadow-xs transition-all duration-300 group-hover:-rotate-3 group-hover:scale-110 group-hover:shadow-[0_10px_24px_rgba(20,37,27,.18)] ${iconClass}`}
                      >
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-1 font-display text-[11px] font-bold tracking-wide transition-transform duration-300 group-hover:scale-105 ${badgeClass}`}
                      >
                        0{index + 1}
                      </span>
                    </div>
                    <h3 className="mt-6 font-display text-[17px] font-semibold tracking-[-.3px] text-ink">
                      {title}
                    </h3>
                    <p className="mt-2.5 text-[12px] leading-6 text-stone-600">{description}</p>
                  </div>

                  <div className="mt-6 flex items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      {[0, 1, 2].map((barIndex) => (
                        <span
                          key={barIndex}
                          className={`h-1 rounded-full transition-all duration-300 ${
                            barIndex <= index
                              ? `w-6 opacity-80 group-hover:w-8 group-hover:opacity-100 ${barActiveClass}`
                              : "w-3 bg-stone-300/70"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-stone-500 transition-colors group-hover:text-ink">
                      Get started <ArrowRight size={12} aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ),
            )}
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
