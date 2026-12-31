import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import {
  billingPayments,
  brandProfiles,
  brandSubscriptions,
  userNotifications,
} from "@/lib/db/schema";
import {
  fetchEsewaTransactionStatus,
  getEsewaConfig,
  statusMatchesPayment,
  verifyEsewaCallback,
  type EsewaTransactionStatus,
} from "@/lib/esewa";
import {
  getKhaltiConfig,
  khaltiStatusMatchesPayment,
  lookupKhaltiPayment,
  mapKhaltiStatusToLocal,
} from "@/lib/khalti";
import { createPaymentFailureNotification } from "@/lib/notification-events";
import {
  getSubscriptionPackage,
  matchesSubscriptionPackageName,
} from "@/lib/subscription-packages";

type PaymentRecord = {
  id: string;
  brandProfileId: string;
  packageId: string;
  packageName: string;
  amount: number;
  durationDays: number;
  profileLimit: number;
  paymentMethod: string;
  productCode: string;
  transactionUuid: string;
  gatewayPidx: string | null;
  status: string;
  createdAt: Date;
};

type ActivationRow = {
  subscriptionId: string;
  brandProfileId: string;
  packageId: string;
  packageName: string;
  startsAt: Date;
  expiresAt: Date;
  profileLimit: number;
  unlockedProfileCount: number;
  newlyActivated: boolean;
};

export type PaymentProcessingResult = {
  status: "successful" | "pending" | "failed" | "cancelled" | "unverified" | "not_found";
  newlyActivated: boolean;
  subscriptionId?: string;
};

const pendingStatuses = ["pending", "unverified"] as const;

const paymentSelectFields = {
  id: billingPayments.id,
  brandProfileId: billingPayments.brandProfileId,
  packageId: billingPayments.packageId,
  packageName: billingPayments.packageName,
  amount: billingPayments.amount,
  durationDays: billingPayments.durationDays,
  profileLimit: billingPayments.profileLimit,
  paymentMethod: billingPayments.paymentMethod,
  productCode: billingPayments.productCode,
  transactionUuid: billingPayments.transactionUuid,
  gatewayPidx: billingPayments.gatewayPidx,
  status: billingPayments.status,
  createdAt: billingPayments.createdAt,
};

async function findPaymentByTransactionUuid(transactionUuid: string): Promise<PaymentRecord | undefined> {
  const [payment] = await getDatabase()
    .select(paymentSelectFields)
    .from(billingPayments)
    .where(eq(billingPayments.transactionUuid, transactionUuid))
    .limit(1);
  return payment;
}

async function findPaymentByPidx(pidx: string): Promise<PaymentRecord | undefined> {
  const [payment] = await getDatabase()
    .select(paymentSelectFields)
    .from(billingPayments)
    .where(eq(billingPayments.gatewayPidx, pidx))
    .limit(1);
  return payment;
}

async function setUnverified(transactionUuid: string, reason: string, gatewayStatus?: string) {
  await getDatabase()
    .update(billingPayments)
    .set({
      status: "unverified",
      failureReason: reason,
      gatewayStatus: gatewayStatus ?? null,
      updatedAt: new Date(),
    })
    .where(and(
      eq(billingPayments.transactionUuid, transactionUuid),
      inArray(billingPayments.status, pendingStatuses),
    ));
}

function hasValidStoredPackageSnapshot(payment: PaymentRecord) {
  const plan = getSubscriptionPackage(payment.packageId);
  return Boolean(
    plan &&
    matchesSubscriptionPackageName(payment.packageId, payment.packageName) &&
    Number.isSafeInteger(payment.amount) &&
    payment.amount >= 1 &&
    Number.isSafeInteger(payment.durationDays) &&
    payment.durationDays >= 1 &&
    Number.isSafeInteger(payment.profileLimit) &&
    payment.profileLimit >= 1,
  );
}

