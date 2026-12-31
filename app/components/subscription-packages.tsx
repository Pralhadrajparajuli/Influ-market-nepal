"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock3,
  LoaderCircle,
  Users,
  Wallet,
} from "lucide-react";
import { z } from "zod";

const packageResponseSchema = z.object({
  packages: z.array(z.object({
    id: z.string(),
    name: z.string(),
    amount: z.number(),
    durationDays: z.number(),
    profileLimit: z.number(),
    popular: z.boolean(),
    enabled: z.boolean(),
  })),
  paymentMethods: z.object({
    esewa: z.boolean(),
    khalti: z.boolean(),
  }).optional(),
});

const checkoutResponseSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("esewa"),
    action: z.string().url(),
    fields: z.record(z.string(), z.string()),
  }),
  z.object({
    provider: z.literal("khalti"),
    paymentUrl: z.string().url().optional(),
    alreadyCompleted: z.boolean().optional(),
    redirectUrl: z.string().optional(),
  }),
]);

type SubscriptionPackage = z.infer<typeof packageResponseSchema>["packages"][number];
type PaymentMethod = "esewa" | "khalti";

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  label: string;
  monogram: string;
  badgeClassName: string;
  description: string;
}> = [
  {
    id: "esewa",
    label: "eSewa",
    monogram: "eS",
    badgeClassName: "bg-emerald-100 text-emerald-900 border-emerald-200/80",
    description: "Pay with eSewa digital wallet (ePay v2)",
  },
  {
    id: "khalti",
    label: "Khalti",
    monogram: "Kh",
    badgeClassName: "bg-purple-100 text-purple-900 border-purple-200/80",
    description: "Pay with Khalti wallet, mobile banking, or card",
  },
];

