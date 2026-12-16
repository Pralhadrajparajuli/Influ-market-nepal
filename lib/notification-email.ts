import { and, asc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import { user, userNotifications } from "@/lib/db/schema";

const MAX_EMAIL_ATTEMPTS = 8;
const CLAIM_TIMEOUT_MS = 10 * 60 * 1000;

export async function sendPendingNotificationEmails(limit = 50) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    return { sent: 0, failed: 0, skipped: true };
  }

  const db = getDatabase();
  const staleClaimTime = new Date(Date.now() - CLAIM_TIMEOUT_MS);
  await db
    .update(userNotifications)
    .set({ emailStatus: "pending", emailClaimedAt: null })
    .where(and(
      eq(userNotifications.emailStatus, "sending"),
      lt(userNotifications.emailClaimedAt, staleClaimTime),
    ));

  const candidates = await db
    .select({
      id: userNotifications.id,
      eventKey: userNotifications.eventKey,
      title: userNotifications.title,
      message: userNotifications.message,
      email: user.email,
    })
    .from(userNotifications)
    .innerJoin(user, eq(user.id, userNotifications.userId))
    .where(and(
      or(
        eq(userNotifications.emailStatus, "pending"),
        eq(userNotifications.emailStatus, "failed"),
      ),
      lt(userNotifications.emailAttempts, MAX_EMAIL_ATTEMPTS),
    ))
    .orderBy(asc(userNotifications.createdAt))
    .limit(limit);

  let sent = 0;
  let failed = 0;

  for (const notification of candidates) {
    const [claimed] = await db
      .update(userNotifications)
      .set({
        emailStatus: "sending",
        emailClaimedAt: new Date(),
        emailAttempts: sql`${userNotifications.emailAttempts} + 1`,
        emailLastError: null,
      })
      .where(and(
        eq(userNotifications.id, notification.id),
        inArray(userNotifications.emailStatus, ["pending", "failed"]),
        lt(userNotifications.emailAttempts, MAX_EMAIL_ATTEMPTS),
      ))
      .returning({ id: userNotifications.id });
    if (!claimed) continue;

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": notification.eventKey,
        },
        body: JSON.stringify({
          from,
          to: [notification.email],
          subject: notification.title,
          text: notification.message,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        throw new Error(`Resend rejected the email with HTTP ${response.status}.`);
      }

      await db
        .update(userNotifications)
        .set({
          emailStatus: "sent",
          emailClaimedAt: null,
          emailSentAt: new Date(),
          emailLastError: null,
        })
        .where(and(
          eq(userNotifications.id, notification.id),
          eq(userNotifications.emailStatus, "sending"),
        ));
      sent += 1;
    } catch (error) {
      const failure = error instanceof Error ? error.message : "Email delivery failed.";
      console.error("Could not deliver subscription notification email.", {
        notificationId: notification.id,
        error: failure,
      });
      await db
        .update(userNotifications)
        .set({
          emailStatus: "failed",
          emailClaimedAt: null,
          emailLastError: failure.slice(0, 500),
        })
        .where(and(
          eq(userNotifications.id, notification.id),
          eq(userNotifications.emailStatus, "sending"),
        ));
      failed += 1;
    }
  }

  return { sent, failed, skipped: false };
}
