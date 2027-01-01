import { useNotifications, type Notification } from "@/hooks/useNotifications";
import NotificationItem from "@/components/notifications/NotificationItem";
import { Button } from "@/components/ui/button";
import { Bell, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listingChatPath } from "@/lib/marketplaceChat";

const Notifications = () => {
  const { notifications, unreadCount, isLoading, markAllAsRead } = useNotifications();
  const navigate = useNavigate();

  const handleNotificationClick = (notification: Notification) => {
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
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <main className="container mx-auto px-4 pt-20 pb-12 max-w-2xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Notificações</h1>
            {unreadCount > 0 && (
              <p className="text-sm text-muted-foreground">
                {unreadCount} não lida{unreadCount > 1 ? "s" : ""}
              </p>
            )}
          </div>
          {unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={markAllAsRead}>
              Marcar todas como lidas
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : notifications.length === 0 ? (
          <div className="glass-card rounded-xl p-12 text-center">
            <Bell className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
            <h3 className="text-lg font-medium mb-2">Nenhuma notificação</h3>
            <p className="text-muted-foreground">
              Você será notificado quando alguém interagir com seu conteúdo.
            </p>
          </div>
        ) : (
          <div className="glass-card rounded-xl divide-y divide-border overflow-hidden">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                onClick={() => handleNotificationClick(notification)}
                className="cursor-pointer hover:bg-accent/50 transition-colors"
              >
                <NotificationItem notification={notification} showFull />
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Notifications;
