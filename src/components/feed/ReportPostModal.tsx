import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface ReportPostModalProps {
  postId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ReportPostModal = ({ postId, open, onOpenChange }: ReportPostModalProps) => {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user } = useAuth();

  const handleReport = async () => {
    if (!reason.trim()) {
      toast.error("Por favor, digite o motivo da denúncia.");
      return;
    }
    if (!user) {
      toast.error("Você precisa estar logado para reportar.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.from("reports").insert({
        reporter_id: user.id,
        reported_post_id: postId,
        reason: reason.trim(),
        status: "pending",
      });
      if (error) throw error;

      toast.success("Denúncia enviada. Analisaremos em breve.");
      onOpenChange(false);
      setReason("");
    } catch (err) {
      console.error(err);
      toast.error("Ocorreu um erro ao enviar a denúncia.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-500">
            <Flag className="w-5 h-5" />
            Reportar post
          </DialogTitle>
          <DialogDescription>
            Descreva o motivo da denúncia. A equipe de moderação vai analisar.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex: spam, conteúdo ofensivo, golpe..."
            className="min-h-[120px] resize-none focus-visible:ring-red-500"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={handleReport}
            disabled={isSubmitting || !reason.trim()}
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Enviar denúncia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ReportPostModal;
