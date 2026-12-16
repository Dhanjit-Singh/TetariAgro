import { API_BASE_URL, authedFetch, getAuthToken } from "@/api/client";
import { COLORS, FONT, RADIUS, SPACING } from "@/theme/theme";
import * as FileSystem from "expo-file-system/legacy";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { AppFooter } from "@/components/AppFooter";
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

const BACKEND_URL = API_BASE_URL.replace(/\/api\/?$/, "").replace(/\/$/, "");

const getImageUrl = (value: any): string | undefined => {
  const image =
    typeof value === "string" ? value : (value?.url ?? value?.path ?? "");

  if (!image) return undefined;

  if (
    image.startsWith("http://") ||
    image.startsWith("https://") ||
    image.startsWith("data:")
  ) {
    return image;
  }

  return `${BACKEND_URL}/${image.replace(/^\/+/, "")}`;
};

type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "shipped"
  | "outForDelivery"
  | "delivered"
  | "cancelled";

type OrderItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  price: number;
  image?: string;
};

type ShippingAddress = {
  name?: string;
  fullName?: string;
  phone?: string;
  addressLine1?: string;
  addressLine2?: string;
  address?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  zip?: string;
};

type OrderDetail = {
  mongoId: string;
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  payment: string;
  deliveryDate: string;
  estimatedDeliveryStart: string;
  estimatedDeliveryEnd: string;
  shippingAddress?: ShippingAddress;
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  total: number;
  items: OrderItem[];
};

const TRACKING_STAGES = [
  {
    status: "pending",
    label: "Pending",
    icon: "🕒",
    message: "Your order has been received and is waiting for confirmation.",
  },
  {
    status: "confirmed",
    label: "Confirmed",
    icon: "✓",
    message: "Your order is confirmed and ready for preparation.",
  },
  {
    status: "preparing",
    label: "Preparing",
    icon: "📦",
    message: "Your items are being carefully prepared for dispatch.",
  },
  {
    status: "shipped",
    label: "Shipped",
    icon: "🚚",
    message: "Your order has left our facility and is on its way.",
  },
  {
    status: "outForDelivery",
    label: "Out for Delivery",
    icon: "🛵",
    message: "Your order is out for delivery and should arrive soon.",
  },
  {
    status: "delivered",
    label: "Delivered",
    icon: "🏠",
    message:
      "Your order has been delivered successfully. Thank you for shopping with TetariSTORE!",
  },
] as const;

const normalizeStatus = (value: unknown): OrderStatus => {
  const status = String(value ?? "pending")
    .toLowerCase()
    .replace(/[\s_-]/g, "");

  switch (status) {
    case "pending":
      return "pending";
    case "confirmed":
      return "confirmed";
    case "preparing":
    case "processing":
    case "packed":
      return "preparing";
    case "shipped":
      return "shipped";
    case "outfordelivery":
      return "outForDelivery";
    case "delivered":
      return "delivered";
    case "cancelled":
    case "canceled":
      return "cancelled";
    default:
      return "pending";
  }
};

const toNumber = (value: unknown, fallback = 0) => {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const extractOrder = (response: any): any => {
  let result = response;

  for (let i = 0; i < 5; i++) {
    if (!result || typeof result !== "object") break;

    if (result.order && typeof result.order === "object") {
      result = result.order;
      continue;
    }

    if (
      result.data &&
      typeof result.data === "object" &&
      !Array.isArray(result.data) &&
      !result._id &&
      !result.id &&
      !result.orderId
    ) {
      result = result.data;
      continue;
    }

    break;
  }

  return result;
};

const formatPayment = (value: unknown): string => {
  const method = String(value ?? "cod").toLowerCase();

  if (method === "cod" || method.includes("cash")) {
    return "Cash On Delivery";
  }

  if (method.includes("upi")) return "UPI";
  if (method.includes("card")) return "Card";
  if (method.includes("online")) return "Online Payment";

  return String(value || "Cash On Delivery");
};

const formatDate = (value?: string): string => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

const formatTime = (value: string): string => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date
    .toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    })
    .replace(/\bam\b/i, "AM")
    .replace(/\bpm\b/i, "PM");
};

