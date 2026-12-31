"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";
import { z } from "zod";

const adminDataSchema = z.object({
  packages: z.array(z.object({
    id: z.string(),
    name: z.string(),
    amount: z.number(),
    durationDays: z.number(),
    profileLimit: z.number(),
    popular: z.boolean(),
  })),
  advertisers: z.array(z.object({
    brandProfileId: z.string(),
    userId: z.string(),
    companyName: z.string(),
    email: z.string(),
    createdAt: z.string(),
  })),
  subscriptions: z.array(z.object({
    id: z.string(),
    brandProfileId: z.string(),
    companyName: z.string(),
    advertiserEmail: z.string(),
    packageId: z.string(),
    packageName: z.string(),
    amount: z.number(),
    paymentMethod: z.string().optional(),
    transactionUuid: z.string(),
    startsAt: z.string(),
    expiresAt: z.string(),
    profileLimit: z.number(),
    unlockedProfileCount: z.number(),
    status: z.string(),
    isExpired: z.boolean(),
  })),
  payments: z.array(z.object({
    id: z.string(),
    brandProfileId: z.string(),
    companyName: z.string(),
    advertiserEmail: z.string(),
    packageName: z.string(),
    amount: z.number(),
    currency: z.string(),
    paymentMethod: z.string().optional(),
    transactionUuid: z.string(),
    productCode: z.string(),
    status: z.string(),
    gatewayStatus: z.string().nullable(),
    esewaReferenceId: z.string().nullable(),
    gatewayPidx: z.string().nullable().optional(),
    gatewayTransactionId: z.string().nullable().optional(),
    failureReason: z.string().nullable(),
    verifiedAt: z.string().nullable(),
    createdAt: z.string(),
  })),
  unlockedProfiles: z.array(z.object({
    brandProfileId: z.string(),
    companyName: z.string(),
    advertiserEmail: z.string(),
    creatorProfileId: z.string(),
    creatorUsername: z.string(),
    creatorName: z.string(),
    unlockedAt: z.string(),
  })),
  auditLogs: z.array(z.object({
    id: z.string(),
    actorEmail: z.string(),
    brandProfileId: z.string(),
    subscriptionId: z.string().nullable(),
    action: z.string(),
    reason: z.string(),
    createdAt: z.string(),
  })),
});

type AdminData = z.infer<typeof adminDataSchema>;
type SubscriptionTab = "subscriptions" | "payments" | "unlocks" | "advertisers" | "audit";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatPaymentMethod(method?: string) {
  return method === "khalti" ? "Khalti" : "eSewa";
}

function statusBadgeClass(status: string) {
  if (status === "successful" || status === "active") {
    return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80";
  }
  if (status === "pending" || status === "unverified") {
    return "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80";
  }
  if (status === "failed" || status === "cancelled") {
    return "bg-red-50 text-red-700 ring-1 ring-red-200/80";
  }
  return "bg-stone-100 text-stone-600";
}

