import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from "react";

import { authedFetch } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { addNotificationListeners } from "@/utils/notifications";

export type NotificationType = "order" | "offer" | "general";

export interface AppNotification {
  _id: string;
  title: string;
  body: string;
  type: NotificationType;
  data?: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  refreshing: boolean;
  fetchNotifications: (refresh?: boolean) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(
  undefined,
);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, ready } = useAuth();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(
    async (refresh = false) => {
      if (!isAuthenticated) return;

      try {
        if (refresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const response = await authedFetch(
          "/notifications/history?page=1&limit=20",
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Failed to fetch notifications");
        }

        setNotifications(result.notifications ?? []);
        setUnreadCount(result.unreadCount ?? 0);
      } catch (error) {
        console.error("Fetch notifications error:", error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAuthenticated],
  );

  useEffect(() => {
    if (ready && isAuthenticated) {
      void fetchNotifications();
    }

    if (ready && !isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [ready, isAuthenticated, fetchNotifications]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;

    const unsubscribe = addNotificationListeners(() => {
      void fetchNotifications(true);
    });

    return unsubscribe;
  }, [ready, isAuthenticated, fetchNotifications]);

  const markAsRead = useCallback(async (id: string) => {
    try {
      const response = await authedFetch(`/notifications/${id}/read`, {
        method: "PATCH",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to mark notification as read",
        );
      }

      setNotifications((previous) =>
        previous.map((item) =>
          item._id === id ? { ...item, isRead: true } : item,
        ),
      );

      setUnreadCount((previous) => Math.max(0, previous - 1));
    } catch (error) {
      console.error("Mark notification as read error:", error);
      throw error;
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      const response = await authedFetch("/notifications/read-all", {
        method: "PATCH",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to mark all as read");
      }

      setNotifications((previous) =>
        previous.map((item) => ({ ...item, isRead: true })),
      );

      setUnreadCount(0);
    } catch (error) {
      console.error("Mark all notifications as read error:", error);
      throw error;
    }
  }, []);

  const deleteNotification = useCallback(
    async (id: string) => {
      try {
        const response = await authedFetch(`/notifications/${id}`, {
          method: "DELETE",
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Failed to delete notification");
        }

        setNotifications((previous) =>
          previous.filter((item) => item._id !== id),
        );

        // Refresh the unread count from the server to keep it accurate.
        void fetchNotifications(true);
      } catch (error) {
        console.error("Delete notification error:", error);
        throw error;
      }
    },
    [fetchNotifications],
  );

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        refreshing,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
        deleteNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotifications must be used inside NotificationProvider",
    );
  }

  return context;
}
