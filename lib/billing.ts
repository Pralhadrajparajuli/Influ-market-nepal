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
  productCode: string;
  transactionUuid: string;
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

async function findPayment(transactionUuid: string): Promise<PaymentRecord | undefined> {
  const [payment] = await getDatabase()
    .select({
      id: billingPayments.id,
      brandProfileId: billingPayments.brandProfileId,
      packageId: billingPayments.packageId,
      packageName: billingPayments.packageName,
      amount: billingPayments.amount,
      durationDays: billingPayments.durationDays,
      profileLimit: billingPayments.profileLimit,
      productCode: billingPayments.productCode,
      transactionUuid: billingPayments.transactionUuid,
      status: billingPayments.status,
      createdAt: billingPayments.createdAt,
    })
    .from(billingPayments)
    .where(eq(billingPayments.transactionUuid, transactionUuid))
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

async function applyGatewayStatus(payment: PaymentRecord, status: EsewaTransactionStatus) {
  const db = getDatabase();
  if (status.status === "COMPLETE") {
    const plan = getSubscriptionPackage(payment.packageId);
    if (
      !plan ||
      !matchesSubscriptionPackageName(payment.packageId, payment.packageName) ||
      payment.amount < 1 ||
      payment.durationDays < 1 ||
      payment.profileLimit < 1
    ) {
      await setUnverified(payment.transactionUuid, "Stored package details do not match the server package catalogue.", status.status);
      return { status: "unverified", newlyActivated: false } satisfies PaymentProcessingResult;
    }

    const result = await db.execute(sql<ActivationRow>`
      WITH updated_payment AS (
        UPDATE billing_payments
        SET status = 'successful',
            esewa_reference_id = ${status.referenceId},
            gateway_status = 'COMPLETE',
            verified_at = now(),
            failure_reason = NULL,
            updated_at = now()
        WHERE transaction_uuid = ${payment.transactionUuid}
          AND status IN ('pending', 'unverified')
        RETURNING id, brand_profile_id, transaction_uuid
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
          'Your NPR ' || ${payment.amount}::text || ' eSewa payment for ' || ${plan.name} || ' was verified.'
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
      } satisfies PaymentProcessingResult;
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
      } satisfies PaymentProcessingResult;
    }

    return { status: "unverified", newlyActivated: false } satisfies PaymentProcessingResult;
  }

  let localStatus: PaymentProcessingResult["status"];
  switch (status.status) {
    case "PENDING":
      localStatus = "pending";
      break;
    case "NOT_FOUND":
      localStatus = "failed";
      break;
    case "CANCELED":
      localStatus = "cancelled";
      break;
    case "FULL_REFUND":
    case "PARTIAL_REFUND":
      localStatus = "failed";
      break;
    case "AMBIGUOUS":
      localStatus = "unverified";
      break;
    default:
      throw new Error(`Unsupported eSewa transaction status: ${status.status}`);
  }

  await db.transaction(async (tx) => {
    const [updatedPayment] = await tx
      .update(billingPayments)
      .set({
        status: localStatus,
        gatewayStatus: status.status,
        esewaReferenceId: status.referenceId,
        failureReason: localStatus === "failed" || localStatus === "cancelled" ? status.status : null,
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

    if (!updatedPayment || (localStatus !== "failed" && localStatus !== "cancelled")) return;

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
        cancelled: localStatus === "cancelled",
      }),
    }).onConflictDoNothing();
  });

  return { status: localStatus, newlyActivated: false };
}

export async function processEsewaPayment(
  transactionUuid: string,
  callback?: Record<string, unknown>,
): Promise<PaymentProcessingResult> {
  const payment = await findPayment(transactionUuid);
  if (!payment) return { status: "not_found", newlyActivated: false };

  if (payment.status === "successful") {
    const [subscription] = await getDatabase()
      .select({ id: brandSubscriptions.id })
      .from(brandSubscriptions)
      .where(eq(brandSubscriptions.transactionUuid, transactionUuid))
      .limit(1);
    return subscription
      ? { status: "successful", newlyActivated: false, subscriptionId: subscription.id }
      : { status: "unverified", newlyActivated: false };
  }
  if (!pendingStatuses.includes(payment.status as (typeof pendingStatuses)[number])) {
    return { status: payment.status as PaymentProcessingResult["status"], newlyActivated: false };
  }

  const plan = getSubscriptionPackage(payment.packageId);
  if (
    !plan ||
    !matchesSubscriptionPackageName(payment.packageId, payment.packageName) ||
    !Number.isSafeInteger(payment.amount) ||
    payment.amount < 1 ||
    payment.durationDays < 1 ||
    payment.profileLimit < 1
  ) {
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

  return applyGatewayStatus(payment, gatewayStatus);
}

export async function reconcilePendingEsewaPayments(limit = 50) {
  const cutoff = new Date(Date.now() - 5 * 60 * 1000);
  const payments = await getDatabase()
    .select({ transactionUuid: billingPayments.transactionUuid })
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
      const result = await processEsewaPayment(payment.transactionUuid);
      if (result.status === "successful") successful += 1;
      else unresolved += 1;
    } catch (error) {
      console.error("Could not reconcile an eSewa payment.", {
        transactionUuid: payment.transactionUuid,
        error: error instanceof Error ? error.message : "Unknown status verification error.",
      });
      unresolved += 1;
    }
  }

  return { checked: payments.length, successful, unresolved };
}
