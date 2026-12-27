"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock3,
  LoaderCircle,
  Users,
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
});

const checkoutResponseSchema = z.object({
  action: z.string().url(),
  fields: z.record(z.string(), z.string()),
});

type SubscriptionPackage = z.infer<typeof packageResponseSchema>["packages"][number];

export default function SubscriptionPackages() {
  const [packages, setPackages] = useState<SubscriptionPackage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [purchasingPackageId, setPurchasingPackageId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/billing/packages", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) throw new Error("Subscription packages could not be loaded.");
        const parsed = packageResponseSchema.safeParse(result);
        if (!parsed.success) throw new Error("The subscription package response was invalid.");
        setPackages(parsed.data.packages);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Could not load subscription package availability.", error);
        setNotice(error instanceof Error ? error.message : "Subscription packages could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  async function beginCheckout(packageId: string) {
    setPurchasingPackageId(packageId);
    setNotice("");
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": globalThis.crypto.randomUUID(),
        },
        body: JSON.stringify({ packageId }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Unable to start eSewa checkout.";
        throw new Error(errorMessage);
      }

      const checkout = checkoutResponseSchema.safeParse(result);
      if (!checkout.success) throw new Error("The eSewa checkout response was invalid.");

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
    } catch (error) {
      console.error("Could not start eSewa checkout.", error);
      setNotice(error instanceof Error ? error.message : "Unable to start eSewa checkout.");
      setPurchasingPackageId(null);
    }
  }

  return (
    <section
      id="package-access"
      className="mt-5 scroll-mt-20 rounded-xl border border-stone-200 bg-[#fafaf8] p-5 sm:p-6"
      aria-labelledby="package-access-title"
    >
      <div className="mb-5">
        <h3 id="package-access-title" className="font-display text-lg font-semibold text-ink">
          Available discovery packages
        </h3>
        <p className="mt-1 text-[13px] text-stone-500">
          Packages activate only after eSewa verification and preserve any remaining active time.
        </p>
      </div>

      {notice && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800" role="alert">
          {notice}
        </p>
      )}

      {isLoading ? (
        <p className="rounded-xl border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-500" role="status">
          Loading available packages...
        </p>
      ) : packages.length > 0 ? (
        <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((plan) => (
            <article
              key={plan.id}
              className={`relative flex flex-col rounded-xl border bg-white p-5 transition ${
                plan.popular
                  ? "border-[#14231a] ring-1 ring-[#14231a]/15"
                  : "border-stone-200 hover:border-stone-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-base font-semibold text-ink">{plan.name}</h4>
                {plan.popular && (
                  <span className="rounded-md bg-[#14231a] px-2 py-0.5 text-[11px] font-medium text-lime">
                    Popular
                  </span>
                )}
              </div>

              <p className="mt-4 flex items-baseline gap-1.5">
                <span className="font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
                  NPR {plan.amount.toLocaleString("en-NP")}
                </span>
                <span className="text-xs text-stone-500">/ package</span>
              </p>

              <ul className="mt-4 space-y-2.5 border-t border-stone-100 pt-4 text-[13px] text-stone-600">
                <li className="flex items-center gap-2">
                  <Clock3 size={14} className="shrink-0 text-stone-400" aria-hidden="true" />
                  <span>{plan.durationDays} days of access</span>
                </li>
                <li className="flex items-center gap-2">
                  <Users size={14} className="shrink-0 text-stone-400" aria-hidden="true" />
                  <span>{plan.profileLimit} additional influencer unlocks</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>Keep active conversations after expiry</span>
                </li>
              </ul>

              <button
                className={`mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14231a] disabled:cursor-not-allowed disabled:opacity-55 ${
                  plan.popular
                    ? "bg-[#14231a] text-white hover:bg-[#1e3528]"
                    : "border border-stone-200 bg-white text-ink hover:border-stone-300 hover:bg-stone-50"
                }`}
                type="button"
                aria-busy={purchasingPackageId === plan.id}
                disabled={purchasingPackageId !== null || !plan.enabled}
                onClick={() => void beginCheckout(plan.id)}
              >
                {!plan.enabled
                  ? "Temporarily unavailable"
                  : purchasingPackageId === plan.id
                    ? <><LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> Redirecting to eSewa...</>
                    : "Continue with eSewa"}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-500">
          No subscription packages are currently available.
        </p>
      )}
    </section>
  );
}