const formatDeliveryWindow = (startValue: string, endValue: string): string => {
  if (!startValue || !endValue) return "";

  const start = new Date(startValue);
  const end = new Date(endValue);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return "";
  }

  const startDate = formatDate(startValue);
  const endDate = formatDate(endValue);

  const startTime = formatTime(startValue);
  const endTime = formatTime(endValue);

  if (startDate === endDate) {
    return `${startDate}, ${startTime} – ${endTime}`;
  }

  return `${startDate}, ${startTime} – ${endDate}, ${endTime}`;
};

const normalizeOrder = (raw: any, fallbackId: string): OrderDetail => {
  const rawItems = Array.isArray(raw?.items)
    ? raw.items
    : Array.isArray(raw?.orderItems)
      ? raw.orderItems
      : Array.isArray(raw?.products)
        ? raw.products
        : [];

  const items: OrderItem[] = rawItems.map((item: any, index: number) => {
    const product =
      item?.product && typeof item.product === "object"
        ? item.product
        : item?.productId && typeof item.productId === "object"
          ? item.productId
          : {};

    const productId =
      product?._id ??
      product?.id ??
      (typeof item?.product === "string"
        ? item.product
        : typeof item?.productId === "string"
          ? item.productId
          : (item?._id ?? index));

    return {
      id: String(productId),

      name:
        item?.name ??
        item?.productName ??
        product?.name ??
        product?.title ??
        "Farm Fresh Product",

      quantity: Math.max(1, toNumber(item?.qty ?? item?.quantity, 1)),

      unit: item?.unit ?? product?.unit ?? "piece",

      price: toNumber(item?.price ?? item?.unitPrice ?? product?.price),

      image: getImageUrl(
        item?.image ??
          product?.images?.[0] ??
          product?.image ??
          product?.thumbnail,
      ),
    };
  });

  const itemsSubtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  const subtotal = toNumber(
    raw?.subtotal ?? raw?.itemsTotal ?? raw?.itemsSubtotal,
    itemsSubtotal,
  );

  const deliveryCharge = toNumber(
    raw?.deliveryCharge ?? raw?.shipping ?? raw?.shippingCost,
  );

  const discount = toNumber(raw?.discount);

  const total = toNumber(
    raw?.totalAmount ??
      raw?.grandTotal ??
      raw?.finalAmount ??
      raw?.orderTotal ??
      raw?.total ??
      raw?.totalPrice ??
      raw?.amount,
    subtotal + deliveryCharge - discount,
  );

  const paymentMethod =
    raw?.paymentMethod ?? raw?.payment?.method ?? raw?.payment ?? "cod";

  return {
    mongoId: String(raw?._id ?? raw?.id ?? raw?.orderId ?? fallbackId),

    orderNumber: String(
      raw?.orderNumber ?? raw?.orderId ?? raw?._id ?? fallbackId,
    ),

    status: normalizeStatus(raw?.status ?? raw?.orderStatus),

    createdAt: String(raw?.createdAt ?? raw?.orderDate ?? raw?.date ?? ""),

    payment: formatPayment(
      typeof paymentMethod === "string" ? paymentMethod : paymentMethod?.method,
    ),

    deliveryDate: String(
      raw?.expectedDeliveryDate ??
        raw?.deliveryDate ??
        raw?.estimatedDelivery ??
        "",
    ),

    estimatedDeliveryStart: String(raw?.estimatedDeliveryStart ?? ""),

    estimatedDeliveryEnd: String(raw?.estimatedDeliveryEnd ?? ""),

    shippingAddress: raw?.shippingAddress ?? raw?.address ?? undefined,

    subtotal,
    deliveryCharge,
    discount,
    total,
    items,
  };
};

