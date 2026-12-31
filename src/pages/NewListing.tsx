import { ArrowLeft, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketplaceAccess } from "@/hooks/useMarketplaceAccess";
import MarketplaceGate from "@/components/marketplace/MarketplaceGate";
import MarketplaceListingForm, {
  type ListingFormData,
} from "@/components/marketplace/MarketplaceListingForm";

const NewListingForm = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { requireApproval, isAdmin } = useMarketplaceAccess();

  const onSubmit = async (data: ListingFormData, images: string[]) => {
    if (!user) {
      toast.error("Você precisa estar logado");
      return;
    }

    try {
      const { data: created, error } = await supabase
        .from("marketplace_listings")
        .insert([
          {
            title: data.title,
            description: data.description,
            price: data.price,
            category: data.category,
            subcategory: data.subcategory || null,
            condition: data.condition || null,
            location: data.location || null,
            is_negotiable: data.is_negotiable,
            user_id: user.id,
            images,
          },
        ])
        .select("id, status")
        .single();

      if (error) throw error;

      if (created?.status === "pending" || (requireApproval && !isAdmin)) {
        toast.success("Anúncio enviado para análise da equipe.");
        navigate("/marketplace/meus");
        return;
      }

      toast.success("Anúncio publicado com sucesso!");
      navigate(created?.id ? `/marketplace/${created.id}` : "/marketplace");
    } catch (error) {
      console.error("Error creating listing:", error);
      toast.error("Erro ao criar anúncio");
    }
  };

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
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
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl">Criar anúncio</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Publique com fotos, preço e descrição. O comprador fala com você pelo chat do anúncio.
        </p>
      </div>
      <MarketplaceListingForm
        userId={user.id}
        submitLabel="Publicar anúncio"
        onSubmit={onSubmit}
        onCancel={() => navigate(-1)}
      />
    </div>
  );
};

const NewListing = () => (
  <MarketplaceGate>
    <NewListingForm />
  </MarketplaceGate>
);

export default NewListing;
