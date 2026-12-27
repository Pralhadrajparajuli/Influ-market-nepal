"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Mail,
  RefreshCw,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { z } from "zod";

const socialAccountSchema = z.object({
  creatorProfileId: z.string(),
  platform: z.string(),
  handle: z.string(),
  profileUrl: z.string(),
  isVisible: z.boolean(),
});

const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  role: z.enum(["ADMIN", "USER"]),
  accountType: z.enum(["INFLUENCER", "ADVERTISER"]),
  status: z.enum(["active", "suspended"]),
  createdAt: z.string(),
  creatorProfileId: z.string().nullable(),
  creatorUsername: z.string().nullable(),
  creatorName: z.string().nullable(),
  creatorLocation: z.string().nullable(),
  creatorCategory: z.string().nullable(),
  creatorBio: z.string().nullable(),
  creatorPublic: z.boolean().nullable(),
  advertiserProfileId: z.string().nullable(),
  companyName: z.string().nullable(),
  advertiserLocation: z.string().nullable(),
  industry: z.string().nullable(),
  socialAccounts: z.array(socialAccountSchema),
});

const activitySchema = z.object({
  id: z.string(),
  actorEmail: z.string(),
  targetUserEmail: z.string().nullable(),
  action: z.string(),
  details: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});

const usersResponseSchema = z.object({
  users: z.array(userSchema),
  activity: z.array(activitySchema),
  hasMore: z.boolean(),
  nextOffset: z.number(),
});

const packageSchema = z.object({
  id: z.string(),
  name: z.string(),
  amount: z.number(),
  durationDays: z.number(),
  profileLimit: z.number(),
  popular: z.boolean(),
  enabled: z.boolean(),
});

const overviewSchema = z.object({
  metrics: z.object({
    users: z.number(),
    influencers: z.number(),
    advertisers: z.number(),
    admins: z.number(),
    suspendedUsers: z.number(),
    activeSubscriptions: z.number(),
    expiredSubscriptions: z.number(),
    successfulPayments: z.number(),
    totalRevenue: z.number(),
    unlockedProfiles: z.number(),
    queuedEmails: z.number(),
  }),
  packages: z.array(packageSchema),
  categoryReport: z.array(z.object({ name: z.string(), count: z.number() })),
  locationReport: z.array(z.object({ name: z.string(), count: z.number() })),
});

const notificationsResponseSchema = z.object({
  notifications: z.array(z.object({
    id: z.string(),
    userId: z.string(),
    userEmail: z.string(),
    eventKey: z.string(),
    type: z.string(),
    title: z.string(),
    message: z.string(),
    readAt: z.string().nullable(),
    emailStatus: z.string(),
    emailAttempts: z.number(),
    emailLastError: z.string().nullable(),
    createdAt: z.string(),
  })),
});

const settingsSchema = z.object({ registrationsEnabled: z.boolean() });

