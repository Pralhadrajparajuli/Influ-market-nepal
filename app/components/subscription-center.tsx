"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCircle2, Clock3, LockKeyhole } from "lucide-react";
import { z } from "zod";

const subscriptionResponseSchema = z.object({
  subscriptions: z.array(z.object({
    id: z.string(),
    packageName: z.string(),
    amount: z.number(),
    transactionUuid: z.string(),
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
  unlockedProfiles: z.array(z.object({
    creatorProfileId: z.string(),
    username: z.string().nullable(),
    displayName: z.string(),
    contentCategory: z.string().nullable(),
    unlockedAt: z.string(),
    hasAccess: z.boolean(),
  })),
});

const notificationsResponseSchema = z.object({
  unreadCount: z.number(),
  notifications: z.array(z.object({
    id: z.string(),
    type: z.string(),
    title: z.string(),
    message: z.string(),
    readAt: z.string().nullable(),
    createdAt: z.string(),
  })),
});

type SubscriptionResponse = z.infer<typeof subscriptionResponseSchema>;
type NotificationsResponse = z.infer<typeof notificationsResponseSchema>;

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function errorFromResponse(value: unknown, fallback: string) {
  return typeof value === "object" && value !== null && "error" in value && typeof value.error === "string"
    ? value.error
    : fallback;
}

export default function SubscriptionCenter() {
  const [subscriptionData, setSubscriptionData] = useState<SubscriptionResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationsResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      fetch("/api/billing/subscription", { signal: controller.signal, cache: "no-store" }),
      fetch("/api/notifications", { signal: controller.signal, cache: "no-store" }),
    ])
      .then(async ([subscriptionResponse, notificationResponse]) => {
        const [subscriptionResult, notificationResult]: [unknown, unknown] = await Promise.all([
          subscriptionResponse.json(),
          notificationResponse.json(),
        ]);
        if (!subscriptionResponse.ok) {
          throw new Error(errorFromResponse(subscriptionResult, "Billing history could not be loaded."));
        }
        if (!notificationResponse.ok) {
          throw new Error(errorFromResponse(notificationResult, "Notifications could not be loaded."));
        }

        const parsedSubscriptions = subscriptionResponseSchema.safeParse(subscriptionResult);
        const parsedNotifications = notificationsResponseSchema.safeParse(notificationResult);
        if (!parsedSubscriptions.success || !parsedNotifications.success) {
          throw new Error("The subscription center response was invalid.");
        }
        setSubscriptionData(parsedSubscriptions.data);
        setNotifications(parsedNotifications.data);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        console.error("Could not load billing history and notifications.", cause);
        setError(cause instanceof Error ? cause.message : "The subscription center could not be loaded.");
      });

    return () => controller.abort();
  }, []);

  async function markAsRead(notificationId: string) {
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorFromResponse(result, "Notification could not be updated."));

      setNotifications((current) => current
        ? {
            unreadCount: Math.max(0, current.unreadCount - 1),
            notifications: current.notifications.map((notification) =>
              notification.id === notificationId
                ? { ...notification, readAt: new Date().toISOString() }
                : notification,
            ),
          }
        : current);
    } catch (cause) {
      console.error("Could not mark subscription notification as read.", cause);
      setError(cause instanceof Error ? cause.message : "Notification could not be updated.");
    }
  }

  return (
    <section className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,.7fr)]" aria-label="Subscription activity and history">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[9px] font-bold tracking-[1.4px] text-green-800">ACCOUNT HISTORY</p>
            <h2 className="mt-1 font-display text-[22px] font-semibold tracking-[-.7px] text-ink">Billing &amp; unlocked creators</h2>
          </div>
          <Clock3 size={18} className="text-stone-400" aria-hidden="true" />
        </div>

        {subscriptionData ? (
          <>
            <h3 className="mt-5 text-[10px] font-bold text-stone-700">Payments</h3>
            {subscriptionData.payments.length ? (
              <ul className="mt-2 divide-y divide-stone-100">
                {subscriptionData.payments.map((payment) => (
                  <li className="py-3" key={payment.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-ink">
                        {payment.packageName} · {payment.currency} {payment.amount}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-[8px] font-bold ${
                        payment.status === "successful"
                          ? "bg-green-100 text-green-900"
                          : payment.status === "pending"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-stone-100 text-stone-600"
                      }`}>
                        {payment.status === "successful" ? "Verified" : payment.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[9px] text-stone-500">{formatDate(payment.createdAt)}</p>
                    <p className="mt-1 break-all font-mono text-[8px] text-stone-500">Transaction: {payment.transactionUuid}</p>
                    {payment.esewaReferenceId && (
                      <p className="mt-1 break-all font-mono text-[8px] text-stone-500">eSewa reference: {payment.esewaReferenceId}</p>
                    )}
                    {payment.gatewayStatus && payment.gatewayStatus !== "COMPLETE" && (
                      <p className="mt-1 text-[8px] text-stone-500">Gateway status: {payment.gatewayStatus}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 rounded-lg bg-stone-50 px-3 py-3 text-[9px] text-stone-500">No payments yet.</p>
            )}

            <h3 className="mt-5 text-[10px] font-bold text-stone-700">Subscription history</h3>
            {subscriptionData.subscriptions.length ? (
              <ul className="mt-2 divide-y divide-stone-100">
                {subscriptionData.subscriptions.map((subscription) => (
                  <li className="py-3" key={subscription.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-ink">
                        {subscription.packageName} · NPR {subscription.amount}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-[8px] font-bold ${
                        subscription.status === "active"
                          ? "bg-green-100 text-green-900"
                          : "bg-stone-100 text-stone-600"
                      }`}>
                        {subscription.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[8px] text-stone-500">
                      {formatDate(subscription.startsAt)} – {formatDate(subscription.expiresAt)} · {subscription.unlockedProfileCount}/{subscription.profileLimit} new profiles
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 rounded-lg bg-stone-50 px-3 py-3 text-[9px] text-stone-500">Activated packages will appear here.</p>
            )}

            <h3 className="mt-5 text-[10px] font-bold text-stone-700">Saved creator profiles</h3>
            {subscriptionData.unlockedProfiles.length ? (
              <ul className="mt-2 divide-y divide-stone-100">
                {subscriptionData.unlockedProfiles.map((profile) => (
                  <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={profile.creatorProfileId}>
                    <div>
                      <p className="text-[10px] font-semibold text-ink">{profile.displayName}</p>
                      <p className="mt-0.5 text-[8px] text-stone-500">
                        {profile.contentCategory ?? "Saved profile"} · unlocked {formatDate(profile.unlockedAt)}
                      </p>
                    </div>
                    {profile.hasAccess && profile.username ? (
                      <Link
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-[#14251b] px-3 text-[8px] font-bold text-white"
                        href={`/influencers/${encodeURIComponent(profile.username)}`}
                      >
                        View details <CheckCircle2 size={12} aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[8px] font-semibold text-stone-500">
                        <LockKeyhole size={12} aria-hidden="true" /> Saved · renew to restore
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 rounded-lg bg-stone-50 px-3 py-3 text-[9px] text-stone-500">Unlocked profiles will remain saved here after access expires.</p>
            )}
          </>
        ) : !error ? (
          <p className="mt-5 text-[9px] text-stone-500" role="status">Loading billing history…</p>
        ) : null}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[9px] font-bold tracking-[1.4px] text-green-800">IN-APP &amp; EMAIL UPDATES</p>
            <h2 className="mt-1 font-display text-[22px] font-semibold tracking-[-.7px] text-ink">Notifications</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2f6ec] px-2.5 py-1 text-[8px] font-bold text-green-900">
            <Bell size={11} aria-hidden="true" /> {notifications?.unreadCount ?? 0} unread
          </span>
        </div>
        {notifications ? (
          notifications.notifications.length ? (
            <ul className="mt-4 space-y-2">
              {notifications.notifications.map((notification) => (
                <li className={`rounded-lg border p-3 ${notification.readAt ? "border-stone-100 bg-stone-50" : "border-green-100 bg-green-50/60"}`} key={notification.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[9px] font-bold text-ink">{notification.title}</h3>
                      <p className="mt-1 text-[9px] leading-4 text-stone-600">{notification.message}</p>
                      <p className="mt-1 text-[8px] text-stone-400">{formatDate(notification.createdAt)}</p>
                    </div>
                    {!notification.readAt && (
                      <button
                        className="shrink-0 text-[8px] font-bold text-green-900 underline underline-offset-2"
                        type="button"
                        onClick={() => void markAsRead(notification.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-lg bg-stone-50 px-3 py-4 text-[9px] text-stone-500">Payment and expiry updates will appear here.</p>
          )
        ) : !error ? (
          <p className="mt-4 text-[9px] text-stone-500" role="status">Loading notifications…</p>
        ) : null}
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[9px] text-red-800 lg:col-span-2" role="alert">{error}</p>}
    </section>
  );
}
