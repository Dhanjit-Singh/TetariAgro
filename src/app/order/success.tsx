// src/app/order/success.tsx

import { authedFetch } from "@/api/client";
import { COLORS, FONT, RADIUS, SPACING } from "@/theme/theme";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  Alert,
  Animated,
  Clipboard,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

// ---------- Animated SVG primitives ----------

const AnimatedPath = Animated.createAnimatedComponent(Path);

// ---------- Helpers ----------

const getEstimatedDelivery = () => {
  const d = new Date();
  d.setDate(d.getDate() + 4);

  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

// ---------- Screen ----------

export default function OrderSuccess() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const { orderId } = useLocalSearchParams<{
    orderId?: string | string[];
  }>();

  // Handle Expo Router parameter safely
  const mongoOrderId = Array.isArray(orderId) ? orderId[0] : orderId;

  const [orderNumber, setOrderNumber] = useState("");
  const [copied, setCopied] = useState(false);
  const [orderLoading, setOrderLoading] = useState(true);

  // === Animated values — each locked to ONE driver for its lifetime ===

  const draw = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.6)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;

  // ---------- Fetch actual order number from backend ----------

  const fetchOrderNumber = useCallback(async () => {
    if (!mongoOrderId) {
      setOrderLoading(false);
      return;
    }

    try {
      setOrderLoading(true);

      const response = await authedFetch(
        `/orders/${encodeURIComponent(String(mongoOrderId))}`,
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message ?? "Unable to fetch order details.");
      }

      // Supports common backend response structures
      const order = data?.order ?? data?.data?.order ?? data?.data ?? data;

      if (order?.orderNumber) {
        setOrderNumber(String(order.orderNumber));
      } else {
        throw new Error("Order number not found in server response.");
      }
    } catch (error) {
      console.error("Order number fetch error:", error);
      setOrderNumber("");
    } finally {
      setOrderLoading(false);
    }
  }, [mongoOrderId]);

  useEffect(() => {
    fetchOrderNumber();
  }, [fetchOrderNumber]);

  // ---------- Animations ----------

  useEffect(() => {
    // 1. Circle bounce-in
    Animated.timing(scale, {
      toValue: 1,
      duration: 450,
      easing: Easing.out(Easing.back(1.5)),
      useNativeDriver: true,
    }).start();

    // 2. Halo breathing loop
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(halo, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    haloLoop.start();

    // 3. Tick draw loop
    const drawLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(draw, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.delay(600),
        Animated.timing(draw, {
          toValue: 0,
          duration: 0,
          useNativeDriver: false,
        }),
        Animated.delay(200),
      ]),
    );

    drawLoop.start();

    // 4. Rotating shine ring
    const shineLoop = Animated.loop(
      Animated.timing(shine, {
        toValue: 1,
        duration: 2600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    shineLoop.start();

    return () => {
      haloLoop.stop();
      drawLoop.stop();
      shineLoop.stop();
    };
  }, [scale, draw, halo, shine]);

  // ---------- Copy order number ----------

  const handleCopy = async () => {
    if (!orderNumber) return;

    try {
      Clipboard.setString(orderNumber);
      setCopied(true);

      setTimeout(() => setCopied(false), 1800);
    } catch {
      Alert.alert("Copy failed", "Could not copy order number.");
    }
  };

  // ---------- Interpolations ----------

  const haloScale = halo.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.18],
  });

  const haloOpacity = halo.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0.15],
  });

  const shineRotate = shine.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const drawDashOffset = draw.interpolate({
    inputRange: [0, 1],
    outputRange: [60, 0],
  });

  // ---------- UI ----------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.center}>
        <View style={styles.badgeWrap}>
          {/* Soft halo */}

          <Animated.View
            style={[
              styles.halo,
              {
                transform: [{ scale: haloScale }],
                opacity: haloOpacity,
              },
            ]}
          />

          {/* Rotating shine ring */}

          <Animated.View
            style={[styles.shineRing, { transform: [{ rotate: shineRotate }] }]}
          >
            <Svg width={148} height={148} viewBox="0 0 148 148">
              <Defs>
                <RadialGradient id="shineGrad" cx="50%" cy="50%" r="50%">
                  <Stop
                    offset="0%"
                    stopColor={COLORS.success}
                    stopOpacity={0}
                  />

                  <Stop
                    offset="70%"
                    stopColor={COLORS.success}
                    stopOpacity={0.15}
                  />

                  <Stop
                    offset="85%"
                    stopColor={COLORS.success}
                    stopOpacity={0.55}
                  />

                  <Stop
                    offset="100%"
                    stopColor={COLORS.success}
                    stopOpacity={0}
                  />
                </RadialGradient>
              </Defs>

              <Circle
                cx={74}
                cy={74}
                r={72}
                stroke="url(#shineGrad)"
                strokeWidth={3}
                fill="none"
                strokeDasharray="30 260"
                strokeLinecap="round"
              />
            </Svg>
          </Animated.View>

          {/* Main circle + tick */}

          <Animated.View style={[styles.circle, { transform: [{ scale }] }]}>
            <Svg width={72} height={72} viewBox="0 0 72 72">
              {/* Soft outer glow */}

              <AnimatedPath
                d="M18 38 L30 50 L54 24"
                stroke={COLORS.success}
                strokeWidth={10}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                strokeDasharray={60}
                strokeDashoffset={drawDashOffset}
              />

              {/* Crisp tick stroke */}

              <AnimatedPath
                d="M18 38 L30 50 L54 24"
                stroke={COLORS.success}
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                strokeDasharray={60}
                strokeDashoffset={drawDashOffset}
              />
            </Svg>
          </Animated.View>
        </View>

        <Text style={styles.title}>{t("orderPlaced")}</Text>

        <Text style={styles.subtitle}>{t("orderConfirmationMessage")}</Text>

        {/* Actual backend-generated order number */}

        {orderLoading ? (
          <View style={styles.orderCard}>
            <View>
              <Text style={styles.orderLabel}>{t("orderNumber")}</Text>
              <Text style={styles.orderId}>{t("loading")}</Text>
            </View>
          </View>
        ) : orderNumber ? (
          <Pressable style={styles.orderCard} onPress={handleCopy}>
            <View style={styles.orderInfo}>
              <Text style={styles.orderLabel}>{t("orderNumber")}</Text>
              <Text style={styles.orderId}>{orderNumber}</Text>
            </View>

            <View style={styles.copyBtn}>
              <Text style={styles.copyText}>
                {copied ? `✓ ${t("copied")}` : t("copy")}
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.orderCard}>
            <View style={styles.orderInfo}>
              <Text style={styles.orderLabel}>{t("orderNumber")}</Text>
              <Text style={styles.orderId}>{t("unavailable")}</Text>
            </View>

            <Pressable onPress={fetchOrderNumber}>
              <Text style={styles.copyText}>{t("retry")}</Text>
            </Pressable>
          </View>
        )}

        {/* Estimated delivery */}

        <View style={styles.estimateRow}>
          <Text style={{ fontSize: 18 }}>🚚</Text>

          <Text style={styles.estimateText}>
            {t("estimatedDelivery")}: {getEstimatedDelivery()}
          </Text>
        </View>
      </View>

      {/* Bottom actions */}

      <View
        style={[
          styles.actions,
          {
            paddingBottom: SPACING.md + insets.bottom,
          },
        ]}
      >
        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.replace("/(tabs)" as any)}
        >
          <Text style={styles.primaryText}>
            {t("cartContinueShoppingText")}
          </Text>
        </Pressable>

        <Pressable
          style={styles.secondaryBtn}
          onPress={() => router.replace("/orders" as any)}
        >
          <Text style={styles.secondaryText}>{t("viewMyOrders")}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

