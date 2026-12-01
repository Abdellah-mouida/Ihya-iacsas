import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PageBackground } from "@/components/common/page-background";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { conversationHref } from "@/lib/chat/conversation-href";
import { assertChatEnabledOr404 } from "@/lib/chat/guards";
import { listConversationsForUser } from "@/lib/chat/messages";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الدردشة العامة | برنامج إحياء الشبابي",
  description:
    "الدردشة العامة لبرنامج إحياء الشبابي. Public chat for Ihyaa youth program members.",
  robots: { index: false, follow: false },
};

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; conversation?: string; dm?: string }>;
}) {
  await assertChatEnabledOr404();

  const params = await searchParams;
  const legacyConversationId =
    params.conversation?.trim() || params.c?.trim() || null;

  const session = await auth();
  if (!session?.user?.id) {
    let callbackUrl = "/chat";
    if (params.dm?.trim()) {
      callbackUrl = `/chat?dm=${encodeURIComponent(params.dm.trim())}`;
    } else if (legacyConversationId) {
      callbackUrl = `/chat?conversation=${encodeURIComponent(legacyConversationId)}`;
    }
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  if (!session.user.onboardingComplete) {
    redirect("/onboarding");
  }

  if (params.dm?.trim()) {
    redirect(`/messages?tab=friends&dm=${encodeURIComponent(params.dm.trim())}`);
  }
  if (legacyConversationId) {
    const conv = await prisma.conversation.findFirst({
      where: {
        id: legacyConversationId,
        OR: [
          { type: "PUBLIC" },
          {
            members: {
              some: {
                userId: session.user.id,
                leftAt: null,
              },
            },
          },
        ],
      },
      select: { id: true, type: true },
    });

    if (!conv) {
      redirect(conversationHref({ id: legacyConversationId, type: "DM" }));
    }
    if (conv.type !== "PUBLIC") {
      redirect(conversationHref(conv));
    }
    redirect("/chat");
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
  const initialConversations = canLoadInitial
    ? await listConversationsForUser(user.id, { publicOnly: true })
    : undefined;

  return (
    <PageBackground>
      <GlassNavbar initialSession={session} initialChatEnabled />
      <div className="pt-20 sm:pt-24">
        <Suspense fallback={null}>
          <ChatWorkspace
            scope="public"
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
            initialConversationId={null}
            initialConversations={initialConversations?.conversations}
            bannedReason={user.chatBannedAt ? user.chatBannedReason || "" : undefined}
          />
        </Suspense>
      </div>
    </PageBackground>
  );
}
