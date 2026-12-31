import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

type ReportListingModalProps = {
  listingId: string;
  listingTitle: string;
  sellerId: string;
};

const ReportListingModal = ({ listingId, listingTitle, sellerId }: ReportListingModalProps) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user } = useAuth();

  const handleReport = async () => {
    if (!reason.trim()) {
      toast.error("Escreva o motivo da denúncia.");
      return;
    }
    if (!user) {
      toast.error("Você precisa estar logado para denunciar.");
      return;
    }
    if (user.id === sellerId) {
      toast.error("Você não pode denunciar o próprio anúncio.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.from("reports").insert({
        reporter_id: user.id,
        reported_user_id: sellerId,
        reported_listing_id: listingId,
        reason: `Anúncio "${listingTitle}": ${reason.trim()}`,
        status: "pending",
      });
      if (error) throw error;
      toast.success("Denúncia enviada. A equipe vai analisar.");
      setOpen(false);
      setReason("");
    } catch (error) {
      console.error(error);
      toast.error("Não foi possível enviar a denúncia.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11">
          <Flag className="w-4 h-4" />
          Denunciar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-500">
            <Flag className="w-5 h-5" />
            Denunciar anúncio
          </DialogTitle>
          <DialogDescription>
            Você está denunciando <strong>{listingTitle}</strong>. A moderação analisa o caso na
            central de denúncias.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Descreva o problema: golpe, item proibido, anúncio enganoso..."
          className="min-h-[120px]"
        />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleReport()}
            disabled={isSubmitting}
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Enviar denúncia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ReportListingModal;
