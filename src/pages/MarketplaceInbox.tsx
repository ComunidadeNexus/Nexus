import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MessageCircle, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import MarketplaceGate from "@/components/marketplace/MarketplaceGate";
import { useMarketplaceInbox } from "@/hooks/useMarketplaceChat";
import { supabase } from "@/integrations/supabase/client";
import { listingChatPath } from "@/lib/marketplaceChat";
import { formatListingPrice } from "@/lib/marketplace";

type ListingPreview = {
  id: string;
  title: string;
  price: number;
  images: string[];
};

type ProfilePreview = {
  user_id: string;
  name: string | null;
};

const MarketplaceInboxContent = () => {
  const navigate = useNavigate();
  const { threads, isLoading, error, refetch } = useMarketplaceInbox();
  const [listings, setListings] = useState<Record<string, ListingPreview>>({});
  const [profiles, setProfiles] = useState<Record<string, ProfilePreview>>({});

  useEffect(() => {
    const loadMeta = async () => {
      const listingIds = [...new Set(threads.map((thread) => thread.listingId))];
      const userIds = [...new Set(threads.map((thread) => thread.otherUserId))];
      if (listingIds.length > 0) {
        const { data } = await supabase
          .from("marketplace_listings")
          .select("id, title, price, images")
          .in("id", listingIds);
        const map: Record<string, ListingPreview> = {};
        (data || []).forEach((listing) => {
          map[listing.id] = {
            id: listing.id,
            title: listing.title,
            price: listing.price,
            images: Array.isArray(listing.images) ? (listing.images as unknown as string[]) : [],
          };
        });
        setListings(map);
      }
      if (userIds.length > 0) {
        const { data } = await supabase
          .from("profiles")
          .select("user_id, name")
          .in("user_id", userIds);
        const map: Record<string, ProfilePreview> = {};
        (data || []).forEach((profile) => {
          map[profile.user_id] = profile;
        });
        setProfiles(map);
      }
    };
    void loadMeta();
  }, [threads]);

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-10 sm:px-0">
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl">Conversas do marketplace</h1>
        <p className="text-sm text-muted-foreground">
          Cada conversa fica ligada ao anúncio. O combinado de pagamento acontece fora da
          plataforma.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-16 text-center">
          <p className="mb-4 text-muted-foreground">{error}</p>
          <Button onClick={() => void refetch()}>Tentar de novo</Button>
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-16 text-center">
          <MessageCircle className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h2 className="text-lg font-medium">Nenhuma conversa ainda</h2>
          <p className="mb-4 text-muted-foreground">
            Abra um anúncio e toque em Falar com o vendedor para começar.
          </p>
          <Button onClick={() => navigate("/marketplace")}>Ver vitrine</Button>
        </div>
      ) : (
        <div className="space-y-3">
          {threads.map((thread) => {
            const listing = listings[thread.listingId];
            const other = profiles[thread.otherUserId];
            return (
              <Link
                key={`${thread.listingId}-${thread.otherUserId}`}
                to={listingChatPath(thread.listingId, thread.otherUserId)}
                className="flex gap-3 rounded-2xl border border-border bg-card p-3 transition-all hover:-translate-y-0.5 hover:border-[#00C6FF]/40"
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted">
                  {listing?.images[0] ? (
                    <img src={listing.images[0]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                      <Store className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-semibold">{listing?.title || "Anúncio"}</p>
                    {thread.unreadCount > 0 && (
                      <span className="rounded-full bg-[#FF007F] px-2 py-0.5 text-[10px] font-bold text-white">
                        {thread.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {other?.name || "Membro"} · {listing ? formatListingPrice(listing.price) : ""}
                  </p>
                  <p className="mt-1 truncate text-sm text-muted-foreground">
                    {thread.lastMessage.content}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

const MarketplaceInbox = () => (
  <MarketplaceGate>
    <MarketplaceInboxContent />
  </MarketplaceGate>
);

export default MarketplaceInbox;