export default function AdminSubscriptionDashboard() {
  const [activeTab, setActiveTab] = useState<SubscriptionTab>("subscriptions");
  const [data, setData] = useState<AdminData | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [successNotice, setSuccessNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [cancellingTarget, setCancellingTarget] = useState<AdminData["subscriptions"][number] | null>(null);
  const [reason, setReason] = useState("");
  const [busySubscriptionId, setBusySubscriptionId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/subscriptions", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "The admin dashboard could not be loaded.";
        throw new Error(message);
      }
      const parsed = adminDataSchema.safeParse(result);
      if (!parsed.success) throw new Error("The admin dashboard response was invalid.");
      setData(parsed.data);
    } catch (cause) {
      console.error("Could not load subscription administration data.", cause);
      setError(cause instanceof Error ? cause.message : "The admin dashboard could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function confirmCancelSubscription() {
    if (!cancellingTarget) return;
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      setError("Enter an audit reason of at least five characters before cancelling.");
      return;
    }

    setBusySubscriptionId(cancellingTarget.id);
    setError("");
    setSuccessNotice("");
    try {
      const response = await fetch("/api/admin/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          subscriptionId: cancellingTarget.id,
          reason: trimmedReason,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "Subscription could not be cancelled.";
        throw new Error(message);
      }
      setSuccessNotice(`Cancelled active ${cancellingTarget.packageName} access for ${cancellingTarget.companyName}.`);
      setCancellingTarget(null);
      setReason("");
      await loadData();
    } catch (cause) {
      console.error("Could not cancel subscription from admin dashboard.", cause);
      setError(cause instanceof Error ? cause.message : "Subscription could not be cancelled.");
    } finally {
      setBusySubscriptionId(null);
    }
  }

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSubscriptions = useMemo(() => {
    if (!data) return [];
    if (!normalizedQuery) return data.subscriptions;
    return data.subscriptions.filter((item) =>
      [item.companyName, item.advertiserEmail, item.packageName, item.transactionUuid]
        .some((field) => field.toLowerCase().includes(normalizedQuery)),
    );
  }, [data, normalizedQuery]);

  const filteredPayments = useMemo(() => {
    if (!data) return [];
    if (!normalizedQuery) return data.payments;
    return data.payments.filter((item) =>
      [item.companyName, item.advertiserEmail, item.packageName, item.transactionUuid, item.esewaReferenceId ?? ""]
        .some((field) => field.toLowerCase().includes(normalizedQuery)),
    );
  }, [data, normalizedQuery]);

  const filteredUnlocks = useMemo(() => {
    if (!data) return [];
    if (!normalizedQuery) return data.unlockedProfiles;
    return data.unlockedProfiles.filter((item) =>
      [item.companyName, item.advertiserEmail, item.creatorName, item.creatorUsername]
        .some((field) => field.toLowerCase().includes(normalizedQuery)),
    );
  }, [data, normalizedQuery]);

  const filteredAdvertisers = useMemo(() => {
    if (!data) return [];
    if (!normalizedQuery) return data.advertisers;
    return data.advertisers.filter((item) =>
      [item.companyName, item.email, item.userId]
        .some((field) => field.toLowerCase().includes(normalizedQuery)),
    );
  }, [data, normalizedQuery]);

  const activeCount = useMemo(
    () => data?.subscriptions.filter((sub) => sub.status === "active" && !sub.isExpired).length ?? 0,
    [data],
  );
  const verifiedPaymentCount = useMemo(
    () => data?.payments.filter((payment) => payment.status === "successful").length ?? 0,
    [data],
  );

  const tabs: Array<{ id: SubscriptionTab; label: string; count?: number }> = [
    { id: "subscriptions", label: "Subscriptions", count: data?.subscriptions.length },
    { id: "payments", label: "Payments", count: data?.payments.length },
    { id: "unlocks", label: "Unlocked profiles", count: data?.unlockedProfiles.length },
    { id: "advertisers", label: "Advertisers", count: data?.advertisers.length },
    { id: "audit", label: "Audit log", count: data?.auditLogs.length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
            Subscriptions &amp; billing
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Verify eSewa and Khalti transactions, audit unlocked profiles, and manage active advertiser plans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-stone-200 bg-white px-3.5 text-[13px] font-medium text-ink transition hover:border-stone-300 hover:bg-stone-50 disabled:opacity-60"
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            Refresh
          </button>
          <Link
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 text-[13px] font-medium text-ink transition hover:border-stone-300 hover:bg-stone-50"
            href="/admin"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Platform overview
          </Link>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800" role="alert">
          {error}
        </p>
      )}
      {successNotice && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-950" role="status">
          {successNotice}
        </p>
      )}

      {loading && !data ? (
        <div className="rounded-xl border border-stone-200 bg-white px-6 py-12 text-center text-sm text-stone-500" role="status">
          Loading billing and subscription data...
        </div>
      ) : data ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Billing metrics">
            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Active plans</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink">{activeCount}</p>
              <p className="mt-1 text-xs text-stone-500">of {data.subscriptions.length} total subscriptions</p>
            </article>
            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Verified payments</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink">{verifiedPaymentCount}</p>
              <p className="mt-1 text-xs text-stone-500">of {data.payments.length} payment records</p>
            </article>
            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Unlocked profiles</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink">{data.unlockedProfiles.length}</p>
              <p className="mt-1 text-xs text-stone-500">Cumulative advertiser unlocks</p>
            </article>
            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Advertisers</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink">{data.advertisers.length}</p>
              <p className="mt-1 text-xs text-stone-500">Registered hiring organizations</p>
            </article>
          </section>

          {cancellingTarget && (
            <section
              className="rounded-xl border border-red-200 bg-red-50/80 p-5"
              role="dialog"
              aria-label="Cancel active subscription"
            >
              <h2 className="font-display text-base font-semibold text-red-950">
                Cancel active access for {cancellingTarget.companyName}?
              </h2>
              <p className="mt-1 text-[13px] text-red-800">
                This immediately removes paid creator profile access for {cancellingTarget.advertiserEmail} and logs an audit entry.
              </p>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="min-w-[260px] flex-1 space-y-1">
                  <span className="block text-xs font-medium text-red-900">Audit reason (min. 5 characters)</span>
                  <input
                    className="h-9 w-full rounded-lg border border-red-200 bg-white px-3 text-[13px] text-ink placeholder:text-stone-400 focus:border-red-500 focus:outline-none"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Reason for administrative cancellation"
                  />
                </label>
                <div className="flex items-center gap-2">
                  <button
                    className="h-9 rounded-lg bg-red-600 px-3.5 text-xs font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
                    type="button"
                    disabled={busySubscriptionId !== null}
                    onClick={() => void confirmCancelSubscription()}
                  >
                    {busySubscriptionId === cancellingTarget.id ? "Cancelling..." : "Confirm cancellation"}
                  </button>
                  <button
                    className="h-9 rounded-lg border border-stone-200 bg-white px-3.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                    type="button"
                    disabled={busySubscriptionId !== null}
                    onClick={() => {
                      setCancellingTarget(null);
                      setReason("");
                    }}
                  >
                    Keep active
                  </button>
                </div>
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-0">
            <nav className="-mb-px flex gap-2 overflow-x-auto" aria-label="Subscription sections" role="tablist">
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] font-medium transition ${
                      isSelected
                        ? "border-[#14231a] text-ink"
                        : "border-transparent text-stone-500 hover:border-stone-300 hover:text-ink"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isSelected ? "bg-stone-200 text-ink" : "bg-stone-100 text-stone-600"
                      }`}>
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {activeTab !== "audit" && (
              <div className="relative mb-2 w-full sm:w-72">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                <input
                  className="h-9 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-3 text-[13px] text-ink placeholder:text-stone-400 focus:border-[#14231a] focus:outline-none"
                  aria-label="Filter records"
                  placeholder="Filter company, email, UUID..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </div>

          {activeTab === "subscriptions" && (
            <section className="overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                      <th className="px-5 py-3">Advertiser</th>
                      <th className="px-3 py-3">Package</th>
                      <th className="px-3 py-3">Active window</th>
                      <th className="px-3 py-3">Unlocks</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-[13px]">
                    {filteredSubscriptions.map((subscription) => {
                      const effectiveStatus =
                        subscription.isExpired && subscription.status === "active"
                          ? "expired by date"
                          : subscription.status;
                      return (
                        <tr key={subscription.id} className="hover:bg-stone-50/70">
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-ink">{subscription.companyName}</p>
                            <p className="text-xs text-stone-500">{subscription.advertiserEmail}</p>
                          </td>
                          <td className="px-3 py-3.5">
                            <p className="font-medium text-ink">{subscription.packageName}</p>
                            <p className="text-xs tabular-nums text-stone-500">
                              NPR {subscription.amount} · {formatPaymentMethod(subscription.paymentMethod)}
                            </p>
                          </td>
                          <td className="px-3 py-3.5 text-xs tabular-nums text-stone-600">
                            <p>{formatDate(subscription.startsAt)}</p>
                            <p className="text-stone-400">to {formatDate(subscription.expiresAt)}</p>
                          </td>
                          <td className="px-3 py-3.5 tabular-nums text-xs text-stone-700">
                            {subscription.unlockedProfileCount} / {subscription.profileLimit}
                          </td>
                          <td className="px-3 py-3.5">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(effectiveStatus)}`}>
                              {effectiveStatus}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {subscription.status === "active" && !subscription.isExpired ? (
                              <button
                                type="button"
                                disabled={busySubscriptionId !== null}
                                onClick={() => {
                                  setCancellingTarget(subscription);
                                  setReason("");
                                  setError("");
                                }}
                                className="inline-flex h-8 items-center rounded-md border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                              >
                                Cancel access
                              </button>
                            ) : (
                              <span className="text-xs text-stone-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredSubscriptions.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-sm text-stone-500">
                          No matching subscriptions.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "payments" && (
            <section className="overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                      <th className="px-5 py-3">Advertiser</th>
                      <th className="px-3 py-3">Package</th>
                      <th className="px-3 py-3">Amount</th>
                      <th className="px-3 py-3">Transaction / Ref</th>
                      <th className="px-3 py-3">Gateway</th>
                      <th className="px-3 py-3">Date</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                    <tbody className="divide-y divide-stone-100 text-[13px]">
                      {filteredPayments.map((payment) => {
                        const reference = payment.gatewayTransactionId || payment.esewaReferenceId;
                        return (
                          <tr key={payment.id} className="hover:bg-stone-50/70">
                            <td className="px-5 py-3.5">
                              <p className="font-medium text-ink">{payment.companyName}</p>
                              <p className="text-xs text-stone-500">{payment.advertiserEmail}</p>
                            </td>
                            <td className="px-3 py-3.5">
                              <p className="font-medium text-ink">{payment.packageName}</p>
                              <p className="text-xs text-stone-500">{formatPaymentMethod(payment.paymentMethod)}</p>
                            </td>
                            <td className="px-3 py-3.5 tabular-nums text-stone-700">
                              {payment.currency} {payment.amount.toLocaleString("en-NP")}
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
                            <td className="px-3 py-3.5 text-xs text-stone-600">
                              <p>{payment.gatewayStatus ?? "Not verified"}</p>
                              <p className="text-stone-400">{payment.productCode}</p>
                              {payment.failureReason && (
                                <p className="mt-0.5 text-red-700">{payment.failureReason}</p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 tabular-nums text-xs text-stone-500">
                              {formatDate(payment.createdAt)}
                            </td>
                            <td className="px-5 py-3.5">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(payment.status)}`}>
                                {payment.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredPayments.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-5 py-10 text-center text-sm text-stone-500">
                            No matching payments.
                          </td>
                        </tr>
                      )}
                    </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "unlocks" && (
            <section className="overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                      <th className="px-5 py-3">Advertiser</th>
                      <th className="px-3 py-3">Unlocked creator</th>
                      <th className="px-5 py-3">Unlocked at</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-[13px]">
                    {filteredUnlocks.map((unlock) => (
                      <tr key={`${unlock.brandProfileId}-${unlock.creatorProfileId}`} className="hover:bg-stone-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-ink">{unlock.companyName}</p>
                          <p className="text-xs text-stone-500">{unlock.advertiserEmail}</p>
                        </td>
                        <td className="px-3 py-3.5">
                          <p className="font-medium text-ink">{unlock.creatorName}</p>
                          <p className="text-xs text-stone-500">@{unlock.creatorUsername}</p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 tabular-nums text-xs text-stone-500">
                          {formatDate(unlock.unlockedAt)}
                        </td>
                      </tr>
                    ))}
                    {filteredUnlocks.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-5 py-10 text-center text-sm text-stone-500">
                          No matching unlocked creator records.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "advertisers" && (
            <section className="overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                      <th className="px-5 py-3">Company</th>
                      <th className="px-3 py-3">Email</th>
                      <th className="px-3 py-3">Account ID</th>
                      <th className="px-5 py-3">Registered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-[13px]">
                    {filteredAdvertisers.map((advertiser) => (
                      <tr key={advertiser.brandProfileId} className="hover:bg-stone-50/70">
                        <td className="px-5 py-3.5 font-medium text-ink">{advertiser.companyName}</td>
                        <td className="px-3 py-3.5 text-xs text-stone-600">{advertiser.email}</td>
                        <td className="px-3 py-3.5 font-mono text-xs text-stone-500">{advertiser.userId}</td>
                        <td className="whitespace-nowrap px-5 py-3.5 tabular-nums text-xs text-stone-500">
                          {formatDate(advertiser.createdAt)}
                        </td>
                      </tr>
                    ))}
                    {filteredAdvertisers.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-5 py-10 text-center text-sm text-stone-500">
                          No matching advertisers.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "audit" && (
            <section className="overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                      <th className="px-5 py-3">Action</th>
                      <th className="px-3 py-3">Actor</th>
                      <th className="px-3 py-3">Audit reason</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-[13px]">
                    {data.auditLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-stone-50/70">
                        <td className="px-5 py-3.5 font-medium capitalize text-ink">{entry.action}</td>
                        <td className="px-3 py-3.5 text-xs text-stone-600">{entry.actorEmail}</td>
                        <td className="px-3 py-3.5 text-xs text-stone-700">{entry.reason}</td>
                        <td className="whitespace-nowrap px-5 py-3.5 tabular-nums text-xs text-stone-500">
                          {formatDate(entry.createdAt)}
                        </td>
                      </tr>
                    ))}
                    {data.auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-5 py-10 text-center text-sm text-stone-500">
                          No subscription audit records yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