const formatPrice = (value: number) =>
  value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [invoiceDownloading, setInvoiceDownloading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchOrder = useCallback(
    async (isRefresh = false, silent = false) => {
      if (!id) {
        setError("Order ID is missing.");
        setLoading(false);
        return;
      }

      try {
        if (isRefresh) {
          setRefreshing(true);
        } else if (!silent) {
          setLoading(true);
        }

        if (!silent) {
          setError("");
        }

        const response = await authedFetch(
          `/orders/${encodeURIComponent(String(id))}`,
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data?.message ?? "Unable to load order details.");
        }

        const raw = extractOrder(data);

        if (
          !raw ||
          typeof raw !== "object" ||
          Array.isArray(raw) ||
          !(raw._id || raw.id || raw.orderId)
        ) {
          throw new Error("Order not found.");
        }

        setOrder(normalizeOrder(raw, String(id)));
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load order details.",
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }

        if (isRefresh) {
          setRefreshing(false);
        }
      }
    },
    [id],
  );

  useFocusEffect(
    useCallback(() => {
      fetchOrder();

      // Automatically refresh the order every 30 seconds.
      const interval = setInterval(() => {
        fetchOrder(false, true);
      }, 30000);

      return () => clearInterval(interval);
    }, [fetchOrder]),
  );

  const handleDownloadInvoice = async () => {
    if (!order?.mongoId || invoiceDownloading) return;

    try {
      setInvoiceDownloading(true);

      const token = await getAuthToken();

      if (!token) {
        throw new Error("Please log in again to download your invoice.");
      }

      if (!FileSystem.documentDirectory) {
        throw new Error("Unable to access phone storage.");
      }

      const invoiceUrl = `${API_BASE_URL.replace(/\/$/, "")}/invoices/${encodeURIComponent(
        order.mongoId,
      )}/pdf`;

      const safeOrderNumber = order.orderNumber.replace(/[^a-zA-Z0-9_-]/g, "_");

      const fileUri = `${FileSystem.documentDirectory}invoice-${safeOrderNumber}-${Date.now()}.pdf`;

      const downloadResult = await FileSystem.downloadAsync(
        invoiceUrl,
        fileUri,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (downloadResult.status < 200 || downloadResult.status >= 300) {
        throw new Error("Unable to download your invoice. Please try again.");
      }

      const sharingAvailable = await Sharing.isAvailableAsync();

      if (!sharingAvailable) {
        Alert.alert(
          "Invoice Downloaded",
          "Your invoice has been downloaded successfully.",
        );
        return;
      }

      await Sharing.shareAsync(downloadResult.uri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: `Invoice ${order.orderNumber}`,
      });
    } catch (error) {
      console.error("Customer invoice download error:", error);

      Alert.alert(
        "Invoice Download Failed",
        error instanceof Error
          ? error.message
          : "Unable to download your invoice. Please try again.",
      );
    } finally {
      setInvoiceDownloading(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accentText} />
          <Text style={styles.loadingText}>{t("loadingOrderDetails")}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !order) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.errorText}>{error || "Order not found."}</Text>

          <Pressable style={styles.primaryButton} onPress={() => fetchOrder()}>
            <Text style={styles.primaryButtonText}>{t("tryAgain")}</Text>
          </Pressable>

          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>{t("goBack")}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const isCancelled = order.status === "cancelled";

  const currentIndex = TRACKING_STAGES.findIndex(
    (stage) => stage.status === order.status,
  );

  const currentStage =
    currentIndex >= 0 ? TRACKING_STAGES[currentIndex] : TRACKING_STAGES[0];

  const totalItems = order.items.reduce((sum, item) => sum + item.quantity, 0);

  const deliveryWindow = formatDeliveryWindow(
    order.estimatedDeliveryStart,
    order.estimatedDeliveryEnd,
  );

  const address = order.shippingAddress;

  const addressLines = [
    address?.name ?? address?.fullName,
    address?.phone,
    address?.addressLine1 ?? address?.address,
    address?.addressLine2,
    address?.landmark,
    [address?.city, address?.state].filter(Boolean).join(", "),
    address?.pincode ?? address?.zip,
  ].filter(Boolean);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchOrder(true)}
            tintColor={COLORS.accentText}
          />
        }
      >
        {/* Header */}

        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.headerBack}>
            <Text style={styles.headerBackText}>‹</Text>
          </Pressable>

          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>{t("orderDetails")}</Text>
            <Text style={styles.headerSubtitle}>{t("trackYourOrder")}</Text>
          </View>

          <View style={styles.headerIcon}>
            <Text style={{ fontSize: 19 }}>🛍️</Text>
          </View>
        </View>

        {/* Order Summary */}

        <View style={styles.orderCard}>
          <View style={styles.orderTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>
                {t("orderNumber").toUpperCase()}
              </Text>
              <Text style={styles.orderNumber}>{order.orderNumber}</Text>
            </View>

            <View
              style={[styles.statusBadge, isCancelled && styles.cancelledBadge]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  isCancelled && styles.cancelledText,
                ]}
              >
                {isCancelled ? "Cancelled" : currentStage.label}
              </Text>
            </View>
          </View>

          <View style={styles.orderMeta}>
            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>📅</Text>
              <View>
                <Text style={styles.metaLabel}>{t("orderDate")}</Text>
                <Text style={styles.metaValue}>
                  {formatDate(order.createdAt)}
                </Text>
              </View>
            </View>

            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>📦</Text>
              <View>
                <Text style={styles.metaLabel}>{t("totalItems")}</Text>
                <Text style={styles.metaValue}>
                  {totalItems} {t("items")}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.orderTotalRow}>
            <Text style={styles.orderTotalLabel}>{t("orderTotal")}</Text>
            <Text style={styles.orderTotal}>₹{formatPrice(order.total)}</Text>
          </View>
        </View>

        {/* Delivery Progress */}

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>{t("deliveryProgress")}</Text>
            <Text style={styles.sectionSubtitle}>
              {t("orderJourneyStepByStep")}
            </Text>
          </View>

          {!isCancelled && (
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveBadgeText}>
                {t("liveUpdates").toUpperCase()}
              </Text>
            </View>
          )}
        </View>

        {isCancelled ? (
          <View style={styles.cancelledCard}>
            <Text style={styles.cancelledIcon}>✕</Text>

            <View style={{ flex: 1 }}>
              <Text style={styles.cancelledTitle}>{t("orderCancelled")}</Text>
              <Text style={styles.cancelledDescription}>
                {t("thisOrderCancelled")}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.trackingCard}>
            {/* Current Status */}

            <View style={styles.trackingHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.trackingEyebrow}>
                  {t("currentStatus").toUpperCase()}
                </Text>

                <Text style={styles.trackingTitle}>{currentStage.label}</Text>

                <Text style={styles.trackingDescription}>
                  {currentStage.message}
                </Text>
              </View>

              <View style={styles.trackingTruck}>
                <Text style={{ fontSize: 25 }}>{currentStage.icon}</Text>
              </View>
            </View>

            <View style={styles.timelineDivider} />

            {/* Complete Vertical Timeline */}

            <View style={styles.timeline}>
              {TRACKING_STAGES.map((stage, index) => {
                const completed = index < currentIndex;
                const current = index === currentIndex;
                const done = completed || current;
                const last = index === TRACKING_STAGES.length - 1;

                return (
                  <View key={stage.status} style={styles.timelineRow}>
                    <View style={styles.timelineLeft}>
                      <View
                        style={[
                          styles.timelineCircle,
                          done && styles.timelineCircleDone,
                          current && styles.timelineCircleCurrent,
                        ]}
                      >
                        <Text
                          style={[
                            styles.timelineIcon,
                            done && styles.timelineIconDone,
                          ]}
                        >
                          {completed ? "✓" : stage.icon}
                        </Text>
                      </View>

                      {!last && (
                        <View
                          style={[
                            styles.timelineLine,
                            completed && styles.timelineLineDone,
                          ]}
                        />
                      )}
                    </View>

                    <View
                      style={[
                        styles.timelineContent,
                        last && styles.timelineContentLast,
                      ]}
                    >
                      <View style={styles.timelineTitleRow}>
                        <Text
                          style={[
                            styles.timelineLabel,
                            done && styles.timelineLabelDone,
                            current && styles.timelineLabelCurrent,
                          ]}
                        >
                          {stage.label}
                        </Text>

                        {current ? (
                          <View style={styles.currentStageBadge}>
                            <Text style={styles.currentStageBadgeText}>
                              {t("current").toUpperCase()}
                            </Text>
                          </View>
                        ) : completed ? (
                          <Text style={styles.completedText}>
                            {t("completed")}
                          </Text>
                        ) : (
                          <Text style={styles.upcomingText}>
                            {t("upcoming")}
                          </Text>
                        )}
                      </View>

                      <Text style={styles.timelineMessage}>
                        {stage.message}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Automatic Refresh Information */}

            <View style={styles.trackingNote}>
              <Text style={styles.noteIcon}>🔄</Text>
              <Text style={styles.noteText}>{t("orderStatusRefreshNote")}</Text>
            </View>
          </View>
        )}

        {/* Estimated Delivery */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t("estimatedDelivery")}</Text>
        </View>

        <View style={styles.deliveryCard}>
          <View style={styles.deliveryIcon}>
            <Text style={{ fontSize: 22 }}>🕒</Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.deliveryLabel}>
              {t("expectedDelivery").toUpperCase()}
            </Text>

            <Text style={styles.deliveryDate}>
              {isCancelled
                ? t("deliveryCancelled")
                : deliveryWindow ||
                  (order.deliveryDate
                    ? formatDate(order.deliveryDate)
                    : t("notAvailableYet"))}
            </Text>

            {deliveryWindow && !isCancelled ? (
              <Text style={styles.deliveryHint}>{t("allTimesIST")}</Text>
            ) : null}
          </View>
        </View>

        {/* Order Items */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t("orderItems")}</Text>
          <Text style={styles.countText}>
            {totalItems} {t("items")}
          </Text>
        </View>

        <View style={styles.itemsCard}>
          {order.items.length === 0 ? (
            <Text style={styles.emptyText}>{t("orderItemsUnavailable")}</Text>
          ) : (
            order.items.map((item, index) => (
              <View
                key={`${item.id}-${index}`}
                style={[
                  styles.productRow,
                  index === order.items.length - 1 && styles.lastProductRow,
                ]}
              >
                {item.image ? (
                  <Image
                    source={{ uri: item.image }}
                    style={styles.productImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.productImage, styles.imagePlaceholder]}>
                    <Text style={{ fontSize: 25 }}>📦</Text>
                  </View>
                )}

                <View style={styles.productInfo}>
                  <Text style={styles.productName} numberOfLines={2}>
                    {item.name}
                  </Text>

                  <Text style={styles.productQuantity}>
                    {item.quantity} × ₹{formatPrice(item.price)} / {item.unit}
                  </Text>
                </View>

                <Text style={styles.productTotal}>
                  ₹{formatPrice(item.price * item.quantity)}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Shipping Address */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t("deliveryAddress")}</Text>
        </View>

        <View style={styles.addressCard}>
          <View style={styles.addressTop}>
            <View style={styles.addressIcon}>
              <Text style={{ fontSize: 20 }}>📍</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.addressTitle}>{t("shippingAddress")}</Text>
              <Text style={styles.addressSubtitle}>
                {t("orderDeliveryAddressHint")}
              </Text>
            </View>
          </View>

          {addressLines.length > 0 ? (
            <View style={styles.addressDetails}>
              {addressLines.map((line, index) => (
                <Text
                  key={`${index}-${line}`}
                  style={[
                    styles.addressLine,
                    index === 0 && styles.addressName,
                  ]}
                >
                  {line}
                </Text>
              ))}
            </View>
          ) : (
            <Text style={styles.emptyText}>
              {t("addressDetailsUnavailable")}
            </Text>
          )}
        </View>

        {/* Payment */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t("paymentDetails")}</Text>
        </View>

        <View style={styles.paymentCard}>
          <View style={styles.paymentIcon}>
            <Text style={{ fontSize: 21 }}>💳</Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.paymentLabel}>
              {t("paymentMethod").toUpperCase()}
            </Text>
            <Text style={styles.paymentValue}>{order.payment}</Text>
          </View>

          <View style={styles.paymentTag}>
            <Text style={styles.paymentTagText}>
              {order.payment === "Cash On Delivery"
                ? t("cashOnDeliveryShort")
                : t("onlinePayment")}
            </Text>
          </View>
        </View>

        {/* Price Breakdown */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t("priceDetails")}</Text>
        </View>

        <View style={styles.priceCard}>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>{t("cartSubtotal")}</Text>
            <Text style={styles.priceValue}>
              ₹{formatPrice(order.subtotal)}
            </Text>
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>{t("deliveryCharge")}</Text>
            <Text
              style={[
                styles.priceValue,
                order.deliveryCharge === 0 && styles.freeDeliveryText,
              ]}
            >
              {order.deliveryCharge === 0
                ? "FREE"
                : `₹${formatPrice(order.deliveryCharge)}`}
            </Text>
          </View>

          {order.discount > 0 && (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>{t("discount")}</Text>
              <Text style={styles.discountValue}>
                -₹{formatPrice(order.discount)}
              </Text>
            </View>
          )}

          <View style={styles.priceDivider} />

          <View style={styles.priceRow}>
            <Text style={styles.grandTotalLabel}>{t("grandTotal")}</Text>
            <Text style={styles.grandTotalValue}>
              ₹{formatPrice(order.total)}
            </Text>
          </View>
        </View>

        {/* Bottom Actions */}

        {/* Invoice Button */}
        <Pressable
          style={[styles.invoiceButton, invoiceDownloading && { opacity: 0.7 }]}
          onPress={handleDownloadInvoice}
          disabled={invoiceDownloading}
        >
          <View style={styles.invoiceButtonIcon}>
            {invoiceDownloading ? (
              <ActivityIndicator size="small" color={COLORS.accentText} />
            ) : (
              <Text style={{ fontSize: 21 }}>🧾</Text>
            )}
          </View>

          <View style={styles.invoiceButtonInfo}>
            <Text style={styles.invoiceButtonTitle}>
              {invoiceDownloading
                ? "Downloading Invoice..."
                : t("viewOrderInvoice")}
            </Text>

            <Text style={styles.invoiceButtonSubtitle}>
              {t("viewDownloadShareInvoice")}
            </Text>
          </View>

          {!invoiceDownloading && <Text style={styles.invoiceArrow}>›</Text>}
        </Pressable>

        <Pressable
          style={styles.primaryButton}
          onPress={() => router.replace("/(tabs)" as any)}
        >
          <Text style={styles.primaryButtonText}>
            {t("cartContinueShoppingText")}
          </Text>
        </Pressable>

        <AppFooter />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 40,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
  },

  loadingText: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: SPACING.md,
  },

  errorIcon: {
    fontSize: 42,
    marginBottom: SPACING.md,
  },

  errorText: {
    color: COLORS.errorText,
    ...FONT.body,
    textAlign: "center",
    marginBottom: SPACING.lg,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },

  headerBack: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },

  headerBackText: {
    color: COLORS.text,
    fontSize: 34,
    lineHeight: 38,
    marginTop: -5,
  },

  headerTitle: {
    color: COLORS.text,
    ...FONT.h3,
  },

  headerSubtitle: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 2,
  },

  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },

  orderCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },

  orderTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },

  eyebrow: {
    color: COLORS.sub,
    ...FONT.tiny,
    fontWeight: "800",
    letterSpacing: 1,
  },

  orderNumber: {
    color: COLORS.text,
    ...FONT.h3,
    marginTop: 5,
  },

  statusBadge: {
    backgroundColor: COLORS.successBg,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },

  statusBadgeText: {
    color: COLORS.accentText,
    ...FONT.tiny,
    fontWeight: "800",
  },

  cancelledBadge: {
    backgroundColor: COLORS.errorBg,
  },

  cancelledText: {
    color: COLORS.errorText,
  },

  orderMeta: {
    flexDirection: "row",
    gap: SPACING.xl,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    marginTop: SPACING.lg,
    paddingVertical: SPACING.md,
  },

  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    flex: 1,
  },

  metaIcon: {
    fontSize: 17,
  },

  metaLabel: {
    color: COLORS.sub,
    ...FONT.tiny,
  },

  metaValue: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "700",
    marginTop: 3,
  },

  orderTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: SPACING.md,
  },

  orderTotalLabel: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "700",
  },

  orderTotal: {
    color: COLORS.accentText,
    fontSize: 20,
    fontWeight: "900",
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: SPACING.xl,
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },

  sectionTitle: {
    color: COLORS.text,
    ...FONT.h3,
  },

  sectionSubtitle: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 3,
  },

  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 20,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.success,
  },

  liveBadgeText: {
    color: COLORS.accentText,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.4,
  },

  trackingCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },

  trackingHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },

  trackingEyebrow: {
    color: COLORS.sub,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
    marginBottom: 5,
  },

  trackingTitle: {
    color: COLORS.accentText,
    ...FONT.h3,
  },

  trackingDescription: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: 5,
    lineHeight: 19,
  },

  trackingTruck: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },

  timelineDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.lg,
  },

  timeline: {
    paddingTop: SPACING.xs,
  },

  timelineRow: {
    flexDirection: "row",
    minHeight: 83,
  },

  timelineLeft: {
    width: 44,
    alignItems: "center",
  },

  timelineCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.cardAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },

  timelineCircleDone: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },

  timelineCircleCurrent: {
    borderWidth: 3,
    borderColor: COLORS.successBg,
  },

  timelineIcon: {
    color: COLORS.sub,
    fontSize: 13,
    fontWeight: "800",
  },

  timelineIconDone: {
    color: "#FFFFFF",
  },

  timelineLine: {
    width: 3,
    flex: 1,
    minHeight: 45,
    backgroundColor: COLORS.border,
    marginVertical: 3,
  },

  timelineLineDone: {
    backgroundColor: COLORS.accent,
  },

  timelineContent: {
    flex: 1,
    paddingLeft: SPACING.sm,
    paddingBottom: SPACING.lg,
  },

  timelineContentLast: {
    paddingBottom: 0,
  },

  timelineTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    minHeight: 30,
  },

  timelineLabel: {
    color: COLORS.sub,
    ...FONT.body,
    fontWeight: "700",
    flexShrink: 1,
  },

  timelineLabelDone: {
    color: COLORS.text,
  },

  timelineLabelCurrent: {
    color: COLORS.accentText,
    fontWeight: "900",
  },

  currentStageBadge: {
    backgroundColor: COLORS.successBg,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },

  currentStageBadgeText: {
    color: COLORS.accentText,
    fontSize: 9,
    fontWeight: "900",
  },

  completedText: {
    color: COLORS.success,
    ...FONT.tiny,
    fontWeight: "800",
  },

  upcomingText: {
    color: COLORS.sub,
    ...FONT.tiny,
  },

  timelineMessage: {
    color: COLORS.sub,
    ...FONT.tiny,
    lineHeight: 18,
    marginTop: 3,
  },

  trackingNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
    backgroundColor: COLORS.cardAlt,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    marginTop: SPACING.md,
  },

  noteIcon: {
    fontSize: 17,
  },

  noteText: {
    color: COLORS.sub,
    ...FONT.small,
    flex: 1,
    lineHeight: 19,
  },

  cancelledCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },

  cancelledIcon: {
    color: COLORS.errorText,
    fontSize: 24,
    fontWeight: "900",
  },

  cancelledTitle: {
    color: COLORS.errorText,
    ...FONT.h3,
  },

  cancelledDescription: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: 4,
  },

  deliveryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },

  deliveryIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },

  deliveryLabel: {
    color: COLORS.sub,
    ...FONT.tiny,
    fontWeight: "800",
    letterSpacing: 0.7,
  },

  deliveryDate: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "800",
    marginTop: 5,
  },

  deliveryHint: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 4,
  },

  countText: {
    color: COLORS.sub,
    ...FONT.small,
  },

  itemsCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
  },

  productRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: SPACING.md,
  },

  lastProductRow: {
    borderBottomWidth: 0,
  },

  productImage: {
    width: 62,
    height: 62,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardAlt,
  },

  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },

  productInfo: {
    flex: 1,
  },

  productName: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "700",
  },

  productQuantity: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 5,
  },

  productTotal: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "800",
  },

  emptyText: {
    color: COLORS.sub,
    ...FONT.small,
    padding: SPACING.md,
  },

  addressCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },

  addressTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },

  addressIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },

  addressTitle: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "800",
  },

  addressSubtitle: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 3,
  },

  addressDetails: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    gap: 5,
  },

  addressLine: {
    color: COLORS.sub,
    ...FONT.small,
    lineHeight: 20,
  },

  addressName: {
    color: COLORS.text,
    fontWeight: "800",
  },

  paymentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },

  paymentIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },

  paymentLabel: {
    color: COLORS.sub,
    ...FONT.tiny,
    fontWeight: "800",
  },

  paymentValue: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "800",
    marginTop: 4,
  },

  paymentTag: {
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },

  paymentTagText: {
    color: COLORS.accentText,
    fontSize: 9,
    fontWeight: "900",
  },

  priceCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },

  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.md,
  },

  priceLabel: {
    color: COLORS.sub,
    ...FONT.body,
  },

  priceValue: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "700",
  },

  freeDeliveryText: {
    color: COLORS.success,
    fontWeight: "900",
  },

  discountValue: {
    color: COLORS.success,
    ...FONT.body,
    fontWeight: "800",
  },

  priceDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },

  grandTotalLabel: {
    color: COLORS.text,
    ...FONT.h3,
  },

  grandTotalValue: {
    color: COLORS.accentText,
    fontSize: 19,
    fontWeight: "900",
  },

  primaryButton: {
    height: 52,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.xl,
  },

  primaryButtonText: {
    color: COLORS.accentDark,
    ...FONT.h3,
  },

  backButton: {
    padding: SPACING.md,
    marginTop: SPACING.sm,
  },

  backButtonText: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "700",
  },

  footerText: {
    color: COLORS.sub,
    ...FONT.tiny,
    textAlign: "center",
    lineHeight: 19,
    marginTop: SPACING.xl,
  },

  invoiceButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: SPACING.md,
    marginTop: SPACING.xl,
  },

  invoiceButtonIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },

  invoiceButtonInfo: {
    flex: 1,
  },

  invoiceButtonTitle: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "800",
  },

  invoiceButtonSubtitle: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 4,
  },

  invoiceArrow: {
    color: COLORS.accentText,
    fontSize: 28,
    fontWeight: "700",
  },
});
