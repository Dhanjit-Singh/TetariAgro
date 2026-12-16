import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import {
  AppNotification,
  useNotifications,
} from "@/context/NotificationContext";
import { useToast } from "@/context/ToastContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import {
  Bell,
  CheckCheck,
  ChevronRight,
  Gift,
  Package,
  RefreshCw,
  Trash2,
} from "lucide-react-native";
import { useCallback } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function getRelativeTime(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();

  if (Number.isNaN(date.getTime())) return "";

  const diff = Math.max(0, now.getTime() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function getNotificationIcon(type: AppNotification["type"]) {
  switch (type) {
    case "order":
      return <Package size={21} color={COLORS.accentText} />;
    case "offer":
      return <Gift size={21} color="#D97706" />;
    default:
      return <Bell size={21} color="#64748B" />;
  }
}

function getNotificationLabel(type: AppNotification["type"]) {
  switch (type) {
    case "order":
      return "ORDER UPDATE";
    case "offer":
      return "OFFER & PROMOTION";
    default:
      return "GENERAL";
  }
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const {
    notifications,
    unreadCount,
    loading,
    refreshing,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();

  const handleRefresh = useCallback(() => {
    void fetchNotifications(true);
  }, [fetchNotifications]);

  const handleMarkAllRead = async () => {
    try {
      await markAllAsRead();
      showToast("All notifications marked as read.", "success");
    } catch {
      showToast("Unable to update notifications.", "error");
    }
  };

  const handleDelete = (notification: AppNotification) => {
    Alert.alert(
      "Delete Notification",
      "Are you sure you want to delete this notification?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteNotification(notification._id);
              showToast("Notification deleted.", "success");
            } catch {
              showToast("Unable to delete notification.", "error");
            }
          },
        },
      ],
    );
  };

  const handleNotificationPress = async (notification: AppNotification) => {
    // Mark this notification as read first.
    if (!notification.isRead) {
      try {
        await markAsRead(notification._id);
      } catch {
        showToast("Unable to update notification.", "error");
      }
    }

    // Navigate to the specific order details page.
    if (notification.type === "order") {
      const orderId = notification.data?.orderId;

      if (
        (typeof orderId === "string" && orderId.trim()) ||
        typeof orderId === "number"
      ) {
        router.push({
          pathname: "/order/[id]",
          params: {
            id: String(orderId),
          },
        } as any);

        return;
      }

      showToast(
        "Order details are unavailable for this notification.",
        "error",
      );
    }
  };

  const renderNotification = (item: AppNotification) => (
    <Pressable
      key={item._id}
      style={({ pressed }) => [
        styles.notificationCard,
        !item.isRead && styles.unreadCard,
        pressed && styles.pressed,
      ]}
      onPress={() => void handleNotificationPress(item)}
    >
      <View style={styles.notificationTop}>
        <View style={styles.notificationIcon}>
          {getNotificationIcon(item.type)}
        </View>

        <View style={styles.notificationContent}>
          <View style={styles.titleRow}>
            <Text style={styles.notificationTitle} numberOfLines={2}>
              {item.title}
            </Text>

            {!item.isRead && <View style={styles.unreadDot} />}
          </View>

          <Text style={styles.notificationBody}>{item.body}</Text>

          <View style={styles.metaRow}>
            <Text style={styles.notificationType}>
              {getNotificationLabel(item.type)}
            </Text>

            <Text style={styles.timeText}>
              {getRelativeTime(item.createdAt)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.cardActions}>
        {item.type === "order" && (
          <View style={styles.viewOrder}>
            <Text style={styles.viewOrderText}>{t("viewOrders")}</Text>
            <ChevronRight size={14} color={COLORS.accentText} />
          </View>
        )}

        <Pressable
          style={styles.deleteButton}
          hitSlop={8}
          onPress={() => handleDelete(item)}
        >
          <Trash2 size={17} color={COLORS.muted} />
        </Pressable>
      </View>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.accentText}
            colors={[COLORS.accentText]}
          />
        }
      >
        <ScreenHeader title="Notifications" showCart={true} />

        <View style={styles.content}>
          {/* Page Introduction */}
          <View style={styles.intro}>
            <View>
              <Text style={styles.heading}>{t("notificationCenter")}</Text>
              <Text style={styles.description}>
                {t("notificationCenterDescription")}
              </Text>
            </View>

            <View style={styles.unreadSummary}>
              <Bell size={15} color={COLORS.accentText} />
              <Text style={styles.unreadSummaryText}>
                {unreadCount} {t("unread")}
              </Text>
            </View>
          </View>

          {/* Notification Header */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {t("recentNotifications").toUpperCase()}
            </Text>

            {unreadCount > 0 && (
              <Pressable
                style={styles.markAllButton}
                onPress={() => void handleMarkAllRead()}
              >
                <CheckCheck size={15} color={COLORS.accentText} />
                <Text style={styles.markAllText}>{t("markAllRead")}</Text>
              </Pressable>
            )}
          </View>

          {/* Loading */}
          {loading && notifications.length === 0 ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={COLORS.accentText} />
              <Text style={styles.emptySubtitle}>
                {t("loadingYourNotifications")}
              </Text>
            </View>
          ) : notifications.length === 0 ? (
            /* Empty State */
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Bell size={34} color={COLORS.muted} />
              </View>

              <Text style={styles.emptyTitle}>{t("allCaughtUp")}</Text>

              <Text style={styles.emptySubtitle}>
                {t("noNotificationsDescription")}
              </Text>

              <Pressable style={styles.refreshButton} onPress={handleRefresh}>
                <RefreshCw size={16} color={COLORS.accentText} />
                <Text style={styles.refreshText}>{t("refresh")}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.notificationList}>
              {notifications.map(renderNotification)}
            </View>
          )}

          {/* Footer */}
          <AppFooter />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 30,
  },

  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },

  intro: {
    marginBottom: SPACING.lg,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },

  heading: {
    fontSize: 24,
    fontWeight: "800",
    color: COLORS.text,
  },

  description: {
    fontSize: 13,
    color: COLORS.sub,
    marginTop: 6,
    lineHeight: 20,
    flex: 1,
  },

  unreadSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  unreadSummaryText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.accentText,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: COLORS.muted,
    letterSpacing: 1,
  },

  markAllButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 6,
  },

  markAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.accentText,
  },

  notificationList: {
    gap: 12,
  },

  notificationCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  unreadCard: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.card,
  },

  notificationTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },

  notificationIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  notificationContent: {
    flex: 1,
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  notificationTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
    lineHeight: 20,
  },

  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
  },

  notificationBody: {
    fontSize: 12,
    lineHeight: 19,
    color: COLORS.sub,
    marginTop: 6,
  },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 11,
    gap: 8,
  },

  notificationType: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.7,
    color: COLORS.accentText,
  },

  timeText: {
    fontSize: 10,
    color: COLORS.muted,
  },

  cardActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },

  viewOrder: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },

  viewOrderText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.accentText,
  },

  deleteButton: {
    width: 34,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },

  pressed: {
    opacity: 0.7,
  },

  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 55,
    gap: 12,
  },

  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 35,
    marginTop: 8,
  },

  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.text,
    textAlign: "center",
  },

  emptySubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 8,
  },

  refreshButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
  },

  refreshText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.accentText,
  },
});
