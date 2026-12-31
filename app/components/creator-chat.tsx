"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Send } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

const chatMessageSchema = z.object({
  message: z.string().trim().min(1, "Write a message first.").max(2000, "Messages must be 2,000 characters or fewer."),
});

const messageSchema = z.object({
  id: z.string(),
  body: z.string(),
  createdAt: z.string(),
  senderUserId: z.string(),
  senderName: z.string(),
});

const messageListSchema = z.object({ messages: z.array(messageSchema) });
const postedMessageSchema = z.object({ message: messageSchema });

type ChatMessageValues = z.infer<typeof chatMessageSchema>;
type ChatMessage = z.infer<typeof messageSchema>;

type CreatorChatProps = {
  conversationId: string;
  viewerUserId: string;
  participantName?: string;
  embedded?: boolean;
};

function formatMessageTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function CreatorChat({
  conversationId,
  viewerUserId,
  participantName,
  embedded = false,
}: CreatorChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [notice, setNotice] = useState("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ChatMessageValues>({
    resolver: zodResolver(chatMessageSchema),
    defaultValues: { message: "" },
  });
  const draft = watch("message");

  useEffect(() => {
    const controller = new AbortController();
    setMessages([]);
    setIsLoading(true);
    setNotice("");

    void fetch(`/api/conversations/${conversationId}/messages`, { signal: controller.signal })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          const errorMessage =
            typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
              ? result.error
              : "Unable to load messages.";
          throw new Error(errorMessage);
        }
        const parsed = messageListSchema.safeParse(result);
        if (!parsed.success) throw new Error("The messages response was invalid.");
        setMessages(parsed.data.messages);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Could not load conversation messages.", error);
        setNotice(error instanceof Error ? error.message : "Unable to load messages.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [conversationId]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages.length, isLoading]);

  async function onSubmit({ message }: ChatMessageValues) {
    setIsSending(true);
    setNotice("");
    try {
      const response = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: message }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Unable to send your message.";
        setNotice(errorMessage);
        return;
      }

      const parsed = postedMessageSchema.safeParse(result);
      if (!parsed.success) {
        setNotice("The sent message response was invalid. Refresh to check the conversation.");
        return;
      }

      setMessages((current) => [...current, parsed.data.message]);
      reset();
    } catch (error) {
      console.error("Could not send conversation message.", error);
      setNotice("We couldn’t send your message. Check your connection and try again.");
    } finally {
      setIsSending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (draft?.trim() && !isSending) {
        void handleSubmit(onSubmit)();
      }
    }
  }

  return (
    <section
      className={`flex flex-col overflow-hidden bg-white ${
        embedded ? "h-full" : "rounded-2xl border border-[#dfe6d5] shadow-[0_2px_12px_rgba(20,35,26,0.04)]"
      }`}
      aria-labelledby="creator-chat-title"
    >
      <header className="flex items-center justify-between gap-3 border-b border-[#edf1e7] bg-[#fafcf8] px-5 py-3.5">
        <div className="min-w-0">
          <h2 id="creator-chat-title" className="truncate font-display text-sm font-semibold text-ink">
            {participantName ?? "Partnership messages"}
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Private thread visible only to participants
          </p>
        </div>
        <span className="hidden shrink-0 items-center rounded-full bg-[#edf4df] px-2.5 py-0.5 text-[11px] font-semibold text-[#14231a] sm:inline-flex">
          Direct thread
        </span>
      </header>

      <div
        ref={scrollContainerRef}
        className={`flex-1 space-y-3 overflow-y-auto bg-[#f5f7f2] p-4 sm:p-5 ${
          embedded ? "min-h-[260px]" : "max-h-[420px] min-h-[220px]"
        }`}
        aria-live="polite"
        aria-relevant="additions"
      >
        {isLoading ? (
          <p className="py-12 text-center text-xs text-stone-500" role="status">
            Loading messages...
          </p>
        ) : messages.length ? (
          messages.map((message) => {
            const isOwnMessage = message.senderUserId === viewerUserId;
            return (
              <article
                key={message.id}
                className={`max-w-[82%] px-3.5 py-2.5 shadow-[0_1px_2px_rgba(20,35,26,0.04)] ${
                  isOwnMessage
                    ? "ml-auto rounded-2xl rounded-br-sm bg-[#14231a] text-white"
                    : "mr-auto rounded-2xl rounded-bl-sm border border-[#dfe6d5] bg-white text-ink"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-4">
                  <p className={`text-[11px] font-semibold ${isOwnMessage ? "text-lime" : "text-stone-500"}`}>
                    {isOwnMessage ? "You" : message.senderName}
                  </p>
                  <time
                    className={`text-[11px] tabular-nums ${isOwnMessage ? "text-white/60" : "text-stone-400"}`}
                    dateTime={message.createdAt}
                  >
                    {formatMessageTime(message.createdAt)}
                  </time>
                </div>
                <p className={`whitespace-pre-wrap text-[13.5px] leading-relaxed ${isOwnMessage ? "text-white" : "text-ink"}`}>
                  {message.body}
                </p>
              </article>
            );
          })
        ) : (
          <p className="py-12 text-center text-[13px] text-stone-500">
            No messages yet. Send the first note to start the conversation.
          </p>
        )}
      </div>

      <div className="border-t border-[#edf1e7] bg-white p-3.5 sm:p-4">
        <form className="flex items-end gap-2.5" noValidate onSubmit={handleSubmit(onSubmit)}>
          <label className="sr-only" htmlFor="chat-message">Write a message</label>
          <textarea
            className="min-h-[42px] max-h-32 flex-1 resize-none rounded-xl border border-[#d5dec9] bg-[#fafcf8] px-3.5 py-2.5 text-[13.5px] leading-5 text-ink placeholder:text-stone-400 focus:border-[#14231a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14231a]/10"
            id="chat-message"
            placeholder="Write a message... (Enter to send)"
            rows={1}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? "chat-message-error" : undefined}
            onKeyDown={handleComposerKeyDown}
            {...register("message")}
          />
          <button
            className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#14231a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#1f3729] disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500"
            type="submit"
            aria-label="Send message"
            disabled={!draft?.trim() || isSending}
          >
            <Send size={14} aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
        {errors.message && (
          <p className="mt-2 text-xs text-red-700" id="chat-message-error" role="alert">
            {errors.message.message}
          </p>
        )}
        {notice && (
          <p className="mt-2 text-xs text-red-700" role="alert">
            {notice}
          </p>
        )}
      </div>
    </section>
  );
}