async function finalizeGatewayOutcome(
  payment: PaymentRecord,
  outcome: {
    localStatus: Exclude<PaymentProcessingResult["status"], "not_found">;
    gatewayStatus: string;
    esewaReferenceId: string | null;
    gatewayTransactionId: string | null;
    paymentMethodLabel: "eSewa" | "Khalti";
  },
): Promise<PaymentProcessingResult> {
  const db = getDatabase();

  if (outcome.localStatus === "successful") {
    const plan = getSubscriptionPackage(payment.packageId);
    if (!plan || !hasValidStoredPackageSnapshot(payment)) {
      await setUnverified(
        payment.transactionUuid,
        "Stored package details do not match the server package catalogue.",
        outcome.gatewayStatus,
      );
      return { status: "unverified", newlyActivated: false };
    }

    const result = await db.execute(sql<ActivationRow>`
      WITH updated_payment AS (
        UPDATE billing_payments
        SET status = 'successful',
            esewa_reference_id = ${outcome.esewaReferenceId},
            gateway_transaction_id = ${outcome.gatewayTransactionId},
            gateway_status = ${outcome.gatewayStatus},
            verified_at = now(),
            failure_reason = NULL,
            updated_at = now()
        WHERE transaction_uuid = ${payment.transactionUuid}
          AND status IN ('pending', 'unverified')
        RETURNING id, brand_profile_id, transaction_uuid, payment_method
      ),
      retired_subscriptions AS (
        UPDATE brand_subscriptions
        SET status = CASE WHEN expires_at <= now() THEN 'expired' ELSE 'superseded' END,
            updated_at = now()
        WHERE brand_profile_id = (SELECT brand_profile_id FROM updated_payment)
          AND status = 'active'
        RETURNING expires_at
      ),
      activated_subscription AS (
        INSERT INTO brand_subscriptions (
          brand_profile_id,
          payment_id,
          package_id,
          package_name,
          amount,
          currency,
          payment_method,
          transaction_uuid,
          duration_days,
          starts_at,
          expires_at,
          profile_limit,
          unlocked_profile_count,
          status
        )
        SELECT
          payment.brand_profile_id,
          payment.id,
          ${plan.id},
          ${plan.name},
          ${payment.amount},
          'NPR',
          payment.payment_method,
          payment.transaction_uuid,
          ${payment.durationDays},
          now(),
          GREATEST(
            now(),
            COALESCE(
              (SELECT max(expires_at) FROM retired_subscriptions WHERE expires_at > now()),
              now()
            )
          ) + (${payment.durationDays} * INTERVAL '1 day'),
          ${payment.profileLimit},
          0,
          'active'
        FROM updated_payment AS payment
        WHERE (SELECT count(*) FROM retired_subscriptions) >= 0
        RETURNING
          id,
          brand_profile_id,
          payment_id,
          package_id,
          package_name,
          starts_at,
          expires_at,
          profile_limit,
          unlocked_profile_count
      ),
      inserted_notifications AS (
        INSERT INTO user_notifications (user_id, event_key, type, title, message)
        SELECT
          brand.user_id,
          'payment-success:' || subscription.payment_id::text,
          'payment_success',
          'Payment successful',
          'Your NPR ' || ${payment.amount}::text || ' ' || ${outcome.paymentMethodLabel} || ' payment for ' || ${plan.name} || ' was verified.'
        FROM activated_subscription AS subscription
        INNER JOIN brand_profiles AS brand ON brand.id = subscription.brand_profile_id
        UNION ALL
        SELECT
          brand.user_id,
          'subscription-activated:' || subscription.id::text,
          'subscription_activated',
          'Subscription activated',
          ${plan.name} || ' access is active until ' || subscription.expires_at::text || '.'
        FROM activated_subscription AS subscription
        INNER JOIN brand_profiles AS brand ON brand.id = subscription.brand_profile_id
        ON CONFLICT (user_id, event_key) DO NOTHING
        RETURNING id
      )
      SELECT
        id::text AS "subscriptionId",
        brand_profile_id::text AS "brandProfileId",
        package_id AS "packageId",
        package_name AS "packageName",
        starts_at AS "startsAt",
        expires_at AS "expiresAt",
        profile_limit AS "profileLimit",
        unlocked_profile_count AS "unlockedProfileCount",
        true AS "newlyActivated"
      FROM activated_subscription
      UNION ALL
      SELECT
        id::text AS "subscriptionId",
        brand_profile_id::text AS "brandProfileId",
        package_id AS "packageId",
        package_name AS "packageName",
        starts_at AS "startsAt",
        expires_at AS "expiresAt",
        profile_limit AS "profileLimit",
        unlocked_profile_count AS "unlockedProfileCount",
        false AS "newlyActivated"
      FROM brand_subscriptions
      WHERE transaction_uuid = ${payment.transactionUuid}
        AND NOT EXISTS (SELECT 1 FROM activated_subscription)
    `);
    const activated = result.rows[0] as ActivationRow | undefined;
    if (activated) {
      return {
        status: "successful",
        newlyActivated: activated.newlyActivated,
        subscriptionId: activated.subscriptionId,
      };
    }

    const [existingSubscription] = await db
      .select({ id: brandSubscriptions.id })
      .from(brandSubscriptions)
      .where(eq(brandSubscriptions.transactionUuid, payment.transactionUuid))
      .limit(1);
    if (existingSubscription) {
      return {
        status: "successful",
        newlyActivated: false,
        subscriptionId: existingSubscription.id,
      };
    }

    return { status: "unverified", newlyActivated: false };
  }

  await db.transaction(async (tx) => {
    const [updatedPayment] = await tx
      .update(billingPayments)
      .set({
        status: outcome.localStatus,
        gatewayStatus: outcome.gatewayStatus,
        esewaReferenceId: outcome.esewaReferenceId,
        gatewayTransactionId: outcome.gatewayTransactionId,
        failureReason:
          outcome.localStatus === "failed" || outcome.localStatus === "cancelled"
            ? outcome.gatewayStatus
            : null,
        updatedAt: new Date(),
      })
      .where(and(
        eq(billingPayments.transactionUuid, payment.transactionUuid),
        inArray(billingPayments.status, pendingStatuses),
      ))
      .returning({
        id: billingPayments.id,
        brandProfileId: billingPayments.brandProfileId,
      });

    if (!updatedPayment || (outcome.localStatus !== "failed" && outcome.localStatus !== "cancelled")) {
      return;
    }

    const [brandProfile] = await tx
      .select({ userId: brandProfiles.userId })
      .from(brandProfiles)
      .where(eq(brandProfiles.id, updatedPayment.brandProfileId))
      .limit(1);
    if (!brandProfile) {
      throw new Error("The advertiser for this failed payment could not be found.");
    }

    await tx.insert(userNotifications).values({
      userId: brandProfile.userId,
      ...createPaymentFailureNotification({
        paymentId: updatedPayment.id,
        packageName: payment.packageName,
        amount: payment.amount,
        cancelled: outcome.localStatus === "cancelled",
      }),
    }).onConflictDoNothing();
  });

  return { status: outcome.localStatus, newlyActivated: false };
}

