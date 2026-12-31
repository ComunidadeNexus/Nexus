import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Send, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import MarketplaceGate from "@/components/marketplace/MarketplaceGate";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketplaceChat } from "@/hooks/useMarketplaceChat";
import { useMarketplaceListing } from "@/hooks/useMarketplace";
import { formatListingPrice } from "@/lib/marketplace";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const MarketplaceChatContent = () => {
  const { listingId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const otherUserId = params.get("com");
  const { listing, seller } = useMarketplaceListing(listingId);
  const { messages, counterpartId, listingOwnerId, isLoading, error, sendMessage } =
    useMarketplaceChat(listingId, otherUserId);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const counterpartLabel = useMemo(() => {
    if (!user || !listingOwnerId) return "Conversa";
    if (user.id === listingOwnerId) return "Comprador interessado";
    return seller?.name || "Vendedor";
  }, [listingOwnerId, seller?.name, user]);

  const handleSend = async () => {
    if (!draft.trim() || sending) return;
    setSending(true);
    const { error: sendError } = await sendMessage(draft);
    setSending(false);
    if (sendError) {
      toast.error(sendError);
      return;
    }
    setDraft("");
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col gap-3 px-3 sm:px-0">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-20 w-2/3 rounded-2xl" />
        <Skeleton className="ml-auto h-20 w-2/3 rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-3 py-16 text-center">
        <p className="mb-4 text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => navigate("/marketplace/mensagens")}>
          Voltar às conversas
        </Button>
      </div>
    );
  }

  if (user && listingOwnerId && user.id === listingOwnerId && !counterpartId) {
    return (
      <div className="px-3 py-16 text-center">
        <Store className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
        <h1 className="mb-2 text-xl font-bold">Escolha uma conversa</h1>
        <p className="mb-4 text-muted-foreground">
          Abra a caixa de conversas para responder quem chamou.
        </p>
        <Button onClick={() => navigate("/marketplace/mensagens")}>Ver conversas</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-3xl flex-col px-3 pb-4 sm:px-0">
      <button
        type="button"
        onClick={() => navigate(listingId ? `/marketplace/${listingId}` : "/marketplace")}
        className="mb-3 flex min-h-11 items-center gap-2 text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar ao anúncio
      </button>

      {listing && (
        <Link
          to={`/marketplace/${listing.id}`}
          className="mb-4 flex items-center gap-3 rounded-2xl border border-border bg-card p-3 transition-colors hover:border-[#00C6FF]/40"
        >
          <div className="h-14 w-14 overflow-hidden rounded-xl bg-muted">
            {listing.images[0] ? (
              <img src={listing.images[0]} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center">
                <Store className="h-6 w-6 text-muted-foreground" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">{listing.title}</p>
            <p className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#00C6FF] to-[#FF007F]">
              {formatListingPrice(listing.price)}
            </p>
            <p className="text-xs text-muted-foreground">{counterpartLabel}</p>
          </div>
        </Link>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-3 sm:p-4">
        {messages.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
            <p className="font-medium">Comece a conversa</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Combine detalhes, entrega e pagamento direto com a outra pessoa. A Nexus não
              intermedia o valor.
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const mine = message.sender_id === user?.id;
            return (
              <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm",
                    mine
                      ? "rounded-br-md bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white"
                      : "rounded-bl-md bg-muted text-foreground",
                  )}
                >
                  <p className="whitespace-pre-wrap">{message.content}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSend();
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Escreva sua mensagem..."
          className="h-12 rounded-full"
          maxLength={2000}
        />
        <Button
          type="submit"
          disabled={sending || !draft.trim()}
          className="h-12 w-12 rounded-full bg-gradient-to-r from-[#00C6FF] to-[#FF007F] p-0 text-white"
          aria-label="Enviar mensagem"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
    </div>
  );
};

const MarketplaceChat = () => (
  <MarketplaceGate>
    <MarketplaceChatContent />
  </MarketplaceGate>
);

export default MarketplaceChat;
