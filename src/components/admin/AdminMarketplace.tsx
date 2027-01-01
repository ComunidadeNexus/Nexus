import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import {
  ShoppingBag,
  Search,
  Trash2,
  Eye,
  Filter,
  AlertTriangle,
  Tag,
  Settings2,
  BadgeCheck,
  Star,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import AdminMarketplaceCategories from "@/components/admin/AdminMarketplaceCategories";
import {
  MARKETPLACE_APPROVAL_SETTING,
  MARKETPLACE_PUBLIC_SETTING,
  parseSettingFlag,
} from "@/lib/marketplaceAccess";

interface Listing {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  status: string;
  condition: string | null;
  views_count: number;
  user_id: string;
  created_at: string;
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  pending: { label: "Em análise", className: "bg-amber-500/20 text-amber-400 border-amber-500/30" },
  active: { label: "Ativo", className: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" },
  sold: { label: "Vendido", className: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
  deleted: { label: "Excluído", className: "bg-red-500/20 text-red-400 border-red-500/30" },
  removed: { label: "Removido", className: "bg-red-500/20 text-red-400 border-red-500/30" },
  paused: { label: "Pausado", className: "bg-orange-500/20 text-orange-400 border-orange-500/30" },
  expired: { label: "Expirado", className: "bg-zinc-500/20 text-zinc-300 border-zinc-500/30" },
};

type SellerRow = {
  user_id: string;
  name: string | null;
  is_verified: boolean;
};

type ReviewRow = {
  id: string;
  listing_id: string;
  seller_id: string;
  reviewer_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

const AdminMarketplace = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"listings" | "categories" | "settings" | "sellers" | "reviews">(
    "listings",
  );
  const [listings, setListings] = useState<Listing[]>([]);
  const [sellers, setSellers] = useState<SellerRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);

  useEffect(() => {
    void fetchListings();
    void fetchSettings();
    void fetchSellers();
    void fetchReviews();
  }, []);

  const fetchSettings = async () => {
    const { data } = await supabase
      .from("system_settings")
      .select("key, value")
      .in("key", [MARKETPLACE_PUBLIC_SETTING, MARKETPLACE_APPROVAL_SETTING]);
    (data || []).forEach((row) => {
      if (row.key === MARKETPLACE_PUBLIC_SETTING)
        setPublicEnabled(parseSettingFlag(row.value, false));
      if (row.key === MARKETPLACE_APPROVAL_SETTING)
        setRequireApproval(parseSettingFlag(row.value, false));
    });
  };

  const saveSetting = async (key: string, value: boolean) => {
    const { data: existing } = await supabase
      .from("system_settings")
      .select("id")
      .eq("key", key)
      .maybeSingle();
    if (existing) {
      await supabase
        .from("system_settings")
        .update({ value, updated_at: new Date().toISOString() })
        .eq("key", key);
    } else {
      await supabase.from("system_settings").insert({ key, value });
    }
    toast({ title: "Configuração do marketplace atualizada" });
  };

  const fetchListings = async (q = "", status = "") => {
    setLoading(true);
    let query = supabase
      .from("marketplace_listings")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (q) query = query.ilike("title", `%${q}%`);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (!error) setListings((data || []) as Listing[]);
    setLoading(false);
  };

  const changeStatus = async (id: string, newStatus: string) => {
    await supabase.from("marketplace_listings").update({ status: newStatus }).eq("id", id);
    toast({ title: `Status alterado para ${STATUS_CONFIG[newStatus]?.label || newStatus}` });
    void fetchListings(search, filterStatus);
  };

  const fetchSellers = async () => {
    const { data: listingRows } = await supabase
      .from("marketplace_listings")
      .select("user_id")
      .limit(200);
    const ids = [...new Set((listingRows || []).map((row) => row.user_id))];
    if (ids.length === 0) {
      setSellers([]);
      return;
    }
    const { data } = await supabase
      .from("profiles")
      .select("user_id, name, is_verified")
      .in("user_id", ids)
      .order("name");
    setSellers((data || []) as SellerRow[]);
  };

  const toggleSellerVerified = async (userId: string, isVerified: boolean) => {
    const { error } = await supabase
      .from("profiles")
      .update({ is_verified: !isVerified })
      .eq("user_id", userId);
    if (error) {
      toast({ title: "Não foi possível atualizar o selo", variant: "destructive" });
      return;
    }
    toast({ title: !isVerified ? "Selo de vendedor concedido" : "Selo de vendedor removido" });
    void fetchSellers();
  };

  const fetchReviews = async () => {
    const { data } = await supabase
      .from("marketplace_seller_reviews")
      .select("id, listing_id, seller_id, reviewer_id, rating, comment, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    setReviews((data || []) as ReviewRow[]);
  };

  const removeReview = async (id: string) => {
    const { error } = await supabase.from("marketplace_seller_reviews").delete().eq("id", id);
    if (error) {
      toast({ title: "Não foi possível remover a avaliação", variant: "destructive" });
      return;
    }
    toast({ title: "Avaliação removida" });
    void fetchReviews();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("marketplace_listings").update({ status: "removed" }).eq("id", id);
    toast({ title: "Anúncio removido da vitrine" });
    setDeleteTarget(null);
    void fetchListings(search, filterStatus);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center">
            <ShoppingBag className="w-5 h-5 text-orange-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Marketplace</h1>
            <p className="text-sm text-muted-foreground">{listings.length} anúncios carregados</p>
          </div>
        </div>
        <Button variant="outline" onClick={() => navigate("/marketplace")}>
          Abrir vitrine
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant={tab === "listings" ? "default" : "outline"}
          onClick={() => setTab("listings")}
          className={tab === "listings" ? "bg-violet-600 hover:bg-violet-700" : ""}
        >
          <ShoppingBag className="w-4 h-4 mr-2" />
          Anúncios
        </Button>
        <Button
          variant={tab === "categories" ? "default" : "outline"}
          onClick={() => setTab("categories")}
          className={tab === "categories" ? "bg-violet-600 hover:bg-violet-700" : ""}
        >
          <Tag className="w-4 h-4 mr-2" />
          Categorias da loja
        </Button>
        <Button
          variant={tab === "settings" ? "default" : "outline"}
          onClick={() => setTab("settings")}
          className={tab === "settings" ? "bg-violet-600 hover:bg-violet-700" : ""}
        >
          <Settings2 className="w-4 h-4 mr-2" />
          Abertura e aprovação
        </Button>
        <Button
          variant={tab === "sellers" ? "default" : "outline"}
          onClick={() => setTab("sellers")}
          className={tab === "sellers" ? "bg-violet-600 hover:bg-violet-700" : ""}
        >
          <BadgeCheck className="w-4 h-4 mr-2" />
          Selos
        </Button>
        <Button
          variant={tab === "reviews" ? "default" : "outline"}
          onClick={() => setTab("reviews")}
          className={tab === "reviews" ? "bg-violet-600 hover:bg-violet-700" : ""}
        >
          <Star className="w-4 h-4 mr-2" />
          Avaliações
        </Button>
      </div>

      {tab === "categories" ? <AdminMarketplaceCategories /> : null}

      {tab === "settings" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label className="text-foreground">Marketplace aberto para a comunidade</Label>
                <p className="text-sm text-muted-foreground">
                  Desligado: só admin vê a vitrine. Ligado: membros entram sem novo deploy.
                </p>
              </div>
              <Switch
                checked={publicEnabled}
                onCheckedChange={(checked) => {
                  setPublicEnabled(checked);
                  void saveSetting(MARKETPLACE_PUBLIC_SETTING, checked);
                }}
              />
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label className="text-foreground">Anúncio novo entra em análise</Label>
                <p className="text-sm text-muted-foreground">
                  Padrão desligado: o anúncio nasce ativo. Ligado: fica pendente até o admin
                  aprovar.
                </p>
              </div>
              <Switch
                checked={requireApproval}
                onCheckedChange={(checked) => {
                  setRequireApproval(checked);
                  void saveSetting(MARKETPLACE_APPROVAL_SETTING, checked);
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {tab === "listings" ? (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchListings(search, filterStatus)}
                placeholder="Buscar anúncios..."
                className="pl-9 bg-white/5 border-white/10"
              />
            </div>
            <Select
              value={filterStatus}
              onValueChange={(v) => {
                const s = v === "all" ? "" : v;
                setFilterStatus(s);
                void fetchListings(search, s);
              }}
            >
              <SelectTrigger className="w-40 bg-white/5 border-white/10">
                <Filter className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pending">Em análise</SelectItem>
                <SelectItem value="active">Ativos</SelectItem>
                <SelectItem value="sold">Vendidos</SelectItem>
                <SelectItem value="paused">Pausados</SelectItem>
                <SelectItem value="expired">Expirados</SelectItem>
                <SelectItem value="deleted">Excluídos</SelectItem>
                <SelectItem value="removed">Removidos</SelectItem>
              </SelectContent>
            </Select>
            <Button
              onClick={() => void fetchListings(search, filterStatus)}
              className="bg-violet-600 hover:bg-violet-700"
            >
              <Search className="w-4 h-4 mr-2" /> Buscar
            </Button>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-white/5">
                    <th className="text-left px-4 py-3 text-muted-foreground font-medium">
                      Anúncio
                    </th>
                    <th className="text-left px-4 py-3 text-muted-foreground font-medium">Preço</th>
                    <th className="text-left px-4 py-3 text-muted-foreground font-medium">
                      Categoria
                    </th>
                    <th className="text-left px-4 py-3 text-muted-foreground font-medium">
                      Status
                    </th>
                    <th className="text-left px-4 py-3 text-muted-foreground font-medium">Views</th>
                    <th className="text-left px-4 py-3 text-muted-foreground font-medium">Data</th>
                    <th className="text-right px-4 py-3 text-muted-foreground font-medium">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array(6)
                      .fill(0)
                      .map((_, i) => (
                        <tr key={i} className="border-b border-white/5">
                          {Array(7)
                            .fill(0)
                            .map((_, j) => (
                              <td key={j} className="px-4 py-3">
                                <Skeleton className="h-8 rounded" />
                              </td>
                            ))}
                        </tr>
                      ))
                  ) : listings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted-foreground py-12">
                        Nenhum anúncio encontrado
                      </td>
                    </tr>
                  ) : (
                    listings.map((listing) => {
                      const statusConf = STATUS_CONFIG[listing.status] || STATUS_CONFIG.active;
                      return (
                        <tr
                          key={listing.id}
                          className="border-b border-white/5 hover:bg-white/5 transition-colors"
                        >
                          <td className="px-4 py-3 max-w-xs">
                            <p className="font-medium text-foreground truncate">{listing.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {listing.description?.slice(0, 50)}...
                            </p>
                          </td>
                          <td className="px-4 py-3 text-emerald-400 font-medium">
                            {listing.currency === "BRL" ? "R$" : listing.currency}{" "}
                            {listing.price.toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">{listing.category}</td>
                          <td className="px-4 py-3">
                            <Badge className={`text-xs ${statusConf.className}`}>
                              {statusConf.label}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-foreground">
                            <div className="flex items-center gap-1">
                              <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                              {listing.views_count}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">
                            {format(new Date(listing.created_at), "dd/MM/yy", { locale: ptBR })}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1 justify-end">
                              {listing.status === "pending" && (
                                <Button
                                  size="sm"
                                  className="h-8"
                                  onClick={() => void changeStatus(listing.id, "active")}
                                >
                                  Aprovar
                                </Button>
                              )}
                              <Select onValueChange={(v) => void changeStatus(listing.id, v)}>
                                <SelectTrigger className="h-8 w-32 text-xs bg-white/5 border-white/10">
                                  <SelectValue placeholder="Status" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="active">Aprovar / ativar</SelectItem>
                                  <SelectItem value="paused">Pausar</SelectItem>
                                  <SelectItem value="sold">Marcar vendido</SelectItem>
                                </SelectContent>
                              </Select>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 hover:bg-red-500/10"
                                onClick={() => setDeleteTarget(listing.id)}
                              >
                                <Trash2 className="w-4 h-4 text-red-400" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
            <DialogContent className="bg-background/95 backdrop-blur border-white/10">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-red-400">
                  <AlertTriangle className="w-5 h-5" /> Remover anúncio
                </DialogTitle>
                <DialogDescription>
                  O anúncio sai da vitrine. Os dados ficam guardados para auditoria.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
                  Cancelar
                </Button>
                <Button
                  className="bg-red-600 hover:bg-red-700"
                  onClick={() => deleteTarget && void handleDelete(deleteTarget)}
                >
                  <Trash2 className="w-4 h-4 mr-2" /> Remover
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : null}

      {tab === "sellers" ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 divide-y divide-white/10">
          {sellers.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">Nenhum vendedor encontrado.</p>
          ) : (
            sellers.map((seller) => (
              <div key={seller.user_id} className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">{seller.name || "Vendedor"}</p>
                  <p className="text-xs text-muted-foreground">
                    {seller.is_verified ? "Selo ativo" : "Sem selo"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor={`verify-${seller.user_id}`}>Verificado</Label>
                  <Switch
                    id={`verify-${seller.user_id}`}
                    checked={seller.is_verified}
                    onCheckedChange={() =>
                      void toggleSellerVerified(seller.user_id, seller.is_verified)
                    }
                  />
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {tab === "reviews" ? (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma avaliação ainda.</p>
          ) : (
            reviews.map((review) => (
              <div
                key={review.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-4"
              >
                <div>
                  <p className="font-medium">{review.rating} de 5</p>
                  <p className="text-sm text-muted-foreground">
                    {review.comment || "Sem comentário"}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => void removeReview(review.id)}>
                  Remover
                </Button>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
};

export default AdminMarketplace;
