import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  aggregateSellerReputation,
  emptyReputation,
  type SellerReputation,
} from "@/lib/marketplaceReputation";

export function useSellerReputations(sellerIds: string[]) {
  const [reputations, setReputations] = useState<Record<string, SellerReputation>>({});
  const key = sellerIds.slice().sort().join(",");

  useEffect(() => {
    const ids = key ? key.split(",") : [];
    if (ids.length === 0) {
      setReputations({});
      return;
    }
    const load = async () => {
      const { data } = await supabase
        .from("marketplace_seller_reviews")
        .select("seller_id, rating")
        .in("seller_id", ids);
      setReputations(aggregateSellerReputation(data || []));
    };
    void load();
  }, [key]);

  return {
    reputations,
    reputationFor: (sellerId?: string | null) =>
      (sellerId && reputations[sellerId]) || emptyReputation(),
  };
}
