"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MessageCircle, X } from "lucide-react";
import { z } from "zod";
import CreatorChat from "./creator-chat";

const conversationSchema = z.object({
  id: z.string().uuid(),
  participantName: z.string(),
  creatorUsername: z.string(),
  updatedAt: z.string(),
  lastMessage: z.string().nullable(),
});

const conversationsResponseSchema = z.object({
  conversations: z.array(conversationSchema),
});

type ConversationSummary = z.infer<typeof conversationSchema>;

type ConversationInboxProps = {
  viewerUserId: string;
  viewerRole: "brand" | "influencer";
  initialConversationId?: string;
};

export default function ConversationInbox({
  viewerUserId,
  viewerRole,
  initialConversationId,
}: ConversationInboxProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState(initialConversationId ?? "");
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/conversations", { signal: controller.signal })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          const errorMessage =
            typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
              ? result.error
              : "Unable to load your conversations.";
          throw new Error(errorMessage);
        }

        const parsed = conversationsResponseSchema.safeParse(result);
        if (!parsed.success) throw new Error("The conversations response was invalid.");
        setConversations(parsed.data.conversations);
        setSelectedConversationId((current) =>
          current || initialConversationId || "",
        );
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Could not load conversations.", error);
        setNotice(error instanceof Error ? error.message : "Unable to load your conversations.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [initialConversationId]);

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedConversationId),
    [conversations, selectedConversationId],
  );
  const accentClasses = viewerRole === "influencer"
    ? "bg-[#f0e9f4] text-[#704b76]"
    : "bg-lime/25 text-green-950";
  const selectedConversationClasses = viewerRole === "influencer" ? "bg-[#f7f1f8]" : "bg-lime/15";

  return (
    <section className="mt-7 rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_16px_44px_rgba(38,42,32,.06)] sm:p-6" aria-labelledby="inbox-title">
      <header className="mb-5 flex items-center gap-3">
        <span className={`grid size-10 place-items-center rounded-full ${accentClasses}`}>
          <MessageCircle size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 id="inbox-title" className="font-display text-[20px] font-semibold tracking-[-.6px] text-ink">Messages</h2>
          <p className="mt-1 text-[9px] text-stone-500">Your partnership notifications</p>
        </div>
      </header>

      {notice && <p className="mb-3 rounded border border-red-200 bg-red-50 p-3 text-[10px] text-red-800" role="alert">{notice}</p>}

      {isLoading ? (
        <p className="py-4 text-[10px] text-stone-500" role="status">Loading messages…</p>
      ) : conversations.length ? (
        <ul className="space-y-2" aria-label="Conversation notifications">
          {conversations.map((conversation) => {
            const isSelected = selectedConversationId === conversation.id;
            return (
              <li className="overflow-hidden rounded-xl" key={conversation.id}>
                <button
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-4 text-left transition ${
                    isSelected
                      ? `border-stone-200 ${selectedConversationClasses}`
                      : "border-stone-200 bg-[#fbfcf9] hover:border-[#c9d7bb] hover:bg-[#f6f9f2]"
                  }`}
                  type="button"
                  aria-expanded={isSelected}
                  onClick={() => setSelectedConversationId(conversation.id)}
                >
                  <span className={`grid size-10 shrink-0 place-items-center rounded-full ${accentClasses}`}>
                    <MessageCircle size={17} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10px] font-bold text-ink">{conversation.participantName}</span>
                    <span className="mt-1 block truncate text-[9px] text-stone-500">
                      {conversation.lastMessage ?? "No messages yet. Open to start the conversation."}
                    </span>
                  </span>
                  <time className="shrink-0 text-[8px] text-stone-400" dateTime={conversation.updatedAt}>
                    {new Date(conversation.updatedAt).toLocaleDateString()}
                  </time>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-xl border border-stone-200 bg-[#fbfcf9] px-4 py-5">
          <p className="text-[11px] font-semibold text-ink">
            {viewerRole === "influencer" ? "No partnership messages yet" : "Your inbox is ready"}
          </p>
          <p className="mt-2 max-w-[440px] text-[10px] leading-5 text-stone-500">
            {viewerRole === "influencer"
              ? "Messages from hiring teams will appear here."
              : "Start a partnership conversation and messages will appear here."}
          </p>
          {viewerRole === "brand" && (
            <Link className="mt-3 inline-block text-[9px] font-bold text-green-900 underline underline-offset-4" href="#creator-marketplace-title">
              Browse creator profiles
            </Link>
          )}
        </div>
      )}

      {selectedConversation && (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[10px] font-semibold text-stone-600">
              Conversation with {selectedConversation.participantName}
            </p>
            <button
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[9px] font-semibold text-stone-500 hover:bg-stone-100 hover:text-ink"
              type="button"
              onClick={() => setSelectedConversationId("")}
            >
              <X size={13} aria-hidden="true" /> Close
            </button>
          </div>
          <CreatorChat conversationId={selectedConversation.id} viewerUserId={viewerUserId} />
        </div>
      )}
    </section>
  );
}
