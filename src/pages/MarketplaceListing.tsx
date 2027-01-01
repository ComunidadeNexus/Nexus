import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  Pencil,
  Store,
  BadgeCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketplaceListing } from "@/hooks/useMarketplace";
import {
  formatListingPrice,
  LISTING_CATEGORY_LABELS,
  LISTING_CONDITION_LABELS,
} from "@/lib/marketplace";
import { LISTING_STATUS_LABELS } from "@/lib/marketplaceAccess";
import { UserAvatar, ProfileName } from "@/components/profile/ProfileLink";
import MarketplaceGate from "@/components/marketplace/MarketplaceGate";
import ReportListingModal from "@/components/marketplace/ReportListingModal";
import { MarketplaceDetailSkeleton } from "@/components/marketplace/MarketplaceListingSkeleton";
import SellerReputationBadge from "@/components/marketplace/SellerReputation";
import SellerReviewsPanel from "@/components/marketplace/SellerReviewsPanel";
import { useSellerReputations } from "@/hooks/useSellerReputations";
import { cn } from "@/lib/utils";

const MarketplaceListingDetail = () => {
  const { listingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { listing, seller, isFavorite, isLoading, error, toggleFavorite, incrementViews, refetch } =
    useMarketplaceListing(listingId);
  const { reputationFor } = useSellerReputations(listing ? [listing.user_id] : []);
  const [activeImage, setActiveImage] = useState(0);
  const viewedId = useRef<string | null>(null);

  useEffect(() => {
    setActiveImage(0);
  }, [listingId]);

  useEffect(() => {
    if (!listingId || !listing || viewedId.current === listingId) return;
    viewedId.current = listingId;
    void incrementViews();
  }, [listingId, listing, incrementViews]);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-3 pb-24 sm:px-0">
        <MarketplaceDetailSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-3 py-16 text-center sm:px-0">
        <Store className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
        <h1 className="mb-2 text-xl font-bold">Não foi possível abrir o anúncio</h1>
        <p className="mb-4 text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="px-3 py-16 text-center sm:px-0">
        <Store className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
        <h1 className="mb-2 text-xl font-bold">Anúncio não encontrado</h1>
        <p className="mb-4 text-muted-foreground">
          Ele pode ter sido pausado, vendido ou removido.
        </p>
        <Button variant="outline" onClick={() => navigate("/marketplace")}>
          Voltar ao marketplace
        </Button>
      </div>
    );
  }

  const images = listing.images.length > 0 ? listing.images : [];
  const isOwner = user?.id === listing.user_id;
  const canChat = Boolean(user && !isOwner && listing.status === "active");

  return (
    <div className="mx-auto w-full max-w-4xl px-3 pb-44 sm:px-0 md:pb-10">
      <button
        type="button"
        onClick={() => navigate("/marketplace")}
        className="mb-4 flex min-h-11 items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar
      </button>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="relative bg-muted">
          <div className="aspect-[16/10] overflow-hidden">
            {images[activeImage] ? (
              <img
                src={images[activeImage]}
                alt={`${listing.title} ${activeImage + 1}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <Store className="h-12 w-12" />
              </div>
            )}
          </div>
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Foto anterior"
                onClick={() =>
                  setActiveImage((index) => (index === 0 ? images.length - 1 : index - 1))
                }
                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Próxima foto"
                onClick={() => setActiveImage((index) => (index + 1) % images.length)}
                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto p-3">
            {images.map((url, index) => (
              <button
                key={`${url}-${index}`}
                type="button"
                onClick={() => setActiveImage(index)}
                className={cn(
                  "h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all",
                  index === activeImage
                    ? "border-[#00C6FF]"
                    : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <img src={url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}

        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                <Badge className="bg-[#00C6FF]/15 text-[#007ea3] hover:bg-[#00C6FF]/20 dark:text-[#7ae7ff]">
                  {LISTING_CATEGORY_LABELS[listing.category] || listing.category}
                </Badge>
                {listing.condition && (
                  <Badge variant="outline">
                    {LISTING_CONDITION_LABELS[listing.condition] || listing.condition}
                  </Badge>
                )}
                {listing.status !== "active" && (
                  <Badge variant="secondary">
                    {LISTING_STATUS_LABELS[listing.status] || listing.status}
                  </Badge>
                )}
              </div>
              <h1 className="text-2xl font-bold sm:text-3xl">{listing.title}</h1>
              <p className="mt-2 text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[#00C6FF] to-[#FF007F]">
                {formatListingPrice(listing.price)}
              </p>
              {listing.is_negotiable && (
                <p className="mt-1 text-sm font-medium text-muted-foreground">Aceita negociação</p>
              )}
            </div>
            <button
              type="button"
              aria-label={isFavorite ? "Remover dos favoritos" : "Favoritar"}
              onClick={() => void toggleFavorite()}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-border transition-colors hover:bg-muted"
            >
              <Heart
                className={cn(
                  "h-5 w-5",
                  isFavorite ? "fill-[#FF007F] text-[#FF007F]" : "text-muted-foreground",
                )}
              />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-3 text-sm text-muted-foreground">
            {listing.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" />
                {listing.location}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Eye className="h-4 w-4" />
              {listing.views_count} {listing.views_count === 1 ? "visualização" : "visualizações"}
            </span>
          </div>

          <p className="mt-5 whitespace-pre-wrap leading-relaxed text-foreground/90">
            {listing.description}
          </p>

          {seller && (
            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-border bg-muted/40 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <UserAvatar
                  userId={seller.user_id}
                  name={seller.name}
                  avatarUrl={seller.avatar_url}
                  className="h-12 w-12"
                />
                <div>
                  <p className="text-xs text-muted-foreground">Anunciante</p>
                  <ProfileName
                    userId={seller.user_id}
                    name={seller.name}
                    isVerified={seller.is_verified}
                    className="font-semibold"
                  />
                  {seller.is_verified ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-sky-500">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      Vendedor verificado
                    </p>
                  ) : null}
                  <SellerReputationBadge
                    reputation={reputationFor(seller.user_id)}
                    className="mt-1"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <Button asChild variant="outline" className="min-h-11">
                  <Link to={`/perfil/${seller.user_id}`}>Ver perfil</Link>
                </Button>
                {isOwner ? (
                  <Button asChild className="min-h-11">
                    <Link to={`/marketplace/${listing.id}/editar`}>
                      <Pencil className="h-4 w-4" />
                      Editar
                    </Link>
                  </Button>
                ) : (
                  <>
                    {canChat && (
                      <Button
                        className="min-h-11 bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white hover:opacity-90"
                        onClick={() => navigate(`/marketplace/${listing.id}/chat`)}
                      >
                        <MessageCircle className="h-4 w-4" />
                        Falar com o vendedor
                      </Button>
                    )}
                    <ReportListingModal
                      listingId={listing.id}
                      listingTitle={listing.title}
                      sellerId={listing.user_id}
                    />
                  </>
                )}
              </div>
            </div>
          )}

          {seller ? <SellerReviewsPanel listingId={listing.id} sellerId={seller.user_id} /> : null}
        </div>
      </div>

      {canChat && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-background/95 p-3 backdrop-blur md:hidden">
          <Button
            className="min-h-12 w-full bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white"
            onClick={() => navigate(`/marketplace/${listing.id}/chat`)}
          >
            <MessageCircle className="h-4 w-4" />
            Falar com o vendedor
          </Button>
        </div>
      )}
    </div>
  );
};

const MarketplaceListing = () => (
  <MarketplaceGate>
    <MarketplaceListingDetail />
  </MarketplaceGate>
);

export default MarketplaceListing;
