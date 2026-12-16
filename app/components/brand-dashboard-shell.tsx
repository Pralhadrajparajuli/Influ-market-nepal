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
  { href: "/brand/dashboard/subscriptions", label: "Billing & History", icon: CreditCard },
];

const unreadCountResponseSchema = z.object({ unreadCount: z.number().int().nonnegative() });

type BrandDashboardShellProps = {
  children: ReactNode;
  companyName: string;
};

function isActivePath(pathname: string, href: string) {
  return href === "/brand/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

export default function BrandDashboardShell({
  children,
  companyName,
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

  return (
    <div className="flex min-h-svh flex-col bg-[#f5f7f2]">
      <header className="border-b border-white/10 bg-[#14231a] text-white">
        <div className="mx-auto flex min-h-[76px] max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7 lg:px-9">
          <div className="flex min-w-0 items-center gap-4">
            <BrandMark light />
            <span className="hidden h-8 border-l border-white/15 sm:block" aria-hidden="true" />
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-[11px] font-semibold text-white">{companyName}</p>
              <p className="mt-0.5 text-[8px] font-medium tracking-wide text-white/55">HIRING WORKSPACE</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <DeleteAccountButton />
            <SignOutButton />
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1440px] flex-1 gap-5 px-4 py-5 sm:px-7 sm:py-7 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-7 lg:px-9">
        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-2xl border border-stone-200 bg-white p-3 shadow-[0_12px_35px_rgba(38,42,32,.05)]">
            <div className="border-b border-stone-100 px-3 pb-4 pt-3">
              <p className="text-[8px] font-bold tracking-[1.4px] text-stone-400">WORKSPACE</p>
              <p className="mt-1 truncate text-[12px] font-semibold text-ink">{companyName}</p>
              <span className="mt-2 inline-flex rounded-full bg-[#edf4df] px-2.5 py-1 text-[8px] font-bold text-green-900">
                Advertiser
              </span>
            </div>
            <nav className="mt-3 space-y-1" aria-label="Hiring dashboard">
              {navigation.map(({ href, label, icon: Icon }) => {
                const active = isActivePath(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[10px] font-semibold transition ${
                      active
                        ? "bg-[#14231a] text-white shadow-sm"
                        : "text-stone-600 hover:bg-[#f4f7ef] hover:text-green-950"
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span className="min-w-0 flex-1">{label}</span>
                    {href === "/brand/dashboard/notifications" && unreadCount > 0 && (
                      <span className="min-w-5 rounded-full bg-[#dbe9c8] px-1.5 py-0.5 text-center text-[8px] font-bold text-green-950">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <div className="min-w-0">
          <nav className="mb-5 flex gap-2 overflow-x-auto pb-1 lg:hidden" aria-label="Hiring dashboard">
            {navigation.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  aria-label={href === "/brand/dashboard/notifications"
                    ? `Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`
                    : undefined}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 text-[9px] font-semibold ${
                    active
                      ? "border-[#14231a] bg-[#14231a] text-white"
                      : "border-stone-200 bg-white text-stone-600"
                  }`}
                >
                  <Icon size={13} aria-hidden="true" />
                  {label}
                  {href === "/brand/dashboard/notifications" && unreadCount > 0 && (
                    <span className="rounded-full bg-[#dbe9c8] px-1.5 py-0.5 text-[7px] font-bold text-green-950">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
          <main className="min-w-0">{children}</main>
        </div>
      </div>

      <footer className="border-t border-stone-200 bg-white/70">
        <div className="mx-auto flex min-h-12 max-w-[1440px] items-center justify-between px-4 text-[8px] text-stone-500 sm:px-7 lg:px-9">
          <span className="font-bold tracking-[1px]">INFLU MARKET</span>
          <span>Where Brands Meet Influencers.</span>
        </div>
      </footer>
    </div>
  );
}
