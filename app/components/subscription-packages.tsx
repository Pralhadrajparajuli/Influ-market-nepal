"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import {
  Check,
  Clock3,
  LoaderCircle,
  Sparkles,
  Users,
} from "lucide-react";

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
      className="mt-5 scroll-mt-6 rounded-2xl border border-stone-200 bg-[#fbfcf9] p-5 shadow-sm sm:p-7"
      aria-labelledby="package-access-title"
    >
      <div>
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-[#dbe7ce] bg-[#f0f5e9] px-3 py-1.5 text-[8px] font-bold tracking-[1.4px] text-green-900">
            <Sparkles size={13} aria-hidden="true" /> CREATOR ACCESS
          </p>
          <h2 id="package-access-title" className="mt-3 font-display text-[25px] font-semibold tracking-[-.8px] text-ink">
            Choose the right plan
          </h2>
          <p className="mt-2 max-w-[620px] text-[10px] leading-5 text-stone-500">
            Get more ways to connect with public influencer profiles. Payments are activated only after eSewa verification.
          </p>
          </div>
        </div>

        {notice && (
          <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[10px] text-red-800" role="alert">
            {notice}
          </p>
        )}

        {isLoading ? (
          <p className="rounded-xl border border-stone-200 bg-white px-4 py-8 text-center text-[10px] text-stone-500" role="status">
            Loading available packages…
          </p>
        ) : packages.length > 0 ? (
          <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {packages.map((plan) => (
              <article
              className={`relative flex flex-col rounded-2xl border bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
                plan.popular
                  ? "border-green-800/35 shadow-[0_12px_30px_rgba(20,35,26,.10)] ring-1 ring-green-800/15 lg:-translate-y-1"
                  : "border-stone-200 shadow-[0_6px_20px_rgba(38,42,32,.04)]"
                }`}
                key={plan.id}
              >
              {plan.popular && (
                <span className="absolute right-4 top-4 rounded-full bg-[#edf4df] px-2.5 py-1 text-[7px] font-bold tracking-[.8px] text-green-900">
                  MOST POPULAR
                </span>
              )}
              <h3 className={`font-display text-[18px] font-semibold ${plan.popular ? "pr-24" : ""} text-ink`}>
                {plan.name}
              </h3>
              <p className="mt-4 flex items-baseline gap-1">
                <span className="font-display text-[29px] font-semibold tracking-[-1px] text-ink">
                    NPR {plan.amount.toLocaleString("en-NP")}
                  </span>
                <span className="text-[9px] text-stone-500">/ package</span>
                </p>
              <div className="mt-4 space-y-3 border-t border-stone-100 pt-4">
                <p className="flex items-center gap-2 text-[9px] font-semibold text-stone-700">
                  <Clock3 size={14} className="shrink-0 text-green-800" aria-hidden="true" />
                  {plan.durationDays} days of access
                </p>
                <p className="flex items-center gap-2 text-[9px] font-semibold text-stone-700">
                  <Users size={14} className="shrink-0 text-green-800" aria-hidden="true" />
                  {plan.profileLimit} additional influencer profiles
                </p>
                <p className="flex items-start gap-2 text-[9px] leading-4 text-stone-500">
                  <Check size={14} className="mt-0.5 shrink-0 text-green-800" aria-hidden="true" />
                  Unlock profiles individually and access them while your package is active.
                </p>
              </div>
                <button
                className={`mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[9px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800 disabled:cursor-not-allowed disabled:opacity-55 ${
                  plan.popular
                    ? "bg-[#14231a] text-white hover:bg-green-900"
                    : "border border-[#d8e2d0] bg-[#f2f6ec] text-green-900 hover:bg-[#e8f0db]"
                }`}
                  type="button"
                aria-busy={purchasingPackageId === plan.id}
                  disabled={purchasingPackageId !== null || !plan.enabled}
                  onClick={() => void beginCheckout(plan.id)}
                >
                  {!plan.enabled
                    ? "Temporarily unavailable"
                    : purchasingPackageId === plan.id
                    ? <><LoaderCircle size={13} className="animate-spin" aria-hidden="true" /> Redirecting to eSewa…</>
                      : "Continue with eSewa"}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-stone-200 bg-white px-4 py-8 text-center text-[10px] text-stone-500">
            No subscription packages are currently available.
          </p>
        )}
        <p className="mt-4 text-[9px] leading-5 text-stone-500">
          Purchases preserve any remaining active time and grant the new package’s profile allowance. Profiles unlocked with an expired package stay in your history but must be unlocked again; existing conversations remain available.
        </p>
      </div>
    </section>
  );
}
