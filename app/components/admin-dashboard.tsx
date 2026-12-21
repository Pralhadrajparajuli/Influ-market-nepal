"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { z } from "zod";
import SignOutButton from "./sign-out-button";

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
  return new Date(value).toLocaleString();
}

function formatAction(action: string) {
  return action.replaceAll("_", " ");
}

export default function AdminDashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [activities, setActivities] = useState<z.infer<typeof activitySchema>[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [registrationsEnabled, setRegistrationsEnabled] = useState(true);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [nextUserOffset, setNextUserOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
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
    if (!normalizedQuery) return users;
    return users.filter((account) => [
      account.name,
      account.email,
      account.creatorUsername ?? "",
      account.companyName ?? "",
      account.creatorLocation ?? "",
      account.advertiserLocation ?? "",
    ].some((value) => value.toLowerCase().includes(normalizedQuery)));
  }, [query, users]);

  async function updateUserStatus(account: AdminUser) {
    const status = account.status === "active" ? "suspended" : "active";
    if (!window.confirm(`${status === "suspended" ? "Suspend" : "Reactivate"} ${account.email}?`)) return;
    setBusyAction(account.id);
    setError("");
    try {
      await fetchJson("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_status", userId: account.id, status }),
      });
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
    try {
      await fetchJson("/api/admin/packages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_enabled", packageId, enabled }),
      });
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
    try {
      await fetchJson("/api/admin/packages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_values", packageId, ...values }),
      });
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
    try {
      await fetchJson("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationsEnabled: enabled }),
      });
      setRegistrationsEnabled(enabled);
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
    try {
      await fetchJson("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_email", notificationId }),
      });
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The notification email could not be queued.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <main className="min-h-svh bg-[#f5f7f2] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#304437] bg-gradient-to-br from-[#14231a] via-[#1d3526] to-[#112219] p-5 text-white sm:p-7">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-lime/25 bg-white/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.4px] text-lime">
              <ShieldCheck size={13} aria-hidden="true" /> ADMIN ONLY
            </p>
            <h1 className="mt-3 font-display text-[28px] font-semibold tracking-[-1px]">Platform administration</h1>
            <p className="mt-1 text-[10px] text-white/65">Manage accounts, platform settings, packages, notifications, and subscription operations.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link className="inline-flex min-h-10 items-center rounded-md bg-lime px-3 text-[9px] font-bold text-[#14231a]" href="/admin/subscriptions">
              Payments & subscriptions
            </Link>
            <SignOutButton />
          </div>
        </header>

        {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[10px] text-red-800" role="alert">{error}</p>}
        {loading && !overview ? (
          <p className="mt-5 rounded-lg border border-stone-200 bg-white p-5 text-[10px] text-stone-500" role="status">Loading administration data…</p>
        ) : overview ? (
          <>
            <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Platform analytics">
              {[
                ["Accounts", overview.metrics.users, `${overview.metrics.influencers} influencers · ${overview.metrics.advertisers} advertisers`],
                ["Successful payments", overview.metrics.successfulPayments, `NPR ${overview.metrics.totalRevenue.toLocaleString("en-NP")} gross revenue`],
                ["Subscriptions", overview.metrics.activeSubscriptions, `${overview.metrics.expiredSubscriptions} expired`],
                ["Unique unlocks", overview.metrics.unlockedProfiles, `${overview.metrics.suspendedUsers} suspended · ${overview.metrics.queuedEmails} email retries queued`],
              ].map(([label, value, note]) => (
                <article className="rounded-xl border border-stone-200 bg-white p-4" key={String(label)}>
                  <p className="text-[9px] font-bold tracking-wide text-stone-500">{label}</p>
                  <p className="mt-2 font-display text-[26px] font-semibold text-ink">{Number(value).toLocaleString()}</p>
                  <p className="mt-1 text-[9px] text-stone-500">{note}</p>
                </article>
              ))}
            </section>

            <section className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
              <article className="rounded-xl border border-stone-200 bg-white p-5">
                <h2 className="font-display text-[18px] font-semibold text-ink">Platform settings</h2>
                <label className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-stone-100 bg-stone-50 p-3 text-[10px] font-semibold text-stone-700">
                  <span>
                    Public registration
                    <span className="mt-1 block text-[9px] font-normal text-stone-500">When disabled, new email and Google accounts cannot be created.</span>
                  </span>
                  <input
                    aria-label="Enable public registration"
                    type="checkbox"
                    checked={registrationsEnabled}
                    disabled={busyAction !== null}
                    onChange={(event) => void updateRegistrationSetting(event.target.checked)}
                  />
                </label>
                <p className="mt-3 text-[9px] text-stone-500">{overview.metrics.admins} administrator account(s); admin roles are provisioned out of band.</p>
              </article>

              <article className="rounded-xl border border-stone-200 bg-white p-5">
                <h2 className="font-display text-[18px] font-semibold text-ink">Subscription packages</h2>
                <p className="mt-1 text-[9px] text-stone-500">Changes apply to new checkouts. Existing payments and subscriptions keep their original terms.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {overview.packages.map((plan) => (
                    <div className="rounded-lg border border-stone-100 bg-stone-50 p-3" key={plan.id}>
                      <p className="text-[10px] font-bold text-ink">{plan.name}{plan.popular ? " · Popular" : ""}</p>
                      <div className="mt-2 grid gap-2">
                        <label className="text-[9px] font-medium text-stone-600">
                          Price (NPR)
                          <input
                            aria-label={`${plan.name} price in NPR`}
                            className="mt-1 min-h-8 w-full rounded border border-stone-300 bg-white px-2 text-[10px] text-ink"
                            type="number"
                            min={1}
                            max={1_000_000}
                            step={1}
                            value={Number.isNaN(packageDrafts[plan.id]?.amount) ? "" : packageDrafts[plan.id]?.amount ?? plan.amount}
                            disabled={busyAction !== null}
                            onChange={(event) => updatePackageDraft(plan.id, "amount", event.currentTarget.valueAsNumber)}
                          />
                        </label>
                        <label className="text-[9px] font-medium text-stone-600">
                          Duration (days)
                          <input
                            aria-label={`${plan.name} duration in days`}
                            className="mt-1 min-h-8 w-full rounded border border-stone-300 bg-white px-2 text-[10px] text-ink"
                            type="number"
                            min={1}
                            max={3_650}
                            step={1}
                            value={Number.isNaN(packageDrafts[plan.id]?.durationDays) ? "" : packageDrafts[plan.id]?.durationDays ?? plan.durationDays}
                            disabled={busyAction !== null}
                            onChange={(event) => updatePackageDraft(plan.id, "durationDays", event.currentTarget.valueAsNumber)}
                          />
                        </label>
                        <label className="text-[9px] font-medium text-stone-600">
                          Additional profile unlocks
                          <input
                            aria-label={`${plan.name} additional profile unlock limit`}
                            className="mt-1 min-h-8 w-full rounded border border-stone-300 bg-white px-2 text-[10px] text-ink"
                            type="number"
                            min={1}
                            max={10_000}
                            step={1}
                            value={Number.isNaN(packageDrafts[plan.id]?.profileLimit) ? "" : packageDrafts[plan.id]?.profileLimit ?? plan.profileLimit}
                            disabled={busyAction !== null}
                            onChange={(event) => updatePackageDraft(plan.id, "profileLimit", event.currentTarget.valueAsNumber)}
                          />
                        </label>
                      </div>
                      <button
                        className="mt-2 min-h-8 rounded bg-ink px-2.5 text-[8px] font-bold text-white disabled:opacity-50"
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void savePackageValues(plan.id)}
                      >
                        Save package values
                      </button>
                      <button
                        className="mt-2 min-h-8 rounded border border-stone-300 bg-white px-2.5 text-[8px] font-bold text-ink disabled:opacity-50"
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void updatePackage(plan.id, !plan.enabled)}
                      >
                        {plan.enabled ? "Disable package" : "Enable package"}
                      </button>
                    </div>
                  ))}
                </div>
              </article>
            </section>

            <section className="mt-5 grid gap-4 lg:grid-cols-2" aria-label="Influencer reports">
              {[
                ["Influencer categories", overview.categoryReport],
                ["Influencer locations", overview.locationReport],
              ].map(([title, rows]) => (
                <article className="rounded-xl border border-stone-200 bg-white p-5" key={String(title)}>
                  <h2 className="font-display text-[18px] font-semibold text-ink">{title as string}</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(rows as Overview["categoryReport"]).slice(0, 20).map((row) => (
                      <span className="rounded-full bg-stone-100 px-3 py-1.5 text-[9px] text-stone-700" key={row.name}>{row.name} · {row.count}</span>
                    ))}
                    {(rows as Overview["categoryReport"]).length === 0 && <span className="text-[9px] text-stone-500">No public profiles yet.</span>}
                  </div>
                </article>
              ))}
            </section>

            <section className="mt-5 rounded-xl border border-stone-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-[20px] font-semibold text-ink">User accounts ({users.length} loaded of {overview.metrics.users})</h2>
                  <p className="mt-1 text-[9px] text-stone-500">Roles and account types are protected. Creators manage their own profile details.</p>
                </div>
                <input
                  className="min-h-9 w-full max-w-[300px] rounded-md border border-stone-200 px-3 text-[10px]"
                  aria-label="Search users"
                  placeholder="Search name, email, username, location"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="mt-4 space-y-3">
                {filteredUsers.map((account) => (
                  <article className="rounded-lg border border-stone-100 p-4" key={account.id}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-bold text-ink">{account.name} · {account.email}</p>
                        <p className="mt-1 text-[9px] text-stone-600">
                          {account.role} · {account.accountType} · {account.status} · {account.emailVerified ? "verified" : "unverified"}
                        </p>
                        <p className="mt-1 text-[8px] text-stone-400">Registered {formatDate(account.createdAt)}</p>
                      </div>
                      {account.role === "USER" && (
                        <button
                          className={`min-h-8 rounded border px-3 text-[8px] font-bold disabled:opacity-50 ${account.status === "active" ? "border-red-200 text-red-800" : "border-green-200 text-green-800"}`}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void updateUserStatus(account)}
                        >
                          {busyAction === account.id ? "Saving…" : account.status === "active" ? "Suspend account" : "Reactivate account"}
                        </button>
                      )}
                    </div>

                    {account.accountType === "INFLUENCER" && account.creatorProfileId && (
                      <div className="mt-3 grid gap-3 border-t border-stone-100 pt-3 lg:grid-cols-[1fr_1.2fr]">
                        <div>
                          <p className="text-[9px] font-bold text-ink">
                            @{account.creatorUsername} · {account.creatorName} · {account.creatorPublic ? "Public" : "Private"}
                          </p>
                          <p className="mt-1 text-[9px] leading-5 text-stone-600">{account.creatorBio}</p>
                          <p className="mt-1 text-[9px] text-stone-500">
                            {account.creatorLocation ?? "Location not set"} · {account.creatorCategory ?? "Category not set"}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {account.socialAccounts.map((social) => (
                              <a
                                className="rounded-full bg-stone-100 px-2.5 py-1 text-[8px] text-stone-700 underline"
                                href={social.profileUrl}
                                key={`${social.creatorProfileId}-${social.platform}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {social.platform}: @{social.handle}{social.isVisible ? "" : " · hidden"}
                              </a>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                    {account.accountType === "ADVERTISER" && account.advertiserProfileId && (
                      <p className="mt-3 border-t border-stone-100 pt-3 text-[9px] text-stone-600">
                        {account.companyName} · {account.industry} · {account.advertiserLocation}
                      </p>
                    )}
                  </article>
                ))}
                {filteredUsers.length === 0 && <p className="py-4 text-center text-[10px] text-stone-500">No matching accounts.</p>}
              </div>
              {hasMoreUsers && (
                <button
                  className="mt-4 min-h-9 rounded-md border border-stone-300 px-4 text-[9px] font-bold text-ink disabled:opacity-50"
                  type="button"
                  disabled={loadingMoreUsers}
                  onClick={() => void loadMoreUsers()}
                >
                  {loadingMoreUsers ? "Loading accounts…" : "Load more accounts"}
                </button>
              )}
            </section>

            <section className="mt-5 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">Notification delivery ({notifications.length})</h2>
              <div className="mt-3 space-y-2">
                {notifications.slice(0, 80).map((notification) => (
                  <article className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-stone-100 p-3" key={notification.id}>
                    <div>
                      <p className="text-[9px] font-bold text-ink">{notification.title} · {notification.userEmail}</p>
                      <p className="mt-1 text-[8px] text-stone-600">{notification.type} · in-app {notification.readAt ? "read" : "unread"} · email {notification.emailStatus} · attempts {notification.emailAttempts}</p>
                      {notification.emailLastError && <p className="mt-1 text-[8px] text-red-700">{notification.emailLastError}</p>}
                    </div>
                    {notification.emailStatus === "failed" && (
                      <button
                        className="min-h-8 rounded border border-amber-200 px-3 text-[8px] font-bold text-amber-900 disabled:opacity-50"
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void retryNotification(notification.id)}
                      >
                        {busyAction === notification.id ? "Queueing…" : "Retry email"}
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-5 rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">Administrative activity ({activities.length})</h2>
              <ul className="mt-3 space-y-2">
                {activities.map((entry) => (
                  <li className="rounded-lg border border-stone-100 p-3" key={entry.id}>
                    <p className="text-[9px] font-bold text-ink">{formatAction(entry.action)} · {entry.actorEmail}{entry.targetUserEmail ? ` → ${entry.targetUserEmail}` : ""}</p>
                    <p className="mt-1 text-[8px] text-stone-500">{formatDate(entry.createdAt)} · {JSON.stringify(entry.details)}</p>
                  </li>
                ))}
                {activities.length === 0 && <li className="text-[9px] text-stone-500">No administrative actions recorded yet.</li>}
              </ul>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
