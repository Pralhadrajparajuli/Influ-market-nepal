import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createEsewaPaymentFields, getEsewaConfig } from "@/lib/esewa";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { billingPayments, brandProfiles } from "@/lib/db/schema";
import { getConfiguredSubscriptionPackage } from "@/lib/configured-subscription-packages";

const checkoutSchema = z.object({ packageId: z.string().trim().min(1) });
const idempotencyKeySchema = z.string().uuid();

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
    return NextResponse.json({ error: "Choose a valid subscription package." }, { status: 400 });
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

  let config: ReturnType<typeof getEsewaConfig>;
  try {
    config = getEsewaConfig();
  } catch (error) {
    console.error("eSewa checkout configuration is incomplete.", error);
    return NextResponse.json({ error: "eSewa checkout is not configured. Contact the site administrator." }, { status: 503 });
  }

  const db = getDatabase();
  const [brandProfile] = await db
    .select({ id: brandProfiles.id })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!brandProfile) {
    return NextResponse.json({ error: "Complete your hiring profile before purchasing a package." }, { status: 409 });
  }

  let [payment] = await db
    .select({
      packageId: billingPayments.packageId,
      transactionUuid: billingPayments.transactionUuid,
      amount: billingPayments.amount,
      durationDays: billingPayments.durationDays,
      profileLimit: billingPayments.profileLimit,
      productCode: billingPayments.productCode,
      status: billingPayments.status,
    })
    .from(billingPayments)
    .where(and(
      eq(billingPayments.brandProfileId, brandProfile.id),
      eq(billingPayments.idempotencyKey, parsedIdempotencyKey.data),
    ))
    .limit(1);

  if (payment && payment.packageId !== selectedPackage.id) {
    return NextResponse.json({ error: "This checkout request was already used for a different package." }, { status: 409 });
  }
  if (payment && payment.status !== "pending") {
    return NextResponse.json({ error: "This checkout request has already been processed. Start a new checkout to purchase again." }, { status: 409 });
  }

  if (!payment) {
    const [existingPendingPayment] = await db
      .select({
        packageId: billingPayments.packageId,
        transactionUuid: billingPayments.transactionUuid,
        amount: billingPayments.amount,
        durationDays: billingPayments.durationDays,
        profileLimit: billingPayments.profileLimit,
        productCode: billingPayments.productCode,
        status: billingPayments.status,
      })
      .from(billingPayments)
      .where(and(
        eq(billingPayments.brandProfileId, brandProfile.id),
        inArray(billingPayments.status, ["pending", "unverified"]),
      ))
      .limit(1);
    if (existingPendingPayment) {
      if (existingPendingPayment.status === "unverified") {
        return NextResponse.json({ error: "Your previous payment is still being verified. Wait for verification before starting another checkout." }, { status: 409 });
      }
      if (existingPendingPayment.packageId !== selectedPackage.id) {
        return NextResponse.json({ error: "Finish or wait for your pending eSewa payment before starting a different package checkout." }, { status: 409 });
      }
      payment = existingPendingPayment;
    }
  }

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
        productCode: config.productCode,
        transactionUuid: randomUUID(),
        idempotencyKey: parsedIdempotencyKey.data,
      })
      .onConflictDoNothing()
      .returning({
        packageId: billingPayments.packageId,
        transactionUuid: billingPayments.transactionUuid,
        amount: billingPayments.amount,
        durationDays: billingPayments.durationDays,
        profileLimit: billingPayments.profileLimit,
        productCode: billingPayments.productCode,
        status: billingPayments.status,
      });

    if (!payment) {
      [payment] = await db
        .select({
          packageId: billingPayments.packageId,
          transactionUuid: billingPayments.transactionUuid,
          amount: billingPayments.amount,
          durationDays: billingPayments.durationDays,
          profileLimit: billingPayments.profileLimit,
          productCode: billingPayments.productCode,
          status: billingPayments.status,
        })
        .from(billingPayments)
        .where(and(
          eq(billingPayments.brandProfileId, brandProfile.id),
          eq(billingPayments.idempotencyKey, parsedIdempotencyKey.data),
        ))
        .limit(1);
    }
    if (!payment) {
      [payment] = await db
        .select({
          packageId: billingPayments.packageId,
          transactionUuid: billingPayments.transactionUuid,
          amount: billingPayments.amount,
          durationDays: billingPayments.durationDays,
          profileLimit: billingPayments.profileLimit,
          productCode: billingPayments.productCode,
          status: billingPayments.status,
        })
        .from(billingPayments)
        .where(and(
          eq(billingPayments.brandProfileId, brandProfile.id),
          inArray(billingPayments.status, ["pending", "unverified"]),
        ))
        .limit(1);
    }
  }

  if (payment?.status === "unverified") {
    return NextResponse.json({ error: "Your previous payment is still being verified. Wait for verification before starting another checkout." }, { status: 409 });
  }
  if (payment && payment.packageId !== selectedPackage.id) {
    return NextResponse.json({ error: "A pending payment already exists for a different package." }, { status: 409 });
  }
  if (!payment || payment.status !== "pending") {
    return NextResponse.json({ error: "Unable to create a pending payment. Please start checkout again." }, { status: 409 });
  }

  const fields = createEsewaPaymentFields(config, {
    transactionUuid: payment.transactionUuid,
    productCode: payment.productCode,
    amount: payment.amount,
  });

  return NextResponse.json(
    { action: config.formUrl, fields },
    { headers: { "Cache-Control": "no-store" } },
  );
}
