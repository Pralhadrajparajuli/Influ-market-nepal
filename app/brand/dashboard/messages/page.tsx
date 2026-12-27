import type { Metadata } from "next";
import { headers } from "next/headers";
import ConversationInbox from "../../../components/conversation-inbox";
import { getAuth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Messages | Hiring Workspace | Influ Market",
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
    <section className="space-y-6" aria-labelledby="brand-messages-title">
      <div>
        <h1 id="brand-messages-title" className="font-display text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
          Messages
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          Direct partnership conversations and campaign outreach threads.
        </p>
      </div>
      <ConversationInbox
        viewerUserId={session.user.id}
        viewerRole="brand"
        initialConversationId={conversationId}
      />
    </section>
  );
}
