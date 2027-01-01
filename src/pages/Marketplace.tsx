import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  Heart,
  MessageCircle,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMarketplace } from "@/hooks/useMarketplace";
import { useMarketplaceAccess } from "@/hooks/useMarketplaceAccess";
import {
  formatListingPrice,
  getMarketplaceCategory,
  getMarketplaceHighlight,
  type MarketplaceCategory,
  type MarketplaceHighlight,
} from "@/lib/marketplace";
import { MarketplaceCategoryIcon } from "@/components/marketplace/MarketplaceCategoryIcon";
import MarketplaceCategoriesDialog from "@/components/marketplace/MarketplaceCategoriesDialog";
import MarketplaceListingCard from "@/components/marketplace/MarketplaceListingCard";
import { useSellerReputations } from "@/hooks/useSellerReputations";
import { MarketplaceGridSkeleton } from "@/components/marketplace/MarketplaceListingSkeleton";
import MarketplaceGate from "@/components/marketplace/MarketplaceGate";
import { useMarketplaceCatalog } from "@/hooks/useMarketplaceCatalog";
import { cn } from "@/lib/utils";

const SORT_OPTIONS = [
  { value: "popular", label: "Mais vistos" },
  { value: "recent", label: "Mais recentes" },
  { value: "price_asc", label: "Menor preço" },
  { value: "price_desc", label: "Maior preço" },
] as const;

