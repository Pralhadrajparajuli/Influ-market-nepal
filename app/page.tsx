import Link from "next/link";
import { ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";
import BrandMark from "./components/brand-mark";

export default function Home() {
  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden bg-ink text-stone-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_74%_44%,rgba(91,102,48,0.12),transparent_35%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_8%_100%,rgba(132,85,81,0.10),transparent_36%)]"
      />

      <header className="mx-auto flex h-[88px] w-full max-w-[1380px] shrink-0 items-center justify-between border-b border-white/10 px-5 sm:px-8">
        <BrandMark light />
        <nav className="flex items-center gap-4 sm:gap-[27px]" aria-label="Account navigation">
          <Link className="text-xs font-semibold text-stone-200 transition-colors hover:text-lime" href="/login">
            Log in
          </Link>
          <Link
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-sm bg-lime px-3 text-xs font-bold text-ink transition hover:-translate-y-0.5 hover:bg-lime/90 sm:px-5"
            href="/login"
          >
            Get started <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-[1320px] flex-1 items-center px-5 py-9 sm:px-8 md:py-6 xl:px-0">
        <section
          className="grid w-full grid-cols-1 items-center gap-2 md:grid-cols-[minmax(0,1.08fr)_minmax(320px,.92fr)] md:gap-2"
          aria-labelledby="brand-title"
        >
          <div className="relative z-10 animate-enter-up pb-5 md:pl-1">
            <p className="mb-6 flex items-center gap-2.5 text-[8px] font-bold tracking-[1.4px] text-stone-400 sm:text-[9px] sm:tracking-[1.8px]">
              <span className="size-[7px] rounded-full bg-lime shadow-[0_0_15px_rgba(216,251,94,.7)]" />
              THE INFLUENCER MARKETING MARKETPLACE
            </p>
            <h1
              id="brand-title"
              className="mb-7 ml-[-4px] flex flex-col font-display text-[clamp(82px,18vw,123px)] font-bold leading-[.78] tracking-[-.105em] md:ml-[-8px] md:text-[clamp(78px,11vw,157px)]"
            >
              <span>Influ</span>
              <span className="relative text-lime">
                Market
                <span className="ml-[.1em] inline-block -translate-y-[.1em] align-top text-[.29em] text-coral" aria-hidden="true">✳</span>
              </span>
            </h1>
            <p className="font-display text-[18px] font-semibold tracking-[-.5px] text-stone-100 sm:text-xl md:text-[clamp(19px,2vw,25px)] md:tracking-[-.8px]">
              Where Brands Meet Influencers.
            </p>
            <p className="mb-5 mt-3 max-w-[410px] text-xs leading-7 text-stone-400 sm:mb-7 sm:text-sm">
              Discover influencers, connect with brands, and create powerful collaborations.
            </p>
            <div className="flex items-center gap-2.5 sm:gap-3">
              <Link
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm bg-lime px-4 text-[11px] font-bold text-ink transition hover:-translate-y-0.5 hover:bg-lime/90 sm:min-h-[55px] sm:px-[23px] sm:text-[13px]"
                href="/login"
              >
                Get started <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm border border-white/25 bg-white/[.03] px-4 text-[11px] font-bold text-stone-100 transition hover:-translate-y-0.5 hover:border-white/55 hover:bg-white/[.07] sm:min-h-[55px] sm:px-[23px] sm:text-[13px]"
                href="/login"
              >
                Log in <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <p className="mt-5 flex items-center gap-2 text-[9px] text-stone-400 sm:mt-[31px] sm:text-[10px]">
              <Sparkles size={14} className="text-lime" aria-hidden="true" />
              Good partnerships start with the right people.
            </p>
          </div>

          <figure
            className="relative isolate mx-auto grid h-[400px] w-full max-w-[440px] place-items-center animate-enter sm:h-[440px] md:h-[min(610px,72vh)] md:min-h-[450px]"
            aria-label="Creator and brand profile artwork"
          >
            <div aria-hidden="true" className="absolute -z-20 aspect-square w-[min(87vw,535px)] rounded-full border border-stone-200/15 md:w-[min(42vw,535px)]" />
            <div aria-hidden="true" className="absolute -z-20 aspect-square w-[min(73vw,420px)] rounded-full border border-dashed border-stone-200/15 opacity-60 md:w-[min(34vw,420px)]" />
            <div
              aria-hidden="true"
              className="absolute -z-10 size-[min(70vw,270px)] translate-x-[10px] translate-y-[6px] rounded-full bg-lime drop-shadow-[0_0_75px_rgba(216,251,94,.11)] md:size-[min(30vw,375px)]"
            />
            <span className="absolute left-[2%] top-[11%] text-[18px] text-lavender motion-safe:animate-rotate-slow" aria-hidden="true">✳</span>
            <span className="absolute right-[18%] top-[12%] text-[26px] text-coral motion-safe:animate-rotate-slow" aria-hidden="true">✳</span>

            <div
              className="relative h-[345px] w-[58%] min-w-[205px] max-w-[328px] rotate-[3deg] overflow-hidden rounded-t-[165px] rounded-b-[9px] border border-white/60 bg-night-raised shadow-[0_28px_80px_rgba(0,0,0,.35)] sm:h-[375px] md:h-[min(80%,488px)] md:min-h-[365px] md:w-[60%]"
            >
              <div
                className="absolute inset-0 bg-cover bg-[center_28%]"
                style={{
                  backgroundImage:
                    "linear-gradient(180deg, transparent 38%, rgba(12, 14, 14, .82) 100%), url('https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=960&q=90')",
                }}
                role="img"
                aria-label="Creator portrait"
              />
              <div className="absolute inset-x-[15px] top-[17px] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-[7px] rounded-sm border border-white/30 bg-ink/40 px-2.5 py-2 text-[7px] font-bold tracking-[.6px] text-white backdrop-blur-md">
                  <i className="size-1.5 rounded-full bg-lime" />
                  OPEN TO PARTNERSHIPS
                </span>
                <span className="text-[8px] tracking-wide text-white/75">01 / 02</span>
              </div>
              <figcaption className="absolute inset-x-5 bottom-6 flex flex-col gap-[5px] text-white">
                <span className="mb-0.5 text-[8px] font-bold tracking-[1.5px] text-lime">CREATOR SPOTLIGHT</span>
                <strong className="font-display text-[26px] tracking-[-1px]">Maya Chen</strong>
                <span className="text-[10px] text-white/75">Lifestyle · Los Angeles</span>
              </figcaption>
            </div>

            <div className="absolute right-[-2%] top-[12%] flex animate-float-note items-center gap-2.5 rounded-[5px] border border-black/5 bg-white px-3 py-2.5 text-ink shadow-[0_15px_40px_rgba(0,0,0,.2)] sm:px-[15px] sm:py-3">
              <span className="grid size-[33px] place-items-center rounded-full bg-lime/20 text-[17px] text-green-900">✳</span>
              <span><strong className="block text-[9px] sm:text-[10px]">Creators</strong><small className="block whitespace-nowrap text-[8px] text-stone-500 sm:text-[9px]">with a point of view</small></span>
            </div>
            <div className="absolute bottom-[15%] left-[-9%] hidden animate-float-note items-center gap-2.5 rounded-[5px] border border-black/5 bg-white px-3 py-2.5 text-ink shadow-[0_15px_40px_rgba(0,0,0,.2)] [animation-delay:-2.7s] md:flex md:px-[15px] md:py-3">
              <span className="grid size-[33px] place-items-center rounded bg-ink font-display text-[11px] font-extrabold tracking-[-1px] text-white">IM</span>
              <span><strong className="block text-[10px]">Brands</strong><small className="block whitespace-nowrap text-[9px] text-stone-500">with something to say</small></span>
            </div>
            <div aria-hidden="true" className="absolute bottom-[5%] right-[3%] flex items-center gap-2 text-[7px] font-bold tracking-[1.7px] text-stone-400 md:bottom-[7%] md:right-[4%] md:text-[8px]">
              <span>CREATOR</span><i className="text-[13px] not-italic text-lime">×</i><span>BRAND</span>
            </div>
            <div aria-hidden="true" className="absolute left-[2%] top-[11%] hidden rotate-180 text-[7px] tracking-[1.6px] text-stone-400 [writing-mode:vertical-rl] md:block">
              MAKE GOOD THINGS HAPPEN
            </div>
          </figure>
        </section>
      </main>

      <footer className="mx-auto flex min-h-[54px] w-full max-w-[1380px] items-center justify-between border-t border-white/10 px-5 text-[7px] font-bold tracking-[1px] text-stone-500 sm:px-8 sm:text-[8px] sm:tracking-[1.3px]">
        <span>INFLU MARKET <i className="text-[7px] not-italic text-lime">®</i></span>
        <span>DISCOVER <b className="mx-1 text-lime">·</b> CONNECT <b className="mx-1 text-lime">·</b> CREATE</span>
      </footer>
    </div>
  );
}
