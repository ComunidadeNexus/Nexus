import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ONBOARDING_INTERESTS } from "@/lib/engagement";
import { useOnboarding } from "@/hooks/useEngagement";
import { useNucleos } from "@/hooks/useNucleos";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import CreatePostModal from "@/components/community/CreatePostModal";
import { toast } from "sonner";

export function OnboardingModal() {
  const { user } = useAuth();
  const { data, isLoading } = useOnboarding();
  const { nucleos, joinNucleo, isMember } = useNucleos();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [postOpen, setPostOpen] = useState(false);

  const open = Boolean(user) && !isLoading && (!data || data.status === "pending");

  const suggested = useMemo(() => {
    const publicNucleos = nucleos.filter((nucleo) => !nucleo.is_private);
    if (interests.length === 0) return publicNucleos.slice(0, 4);
    const keys = interests.join(" ");
    const matched = publicNucleos.filter((nucleo) => {
      const hay = `${nucleo.name} ${nucleo.slug} ${nucleo.description || ""}`.toLowerCase();
      return (
        interests.some((interest) => hay.includes(interest.replace("-", " "))) || hay.includes(keys)
      );
    });
    return (matched.length > 0 ? matched : publicNucleos).slice(0, 4);
  }, [nucleos, interests]);

  const finish = async (skipped: boolean) => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.rpc("complete_onboarding", {
      p_interests: skipped ? [] : interests,
      p_skipped: skipped,
    });
    setSaving(false);
    if (error) {
      toast.error("Não foi possível salvar as boas-vindas.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["onboarding", user.id] });
  };

  if (!open) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={() => undefined}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {step === 0 && "Bem-vindo à Nexus"}
              {step === 1 && "Núcleos para você"}
              {step === 2 && "Seu primeiro post"}
            </DialogTitle>
          </DialogHeader>

          {step === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Escolha seus interesses para personalizar o começo. Você pode pular.
              </p>
              <div className="flex flex-wrap gap-2">
                {ONBOARDING_INTERESTS.map((interest) => {
                  const active = interests.includes(interest.key);
                  return (
                    <button
                      key={interest.key}
                      type="button"
                      onClick={() =>
                        setInterests((current) =>
                          active
                            ? current.filter((item) => item !== interest.key)
                            : [...current, interest.key],
                        )
                      }
                      className={`min-h-11 px-3 rounded-full text-sm font-semibold border ${
                        active
                          ? "bg-primary/15 text-primary border-primary/30"
                          : "bg-muted text-foreground border-transparent"
                      }`}
                    >
                      {interest.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
                <Button
                  variant="ghost"
                  className="min-h-11"
                  disabled={saving}
                  onClick={() => void finish(true)}
                >
                  Pular
                </Button>
                <Button className="min-h-11" onClick={() => setStep(1)}>
                  Continuar
                </Button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Entre em núcleos públicos sugeridos. Dá para fazer isso depois.
              </p>
              <div className="space-y-2">
                {suggested.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum núcleo público ainda.</p>
                ) : (
                  suggested.map((nucleo) => (
                    <div
                      key={nucleo.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border p-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{nucleo.name}</p>
                        <p className="text-xs text-muted-foreground truncate">n/{nucleo.slug}</p>
                      </div>
                      <Button
                        size="sm"
                        className="min-h-11"
                        variant={isMember(nucleo.id) ? "secondary" : "default"}
                        disabled={isMember(nucleo.id)}
                        onClick={() => void joinNucleo(nucleo.id)}
                      >
                        {isMember(nucleo.id) ? "Membro" : "Entrar"}
                      </Button>
                    </div>
                  ))
                )}
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
                <Button
                  variant="ghost"
                  className="min-h-11"
                  disabled={saving}
                  onClick={() => void finish(true)}
                >
                  Pular
                </Button>
                <Button className="min-h-11" onClick={() => setStep(2)}>
                  Continuar
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Que tal se apresentar? Um post curto já conta para a sequência e as missões.
              </p>
              <Button className="w-full min-h-11" onClick={() => setPostOpen(true)}>
                Escrever primeiro post
              </Button>
              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
                <Button
                  variant="ghost"
                  className="min-h-11"
                  disabled={saving}
                  onClick={() => void finish(true)}
                >
                  Pular
                </Button>
                <Button className="min-h-11" disabled={saving} onClick={() => void finish(false)}>
                  Concluir
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <CreatePostModal
        open={postOpen}
        onOpenChange={setPostOpen}
        onPostCreated={() => {
          setPostOpen(false);
          void finish(false);
        }}
      />
    </>
  );
}