function mapEsewaStatus(status: EsewaTransactionStatus["status"]): Exclude<PaymentProcessingResult["status"], "not_found"> {
  switch (status) {
    case "COMPLETE":
      return "successful";
    case "PENDING":
      return "pending";
    case "NOT_FOUND":
    case "FULL_REFUND":
    case "PARTIAL_REFUND":
      return "failed";
    case "CANCELED":
      return "cancelled";
    case "AMBIGUOUS":
      return "unverified";
    default:
      throw new Error(`Unsupported eSewa transaction status: ${status}`);
  }
}

async function resolveAlreadyProcessedPayment(payment: PaymentRecord): Promise<PaymentProcessingResult | null> {
  if (payment.status === "successful") {
    const [subscription] = await getDatabase()
      .select({ id: brandSubscriptions.id })
      .from(brandSubscriptions)
      .where(eq(brandSubscriptions.transactionUuid, payment.transactionUuid))
      .limit(1);
    return subscription
      ? { status: "successful", newlyActivated: false, subscriptionId: subscription.id }
      : { status: "unverified", newlyActivated: false };
  }
  if (!pendingStatuses.includes(payment.status as (typeof pendingStatuses)[number])) {
    return { status: payment.status as PaymentProcessingResult["status"], newlyActivated: false };
  }
  return null;
}

