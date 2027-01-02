import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useDirectMessages, useConversation } from "@/hooks/useDirectMessages";
import { UserAvatar, ProfileName } from "@/components/profile/ProfileLink";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Send, ArrowLeft, MessageCircle, Smile, SmilePlus } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import EmojiPicker from "emoji-picker-react";
import GifPicker from "@/components/feed/GifPicker";
import { renderMessageContent } from "@/utils/textParser";
import { toast } from "sonner";

const Messages = () => {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { conversations, isLoading: conversationsLoading } = useDirectMessages();
  const {
    messages,
    isLoading: messagesLoading,
    sendMessage,
    otherUser,
  } = useConversation(conversationId || null);
  const [newMessage, setNewMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!newMessage.trim() || isSending) return;
    setIsSending(true);
    const result = await sendMessage(newMessage.trim());
    if (result?.error) {
      toast.error("Erro ao enviar mensagem");
    } else {
      setNewMessage("");
    }
    setIsSending(false);
  };

  const handleEmojiSelect = (emojiData: { emoji: string }) => {
    setNewMessage((prev) => prev + emojiData.emoji);
  };

  const handleGifSelect = async (gifUrl: string) => {
    const messageWithGif = newMessage ? `${newMessage} [GIF:${gifUrl}]` : `[GIF:${gifUrl}]`;
    setIsSending(true);
    const result = await sendMessage(messageWithGif);
    if (result?.error) {
      toast.error("Erro ao enviar mensagem");
    } else {
      setNewMessage("");
      setShowGifPicker(false);
    }
    setIsSending(false);
  };

  const selectedConversation = conversations.find((c) => c.id === conversationId);
  const peer = otherUser || selectedConversation?.participants[0];

  return (
    <div className="w-full min-w-0 h-[calc(100dvh-8.75rem)] lg:h-[calc(100dvh-6.5rem)] bg-white dark:bg-[#1A282D] rounded-xl border border-gray-200 dark:border-gray-800 flex overflow-hidden shadow-sm">
      {/* Conversations List */}
      <aside
        className={cn(
          "border-r border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-[#152024]/50 min-w-0",
          conversationId ? "hidden md:block md:w-80 shrink-0" : "w-full md:w-80",
        )}
      >
        <div className="p-4 border-b border-gray-200 dark:border-gray-800">
          <h2 className="font-bold flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-primary" />
            Mensagens
          </h2>
        </div>
        <ScrollArea className="h-[calc(100%-3.5rem)]">
          {conversationsLoading && conversations.length === 0 ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8 px-4">
              Nenhuma conversa ainda. Abra um perfil e toque em Mensagem.
            </p>
          ) : (
            <div className="p-2 space-y-1">
              {conversations.map((conv) => {
                const listPeer = conv.participants[0];
                return (
                  <button
                    key={conv.id}
                    onClick={() => navigate(`/mensagens/${conv.id}`)}
                    className={cn(
                      "w-full flex items-center gap-3 min-h-11 p-3 rounded-lg text-left transition-colors",
                      conv.id === conversationId
                        ? "bg-white dark:bg-[#2A3B42] shadow-sm"
                        : "hover:bg-gray-100 dark:hover:bg-[#202E33]",
                    )}
                  >
                    <UserAvatar
                      userId={listPeer?.user_id}
                      name={listPeer?.name}
                      avatarUrl={listPeer?.avatar_url}
                      className="w-12 h-12 border border-gray-200 dark:border-gray-700"
                      fallbackClassName="bg-primary/10 text-primary font-bold"
                      link={false}
                    />
                    <div className="flex-1 min-w-0">
                      <ProfileName
                        userId={listPeer?.user_id}
                        name={listPeer?.name}
                        isVerified={listPeer?.is_verified}
                        className="font-bold text-gray-900 dark:text-gray-100"
                        link={false}
                      />
                      {conv.lastMessage && (
                        <p className="text-sm text-gray-500 truncate">
                          {conv.lastMessage.content.includes("[GIF:")
                            ? "GIF"
                            : conv.lastMessage.content}
                        </p>
                      )}
                    </div>
                    {conv.unreadCount > 0 && (
                      <span className="w-5 h-5 bg-gradient-to-r from-[#00C6FF] to-[#FF007F] text-white text-xs rounded-full flex items-center justify-center font-bold">
                        {conv.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </aside>

      {/* Chat Area */}
      <main className={cn("flex-1 flex flex-col min-w-0", !conversationId && "hidden md:flex")}>
        {conversationId ? (
          <>
            {/* Header */}
            <div className="p-3 sm:p-4 border-b border-gray-200 dark:border-gray-800 flex items-center gap-3 bg-white dark:bg-[#1A282D]">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden text-gray-500 min-h-11 min-w-11"
                onClick={() => navigate("/mensagens")}
                aria-label="Voltar para conversas"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <UserAvatar
                userId={peer?.user_id}
                name={peer?.name}
                avatarUrl={peer?.avatar_url}
                className="w-11 h-11 border border-gray-200 dark:border-gray-700"
                fallbackClassName="bg-primary/10 text-primary font-bold"
              />
              <ProfileName
                userId={peer?.user_id}
                name={peer?.name}
                isVerified={peer?.is_verified}
                className="font-bold text-gray-900 dark:text-gray-100 text-lg min-h-11"
              />
            </div>

            {/* Messages */}
            <ScrollArea className="flex-1 p-4 bg-gray-50/30 dark:bg-[#0B1416]/30">
              {messagesLoading && messages.length === 0 ? (
                <div className="flex items-center justify-center h-full">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-500 px-6 text-center">
                  <p className="font-medium">Nenhuma mensagem ainda</p>
                  <p className="text-sm mt-1">Diga olá para {peer?.name || "esta pessoa"}.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((msg) => {
                    const isOwn = msg.sender_id === user?.id;
                    return (
                      <div
                        key={msg.id}
                        className={cn("flex", isOwn ? "justify-end" : "justify-start")}
                      >
                        <div
                          className={cn(
                            "max-w-[75%] px-5 py-3 shadow-sm",
                            isOwn
                              ? "bg-gradient-to-br from-[#00C6FF] to-[#0072FF] text-white rounded-2xl rounded-tr-sm"
                              : "bg-white dark:bg-[#2A3B42] text-gray-800 dark:text-gray-200 rounded-2xl rounded-tl-sm border border-gray-100 dark:border-gray-700",
                          )}
                        >
                          <div className="leading-relaxed">{renderMessageContent(msg.content)}</div>
                          <p
                            className={cn(
                              "text-[10px] mt-1 font-medium",
                              isOwn ? "text-white/70 text-right" : "text-gray-400 text-left",
                            )}
                          >
                            {formatDistanceToNow(new Date(msg.created_at), {
                              addSuffix: true,
                              locale: ptBR,
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </ScrollArea>

            {/* Input */}
            <div className="p-3 sm:p-4 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-[#1A282D] shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex gap-2 sm:gap-3 min-w-0"
              >
                <div className="flex-1 relative flex items-center min-w-0">
                  <Input
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Escreva sua mensagem..."
                    className="w-full min-w-0 rounded-full px-4 sm:px-6 pr-16 sm:pr-20 bg-gray-100 dark:bg-[#0B1416] border-none focus-visible:ring-1 focus-visible:ring-primary h-12"
                  />
                  <div className="absolute right-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowEmojiPicker(!showEmojiPicker);
                        setShowGifPicker(false);
                      }}
                      className="p-1.5 text-gray-400 hover:text-purple-500 hover:bg-purple-50 dark:hover:bg-purple-500/10 rounded-full transition-colors"
                    >
                      <Smile className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowGifPicker(!showGifPicker);
                        setShowEmojiPicker(false);
                      }}
                      className="p-1.5 text-gray-400 hover:text-purple-500 hover:bg-purple-50 dark:hover:bg-purple-500/10 rounded-full transition-colors"
                    >
                      <SmilePlus className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Popovers */}
                  {showGifPicker && (
                    <GifPicker onSelect={handleGifSelect} onClose={() => setShowGifPicker(false)} />
                  )}
                  {showEmojiPicker && (
                    <div className="absolute bottom-full mb-2 right-0 z-50 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl">
                      <EmojiPicker onEmojiClick={handleEmojiSelect} width={280} height={320} />
                    </div>
                  )}
                </div>
                <Button
                  type="submit"
                  disabled={isSending || !newMessage.trim()}
                  className="rounded-full min-w-12 min-h-12 w-12 h-12 p-0 flex items-center justify-center bg-gradient-to-r from-[#00C6FF] to-[#0072FF] hover:opacity-90 shadow-md transition-opacity shrink-0"
                >
                  <Send className="w-5 h-5 ml-1" />
                </Button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-400 px-6 text-center">
            <MessageCircle className="w-16 h-16 mb-4 opacity-20" />
            <p className="text-lg font-medium text-gray-500">Nenhuma conversa selecionada</p>
            <p className="text-sm mt-1">
              Escolha alguém na lista ao lado para começar a conversar.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};

export default Messages;
