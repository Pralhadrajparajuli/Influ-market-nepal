import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeAdmin } from "@/lib/admin";
import { getDatabase } from "@/lib/db";
import { user, userNotifications } from "@/lib/db/schema";

const retrySchema = z.object({
  action: z.literal("retry_email"),
  notificationId: z.string().uuid(),
});

export async function GET(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  const notifications = await getDatabase()
    .select({
      id: userNotifications.id,
      userId: userNotifications.userId,
      userEmail: user.email,
      eventKey: userNotifications.eventKey,
      type: userNotifications.type,
      title: userNotifications.title,
      message: userNotifications.message,
      readAt: userNotifications.readAt,
      emailStatus: userNotifications.emailStatus,
      emailAttempts: userNotifications.emailAttempts,
      emailLastError: userNotifications.emailLastError,
      createdAt: userNotifications.createdAt,
    })
    .from(userNotifications)
    .innerJoin(user, eq(user.id, userNotifications.userId))
    .orderBy(desc(userNotifications.createdAt))
    .limit(250);

  return NextResponse.json({ notifications }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = retrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a failed notification to retry." }, { status: 400 });
  }

  const queued = await getDatabase().execute(sql<{ id: string }>`
    WITH queued_notification AS (
      UPDATE user_notifications
      SET email_status = 'pending',
          email_attempts = 0,
          email_claimed_at = NULL,
          email_last_error = NULL
      WHERE id = ${parsed.data.notificationId}
        AND email_status = 'failed'
      RETURNING id, user_id
    ),
    inserted_activity AS (
      INSERT INTO admin_activity_logs (
        actor_user_id, actor_email, target_user_id, target_user_email, action, details
      )
      SELECT
        ${authorization.session.user.id},
        ${authorization.session.user.email},
        queued_notification.user_id,
        account.email,
        'notification_email_retry_queued',
        jsonb_build_object('notificationId', queued_notification.id::text)
      FROM queued_notification
      INNER JOIN "user" AS account ON account.id = queued_notification.user_id
      RETURNING id
    )
    SELECT id::text AS id FROM queued_notification
  `);
  if (!queued.rows[0]) {
    return NextResponse.json({ error: "Only failed notification emails can be retried." }, { status: 409 });
  }
  return NextResponse.json({ queued: true });
}