// ---------- Styles ----------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xxl,
  },

  badgeWrap: {
    width: 148,
    height: 148,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.xl,
  },

  halo: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.successBg,
  },

  shineRing: {
    position: "absolute",
    width: 148,
    height: 148,
    alignItems: "center",
    justifyContent: "center",
  },

  circle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.success,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    elevation: 16,
  },

  title: {
    color: COLORS.text,
    ...FONT.h1,
  },

  subtitle: {
    color: COLORS.sub,
    ...FONT.body,
    textAlign: "center",
    marginTop: SPACING.md,
    lineHeight: 21,
    paddingHorizontal: SPACING.lg,
  },

  orderCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    marginTop: SPACING.xl,
    minWidth: 240,
    gap: SPACING.md,
  },

  orderInfo: {
    flexShrink: 1,
  },

  orderLabel: {
    color: COLORS.sub,
    ...FONT.tiny,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  orderId: {
    color: COLORS.accentText,
    ...FONT.h3,
    marginTop: 2,
  },

  copyBtn: {
    backgroundColor: COLORS.successBg,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },

  copyText: {
    color: COLORS.accentText,
    ...FONT.small,
    fontWeight: "800",
  },

  estimateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.cardAlt,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    marginTop: SPACING.lg,
  },

  estimateText: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "600",
  },

  actions: {
    gap: SPACING.md,
    paddingHorizontal: SPACING.xxl,
    paddingTop: SPACING.md,
  },

  primaryBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },

  primaryText: {
    color: COLORS.accentDark,
    ...FONT.h3,
  },

  secondaryBtn: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },

  secondaryText: {
    color: COLORS.text,
    ...FONT.h3,
  },
});
