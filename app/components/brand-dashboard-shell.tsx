"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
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
    <div className="flex min-h-svh bg-[#f7f7f5] text-ink">
      <aside className="hidden w-[252px] shrink-0 border-r border-stone-200/90 bg-white lg:flex lg:flex-col">
        <div className="flex h-16 items-center border-b border-stone-200/80 px-5">
          <BrandMark />
        </div>

        <div className="border-b border-stone-100 px-5 py-4">
          <p className="truncate text-sm font-semibold text-ink">{companyName}</p>
          <p className="mt-0.5 truncate text-xs text-stone-500">Hiring workspace</p>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Hiring dashboard">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[13.5px] transition ${
                  active
                    ? "bg-[#f0f3ec] font-semibold text-[#14231a]"
                    : "font-medium text-stone-600 hover:bg-stone-100/80 hover:text-ink"
                }`}
              >
                <Icon
                  size={17}
                  className={active ? "text-[#14231a]" : "text-stone-400"}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {href === "/brand/dashboard/notifications" && unreadCount > 0 && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#14231a] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-stone-200/80 p-4">
          <div className="px-1">
            <p className="text-xs font-medium text-stone-500">Signed in as</p>
            <p className="mt-0.5 truncate text-[13px] font-medium text-ink">{userEmail}</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <SignOutButton variant="light" className="w-full" />
          </div>
          <DeleteAccountButton variant="sidebar" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-[1220px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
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
                className="relative inline-flex size-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 transition hover:border-stone-300 hover:bg-stone-50 hover:text-ink"
              >
                <Bell size={16} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#14231a] px-1 text-[10px] font-semibold tabular-nums text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
              <Link
                href="/brand/dashboard/creators"
                className="hidden h-9 items-center rounded-lg bg-[#14231a] px-3.5 text-[13px] font-medium text-white transition hover:bg-[#1e3528] sm:inline-flex"
              >
                Browse creators
              </Link>
              <div className="lg:hidden">
                <SignOutButton variant="light" />
              </div>
            </div>
          </div>

          <nav className="flex gap-1 overflow-x-auto border-t border-stone-100 px-4 py-2 sm:px-6 lg:hidden" aria-label="Hiring dashboard mobile">
            {navigation.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] transition ${
                    active
                      ? "bg-[#14231a] font-medium text-white"
                      : "font-medium text-stone-600 hover:bg-stone-100 hover:text-ink"
                  }`}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                  {href === "/brand/dashboard/notifications" && unreadCount > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-stone-200 text-ink"
                    }`}>
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="border-t border-stone-200/80 bg-white">
          <div className="mx-auto flex h-12 max-w-[1220px] items-center justify-between gap-4 px-4 text-xs text-stone-500 sm:px-6 lg:px-8">
            <span className="font-medium text-stone-600">Influ Market</span>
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
