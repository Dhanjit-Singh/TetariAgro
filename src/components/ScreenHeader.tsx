import appLogo from "@/assets/images/logo.jpg";
import { useCart } from "@/context/CartContext";
import { useNotifications } from "@/context/NotificationContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import { Bell } from "lucide-react-native";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

type Props = {
  showBack?: boolean;
  showCart?: boolean;
  title?: string;
  backFallback?: string;
};

export function ScreenHeader({
  showBack = false,
  showCart = true,
  title,
  backFallback,
}: Props) {
  const router = useRouter();
  const { count } = useCart();
  const { unreadCount, markAllAsRead } = useNotifications();

  const handleBack = () => {
    if (backFallback) {
      router.replace(backFallback as any);
      return;
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)" as any);
    }
  };

  const handleLogoPress = () => {
    router.replace("/(tabs)" as any);
  };

  const handleNotificationsPress = async () => {
    router.push("/notifications" as any);
    try {
      await markAllAsRead();
    } catch (error) {
      console.error("Unable to mark notifications as read:", error);
    }
    // await markAllAsRead();
    // router.push("/notifications" as any);
  };

  return (
    <View style={styles.header}>
      {showBack ? (
        <Pressable style={styles.iconBtn} onPress={handleBack}>
          <Text style={styles.iconText}>‹</Text>
        </Pressable>
      ) : (
        <Pressable style={styles.logoContainer} onPress={handleLogoPress}>
          <Image source={appLogo} style={styles.logo} resizeMode="contain" />
        </Pressable>
      )}

      <View style={styles.center}>
        {title ? (
          <Text style={styles.title}>{title}</Text>
        ) : (
          <>
            <Text style={styles.title}>
              Tetari<Text style={styles.accent}>STORE</Text>
            </Text>
            <Text style={styles.subtitle}>FARM FRESH • QUALITY • TRUST</Text>
          </>
        )}
      </View>

      {/* {showCart ? (
        <Pressable style={styles.iconBtn} onPress={() => router.push("/cart")}>
          <Text style={{ fontSize: 19 }}>🛒</Text>

          {count > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {count > 99 ? "99+" : String(count)}
              </Text>
            </View>
          )}
        </Pressable>
      ) : (
        <View style={styles.iconBtn} />
      )} */}

      <View style={styles.actions}>
        {/* Notification Bell */}
        <Pressable style={styles.iconBtn} onPress={handleNotificationsPress}>
          <Bell size={21} color={COLORS.text} strokeWidth={2} />

          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {unreadCount > 99 ? "99+" : String(unreadCount)}
              </Text>
            </View>
          )}
        </Pressable>

        {/* Existing Cart */}
        {showCart ? (
          <Pressable
            style={styles.iconBtn}
            onPress={() => router.push("/cart")}
          >
            <Text style={{ fontSize: 19 }}>🛒</Text>

            {count > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {count > 99 ? "99+" : String(count)}
                </Text>
              </View>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.lg + 2,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.bg,
  },

  iconBtn: {
    width: 43,
    height: 43,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
  },

  iconText: {
    fontSize: 32,
    color: COLORS.text,
    lineHeight: 36,
  },

  center: {
    alignItems: "center",
  },

  title: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.text,
    letterSpacing: 0.3,
  },

  accent: {
    color: COLORS.accentText,
  },

  subtitle: {
    color: COLORS.muted,
    fontSize: 8,
    letterSpacing: 1,
    marginTop: 3,
  },

  badge: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },

  badgeText: {
    color: COLORS.accentDark,
    fontSize: 10,
    fontWeight: "800",
  },

  logoContainer: {
    width: 43,
    height: 43,
    alignItems: "center",
    justifyContent: "center",
  },

  logo: {
    width: 43,
    height: 43,
    resizeMode: "contain",
    borderRadius: "50%",
  },

  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
