import { API_BASE_URL, apiUrl, authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { type CartItem, useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { COLORS, FONT, RADIUS, SPACING } from "@/theme/theme";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

// ---------- Configuration ----------

const BACKEND_URL = API_BASE_URL.replace(/\/api\/?$/, "");

// ---------- Types ----------

interface ProductDetails {
  _id: string;
  name: string;
  price: number;
  stock?: number;
  images?: string[];
  image?: string;
  isActive?: boolean;
  isAvailableToday?: boolean;
  availabilityNote?: string;
  unit?: string;
}

type ProductStatusMap = Record<string, ProductDetails | null>;

// ---------- Helpers ----------

// Same image URL handling as the Products listing page.
const getImageUrl = (image?: string) => {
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

// Same image priority as the Products listing page.
const getProductImage = (product?: ProductDetails | null) => {
  if (!product) return undefined;

  return product.image || product.images?.[0];
};

const getItemKey = (item: CartItem) => String(item._id ?? item.productId);

const getProductId = (item: CartItem) =>
  String(item.productId ?? item._id ?? "");

const formatPrice = (price: number) =>
  `₹${Number(price || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getStockNumber = (product?: ProductDetails | null) => {
  if (!product || product.stock === undefined || product.stock === null) {
    return undefined;
  }

  const stock = Number(product.stock);

  return Number.isFinite(stock) ? stock : undefined;
};

// ---------- Product Image ----------

function CartProductImage({ image }: { image?: string }) {
  const [failed, setFailed] = useState(false);

  const imageUrl = getImageUrl(image);

  if (!imageUrl || failed) {
    return (
      <View style={[styles.img, styles.imagePlaceholder]}>
        <Text style={styles.placeholderEmoji}>📦</Text>
        <Text style={styles.placeholderText}>Image unavailable</Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri: imageUrl }}
      style={styles.img}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

// ---------- Screen ----------

export default function CartScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const {
    items,
    subtotal,
    loading,
    error,
    updateQty,
    removeItem,
    refreshCart,
  } = useCart();

  const [busyItems, setBusyItems] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);

  const [latestProducts, setLatestProducts] = useState<ProductStatusMap>({});

  // ---------- Delivery Settings ----------

  const [deliveryChargeSetting, setDeliveryChargeSetting] = useState<
    number | null
  >(null);

  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState<
    number | null
  >(null);

  const [minimumOrderAmount, setMinimumOrderAmount] = useState<number | null>(
    null,
  );

  const [checkingDelivery, setCheckingDelivery] = useState(false);

  const [deliveryError, setDeliveryError] = useState("");

  const deliveryRequestRef = useRef(0);

  const deliverySettingsReady =
    deliveryChargeSetting !== null &&
    freeDeliveryThreshold !== null &&
    minimumOrderAmount !== null &&
    !checkingDelivery &&
    !deliveryError;

  const [checkingProducts, setCheckingProducts] = useState(false);

  // ---------- Product IDs ----------

  const cartProductIds = useMemo(
    () =>
      items
        .map((item) => getProductId(item))
        .filter(Boolean)
        .join("|"),
    [items],
  );

  // ---------- Fetch Latest Product Information ----------

  const fetchLatestProducts = useCallback(async () => {
    const productIds = [
      ...new Set(items.map((item) => getProductId(item)).filter(Boolean)),
    ];

    if (productIds.length === 0) {
      setLatestProducts({});
      return;
    }

    setCheckingProducts(true);

    try {
      const results = await Promise.all(
        productIds.map(async (productId) => {
          try {
            // Same product details endpoint used by the Product Details page.
            const response = await fetch(apiUrl(`/products/${productId}`));

            if (!response.ok) {
              return [productId, null] as const;
            }

            const data = await response.json();

            const product =
              data.product || data.data?.product || data.data || data;

            if (!product || typeof product !== "object" || !product.name) {
              return [productId, null] as const;
            }

            return [productId, product as ProductDetails] as const;
          } catch (err) {
            console.error(`Unable to refresh product ${productId}:`, err);

            return [productId, null] as const;
          }
        }),
      );

      const productMap: ProductStatusMap = {};

      results.forEach(([productId, product]) => {
        productMap[productId] = product;
      });

      setLatestProducts(productMap);
    } finally {
      setCheckingProducts(false);
    }
  }, [items]);

  // ---------- Fetch Delivery Settings ----------

  const fetchDeliverySettings = useCallback(async () => {
    const requestId = ++deliveryRequestRef.current;

    setCheckingDelivery(true);
    setDeliveryError("");

    setDeliveryChargeSetting(null);
    setFreeDeliveryThreshold(null);
    setMinimumOrderAmount(null);

    try {
      // Fetch saved addresses
      const addressRes = await authedFetch("/addresses");
      const addressData = await addressRes.json().catch(() => ({}));

      if (!addressRes.ok) {
        throw new Error(
          addressData.message || "Unable to load delivery address.",
        );
      }

      if (requestId !== deliveryRequestRef.current) return;

      const addressList = Array.isArray(addressData)
        ? addressData
        : Array.isArray(addressData.addresses)
          ? addressData.addresses
          : Array.isArray(addressData.data?.addresses)
            ? addressData.data.addresses
            : Array.isArray(addressData.data)
              ? addressData.data
              : [];

      const selectedAddress =
        addressList.find((item: any) => item.isDefault) ?? addressList[0];

      // No saved address: delivery will be calculated at checkout.
      if (!selectedAddress) {
        setDeliveryError("");
        return;
      }

      const selectedVillageId = String(
        selectedAddress.villageId?._id ?? selectedAddress.villageId ?? "",
      );

      const pincode = String(selectedAddress.pincode ?? "");

      if (!selectedVillageId || !/^\d{6}$/.test(pincode)) {
        throw new Error("Please update your delivery address.");
      }

      // Check delivery availability
      const res = await authedFetch(`/delivery/check/${pincode}`);
      const data = await res.json().catch(() => ({}));

      if (requestId !== deliveryRequestRef.current) return;

      if (!res.ok || !data.success || !data.available) {
        throw new Error(
          data.message || "Delivery is unavailable for this PIN code.",
        );
      }

      // Find the exact village
      const village = (data.villages ?? []).find(
        (item: any) => String(item.id ?? item._id) === selectedVillageId,
      );

      if (!village) {
        throw new Error("Delivery is unavailable in your selected village.");
      }

      // Village settings override area settings
      const deliveryCharge =
        village.deliveryCharge ?? data.area?.deliveryCharge;

      const freeThreshold =
        village.freeDeliveryThreshold ?? data.area?.freeDeliveryThreshold;

      const minimumOrder =
        village.minimumOrderAmount ?? data.area?.minimumOrderAmount;

      const settings = [deliveryCharge, freeThreshold, minimumOrder];

      if (
        settings.some(
          (value) =>
            value === null ||
            value === undefined ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0,
        )
      ) {
        throw new Error("Invalid delivery settings for this village.");
      }

      setDeliveryChargeSetting(Number(deliveryCharge));
      setFreeDeliveryThreshold(Number(freeThreshold));
      setMinimumOrderAmount(Number(minimumOrder));
    } catch (error) {
      if (requestId === deliveryRequestRef.current) {
        setDeliveryError(
          error instanceof Error
            ? error.message
            : "Unable to check delivery settings.",
        );
      }
    } finally {
      if (requestId === deliveryRequestRef.current) {
        setCheckingDelivery(false);
      }
    }
  }, []);

  // Refresh product details whenever cart contents change.
  useEffect(() => {
    void fetchLatestProducts();
  }, [cartProductIds, fetchLatestProducts]);

  useFocusEffect(
    useCallback(() => {
      void fetchDeliverySettings();

      return () => {
        deliveryRequestRef.current += 1;
      };
    }, [fetchDeliverySettings]),
  );

  // Refresh product stock whenever the cart screen becomes active.
  useFocusEffect(
    useCallback(() => {
      void fetchLatestProducts();
    }, [fetchLatestProducts]),
  );

  const handleOpenProduct = (item: CartItem) => {
    const productId = getProductId(item);

    if (!productId) {
      showToast("Unable to open this product.", "error");
      return;
    }

    router.push(`/product/${productId}` as any);
  };

  // ---------- Product Status ----------

  const getProductStatus = (item: CartItem) => {
    const productId = getProductId(item);
    const product = latestProducts[productId];

    const stock = getStockNumber(product);

    const isOutOfStock = stock !== undefined && stock <= 0;

    const isUnavailableToday = product?.isAvailableToday === false;

    const isInactive = product?.isActive === false;

    const quantityExceedsStock =
      stock !== undefined && stock > 0 && item.quantity > stock;

    const isUnavailable =
      isOutOfStock ||
      isUnavailableToday ||
      isInactive ||
      quantityExceedsStock ||
      product === null;

    let message = "";

    if (isOutOfStock) {
      message = "Out of Stock";
    } else if (isUnavailableToday) {
      message = "Not Available Today";
    } else if (isInactive || product === null) {
      message = "Product Unavailable";
    } else if (quantityExceedsStock) {
      message = `Only ${stock} available`;
    }

    return {
      product,
      stock,
      isOutOfStock,
      isUnavailableToday,
      isInactive,
      quantityExceedsStock,
      isUnavailable,
      message,
    };
  };

  const hasUnavailableProducts = items.some((item) => {
    const status = getProductStatus(item);

    return status.isUnavailable;
  });

  // ---------- Shipping Calculation ----------
  const shipping = deliverySettingsReady
    ? subtotal >= freeDeliveryThreshold!
      ? 0
      : subtotal > 0
        ? deliveryChargeSetting!
        : 0
    : 0;

  const total = subtotal + shipping;

  const amountToFreeShipping = deliverySettingsReady
    ? Math.max(0, freeDeliveryThreshold! - subtotal)
    : 0;

  const hasFreeShipping =
    deliverySettingsReady &&
    items.length > 0 &&
    subtotal >= freeDeliveryThreshold!;

  const progressPercentage = deliverySettingsReady
    ? freeDeliveryThreshold! > 0
      ? Math.min(100, (subtotal / freeDeliveryThreshold!) * 100)
      : 100
    : 0;

  // ---------- Busy State ----------

  const setItemBusy = (key: string, value: boolean) => {
    setBusyItems((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  // ---------- Refresh Cart ----------

  const handleRefresh = async () => {
    try {
      setRefreshing(true);

      await refreshCart();

      await fetchLatestProducts();

      showToast("Cart refreshed successfully", "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "Unable to refresh cart",
        "error",
      );
    } finally {
      setRefreshing(false);
    }
  };

  // ---------- Quantity ----------

  const handleQtyChange = async (item: CartItem, next: number) => {
    if (next < 1) return;

    const key = getItemKey(item);
    const status = getProductStatus(item);

    if (busyItems[key]) return;

    // Always allow decreasing quantity.
    if (next > item.quantity) {
      if (status.isUnavailable) {
        showToast(status.message || "This product is unavailable.", "error");
        return;
      }

      if (status.stock !== undefined && next > status.stock) {
        showToast(`Only ${status.stock} units are available.`, "error");
        return;
      }
    }

    try {
      setItemBusy(key, true);

      await updateQty(item, next);

      showToast(
        next > item.quantity
          ? "Quantity increased successfully"
          : "Quantity decreased successfully",
        "success",
      );

      await fetchLatestProducts();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "Unable to update quantity",
        "error",
      );
    } finally {
      setItemBusy(key, false);
    }
  };

  // ---------- Remove Item ----------

  const handleRemove = async (item: CartItem) => {
    const key = getItemKey(item);

    if (busyItems[key]) return;

    Alert.alert(
      "Remove Product",
      `Are you sure you want to remove ${item.name} from your cart?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              setItemBusy(key, true);

              await removeItem(item);

              showToast(`${item.name} removed from cart`, "success");
            } catch (e) {
              showToast(
                e instanceof Error ? e.message : "Unable to remove product",
                "error",
              );
            } finally {
              setItemBusy(key, false);
            }
          },
        },
      ],
    );
  };

  // ---------- Checkout ----------

  const handleCheckout = () => {
    if (checkingProducts) {
      showToast("Please wait while we verify product availability.", "error");
      return;
    }

    if (hasUnavailableProducts) {
      showToast("Please remove unavailable products before checkout.", "error");
      return;
    }

    router.push("/checkout" as any);
  };

  // ---------- Product Card ----------

  const renderItem = ({ item }: { item: CartItem }) => {
    const price = typeof item.price === "number" ? item.price : 0;

    const key = getItemKey(item);
    const isBusy = !!busyItems[key];

    const status = getProductStatus(item);

    const latestImage = getProductImage(status.product);

    // Use the latest backend image first.
    // If unavailable, fall back to the image already stored in cart.
    const image = latestImage || item.image;

    const cannotIncrease =
      isBusy ||
      status.isUnavailable ||
      (status.stock !== undefined && item.quantity >= status.stock);

    return (
      <View style={styles.card}>
        {/* Product Image */}

        <Pressable
          style={styles.imageContainer}
          onPress={() => handleOpenProduct(item)}
        >
          <View style={styles.imageClip}>
            <CartProductImage key={image || key} image={image} />

            {/* Same dark stock overlay as Products page */}

            {status.isUnavailable && (
              <View style={styles.stockOverlay}>
                <Text style={styles.stockOverlayText}>
                  {status.message || "Out of Stock"}
                </Text>
              </View>
            )}
          </View>

          {isBusy && (
            <View style={styles.imageLoadingOverlay}>
              <ActivityIndicator color={COLORS.accentText} />
            </View>
          )}
        </Pressable>

        {/* Product Information */}

        <View style={styles.productInfo}>
          <Text style={styles.title} numberOfLines={2}>
            {item.name}
          </Text>

          <Text style={styles.price}>{formatPrice(price)}</Text>

          {!!status.product?.unit && (
            <Text style={styles.unitText}>Per {status.product.unit}</Text>
          )}

          {status.isUnavailable && (
            <Text style={styles.unavailableText}>{status.message}</Text>
          )}

          <View style={styles.qtyRow}>
            <View style={styles.quantitySelector}>
              {/* Decrease */}

              <Pressable
                style={[
                  styles.qtyBtn,
                  (item.quantity <= 1 || isBusy) && styles.disabledBtn,
                ]}
                disabled={item.quantity <= 1 || isBusy}
                onPress={() => handleQtyChange(item, item.quantity - 1)}
              >
                <Text style={styles.qtyBtnText}>−</Text>
              </Pressable>

              <Text style={styles.qtyValue}>{item.quantity}</Text>

              {/* Increase */}

              <Pressable
                style={[styles.qtyBtn, cannotIncrease && styles.disabledBtn]}
                disabled={cannotIncrease}
                onPress={() => handleQtyChange(item, item.quantity + 1)}
              >
                <Text
                  style={[
                    styles.qtyBtnText,
                    cannotIncrease && styles.disabledQtyText,
                  ]}
                >
                  +
                </Text>
              </Pressable>
            </View>

            {/* Remove */}

            <Pressable
              style={styles.removeBtn}
              disabled={isBusy}
              onPress={() => handleRemove(item)}
            >
              <Text style={[styles.removeText, isBusy && styles.disabledText]}>
                {t("remove")}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.itemTotal}>
            {t("itemTotal")}: {formatPrice(price * item.quantity)}
          </Text>
        </View>
      </View>
    );
  };

  // ---------- Loading Screen ----------

  if (loading && items.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accentText} />

          <Text style={styles.loadingText}>{t("loadingYourCart")}...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Empty Cart / Error Screen ----------

  if (items.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}>
          {error ? (
            <>
              <View style={styles.errorIconWrap}>
                <Text style={styles.emptyEmoji}>⚠️</Text>
              </View>

              <Text style={styles.emptyTitle}>{t("unableToLoadCart")}</Text>

              <Text style={styles.errorText}>
                {error || "Something went wrong while loading your cart."}
              </Text>

              <Pressable
                style={styles.retryBtn}
                onPress={handleRefresh}
                disabled={refreshing}
              >
                {refreshing ? (
                  <ActivityIndicator color={COLORS.accentDark} />
                ) : (
                  <Text style={styles.retryText}>{t("tryAgain")}</Text>
                )}
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.emptyCartEmoji}>🛒</Text>

              <Text style={styles.emptyTitle}>{t("yourCartIsEmpty")}</Text>

              <Text style={styles.emptyText}>{t("emptyCartText")}</Text>

              <Pressable
                style={styles.retryBtn}
                onPress={() => router.replace("/(tabs)" as any)}
              >
                <Text style={styles.retryText}>{t("browseProducts")}</Text>
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Main UI ----------

  const productWord = items.length === 1 ? "product" : "products";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <FlatList
        style={{ flex: 1 }}
        data={items}
        keyExtractor={(item) => getItemKey(item)}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        contentContainerStyle={{
          paddingHorizontal: SPACING.xl,
          paddingTop: SPACING.sm,
          paddingBottom: SPACING.sm,
        }}
        ListHeaderComponent={
          <View>
            {/* Cart Header */}

            <View style={styles.headerContainer}>
              <View>
                <Text style={styles.header}>{t("myCart")}</Text>

                <Text style={styles.headerSubtitle}>
                  {items.length}{" "}
                  {items.length === 1 ? t("product") : t("products")}
                </Text>
              </View>

              <View style={styles.cartIcon}>
                <Text style={styles.cartIconEmoji}>🛒</Text>
              </View>
            </View>

            {/* Free Shipping Progress */}

            <View
              style={[
                styles.shippingBanner,
                hasFreeShipping && styles.shippingBannerUnlocked,
              ]}
            >
              <View style={styles.shippingBannerTop}>
                <View style={styles.shippingIcon}>
                  <Text style={styles.shippingIconEmoji}>
                    {hasFreeShipping ? "🎉" : "🚚"}
                  </Text>
                </View>

                <View style={styles.shippingBannerContent}>
                  <Text style={styles.shippingBannerTitle}>
                    {!deliverySettingsReady
                      ? checkingDelivery
                        ? "Checking delivery settings..."
                        : "Delivery charges calculated at checkout"
                      : hasFreeShipping
                        ? t("shippingCartBannerTitle")
                        : `${t("add")} ${formatPrice(amountToFreeShipping)} ${t("more")}`}
                  </Text>

                  <Text style={styles.shippingBannerSubtitle}>
                    {!deliverySettingsReady
                      ? deliveryError ||
                        "Select a delivery address at checkout to check free delivery."
                      : hasFreeShipping
                        ? t("cartShippingBannerSubtitle")
                        : `Free delivery on orders of ${formatPrice(freeDeliveryThreshold!)} or more.`}
                  </Text>

                  {deliverySettingsReady && minimumOrderAmount! > 0 && (
                    <Text style={styles.shippingBannerSubtitle}>
                      Minimum order amount: {formatPrice(minimumOrderAmount!)}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${progressPercentage}%` },
                    hasFreeShipping && styles.progressFillComplete,
                  ]}
                />
              </View>

              <View style={styles.progressLabels}>
                <Text style={styles.progressLabel}>₹0</Text>

                <Text style={styles.progressLabel}>
                  {deliverySettingsReady
                    ? formatPrice(freeDeliveryThreshold!)
                    : "At checkout"}
                </Text>
              </View>
            </View>

            {/* Availability Checking */}

            {checkingProducts && (
              <View style={styles.checkingBanner}>
                <ActivityIndicator size="small" color={COLORS.accentText} />

                <Text style={styles.checkingText}>
                  {t("cartCheckingText")}...
                </Text>
              </View>
            )}

            {/* Unavailable Products Warning */}

            {hasUnavailableProducts && (
              <View style={styles.unavailableBanner}>
                <Text style={styles.unavailableBannerText}>
                  {t("cartUnavailableBannerText")}
                </Text>
              </View>
            )}

            {/* Error Banner */}

            {!!error && (
              <View style={styles.errorBanner}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.errorBannerText}>
                    {error || "There was a problem updating your cart."}
                  </Text>
                </View>

                <Pressable onPress={handleRefresh} disabled={refreshing}>
                  <Text style={styles.bannerRetryText}>{t("retry")}</Text>
                </Pressable>
              </View>
            )}

            {/* Cart Information */}

            <View style={styles.cartInfo}>
              <Text style={styles.cartInfoText}>🌱 {t("cartInfoText")}</Text>
            </View>
          </View>
        }
        ListFooterComponent={
          <View>
            {/* Bill Summary */}

            <View style={styles.summaryBlock}>
              <Text style={styles.summaryTitle}>{t("cartSummaryTitle")}</Text>

              <View style={styles.row}>
                <Text style={styles.rowLabel}>{t("cartSubtotal")}</Text>

                <Text style={styles.rowValue}>{formatPrice(subtotal)}</Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.rowLabel}>{t("cartShipping")}</Text>

                <Text
                  style={[
                    styles.rowValue,
                    deliverySettingsReady &&
                      shipping === 0 &&
                      styles.freeShippingText,
                  ]}
                >
                  {!deliverySettingsReady
                    ? "At checkout"
                    : shipping === 0
                      ? "FREE"
                      : formatPrice(shipping)}
                </Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.row}>
                <Text style={styles.totalLabel}>{t("cartTotalAmount")}</Text>

                <Text style={styles.totalValue}>
                  {deliverySettingsReady
                    ? formatPrice(total)
                    : "Calculated at checkout"}
                </Text>
              </View>

              <View style={styles.paymentNote}>
                <Text style={styles.paymentNoteText}>
                  {!deliverySettingsReady
                    ? "Final delivery charges and order total will be calculated after selecting your delivery address."
                    : hasFreeShipping
                      ? t("cartPaymentNoteText")
                      : `${t("add")} ${formatPrice(amountToFreeShipping)} ${t("more")} ${t("cartToUnlockFreeShipping")}`}
                </Text>
              </View>
            </View>

            {/* Continue Shopping */}

            <Pressable
              style={styles.continueShopping}
              onPress={() => router.replace("/(tabs)" as any)}
            >
              <Text style={styles.continueShoppingText}>
                ← {t("cartContinueShoppingText")}
              </Text>
            </Pressable>

            <AppFooter />
          </View>
        }
      />

      {/* Bottom Checkout Bar */}

      <View style={[styles.bottomBar, { paddingBottom: SPACING.xs }]}>
        <View style={styles.barRow}>
          <View>
            <Text style={styles.barLabel}>{t("cartTotalAmount")}</Text>

            <Text style={styles.barTotal}>
              {deliverySettingsReady
                ? formatPrice(total)
                : formatPrice(subtotal)}
            </Text>
          </View>

          <Pressable
            style={[
              styles.checkoutBtn,
              (hasUnavailableProducts || checkingProducts) &&
                styles.checkoutBtnDisabled,
            ]}
            disabled={hasUnavailableProducts || checkingProducts}
            onPress={handleCheckout}
          >
            {checkingProducts ? (
              <ActivityIndicator color={COLORS.accentDark} />
            ) : (
              <Text style={styles.checkoutText}>{t("cartCheckout")} →</Text>
            )}
          </Pressable>
        </View>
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
    padding: SPACING.xxl,
  },

  loadingText: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: SPACING.md,
  },

  // ---------- Header ----------

  headerContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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

  cartIcon: {
    width: 45,
    height: 45,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },

  cartIconEmoji: {
    fontSize: 22,
  },

  // ---------- Shipping Banner ----------

  shippingBanner: {
    backgroundColor: COLORS.cardAlt,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },

  shippingBannerUnlocked: {
    borderColor: COLORS.accent,
  },

  shippingBannerTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },

  shippingIcon: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
  },

  shippingIconEmoji: {
    fontSize: 21,
  },

  shippingBannerContent: {
    flex: 1,
  },

  shippingBannerTitle: {
    color: COLORS.text,
    ...FONT.h3,
  },

  shippingBannerSubtitle: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 3,
  },

  progressTrack: {
    height: 8,
    backgroundColor: COLORS.border,
    borderRadius: 20,
    overflow: "hidden",
    marginTop: SPACING.md,
  },

  progressFill: {
    height: "100%",
    backgroundColor: COLORS.accent,
    borderRadius: 20,
  },

  progressFillComplete: {
    backgroundColor: COLORS.accentText,
  },

  progressLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: SPACING.xs,
  },

  progressLabel: {
    color: COLORS.sub,
    ...FONT.tiny,
  },

  // ---------- Cart Information ----------

  cartInfo: {
    backgroundColor: COLORS.cardAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },

  cartInfoText: {
    color: COLORS.accentText,
    ...FONT.small,
  },

  // ---------- Availability ----------

  checkingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.cardAlt,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },

  checkingText: {
    color: COLORS.sub,
    ...FONT.small,
  },

  unavailableBanner: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },

  unavailableBannerText: {
    color: COLORS.errorText,
    ...FONT.small,
    fontWeight: "700",
  },

  // ---------- Error ----------

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    marginBottom: SPACING.md,
    gap: SPACING.md,
  },

  errorBannerText: {
    color: COLORS.errorText,
    ...FONT.small,
  },

  bannerRetryText: {
    color: COLORS.accentText,
    ...FONT.small,
    fontWeight: "800",
  },

  errorIconWrap: {
    width: 80,
    height: 80,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.errorBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.md,
  },

  errorText: {
    color: COLORS.errorText,
    ...FONT.body,
    marginBottom: SPACING.lg,
    textAlign: "center",
  },

  // ---------- Empty Cart ----------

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
  },

  emptyEmoji: {
    fontSize: 36,
  },

  emptyCartEmoji: {
    fontSize: 65,
  },

  retryBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.xxl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
  },

  retryText: {
    color: COLORS.accentDark,
    ...FONT.h3,
  },

  // ---------- Product Card ----------

  card: {
    flexDirection: "row",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  imageContainer: {
    position: "relative",
  },

  imageClip: {
    width: 100,
    height: 120,
    borderRadius: RADIUS.md,
    overflow: "hidden",
    backgroundColor: COLORS.cardAlt,
  },

  img: {
    width: "100%",
    height: "100%",
    backgroundColor: COLORS.cardAlt,
  },

  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xs,
  },

  placeholderEmoji: {
    fontSize: 27,
  },

  placeholderText: {
    color: COLORS.sub,
    ...FONT.tiny,
    textAlign: "center",
    marginTop: 3,
  },

  // Same dark overlay appearance as Products listing.

  stockOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: SPACING.xs,
  },

  stockOverlayText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
  },

  imageLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(255,255,255,0.65)",
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },

  productInfo: {
    flex: 1,
    marginLeft: SPACING.md,
    justifyContent: "center",
  },

  title: {
    color: COLORS.text,
    ...FONT.h3,
  },

  price: {
    color: COLORS.accentText,
    fontSize: 16,
    fontWeight: "800",
    marginTop: SPACING.xs,
  },

  unitText: {
    color: COLORS.sub,
    ...FONT.tiny,
    marginTop: 2,
  },

  unavailableText: {
    color: COLORS.errorText,
    ...FONT.tiny,
    fontWeight: "800",
    marginTop: SPACING.xs,
  },

  // ---------- Quantity ----------

  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },

  quantitySelector: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.cardAlt,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
  },

  qtyBtn: {
    width: 29,
    height: 29,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  disabledBtn: {
    opacity: 0.4,
  },

  qtyBtnText: {
    color: COLORS.accentText,
    fontSize: 19,
    fontWeight: "700",
    lineHeight: 22,
  },

  disabledQtyText: {
    opacity: 0.5,
  },

  qtyValue: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "700",
    minWidth: 20,
    textAlign: "center",
  },

  removeBtn: {
    marginLeft: "auto",
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },

  removeText: {
    color: COLORS.danger,
    ...FONT.small,
    fontWeight: "700",
  },

  disabledText: {
    opacity: 0.4,
  },

  itemTotal: {
    color: COLORS.muted,
    ...FONT.tiny,
    marginTop: SPACING.sm,
  },

  // ---------- Bill Summary ----------

  summaryBlock: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    marginTop: SPACING.sm,
  },

  summaryTitle: {
    color: COLORS.text,
    ...FONT.h2,
    marginBottom: SPACING.lg,
  },

  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.sm,
  },

  rowLabel: {
    color: COLORS.sub,
    ...FONT.body,
  },

  rowValue: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "600",
  },

  freeShippingText: {
    color: COLORS.accentText,
    fontWeight: "800",
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },

  totalLabel: {
    color: COLORS.text,
    ...FONT.h2,
  },

  totalValue: {
    color: COLORS.accentText,
    fontSize: 19,
    fontWeight: "800",
  },

  paymentNote: {
    backgroundColor: COLORS.cardAlt,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    marginTop: SPACING.md,
  },

  paymentNoteText: {
    color: COLORS.sub,
    ...FONT.tiny,
    textAlign: "center",
  },

  // ---------- Continue Shopping ----------

  continueShopping: {
    alignSelf: "center",
    paddingVertical: SPACING.lg,
  },

  continueShoppingText: {
    color: COLORS.accentText,
    ...FONT.small,
    fontWeight: "700",
  },

  // ---------- Bottom Checkout Bar ----------

  bottomBar: {
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xs,
    justifyContent: "center",
  },

  barRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.md,
    minHeight: 62,
  },

  barLabel: {
    color: COLORS.sub,
    ...FONT.small,
  },

  barTotal: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 2,
  },

  checkoutBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.xl,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },

  checkoutBtnDisabled: {
    opacity: 0.45,
  },

  checkoutText: {
    color: COLORS.accentDark,
    ...FONT.h3,
  },
});
