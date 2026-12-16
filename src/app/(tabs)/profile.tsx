import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// ---------- Types ----------

interface MenuItem {
  id: string;
  label: string;
  labelKey: string;
  subtitle: string;
  subTitleKey: string;
  icon: string;
  route: string;
}

// ---------- Profile Menu ----------

const MENU: MenuItem[] = [
  {
    id: "orders",
    label: "My Orders",
    labelKey: "myOrders",
    subtitle: "View and track your orders",
    subTitleKey: "viewAndTrackY0ourOrders",
    icon: "📦",
    route: "/orders",
  },
  {
    id: "wishlist",
    label: "Wishlist",
    labelKey: "wishlist",
    subtitle: "Your favourite products",
    subTitleKey: "yourFavouriteProducts",
    icon: "❤️",
    route: "/wishlist",
  },
  {
    id: "addresses",
    label: "My Addresses",
    labelKey: "myAddresses",
    subtitle: "Manage your delivery addresses",
    subTitleKey: "manageYourDeliveryAddresses",
    icon: "📍",
    route: "/addresses",
  },
  {
    id: "payments",
    label: "Payment Methods",
    labelKey: "paymentMethods",
    subtitle: "Manage your payment options",
    subTitleKey: "manageYourPaymentOptions",
    icon: "💳",
    route: "/payment-methods",
  },
  {
    id: "settings",
    label: "Settings",
    labelKey: "settings",
    subtitle: "Manage app preferences and notifications",
    subTitleKey: "manageAppPreferencesAndNotifications",
    icon: "⚙️",
    route: "/settings",
  },
];