const MarketplaceStorefront = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(params.get("q") || "");
  const { categories } = useMarketplaceCatalog();
  const { isAdmin, publicEnabled } = useMarketplaceAccess();

  const categorySlug = params.get("categoria");
  const itemSlug = params.get("item");
  const sortBy = (params.get("ordenar") as (typeof SORT_OPTIONS)[number]["value"]) || "popular";
  const favoritesOnly = params.get("favoritos") === "1";
  const minPrice = params.get("min") ? Number(params.get("min")) : undefined;
  const maxPrice = params.get("max") ? Number(params.get("max")) : undefined;
  const category = getMarketplaceCategory(categorySlug, categories);
  const highlight = getMarketplaceHighlight(categorySlug, itemSlug, categories);

  const { listings, sellers, favorites, isLoading, error, toggleFavorite, refetch } =
    useMarketplace({
      search: params.get("q") || undefined,
      category: category?.slug,
      subcategory: highlight?.slug,
      sortBy,
      favoritesOnly,
      minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
    });

  const sellerIds = useMemo(
    () => [...new Set(listings.map((listing) => listing.user_id))],
    [listings],
  );
  const { reputationFor } = useSellerReputations(sellerIds);

  const stats = useMemo(() => {
    const sellersCount = new Set(listings.map((listing) => listing.user_id)).size;
    const minListingPrice = listings.reduce(
      (min, listing) => Math.min(min, listing.price),
      listings[0]?.price ?? 0,
    );
    return { sellersCount, minPrice: minListingPrice };
  }, [listings]);

  const applyFilters = (next: Record<string, string | null>) => {
    const merged = new URLSearchParams(params);
    Object.entries(next).forEach(([key, value]) => {
      if (!value) merged.delete(key);
      else merged.set(key, value);
    });
    setParams(merged, { replace: true });
  };

  const pickCategory = (picked: MarketplaceCategory) => {
    setCategoriesOpen(false);
    applyFilters({ categoria: picked.slug, item: null });
  };

  const pickHighlight = (picked: MarketplaceCategory, item: MarketplaceHighlight) => {
    setCategoriesOpen(false);
    applyFilters({ categoria: picked.slug, item: item.slug });
  };

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    applyFilters({ q: localSearch.trim() || null });
  };

  const title = highlight?.label || category?.label || "Marketplace Nexus";
  const hasActiveFilters = Boolean(
    categorySlug ||
    itemSlug ||
    params.get("q") ||
    favoritesOnly ||
    params.get("min") ||
    params.get("max"),
  );

  return (
    <div className="w-full min-h-[70vh] pb-28 md:pb-10">
      <div className="sticky top-14 z-30 mb-4 border-b border-border/80 bg-background/90 px-3 py-3 backdrop-blur-xl sm:px-0">
        <div className="flex items-center gap-2">
          <form onSubmit={submitSearch} className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={localSearch}
              onChange={(event) => setLocalSearch(event.target.value)}
              placeholder="Buscar contas, gift cards, assinaturas..."
              className="h-11 rounded-full border-border bg-card pl-10"
            />
          </form>
          <button
            type="button"
            onClick={() => setCategoriesOpen(true)}
            className="hidden min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
          >
            Categorias
            <ChevronDown className="h-4 w-4" />
          </button>
          <Button
            type="button"
            onClick={() => navigate("/marketplace/novo")}
            className="min-h-11 rounded-full bg-gradient-to-r from-[#00C6FF] to-[#FF007F] px-4 font-bold text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4 sm:mr-1" />
            <span className="hidden sm:inline">Anunciar</span>
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 pb-1">
          <button
            type="button"
            onClick={() => setCategoriesOpen(true)}
            className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#00C6FF] sm:hidden"
          >
            Categorias
            <ChevronDown className="h-4 w-4" />
          </button>
          <Button
            type="button"
            variant={favoritesOnly ? "default" : "outline"}
            className="min-h-10 rounded-full"
            onClick={() => applyFilters({ favoritos: favoritesOnly ? null : "1" })}
          >
            <Heart className={cn("h-4 w-4", favoritesOnly && "fill-current")} />
            Favoritos
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-10 rounded-full"
            onClick={() => navigate("/marketplace/meus")}
          >
            <Package className="h-4 w-4" />
            Meus anúncios
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-10 rounded-full"
            onClick={() => navigate("/marketplace/mensagens")}
          >
            <MessageCircle className="h-4 w-4" />
            Conversas
          </Button>
        </div>
      </div>

      {isAdmin && !publicEnabled && (
        <div className="mx-3 mb-3 rounded-xl border border-[#00C6FF]/20 bg-[#00C6FF]/10 px-4 py-2 text-xs text-[#007ea3] dark:text-[#9ae8ff] sm:mx-0 sm:text-sm">
          Vitrine interna da equipe. A comunidade continua vendo Em breve até o admin abrir o
          marketplace.
        </div>
      )}

      <div className="mb-5 px-3 sm:px-0">
        <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            {category && (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#00C6FF] to-[#FF007F]">
                {category.image ? (
                  <img src={category.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <MarketplaceCategoryIcon name={category.icon} className="h-7 w-7 text-white" />
                )}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                Marketplace
                {highlight && category ? ` · ${category.label}` : ""}
              </p>
              <h1 className="truncate text-2xl font-bold">{title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {isLoading
                  ? "Carregando anúncios..."
                  : `${listings.length} ${listings.length === 1 ? "anúncio" : "anúncios"}`}
                {!isLoading &&
                  listings.length > 0 &&
                  ` · a partir de ${formatListingPrice(stats.minPrice)}`}
                {!isLoading &&
                  listings.length > 0 &&
                  ` · ${stats.sellersCount} ${stats.sellersCount === 1 ? "vendedor" : "vendedores"}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-[#00C6FF]" />
            Contato direto com o vendedor, sem pagamento na plataforma
          </div>
        </div>

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => applyFilters({ categoria: null, item: null })}
            className={cn(
              "min-h-10 shrink-0 rounded-full border px-3 text-sm font-medium transition-colors",
              !category
                ? "border-transparent bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            Tudo
          </button>
          {categories.map((item) => (
            <button
              key={item.slug}
              type="button"
              onClick={() => pickCategory(item)}
              className={cn(
                "min-h-10 shrink-0 rounded-full border px-3 text-sm font-medium transition-colors",
                category?.slug === item.slug
                  ? "border-transparent bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={sortBy}
            onChange={(event) => applyFilters({ ordenar: event.target.value })}
            className="h-11 min-h-11 rounded-full border border-border bg-card px-4 text-sm text-foreground"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                Ordenar: {option.label}
              </option>
            ))}
          </select>
          <Input
            type="number"
            min="0"
            placeholder="Preço mín."
            defaultValue={params.get("min") || ""}
            onBlur={(event) => applyFilters({ min: event.target.value || null })}
            className="h-11 rounded-full sm:max-w-[140px]"
          />
          <Input
            type="number"
            min="0"
            placeholder="Preço máx."
            defaultValue={params.get("max") || ""}
            onBlur={(event) => applyFilters({ max: event.target.value || null })}
            className="h-11 rounded-full sm:max-w-[140px]"
          />
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 rounded-full"
              onClick={() => {
                setLocalSearch("");
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              <X className="h-4 w-4" />
              Limpar filtros
            </Button>
          )}
        </div>
      </div>

      <div className="px-3 sm:px-0">
        {isLoading ? (
          <MarketplaceGridSkeleton />
        ) : error ? (
          <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-16 text-center">
            <Store className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
            <h3 className="text-lg font-medium">Não deu para carregar a vitrine</h3>
            <p className="mb-4 text-muted-foreground">{error}</p>
            <Button type="button" onClick={() => void refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-16 text-center">
            <Store className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
            <h3 className="text-lg font-medium">
              {favoritesOnly ? "Nenhum favorito ainda" : "Nenhum anúncio por aqui"}
            </h3>
            <p className="mb-4 text-muted-foreground">
              {favoritesOnly
                ? "Toque no coração de um anúncio para guardar e comparar depois."
                : "Seja o primeiro a anunciar ou limpe os filtros para ver outras ofertas."}
            </p>
            <div className="flex flex-col justify-center gap-2 sm:flex-row">
              <Button type="button" onClick={() => navigate("/marketplace/novo")}>
                Anunciar
              </Button>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setLocalSearch("");
                    setParams(new URLSearchParams(), { replace: true });
                  }}
                >
                  Ver todos
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {listings.map((listing) => (
              <MarketplaceListingCard
                key={listing.id}
                listing={listing}
                seller={sellers[listing.user_id]}
                reputation={reputationFor(listing.user_id)}
                isFavorite={favorites.has(listing.id)}
                onToggleFavorite={(listingId) => void toggleFavorite(listingId)}
              />
            ))}
          </div>
        )}
      </div>

      <MarketplaceCategoriesDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        categories={categories}
        activeCategory={category?.slug}
        onPickCategory={pickCategory}
        onPickHighlight={pickHighlight}
      />
    </div>
  );
};

const Marketplace = () => (
  <MarketplaceGate>
    <MarketplaceStorefront />
  </MarketplaceGate>
);

export default Marketplace;
