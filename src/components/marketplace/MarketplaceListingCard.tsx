import { Link } from "react-router-dom";
import { Eye, Heart, MapPin, Store } from "lucide-react";
import type { MarketplaceListing } from "@/hooks/useMarketplace";
import {
  formatListingPrice,
  LISTING_CATEGORY_LABELS,
  LISTING_CONDITION_LABELS,
} from "@/lib/marketplace";
import { listingThumbUrl } from "@/lib/marketplaceListingForm";
import type { SellerReputation } from "@/lib/marketplaceReputation";
import { UserAvatar, ProfileName } from "@/components/profile/ProfileLink";
import SellerReputationBadge from "@/components/marketplace/SellerReputation";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Seller = {
  user_id: string;
  name: string | null;
  avatar_url: string | null;
  is_verified: boolean;
};

const MarketplaceListingCard = ({
  listing,
  seller,
  reputation,
  isFavorite,
  onToggleFavorite,
}: {
  listing: MarketplaceListing;
  seller?: Seller;
  reputation?: SellerReputation | null;
  isFavorite?: boolean;
  onToggleFavorite?: (listingId: string) => void;
}) => {
  const cover = listing.images[0] ? listingThumbUrl(listing.images[0]) : "";

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#00C6FF]/40 hover:shadow-lg hover:shadow-[#00C6FF]/10">
      <Link to={`/marketplace/${listing.id}`} className="block">
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          {cover ? (
            <img
              src={cover}
              alt={listing.title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              onError={(event) => {
                if (listing.images[0] && event.currentTarget.src !== listing.images[0]) {
                  event.currentTarget.src = listing.images[0];
                }
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <Store className="h-10 w-10" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent" />
          <p className="absolute bottom-2 left-2 right-12 text-base font-extrabold tracking-tight text-white drop-shadow sm:text-lg">
            {formatListingPrice(listing.price)}
          </p>
          {listing.is_negotiable && (
            <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
              Negociável
            </span>
          )}
        </div>
        <div className="space-y-2 p-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge
              variant="secondary"
              className="bg-[#00C6FF]/15 text-[#007ea3] dark:text-[#7ae7ff]"
            >
              {LISTING_CATEGORY_LABELS[listing.category] || listing.category}
            </Badge>
            {listing.condition && (
              <Badge variant="outline" className="text-[10px]">
                {LISTING_CONDITION_LABELS[listing.condition] || listing.condition}
              </Badge>
            )}
          </div>
          <h2 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-foreground">
            {listing.title}
          </h2>
          {listing.location && (
            <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              <MapPin className="h-3 w-3 shrink-0" />
              {listing.location}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 pt-1">
            {seller ? (
              <div className="flex min-w-0 items-center gap-2">
                <UserAvatar
                  userId={seller.user_id}
                  name={seller.name}
                  avatarUrl={seller.avatar_url}
                  className="h-6 w-6"
                />
                <div className="min-w-0">
                  <ProfileName
                    userId={seller.user_id}
                    name={seller.name}
                    isVerified={seller.is_verified}
                    className="truncate text-xs text-muted-foreground"
                  />
                  <SellerReputationBadge reputation={reputation} />
                </div>
              </div>
            ) : (
              <span />
            )}
            {listing.views_count > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Eye className="h-3 w-3" />
                {listing.views_count}
              </span>
            )}
          </div>
        </div>
      </Link>
      {onToggleFavorite && (
        <button
          type="button"
          aria-label={isFavorite ? "Remover dos favoritos" : "Favoritar anúncio"}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggleFavorite(listing.id);
          }}
          className={cn(
            "absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform duration-200 hover:scale-105",
            isFavorite && "text-[#FF007F]",
          )}
        >
          <Heart className={cn("h-4 w-4", isFavorite && "fill-current")} />
        </button>
      )}
    </article>
  );
};

export default MarketplaceListingCard;