// ---------- Screen ----------

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const [loggingOut, setLoggingOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // ---------- User Details ----------

  const displayName = user?.name?.trim() || "Guest User";
  const displayEmail = user?.email || "No email available";
  const displayPhone = user?.phone || "";
  const avatarUri = user?.avatar;

  const isLoggedIn = Boolean(user);

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  // ---------- Pull to Refresh ----------

  const handleRefresh = async () => {
    if (refreshing) return;

    setRefreshing(true);

    try {
      if (isLoggedIn) {
        const refreshedUser = await refreshUser();

        if (!refreshedUser) {
          throw new Error("Unable to refresh profile.");
        }
      }

      showToast("Profile refreshed successfully!", "success");
    } catch (error) {
      console.error("Profile refresh error:", error);
      showToast("Unable to refresh profile. Please try again.", "error");
    } finally {
      setRefreshing(false);
    }
  };

  // ---------- Navigation ----------

  const handleMenuPress = (item: MenuItem) => {
    if (!isLoggedIn) {
      Alert.alert("Login Required", "Please log in to access this feature.", [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Login",
          onPress: () => router.push("/login" as any),
        },
      ]);
      return;
    }

    router.push(item.route as any);
  };

  const handleEditProfile = () => {
    if (!isLoggedIn) {
      router.push("/login" as any);
      return;
    }

    router.push("/edit-profile" as any);
  };

  // ---------- Logout ----------

  const handleLogout = () => {
    Alert.alert(
      "Log Out",
      "Are you sure you want to log out of your TetariSTORE account?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Log Out",
          style: "destructive",
          onPress: performLogout,
        },
      ],
    );
  };

  const performLogout = async () => {
    try {
      setLoggingOut(true);
      await logout();
    } catch (error) {
      console.error("Logout error:", error);

      Alert.alert(
        "Logout Failed",
        "Something went wrong while logging out. Please try again.",
      );
    } finally {
      setLoggingOut(false);
    }
  };

  // ---------- Main UI ----------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: 10,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={["#15803d"]}
            tintColor="#15803d"
            progressBackgroundColor="#ffffff"
          />
        }
      >
        {/* Header scrolls with the page */}
        <ScreenHeader title={t("myProfile")} showCart={true} />

        <View style={styles.body}>
          {/* Profile / Personal Information */}

          <View style={styles.profileCard}>
            <View style={styles.profileTop}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatar} />
              ) : (
                <View style={styles.avatar}>
                  <Text style={styles.avatarInitials}>{initials || "👤"}</Text>
                </View>
              )}

              <View style={styles.profileInfo}>
                <Text style={styles.name} numberOfLines={1}>
                  {displayName}
                </Text>

                <Text style={styles.email} numberOfLines={1}>
                  {displayEmail}
                </Text>

                {displayPhone ? (
                  <Text style={styles.phone}>📱 {displayPhone}</Text>
                ) : null}

                <View style={styles.memberBadge}>
                  <Text style={styles.memberBadgeText}>
                    {isLoggedIn ? "✓ Registered Customer" : "Guest Account"}
                  </Text>
                </View>
              </View>
            </View>

            {isLoggedIn && (
              <Pressable
                style={styles.editProfileButton}
                onPress={handleEditProfile}
              >
                <Text style={styles.editProfileText}>{t("editProfile")}</Text>
                <Text style={styles.editArrow}>›</Text>
              </Pressable>
            )}

            {!isLoggedIn && (
              <Pressable
                style={styles.loginButton}
                onPress={() => router.push("/login" as any)}
              >
                <Text style={styles.loginButtonText}>
                  Login / Create Account
                </Text>
              </Pressable>
            )}
          </View>

          {/* My Account */}

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>{t("myAccount")}</Text>
            <Text style={styles.sectionSubtitle}>
              {t("manageYourOrdersSavedItemsAndAccountOptions")}
            </Text>
          </View>

          <View style={styles.menu}>
            {MENU.map((item, index) => (
              <Pressable
                key={item.id}
                style={[
                  styles.menuRow,
                  index === MENU.length - 1 && styles.menuRowLast,
                ]}
                onPress={() => handleMenuPress(item)}
              >
                <View style={styles.menuIcon}>
                  <Text style={styles.menuIconText}>{item.icon}</Text>
                </View>

                <View style={styles.menuContent}>
                  <Text style={styles.menuLabel}>{t(item.labelKey)}</Text>

                  <Text style={styles.menuSubtitle}>{t(item.subTitleKey)}</Text>
                </View>

                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}
          </View>

          {/* Logout */}

          {isLoggedIn && (
            <Pressable
              style={[styles.logout, loggingOut && styles.logoutDisabled]}
              onPress={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? (
                <ActivityIndicator color={COLORS.danger} />
              ) : (
                <>
                  <Text style={styles.logoutIcon}>↪</Text>
                  <Text style={styles.logoutText}>{t("logOut")}</Text>
                </>
              )}
            </Pressable>
          )}

          {/* Footer */}

          <AppFooter />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------- Styles ----------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  scrollContent: {
    paddingBottom: SPACING.xxl + 12,
  },

  body: {
    paddingHorizontal: SPACING.xl,
  },

  // Profile Card

  profileCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    marginTop: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  profileTop: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  avatarInitials: {
    color: COLORS.accentDark,
    fontSize: 25,
    fontWeight: "800",
  },

  profileInfo: {
    marginLeft: SPACING.lg,
    flex: 1,
  },

  name: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "800",
  },

  email: {
    color: COLORS.sub,
    fontSize: 12,
    marginTop: SPACING.xs,
  },

  phone: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 5,
  },

  memberBadge: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    marginTop: SPACING.sm,
  },

  memberBadgeText: {
    color: COLORS.accentDark,
    fontSize: 10,
    fontWeight: "700",
  },

  editProfileButton: {
    marginTop: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  editProfileText: {
    color: COLORS.accentText,
    fontWeight: "700",
    fontSize: 13,
  },

  editArrow: {
    color: COLORS.accentText,
    fontSize: 22,
  },

  loginButton: {
    marginTop: SPACING.lg,
    backgroundColor: COLORS.accent,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: "center",
  },

  loginButtonText: {
    color: COLORS.accentDark,
    fontWeight: "700",
    fontSize: 14,
  },

  // Section Heading

  sectionHeading: {
    marginTop: SPACING.xxl,
    marginBottom: SPACING.md,
  },

  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "800",
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },

  // Menu

  menu: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  menuRowLast: {
    borderBottomWidth: 0,
  },

  menuIcon: {
    width: 43,
    height: 43,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  menuIconText: {
    fontSize: 20,
  },

  menuContent: {
    flex: 1,
    marginLeft: SPACING.md,
  },

  menuLabel: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "700",
  },

  menuSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  chevron: {
    color: COLORS.muted,
    fontSize: 25,
    marginLeft: SPACING.sm,
  },

  // Logout

  logout: {
    marginTop: SPACING.xxl,
    height: 54,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    borderWidth: 1,
    borderColor: COLORS.errorBg,
  },

  logoutDisabled: {
    opacity: 0.6,
  },

  logoutIcon: {
    color: COLORS.danger,
    fontSize: 19,
    marginRight: SPACING.sm,
  },

  logoutText: {
    color: COLORS.danger,
    fontWeight: "800",
    fontSize: 15,
  },

  // Footer

  footer: {
    alignItems: "center",
    marginTop: SPACING.xxl + 8,
  },

  footerBrand: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  footerTagline: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 5,
  },

  footerVersion: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: SPACING.md,
  },
});
