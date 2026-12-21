"use client";

import { useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  CreditCard,
  History,
  Sparkles,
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
  return new Date(value).toLocaleString();
}

function errorFromResponse(value: unknown, fallback: string) {
  return typeof value === "object" && value !== null && "error" in value && typeof value.error === "string"
    ? value.error
    : fallback;
}

function paymentStatus(status: string) {
  if (status === "successful") {
    return { label: "Completed", className: "bg-green-100 text-green-900" };
  }
  if (status === "pending" || status === "unverified") {
    return { label: "Pending", className: "bg-amber-100 text-amber-900" };
  }
  if (status === "cancelled") {
    return { label: "Cancelled", className: "bg-stone-100 text-stone-700" };
  }
  return { label: "Failed", className: "bg-red-50 text-red-800" };
}

function subscriptionStatus(status: string) {
  if (status === "active") {
    return { label: "Active", className: "bg-green-100 text-green-900" };
  }
  if (status === "cancelled") {
    return { label: "Cancelled", className: "bg-amber-100 text-amber-900" };
  }
  return { label: "Expired", className: "bg-stone-100 text-stone-600" };
}

function EmptyState({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50 px-4 py-8 text-center text-[10px] text-stone-500">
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

  return (
    <div className="mt-6 space-y-5" aria-label="Billing and subscription history">
      {isLoading ? (
        <p className="rounded-2xl border border-stone-200 bg-white px-5 py-10 text-center text-[10px] text-stone-500" role="status">
          Loading billing information…
        </p>
      ) : subscriptionData ? (
        <>
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="current-subscription-title">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-[#edf4df] px-3 py-1.5 text-[8px] font-bold tracking-[1.2px] text-green-900">
                  <Sparkles size={12} aria-hidden="true" /> CURRENT ACCESS
                </p>
                <h2 id="current-subscription-title" className="mt-3 font-display text-[22px] font-semibold tracking-[-.7px] text-ink">
                  Current Subscription
                </h2>
                <p className="mt-1 text-[10px] text-stone-500">
                  Your paid discovery access expires automatically; your daily free profiles remain available.
                </p>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[9px] font-bold ${
                activeSubscription ? "bg-green-100 text-green-900" : "bg-stone-100 text-stone-700"
              }`}>
                <CheckCircle2 size={13} aria-hidden="true" />
                {activeSubscription ? "Active" : "Free plan"}
              </span>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-stone-100 bg-[#fbfcf9] p-4">
                <p className="text-[8px] font-bold tracking-[1px] text-stone-400">CURRENT PLAN</p>
                <p className="mt-2 font-display text-[20px] font-semibold text-ink">
                  {activeSubscription?.packageName ?? "Free"}
                </p>
                <p className="mt-1 text-[9px] text-stone-500">
                  {activeSubscription ? `NPR ${activeSubscription.amount} package` : "No paid subscription"}
                </p>
              </div>
              <div className="rounded-xl border border-stone-100 bg-[#fbfcf9] p-4">
                <p className="text-[8px] font-bold tracking-[1px] text-stone-400">FREE PROFILES</p>
                <p className="mt-2 flex items-center gap-2 font-display text-[20px] font-semibold text-ink">
                  <Users size={17} className="text-green-800" aria-hidden="true" /> 2 daily
                </p>
                <p className="mt-1 text-[9px] text-stone-500">Rotating public creator profiles</p>
              </div>
              <div className="rounded-xl border border-stone-100 bg-[#fbfcf9] p-4">
                <p className="text-[8px] font-bold tracking-[1px] text-stone-400">PAID PROFILES REMAINING</p>
                <p className="mt-2 font-display text-[20px] font-semibold text-ink">
                  {activeSubscription ? `${remainingPaidProfiles} of ${activeSubscription.profileLimit}` : "0"}
                </p>
                <p className="mt-1 text-[9px] text-stone-500">
                  {activeSubscription ? "Additional profile unlocks" : "Choose a package for more"}
                </p>
              </div>
              <div className="rounded-xl border border-stone-100 bg-[#fbfcf9] p-4">
                <p className="text-[8px] font-bold tracking-[1px] text-stone-400">
                  {activeSubscription ? "DURATION & EXPIRY" : "PACKAGE DURATION"}
                </p>
                <p className="mt-2 flex items-center gap-2 text-[12px] font-semibold text-ink">
                  <CalendarDays size={15} className="text-green-800" aria-hidden="true" />
                  {activeSubscription?.durationDays
                    ? `${activeSubscription.durationDays} days`
                    : "No paid package"}
                </p>
                <p className="mt-1 text-[9px] leading-4 text-stone-500">
                  {activeSubscription ? `Expires ${formatDate(activeSubscription.expiresAt)}` : "No paid expiry date"}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-[#dce7d2] bg-[#f6f9f2] p-4 sm:flex-row sm:items-center">
              <p className="max-w-[620px] text-[9px] leading-5 text-stone-600">
                {activeSubscription
                  ? `${activeSubscription.unlockedProfileCount} of ${activeSubscription.profileLimit} additional profiles used. Package access ends at expiry; existing conversations are not affected.`
                  : "Free access includes 2 rotating influencer profiles. Choose a package to unlock additional creators."}
              </p>
              <button
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#14231a] px-4 text-[9px] font-bold text-white transition hover:bg-green-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
                type="button"
                aria-expanded={showPackages}
                aria-controls={showPackages ? "package-access" : undefined}
                onClick={() => setShowPackages((shown) => !shown)}
              >
                <CreditCard size={14} aria-hidden="true" />
                {activeSubscription ? "Renew Subscription" : "Choose Package"}
              </button>
            </div>
            {showPackages && <SubscriptionPackages />}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="payment-history-title">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-[#edf4df] text-green-900">
                <CreditCard size={17} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[8px] font-bold tracking-[1.2px] text-green-800">TRANSACTIONS</p>
                <h2 id="payment-history-title" className="font-display text-[20px] font-semibold text-ink">Payment History</h2>
              </div>
            </div>
            <div className="mt-5">
              {subscriptionData.payments.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-stone-100 text-[8px] font-bold tracking-[.8px] text-stone-400">
                        <th className="px-3 py-3">PACKAGE</th>
                        <th className="px-3 py-3">AMOUNT PAID</th>
                        <th className="px-3 py-3">TRANSACTION ID</th>
                        <th className="px-3 py-3">PAYMENT DATE</th>
                        <th className="px-3 py-3">STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subscriptionData.payments.map((payment) => {
                        const status = paymentStatus(payment.status);
                        return (
                          <tr className="border-b border-stone-50 last:border-0" key={payment.id}>
                            <td className="px-3 py-4 text-[10px] font-semibold text-ink">{payment.packageName}</td>
                            <td className="px-3 py-4 text-[10px] text-stone-700">NPR {payment.amount.toLocaleString("en-NP")}</td>
                            <td className="max-w-[220px] break-all px-3 py-4 font-mono text-[8px] text-stone-500">{payment.transactionUuid}</td>
                            <td className="whitespace-nowrap px-3 py-4 text-[9px] text-stone-600">{formatDate(payment.createdAt)}</td>
                            <td className="px-3 py-4">
                              <span className={`rounded-full px-2.5 py-1 text-[8px] font-bold ${status.className}`}>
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

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="subscription-history-title">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-[#edf4df] text-green-900">
                <History size={17} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[8px] font-bold tracking-[1.2px] text-green-800">PLAN RECORDS</p>
                <h2 id="subscription-history-title" className="font-display text-[20px] font-semibold text-ink">Subscription History</h2>
              </div>
            </div>
            <div className="mt-5">
              {subscriptionData.subscriptions.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-stone-100 text-[8px] font-bold tracking-[.8px] text-stone-400">
                        <th className="px-3 py-3">PACKAGE</th>
                        <th className="px-3 py-3">START DATE</th>
                        <th className="px-3 py-3">EXPIRY DATE</th>
                        <th className="px-3 py-3">PROFILE ALLOWANCE</th>
                        <th className="px-3 py-3">STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subscriptionData.subscriptions.map((subscription) => {
                        const status = subscriptionStatus(subscription.status);
                        return (
                          <tr className="border-b border-stone-50 last:border-0" key={subscription.id}>
                            <td className="px-3 py-4">
                              <p className="text-[10px] font-semibold text-ink">{subscription.packageName}</p>
                              <p className="mt-1 text-[8px] text-stone-500">NPR {subscription.amount.toLocaleString("en-NP")}</p>
                            </td>
                            <td className="whitespace-nowrap px-3 py-4 text-[9px] text-stone-600">{formatDate(subscription.startsAt)}</td>
                            <td className="whitespace-nowrap px-3 py-4 text-[9px] text-stone-600">{formatDate(subscription.expiresAt)}</td>
                            <td className="px-3 py-4 text-[9px] text-stone-600">
                              <span className="font-semibold text-ink">{subscription.profileLimit} additional</span>
                              <span className="block mt-1">{subscription.unlockedProfileCount} used</span>
                            </td>
                            <td className="px-3 py-4">
                              <span className={`rounded-full px-2.5 py-1 text-[8px] font-bold ${status.className}`}>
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
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[10px] text-red-800" role="alert">{error}</p>}
    </div>
  );
}
