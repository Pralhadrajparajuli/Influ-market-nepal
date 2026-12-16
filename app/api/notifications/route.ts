import { and, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { userNotifications } from "@/lib/db/schema";

const markReadSchema = z.object({ notificationId: z.string().uuid() });

export async function GET(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to view notifications." }, { status: 401 });
  }

  const db = getDatabase();
  const [notifications, [unread]] = await Promise.all([
    db
      .select({
        id: userNotifications.id,
        type: userNotifications.type,
        title: userNotifications.title,
        message: userNotifications.message,
        readAt: userNotifications.readAt,
        createdAt: userNotifications.createdAt,
      })
      .from(userNotifications)
      .where(eq(userNotifications.userId, session.user.id))
      .orderBy(desc(userNotifications.createdAt))
      .limit(25),
    db
      .select({ count: sql<number>`count(*)::integer` })
      .from(userNotifications)
      .where(and(
        eq(userNotifications.userId, session.user.id),
        sql`${userNotifications.readAt} IS NULL`,
      )),
  ]);

  return NextResponse.json(
    { notifications, unreadCount: unread?.count ?? 0 },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to update notifications." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a valid notification." }, { status: 400 });
  }

  const [notification] = await getDatabase()
    .update(userNotifications)
    .set({ readAt: new Date() })
    .where(and(
      eq(userNotifications.id, parsed.data.notificationId),
      eq(userNotifications.userId, session.user.id),
    ))
    .returning({ id: userNotifications.id });
  if (!notification) {
    return NextResponse.json({ error: "Notification not found." }, { status: 404 });
  }

  return NextResponse.json({ markedRead: true });
}