export default function SubscriptionPackages() {
  const [packages, setPackages] = useState<SubscriptionPackage[]>([]);
  const [configuredMethods, setConfiguredMethods] = useState<{ esewa: boolean; khalti: boolean }>({
    esewa: true,
    khalti: true,
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("esewa");
  const [isLoading, setIsLoading] = useState(true);
  const [purchasingPackageId, setPurchasingPackageId] = useState<string | null>(null);
  const [cancellingAction, setCancellingAction] = useState<"switch" | "cancel" | null>(null);
  const [canCancelPending, setCanCancelPending] = useState(false);
  const [pendingRetryPackageId, setPendingRetryPackageId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"error" | "warning" | "info">("error");
  const isCancellingPending = cancellingAction !== null;

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/billing/packages", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          setNoticeTone("error");
          setNotice("Subscription packages could not be loaded.");
          return;
        }
        const parsed = packageResponseSchema.safeParse(result);
        if (!parsed.success) {
          setNoticeTone("error");
          setNotice("The subscription package response was invalid.");
          return;
        }
        setPackages(parsed.data.packages);
        if (parsed.data.paymentMethods) {
          setConfiguredMethods(parsed.data.paymentMethods);
          if (!parsed.data.paymentMethods.esewa && parsed.data.paymentMethods.khalti) {
            setPaymentMethod("khalti");
          }
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.warn("Could not load subscription package availability.", error);
        setNoticeTone("error");
        setNotice(error instanceof Error ? error.message : "Subscription packages could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  async function beginCheckout(packageId: string) {
    setPurchasingPackageId(packageId);
    setCanCancelPending(false);
    setPendingRetryPackageId(null);
    setNotice("");
    setNoticeTone("error");
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": globalThis.crypto.randomUUID(),
        },
        body: JSON.stringify({ packageId, paymentMethod }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : `Unable to start ${paymentMethod === "khalti" ? "Khalti" : "eSewa"} checkout.`;
        const allowCancelPending =
          typeof result === "object" &&
          result !== null &&
          "canCancelPending" in result &&
          result.canCancelPending === true;

        setCanCancelPending(allowCancelPending);
        setPendingRetryPackageId(allowCancelPending ? packageId : null);
        setNoticeTone(allowCancelPending ? "warning" : "error");
        setNotice(errorMessage);
        setPurchasingPackageId(null);
        return;
      }

      const checkout = checkoutResponseSchema.safeParse(result);
      if (!checkout.success) {
        setNoticeTone("error");
        setNotice("The payment checkout response was invalid.");
        setPurchasingPackageId(null);
        return;
      }

      if (checkout.data.provider === "esewa") {
        const form = document.createElement("form");
        form.method = "POST";
        form.action = checkout.data.action;
        for (const [name, value] of Object.entries(checkout.data.fields)) {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = name;
          input.value = value;
          form.appendChild(input);
        }
        document.body.appendChild(form);
        form.submit();
        return;
      }

      if (checkout.data.alreadyCompleted && checkout.data.redirectUrl) {
        window.location.assign(checkout.data.redirectUrl);
        return;
      }
      if (!checkout.data.paymentUrl) {
        setNoticeTone("error");
        setNotice("Khalti did not return a checkout URL.");
        setPurchasingPackageId(null);
        return;
      }
      window.location.assign(checkout.data.paymentUrl);
    } catch (error) {
      console.warn("Could not start payment checkout.", error);
      setNoticeTone("error");
      setNotice(error instanceof Error ? error.message : "Unable to start checkout.");
      setPurchasingPackageId(null);
    }
  }

  async function cancelPendingAttempt(retryAfterCancel = false) {
    const retryPackageId = retryAfterCancel ? pendingRetryPackageId : null;
    setCancellingAction(retryAfterCancel ? "switch" : "cancel");
    setNotice("");
    setNoticeTone("error");
    try {
      const response = await fetch("/api/billing/checkout", { method: "DELETE" });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Pending checkout could not be cancelled.";
        setNoticeTone("error");
        setNotice(message);
        return;
      }
      if (
        typeof result === "object" &&
        result !== null &&
        "activated" in result &&
        result.activated === true &&
        "redirectUrl" in result &&
        typeof result.redirectUrl === "string"
      ) {
        window.location.assign(result.redirectUrl);
        return;
      }
      setCanCancelPending(false);
      setPendingRetryPackageId(null);
      if (retryPackageId) {
        await beginCheckout(retryPackageId);
        return;
      }
      setNoticeTone("info");
      setNotice("Previous unfinished checkout was cancelled. You can now choose a package and payment method.");
    } catch (error) {
      console.warn("Could not cancel pending checkout attempt.", error);
      setNoticeTone("error");
      setNotice(error instanceof Error ? error.message : "Pending checkout could not be cancelled.");
    } finally {
      setCancellingAction(null);
    }
  }

  const selectedMethodLabel = paymentMethod === "khalti" ? "Khalti" : "eSewa";
  const selectedMethodConfigured = configuredMethods[paymentMethod];

  return (
    <section
      id="package-access"
      className="mt-6 scroll-mt-20 rounded-2xl border border-[#dfe6d5] bg-[#f9fbf6] p-5 shadow-[0_2px_12px_rgba(20,35,26,0.03)] sm:p-6"
      aria-labelledby="package-access-title"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[#e5ecd9] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf4df] px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] text-[#14231a]">
            UNLOCK PACKAGES
          </span>
          <h3 id="package-access-title" className="mt-2 font-display text-lg font-semibold tracking-[-0.015em] text-ink">
            Available discovery packages
          </h3>
          <p className="mt-1 text-[13px] text-stone-500">
            Choose eSewa or Khalti below. Packages activate only after server-side payment verification.
          </p>
        </div>
      </div>

      <div className="mb-6">
        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-stone-600">
          <Wallet size={13} aria-hidden="true" />
          Payment method
        </p>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
          {PAYMENT_OPTIONS.map((option) => {
            const isSelected = paymentMethod === option.id;
            const isConfigured = configuredMethods[option.id];
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setPaymentMethod(option.id);
                  setNotice("");
                  setCanCancelPending(false);
                  setPendingRetryPackageId(null);
                }}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                  isSelected
                    ? "border-[#14231a] bg-white shadow-[0_6px_18px_rgba(20,35,26,0.07)] ring-1 ring-[#14231a]/15"
                    : "border-[#dfe6d5] bg-white/80 hover:border-[#b9c8a7] hover:bg-white"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border text-xs font-bold ${option.badgeClassName}`}
                    aria-hidden="true"
                  >
                    {option.monogram}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-semibold text-ink">{option.label}</span>
                      {!isConfigured && (
                        <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80">
                          Setup needed
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">{option.description}</p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`mt-1 grid size-4 shrink-0 place-items-center rounded-full border ${
                    isSelected ? "border-[#14231a] bg-[#14231a]" : "border-stone-300 bg-white"
                  }`}
                >
                  {isSelected && <span className="size-1.5 rounded-full bg-lime" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13px] ${
            noticeTone === "warning"
              ? "border-amber-200 bg-amber-50 text-amber-950"
              : noticeTone === "info"
                ? "border-[#cddab8] bg-[#edf4df] text-[#14231a]"
                : "border-red-200 bg-red-50 text-red-800"
          }`}
          role={noticeTone === "info" ? "status" : "alert"}
        >
          <span>{notice}</span>
          {canCancelPending && (
            <div className="flex flex-wrap items-center gap-2">
              {pendingRetryPackageId && (
                <button
                  type="button"
                  disabled={isCancellingPending || purchasingPackageId !== null}
                  onClick={() => void cancelPendingAttempt(true)}
                  className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#14231a] px-3 text-xs font-semibold text-white transition hover:bg-[#1f3729] disabled:opacity-60"
                >
                  {cancellingAction === "switch" ? "Switching..." : `Cancel & pay with ${selectedMethodLabel}`}
                </button>
              )}
              <button
                type="button"
                disabled={isCancellingPending || purchasingPackageId !== null}
                onClick={() => void cancelPendingAttempt(false)}
                className="inline-flex h-8 shrink-0 items-center rounded-lg border border-amber-300 bg-white px-3 text-xs font-medium text-amber-950 transition hover:bg-amber-100 disabled:opacity-60"
              >
                {cancellingAction === "cancel" ? "Cancelling..." : "Cancel pending attempt"}
              </button>
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <p className="rounded-2xl border border-[#dfe6d5] bg-white px-4 py-8 text-center text-sm text-stone-500" role="status">
          Loading available packages...
        </p>
      ) : packages.length > 0 ? (
        <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((plan) => (
            <article
              key={plan.id}
              className={`relative flex flex-col rounded-2xl border p-5 transition duration-200 ${
                plan.popular
                  ? "border-[#14231a] bg-gradient-to-b from-white to-[#f6faee] shadow-[0_12px_30px_rgba(20,35,26,0.09)] ring-1 ring-[#14231a]/15"
                  : "border-[#dfe6d5] bg-white shadow-[0_2px_10px_rgba(20,35,26,0.03)] hover:border-[#b9c8a7] hover:shadow-[0_10px_26px_rgba(20,35,26,0.07)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-base font-semibold text-ink">{plan.name}</h4>
                {plan.popular && (
                  <span className="rounded-full bg-lime px-2.5 py-0.5 text-[11px] font-bold text-[#14231a]">
                    Popular
                  </span>
                )}
              </div>

              <p className="mt-4 flex items-baseline gap-1.5">
                <span className="font-display text-[26px] font-semibold tabular-nums tracking-[-0.025em] text-ink">
                  NPR {plan.amount.toLocaleString("en-NP")}
                </span>
                <span className="text-xs text-stone-500">/ package</span>
              </p>

              <ul className="mt-4 space-y-2.5 border-t border-[#edf1e7] pt-4 text-[13px] text-stone-600">
                <li className="flex items-center gap-2.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#edf4df] text-[#14231a]">
                    <Clock3 size={13} aria-hidden="true" />
                  </span>
                  <span>{plan.durationDays} days of access</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#edf4df] text-[#14231a]">
                    <Users size={13} aria-hidden="true" />
                  </span>
                  <span>{plan.profileLimit} additional influencer unlocks</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-emerald-50 text-emerald-700">
                    <Check size={13} aria-hidden="true" />
                  </span>
                  <span>Keep active conversations after expiry</span>
                </li>
              </ul>

              <button
                className={`mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14231a] disabled:cursor-not-allowed disabled:opacity-55 ${
                  plan.popular
                    ? "bg-[#14231a] text-white hover:bg-[#1f3729]"
                    : "border border-[#d5dec9] bg-[#fafcf8] text-[#14231a] hover:border-[#14231a] hover:bg-[#14231a] hover:text-white"
                }`}
                type="button"
                aria-busy={purchasingPackageId === plan.id}
                disabled={purchasingPackageId !== null || isCancellingPending || !plan.enabled || !selectedMethodConfigured}
                onClick={() => void beginCheckout(plan.id)}
              >
                {!plan.enabled
                  ? "Temporarily unavailable"
                  : !selectedMethodConfigured
                    ? `${selectedMethodLabel} not configured`
                    : purchasingPackageId === plan.id
                      ? <><LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> Redirecting to {selectedMethodLabel}...</>
                      : `Pay with ${selectedMethodLabel}`}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-[#dfe6d5] bg-white px-4 py-8 text-center text-sm text-stone-500">
          No subscription packages are currently available.
        </p>
      )}
    </section>
  );
}
