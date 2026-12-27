"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MessageSquareText, Search } from "lucide-react";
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
  const [threadQuery, setThreadQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/conversations", { signal: controller.signal, cache: "no-store" })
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
        setSelectedConversationId((current) => {
          if (current && parsed.data.conversations.some((item) => item.id === current)) return current;
          if (initialConversationId && parsed.data.conversations.some((item) => item.id === initialConversationId)) {
            return initialConversationId;
          }
          return parsed.data.conversations[0]?.id ?? "";
        });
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

  const filteredConversations = useMemo(() => {
    const normalized = threadQuery.trim().toLowerCase();
    if (!normalized) return conversations;
    return conversations.filter((conversation) =>
      conversation.participantName.toLowerCase().includes(normalized) ||
      conversation.creatorUsername.toLowerCase().includes(normalized) ||
      (conversation.lastMessage ?? "").toLowerCase().includes(normalized),
    );
  }, [conversations, threadQuery]);

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedConversationId),
    [conversations, selectedConversationId],
  );

  return (
    <section
      className={`${viewerRole === "influencer" ? "mt-6" : ""} overflow-hidden rounded-xl border border-stone-200/90 bg-white shadow-[0_1px_2px_rgba(16,24,18,0.04)]`}
      aria-labelledby="inbox-title"
    >
      <h2 id="inbox-title" className="sr-only">Messages</h2>

      {notice && (
        <p className="border-b border-red-200 bg-red-50 px-5 py-3 text-[13px] text-red-800" role="alert">
          {notice}
        </p>
      )}

      {isLoading ? (
        <div className="px-6 py-16 text-center text-sm text-stone-500" role="status">
          Loading conversations...
        </div>
      ) : conversations.length ? (
        <div className="grid min-h-[540px] lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className={`flex flex-col border-stone-200/80 lg:border-r ${selectedConversation ? "hidden lg:flex" : "flex"}`}>
            <div className="border-b border-stone-100 p-3.5">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                <input
                  type="search"
                  value={threadQuery}
                  onChange={(event) => setThreadQuery(event.target.value)}
                  placeholder="Search conversations..."
                  aria-label="Search conversations"
                  className="h-9 w-full rounded-lg border border-stone-200 bg-[#fbfbf9] pl-8 pr-3 text-[13px] text-ink placeholder:text-stone-400 focus:border-[#14231a] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <ul className="flex-1 divide-y divide-stone-100 overflow-y-auto" aria-label="Conversations">
              {filteredConversations.map((conversation) => {
                const isSelected = selectedConversationId === conversation.id;
                return (
                  <li key={conversation.id}>
                    <button
                      className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition ${
                        isSelected
                          ? "bg-[#f2f5ee]"
                          : "bg-white hover:bg-stone-50"
                      }`}
                      type="button"
                      aria-current={isSelected ? "true" : undefined}
                      onClick={() => setSelectedConversationId(conversation.id)}
                    >
                      <span
                        className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                          isSelected
                            ? "bg-[#14231a] text-white"
                            : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {conversation.participantName.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[13.5px] font-semibold text-ink">
                            {conversation.participantName}
                          </span>
                          <time className="shrink-0 text-[11px] tabular-nums text-stone-400" dateTime={conversation.updatedAt}>
                            {new Date(conversation.updatedAt).toLocaleDateString()}
                          </time>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-stone-500">
                          {conversation.lastMessage ?? "No messages yet"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {filteredConversations.length === 0 && (
                <li className="px-4 py-8 text-center text-xs text-stone-500">
                  No conversations match your search.
                </li>
              )}
            </ul>
          </div>

          <div className={`flex min-h-[540px] flex-col ${selectedConversation ? "flex" : "hidden lg:flex"}`}>
            {selectedConversation ? (
              <>
                <div className="flex items-center border-b border-stone-100 px-3 py-2 lg:hidden">
                  <button
                    type="button"
                    onClick={() => setSelectedConversationId("")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-stone-600 hover:bg-stone-100 hover:text-ink"
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    All conversations
                  </button>
                </div>
                <div className="min-h-0 flex-1">
                  <CreatorChat
                    conversationId={selectedConversation.id}
                    viewerUserId={viewerUserId}
                    participantName={selectedConversation.participantName}
                    embedded
                  />
                </div>
              </>
            ) : (
              <div className="grid flex-1 place-items-center px-6 text-center">
                <div>
                  <MessageSquareText size={24} className="mx-auto text-stone-300" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-ink">Select a conversation</p>
                  <p className="mt-1 text-xs text-stone-500">Choose a thread from the left to read and send messages.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="px-6 py-14 text-center">
          <MessageSquareText size={24} className="mx-auto text-stone-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-ink">
            {viewerRole === "influencer" ? "No partnership messages yet" : "Your inbox is empty"}
          </p>
          <p className="mx-auto mt-1 max-w-[420px] text-[13px] text-stone-500">
            {viewerRole === "influencer"
              ? "Messages from hiring teams will appear here once a brand reaches out."
              : "Start a conversation from any accessible creator profile and it will appear here."}
          </p>
          {viewerRole === "brand" && (
            <Link
              className="mt-5 inline-flex h-9 items-center rounded-lg bg-[#14231a] px-4 text-[13px] font-medium text-white transition hover:bg-[#1e3528]"
              href="/brand/dashboard/creators"
            >
              Browse creators
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
