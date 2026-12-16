import { API_BASE_URL, authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useAuth } from "@/context/AuthContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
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
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

// ---------- Types ----------

interface WishlistProduct {
  _id: string;
  name: string;
  slug?: string;
  price: number;
  oldPrice?: number;
  unit?: string;
  stock?: number;
  images?: string[];
  image?: string;
  badge?: string;
  rating?: number;
  reviewCount?: number;
  isActive?: boolean;
}

// ---------- Helpers ----------

const BACKEND_URL = API_BASE_URL.replace(/\/api\/?$/, "");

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

const getProductImage = (product: WishlistProduct) => {
  return getImageUrl(product.images?.[0] || product.image);
};

const formatPrice = (price: number) =>
  `₹${Number(price || 0).toLocaleString("en-IN")}`;

// ---------- Screen ----------

export default function WishlistScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [products, setProducts] = useState<WishlistProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [removingId, setRemovingId] = useState("");
  const [addingId, setAddingId] = useState("");
  const [clearing, setClearing] = useState(false);

  // ---------- Load Wishlist ----------

  const fetchWishlist = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await authedFetch("/wishlist");

      if (!response.ok) {
        throw new Error("Unable to load your wishlist.");
      }

      const result = await response.json();

      const wishlist =
        result.wishlist ?? result.data?.wishlist ?? result.data ?? result;

      const wishlistProducts = Array.isArray(wishlist)
        ? wishlist
        : (wishlist.products ?? result.products ?? []);

      setProducts(
        wishlistProducts.filter(
          (product: WishlistProduct | null) =>
            product && typeof product === "object" && product._id,
        ),
      );
    } catch (err) {
      console.error("Wishlist loading error:", err);

      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // ---------- Focus Refresh ----------

  useFocusEffect(
    useCallback(() => {
      if (user) {
        fetchWishlist();
      } else {
        setProducts([]);
        setLoading(false);
      }
    }, [user, fetchWishlist]),
  );

  // ---------- Open Product ----------

  const openProduct = (productId: string) => {
    router.push({
      pathname: "/product/[id]",
      params: { id: productId },
    });
  };

  // ---------- Remove Product ----------

  const removeProduct = async (productId: string) => {
    try {
      setRemovingId(productId);

      const response = await authedFetch(
        `/wishlist/${encodeURIComponent(productId)}`,
        {
          method: "DELETE",
        },
      );

      if (!response.ok) {
        throw new Error("Unable to remove product from wishlist.");
      }

      setProducts((previous) =>
        previous.filter((product) => product._id !== productId),
      );
    } catch (err) {
      console.error("Remove wishlist error:", err);

      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Please try again.",
      );
    } finally {
      setRemovingId("");
    }
  };

  // ---------- Clear Wishlist ----------

  const clearWishlist = () => {
    Alert.alert(
      "Clear Wishlist",
      "Are you sure you want to remove all products from your wishlist?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Clear All",
          style: "destructive",
          onPress: performClearWishlist,
        },
      ],
    );
  };

  const performClearWishlist = async () => {
    try {
      setClearing(true);

      const response = await authedFetch("/wishlist", {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Unable to clear wishlist.");
      }

      setProducts([]);
    } catch (err) {
      console.error("Clear wishlist error:", err);

      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Please try again.",
      );
    } finally {
      setClearing(false);
    }
  };

  // ---------- Add to Cart ----------

  const addToCart = async (product: WishlistProduct) => {
    try {
      if (product.stock !== undefined && product.stock <= 0) {
        Alert.alert("Out of Stock", "This product is currently unavailable.");
        return;
      }

      if (product.isActive === false) {
        Alert.alert("Unavailable", "This product is currently unavailable.");
        return;
      }

      setAddingId(product._id);

      const response = await authedFetch("/cart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productId: product._id,
          quantity: 1,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);

        throw new Error(result?.message || "Unable to add product to cart.");
      }

      Alert.alert(
        "Added to Cart",
        `${product.name} has been added to your cart.`,
        [
          {
            text: "Continue Shopping",
            style: "cancel",
          },
          {
            text: "View Cart",
            onPress: () => router.push("/cart"),
          },
        ],
      );
    } catch (err) {
      console.error("Add to cart error:", err);

      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Please try again.",
      );
    } finally {
      setAddingId("");
    }
  };

  // ---------- Product Card ----------

  const renderProduct = ({ item }: { item: WishlistProduct }) => {
    const image = getProductImage(item);

    const outOfStock = item.stock !== undefined && item.stock <= 0;

    const unavailable = outOfStock || item.isActive === false;

    return (
      <View style={styles.productCard}>
        <Pressable
          style={styles.imageContainer}
          onPress={() => openProduct(item._id)}
        >
          {image ? (
            <Image
              source={{ uri: image }}
              style={styles.productImage}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.productImage, styles.imagePlaceholder]}>
              <Text style={styles.placeholderIcon}>📦</Text>
            </View>
          )}

          {item.badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{item.badge}</Text>
            </View>
          ) : null}

          <Pressable
            style={styles.removeButton}
            onPress={() => removeProduct(item._id)}
            disabled={removingId === item._id}
          >
            {removingId === item._id ? (
              <ActivityIndicator size="small" color={COLORS.danger} />
            ) : (
              <Text style={styles.heartIcon}>♥</Text>
            )}
          </Pressable>
        </Pressable>

        <View style={styles.productDetails}>
          <Pressable onPress={() => openProduct(item._id)}>
            <Text style={styles.productName} numberOfLines={2}>
              {item.name}
            </Text>
          </Pressable>

          {item.rating ? (
            <Text style={styles.rating}>
              ⭐ {item.rating}
              {item.reviewCount !== undefined ? ` (${item.reviewCount})` : ""}
            </Text>
          ) : null}

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatPrice(item.price)}</Text>

            {item.oldPrice && item.oldPrice > item.price ? (
              <Text style={styles.oldPrice}>{formatPrice(item.oldPrice)}</Text>
            ) : null}
          </View>

          {item.unit ? <Text style={styles.unit}>{item.unit}</Text> : null}

          {unavailable ? (
            <View style={styles.unavailableButton}>
              <Text style={styles.unavailableText}>
                {outOfStock ? "Out of Stock" : "Unavailable"}
              </Text>
            </View>
          ) : (
            <Pressable
              style={[
                styles.addButton,
                addingId === item._id && styles.disabledButton,
              ]}
              onPress={() => addToCart(item)}
              disabled={addingId === item._id}
            >
              {addingId === item._id ? (
                <ActivityIndicator size="small" color={COLORS.accentDark} />
              ) : (
                <Text style={styles.addButtonText}>+ Add to Cart</Text>
              )}
            </Pressable>
          )}
        </View>
      </View>
    );
  };

  // ---------- Shared Scroll Footer ----------

  const ListFooter = () => (
    <View>
      {products.length > 0 && (
        <Pressable
          style={styles.continueButton}
          onPress={() => router.push("/product")}
        >
          <Text style={styles.continueButtonText}>+ Explore More Products</Text>
        </Pressable>
      )}

      <AppFooter />
    </View>
  );

  // ---------- Guest Screen ----------

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <FlatList
          key="wishlist-guest-1"
          data={[]}
          renderItem={() => null}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.guestContent,
            {
              paddingBottom: 50,
            },
          ]}
          ListHeaderComponent={
            <View>
              <ScreenHeader title="My Wishlist" />

              <View style={styles.center}>
                <Text style={styles.emptyIcon}>🔒</Text>

                <Text style={styles.emptyTitle}>Login Required</Text>

                <Text style={styles.emptyText}>
                  Please log in to view and manage your wishlist.
                </Text>

                <Pressable
                  style={styles.primaryButton}
                  onPress={() => router.push("/login" as any)}
                >
                  <Text style={styles.primaryButtonText}>
                    Login to Continue
                  </Text>
                </Pressable>
              </View>
            </View>
          }
          ListFooterComponent={<AppFooter />}
        />
      </SafeAreaView>
    );
  }

  // ---------- Loading Screen ----------

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <FlatList
          key="wishlist-loading-1"
          data={[]}
          renderItem={() => null}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.loadingContent,
            {
              paddingBottom: 50,
            },
          ]}
          ListHeaderComponent={
            <View>
              <ScreenHeader title="My Wishlist" />

              <View style={styles.center}>
                <ActivityIndicator size="large" color={COLORS.accent} />

                <Text style={styles.loadingText}>Loading your wishlist...</Text>
              </View>
            </View>
          }
          ListFooterComponent={<AppFooter />}
        />
      </SafeAreaView>
    );
  }

  // ---------- Main Screen ----------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <FlatList
        key="wishlist-products-2-columns"
        data={products}
        keyExtractor={(item) => item._id}
        numColumns={2}
        renderItem={renderProduct}
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingBottom: 50,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchWishlist(true)}
            colors={["#15803d"]}
            tintColor="#15803d"
            progressBackgroundColor="#ffffff"
          />
        }
        ListHeaderComponent={
          <View>
            <ScreenHeader title="My Wishlist" />

            <View style={styles.listHeader}>
              <View>
                <Text style={styles.heading}>My Wishlist ❤️</Text>

                <Text style={styles.subheading}>
                  {products.length} saved{" "}
                  {products.length === 1 ? "product" : "products"}
                </Text>
              </View>

              {products.length > 0 && (
                <Pressable
                  onPress={clearWishlist}
                  disabled={clearing}
                  style={styles.clearButton}
                >
                  {clearing ? (
                    <ActivityIndicator size="small" color={COLORS.danger} />
                  ) : (
                    <Text style={styles.clearButtonText}>Clear All</Text>
                  )}
                </Pressable>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            {error ? (
              <>
                <Text style={styles.emptyIcon}>⚠️</Text>

                <Text style={styles.emptyTitle}>Unable to load wishlist</Text>

                <Text style={styles.emptyText}>{error}</Text>

                <Pressable
                  style={styles.primaryButton}
                  onPress={() => fetchWishlist()}
                >
                  <Text style={styles.primaryButtonText}>Try Again</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.emptyIcon}>💝</Text>

                <Text style={styles.emptyTitle}>Your wishlist is empty</Text>

                <Text style={styles.emptyText}>
                  Save your favourite farm-fresh products here and easily find
                  them later.
                </Text>

                <Pressable
                  style={styles.primaryButton}
                  onPress={() => router.push("/product")}
                >
                  <Text style={styles.primaryButtonText}>Explore Products</Text>
                </Pressable>
              </>
            )}
          </View>
        }
        ListFooterComponent={ListFooter}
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

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
  },

  guestContent: {
    flexGrow: 1,
  },

  loadingContent: {
    flexGrow: 1,
  },

  loadingText: {
    color: COLORS.sub,
    fontSize: 14,
    marginTop: SPACING.md,
  },

  listContent: {
    paddingHorizontal: SPACING.xl,
    flexGrow: 1,
  },

  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: SPACING.md,
    marginBottom: SPACING.lg,
  },

  heading: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: "800",
  },

  subheading: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },

  clearButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.errorBg,
  },

  clearButtonText: {
    color: COLORS.danger,
    fontWeight: "700",
    fontSize: 12,
  },

  gridRow: {
    justifyContent: "space-between",
    marginBottom: SPACING.md,
  },

  productCard: {
    width: "48.5%",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  imageContainer: {
    position: "relative",
  },

  productImage: {
    width: "100%",
    height: 145,
    backgroundColor: COLORS.cardAlt,
  },

  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },

  placeholderIcon: {
    fontSize: 38,
  },

  badge: {
    position: "absolute",
    top: SPACING.sm,
    left: SPACING.sm,
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: 5,
  },

  badgeText: {
    color: COLORS.accentDark,
    fontSize: 9,
    fontWeight: "800",
  },

  removeButton: {
    position: "absolute",
    top: SPACING.sm,
    right: SPACING.sm,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },

  heartIcon: {
    color: COLORS.danger,
    fontSize: 19,
  },

  productDetails: {
    padding: SPACING.sm + 2,
  },

  productName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "700",
    minHeight: 36,
  },

  rating: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },

  price: {
    color: COLORS.accentText,
    fontSize: 15,
    fontWeight: "800",
  },

  oldPrice: {
    color: COLORS.muted,
    fontSize: 11,
    textDecorationLine: "line-through",
  },

  unit: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 3,
  },

  addButton: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.md,
    minHeight: 38,
  },

  addButtonText: {
    color: COLORS.accentDark,
    fontSize: 12,
    fontWeight: "800",
  },

  disabledButton: {
    opacity: 0.6,
  },

  unavailableButton: {
    backgroundColor: COLORS.errorBg,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: SPACING.md,
  },

  unavailableText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: "700",
  },

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xl,
    paddingVertical: 65,
  },

  emptyIcon: {
    fontSize: 55,
  },

  emptyTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "800",
    marginTop: SPACING.lg,
    textAlign: "center",
  },

  emptyText: {
    color: COLORS.sub,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 21,
    marginTop: SPACING.sm,
    marginBottom: SPACING.lg,
  },

  primaryButton: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    marginTop: SPACING.md,
  },

  primaryButtonText: {
    color: COLORS.accentDark,
    fontSize: 13,
    fontWeight: "800",
  },

  continueButton: {
    backgroundColor: COLORS.accent,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    marginTop: SPACING.lg,
  },

  continueButtonText: {
    color: COLORS.accentDark,
    fontSize: 14,
    fontWeight: "800",
  },
});
