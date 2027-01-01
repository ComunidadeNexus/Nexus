import {
  aggregateSellerReputation,
  canSubmitSellerReview,
  formatReputationLabel,
} from "./marketplaceReputation";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const grouped = aggregateSellerReputation([
  { seller_id: "s1", rating: 5 },
  { seller_id: "s1", rating: 4 },
  { seller_id: "s2", rating: 3 },
]);

assert(grouped.s1.reviewCount === 2, "seller ratings are counted");
assert(grouped.s1.avgRating === 4.5, "seller average uses one decimal");
assert(formatReputationLabel(grouped.s1) === "4.5 · 2 avaliações", "label is pt-BR");
assert(formatReputationLabel(null) === "Sem avaliações", "empty reputation has a label");
assert(
  canSubmitSellerReview({
    userId: "buyer",
    sellerId: "seller",
    hasConversation: true,
    alreadyReviewed: false,
  }),
  "buyer with a conversation can review",
);
assert(
  !canSubmitSellerReview({
    userId: "seller",
    sellerId: "seller",
    hasConversation: true,
    alreadyReviewed: false,
  }),
  "seller cannot review themselves",
);
assert(
  !canSubmitSellerReview({
    userId: "buyer",
    sellerId: "seller",
    hasConversation: false,
    alreadyReviewed: false,
  }),
  "review requires a conversation",
);

console.log("marketplace reputation tests passed");
