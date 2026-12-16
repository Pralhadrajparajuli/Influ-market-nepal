import type { Metadata } from "next";
import { headers } from "next/headers";
import { MessageSquareText } from "lucide-react";
import ConversationInbox from "../../../components/conversation-inbox";
import { getAuth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Messages | Influ Market",
  description: "Manage creator partnership conversations.",
  robots: { index: false, follow: false },
};

export default async function BrandMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ conversationId?: string }>;
}) {
  const [{ conversationId }, session] = await Promise.all([
    searchParams,
    getAuth().api.getSession({ headers: await headers() }),
  ]);
  if (!session) return null;

  return (
    <section aria-labelledby="brand-messages-title">
      <header className="mb-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#edf4df] px-3 py-1.5 text-[8px] font-bold tracking-[1.2px] text-green-900">
          <MessageSquareText size={12} aria-hidden="true" /> PARTNERSHIPS
        </span>
        <h1 id="brand-messages-title" className="mt-3 font-display text-[clamp(25px,3vw,34px)] font-semibold tracking-[-1px] text-ink">
          Messages
        </h1>
        <p className="mt-2 text-[10px] leading-5 text-stone-500">
          Keep your creator conversations and campaign discussions in one place.
        </p>
      </header>
      <ConversationInbox
        viewerUserId={session.user.id}
        viewerRole="brand"
        initialConversationId={conversationId}
      />
    </section>
  );
}
