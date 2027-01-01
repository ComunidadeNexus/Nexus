import { useEffect, useState } from "react";
import { Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/hooks/useAdmin";
import { canSubmitSellerReview } from "@/lib/marketplaceReputation";
import { cn } from "@/lib/utils";

type ReviewRow = {
  id: string;
  listing_id: string;
  seller_id: string;
  reviewer_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

const SellerReviewsPanel = ({ listingId, sellerId }: { listingId?: string; sellerId: string }) => {
  const { user } = useAuth();
  const { isAdmin } = useAdmin();
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [hasConversation, setHasConversation] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    let query = supabase
      .from("marketplace_seller_reviews")
      .select("id, listing_id, seller_id, reviewer_id, rating, comment, created_at")
      .eq("seller_id", sellerId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (listingId) query = query.eq("listing_id", listingId);
    const { data } = await query;
    const rows = (data || []) as ReviewRow[];
    setReviews(rows);

    const reviewerIds = [...new Set(rows.map((row) => row.reviewer_id))];
    if (reviewerIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, name")
        .in("user_id", reviewerIds);
      const map: Record<string, string> = {};
      (profiles || []).forEach((profile) => {
        map[profile.user_id] = profile.name || "Membro";
      });
      setNames(map);
    }

    if (user && listingId && user.id !== sellerId) {
      const { data: messages } = await supabase
        .from("marketplace_messages")
        .select("id")
        .eq("listing_id", listingId)
        .or(
          `and(sender_id.eq.${user.id},receiver_id.eq.${sellerId}),and(sender_id.eq.${sellerId},receiver_id.eq.${user.id})`,
        )
        .limit(1);
      setHasConversation(Boolean(messages && messages.length > 0));
    } else {
      setHasConversation(false);
    }
  };

  useEffect(() => {
    void load();
  }, [listingId, sellerId, user?.id]);

  const alreadyReviewed = Boolean(
    user &&
    listingId &&
    reviews.some((review) => review.reviewer_id === user.id && review.listing_id === listingId),
  );
  const canReview = canSubmitSellerReview({
    userId: user?.id,
    sellerId,
    hasConversation,
    alreadyReviewed,
  });

  const submit = async () => {
    if (!listingId || !user) return;
    setSaving(true);
    const { error } = await supabase.from("marketplace_seller_reviews").insert({
      listing_id: listingId,
      seller_id: sellerId,
      reviewer_id: user.id,
      rating,
      comment: comment.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast.error("Não foi possível enviar a avaliação.");
      return;
    }
    setComment("");
    toast.success("Avaliação enviada.");
    await load();
  };

  const removeReview = async (id: string) => {
    const { error } = await supabase.from("marketplace_seller_reviews").delete().eq("id", id);
    if (error) {
      toast.error("Não foi possível remover a avaliação.");
      return;
    }
    toast.success("Avaliação removida.");
    await load();
  };

  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-border bg-muted/30 p-4">
      <div>
        <h2 className="text-base font-semibold">Avaliações do vendedor</h2>
        <p className="text-sm text-muted-foreground">
          Só quem conversou sobre o anúncio pode avaliar, uma vez por anúncio.
        </p>
      </div>

      {canReview && listingId ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-3">
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`${value} estrela${value > 1 ? "s" : ""}`}
                onClick={() => setRating(value)}
                className="flex h-10 w-10 items-center justify-center"
              >
                <Star
                  className={cn(
                    "h-5 w-5",
                    value <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground",
                  )}
                />
              </button>
            ))}
          </div>
          <Textarea
            value={comment}
            onChange={(event) => setComment(event.target.value.slice(0, 280))}
            placeholder="Comentário curto (opcional)"
            maxLength={280}
          />
          <Button
            className="min-h-11 bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white"
            disabled={saving}
            onClick={() => void submit()}
          >
            Enviar avaliação
          </Button>
        </div>
      ) : null}

      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ainda não há avaliações.</p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-xl border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{names[review.reviewer_id] || "Membro"}</p>
                  <p className="text-xs text-amber-500">{review.rating} de 5</p>
                </div>
                {isAdmin ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => void removeReview(review.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Remover
                  </Button>
                ) : null}
              </div>
              {review.comment ? (
                <p className="mt-2 text-sm text-muted-foreground">{review.comment}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default SellerReviewsPanel;
