import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  canSendMarketplaceMessage,
  groupMarketplaceThreads,
  type MarketplaceChatMessage,
} from "@/lib/marketplaceChat";

export function useMarketplaceInbox() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<MarketplaceChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInbox = useCallback(async () => {
    if (!user) {
      setMessages([]);
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      setError(null);
      const { data, error: queryError } = await supabase
        .from("marketplace_messages")
        .select("*")
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order("created_at", { ascending: false });
      if (queryError) throw queryError;
      setMessages((data || []) as MarketplaceChatMessage[]);
    } catch (err) {
      console.error("Error fetching marketplace inbox:", err);
      setError("Não foi possível carregar as conversas do marketplace.");
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchInbox();
  }, [fetchInbox]);

  const threads = useMemo(
    () => (user ? groupMarketplaceThreads(user.id, messages) : []),
    [messages, user],
  );

  return { threads, isLoading, error, refetch: fetchInbox };
}

export function useMarketplaceChat(listingId?: string, otherUserId?: string | null) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<MarketplaceChatMessage[]>([]);
  const [listingOwnerId, setListingOwnerId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const counterpartId = useMemo(() => {
    if (!user || !listingOwnerId) return otherUserId || null;
    if (user.id === listingOwnerId) return otherUserId || null;
    return listingOwnerId;
  }, [listingOwnerId, otherUserId, user]);

  const fetchChat = useCallback(async () => {
    if (!listingId || !user) {
      setMessages([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const { data: listing, error: listingError } = await supabase
        .from("marketplace_listings")
        .select("user_id")
        .eq("id", listingId)
        .maybeSingle();
      if (listingError) throw listingError;
      if (!listing) {
        setError("Anúncio não encontrado.");
        setMessages([]);
        return;
      }
      setListingOwnerId(listing.user_id);

      const otherId = user.id === listing.user_id ? otherUserId : listing.user_id;
      if (!otherId) {
        setMessages([]);
        return;
      }

      const { data, error: queryError } = await supabase
        .from("marketplace_messages")
        .select("*")
        .eq("listing_id", listingId)
        .order("created_at", { ascending: true });
      if (queryError) throw queryError;
      const thread = ((data || []) as MarketplaceChatMessage[]).filter(
        (message) =>
          (message.sender_id === user.id && message.receiver_id === otherId) ||
          (message.sender_id === otherId && message.receiver_id === user.id),
      );
      setMessages(thread);

      const unreadIds = thread
        .filter((message) => message.receiver_id === user.id && !message.is_read)
        .map((message) => message.id);
      if (unreadIds.length > 0) {
        await supabase.from("marketplace_messages").update({ is_read: true }).in("id", unreadIds);
      }
    } catch (err) {
      console.error("Error fetching marketplace chat:", err);
      setError("Não foi possível abrir esta conversa.");
    } finally {
      setIsLoading(false);
    }
  }, [listingId, otherUserId, user]);

  useEffect(() => {
    void fetchChat();
  }, [fetchChat]);

  useEffect(() => {
    if (!listingId || !user) return;
    const channel = supabase
      .channel(`marketplace-chat-${listingId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "marketplace_messages",
          filter: `listing_id=eq.${listingId}`,
        },
        () => {
          void fetchChat();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchChat, listingId, user]);

  const sendMessage = async (content: string) => {
    if (!user || !listingId || !counterpartId || !listingOwnerId) {
      return { error: "Conversa incompleta" };
    }
    if (
      !canSendMarketplaceMessage({
        senderId: user.id,
        receiverId: counterpartId,
        listingOwnerId,
      })
    ) {
      return { error: "Você não pode enviar mensagem neste anúncio" };
    }

    const trimmed = content.trim();
    if (!trimmed) return { error: "Escreva uma mensagem" };

    try {
      const { error: insertError } = await supabase.from("marketplace_messages").insert({
        listing_id: listingId,
        sender_id: user.id,
        receiver_id: counterpartId,
        content: trimmed,
      });
      if (insertError) throw insertError;
      await fetchChat();
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao enviar mensagem";
      return { error: message };
    }
  };

  return {
    messages,
    listingOwnerId,
    counterpartId,
    isLoading,
    error,
    sendMessage,
    refetch: fetchChat,
  };
}
