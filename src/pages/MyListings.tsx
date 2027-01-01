import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Package, Pause, Pencil, Play, RefreshCw, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import MarketplaceGate from "@/components/marketplace/MarketplaceGate";
import { MarketplaceGridSkeleton } from "@/components/marketplace/MarketplaceListingSkeleton";
import { useMyListings } from "@/hooks/useMarketplace";
import { formatListingPrice, LISTING_CATEGORY_LABELS } from "@/lib/marketplace";
import { LISTING_STATUS_LABELS, ownerCanSetListingStatus } from "@/lib/marketplaceAccess";

const statusClass: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  active: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  paused: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  sold: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  expired: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300",
};

const MyListingsContent = () => {
  const navigate = useNavigate();
  const { listings, isLoading, error, refetch, updateStatus, deleteListing, renewListing } =
    useMyListings();
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const changeStatus = async (
    id: string,
    current: string,
    next: "active" | "paused" | "sold",
    approved: boolean,
  ) => {
    if (!ownerCanSetListingStatus(current, next, approved)) {
      toast.error("Este anúncio ainda está em análise.");
      return;
    }
    const { error: updateError } = await updateStatus(id, next);
    if (updateError) toast.error(updateError);
    else toast.success("Anúncio atualizado.");
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { error: deleteError } = await deleteListing(deleteTarget);
    setDeleteTarget(null);
    if (deleteError) toast.error(deleteError);
    else toast.success("Anúncio excluído.");
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-3 pb-10 sm:px-0">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Meus anúncios</h1>
          <p className="text-sm text-muted-foreground">
            Pause, reative, renove, marque como vendido ou edite. Anúncios ativos expiram depois de
            30 dias sem atualização.
          </p>
        </div>
        <Button
          className="min-h-11 bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white"
          onClick={() => navigate("/marketplace/novo")}
        >
          Novo anúncio
        </Button>
      </div>

      {isLoading ? (
        <MarketplaceGridSkeleton count={4} />
      ) : error ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-16 text-center">
          <p className="mb-4 text-muted-foreground">{error}</p>
          <Button onClick={() => void refetch()}>Tentar de novo</Button>
        </div>
      ) : listings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-16 text-center">
          <Package className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h2 className="text-lg font-medium">Você ainda não anunciou nada</h2>
          <p className="mb-4 text-muted-foreground">
            Publique o primeiro item e acompanhe tudo daqui.
          </p>
          <Button onClick={() => navigate("/marketplace/novo")}>Criar anúncio</Button>
        </div>
      ) : (
        <div className="space-y-3">
          {listings.map((listing) => (
            <article
              key={listing.id}
              className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm transition-colors hover:border-[#00C6FF]/30 sm:flex-row"
            >
              <Link
                to={`/marketplace/${listing.id}`}
                className="h-36 w-full overflow-hidden rounded-xl bg-muted sm:h-28 sm:w-36 sm:shrink-0"
              >
                {listing.images[0] ? (
                  <img src={listing.images[0]} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                    <Store className="h-8 w-8" />
                  </div>
                )}
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={statusClass[listing.status] || ""}>
                    {LISTING_STATUS_LABELS[listing.status] || listing.status}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {LISTING_CATEGORY_LABELS[listing.category] || listing.category}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-base font-semibold">{listing.title}</h2>
                <p className="text-lg font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-[#00C6FF] to-[#FF007F]">
                  {formatListingPrice(listing.price)}
                </p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Eye className="h-3 w-3" />
                  {listing.views_count} visualizações
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm" className="min-h-10">
                    <Link to={`/marketplace/${listing.id}/editar`}>
                      <Pencil className="h-4 w-4" />
                      Editar
                    </Link>
                  </Button>
                  {listing.status === "active" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-10"
                      onClick={() =>
                        void changeStatus(
                          listing.id,
                          listing.status,
                          "paused",
                          Boolean(listing.approved_at),
                        )
                      }
                    >
                      <Pause className="h-4 w-4" />
                      Pausar
                    </Button>
                  )}
                  {(listing.status === "active" || listing.status === "expired") && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-10"
                      onClick={() => {
                        void renewListing(listing.id).then(({ error: renewError }) => {
                          if (renewError) toast.error(renewError);
                          else toast.success("Anúncio renovado por mais 30 dias.");
                        });
                      }}
                    >
                      <RefreshCw className="h-4 w-4" />
                      Renovar
                    </Button>
                  )}
                  {listing.status === "paused" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-10"
                      onClick={() =>
                        void changeStatus(
                          listing.id,
                          listing.status,
                          "active",
                          Boolean(listing.approved_at),
                        )
                      }
                    >
                      <Play className="h-4 w-4" />
                      Reativar
                    </Button>
                  )}
                  {listing.status !== "sold" &&
                    listing.status !== "pending" &&
                    listing.status !== "expired" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-10"
                        onClick={() =>
                          void changeStatus(
                            listing.id,
                            listing.status,
                            "sold",
                            Boolean(listing.approved_at),
                          )
                        }
                      >
                        Marcar vendido
                      </Button>
                    )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-10 text-destructive"
                    onClick={() => setDeleteTarget(listing.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Excluir
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este anúncio?</AlertDialogTitle>
            <AlertDialogDescription>
              Ele sai da vitrine e deixa de aparecer para a comunidade. Essa ação não pode ser
              desfeita pela tela.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmDelete()}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const MyListings = () => (
  <MarketplaceGate>
    <MyListingsContent />
  </MarketplaceGate>
);

export default MyListings;
