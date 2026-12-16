import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { userNotifications } from "@/lib/db/schema";

const markReadSchema = z.union([
  z.object({ notificationId: z.string().uuid() }),
  z.object({ markAllAsRead: z.literal(true) }),
]);

const NOTIFICATION_PAGE_SIZE = 25;

export async function GET(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to view notifications." }, { status: 401 });
  }

  const db = getDatabase();
  const url = new URL(request.url);
  const summaryOnly = url.searchParams.get("summary") === "1";
  const offset = Number(url.searchParams.get("offset") ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return NextResponse.json({ error: "Notification page is invalid." }, { status: 400 });
  }

  const [unread] = await db
    .select({ count: sql<number>`count(*)::integer` })
    .from(userNotifications)
    .where(and(
      eq(userNotifications.userId, session.user.id),
      isNull(userNotifications.readAt),
    ));

  if (summaryOnly) {
    return NextResponse.json(
      { unreadCount: unread?.count ?? 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const notifications = await db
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
    .orderBy(desc(userNotifications.createdAt), desc(userNotifications.id))
    .limit(NOTIFICATION_PAGE_SIZE + 1)
    .offset(offset);

  const hasMore = notifications.length > NOTIFICATION_PAGE_SIZE;
  return NextResponse.json(
    {
      notifications: notifications.slice(0, NOTIFICATION_PAGE_SIZE),
      unreadCount: unread?.count ?? 0,
      hasMore,
    },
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

  if ("markAllAsRead" in parsed.data) {
    const updated = await getDatabase()
      .update(userNotifications)
      .set({ readAt: new Date() })
      .where(and(
        eq(userNotifications.userId, session.user.id),
        isNull(userNotifications.readAt),
      ))
      .returning({ id: userNotifications.id });
    return NextResponse.json({ markedAllAsRead: true, updatedCount: updated.length });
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
