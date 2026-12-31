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
    paymentMethod: z.string().optional(),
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
    paymentMethod: z.string().optional(),
    transactionUuid: z.string(),
    status: z.string(),
    gatewayStatus: z.string().nullable(),
    esewaReferenceId: z.string().nullable(),
    gatewayPidx: z.string().nullable().optional(),
    gatewayTransactionId: z.string().nullable().optional(),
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

function formatPaymentMethod(method?: string) {
  return method === "khalti" ? "Khalti" : "eSewa";
}

function EmptyState({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-dashed border-[#d5dec9] bg-[#fafcf8] px-4 py-8 text-center text-[13px] text-stone-500">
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
        <div className="rounded-2xl border border-[#dfe6d5] bg-white px-5 py-12 text-center text-sm text-stone-500 shadow-[0_2px_12px_rgba(20,35,26,0.03)]" role="status">
          Loading billing information...
        </div>
      ) : subscriptionData ? (
        <>
          <section
            className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_4px_18px_rgba(20,35,26,0.04)]"
            aria-labelledby="current-subscription-title"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 bg-gradient-to-br from-[#14231a] via-[#1a3023] to-[#111e16] px-5 py-5 text-white sm:px-6">
              <div>
                <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] text-lime">
                  ACCESS &amp; BILLING
                </span>
                <h2 id="current-subscription-title" className="mt-2 font-display text-lg font-semibold text-white">
                  Current plan
                </h2>
                <p className="mt-1 text-[13px] text-white/75">
                  Paid discovery access expires automatically; daily free profiles remain available.
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                  activeSubscription
                    ? "bg-lime text-[#14231a]"
                    : "border border-white/15 bg-white/10 text-white"
                }`}
              >
                {activeSubscription ? "Active subscription" : "Free plan"}
              </span>
            </div>

            <div className="p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-[#e3ead9] bg-[#fafcf8] p-4">
                  <p className="text-xs font-medium text-stone-500">Plan tier</p>
                  <p className="mt-1.5 font-display text-xl font-semibold text-ink">
                    {activeSubscription?.packageName ?? "Free"}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-stone-500">
                    {activeSubscription ? `NPR ${activeSubscription.amount.toLocaleString("en-NP")} package` : "No paid subscription"}
                  </p>
                </div>

                <div className="rounded-xl border border-[#e3ead9] bg-[#fafcf8] p-4">
                  <p className="text-xs font-medium text-stone-500">Daily free access</p>
                  <p className="mt-1.5 flex items-center gap-2 font-display text-xl font-semibold tabular-nums text-ink">
                    <span className="grid size-7 place-items-center rounded-lg bg-[#edf4df] text-[#14231a]">
                      <Users size={15} aria-hidden="true" />
                    </span>
                    2 daily
                  </p>
                  <p className="mt-1 text-xs text-stone-500">Rotating public creator profiles</p>
                </div>

                <div className="rounded-xl border border-[#e3ead9] bg-[#fafcf8] p-4">
                  <p className="text-xs font-medium text-stone-500">Paid unlocks remaining</p>
                  <p className="mt-1.5 font-display text-xl font-semibold tabular-nums text-ink">
                    {activeSubscription ? `${remainingPaidProfiles} of ${activeSubscription.profileLimit}` : "0"}
                  </p>
                  {activeSubscription ? (
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#dfe6d5]">
                      <div className="h-full rounded-full bg-[#14231a]" style={{ width: `${unlockUsagePercent}%` }} />
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-stone-500">Select a package below</p>
                  )}
                </div>

                <div className="rounded-xl border border-[#e3ead9] bg-[#fafcf8] p-4">
                  <p className="text-xs font-medium text-stone-500">
                    {activeSubscription ? "Duration & expiry" : "Package duration"}
                  </p>
                  <p className="mt-1.5 flex items-center gap-2 font-display text-xl font-semibold tabular-nums text-ink">
                    <span className="grid size-7 place-items-center rounded-lg bg-[#edf4df] text-[#14231a]">
                      <CalendarDays size={15} aria-hidden="true" />
                    </span>
                    {activeSubscription?.durationDays ? `${activeSubscription.durationDays} days` : "—"}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-stone-500">
                    {activeSubscription ? `Until ${formatDate(activeSubscription.expiresAt)}` : "No paid expiry date"}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-[#dfe6d5] bg-[#f4f8ee] px-4 py-3.5 sm:flex-row sm:items-center">
                <p className="max-w-[640px] text-[13px] leading-5 text-stone-600">
                  {activeSubscription
                    ? `${activeSubscription.unlockedProfileCount} of ${activeSubscription.profileLimit} additional unlocks used. Package access ends at expiry; existing conversations remain open.`
                    : "Free access includes 2 rotating creator profiles each day. Purchase a package via eSewa or Khalti to unlock more profiles."}
                </p>
                <button
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#1f3729] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14231a]"
                  type="button"
                  aria-expanded={showPackages}
                  aria-controls={showPackages ? "package-access" : undefined}
                  onClick={() => setShowPackages((shown) => !shown)}
                >
                  <CreditCard size={15} className="text-lime" aria-hidden="true" />
                  <span>{activeSubscription ? "Renew or change plan" : "Choose a package"}</span>
                  {showPackages ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                </button>
              </div>

              {showPackages && <SubscriptionPackages />}
            </div>
          </section>

          <section
            className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_2px_12px_rgba(20,35,26,0.03)]"
            aria-labelledby="payment-history-title"
          >
            <div className="flex items-center gap-3 border-b border-[#edf1e7] bg-[#fafcf8] px-5 py-4 sm:px-6">
              <span className="grid size-9 place-items-center rounded-xl bg-[#edf4df] text-[#14231a]">
                <CreditCard size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 id="payment-history-title" className="font-display text-base font-semibold text-ink">
                  Payment history
                </h2>
                <p className="text-xs text-stone-500">All eSewa and Khalti checkout attempts and verified receipts.</p>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              {subscriptionData.payments.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#e5ecd9] bg-[#f8faf4] text-[11px] font-semibold uppercase tracking-[0.05em] text-stone-500">
                        <th className="rounded-l-lg px-3 py-2.5">Package</th>
                        <th className="px-3 py-2.5">Method</th>
                        <th className="px-3 py-2.5">Amount</th>
                        <th className="px-3 py-2.5">Transaction / Reference</th>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="rounded-r-lg px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf1e7] text-[13px]">
                      {subscriptionData.payments.map((payment) => {
                        const status = paymentStatus(payment.status);
                        const reference = payment.gatewayTransactionId || payment.esewaReferenceId;
                        const isKhalti = payment.paymentMethod === "khalti";
                        return (
                          <tr key={payment.id} className="transition hover:bg-[#f7faf2]">
                            <td className="px-3 py-3.5 font-semibold text-ink">{payment.packageName}</td>
                            <td className="px-3 py-3.5">
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                  isKhalti
                                    ? "border-purple-200/80 bg-purple-50 text-purple-800"
                                    : "border-emerald-200/80 bg-emerald-50 text-emerald-800"
                                }`}
                              >
                                {formatPaymentMethod(payment.paymentMethod)}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 font-medium tabular-nums text-ink">
                              NPR {payment.amount.toLocaleString("en-NP")}
                            </td>
                            <td className="max-w-[240px] break-all px-3 py-3.5 font-mono text-xs text-stone-500">
                              <p>{payment.transactionUuid}</p>
                              {payment.gatewayPidx && (
                                <p className="mt-0.5 text-stone-400">PIDX: {payment.gatewayPidx}</p>
                              )}
                              {reference && (
                                <p className="mt-0.5 text-stone-400">Ref: {reference}</p>
                              )}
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
            className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_2px_12px_rgba(20,35,26,0.03)]"
            aria-labelledby="subscription-history-title"
          >
            <div className="flex items-center gap-3 border-b border-[#edf1e7] bg-[#fafcf8] px-5 py-4 sm:px-6">
              <span className="grid size-9 place-items-center rounded-xl bg-[#edf4df] text-[#14231a]">
                <History size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 id="subscription-history-title" className="font-display text-base font-semibold text-ink">
                  Subscription history
                </h2>
                <p className="text-xs text-stone-500">Past and current package periods and profile allowances.</p>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              {subscriptionData.subscriptions.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#e5ecd9] bg-[#f8faf4] text-[11px] font-semibold uppercase tracking-[0.05em] text-stone-500">
                        <th className="rounded-l-lg px-3 py-2.5">Package</th>
                        <th className="px-3 py-2.5">Start date</th>
                        <th className="px-3 py-2.5">Expiry date</th>
                        <th className="px-3 py-2.5">Unlocks</th>
                        <th className="rounded-r-lg px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf1e7] text-[13px]">
                      {subscriptionData.subscriptions.map((subscription) => {
                        const status = subscriptionStatus(subscription.status);
                        return (
                          <tr key={subscription.id} className="transition hover:bg-[#f7faf2]">
                            <td className="px-3 py-3.5">
                              <p className="font-semibold text-ink">{subscription.packageName}</p>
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
                              <span className="font-semibold text-ink">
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
