"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  if (type === "new_message") return <MessageSquareText size={16} aria-hidden="true" />;
  if (type === "payment_success" || type === "payment_failed") return <CreditCard size={16} aria-hidden="true" />;
  return <Bell size={16} aria-hidden="true" />;
}

export default function NotificationsCenter() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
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

  const visibleNotifications = useMemo(
    () => (filter === "unread" ? notifications.filter((item) => !item.readAt) : notifications),
    [filter, notifications],
  );

  return (
    <section
      className="overflow-hidden rounded-2xl border border-[#dfe6d5] bg-white shadow-[0_4px_18px_rgba(20,35,26,0.04)]"
      aria-labelledby="notifications-title"
    >
      <h2 id="notifications-title" className="sr-only">Notification history</h2>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf1e7] bg-[#fafcf8] px-5 py-3.5 sm:px-6">
        <div className="inline-flex rounded-xl bg-[#e9efe1] p-1" role="tablist" aria-label="Filter notifications">
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            onClick={() => setFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === "all" ? "bg-[#14231a] text-white shadow-2xs" : "text-stone-600 hover:text-ink"
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "unread"}
            onClick={() => setFilter("unread")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === "unread" ? "bg-[#14231a] text-white shadow-2xs" : "text-stone-600 hover:text-ink"
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <button
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d5dec9] bg-white px-3.5 text-xs font-semibold text-[#14231a] transition hover:border-[#14231a] hover:bg-[#14231a] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          type="button"
          disabled={unreadCount === 0 || isMarkingAll}
          onClick={() => void markAsRead()}
        >
          <CheckCheck size={14} aria-hidden="true" />
          {isMarkingAll ? "Marking..." : "Mark all as read"}
        </button>
      </div>

      {error && (
        <p className="border-b border-red-200 bg-red-50 px-5 py-3 text-[13px] text-red-800" role="alert">
          {error}
        </p>
      )}

      {isLoading ? (
        <p className="px-5 py-12 text-center text-sm text-stone-500" role="status">
          Loading notifications...
        </p>
      ) : visibleNotifications.length ? (
        <ul className="divide-y divide-[#edf1e7]">
          {visibleNotifications.map((notification) => {
            const isUnread = !notification.readAt;
            return (
              <li
                key={notification.id}
                className={`flex flex-col gap-3 px-5 py-4 transition sm:flex-row sm:items-start sm:justify-between sm:px-6 ${
                  isUnread ? "bg-[#f5faed]/80" : "bg-white hover:bg-[#fafcf8]"
                }`}
              >
                <div className="flex min-w-0 gap-3.5">
                  <span
                    className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border ${
                      isUnread
                        ? "border-[#cddab8] bg-[#e9f2db] text-[#14231a]"
                        : "border-[#e5ecd9] bg-[#fafcf8] text-stone-500"
                    }`}
                  >
                    <NotificationIcon type={notification.type} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {isUnread && (
                        <span className="size-2 rounded-full bg-[#14231a]" aria-hidden="true" />
                      )}
                      <h3 className="text-[13.5px] font-semibold text-ink">{notification.title}</h3>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          notification.type === "new_message"
                            ? "bg-[#edf4df] text-[#14231a]"
                            : notification.type === "payment_failed"
                              ? "bg-red-50 text-red-700"
                              : notification.type === "payment_success"
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {notificationKind(notification.type)}
                      </span>
                    </div>
                    <p className="mt-1 max-w-[740px] text-[13px] leading-5 text-stone-600">
                      {notification.message}
                    </p>
                    <time className="mt-1.5 block text-xs tabular-nums text-stone-400" dateTime={notification.createdAt}>
                      {formatDate(notification.createdAt)}
                    </time>
                  </div>
                </div>

                {notification.readAt ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-500 sm:self-center">
                    <Check size={13} aria-hidden="true" /> Read
                  </span>
                ) : (
                  <button
                    className="inline-flex h-8 shrink-0 items-center self-start rounded-lg border border-[#d5dec9] bg-white px-3 text-xs font-semibold text-[#14231a] transition hover:border-[#14231a] hover:bg-[#14231a] hover:text-white disabled:opacity-50 sm:self-center"
                    type="button"
                    disabled={markingId === notification.id || isMarkingAll}
                    onClick={() => void markAsRead(notification.id)}
                  >
                    {markingId === notification.id ? "Updating..." : "Mark as read"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="px-5 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#edf4df] text-[#14231a]">
            <Bell size={22} aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink">
            {filter === "unread" ? "No unread notifications" : "You’re all caught up"}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {filter === "unread"
              ? "Switch to All to review past payment, plan, and message alerts."
              : "Account notifications will appear here when there is new activity."}
          </p>
        </div>
      )}

      {hasMore && (
        <div className="border-t border-[#edf1e7] bg-[#fafcf8] px-5 py-3.5 text-center">
          <button
            className="inline-flex h-9 items-center rounded-xl border border-[#d5dec9] bg-white px-4 text-xs font-semibold text-[#14231a] transition hover:border-[#14231a] hover:bg-[#14231a] hover:text-white disabled:opacity-50"
            type="button"
            disabled={isLoadingMore}
            onClick={() => void loadMore()}
          >
            {isLoadingMore ? "Loading..." : "Load older notifications"}
          </button>
        </div>
      )}
    </section>
  );
}
