import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { cancelPendingBrandPayment, processKhaltiPayment } from "@/lib/billing";
import { getConfiguredSubscriptionPackage } from "@/lib/configured-subscription-packages";
import { getDatabase } from "@/lib/db";
import { billingPayments, brandProfiles } from "@/lib/db/schema";
import { createEsewaPaymentFields, getEsewaConfig } from "@/lib/esewa";
import {
  getKhaltiConfig,
  initiateKhaltiPayment,
  lookupKhaltiPayment,
} from "@/lib/khalti";

const checkoutSchema = z.object({
  packageId: z.string().trim().min(1),
  paymentMethod: z.enum(["esewa", "khalti"]).default("esewa"),
});
const idempotencyKeySchema = z.string().uuid();

const checkoutPaymentSelect = {
  id: billingPayments.id,
  packageId: billingPayments.packageId,
  packageName: billingPayments.packageName,
  paymentMethod: billingPayments.paymentMethod,
  transactionUuid: billingPayments.transactionUuid,
  amount: billingPayments.amount,
  durationDays: billingPayments.durationDays,
  profileLimit: billingPayments.profileLimit,
  productCode: billingPayments.productCode,
  gatewayPidx: billingPayments.gatewayPidx,
  gatewayPaymentUrl: billingPayments.gatewayPaymentUrl,
  status: billingPayments.status,
};

