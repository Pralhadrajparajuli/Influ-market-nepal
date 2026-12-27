"use client";

import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CreditCard,
  History,
  Users,
} from "lucide-react";
import { z } from "zod";
import SubscriptionPackages from "./subscription-packages";

const subscriptionResponseSchema = z.object({
  activeSubscription: z.object({
    id: z.string(),
    packageId: z.string(),
    packageName: z.string(),
    amount: z.number(),
    startsAt: z.string(),
    expiresAt: z.string(),
    profileLimit: z.number(),
    unlockedProfileCount: z.number(),
    durationDays: z.number().nullable(),
    status: z.string(),
  }).nullable(),
  subscriptions: z.array(z.object({
    id: z.string(),
    packageName: z.string(),
    amount: z.number(),
    startsAt: z.string(),
    expiresAt: z.string(),
    profileLimit: z.number(),
    unlockedProfileCount: z.number(),
    status: z.string(),
  })),
  payments: z.array(z.object({
    id: z.string(),
    packageName: z.string(),
    amount: z.number(),
    currency: z.string(),
    transactionUuid: z.string(),
    status: z.string(),
    gatewayStatus: z.string().nullable(),
    esewaReferenceId: z.string().nullable(),
    createdAt: z.string(),
  })),
});

type SubscriptionResponse = z.infer<typeof subscriptionResponseSchema>;

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function errorFromResponse(value: unknown, fallback: string) {
  return typeof value === "object" && value !== null && "error" in value && typeof value.error === "string"
    ? value.error
    : fallback;
}