type AdminUser = z.infer<typeof userSchema>;
type Overview = z.infer<typeof overviewSchema>;
type AdminNotification = z.infer<typeof notificationsResponseSchema>["notifications"][number];
type PackageValues = Pick<Overview["packages"][number], "amount" | "durationDays" | "profileLimit">;
type AdminTab = "overview" | "users" | "packages" | "emails" | "activity";
type UserFilter = "all" | "INFLUENCER" | "ADVERTISER" | "suspended";

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const result: unknown = await response.json();
  if (!response.ok) {
    const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
      ? result.error
      : "The admin request failed.";
    throw new Error(message);
  }
  return result;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatAction(action: string) {
  const text = action.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatDetailEntries(details: Record<string, unknown>) {
  return Object.entries(details).map(([key, value]) => ({
    key: key.replace(/([A-Z])/g, " $1").toLowerCase(),
    value: typeof value === "string" || typeof value === "number" || typeof value === "boolean"
      ? String(value)
      : JSON.stringify(value),
  }));
}

function emailStatusBadge(status: string) {
  if (status === "sent") return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80";
  if (status === "failed") return "bg-red-50 text-red-700 ring-1 ring-red-200/80";
  return "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80";
}

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [activities, setActivities] = useState<z.infer<typeof activitySchema>[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [registrationsEnabled, setRegistrationsEnabled] = useState(true);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [nextUserOffset, setNextUserOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [userFilter, setUserFilter] = useState<UserFilter>("all");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [pendingStatusChange, setPendingStatusChange] = useState<{ account: AdminUser; nextStatus: "active" | "suspended" } | null>(null);
  const [error, setError] = useState("");
  const [successNotice, setSuccessNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [packageDrafts, setPackageDrafts] = useState<Record<string, PackageValues>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [overviewRaw, usersRaw, notificationsRaw, settingsRaw] = await Promise.all([
        fetchJson("/api/admin/overview"),
        fetchJson("/api/admin/users"),
        fetchJson("/api/admin/notifications"),
        fetchJson("/api/admin/settings"),
      ]);
      const overviewData = overviewSchema.safeParse(overviewRaw);
      const usersData = usersResponseSchema.safeParse(usersRaw);
      const notificationsData = notificationsResponseSchema.safeParse(notificationsRaw);
      const settingsData = settingsSchema.safeParse(settingsRaw);
      if (!overviewData.success || !usersData.success || !notificationsData.success || !settingsData.success) {
        throw new Error("The administration API returned invalid data.");
      }
      setOverview(overviewData.data);
      setPackageDrafts(Object.fromEntries(overviewData.data.packages.map((plan) => [
        plan.id,
        { amount: plan.amount, durationDays: plan.durationDays, profileLimit: plan.profileLimit },
      ])));
      setUsers(usersData.data.users);
      setActivities(usersData.data.activity);
      setHasMoreUsers(usersData.data.hasMore);
      setNextUserOffset(usersData.data.nextOffset);
      setNotifications(notificationsData.data.notifications);
      setRegistrationsEnabled(settingsData.data.registrationsEnabled);
    } catch (cause) {
      console.error("Could not load platform administration data.", cause);
      setError(cause instanceof Error ? cause.message : "The admin dashboard could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function loadMoreUsers() {
    setLoadingMoreUsers(true);
    setError("");
    try {
      const usersRaw = await fetchJson(`/api/admin/users?offset=${nextUserOffset}`);
      const usersData = usersResponseSchema.safeParse(usersRaw);
      if (!usersData.success) throw new Error("The user list response was invalid.");
      setUsers((current) => [...current, ...usersData.data.users]);
      setHasMoreUsers(usersData.data.hasMore);
      setNextUserOffset(usersData.data.nextOffset);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "More user accounts could not be loaded.");
    } finally {
      setLoadingMoreUsers(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return users.filter((account) => {
      if (userFilter === "suspended" && account.status !== "suspended") return false;
      if ((userFilter === "INFLUENCER" || userFilter === "ADVERTISER") && account.accountType !== userFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return [
        account.name,
        account.email,
        account.creatorUsername ?? "",
        account.companyName ?? "",
        account.creatorLocation ?? "",
        account.advertiserLocation ?? "",
      ].some((value) => value.toLowerCase().includes(normalizedQuery));
    });
  }, [query, userFilter, users]);

  async function confirmUserStatusChange() {
    if (!pendingStatusChange) return;
    const { account, nextStatus } = pendingStatusChange;
    setBusyAction(account.id);
    setError("");
    setSuccessNotice("");
    try {
      await fetchJson("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_status", userId: account.id, status: nextStatus }),
      });
      setPendingStatusChange(null);
      setSuccessNotice(
        `${account.email} has been ${nextStatus === "suspended" ? "suspended" : "reactivated"}.`,
      );
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The account status could not be updated.");
    } finally {
      setBusyAction(null);
    }
  }

  async function updatePackage(packageId: string, enabled: boolean) {
    setBusyAction(`package:${packageId}`);
    setError("");
    setSuccessNotice("");
    try {
      await fetchJson("/api/admin/packages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_enabled", packageId, enabled }),
      });
      setSuccessNotice(`Package ${enabled ? "enabled" : "disabled"} for new checkouts.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The package availability could not be changed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function savePackageValues(packageId: string) {
    const values = packageDrafts[packageId];
    if (!values) return;
    if (
      !Number.isInteger(values.amount) ||
      values.amount < 1 ||
      values.amount > 1_000_000 ||
      !Number.isInteger(values.durationDays) ||
      values.durationDays < 1 ||
      values.durationDays > 3_650 ||
      !Number.isInteger(values.profileLimit) ||
      values.profileLimit < 1 ||
      values.profileLimit > 10_000
    ) {
      setError("Enter valid whole numbers for package price, duration, and profile limit.");
      return;
    }
    setBusyAction(`package-values:${packageId}`);
    setError("");
    setSuccessNotice("");
    try {
      await fetchJson("/api/admin/packages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_values", packageId, ...values }),
      });
      setSuccessNotice("Package pricing and limits updated for future checkouts.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The package settings could not be updated.");
    } finally {
      setBusyAction(null);
    }
  }

  function updatePackageDraft(packageId: string, field: keyof PackageValues, value: number) {
    const plan = overview?.packages.find((item) => item.id === packageId);
    if (!plan) return;
    setPackageDrafts((current) => ({
      ...current,
      [packageId]: {
        amount: current[packageId]?.amount ?? plan.amount,
        durationDays: current[packageId]?.durationDays ?? plan.durationDays,
        profileLimit: current[packageId]?.profileLimit ?? plan.profileLimit,
        [field]: value,
      },
    }));
  }

  async function updateRegistrationSetting(enabled: boolean) {
    setBusyAction("settings");
    setError("");
    setSuccessNotice("");
    try {
      await fetchJson("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationsEnabled: enabled }),
      });
      setRegistrationsEnabled(enabled);
      setSuccessNotice(`Public registration ${enabled ? "enabled" : "paused"}.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The platform setting could not be updated.");
    } finally {
      setBusyAction(null);
    }
  }

  async function retryNotification(notificationId: string) {
    setBusyAction(notificationId);
    setError("");
    setSuccessNotice("");
    try {
      await fetchJson("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_email", notificationId }),
      });
      setSuccessNotice("Email retry queued.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The notification email could not be queued.");
    } finally {
      setBusyAction(null);
    }
  }

  const failedEmailCount = useMemo(
    () => notifications.filter((item) => item.emailStatus === "failed").length,
    [notifications],
  );

  const tabs: Array<{ id: AdminTab; label: string; count?: number }> = [
    { id: "overview", label: "Overview" },
    { id: "users", label: "Users", count: overview?.metrics.users },
    { id: "packages", label: "Packages & settings" },
    { id: "emails", label: "Email delivery", count: failedEmailCount > 0 ? failedEmailCount : undefined },
    { id: "activity", label: "Activity log", count: activities.length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
            Platform administration
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Manage user accounts, subscription packages, email delivery, and audit trails.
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
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#14231a] px-3.5 text-[13px] font-medium text-white transition hover:bg-[#1e3528]"
            href="/admin/subscriptions"
          >
            Subscriptions &amp; billing
            <ArrowUpRight size={14} aria-hidden="true" />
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

      {loading && !overview ? (
        <div className="rounded-xl border border-stone-200 bg-white px-6 py-12 text-center text-sm text-stone-500" role="status">
          Loading administration data...
        </div>
      ) : overview ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Platform analytics">
            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Total accounts</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
                {overview.metrics.users.toLocaleString()}
              </p>
              <p className="mt-1.5 text-xs tabular-nums text-stone-500">
                {overview.metrics.influencers} influencers · {overview.metrics.advertisers} advertisers
              </p>
            </article>

            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Gross revenue</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
                NPR {overview.metrics.totalRevenue.toLocaleString("en-NP")}
              </p>
              <p className="mt-1.5 text-xs tabular-nums text-stone-500">
                {overview.metrics.successfulPayments} verified eSewa payments
              </p>
            </article>

            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Active subscriptions</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
                {overview.metrics.activeSubscriptions.toLocaleString()}
              </p>
              <p className="mt-1.5 text-xs tabular-nums text-stone-500">
                {overview.metrics.expiredSubscriptions} expired
              </p>
            </article>

            <article className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <p className="text-xs font-medium text-stone-500">Unique unlocks</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
                {overview.metrics.unlockedProfiles.toLocaleString()}
              </p>
              <p className="mt-1.5 text-xs tabular-nums text-stone-500">
                {overview.metrics.suspendedUsers} suspended · {overview.metrics.queuedEmails} email retries
              </p>
            </article>
          </section>

          <div className="border-b border-stone-200">
            <nav className="-mb-px flex gap-2 overflow-x-auto" aria-label="Admin sections" role="tablist">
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
                        tab.id === "emails" && failedEmailCount > 0
                          ? "bg-red-100 text-red-800"
                          : isSelected
                            ? "bg-stone-200 text-ink"
                            : "bg-stone-100 text-stone-600"
                      }`}>
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {activeTab === "overview" && (
            <div className="grid gap-6 lg:grid-cols-2">
              {[
                { title: "Creator categories", rows: overview.categoryReport },
                { title: "Creator locations", rows: overview.locationReport },
              ].map(({ title, rows }) => {
                const maxCount = rows[0]?.count ?? 1;
                return (
                  <section
                    key={title}
                    className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]"
                  >
                    <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
                    {rows.length > 0 ? (
                      <ul className="mt-4 space-y-3">
                        {rows.slice(0, 10).map((row) => (
                          <li key={row.name} className="space-y-1">
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="font-medium text-ink">{row.name}</span>
                              <span className="tabular-nums text-xs text-stone-500">{row.count}</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                              <div
                                className="h-full rounded-full bg-[#14231a]"
                                style={{ width: `${Math.max(8, Math.round((row.count / maxCount) * 100))}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-4 text-[13px] text-stone-500">No public creator profiles yet.</p>
                    )}
                  </section>
                );
              })}

              <section className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-base font-semibold text-ink">System controls &amp; plans</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("packages")}
                    className="text-xs font-medium text-[#14231a] underline underline-offset-4 hover:opacity-80"
                  >
                    Edit settings
                  </button>
                </div>
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between rounded-lg border border-stone-200/80 bg-[#fafaf8] px-4 py-3 text-[13px]">
                    <span className="font-medium text-ink">Public registration</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      registrationsEnabled
                        ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80"
                        : "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80"
                    }`}>
                      {registrationsEnabled ? "Open" : "Paused"}
                    </span>
                  </div>
                  <div className="divide-y divide-stone-100 rounded-lg border border-stone-200/80">
                    {overview.packages.map((plan) => (
                      <div key={plan.id} className="flex items-center justify-between px-4 py-2.5 text-[13px]">
                        <div>
                          <span className="font-medium text-ink">{plan.name}</span>
                          <span className="ml-2 text-xs text-stone-500">
                            {plan.durationDays}d · {plan.profileLimit} unlocks
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-medium tabular-nums text-ink">NPR {plan.amount}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            plan.enabled ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-600"
                          }`}>
                            {plan.enabled ? "Active" : "Disabled"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-base font-semibold text-ink">Recent admin activity</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("activity")}
                    className="text-xs font-medium text-[#14231a] underline underline-offset-4 hover:opacity-80"
                  >
                    View all
                  </button>
                </div>
                {activities.length > 0 ? (
                  <ul className="mt-4 divide-y divide-stone-100">
                    {activities.slice(0, 5).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{formatAction(entry.action)}</p>
                          <p className="truncate text-xs text-stone-500">
                            {entry.actorEmail}{entry.targetUserEmail ? ` → ${entry.targetUserEmail}` : ""}
                          </p>
                        </div>
                        <time className="shrink-0 text-xs tabular-nums text-stone-400" dateTime={entry.createdAt}>
                          {formatDate(entry.createdAt)}
                        </time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-[13px] text-stone-500">No administrative actions recorded yet.</p>
                )}
              </section>
            </div>
          )}

          {activeTab === "users" && (
            <section className="space-y-4">
              {pendingStatusChange && (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-950"
                  role="alertdialog"
                  aria-label="Confirm account status change"
                >
                  <div>
                    <p className="font-semibold">
                      {pendingStatusChange.nextStatus === "suspended" ? "Suspend" : "Reactivate"}{" "}
                      {pendingStatusChange.account.email}?
                    </p>
                    <p className="text-xs text-amber-800">
                      {pendingStatusChange.nextStatus === "suspended"
                        ? "This immediately revokes active sessions and prevents sign-in."
                        : "This restores sign-in access for the account."}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void confirmUserStatusChange()}
                      className={`h-8 rounded-lg px-3 text-xs font-medium text-white transition disabled:opacity-60 ${
                        pendingStatusChange.nextStatus === "suspended"
                          ? "bg-red-600 hover:bg-red-700"
                          : "bg-[#14231a] hover:bg-[#1e3528]"
                      }`}
                    >
                      {busyAction === pendingStatusChange.account.id ? "Saving..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setPendingStatusChange(null)}
                      className="h-8 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 hover:bg-stone-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([
                      ["all", "All"],
                      ["INFLUENCER", "Influencers"],
                      ["ADVERTISER", "Advertisers"],
                      ["suspended", "Suspended"],
                    ] as const).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setUserFilter(value)}
                        className={`h-8 rounded-lg px-3 text-xs font-medium transition ${
                          userFilter === value
                            ? "bg-[#14231a] text-white"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-ink"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                    <input
                      className="h-9 w-full rounded-lg border border-stone-200 bg-[#fafaf8] pl-9 pr-3 text-[13px] text-ink placeholder:text-stone-400 focus:border-[#14231a] focus:bg-white focus:outline-none"
                      aria-label="Search users"
                      placeholder="Search name, email, username..."
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                        <th className="px-5 py-3">Account</th>
                        <th className="px-3 py-3">Type</th>
                        <th className="px-3 py-3">Profile / Organization</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3">Joined</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-[13px]">
                      {filteredUsers.map((account) => {
                        const isExpanded = expandedUserId === account.id;
                        const hasDetails = Boolean(
                          (account.accountType === "INFLUENCER" && account.creatorProfileId) ||
                          (account.accountType === "ADVERTISER" && account.advertiserProfileId),
                        );

                        return (
                          <Fragment key={account.id}>
                            <tr className="hover:bg-stone-50/70">
                              <td className="px-5 py-3.5">
                                <p className="font-medium text-ink">{account.name}</p>
                                <p className="text-xs text-stone-500">
                                  {account.email} · {account.emailVerified ? "Verified" : "Unverified"}
                                </p>
                              </td>
                              <td className="px-3 py-3.5">
                                <span className="inline-flex rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">
                                  {account.role === "ADMIN" ? "ADMIN" : account.accountType === "ADVERTISER" ? "Advertiser" : "Influencer"}
                                </span>
                              </td>
                              <td className="px-3 py-3.5 text-xs text-stone-600">
                                {account.accountType === "INFLUENCER" && account.creatorProfileId ? (
                                  <div>
                                    <p className="font-medium text-ink">@{account.creatorUsername}</p>
                                    <p className="text-stone-500">
                                      {account.creatorCategory ?? "No category"} · {account.creatorPublic ? "Public" : "Private"}
                                    </p>
                                  </div>
                                ) : account.accountType === "ADVERTISER" && account.advertiserProfileId ? (
                                  <div>
                                    <p className="font-medium text-ink">{account.companyName}</p>
                                    <p className="text-stone-500">{account.industry}</p>
                                  </div>
                                ) : (
                                  <span className="text-stone-400">Profile not completed</span>
                                )}
                              </td>
                              <td className="px-3 py-3.5">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                    account.status === "active"
                                      ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80"
                                      : "bg-red-50 text-red-700 ring-1 ring-red-200/80"
                                  }`}
                                >
                                  {account.status === "active" ? "Active" : "Suspended"}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-3 py-3.5 tabular-nums text-xs text-stone-500">
                                {formatDate(account.createdAt)}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <div className="inline-flex items-center gap-2">
                                  {hasDetails && (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedUserId(isExpanded ? null : account.id)}
                                      className="inline-flex h-8 items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                                    >
                                      Details
                                      {isExpanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
                                    </button>
                                  )}
                                  {account.role === "USER" && (
                                    <button
                                      type="button"
                                      disabled={busyAction !== null}
                                      onClick={() =>
                                        setPendingStatusChange({
                                          account,
                                          nextStatus: account.status === "active" ? "suspended" : "active",
                                        })
                                      }
                                      className={`inline-flex h-8 items-center rounded-md border px-2.5 text-xs font-medium transition disabled:opacity-50 ${
                                        account.status === "active"
                                          ? "border-red-200 bg-white text-red-700 hover:bg-red-50"
                                          : "border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50"
                                      }`}
                                    >
                                      {account.status === "active" ? "Suspend" : "Reactivate"}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                            {isExpanded && hasDetails && (
                              <tr className="bg-[#fafaf8]">
                                <td colSpan={6} className="px-5 py-4">
                                  {account.accountType === "INFLUENCER" && account.creatorProfileId ? (
                                    <div className="space-y-2 text-[13px]">
                                      <p className="font-medium text-ink">
                                        {account.creatorName} (@{account.creatorUsername}) · {account.creatorLocation ?? "Location not set"}
                                      </p>
                                      {account.creatorBio && (
                                        <p className="max-w-[780px] text-xs leading-5 text-stone-600">{account.creatorBio}</p>
                                      )}
                                      {account.socialAccounts.length > 0 && (
                                        <div className="flex flex-wrap gap-2 pt-1">
                                          {account.socialAccounts.map((social) => (
                                            <a
                                              key={`${social.creatorProfileId}-${social.platform}`}
                                              href={social.profileUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-ink hover:border-stone-300"
                                            >
                                              {social.platform}: {social.handle || "Profile"}
                                              {!social.isVisible && <span className="text-stone-400">· hidden</span>}
                                              <ArrowUpRight size={11} aria-hidden="true" />
                                            </a>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <p className="text-[13px] text-stone-600">
                                      <strong className="font-medium text-ink">{account.companyName}</strong> · {account.industry} ·{" "}
                                      {account.advertiserLocation}
                                    </p>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                      {filteredUsers.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-5 py-10 text-center text-sm text-stone-500">
                            No matching user accounts.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {hasMoreUsers && (
                  <div className="border-t border-stone-100 px-5 py-3.5 text-center">
                    <button
                      className="inline-flex h-9 items-center rounded-lg border border-stone-200 bg-white px-4 text-xs font-medium text-ink transition hover:bg-stone-50 disabled:opacity-50"
                      type="button"
                      disabled={loadingMoreUsers}
                      onClick={() => void loadMoreUsers()}
                    >
                      {loadingMoreUsers ? "Loading accounts..." : "Load more accounts"}
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === "packages" && (
            <div className="space-y-6">
              <section className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)] sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Settings size={18} className="mt-0.5 text-stone-400" aria-hidden="true" />
                    <div>
                      <h2 className="font-display text-base font-semibold text-ink">Public registration</h2>
                      <p className="mt-0.5 text-[13px] text-stone-500">
                        When disabled, new email and Google sign-ups cannot be created. Existing accounts are unaffected.
                      </p>
                      <p className="mt-1 text-xs text-stone-400">
                        {overview.metrics.admins} administrator account(s) configured out of band.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={registrationsEnabled}
                    aria-label="Enable public registration"
                    disabled={busyAction !== null}
                    onClick={() => void updateRegistrationSetting(!registrationsEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      registrationsEnabled ? "bg-[#14231a]" : "bg-stone-300"
                    }`}
                  >
                    <span
                      className={`inline-block size-4 transform rounded-full bg-white shadow transition ${
                        registrationsEnabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </section>

              <section className="rounded-xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,18,0.04)] sm:p-6">
                <div className="border-b border-stone-100 pb-4">
                  <h2 className="font-display text-base font-semibold text-ink">Subscription packages</h2>
                  <p className="mt-0.5 text-[13px] text-stone-500">
                    Edits apply to new checkouts. Existing payments and subscriptions retain their purchase-time terms.
                  </p>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-3">
                  {overview.packages.map((plan) => {
                    const draft = packageDrafts[plan.id];
                    const isDirty = Boolean(
                      draft &&
                      (draft.amount !== plan.amount ||
                        draft.durationDays !== plan.durationDays ||
                        draft.profileLimit !== plan.profileLimit),
                    );
                    return (
                      <article
                        key={plan.id}
                        className="flex flex-col rounded-xl border border-stone-200 bg-[#fafaf8] p-5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-base font-semibold text-ink">{plan.name}</h3>
                            {plan.popular && (
                              <span className="text-[11px] font-medium text-stone-500">Marked popular</span>
                            )}
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              plan.enabled
                                ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80"
                                : "bg-stone-200 text-stone-700"
                            }`}
                          >
                            {plan.enabled ? "Enabled" : "Disabled"}
                          </span>
                        </div>

                        <div className="mt-4 space-y-3">
                          <label className="block space-y-1">
                            <span className="block text-xs font-medium text-stone-600">Price (NPR)</span>
                            <input
                              aria-label={`${plan.name} price in NPR`}
                              className="h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-[13px] tabular-nums text-ink focus:border-[#14231a] focus:outline-none"
                              type="number"
                              min={1}
                              max={1_000_000}
                              step={1}
                              value={Number.isNaN(draft?.amount) ? "" : draft?.amount ?? plan.amount}
                              disabled={busyAction !== null}
                              onChange={(event) => updatePackageDraft(plan.id, "amount", event.currentTarget.valueAsNumber)}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="block text-xs font-medium text-stone-600">Duration (days)</span>
                            <input
                              aria-label={`${plan.name} duration in days`}
                              className="h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-[13px] tabular-nums text-ink focus:border-[#14231a] focus:outline-none"
                              type="number"
                              min={1}
                              max={3_650}
                              step={1}
                              value={Number.isNaN(draft?.durationDays) ? "" : draft?.durationDays ?? plan.durationDays}
                              disabled={busyAction !== null}
                              onChange={(event) => updatePackageDraft(plan.id, "durationDays", event.currentTarget.valueAsNumber)}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="block text-xs font-medium text-stone-600">Additional profile unlocks</span>
                            <input
                              aria-label={`${plan.name} additional profile unlock limit`}
                              className="h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-[13px] tabular-nums text-ink focus:border-[#14231a] focus:outline-none"
                              type="number"
                              min={1}
                              max={10_000}
                              step={1}
                              value={Number.isNaN(draft?.profileLimit) ? "" : draft?.profileLimit ?? plan.profileLimit}
                              disabled={busyAction !== null}
                              onChange={(event) => updatePackageDraft(plan.id, "profileLimit", event.currentTarget.valueAsNumber)}
                            />
                          </label>
                        </div>

                        <div className="mt-5 flex flex-col gap-2 pt-2">
                          <button
                            className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-[#14231a] px-3 text-xs font-medium text-white transition hover:bg-[#1e3528] disabled:cursor-not-allowed disabled:opacity-50"
                            type="button"
                            disabled={busyAction !== null || !isDirty}
                            onClick={() => void savePackageValues(plan.id)}
                          >
                            {busyAction === `package-values:${plan.id}` ? "Saving..." : "Save values"}
                          </button>
                          <button
                            className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-ink transition hover:bg-stone-50 disabled:opacity-50"
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void updatePackage(plan.id, !plan.enabled)}
                          >
                            {plan.enabled ? "Disable package" : "Enable package"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeTab === "emails" && (
            <section className="overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <Mail size={17} className="text-stone-400" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-base font-semibold text-ink">Notification email delivery</h2>
                    <p className="text-xs text-stone-500">Latest 250 notification records and Resend delivery statuses.</p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                      <th className="px-5 py-3">Recipient</th>
                      <th className="px-3 py-3">Notification</th>
                      <th className="px-3 py-3">Email status</th>
                      <th className="px-3 py-3">Attempts</th>
                      <th className="px-3 py-3">Created</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-[13px]">
                    {notifications.map((notification) => (
                      <tr key={notification.id} className="hover:bg-stone-50/70">
                        <td className="px-5 py-3.5 text-xs font-medium text-ink">{notification.userEmail}</td>
                        <td className="px-3 py-3.5">
                          <p className="font-medium text-ink">{notification.title}</p>
                          <p className="text-xs text-stone-500">
                            {notification.type} · {notification.readAt ? "read" : "unread"}
                          </p>
                          {notification.emailLastError && (
                            <p className="mt-1 text-xs text-red-700">{notification.emailLastError}</p>
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${emailStatusBadge(notification.emailStatus)}`}>
                            {notification.emailStatus}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 tabular-nums text-xs text-stone-600">
                          {notification.emailAttempts}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 tabular-nums text-xs text-stone-500">
                          {formatDate(notification.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {notification.emailStatus === "failed" ? (
                            <button
                              className="inline-flex h-8 items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => void retryNotification(notification.id)}
                            >
                              {busyAction === notification.id ? "Queueing..." : "Retry email"}
                            </button>
                          ) : (
                            <span className="text-xs text-stone-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {notifications.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-sm text-stone-500">
                          No notification records yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "activity" && (
            <section className="overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]">
              <div className="border-b border-stone-100 px-5 py-4">
                <h2 className="font-display text-base font-semibold text-ink">Administrative activity log</h2>
                <p className="text-xs text-stone-500">Immutable record of status changes, package edits, and retries.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
                      <th className="px-5 py-3">Action</th>
                      <th className="px-3 py-3">Actor</th>
                      <th className="px-3 py-3">Target</th>
                      <th className="px-3 py-3">Details</th>
                      <th className="px-5 py-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-[13px]">
                    {activities.map((entry) => {
                      const details = formatDetailEntries(entry.details);
                      return (
                        <tr key={entry.id} className="hover:bg-stone-50/70">
                          <td className="px-5 py-3.5 font-medium text-ink">{formatAction(entry.action)}</td>
                          <td className="px-3 py-3.5 text-xs text-stone-600">{entry.actorEmail}</td>
                          <td className="px-3 py-3.5 text-xs text-stone-600">{entry.targetUserEmail ?? "—"}</td>
                          <td className="px-3 py-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              {details.length > 0 ? details.map((item) => (
                                <span
                                  key={item.key}
                                  className="inline-flex rounded bg-stone-100 px-2 py-0.5 text-[11px] text-stone-700"
                                >
                                  {item.key}: <strong className="ml-1 font-medium text-ink">{item.value}</strong>
                                </span>
                              )) : (
                                <span className="text-xs text-stone-400">—</span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 tabular-nums text-xs text-stone-500">
                            {formatDate(entry.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                    {activities.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-10 text-center text-sm text-stone-500">
                          No administrative actions recorded yet.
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
