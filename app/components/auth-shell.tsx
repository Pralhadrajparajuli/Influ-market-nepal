import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import BrandMark from "./brand-mark";

type AuthShellProps = {
  children: ReactNode;
  backHref?: string;
  backLabel?: string;
};

export default function AuthShell({
  children,
  backHref = "/",
  backLabel = "Back to home",
}: AuthShellProps) {
  return (
    <div className="flex min-h-svh flex-col bg-[#f5f7f2]">
      <header className="mx-auto flex h-[82px] w-full max-w-[1120px] shrink-0 items-center justify-between border-b border-[#dce5d2] px-5 sm:px-8">
        <BrandMark />
        <Link className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold text-stone-600 transition-colors hover:bg-white hover:text-green-900" href={backHref}>
          <ArrowLeft size={15} aria-hidden="true" />
          {backLabel}
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-[1010px] flex-1 flex-col justify-center px-5 py-14 sm:px-8 sm:py-16">
        {children}
      </main>
      <footer className="mx-auto flex min-h-[52px] w-full max-w-[1120px] items-center justify-between border-t border-[#dce5d2] px-5 text-[9px] text-stone-500 sm:px-8">
        <span className="font-bold tracking-[1.1px]">INFLU MARKET</span>
        <span>Where Brands Meet Influencers.</span>
      </footer>
    </div>
  );
}