function paymentStatus(status: string) {
  if (status === "successful") {
    return { label: "Completed", className: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80" };
  }
  if (status === "pending" || status === "unverified") {
    return { label: "Pending", className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80" };
  }
  if (status === "cancelled") {
    return { label: "Cancelled", className: "bg-stone-100 text-stone-700" };
  }
  return { label: "Failed", className: "bg-red-50 text-red-700 ring-1 ring-red-200/80" };
}

function subscriptionStatus(status: string) {
  if (status === "active") {
    return { label: "Active", className: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80" };
  }
  if (status === "cancelled") {
    return { label: "Cancelled", className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80" };
  }
  return { label: "Expired", className: "bg-stone-100 text-stone-600" };
}

function EmptyState({ children }: { children: string }) {
  return (
    <p className="rounded-lg border border-dashed border-stone-200 bg-stone-50/70 px-4 py-8 text-center text-[13px] text-stone-500">
      {children}
    </p>
  );
}

export default function SubscriptionCenter() {
  const [subscriptionData, setSubscriptionData] = useState<SubscriptionResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showPackages, setShowPackages] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const syncPackagesFromHash = () => {
      if (window.location.hash === "#package-access") {
        setShowPackages(true);
      }
    };
    syncPackagesFromHash();
    window.addEventListener("hashchange", syncPackagesFromHash);
    return () => window.removeEventListener("hashchange", syncPackagesFromHash);
  }, []);

  useEffect(() => {
    if (!isLoading && showPackages && window.location.hash === "#package-access") {
      document.getElementById("package-access")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [isLoading, showPackages]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/billing/subscription", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          throw new Error(errorFromResponse(result, "Billing history could not be loaded."));
        }
        const parsed = subscriptionResponseSchema.safeParse(result);
        if (!parsed.success) throw new Error("The billing history response was invalid.");
        setSubscriptionData(parsed.data);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        console.error("Could not load billing history.", cause);
        setError(cause instanceof Error ? cause.message : "The billing history could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  const activeSubscription = subscriptionData?.activeSubscription ?? null;
  const remainingPaidProfiles = activeSubscription
    ? Math.max(0, activeSubscription.profileLimit - activeSubscription.unlockedProfileCount)
    : 0;
  const unlockUsagePercent = activeSubscription && activeSubscription.profileLimit > 0
    ? Math.min(100, Math.round((activeSubscription.unlockedProfileCount / activeSubscription.profileLimit) * 100))
    : 0;

  return (
    <div className="space-y-6" aria-label="Billing and subscription history">
      {isLoading ? (
        <div className="rounded-xl border border-stone-200 bg-white px-5 py-12 text-center text-sm text-stone-500" role="status">
          Loading billing information...
        </div>
      ) : subscriptionData ? (
        <>
          <section
            className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)] sm:p-6"
            aria-labelledby="current-subscription-title"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-4">
              <div>
                <h2 id="current-subscription-title" className="font-display text-lg font-semibold text-ink">
                  Current plan
                </h2>
                <p className="mt-1 text-[13px] text-stone-500">
                  Paid discovery access expires automatically; daily free profiles remain available.
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
                  activeSubscription
                    ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80"
                    : "bg-stone-100 text-stone-700"
                }`}
              >
                {activeSubscription ? "Active subscription" : "Free plan"}
              </span>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-stone-200/70 bg-[#fafaf8] p-4">
                <p className="text-xs font-medium text-stone-500">Plan tier</p>
                <p className="mt-1.5 font-display text-xl font-semibold text-ink">
                  {activeSubscription?.packageName ?? "Free"}
                </p>
                <p className="mt-1 text-xs tabular-nums text-stone-500">
                  {activeSubscription ? `NPR ${activeSubscription.amount.toLocaleString("en-NP")} package` : "No paid subscription"}
                </p>
              </div>

              <div className="rounded-lg border border-stone-200/70 bg-[#fafaf8] p-4">
                <p className="text-xs font-medium text-stone-500">Daily free access</p>
                <p className="mt-1.5 flex items-center gap-2 font-display text-xl font-semibold tabular-nums text-ink">
                  <Users size={17} className="text-stone-400" aria-hidden="true" /> 2 daily
                </p>
                <p className="mt-1 text-xs text-stone-500">Rotating public creator profiles</p>
              </div>

              <div className="rounded-lg border border-stone-200/70 bg-[#fafaf8] p-4">
                <p className="text-xs font-medium text-stone-500">Paid unlocks remaining</p>
                <p className="mt-1.5 font-display text-xl font-semibold tabular-nums text-ink">
                  {activeSubscription ? `${remainingPaidProfiles} of ${activeSubscription.profileLimit}` : "0"}
                </p>
                {activeSubscription ? (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                    <div className="h-full rounded-full bg-[#14231a]" style={{ width: `${unlockUsagePercent}%` }} />
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-stone-500">Select a package below</p>
                )}
              </div>

              <div className="rounded-lg border border-stone-200/70 bg-[#fafaf8] p-4">
                <p className="text-xs font-medium text-stone-500">
                  {activeSubscription ? "Duration & expiry" : "Package duration"}
                </p>
                <p className="mt-1.5 flex items-center gap-2 font-display text-xl font-semibold tabular-nums text-ink">
                  <CalendarDays size={16} className="text-stone-400" aria-hidden="true" />
                  {activeSubscription?.durationDays ? `${activeSubscription.durationDays} days` : "—"}
                </p>
                <p className="mt-1 text-xs tabular-nums text-stone-500">
                  {activeSubscription ? `Until ${formatDate(activeSubscription.expiresAt)}` : "No paid expiry date"}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-3 rounded-lg border border-stone-200/80 bg-[#f7f8f5] px-4 py-3.5 sm:flex-row sm:items-center">
              <p className="max-w-[640px] text-[13px] leading-5 text-stone-600">
                {activeSubscription
                  ? `${activeSubscription.unlockedProfileCount} of ${activeSubscription.profileLimit} additional unlocks used. Package access ends at expiry; existing conversations remain open.`
                  : "Free access includes 2 rotating creator profiles each day. Purchase a package to unlock more profiles."}
              </p>
              <button
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#14231a] px-4 text-[13px] font-medium text-white transition hover:bg-[#1e3528] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14231a]"
                type="button"
                aria-expanded={showPackages}
                aria-controls={showPackages ? "package-access" : undefined}
                onClick={() => setShowPackages((shown) => !shown)}
              >
                <CreditCard size={15} aria-hidden="true" />
                <span>{activeSubscription ? "Renew or change plan" : "Choose a package"}</span>
                {showPackages ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
              </button>
            </div>

            {showPackages && <SubscriptionPackages />}
          </section>

          <section
            className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)] sm:p-6"
            aria-labelledby="payment-history-title"
          >
            <div className="flex items-center gap-2.5 border-b border-stone-100 pb-4">
              <CreditCard size={18} className="text-stone-400" aria-hidden="true" />
              <div>
                <h2 id="payment-history-title" className="font-display text-base font-semibold text-ink">
                  Payment history
                </h2>
                <p className="text-xs text-stone-500">All eSewa checkout attempts and verified receipts.</p>
              </div>
            </div>

            <div className="mt-4">
              {subscriptionData.payments.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                        <th className="px-3 py-2.5">Package</th>
                        <th className="px-3 py-2.5">Amount</th>
                        <th className="px-3 py-2.5">Transaction ID</th>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-[13px]">
                      {subscriptionData.payments.map((payment) => {
                        const status = paymentStatus(payment.status);
                        return (
                          <tr key={payment.id} className="hover:bg-stone-50/70">
                            <td className="px-3 py-3.5 font-medium text-ink">{payment.packageName}</td>
                            <td className="px-3 py-3.5 tabular-nums text-stone-700">
                              NPR {payment.amount.toLocaleString("en-NP")}
                            </td>
                            <td className="max-w-[240px] break-all px-3 py-3.5 font-mono text-xs text-stone-500">
                              {payment.transactionUuid}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 tabular-nums text-xs text-stone-600">
                              {formatDate(payment.createdAt)}
                            </td>
                            <td className="px-3 py-3.5">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}>
                                {status.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState>Payment transactions will appear here after you begin checkout.</EmptyState>
              )}
            </div>
          </section>

          <section
            className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)] sm:p-6"
            aria-labelledby="subscription-history-title"
          >
            <div className="flex items-center gap-2.5 border-b border-stone-100 pb-4">
              <History size={18} className="text-stone-400" aria-hidden="true" />
              <div>
                <h2 id="subscription-history-title" className="font-display text-base font-semibold text-ink">
                  Subscription history
                </h2>
                <p className="text-xs text-stone-500">Past and current package periods and profile allowances.</p>
              </div>
            </div>

            <div className="mt-4">
              {subscriptionData.subscriptions.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                        <th className="px-3 py-2.5">Package</th>
                        <th className="px-3 py-2.5">Start date</th>
                        <th className="px-3 py-2.5">Expiry date</th>
                        <th className="px-3 py-2.5">Unlocks</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-[13px]">
                      {subscriptionData.subscriptions.map((subscription) => {
                        const status = subscriptionStatus(subscription.status);
                        return (
                          <tr key={subscription.id} className="hover:bg-stone-50/70">
                            <td className="px-3 py-3.5">
                              <p className="font-medium text-ink">{subscription.packageName}</p>
                              <p className="mt-0.5 text-xs tabular-nums text-stone-500">
                                NPR {subscription.amount.toLocaleString("en-NP")}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 tabular-nums text-xs text-stone-600">
                              {formatDate(subscription.startsAt)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 tabular-nums text-xs text-stone-600">
                              {formatDate(subscription.expiresAt)}
                            </td>
                            <td className="px-3 py-3.5 tabular-nums text-xs text-stone-600">
                              <span className="font-medium text-ink">
                                {subscription.unlockedProfileCount} / {subscription.profileLimit}
                              </span>{" "}
                              used
                            </td>
                            <td className="px-3 py-3.5">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}>
                                {status.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState>Purchased subscriptions will remain available here for reference.</EmptyState>
              )}
            </div>
          </section>
        </>
      ) : null}

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
