export type MarketplaceChatMessage = {
  id: string;
  listing_id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
};

export type MarketplaceChatThread = {
  listingId: string;
  otherUserId: string;
  lastMessage: MarketplaceChatMessage;
  unreadCount: number;
};

export function isMarketplaceChatParticipant(
  userId: string | null | undefined,
  message: Pick<MarketplaceChatMessage, "sender_id" | "receiver_id">,
): boolean {
  if (!userId) return false;
  return message.sender_id === userId || message.receiver_id === userId;
}

export function canSendMarketplaceMessage(input: {
  senderId: string | null | undefined;
  receiverId: string | null | undefined;
  listingOwnerId: string | null | undefined;
}): boolean {
  const { senderId, receiverId, listingOwnerId } = input;
  if (!senderId || !receiverId || !listingOwnerId) return false;
  if (senderId === receiverId) return false;
  return senderId === listingOwnerId || receiverId === listingOwnerId;
}

export function otherParticipantId(
  userId: string,
  message: Pick<MarketplaceChatMessage, "sender_id" | "receiver_id">,
): string {
  return message.sender_id === userId ? message.receiver_id : message.sender_id;
}

export function groupMarketplaceThreads(
  userId: string,
  messages: MarketplaceChatMessage[],
): MarketplaceChatThread[] {
  const threads = new Map<string, MarketplaceChatThread>();

  const ordered = [...messages].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  for (const message of ordered) {
    if (!isMarketplaceChatParticipant(userId, message)) continue;
    const otherUserId = otherParticipantId(userId, message);
    const key = `${message.listing_id}:${otherUserId}`;
    const current = threads.get(key);
    const unreadInc = message.receiver_id === userId && !message.is_read ? 1 : 0;
    threads.set(key, {
      listingId: message.listing_id,
      otherUserId,
      lastMessage: message,
      unreadCount: (current?.unreadCount || 0) + unreadInc,
    });
  }

  return [...threads.values()].sort(
    (a, b) =>
      new Date(b.lastMessage.created_at).getTime() - new Date(a.lastMessage.created_at).getTime(),
  );
}

export function listingChatPath(listingId: string, otherUserId?: string) {
  if (!otherUserId) return `/marketplace/${listingId}/chat`;
  return `/marketplace/${listingId}/chat?com=${encodeURIComponent(otherUserId)}`;
}
