import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PageBackground } from "@/components/common/page-background";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import type { ChatTab } from "@/components/chat/chat-types";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { assertChatEnabledOr404 } from "@/lib/chat/guards";
import { getFriendsDashboardData } from "@/lib/chat/friends";
import { listConversationsForUser } from "@/lib/chat/messages";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الرسائل الخاصة | برنامج إحياء الشبابي",
  description:
    "الرسائل الخاصة والغرف المغلقة في برنامج إحياء. Private messages and invite-only rooms.",
  robots: { index: false, follow: false },
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    conversation?: string;
    c?: string;
    dm?: string;
    requests?: string;
  }>;
}) {
  await assertChatEnabledOr404();

  const params = await searchParams;
  const session = await auth();
  if (!session?.user?.id) {
    const qs = new URLSearchParams();
    if (params.tab) qs.set("tab", params.tab);
    const convParam = params.conversation?.trim() || params.c?.trim();
    if (convParam) qs.set("conversation", convParam);
    if (params.dm?.trim()) qs.set("dm", params.dm.trim());
    if (params.requests === "1") qs.set("requests", "1");
    const callbackUrl = qs.toString() ? `/messages?${qs.toString()}` : "/messages";
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  if (!session.user.onboardingComplete) {
    redirect("/onboarding");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      image: true,
      role: true,
      showOnlineStatus: true,
      chatTermsAcceptedAt: true,
      chatPublicTimeoutUntil: true,
      chatBannedAt: true,
      chatBannedReason: true,
    },
  });

  if (!user) {
    redirect("/login");
  }

  const canLoadInitial = Boolean(user.chatTermsAcceptedAt && !user.chatBannedAt);
  const [initialConversations, initialFriends] = canLoadInitial
    ? await Promise.all([
        listConversationsForUser(user.id),
        getFriendsDashboardData(user.id),
      ])
    : [undefined, undefined];

  const requestedConvId = params.conversation?.trim() || params.c?.trim() || null;
  const requestedDmPeerId = params.dm?.trim() || null;
  const matchedConv = requestedConvId
    ? initialConversations?.conversations.find(
        (c) => c.id === requestedConvId && c.type !== "PUBLIC",
      )
    : undefined;

  let initialTab: ChatTab = "friends";
  if (params.tab === "rooms") initialTab = "rooms";
  else if (params.tab === "friends") initialTab = "friends";
  else if (matchedConv?.type === "ROOM") initialTab = "rooms";

  return (
    <PageBackground>
      <GlassNavbar initialSession={session} initialChatEnabled />
      <div className="pt-20 sm:pt-24">
        <Suspense fallback={null}>
          <ChatWorkspace
            scope="private"
            initialTab={initialTab}
            initialDmPeerId={requestedDmPeerId}
            initialRequestsOpen={params.requests === "1"}
            actor={{
              id: user.id,
              name: user.name,
              image: user.image,
              role: user.role,
              showOnlineStatus: user.showOnlineStatus,
              chatPublicTimeoutUntil: user.chatPublicTimeoutUntil
                ? user.chatPublicTimeoutUntil.toISOString()
                : null,
            }}
            initialTermsAccepted={Boolean(user.chatTermsAcceptedAt)}
            initialConversationId={requestedConvId}
            initialConversations={initialConversations?.conversations}
            initialFriends={initialFriends}
            bannedReason={user.chatBannedAt ? user.chatBannedReason || "" : undefined}
          />
        </Suspense>
      </div>
    </PageBackground>
  );
}
