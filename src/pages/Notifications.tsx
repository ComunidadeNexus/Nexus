import { useNotifications, type Notification } from "@/hooks/useNotifications";
import NotificationItem from "@/components/notifications/NotificationItem";
import { Button } from "@/components/ui/button";
import { Bell, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listingChatPath } from "@/lib/marketplaceChat";

const Notifications = () => {
  const { notifications, unreadCount, isLoading, error, markAllAsRead, markAsRead, refetch } =
    useNotifications();
  const navigate = useNavigate();

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.is_read) {
      void markAsRead(notification.id);
    }
    if (notification.listing_id && notification.type === "message") {
      navigate(listingChatPath(notification.listing_id, notification.actor_id || undefined));
    } else if (notification.listing_id) {
      navigate("/marketplace/meus");
    } else if (notification.post_id) {
      navigate(`/post/${notification.post_id}`);
    } else if (notification.type === "message") {
      navigate("/mensagens");
    } else if (notification.type === "follow" && notification.actor_id) {
      navigate(`/perfil/${notification.actor_id}`);
    }
  };

  return (
    <div className="w-full min-w-0 pb-4">
      <div className="flex items-center justify-between mb-6 gap-3">
        <div>
          <h1 className="text-2xl font-bold">Notificações</h1>
          {unreadCount > 0 && (
            <p className="text-sm text-muted-foreground">
              {unreadCount} não lida{unreadCount > 1 ? "s" : ""}
            </p>
          )}
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" className="min-h-11" onClick={markAllAsRead}>
            Marcar todas como lidas
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" aria-label="Carregando" />
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-[#1A282D] rounded-xl border border-gray-200 dark:border-gray-800 p-8 text-center">
          <p className="text-red-500 mb-4">{error}</p>
          <Button variant="outline" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white dark:bg-[#1A282D] rounded-xl border border-gray-200 dark:border-gray-800 p-12 text-center">
          <Bell className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h3 className="text-lg font-medium mb-2">Nenhuma notificação</h3>
          <p className="text-muted-foreground">
            Você será notificado quando alguém interagir com seu conteúdo.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#1A282D] rounded-xl border border-gray-200 dark:border-gray-800 divide-y divide-border overflow-hidden">
          {notifications.map((notification) => (
            <button
              key={notification.id}
              type="button"
              onClick={() => handleNotificationClick(notification)}
              className="w-full text-left cursor-pointer hover:bg-accent/50 transition-colors"
            >
              <NotificationItem notification={notification} showFull />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default Notifications;
