import { sql } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import { sendPendingNotificationEmails } from "@/lib/notification-email";
import { reconcilePendingEsewaPayments } from "@/lib/billing";

export async function runSubscriptionMaintenance() {
  const paymentReconciliation = await reconcilePendingEsewaPayments();
  const db = getDatabase();

  const expiredResult = await db.execute(sql<{ notificationCount: number }>`
    WITH expired_subscriptions AS (
      UPDATE brand_subscriptions
      SET status = 'expired', updated_at = now()
      WHERE status = 'active' AND expires_at <= now()
      RETURNING id, brand_profile_id, package_name, expires_at
    ),
    expiration_notifications AS (
      INSERT INTO user_notifications (user_id, event_key, type, title, message)
      SELECT
        brand_profiles.user_id,
        'subscription-expired:' || expired_subscriptions.id::text,
        'subscription_expired',
        'Subscription expired',
        expired_subscriptions.package_name || ' access expired. Profiles unlocked with this package are now locked; purchase a package to unlock profiles again. Existing conversations remain available.'
      FROM expired_subscriptions
      INNER JOIN brand_profiles ON brand_profiles.id = expired_subscriptions.brand_profile_id
      ON CONFLICT (user_id, event_key) DO NOTHING
      RETURNING id
    )
    SELECT count(*)::integer AS "notificationCount" FROM expiration_notifications
  `);

  const remindersResult = await db.execute(sql<{ notificationCount: number }>`
    WITH reminder_events AS (
      SELECT
        brand_profiles.user_id,
        'subscription-reminder-24h:' || subscriptions.id::text AS event_key,
        'subscription_expiring' AS type,
        'Subscription expires in 24 hours' AS title,
        subscriptions.package_name || ' access expires within 24 hours. Profiles unlocked with this package will lock at expiry; a new package grants a new profile allowance. Existing conversations remain available.' AS message
      FROM brand_subscriptions AS subscriptions
      INNER JOIN brand_profiles ON brand_profiles.id = subscriptions.brand_profile_id
      WHERE subscriptions.status = 'active'
        AND subscriptions.expires_at > now()
        AND subscriptions.expires_at <= now() + INTERVAL '24 hours'
      UNION ALL
      SELECT
        brand_profiles.user_id,
        'subscription-reminder-12h:' || subscriptions.id::text,
        'subscription_expiring',
        'Subscription expires in 12 hours',
        subscriptions.package_name || ' access expires within 12 hours. Profiles unlocked with this package will lock at expiry; a new package grants a new profile allowance. Existing conversations remain available.'
      FROM brand_subscriptions AS subscriptions
      INNER JOIN brand_profiles ON brand_profiles.id = subscriptions.brand_profile_id
      WHERE subscriptions.status = 'active'
        AND subscriptions.expires_at > now()
        AND subscriptions.expires_at <= now() + INTERVAL '12 hours'
      UNION ALL
      SELECT
        brand_profiles.user_id,
        'subscription-reminder-1h:' || subscriptions.id::text,
        'subscription_expiring',
        'Subscription expires in 1 hour',
        subscriptions.package_name || ' access expires within 1 hour. Profiles unlocked with this package will lock at expiry; a new package grants a new profile allowance. Existing conversations remain available.'
      FROM brand_subscriptions AS subscriptions
      INNER JOIN brand_profiles ON brand_profiles.id = subscriptions.brand_profile_id
      WHERE subscriptions.status = 'active'
        AND subscriptions.expires_at > now()
        AND subscriptions.expires_at <= now() + INTERVAL '1 hour'
    ),
    inserted_notifications AS (
      INSERT INTO user_notifications (user_id, event_key, type, title, message)
      SELECT user_id, event_key, type, title, message
      FROM reminder_events
      ON CONFLICT (user_id, event_key) DO NOTHING
      RETURNING id
    )
    SELECT count(*)::integer AS "notificationCount" FROM inserted_notifications
  `);

  const emailDelivery = await sendPendingNotificationEmails();
  return {
    paymentReconciliation,
    expiredNotifications: expiredResult.rows[0]?.notificationCount ?? 0,
    reminderNotifications: remindersResult.rows[0]?.notificationCount ?? 0,
    emailDelivery,
  };
}
