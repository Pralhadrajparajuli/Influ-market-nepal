import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { createNewMessageNotification } from "@/lib/notification-events";
import {
  brandProfiles,
  conversations,
  creatorProfiles,
  messages,
  user,
  userNotifications,
} from "@/lib/db/schema";

const messageSchema = z.object({
  body: z.string().trim().min(1, "Write a message first.").max(2000, "Messages must be 2,000 characters or fewer."),
});

type RouteContext = {
  params: Promise<{ conversationId: string }>;
};

async function getAuthorizedConversation(request: Request, conversationId: string) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return { response: NextResponse.json({ error: "Sign in to view messages." }, { status: 401 }) };
  }

  const parsedId = z.string().uuid().safeParse(conversationId);
  if (!parsedId.success) {
    return { response: NextResponse.json({ error: "Conversation ID is invalid." }, { status: 400 }) };
  }

  const db = getDatabase();
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, parsedId.data))
    .limit(1);

  if (!conversation) {
    return { response: NextResponse.json({ error: "Conversation not found." }, { status: 404 }) };
  }

  const profile = session.user.role === "USER" && session.user.accountType === "ADVERTISER"
    ? (await db.select({ id: brandProfiles.id }).from(brandProfiles).where(and(
        eq(brandProfiles.id, conversation.brandProfileId),
        eq(brandProfiles.userId, session.user.id),
      )).limit(1))[0]
    : session.user.role === "USER" && session.user.accountType === "INFLUENCER"
      ? (await db.select({ id: creatorProfiles.id }).from(creatorProfiles).where(and(
          eq(creatorProfiles.id, conversation.creatorProfileId),
          eq(creatorProfiles.userId, session.user.id),
        )).limit(1))[0]
      : undefined;

  if (!profile) {
    return { response: NextResponse.json({ error: "You do not have access to this conversation." }, { status: 403 }) };
  }

  return { db, session, conversation };
}

export async function GET(request: Request, { params }: RouteContext) {
  const { conversationId } = await params;
  const authorized = await getAuthorizedConversation(request, conversationId);
  if ("response" in authorized) return authorized.response;

  const items = await authorized.db
    .select({
      id: messages.id,
      body: messages.body,
      createdAt: messages.createdAt,
      senderUserId: messages.senderUserId,
      senderName: user.name,
    })
    .from(messages)
    .innerJoin(user, eq(user.id, messages.senderUserId))
    .where(eq(messages.conversationId, authorized.conversation.id))
    .orderBy(asc(messages.createdAt))
    .limit(200);

  return NextResponse.json({ messages: items });
}

export async function POST(request: Request, { params }: RouteContext) {
  const { conversationId } = await params;
  const authorized = await getAuthorizedConversation(request, conversationId);
  if ("response" in authorized) return authorized.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Message is invalid." }, { status: 400 });
  }

  try {
    const savedMessage = await authorized.db.transaction(async (tx) => {
      const [message] = await tx.insert(messages).values({
        conversationId: authorized.conversation.id,
        senderUserId: authorized.session.user.id,
        body: parsed.data.body,
      }).returning({
        id: messages.id,
        body: messages.body,
        createdAt: messages.createdAt,
        senderUserId: messages.senderUserId,
      });

      if (!message) {
        throw new Error("Message save did not return a message.");
      }

      const [recipient] = authorized.session.user.accountType === "ADVERTISER"
        ? await tx
            .select({ userId: creatorProfiles.userId })
            .from(creatorProfiles)
            .where(eq(creatorProfiles.id, authorized.conversation.creatorProfileId))
            .limit(1)
        : await tx
            .select({ userId: brandProfiles.userId })
            .from(brandProfiles)
            .where(eq(brandProfiles.id, authorized.conversation.brandProfileId))
            .limit(1);
      if (!recipient) {
        throw new Error("The other conversation participant could not be found.");
      }

      await tx.insert(userNotifications).values({
        userId: recipient.userId,
        ...createNewMessageNotification({
          messageId: message.id,
          senderName: authorized.session.user.name,
          body: parsed.data.body,
        }),
      }).onConflictDoNothing();

      await tx.update(conversations)
        .set({ updatedAt: new Date() })
        .where(eq(conversations.id, authorized.conversation.id));

      return message;
    });

    return NextResponse.json({
      message: { ...savedMessage, senderName: authorized.session.user.name },
    }, { status: 201 });
  } catch (error) {
    console.error("Failed to save conversation message.", error);
    return NextResponse.json({ error: "Unable to send your message right now." }, { status: 500 });
  }
}
