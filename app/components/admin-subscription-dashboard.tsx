"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, ShieldCheck } from "lucide-react";
import { z } from "zod";
import SignOutButton from "./sign-out-button";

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
    transactionUuid: z.string(),
    productCode: z.string(),
    status: z.string(),
    gatewayStatus: z.string().nullable(),
    esewaReferenceId: z.string().nullable(),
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

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function statusClass(status: string) {
  if (status === "successful" || status === "active") return "bg-green-100 text-green-900";
  if (status === "pending" || status === "unverified") return "bg-amber-100 text-amber-900";
  return "bg-stone-100 text-stone-700";
}

export default function AdminSubscriptionDashboard() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reasons, setReasons] = useState<Record<string, string>>({});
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

  async function cancelSubscription(subscriptionId: string) {
    const reason = reasons[subscriptionId]?.trim() ?? "";
    if (reason.length < 5) {
      setError("Enter an audit reason of at least five characters before cancelling.");
      return;
    }
    if (!window.confirm("Cancel this active subscription? This immediately removes detailed profile access.")) return;

    setBusySubscriptionId(subscriptionId);
    setError("");
    try {
      const response = await fetch("/api/admin/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", subscriptionId, reason }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "Subscription could not be cancelled.";
        throw new Error(message);
      }
      await loadData();
    } catch (cause) {
      console.error("Could not cancel subscription from admin dashboard.", cause);
      setError(cause instanceof Error ? cause.message : "Subscription could not be cancelled.");
    } finally {
      setBusySubscriptionId(null);
    }
  }

  return (
    <main className="min-h-svh bg-[#f5f7f2] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-[1200px]">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 text-white sm:p-7">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.4px] text-lime">
              <ShieldCheck size={13} aria-hidden="true" /> ADMIN ONLY
            </p>
            <h1 className="mt-3 font-display text-[28px] font-semibold tracking-[-1px]">Subscription administration</h1>
            <p className="mt-1 text-[10px] text-white/65">Payments activate access only after eSewa verification. Admin actions are audited.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-white/20 px-3 text-[9px] font-bold text-white disabled:opacity-60"
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
            >
              <RefreshCw size={13} aria-hidden="true" /> Refresh
            </button>
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-md bg-lime px-3 text-[9px] font-bold text-[#14231a]" href="/admin">
              <ArrowLeft size={13} aria-hidden="true" /> Admin dashboard
            </Link>
            <SignOutButton />
          </div>
        </header>

        {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[10px] text-red-800" role="alert">{error}</p>}
        {loading && !data ? (
          <p className="mt-5 rounded-lg border border-stone-200 bg-white p-5 text-[10px] text-stone-500" role="status">Loading administration data…</p>
        ) : data ? (
          <>
            <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Subscription packages">
              {data.packages.map((plan) => (
                <article className="rounded-xl border border-stone-200 bg-white p-4" key={plan.id}>
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-[16px] font-semibold text-ink">{plan.name}</h2>
                    {plan.popular && <span className="text-[8px] font-bold tracking-wide text-green-800">MOST POPULAR</span>}
                  </div>
                  <p className="mt-2 text-[10px] text-stone-600">NPR {plan.amount} · {plan.durationDays} days · {plan.profileLimit} additional unlocks</p>
                </article>
              ))}
            </section>

            <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">Advertisers ({data.advertisers.length})</h2>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {data.advertisers.map((advertiser) => (
                  <article className="rounded-lg border border-stone-100 bg-stone-50 p-3" key={advertiser.brandProfileId}>
                    <p className="text-[10px] font-bold text-ink">{advertiser.companyName}</p>
                    <p className="mt-1 text-[9px] text-stone-600">{advertiser.email}</p>
                    <p className="mt-1 break-all font-mono text-[8px] text-stone-400">Account {advertiser.userId}</p>
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">Subscriptions ({data.subscriptions.length})</h2>
              <div className="mt-3 space-y-3">
                {data.subscriptions.map((subscription) => (
                  <article className="rounded-lg border border-stone-100 p-4" key={subscription.id}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold text-ink">{subscription.companyName} · {subscription.packageName}</p>
                        <p className="mt-1 text-[9px] text-stone-600">{subscription.advertiserEmail} · NPR {subscription.amount}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[8px] font-bold ${statusClass(subscription.isExpired && subscription.status === "active" ? "expired" : subscription.status)}`}>
                        {subscription.isExpired && subscription.status === "active" ? "expired by date" : subscription.status}
                      </span>
                    </div>
                    <p className="mt-2 text-[8px] text-stone-500">
                      Starts {formatDate(subscription.startsAt)} · Expires {formatDate(subscription.expiresAt)} · {subscription.unlockedProfileCount}/{subscription.profileLimit} new profiles
                    </p>
                    <p className="mt-1 break-all font-mono text-[8px] text-stone-500">Transaction {subscription.transactionUuid}</p>
                    {subscription.status === "active" && !subscription.isExpired && (
                      <div className="mt-3 flex flex-wrap items-end gap-2">
                        <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[8px] font-bold text-stone-600">
                          Audit reason
                          <input
                            className="min-h-9 rounded-md border border-stone-200 px-2 text-[9px] font-normal"
                            value={reasons[subscription.id] ?? ""}
                            onChange={(event) => setReasons((current) => ({ ...current, [subscription.id]: event.target.value }))}
                            placeholder="Reason for cancellation"
                          />
                        </label>
                        <button
                          className="min-h-9 rounded-md border border-red-200 px-3 text-[8px] font-bold text-red-800 disabled:opacity-60"
                          type="button"
                          onClick={() => void cancelSubscription(subscription.id)}
                          disabled={busySubscriptionId !== null}
                        >
                          {busySubscriptionId === subscription.id ? "Cancelling…" : "Cancel access"}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">Payments ({data.payments.length})</h2>
              <div className="mt-3 space-y-2">
                {data.payments.map((payment) => (
                  <article className="rounded-lg border border-stone-100 p-3" key={payment.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[9px] font-bold text-ink">{payment.companyName} · {payment.packageName} · {payment.currency} {payment.amount}</p>
                      <span className={`rounded-full px-2.5 py-1 text-[8px] font-bold ${statusClass(payment.status)}`}>{payment.status}</span>
                    </div>
                    <p className="mt-1 text-[8px] text-stone-500">{payment.advertiserEmail} · {formatDate(payment.createdAt)} · eSewa {payment.gatewayStatus ?? "not verified"}</p>
                    <p className="mt-1 break-all font-mono text-[8px] text-stone-500">Transaction {payment.transactionUuid} · Product {payment.productCode}</p>
                    {payment.esewaReferenceId && <p className="mt-1 break-all font-mono text-[8px] text-stone-500">Reference {payment.esewaReferenceId}</p>}
                    {payment.failureReason && <p className="mt-1 text-[8px] text-red-700">{payment.failureReason}</p>}
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">Unlocked influencer profiles ({data.unlockedProfiles.length})</h2>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {data.unlockedProfiles.map((unlock) => (
                  <article className="rounded-lg border border-stone-100 bg-stone-50 p-3" key={`${unlock.brandProfileId}-${unlock.creatorProfileId}`}>
                    <p className="text-[9px] font-bold text-ink">{unlock.companyName} → {unlock.creatorName} (@{unlock.creatorUsername})</p>
                    <p className="mt-1 text-[8px] text-stone-500">{unlock.advertiserEmail} · {formatDate(unlock.unlockedAt)}</p>
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">Admin audit history ({data.auditLogs.length})</h2>
              <ul className="mt-3 space-y-2">
                {data.auditLogs.map((entry) => (
                  <li className="rounded-lg border border-stone-100 p-3" key={entry.id}>
                    <p className="text-[9px] font-bold text-ink">{entry.action} · {entry.actorEmail} · {formatDate(entry.createdAt)}</p>
                    <p className="mt-1 text-[8px] text-stone-600">{entry.reason}</p>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
