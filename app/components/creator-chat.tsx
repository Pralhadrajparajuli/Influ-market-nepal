"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

const chatMessageSchema = z.object({
  message: z.string().trim().min(1, "Write a message first.").max(500, "Messages must be 500 characters or fewer."),
});

type ChatMessageValues = z.infer<typeof chatMessageSchema>;

type ChatMessage = {
  id: number;
  author: "Brightside Studio" | "Maya Chen";
  time: string;
  text: string;
};

const sampleMessages: ChatMessage[] = [
  {
    id: 1,
    author: "Brightside Studio",
    time: "10:14 AM",
    text: "Hi Maya! We love your mindful morning routines. Are you open to a spring wellness collaboration?",
  },
  {
    id: 2,
    author: "Maya Chen",
    time: "10:32 AM",
    text: "Thank you for reaching out! I’d love to hear more about the campaign and what you have in mind.",
  },
];

export default function CreatorChat() {
  const [messages, setMessages] = useState(sampleMessages);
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

  function onSubmit({ message }: ChatMessageValues) {
    setMessages((current) => [
      ...current,
      {
        id: Date.now(),
        author: "Brightside Studio",
        time: "Now",
        text: message,
      },
    ]);
    reset();
  }

  return (
    <section className="overflow-hidden rounded-md border border-stone-200 bg-white" aria-labelledby="creator-chat-title">
      <header className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5">
        <div>
          <h2 id="creator-chat-title" className="text-[12px] font-bold text-ink">Partnership chat</h2>
          <p className="mt-1 text-[9px] text-stone-500">Brightside Studio · sample conversation</p>
        </div>
        <span className="rounded-full bg-lime/30 px-2.5 py-1 text-[8px] font-bold tracking-wide text-green-950">PREVIEW</span>
      </header>

      <div className="max-h-[320px] space-y-3 overflow-y-auto bg-[#faf9f5] p-4" aria-live="polite" aria-relevant="additions">
        {messages.map((message, index) => {
          const isBrand = message.author === "Brightside Studio";
          return (
            <article
              key={message.id}
              className={`max-w-[88%] rounded-md border px-3 py-2.5 ${
                isBrand ? "mr-auto border-stone-200 bg-white" : "ml-auto border-lime-strong bg-lime/20"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-4">
                <p className="text-[9px] font-bold text-stone-700">{index > 1 ? "You" : message.author}</p>
                <time className="text-[8px] text-stone-400">{message.time}</time>
              </div>
              <p className="text-[10px] leading-5 text-stone-600">{message.text}</p>
            </article>
          );
        })}
      </div>

      <div className="border-t border-stone-200 p-4">
        <p className="mb-3 text-[9px] leading-4 text-stone-500">
          Demo only: messages stay in this browser preview and are not delivered or saved.
        </p>
        <form className="flex items-end gap-2" noValidate onSubmit={handleSubmit(onSubmit)}>
          <label className="sr-only" htmlFor="chat-message">Write a message</label>
          <textarea
            className="min-h-10 flex-1 resize-y rounded border border-stone-300 bg-white px-3 py-2 text-[10px] text-ink placeholder:text-stone-400 focus:border-[#91aa52] focus:outline-none focus:ring-4 focus:ring-lime/20"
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
            aria-label="Add message to local preview"
            disabled={!draft?.trim()}
          >
            <Send size={14} aria-hidden="true" />
          </button>
        </form>
        {errors.message && <p className="mt-2 text-[9px] text-red-700" id="chat-message-error" role="alert">{errors.message.message}</p>}
      </div>
    </section>
  );
}