function methodLabel(method: string) {
  return method === "khalti" ? "Khalti" : "eSewa";
}

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in as a hiring team to purchase a package." }, { status: 401 });
  }
  if (session.user.role !== "USER" || session.user.accountType !== "ADVERTISER") {
    return NextResponse.json({ error: "Only hiring team accounts can purchase packages." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a valid subscription package and payment method." }, { status: 400 });
  }
  const selectedPackage = await getConfiguredSubscriptionPackage(parsed.data.packageId);
  if (!selectedPackage) {
    return NextResponse.json({ error: "Choose a valid subscription package." }, { status: 400 });
  }
  if (!selectedPackage.enabled) {
    return NextResponse.json({ error: "This package is temporarily unavailable. Choose another package." }, { status: 409 });
  }

  const parsedIdempotencyKey = idempotencyKeySchema.safeParse(request.headers.get("Idempotency-Key"));
  if (!parsedIdempotencyKey.success) {
    return NextResponse.json({ error: "A valid checkout idempotency key is required." }, { status: 400 });
  }

  const paymentMethod = parsed.data.paymentMethod;
  let esewaConfig: ReturnType<typeof getEsewaConfig> | undefined;
  let khaltiConfig: ReturnType<typeof getKhaltiConfig> | undefined;
  try {
    if (paymentMethod === "esewa") {
      esewaConfig = getEsewaConfig();
    } else {
      khaltiConfig = getKhaltiConfig();
    }
  } catch (error) {
    console.error(`${methodLabel(paymentMethod)} checkout configuration is incomplete.`, error);
    return NextResponse.json({
      error: `${methodLabel(paymentMethod)} checkout is not configured yet. Contact the site administrator.`,
    }, { status: 503 });
  }

  const db = getDatabase();
  const [brandProfile] = await db
    .select({ id: brandProfiles.id, companyName: brandProfiles.companyName })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!brandProfile) {
    return NextResponse.json({ error: "Complete your hiring profile before purchasing a package." }, { status: 409 });
  }

  let [payment] = await db
    .select(checkoutPaymentSelect)
    .from(billingPayments)
    .where(and(
      eq(billingPayments.brandProfileId, brandProfile.id),
      eq(billingPayments.idempotencyKey, parsedIdempotencyKey.data),
    ))
    .limit(1);

  if (payment && (payment.packageId !== selectedPackage.id || payment.paymentMethod !== paymentMethod)) {
    return NextResponse.json({ error: "This checkout request was already used for a different selection." }, { status: 409 });
  }
  if (payment && payment.status !== "pending") {
    return NextResponse.json({ error: "This checkout request has already been processed. Start a new checkout to purchase again." }, { status: 409 });
  }

  if (!payment) {
    const [existingPendingPayment] = await db
      .select(checkoutPaymentSelect)
      .from(billingPayments)
      .where(and(
        eq(billingPayments.brandProfileId, brandProfile.id),
        inArray(billingPayments.status, ["pending", "unverified"]),
      ))
      .limit(1);

    if (existingPendingPayment) {
      if (existingPendingPayment.status === "unverified") {
        return NextResponse.json({
          error: "Your previous payment is still being verified. Wait for verification before starting another checkout.",
        }, { status: 409 });
      }
      if (existingPendingPayment.packageId !== selectedPackage.id || existingPendingPayment.paymentMethod !== paymentMethod) {
        return NextResponse.json({
          error: `You have an unfinished ${methodLabel(existingPendingPayment.paymentMethod)} checkout for ${existingPendingPayment.packageName}. Cancel it to switch packages or payment methods.`,
          canCancelPending: true,
        }, { status: 409 });
      }

      if (paymentMethod === "khalti" && existingPendingPayment.gatewayPidx && khaltiConfig) {
        try {
          const lookup = await lookupKhaltiPayment(khaltiConfig, existingPendingPayment.gatewayPidx);
          if (lookup.status === "Completed" && !lookup.refunded) {
            await processKhaltiPayment({
              pidx: existingPendingPayment.gatewayPidx,
              transactionUuid: existingPendingPayment.transactionUuid,
            });
            return NextResponse.json(
              { provider: "khalti", alreadyCompleted: true, redirectUrl: "/brand/dashboard?payment=successful" },
              { headers: { "Cache-Control": "no-store" } },
            );
          }
          if (lookup.status !== "Initiated" && lookup.status !== "Pending") {
            await processKhaltiPayment({
              pidx: existingPendingPayment.gatewayPidx,
              transactionUuid: existingPendingPayment.transactionUuid,
            });
          } else {
            payment = existingPendingPayment;
          }
        } catch (error) {
          console.warn("Could not inspect existing pending Khalti payment; keeping current pending attempt.", error);
          payment = existingPendingPayment;
        }
      } else {
        payment = existingPendingPayment;
      }
    }
  }

  const expectedProductCode = paymentMethod === "esewa"
    ? esewaConfig!.productCode
    : khaltiConfig!.productCode;

  if (!payment) {
    [payment] = await db
      .insert(billingPayments)
      .values({
        brandProfileId: brandProfile.id,
        packageId: selectedPackage.id,
        packageName: selectedPackage.name,
        amount: selectedPackage.amount,
        durationDays: selectedPackage.durationDays,
        profileLimit: selectedPackage.profileLimit,
        currency: "NPR",
        paymentMethod,
        productCode: expectedProductCode,
        transactionUuid: randomUUID(),
        idempotencyKey: parsedIdempotencyKey.data,
      })
      .onConflictDoNothing()
      .returning(checkoutPaymentSelect);

    if (!payment) {
      [payment] = await db
        .select(checkoutPaymentSelect)
        .from(billingPayments)
        .where(and(
          eq(billingPayments.brandProfileId, brandProfile.id),
          eq(billingPayments.idempotencyKey, parsedIdempotencyKey.data),
        ))
        .limit(1);
    }
    if (!payment) {
      [payment] = await db
        .select(checkoutPaymentSelect)
        .from(billingPayments)
        .where(and(
          eq(billingPayments.brandProfileId, brandProfile.id),
          inArray(billingPayments.status, ["pending", "unverified"]),
        ))
        .limit(1);
    }
  }

  if (payment?.status === "unverified") {
    return NextResponse.json({
      error: "Your previous payment is still being verified. Wait for verification before starting another checkout.",
    }, { status: 409 });
  }
  if (payment && (payment.packageId !== selectedPackage.id || payment.paymentMethod !== paymentMethod)) {
    return NextResponse.json({
      error: `You have an unfinished ${methodLabel(payment.paymentMethod)} checkout for ${payment.packageName}. Cancel it to switch packages or payment methods.`,
      canCancelPending: true,
    }, { status: 409 });
  }
  if (!payment || payment.status !== "pending") {
    return NextResponse.json({ error: "Unable to create a pending payment. Please start checkout again." }, { status: 409 });
  }

  if (paymentMethod === "esewa") {
    const fields = createEsewaPaymentFields(esewaConfig!, {
      transactionUuid: payment.transactionUuid,
      productCode: payment.productCode,
      amount: payment.amount,
    });

    return NextResponse.json(
      { provider: "esewa", action: esewaConfig!.formUrl, fields },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  let paymentUrl = payment.gatewayPaymentUrl;
  if (!payment.gatewayPidx || !paymentUrl) {
    try {
      const initiated = await initiateKhaltiPayment(khaltiConfig!, {
        transactionUuid: payment.transactionUuid,
        packageName: payment.packageName,
        amountNpr: payment.amount,
        customerInfo: {
          name: brandProfile.companyName || session.user.name,
          email: session.user.email,
        },
      });
      await db
        .update(billingPayments)
        .set({
          gatewayPidx: initiated.pidx,
          gatewayPaymentUrl: initiated.paymentUrl,
          gatewayStatus: "Initiated",
          updatedAt: new Date(),
        })
        .where(and(
          eq(billingPayments.id, payment.id),
          eq(billingPayments.status, "pending"),
        ));
      paymentUrl = initiated.paymentUrl;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Khalti initiation failed.";
      await db
        .update(billingPayments)
        .set({
          status: "failed",
          failureReason: message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(and(
          eq(billingPayments.id, payment.id),
          eq(billingPayments.status, "pending"),
        ));
      console.error("Failed to initiate Khalti checkout.", error);
      return NextResponse.json(
        { error: "Unable to reach Khalti checkout right now. Check your Khalti sandbox configuration or try eSewa." },
        { status: 502 },
      );
    }
  }

  return NextResponse.json(
    { provider: "khalti", paymentUrl },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in as a hiring team to manage checkout." }, { status: 401 });
  }
  if (session.user.role !== "USER" || session.user.accountType !== "ADVERTISER") {
    return NextResponse.json({ error: "Only hiring team accounts can manage packages." }, { status: 403 });
  }

  const [brandProfile] = await getDatabase()
    .select({ id: brandProfiles.id })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!brandProfile) {
    return NextResponse.json({ error: "Complete your hiring profile first." }, { status: 409 });
  }

  const result = await cancelPendingBrandPayment(brandProfile.id);
  if (!result.cancelled) {
    if (result.reason === "activated") {
      return NextResponse.json(
        { activated: true, redirectUrl: "/brand/dashboard?payment=successful" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (result.reason === "unverified") {
      return NextResponse.json(
        { error: "Your previous payment is still undergoing verification and cannot be cancelled." },
        { status: 409 },
      );
    }
  }

  return NextResponse.json({ cancelled: true }, { headers: { "Cache-Control": "no-store" } });
}
