"use client";

import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { formControlClassName } from "./tailwind-classes";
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
};

function formatMessageTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function CreatorChat({ conversationId, viewerUserId }: CreatorChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [notice, setNotice] = useState("");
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

  return (
    <section className="overflow-hidden rounded-md border border-stone-200 bg-white" aria-labelledby="creator-chat-title">
      <header className="border-b border-stone-200 px-4 py-3.5">
        <h2 id="creator-chat-title" className="text-[12px] font-bold text-ink">Partnership messages</h2>
        <p className="mt-1 text-[9px] text-stone-500">Only you and the other account in this conversation can see these messages.</p>
      </header>

      <div className="max-h-[420px] min-h-32 space-y-3 overflow-y-auto bg-[#faf9f5] p-4" aria-live="polite" aria-relevant="additions">
        {isLoading ? (
          <p className="py-8 text-center text-[10px] text-stone-500" role="status">Loading messages…</p>
        ) : messages.length ? (
          messages.map((message) => {
            const isOwnMessage = message.senderUserId === viewerUserId;
            return (
              <article
                key={message.id}
                className={`max-w-[88%] rounded-md border px-3 py-2.5 ${
                  isOwnMessage ? "ml-auto border-lime-strong bg-lime/20" : "mr-auto border-stone-200 bg-white"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-4">
                  <p className="text-[9px] font-bold text-stone-700">{isOwnMessage ? "You" : message.senderName}</p>
                  <time className="text-[8px] text-stone-400" dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
                </div>
                <p className="whitespace-pre-wrap text-[10px] leading-5 text-stone-600">{message.body}</p>
              </article>
            );
          })
        ) : (
          <p className="py-8 text-center text-[10px] text-stone-500">No messages yet. Send the first message to start the conversation.</p>
        )}
      </div>

      <div className="border-t border-stone-200 p-4">
        <form className="flex items-end gap-2" noValidate onSubmit={handleSubmit(onSubmit)}>
          <label className="sr-only" htmlFor="chat-message">Write a message</label>
          <textarea
            className={`${formControlClassName} min-h-12 flex-1 resize-y`}
            id="chat-message"
            placeholder="Write a message..."
            rows={1}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? "chat-message-error" : undefined}
            {...register("message")}
          />
          <button
            className="grid size-10 shrink-0 place-items-center rounded bg-ink text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:bg-stone-300"
            type="submit"
            aria-label="Send message"
            disabled={!draft?.trim() || isSending}
          >
            <Send size={14} aria-hidden="true" />
          </button>
        </form>
        {errors.message && <p className="mt-2 text-[9px] text-red-700" id="chat-message-error" role="alert">{errors.message.message}</p>}
        {notice && <p className="mt-2 text-[9px] text-red-700" role="alert">{notice}</p>}
      </div>
    </section>
  );
}
