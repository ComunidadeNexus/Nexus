export type SellerReputation = {
  avgRating: number;
  reviewCount: number;
};

export function emptyReputation(): SellerReputation {
  return { avgRating: 0, reviewCount: 0 };
}

export function aggregateSellerReputation(
  rows: { seller_id: string; rating: number }[],
): Record<string, SellerReputation> {
  const totals: Record<string, { sum: number; count: number }> = {};
  for (const row of rows) {
    const current = totals[row.seller_id] || { sum: 0, count: 0 };
    current.sum += Number(row.rating) || 0;
    current.count += 1;
    totals[row.seller_id] = current;
  }
  return Object.fromEntries(
    Object.entries(totals).map(([sellerId, value]) => [
      sellerId,
      {
        avgRating: value.count ? Math.round((value.sum / value.count) * 10) / 10 : 0,
        reviewCount: value.count,
      },
    ]),
  );
}

export function formatReputationLabel(reputation?: SellerReputation | null) {
  if (!reputation || reputation.reviewCount === 0) return "Sem avaliações";
  const noun = reputation.reviewCount === 1 ? "avaliação" : "avaliações";
  return `${reputation.avgRating.toFixed(1)} · ${reputation.reviewCount} ${noun}`;
}

export function canSubmitSellerReview(input: {
  userId?: string | null;
  sellerId?: string | null;
  hasConversation: boolean;
  alreadyReviewed: boolean;
}) {
  if (!input.userId || !input.sellerId) return false;
  if (input.userId === input.sellerId) return false;
  if (!input.hasConversation) return false;
  if (input.alreadyReviewed) return false;
  return true;
}
