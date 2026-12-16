import { API_BASE_URL, authedFetch } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { COLORS, FONT, RADIUS, SPACING } from "@/theme/theme";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppFooter } from "../components/AppFooter";

// ---------- Types ----------
type OrderLine = {
  name: string;
  quantity: number;
  price: number;
  image?: string;
};
type Order = {
  _id: string;
  orderNumber: string;
  createdAt: string;
  status: string;
  total: number;
  items: OrderLine[];
};
// ---------- Helpers ----------
const toNumber = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const getImageUrl = (image?: string): string | undefined => {
  if (!image) return undefined;
  if (
    image.startsWith("http://") ||
    image.startsWith("https://") ||
    image.startsWith("data:")
  ) {
    return image;
  }
  const backendUrl = API_BASE_URL.replace(/\/api\/?$/, "");
  return `${backendUrl}/${image.replace(/^\/+/, "")}`;
};
const extractOrders = (response: any): any[] => {
  if (Array.isArray(response)) return response;
  const possibleLists = [
    response?.orders,
    response?.data?.orders,
    response?.data?.data?.orders,
    response?.data,
    response?.results,
  ];
  return possibleLists.find(Array.isArray) ?? [];
};
// ---------- Order Normalizer ----------
const normalizeOrder = (raw: any): Order => {
  const rawItems: any[] = Array.isArray(raw?.items)
    ? raw.items
    : Array.isArray(raw?.products)
      ? raw.products
      : [];
  const items: OrderLine[] = rawItems.map((item: any) => {
    const product =
      item?.product && typeof item.product === "object" ? item.product : item;
    const quantity = Math.max(1, toNumber(item?.quantity ?? item?.qty, 1));
    const price = toNumber(item?.price ?? product?.price ?? item?.unitPrice);
    const image =
      item?.image ??
      item?.images?.[0] ??
      product?.image ??
      product?.images?.[0];
    return {
      name: item?.name ?? product?.name ?? product?.title ?? "Product",
      quantity,
      price,
      image: typeof image === "string" ? image : undefined,
    };
  });
  const itemsTotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const subtotal = toNumber(raw?.subtotal ?? raw?.subTotal, itemsTotal);
  const deliveryCharge = toNumber(raw?.deliveryCharge ?? raw?.shippingCharge);
  const discount = toNumber(raw?.discount);
  const total = toNumber(
    raw?.totalAmount ??
      raw?.grandTotal ??
      raw?.finalAmount ??
      raw?.orderTotal ??
      raw?.total ??
      raw?.amount,
    subtotal + deliveryCharge - discount,
  );
  return {
    _id: String(raw?._id ?? raw?.id ?? raw?.orderId ?? ""),
    orderNumber: String(raw?.orderNumber ?? raw?.orderId ?? raw?._id ?? ""),
    createdAt: raw?.createdAt ?? raw?.created_at ?? raw?.placedAt ?? "",
    status: String(raw?.status ?? "pending").toLowerCase(),
    total,
    items,
  };
};
// ---------- Status Styling ----------
const STATUS_STYLE: Record<
  string,
  { bg: string; text: string; label: string; icon: string }
> = {
  pending: {
    bg: COLORS.errorBg,
    text: COLORS.errorText,
    label: "Pending",
    icon: "◷",
  },
  placed: {
    bg: COLORS.errorBg,
    text: COLORS.errorText,
    label: "Placed",
    icon: "◷",
  },
  confirmed: {
    bg: COLORS.cardAlt,
    text: COLORS.sub,
    label: "Confirmed",
    icon: "✓",
  },
  preparing: {
    bg: COLORS.cardAlt,
    text: COLORS.sub,
    label: "Preparing",
    icon: "◷",
  },
  processing: {
    bg: COLORS.cardAlt,
    text: COLORS.sub,
    label: "Processing",
    icon: "◷",
  },
  packed: {
    bg: COLORS.cardAlt,
    text: COLORS.sub,
    label: "Packed",
    icon: "✓",
  },
  shipped: {
    bg: COLORS.successBg,
    text: COLORS.successText,
    label: "Shipped",
    icon: "✓",
  },
  "out for delivery": {
    bg: COLORS.successBg,
    text: COLORS.successText,
    label: "Out for Delivery",
    icon: "🚚",
  },
  delivered: {
    bg: COLORS.successBg,
    text: COLORS.success,
    label: "Delivered",
    icon: "✓",
  },
  cancelled: {
    bg: COLORS.errorBg,
    text: COLORS.errorText,
    label: "Cancelled",
    icon: "×",
  },
  canceled: {
    bg: COLORS.errorBg,
    text: COLORS.errorText,
    label: "Cancelled",
    icon: "×",
  },
};
const getStatusStyle = (status: string) =>
  STATUS_STYLE[status] ?? {
    bg: COLORS.cardAlt,
    text: COLORS.sub,
    label: status.charAt(0).toUpperCase() + status.slice(1),
    icon: "•",
  };