export async function processEsewaPayment(
  transactionUuid: string,
  callback?: Record<string, unknown>,
): Promise<PaymentProcessingResult> {
  const payment = await findPaymentByTransactionUuid(transactionUuid);
  if (!payment) return { status: "not_found", newlyActivated: false };

  const alreadyResolved = await resolveAlreadyProcessedPayment(payment);
  if (alreadyResolved) return alreadyResolved;

  if (payment.paymentMethod !== "esewa") {
    await setUnverified(transactionUuid, "Payment method did not match the eSewa verification flow.");
    return { status: "unverified", newlyActivated: false };
  }

  if (!hasValidStoredPackageSnapshot(payment)) {
    await setUnverified(transactionUuid, "Stored payment amount does not match the server package catalogue.");
    return { status: "unverified", newlyActivated: false };
  }

  const config = getEsewaConfig();
  if (payment.productCode !== config.productCode) {
    await setUnverified(transactionUuid, "Payment product code does not match the configured eSewa environment.");
    return { status: "unverified", newlyActivated: false };
  }

  if (callback && !verifyEsewaCallback(callback, config, {
    transactionUuid: payment.transactionUuid,
    productCode: payment.productCode,
    amount: payment.amount,
  })) {
    await setUnverified(transactionUuid, "eSewa callback signature or payment details did not match.");
    return { status: "unverified", newlyActivated: false };
  }

  const gatewayStatus = await fetchEsewaTransactionStatus(config, {
    transactionUuid: payment.transactionUuid,
    productCode: payment.productCode,
    amount: payment.amount,
  });
  if (!statusMatchesPayment(gatewayStatus, {
    transactionUuid: payment.transactionUuid,
    productCode: payment.productCode,
    amount: payment.amount,
  })) {
    await setUnverified(transactionUuid, "eSewa status response did not match the pending payment.", gatewayStatus.status);
    return { status: "unverified", newlyActivated: false };
  }

  return finalizeGatewayOutcome(payment, {
    localStatus: mapEsewaStatus(gatewayStatus.status),
    gatewayStatus: gatewayStatus.status,
    esewaReferenceId: gatewayStatus.referenceId,
    gatewayTransactionId: gatewayStatus.referenceId,
    paymentMethodLabel: "eSewa",
  });
}

export async function processKhaltiPayment(input: {
  pidx?: string;
  transactionUuid?: string;
}): Promise<PaymentProcessingResult> {
  const payment = input.pidx
    ? await findPaymentByPidx(input.pidx)
    : input.transactionUuid
      ? await findPaymentByTransactionUuid(input.transactionUuid)
      : undefined;
  if (!payment) return { status: "not_found", newlyActivated: false };

  const alreadyResolved = await resolveAlreadyProcessedPayment(payment);
  if (alreadyResolved) return alreadyResolved;

  if (payment.paymentMethod !== "khalti") {
    await setUnverified(payment.transactionUuid, "Payment method did not match the Khalti verification flow.");
    return { status: "unverified", newlyActivated: false };
  }

  if (!hasValidStoredPackageSnapshot(payment)) {
    await setUnverified(payment.transactionUuid, "Stored payment amount does not match the server package catalogue.");
    return { status: "unverified", newlyActivated: false };
  }

  if (!payment.gatewayPidx) {
    await setUnverified(payment.transactionUuid, "Khalti checkout identifier was not recorded for this payment.");
    return { status: "unverified", newlyActivated: false };
  }
  if (input.pidx && input.pidx !== payment.gatewayPidx) {
    await setUnverified(payment.transactionUuid, "Khalti callback identifier did not match the pending payment.");
    return { status: "unverified", newlyActivated: false };
  }
  if (input.transactionUuid && input.transactionUuid !== payment.transactionUuid) {
    await setUnverified(payment.transactionUuid, "Khalti purchase order identifier did not match the pending payment.");
    return { status: "unverified", newlyActivated: false };
  }

  const config = getKhaltiConfig();
  if (payment.productCode !== config.productCode) {
    await setUnverified(payment.transactionUuid, "Payment environment does not match the configured Khalti environment.");
    return { status: "unverified", newlyActivated: false };
  }

  const lookup = await lookupKhaltiPayment(config, payment.gatewayPidx);
  if (!khaltiStatusMatchesPayment(lookup, { pidx: payment.gatewayPidx, amountNpr: payment.amount })) {
    await setUnverified(payment.transactionUuid, "Khalti lookup response did not match the pending payment.", lookup.status);
    return { status: "unverified", newlyActivated: false };
  }

  return finalizeGatewayOutcome(payment, {
    localStatus: mapKhaltiStatusToLocal(lookup),
    gatewayStatus: lookup.status,
    esewaReferenceId: null,
    gatewayTransactionId: lookup.transactionId,
    paymentMethodLabel: "Khalti",
  });
}

