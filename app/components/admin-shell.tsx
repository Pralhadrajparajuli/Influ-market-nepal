"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, LayoutDashboard, ShieldCheck } from "lucide-react";
import BrandMark from "./brand-mark";
import SignOutButton from "./sign-out-button";

const navigation = [
  { href: "/admin", label: "Platform overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/subscriptions", label: "Subscriptions & billing", icon: CreditCard, exact: false },
];

type AdminShellProps = {
  children: ReactNode;
  adminName: string;
  adminEmail: string;
};

function isActivePath(pathname: string, href: string, exact: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminShell({
  children,
  adminName,
  adminEmail,
}: AdminShellProps) {
  const pathname = usePathname();
  const activeItem = navigation.find((item) => isActivePath(pathname, item.href, item.exact));

  return (
    <div className="flex min-h-svh bg-[#f6f7f5] text-ink">
      <aside className="hidden w-[256px] shrink-0 flex-col bg-[#121e17] text-white lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <BrandMark light />
        </div>

        <div className="border-b border-white/10 px-5 py-4">
          <div className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium text-lime">
            <ShieldCheck size={13} aria-hidden="true" />
            Admin console
          </div>
          <p className="mt-2.5 truncate text-sm font-semibold text-white">{adminName}</p>
          <p className="mt-0.5 truncate text-xs text-white/60">{adminEmail}</p>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Administration">
          {navigation.map(({ href, label, icon: Icon, exact }) => {
            const active = isActivePath(pathname, href, exact);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[13.5px] transition ${
                  active
                    ? "bg-white/12 font-semibold text-white"
                    : "font-medium text-white/70 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Icon size={17} className={active ? "text-lime" : "text-white/55"} aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <SignOutButton variant="dark" className="w-full" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <div className="lg:hidden">
                <BrandMark />
              </div>
              <div className="hidden items-center gap-2 text-sm lg:flex">
                <span className="font-medium text-stone-400">Admin</span>
                <span className="text-stone-300" aria-hidden="true">/</span>
                <span className="font-semibold text-ink">{activeItem?.label ?? "Console"}</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden rounded-md bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600 sm:inline-flex">
                {adminEmail}
              </span>
              <div className="lg:hidden">
                <SignOutButton variant="light" />
              </div>
            </div>
          </div>

          <nav className="flex gap-1 overflow-x-auto border-t border-stone-100 px-4 py-2 sm:px-6 lg:hidden" aria-label="Administration mobile">
            {navigation.map(({ href, label, icon: Icon, exact }) => {
              const active = isActivePath(pathname, href, exact);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition ${
                    active
                      ? "bg-[#14231a] text-white"
                      : "text-stone-600 hover:bg-stone-100 hover:text-ink"
                  }`}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
