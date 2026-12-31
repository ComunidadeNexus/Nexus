import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Store } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import MarketplaceGate from "@/components/marketplace/MarketplaceGate";
import MarketplaceListingForm, {
  type ListingFormData,
} from "@/components/marketplace/MarketplaceListingForm";
import type { MarketplaceListing } from "@/hooks/useMarketplace";

const EditListingForm = () => {
  const { listingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [listing, setListing] = useState<MarketplaceListing | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!listingId) return;
      setLoading(true);
      const { data, error } = await supabase
        .from("marketplace_listings")
        .select("*")
        .eq("id", listingId)
        .maybeSingle();
      if (error || !data) {
        setListing(null);
      } else {
        setListing({
          ...data,
          subcategory: data.subcategory ?? null,
          images: Array.isArray(data.images) ? (data.images as unknown as string[]) : [],
        });
      }
      setLoading(false);
    };
    void load();
  }, [listingId]);

  const onSubmit = async (data: ListingFormData, images: string[]) => {
    if (!user || !listingId) return;
    const { error } = await supabase
      .from("marketplace_listings")
      .update({
        title: data.title,
        description: data.description,
        price: data.price,
        category: data.category,
        subcategory: data.subcategory || null,
        condition: data.condition || null,
        location: data.location || null,
        is_negotiable: data.is_negotiable,
        images,
      })
      .eq("id", listingId)
      .eq("user_id", user.id);

    if (error) {
      toast.error("Não foi possível salvar as alterações.");
      return;
    }
    toast.success("Anúncio atualizado.");
    navigate(`/marketplace/${listingId}`);
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (
    !listing ||
    listing.user_id !== user?.id ||
    listing.status === "deleted" ||
    listing.status === "removed"
  ) {
    return (
      <div className="px-3 py-16 text-center">
        <Store className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
        <h1 className="mb-2 text-xl font-bold">Você não pode editar este anúncio</h1>
        <Button variant="outline" onClick={() => navigate("/marketplace/meus")}>
          Ir para meus anúncios
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-28 sm:px-0 md:pb-10">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-6 flex min-h-11 items-center gap-2 text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar
      </button>
      <h1 className="mb-6 text-2xl font-bold sm:text-3xl">Editar anúncio</h1>
      <MarketplaceListingForm
        userId={user.id}
        submitLabel="Salvar alterações"
        initialValues={{
          title: listing.title,
          description: listing.description,
          price: listing.price,
          category: listing.category,
          subcategory: listing.subcategory || "",
          condition: listing.condition || "",
          location: listing.location || "",
          is_negotiable: listing.is_negotiable,
        }}
        initialImages={listing.images}
        onSubmit={onSubmit}
        onCancel={() => navigate(-1)}
      />
    </div>
  );
};

const EditListing = () => (
  <MarketplaceGate>
    <EditListingForm />
  </MarketplaceGate>
);

export default EditListing;