export async function cancelPendingBrandPayment(brandProfileId: string): Promise<
  | { cancelled: true }
  | { cancelled: false; reason: "none" | "unverified" | "activated"; subscriptionId?: string }
> {
  const db = getDatabase();
  const [pending] = await db
    .select(paymentSelectFields)
    .from(billingPayments)
    .where(and(
      eq(billingPayments.brandProfileId, brandProfileId),
      inArray(billingPayments.status, pendingStatuses),
    ))
    .limit(1);

  if (!pending) return { cancelled: false, reason: "none" };
  if (pending.status === "unverified") return { cancelled: false, reason: "unverified" };

  try {
    if (pending.paymentMethod === "esewa") {
      const checked = await processEsewaPayment(pending.transactionUuid);
      if (checked.status === "successful") {
        return { cancelled: false, reason: "activated", subscriptionId: checked.subscriptionId };
      }
      if (checked.status === "failed" || checked.status === "cancelled") {
        return { cancelled: true };
      }
    } else if (pending.paymentMethod === "khalti" && pending.gatewayPidx) {
      const checked = await processKhaltiPayment({
        pidx: pending.gatewayPidx,
        transactionUuid: pending.transactionUuid,
      });
      if (checked.status === "successful") {
        return { cancelled: false, reason: "activated", subscriptionId: checked.subscriptionId };
      }
      if (checked.status === "failed" || checked.status === "cancelled") {
        return { cancelled: true };
      }
    }
  } catch (error) {
    console.warn("Gateway check failed while cancelling a pending payment; cancelling locally.", {
      transactionUuid: pending.transactionUuid,
      error: error instanceof Error ? error.message : "Unknown gateway error",
    });
  }

  await db
    .update(billingPayments)
    .set({
      status: "cancelled",
      failureReason: "Cancelled by advertiser before completion.",
      updatedAt: new Date(),
    })
    .where(and(
      eq(billingPayments.id, pending.id),
      eq(billingPayments.status, "pending"),
    ));

  return { cancelled: true };
}

export async function reconcilePendingPayments(limit = 50) {
  const cutoff = new Date(Date.now() - 5 * 60 * 1000);
  const payments = await getDatabase()
    .select({
      transactionUuid: billingPayments.transactionUuid,
      paymentMethod: billingPayments.paymentMethod,
      gatewayPidx: billingPayments.gatewayPidx,
      packageName: billingPayments.packageName,
      amount: billingPayments.amount,
      id: billingPayments.id,
      brandProfileId: billingPayments.brandProfileId,
    })
    .from(billingPayments)
    .where(and(
      inArray(billingPayments.status, pendingStatuses),
      lte(billingPayments.createdAt, cutoff),
    ))
    .limit(limit);

  let successful = 0;
  let unresolved = 0;
  for (const payment of payments) {
    try {
      if (payment.paymentMethod === "khalti") {
        if (!payment.gatewayPidx) {
          await getDatabase()
            .update(billingPayments)
            .set({
              status: "failed",
              failureReason: "Khalti checkout was not initiated.",
              updatedAt: new Date(),
            })
            .where(and(
              eq(billingPayments.id, payment.id),
              inArray(billingPayments.status, pendingStatuses),
            ));
          unresolved += 1;
          continue;
        }
        const result = await processKhaltiPayment({
          pidx: payment.gatewayPidx,
          transactionUuid: payment.transactionUuid,
        });
        if (result.status === "successful") successful += 1;
        else unresolved += 1;
      } else {
        const result = await processEsewaPayment(payment.transactionUuid);
        if (result.status === "successful") successful += 1;
        else unresolved += 1;
      }
    } catch (error) {
      console.error("Could not reconcile a pending payment.", {
        paymentMethod: payment.paymentMethod,
        transactionUuid: payment.transactionUuid,
        error: error instanceof Error ? error.message : "Unknown status verification error.",
      });
      unresolved += 1;
    }
  }

  return { checked: payments.length, successful, unresolved };
}

export const reconcilePendingEsewaPayments = reconcilePendingPayments;

export function getBrandPaymentRedirectUrl(requestUrl: string, status: string) {
  let origin = new URL(requestUrl).origin;
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      origin = new URL(appUrl).origin;
    } catch {
      console.error("APP_URL is invalid while handling payment callback.");
    }
  }
  return new URL(`/brand/dashboard?payment=${encodeURIComponent(status)}`, origin);
}
