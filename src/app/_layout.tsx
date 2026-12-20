import { AuthProvider, useAuth } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { NotificationProvider } from "@/context/NotificationContext";
import { ProductProvider } from "@/context/ProductContext";
import { ToastProvider } from "@/context/ToastContext";
import { initializeI18n } from "@/localization/i18n";
import { COLORS } from "@/theme/theme";
import { addNotificationListeners } from "@/utils/notifications";
import { useKeepAwake } from "expo-keep-awake";

import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

function RootNavigator() {
  const { ready, isAuthenticated } = useAuth();
  const segments = useSegments() as unknown as string[];
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;

    const inAuthScreen = segments.includes("login");

    if (!isAuthenticated && !inAuthScreen) {
      router.replace("/login" as any);
    } else if (isAuthenticated && inAuthScreen) {
      router.replace("/(tabs)" as any);
    }
  }, [ready, isAuthenticated, segments, router]);

  // ---------- Push notification listeners ----------
  useEffect(() => {
    const unsubscribe = addNotificationListeners(
      // Notification received while app is open
      (notification) => {
        console.log(
          "Notification received:",
          notification.request.content.title,
          notification.request.content.body,
        );
      },

      // Customer taps a notification
      (response) => {
        const data = response.notification.request.content.data;

        console.log("Notification tapped:", data);

        if (!isAuthenticated) return;

        if (data?.type === "order" || data?.orderId) {
          // router.push("/(tabs)/orders" as any);
          const orderId = data?.orderId;
          if (orderId) {
            router.push({
              pathname: "/order/[id]",
              params: { id: String(orderId) },
            } as any);
          } else {
            router.push("/notifications" as any);
          }
          return;
        }
        router.push("/notifications" as any);
      },
    );

    return unsubscribe;
  }, [isAuthenticated, router]);

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: COLORS.bg,
        }}
      >
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  useKeepAwake();
  const [languageReady, setLanguageReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    initializeI18n()
      .then(() => {
        if (mounted) setLanguageReady(true);
      })
      .catch((error) => {
        console.error("Language initialization error:", error);

        if (mounted) setLanguageReady(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {!languageReady ? (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: COLORS.bg,
            }}
          >
            <ActivityIndicator size="large" color={COLORS.accent} />
          </View>
        ) : (
          <AuthProvider>
            <ToastProvider>
              <CartProvider>
                <ProductProvider>
                  <NotificationProvider>
                    <RootNavigator />
                  </NotificationProvider>
                </ProductProvider>
              </CartProvider>
            </ToastProvider>
          </AuthProvider>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
