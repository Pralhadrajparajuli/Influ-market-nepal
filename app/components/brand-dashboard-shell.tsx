"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BriefcaseBusiness,
  CreditCard,
  LayoutDashboard,
  MessageSquareText,
  Search,
} from "lucide-react";
import { z } from "zod";
import BrandMark from "./brand-mark";
import DeleteAccountButton from "./delete-account-button";
import SignOutButton from "./sign-out-button";

const navigation = [
  { href: "/brand/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/brand/dashboard/creators", label: "Discover creators", icon: Search },
  { href: "/brand/dashboard/messages", label: "Messages", icon: MessageSquareText },
  { href: "/brand/dashboard/notifications", label: "Notifications", icon: Bell },
  { href: "/brand/dashboard/subscriptions", label: "Billing & history", icon: CreditCard },
];

const unreadCountResponseSchema = z.object({ unreadCount: z.number().int().nonnegative() });

type BrandDashboardShellProps = {
  children: ReactNode;
  companyName: string;
  userEmail: string;
};

function isActivePath(pathname: string, href: string) {
  return href === "/brand/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

function getSectionTitle(pathname: string) {
  const match = navigation.find((item) => isActivePath(pathname, item.href));
  return match?.label ?? "Workspace";
}

export default function BrandDashboardShell({
  children,
  companyName,
  userEmail,
}: BrandDashboardShellProps) {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    const refreshUnreadCount = () => {
      void fetch("/api/notifications?summary=1", { cache: "no-store" })
        .then(async (response) => {
          const result: unknown = await response.json();
          if (!response.ok) throw new Error("Unread notifications could not be loaded.");
          const parsed = unreadCountResponseSchema.safeParse(result);
          if (!parsed.success) throw new Error("The unread notification response was invalid.");
          if (active) setUnreadCount(parsed.data.unreadCount);
        })
        .catch((error: unknown) => {
          console.error("Could not load the notification badge count.", error);
        });
    };

    refreshUnreadCount();
    window.addEventListener("influ-market-notifications-updated", refreshUnreadCount);
    return () => {
      active = false;
      window.removeEventListener("influ-market-notifications-updated", refreshUnreadCount);
    };
  }, [pathname]);

  const sectionTitle = getSectionTitle(pathname);

  return (
    <div className="flex min-h-svh bg-[#f5f7f2] text-ink">
      <aside className="hidden w-[264px] shrink-0 bg-[#14231a] text-white lg:flex lg:flex-col">
        <div className="flex h-16 items-center border-b border-white/10 px-5">
          <BrandMark light />
        </div>

        <div className="px-4 pt-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3.5">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-lime/15 text-lime">
                <BriefcaseBusiness size={15} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-white">{companyName}</p>
                <p className="truncate text-[11px] text-white/60">Hiring workspace</p>
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Hiring dashboard">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-white/40">
            Workspace
          </p>
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[13.5px] transition ${
                  active
                    ? "bg-white/12 font-semibold text-white ring-1 ring-white/15"
                    : "font-medium text-white/70 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Icon
                  size={17}
                  className={active ? "text-lime" : "text-white/50"}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {href === "/brand/dashboard/notifications" && unreadCount > 0 && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-lime px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#14231a]">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/10 p-4">
          <div className="px-1">
            <p className="text-[11px] font-medium text-white/45">Signed in as</p>
            <p className="mt-0.5 truncate text-[13px] font-medium text-white/90">{userEmail}</p>
          </div>
          <SignOutButton variant="dark" className="w-full" />
          <DeleteAccountButton variant="dark-sidebar" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#e2e8da] bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="lg:hidden">
                <BrandMark />
              </div>
              <div className="hidden items-center gap-2 text-sm lg:flex">
                <span className="font-medium text-stone-400">{companyName}</span>
                <span className="text-stone-300" aria-hidden="true">/</span>
                <span className="font-semibold text-ink">{sectionTitle}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/brand/dashboard/notifications"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
                className="relative inline-flex size-9 items-center justify-center rounded-lg border border-[#dbe3d1] bg-[#f9fbf7] text-stone-600 transition hover:border-[#b7c7a5] hover:bg-white hover:text-[#14231a]"
              >
                <Bell size={16} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#14231a] px-1 text-[10px] font-semibold tabular-nums text-lime">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
              <div className="lg:hidden">
                <SignOutButton variant="light" />
              </div>
            </div>
          </div>

          <nav className="flex gap-1.5 overflow-x-auto border-t border-stone-100 px-4 py-2 sm:px-6 lg:hidden" aria-label="Hiring dashboard mobile">
            {navigation.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] transition ${
                    active
                      ? "bg-[#14231a] font-semibold text-white"
                      : "font-medium text-stone-600 hover:bg-[#edf3e4] hover:text-[#14231a]"
                  }`}
                >
                  <Icon size={15} className={active ? "text-lime" : "text-stone-400"} aria-hidden="true" />
                  <span>{label}</span>
                  {href === "/brand/dashboard/notifications" && unreadCount > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      active ? "bg-lime text-[#14231a]" : "bg-[#e7efe0] text-[#14231a]"
                    }`}>
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="border-t border-[#e2e8da] bg-white/80">
          <div className="mx-auto flex h-12 max-w-[1240px] items-center justify-between gap-4 px-4 text-xs text-stone-500 sm:px-6 lg:px-8">
            <span className="font-semibold text-[#14231a]">Influ Market</span>
            <div className="flex items-center gap-4">
              <span className="hidden sm:inline">Where brands meet influencers</span>
              <div className="lg:hidden">
                <DeleteAccountButton variant="light" />
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
