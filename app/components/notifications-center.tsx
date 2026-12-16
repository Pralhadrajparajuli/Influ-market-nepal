"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  CreditCard,
  MessageSquareText,
} from "lucide-react";
import { z } from "zod";

const notificationsResponseSchema = z.object({
  unreadCount: z.number(),
  hasMore: z.boolean(),
  notifications: z.array(z.object({
    id: z.string(),
    type: z.string(),
    title: z.string(),
    message: z.string(),
    readAt: z.string().nullable(),
    createdAt: z.string(),
  })),
});

type NotificationItem = z.infer<typeof notificationsResponseSchema>["notifications"][number];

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

function notificationKind(type: string) {
  if (type === "new_message") return "Message";
  if (type === "payment_success" || type === "payment_failed") return "Payment";
  if (type.startsWith("subscription_")) return "Subscription";
  return "Account";
}

function NotificationIcon({ type }: { type: string }) {
  if (type === "new_message") return <MessageSquareText size={17} aria-hidden="true" />;
  if (type === "payment_success" || type === "payment_failed") return <CreditCard size={17} aria-hidden="true" />;
  return <Bell size={17} aria-hidden="true" />;
}

export default function NotificationsCenter() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async (offset = 0) => {
    const response = await fetch(`/api/notifications?offset=${offset}`, { cache: "no-store" });
    const result: unknown = await response.json();
    if (!response.ok) {
      throw new Error(errorFromResponse(result, "Notifications could not be loaded."));
    }

    const parsed = notificationsResponseSchema.safeParse(result);
    if (!parsed.success) throw new Error("The notifications response was invalid.");

    setNotifications((current) => {
      if (offset === 0) return parsed.data.notifications;
      const currentIds = new Set(current.map((notification) => notification.id));
      return [...current, ...parsed.data.notifications.filter((notification) => !currentIds.has(notification.id))];
    });
    setUnreadCount(parsed.data.unreadCount);
    setHasMore(parsed.data.hasMore);
  }, []);

  useEffect(() => {
    void loadNotifications()
      .catch((cause: unknown) => {
        console.error("Could not load notifications.", cause);
        setError(cause instanceof Error ? cause.message : "Notifications could not be loaded.");
      })
      .finally(() => setIsLoading(false));
  }, [loadNotifications]);

  async function markAsRead(notificationId?: string) {
    if (notificationId) setMarkingId(notificationId);
    else setIsMarkingAll(true);
    setError("");

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notificationId ? { notificationId } : { markAllAsRead: true }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(errorFromResponse(result, "Notification status could not be updated."));
      }

      const readAt = new Date().toISOString();
      if (notificationId) {
        setNotifications((current) => current.map((notification) =>
          notification.id === notificationId ? { ...notification, readAt } : notification,
        ));
        setUnreadCount((current) => Math.max(0, current - 1));
      } else {
        setNotifications((current) => current.map((notification) => ({ ...notification, readAt })));
        setUnreadCount(0);
      }
      window.dispatchEvent(new Event("influ-market-notifications-updated"));
    } catch (cause) {
      console.error("Could not update notification status.", cause);
      setError(cause instanceof Error ? cause.message : "Notification status could not be updated.");
    } finally {
      setMarkingId(null);
      setIsMarkingAll(false);
    }
  }

  async function loadMore() {
    setIsLoadingMore(true);
    setError("");
    try {
      await loadNotifications(notifications.length);
    } catch (cause) {
      console.error("Could not load more notifications.", cause);
      setError(cause instanceof Error ? cause.message : "More notifications could not be loaded.");
    } finally {
      setIsLoadingMore(false);
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="notifications-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#edf4df] text-green-900">
            <Bell size={19} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[8px] font-bold tracking-[1.3px] text-green-800">INBOX</p>
            <h2 id="notifications-title" className="mt-1 font-display text-[22px] font-semibold tracking-[-.7px] text-ink">
              Notification history
            </h2>
            <p className="mt-1 text-[10px] text-stone-500">Payment, subscription, and message activity for your account.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-[#f2f6ec] px-3 py-1.5 text-[8px] font-bold text-green-900" aria-live="polite">
            {unreadCount} unread
          </span>
          <button
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-stone-200 px-3 text-[8px] font-bold text-stone-600 transition hover:border-green-800 hover:text-green-900 disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            disabled={unreadCount === 0 || isMarkingAll}
            onClick={() => void markAsRead()}
          >
            <CheckCheck size={13} aria-hidden="true" />
            {isMarkingAll ? "Marking…" : "Mark all as read"}
          </button>
        </div>
      </div>

      {error && <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[9px] text-red-800" role="alert">{error}</p>}

      {isLoading ? (
        <p className="mt-5 rounded-xl bg-stone-50 px-4 py-10 text-center text-[10px] text-stone-500" role="status">
          Loading notifications…
        </p>
      ) : notifications.length ? (
        <ul className="mt-6 divide-y divide-stone-100">
          {notifications.map((notification) => (
            <li
              className={`flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-start sm:justify-between ${
                notification.readAt ? "" : "rounded-xl bg-[#f8faf5] px-3 sm:px-4"
              }`}
              key={notification.id}
            >
              <div className="flex min-w-0 gap-3">
                <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${
                  notification.readAt ? "bg-stone-100 text-stone-500" : "bg-[#e6efd9] text-green-900"
                }`}>
                  <NotificationIcon type={notification.type} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[10px] font-bold text-ink">{notification.title}</h3>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[7px] font-bold uppercase tracking-[.7px] text-stone-500 ring-1 ring-stone-200">
                      {notificationKind(notification.type)}
                    </span>
                    {!notification.readAt && (
                      <span className="rounded-full bg-[#e6efd9] px-2 py-0.5 text-[7px] font-bold text-green-900">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="mt-1 max-w-[760px] text-[9px] leading-5 text-stone-600">{notification.message}</p>
                  <time className="mt-1 block text-[8px] text-stone-400" dateTime={notification.createdAt}>
                    {formatDate(notification.createdAt)}
                  </time>
                </div>
              </div>
              {notification.readAt ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-[8px] font-semibold text-stone-400">
                  <Check size={12} aria-hidden="true" /> Read
                </span>
              ) : (
                <button
                  className="min-h-8 shrink-0 self-start rounded-md px-2 text-[8px] font-bold text-green-900 underline underline-offset-2 hover:text-green-700 disabled:opacity-50 sm:self-center"
                  type="button"
                  disabled={markingId === notification.id || isMarkingAll}
                  onClick={() => void markAsRead(notification.id)}
                >
                  {markingId === notification.id ? "Updating…" : "Mark as read"}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 rounded-xl border border-dashed border-stone-200 bg-stone-50 px-4 py-12 text-center">
          <Bell size={20} className="mx-auto text-stone-300" aria-hidden="true" />
          <p className="mt-3 text-[10px] font-semibold text-stone-600">You’re all caught up</p>
          <p className="mt-1 text-[9px] text-stone-500">System notifications will appear here when there is new account activity.</p>
        </div>
      )}

      {hasMore && (
        <div className="mt-5 border-t border-stone-100 pt-4 text-center">
          <button
            className="min-h-9 rounded-lg border border-stone-200 px-4 text-[9px] font-bold text-stone-600 hover:border-green-800 hover:text-green-900 disabled:opacity-50"
            type="button"
            disabled={isLoadingMore}
            onClick={() => void loadMore()}
          >
            {isLoadingMore ? "Loading…" : "Load older notifications"}
          </button>
        </div>
      )}
    </section>
  );
}
