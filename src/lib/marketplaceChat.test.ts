import {
  canSendMarketplaceMessage,
  groupMarketplaceThreads,
  isMarketplaceChatParticipant,
  listingChatPath,
} from "./marketplaceChat";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const buyer = "buyer-1";
const seller = "seller-1";
const stranger = "stranger-1";

assert(
  canSendMarketplaceMessage({
    senderId: buyer,
    receiverId: seller,
    listingOwnerId: seller,
  }),
  "buyer can message the seller",
);
assert(
  canSendMarketplaceMessage({
    senderId: seller,
    receiverId: buyer,
    listingOwnerId: seller,
  }),
  "seller can reply",
);
assert(
  !canSendMarketplaceMessage({
    senderId: buyer,
    receiverId: stranger,
    listingOwnerId: seller,
  }),
  "chat stays between buyer and listing owner",
);
assert(
  !canSendMarketplaceMessage({
    senderId: seller,
    receiverId: seller,
    listingOwnerId: seller,
  }),
  "seller cannot message themselves",
);

const messages = [
  {
    id: "1",
    listing_id: "listing-a",
    sender_id: buyer,
    receiver_id: seller,
    content: "Ainda está disponível?",
    is_read: false,
    created_at: "2026-12-31T10:00:00.000Z",
  },
  {
    id: "2",
    listing_id: "listing-a",
    sender_id: seller,
    receiver_id: buyer,
    content: "Sim, podemos combinar.",
    is_read: false,
    created_at: "2026-12-31T10:05:00.000Z",
  },
  {
    id: "3",
    listing_id: "listing-b",
    sender_id: stranger,
    receiver_id: seller,
    content: "Oi",
    is_read: true,
    created_at: "2026-12-31T11:00:00.000Z",
  },
];

assert(isMarketplaceChatParticipant(buyer, messages[0]), "buyer is a participant");
assert(!isMarketplaceChatParticipant(stranger, messages[0]), "stranger cannot read the thread");

const sellerThreads = groupMarketplaceThreads(seller, messages);
assert(sellerThreads.length === 2, "seller sees one thread per listing counterpart");
assert(sellerThreads[0].listingId === "listing-b", "latest thread comes first");
assert(
  sellerThreads.find((thread) => thread.listingId === "listing-a")?.unreadCount === 1,
  "unread buyer message is counted for the seller",
);

const buyerThreads = groupMarketplaceThreads(buyer, messages);
assert(buyerThreads.length === 1, "buyer only sees their listing thread");
assert(buyerThreads[0].unreadCount === 1, "unread seller reply is counted for the buyer");
assert(
  listingChatPath("listing-a", seller) === "/marketplace/listing-a/chat?com=seller-1",
  "chat path keeps listing and counterpart",
);

console.log("marketplace chat tests passed");