// ---------- Formatters ----------
const formatPrice = (price: number) =>
  `₹${price.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const formatDate = (value: string) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};
// ---------- Screen ----------
export default function OrdersScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  // ---------- Fetch Orders ----------
  const fetchOrders = useCallback(
    async (showLoader = false) => {
      try {
        if (showLoader) {
          setLoading(true);
        }
        setError("");
        const response = await authedFetch("/orders");
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            data?.message ||
              (response.status === 401
                ? "Please log in again."
                : "Unable to load your orders."),
          );
        }
        const list = extractOrders(data);
        const normalized: Order[] = list
          .filter((order: any) => order && typeof order === "object")
          .map(normalizeOrder)
          .filter((order: Order) => order._id)
          .sort((a: Order, b: Order) => {
            const dateA = new Date(a.createdAt).getTime() || 0;
            const dateB = new Date(b.createdAt).getTime() || 0;
            return dateB - dateA;
          });
        setOrders(normalized);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unable to load orders.";
        setError(message);
        if (orders.length === 0) {
          Alert.alert("Couldn't load orders", message);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orders.length],
  );
  // ---------- Refresh on Tab Focus ----------
  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [fetchOrders]),
  );
  // ---------- Pull to Refresh ----------
  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchOrders();
  }, [fetchOrders]);
  // ---------- Open Order Details ----------
  const openOrderDetails = (order: Order) => {
    router.push({
      pathname: "/order/[id]",
      params: {
        id: order._id,
      },
    } as any);
  };
  // ---------- Order Card ----------
  const renderOrder = ({ item }: { item: Order }) => {
    const status = getStatusStyle(item.status);
    const itemCount = item.items.reduce(
      (sum, product) => sum + product.quantity,
      0,
    );
    const visibleItems = item.items.slice(0, 3);
    const remainingItems = item.items.length - visibleItems.length;
    return (
      <Pressable
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        onPress={() => openOrderDetails(item)}
      >
        {/* Order Header */}
        <View style={styles.cardHeader}>
          <View style={styles.orderInfo}>
            <Text style={styles.orderLabel}>{t("orderId").toUpperCase()}</Text>
            <Text style={styles.orderId} numberOfLines={1}>
              #{item.orderNumber}
            </Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
            <Text style={[styles.statusIcon, { color: status.text }]}>
              {status.icon}
            </Text>
            <Text style={[styles.statusText, { color: status.text }]}>
              {status.label}
            </Text>
          </View>
        </View>
        {/* Date */}
        <View style={styles.dateRow}>
          <Text style={styles.dateIcon}>▦</Text>
          <Text style={styles.date}>
            {t("orders.placedOn", { date: formatDate(item.createdAt) })}
          </Text>
        </View>
        {/* Divider */}
        <View style={styles.divider} />
        {/* Products */}
        <View style={styles.productsSection}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>{t("orderItems")}</Text>
            <Text style={styles.itemCount}>
              {itemCount} {itemCount === 1 ? t("item") : t("items")}
            </Text>
          </View>
          {visibleItems.length > 0 ? (
            visibleItems.map((product, index) => (
              <View key={`${product.name}-${index}`} style={styles.productRow}>
                <View style={styles.productImageWrap}>
                  {product.image ? (
                    <Image
                      source={{
                        uri: getImageUrl(product.image),
                      }}
                      style={styles.productImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.productEmoji}>🛍️</Text>
                  )}
                </View>
                <View style={styles.productDetails}>
                  <Text style={styles.productName} numberOfLines={1}>
                    {product.name}
                  </Text>
                  <Text style={styles.productQuantity}>
                    {t("qty")}: {product.quantity}
                  </Text>
                </View>
                <Text style={styles.productPrice}>
                  {formatPrice(product.price * product.quantity)}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.productQuantity}>
              {t("productDetailsUnavailable")}
            </Text>
          )}
          {remainingItems > 0 && (
            <Text style={styles.moreItems}>
              +{remainingItems} more{" "}
              {remainingItems === 1 ? t("item") : t("items")}
            </Text>
          )}
        </View>
        {/* Divider */}
        <View style={styles.divider} />
        {/* Total and Details */}
        <View style={styles.bottomRow}>
          <View>
            <Text style={styles.totalLabel}>
              {t("totalAmount").toUpperCase()}
            </Text>
            <Text style={styles.total}>{formatPrice(item.total)}</Text>
          </View>
          <View style={styles.detailsButton}>
            <Text style={styles.detailsText}>{t("viewDetails")}</Text>
            <Text style={styles.arrow}>→</Text>
          </View>
        </View>
      </Pressable>
    );
  };
  // ---------- Loading Screen ----------
  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.screenHeader}>
          <ScreenHeader
            title={t("myOrders")}
            showBack
            showCart={true}
            backFallback="/(tabs)/profile"
          />
          <Text style={styles.headerSubtitle}>
            {t("yourPurchasesAllInOnePlace")}
          </Text>
        </View>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accentText} />
          <Text style={styles.loadingText}>{t("loadingYourOrders")}</Text>
        </View>
      </SafeAreaView>
    );
  }
  // ---------- Error Screen ----------
  if (error && orders.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.screenHeader}>
          <ScreenHeader
            title={t("myOrders")}
            showBack
            showCart={true}
            backFallback="/(tabs)/profile"
          />
          <Text style={styles.headerSubtitle}>
            {t("yourPurchasesAllInOnePlace")}
          </Text>
        </View>
        <View style={styles.center}>
          <View style={styles.errorIconWrap}>
            <Text style={styles.errorEmoji}>⚠️</Text>
          </View>
          <Text style={styles.emptyTitle}>{t("somethingWentWrong")}</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => fetchOrders(true)}
          >
            <Text style={styles.primaryButtonText}>{t("tryAgain")}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }
  // ---------- Empty Orders ----------
  if (orders.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.screenHeader}>
          <ScreenHeader
            title={t("myOrders")}
            showBack
            showCart={true}
            backFallback="/(tabs)/profile"
          />
          <Text style={styles.headerSubtitle}>
            {t("yourPurchasesAllInOnePlace")}
          </Text>
        </View>
        <View style={styles.center}>
          <View style={styles.emptyIconWrap}>
            <Text style={styles.emptyEmoji}>📦</Text>
          </View>
          <Text style={styles.emptyTitle}>{t("noOrdersYet")}</Text>
          <Text style={styles.emptyText}>{t("noOrdersDescription")}</Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace("/(tabs)" as any)}
          >
            <Text style={styles.primaryButtonText}>
              {t("browseProducts")} →
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }
  // ---------- Orders List ----------
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <FlatList
        data={orders}
        keyExtractor={(order) => order._id}
        renderItem={renderOrder}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingBottom: 10,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.accentText}
            colors={[COLORS.accentText]}
          />
        }
        ListHeaderComponent={
          <View style={styles.screenHeader}>
            <ScreenHeader
              title={t("myOrders")}
              showBack
              showCart={true}
              backFallback="/(tabs)/profile"
            />
            <Text style={styles.headerSubtitle}>
              {t("trackAndManagePurchases")}
            </Text>
            {/* Orders Summary */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryIconWrap}>
                <Text style={styles.summaryEmoji}>📦</Text>
              </View>
              <View style={styles.summaryDetails}>
                <Text style={styles.summaryCount}>{orders.length}</Text>
                <Text style={styles.summaryLabel}>
                  {orders.length === 1 ? t("totalOrder") : t("totalOrders")}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryRight}>
                <Text style={styles.summaryRightValue}>
                  {
                    orders.filter((order) => order.status === "delivered")
                      .length
                  }
                </Text>
                <Text style={styles.summaryLabel}>{t("delivered")}</Text>
              </View>
            </View>
            <View style={styles.listHeading}>
              <Text style={styles.listTitle}>{t("recentOrders")}</Text>
              <Text style={styles.listSubtitle}>{t("tapOrderToTrack")}</Text>
            </View>
          </View>
        }
        ListFooterComponent={
          <View>
            <Text style={styles.footerText}>{t("thankYouForShopping")}</Text>

            <AppFooter />
          </View>
        }
      />
    </SafeAreaView>
  );
}
// ---------- Styles ----------
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  screenHeader: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  header: {
    color: COLORS.text,
    ...FONT.h1,
  },
  headerSubtitle: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: SPACING.xs,
  },
  listContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
  // Summary
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    marginTop: SPACING.lg,
  },
  summaryIconWrap: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryEmoji: {
    fontSize: 23,
  },
  summaryDetails: {
    flex: 1,
    marginLeft: SPACING.md,
  },
  summaryCount: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: "900",
  },
  summaryLabel: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 38,
    backgroundColor: COLORS.border,
    marginHorizontal: SPACING.lg,
  },
  summaryRight: {
    alignItems: "center",
    minWidth: 65,
  },
  summaryRightValue: {
    color: COLORS.success,
    fontSize: 23,
    fontWeight: "900",
  },
  listHeading: {
    marginTop: SPACING.xl,
    marginBottom: SPACING.md,
  },
  listTitle: {
    color: COLORS.text,
    ...FONT.h2,
  },
  listSubtitle: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: 3,
  },
  // Order Card
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.045,
    shadowRadius: 8,
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  orderInfo: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  orderLabel: {
    color: COLORS.sub,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  orderId: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  statusIcon: {
    fontSize: 12,
    fontWeight: "900",
    marginRight: 4,
  },
  statusText: {
    ...FONT.tiny,
    fontWeight: "800",
  },
  // Date
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: SPACING.md,
  },
  dateIcon: {
    color: COLORS.sub,
    fontSize: 15,
    marginRight: SPACING.sm,
  },
  date: {
    color: COLORS.sub,
    ...FONT.small,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.md,
  },
  // Products
  productsSection: {
    gap: SPACING.sm,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.xs,
  },
  sectionTitle: {
    color: COLORS.text,
    ...FONT.h3,
  },
  itemCount: {
    color: COLORS.sub,
    ...FONT.tiny,
    fontWeight: "700",
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACING.xs,
  },
  productIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  productDetails: {
    flex: 1,
    marginHorizontal: SPACING.md,
  },
  productName: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "700",
  },
  productQuantity: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 3,
  },
  productPrice: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "800",
  },
  moreItems: {
    color: COLORS.accentText,
    ...FONT.small,
    fontWeight: "700",
    marginTop: SPACING.xs,
  },
  // Bottom
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  totalLabel: {
    color: COLORS.sub,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  total: {
    color: COLORS.accentText,
    fontSize: 20,
    fontWeight: "900",
    marginTop: 4,
  },
  detailsButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.successBg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  detailsText: {
    color: COLORS.accentText,
    ...FONT.small,
    fontWeight: "800",
  },
  arrow: {
    color: COLORS.accentText,
    fontSize: 17,
    fontWeight: "900",
    marginLeft: SPACING.xs,
  },
  footerText: {
    color: COLORS.sub,
    ...FONT.tiny,
    textAlign: "center",
    marginTop: SPACING.md,
    marginBottom: SPACING.lg,
  },
  // Loading / Empty / Error
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xxl,
  },
  loadingText: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: SPACING.md,
  },
  errorIconWrap: {
    width: 85,
    height: 85,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.errorBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.md,
  },
  errorEmoji: {
    fontSize: 38,
  },
  emptyIconWrap: {
    width: 115,
    height: 115,
    borderRadius: 60,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyEmoji: {
    fontSize: 55,
  },
  emptyTitle: {
    color: COLORS.text,
    ...FONT.h2,
    marginTop: SPACING.lg,
    textAlign: "center",
  },
  emptyText: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xl,
    textAlign: "center",
    lineHeight: 21,
  },
  errorText: {
    color: COLORS.errorText,
    ...FONT.small,
    marginTop: SPACING.sm,
    marginBottom: SPACING.lg,
    textAlign: "center",
  },
  primaryButton: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.xxl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: COLORS.accentDark,
    ...FONT.h3,
  },
  productImageWrap: {
    width: 55,
    height: 55,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  productImage: {
    width: "100%",
    height: "100%",
  },
  productEmoji: {
    fontSize: 24,
  },
});
