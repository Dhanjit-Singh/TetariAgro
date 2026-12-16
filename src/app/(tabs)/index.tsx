import { apiUrl, authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useProducts } from "@/context/ProductContext";
import { useToast } from "@/context/ToastContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import { ArrowUpRight, Clock, Heart, Search, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

interface Product {
  _id: string;
  id?: string;
  name: string;
  slug?: string;
  description?: string;

  price: number;
  oldPrice?: number;

  images?: string[];
  image?: string;

  rating?: number;
  reviews?: number;

  stock?: number;
  lowStockThreshold?: number;

  isActive?: boolean;
  isFeatured?: boolean;
  isFreshToday?: boolean;
  isAvailableToday?: boolean;

  harvestDate?: string;
  collectionDate?: string;
  processingDate?: string;
  availabilityNote?: string;

  badge?: string;
  unit?: string;

  category?:
    | string
    | {
        _id: string;
        name?: string;
      };
}

interface ProductPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

const PAGE_SIZE = 12;

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const BACKEND_URL = apiUrl("/")
  .replace(/\/api\/?$/, "")
  .replace(/\/$/, "");

const getImageUrl = (image?: string) => {
  if (!image) return undefined;

  if (image.startsWith("http")) return image;

  return `${BACKEND_URL}/${image.replace(/^\/+/, "")}`;
};

const getProductImage = (product: Product) =>
  getImageUrl(product.images?.[0] || product.image);

const getProductId = (product: Product) => product._id || product.id || "";

const formatPrice = (price: number) =>
  `₹${Number(price || 0).toLocaleString("en-IN")}`;

const getCategoryId = (category: Product["category"]) => {
  if (!category) return "";

  return typeof category === "string" ? category : category._id;
};

// Same stock-status logic as Products list.
const getStockStatus = (product: Product) => {
  const stock = product.stock;
  const threshold = product.lowStockThreshold ?? 5;

  if (stock !== undefined && stock <= 0) {
    return {
      label: "Out of Stock",
      color: "#DC2626",
      background: "#FEF2F2",
    };
  }

  if (stock !== undefined && stock <= threshold) {
    return {
      label: "Limited Stock",
      color: "#B45309",
      background: "#FFFBEB",
    };
  }

  return {
    label: "In Stock",
    color: "#15803D",
    background: "#F0FDF4",
  };
};

const isOutOfStock = (product: Product) =>
  product.stock !== undefined && product.stock <= 0;

const isUnavailableToday = (product: Product) =>
  product.isAvailableToday === false;

const cannotAddToCart = (product: Product) =>
  isOutOfStock(product) || isUnavailableToday(product);

// --------------------------------------------------
// HOME SCREEN
// --------------------------------------------------

export default function HomeScreen() {
  const router = useRouter();

  const { user } = useAuth();
  const { showToast } = useToast();
  const { categories, fetchCategories } = useProducts();
  const { addToCart } = useCart();
  const { t } = useTranslation();

  // --------------------------------------------------
  // PRODUCT STATE
  // --------------------------------------------------

  const [addingProductId, setAddingProductId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);

  const pageRef = useRef(1);
  const hasMoreRef = useRef(true);

  const requestInProgressRef = useRef(false);
  const requestVersionRef = useRef(0);

  // --------------------------------------------------
  // WISHLIST STATE
  // --------------------------------------------------

  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  const [wishlistLoadingIds, setWishlistLoadingIds] = useState<Set<string>>(
    new Set(),
  );

  // --------------------------------------------------
  // SEARCH STATE
  // --------------------------------------------------

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const [selectedCategory, setSelectedCategory] = useState("all");

  const categoryScrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  // --------------------------------------------------
  // SCROLL ANIMATION
  // --------------------------------------------------

  const scrollY = useRef(new Animated.Value(0)).current;

  const greetingOpacity = scrollY.interpolate({
    inputRange: [0, 60, 130],
    outputRange: [1, 0.5, 0],
    extrapolate: "clamp",
  });

  const greetingTranslateY = scrollY.interpolate({
    inputRange: [0, 130],
    outputRange: [0, -35],
    extrapolate: "clamp",
  });

  // --------------------------------------------------
  // SEARCH DEBOUNCE
  // --------------------------------------------------

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 400);

    return () => clearTimeout(timer);
  }, [search]);

  const addRecentSearch = useCallback((value: string) => {
    const term = value.trim();

    if (!term) return;

    setRecentSearches((previous) =>
      [
        term,
        ...previous.filter((item) => item.toLowerCase() !== term.toLowerCase()),
      ].slice(0, 5),
    );
  }, []);

  const handleSearchSubmit = useCallback(() => {
    const term = search.trim();

    if (!term) return;

    addRecentSearch(term);
    setDebouncedSearch(term);
    setSearchFocused(false);

    router.push({
      pathname: "/product",
      params: { search: term },
    });
  }, [search, addRecentSearch, router]);

  const handleSuggestionSelect = useCallback(
    (name: string) => {
      setSearch(name);
      setDebouncedSearch(name);
      addRecentSearch(name);
      setSearchFocused(false);
    },
    [addRecentSearch],
  );

  const clearSearch = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
  }, []);

  // --------------------------------------------------
  // FETCH CATEGORIES
  // --------------------------------------------------

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // --------------------------------------------------
  // FETCH PRODUCTS WITH PAGINATION
  // --------------------------------------------------

  const fetchProducts = useCallback(
    async (reset = false): Promise<boolean> => {
      if (!reset && requestInProgressRef.current) {
        return false;
      }

      if (!reset && !hasMoreRef.current) {
        return false;
      }

      const page = reset ? 1 : pageRef.current + 1;

      const requestId = ++requestVersionRef.current;

      requestInProgressRef.current = true;

      if (reset) {
        setLoading(true);
        setError("");

        pageRef.current = 1;
        hasMoreRef.current = false;

        setHasMore(false);
      } else {
        setLoadingMore(true);
      }

      try {
        const query = new URLSearchParams();

        query.append("active", "true");
        query.append("page", String(page));
        query.append("limit", String(PAGE_SIZE));

        if (selectedCategory !== "all") {
          query.append("category", selectedCategory);
        }

        if (debouncedSearch.trim()) {
          query.append("search", debouncedSearch.trim());
        }

        const response = await fetch(apiUrl(`/products?${query.toString()}`));

        if (!response.ok) {
          throw new Error("Unable to fetch products");
        }

        const result = await response.json();

        if (requestId !== requestVersionRef.current) {
          return false;
        }

        const productList: Product[] = Array.isArray(result)
          ? result
          : result.products || result.data?.products || result.data || [];

        const pagination: ProductPagination | undefined =
          result.pagination || result.data?.pagination;

        const activeProducts = productList.filter(
          (product) => product.isActive !== false,
        );

        if (reset) {
          setProducts(activeProducts);
        } else {
          setProducts((previous) => {
            const existingIds = new Set(previous.map(getProductId));

            const newProducts = activeProducts.filter(
              (product) => !existingIds.has(getProductId(product)),
            );

            return [...previous, ...newProducts];
          });
        }

        pageRef.current = page;

        const nextPageAvailable =
          pagination?.hasNextPage ?? activeProducts.length === PAGE_SIZE;

        hasMoreRef.current = nextPageAvailable;
        setHasMore(nextPageAvailable);

        setError("");

        return true;
      } catch (err) {
        console.error("Home products fetch error:", err);

        if (requestId === requestVersionRef.current) {
          const message =
            err instanceof Error ? err.message : "Something went wrong";

          if (reset) {
            setError(message);
          }

          showToast(message, "error");
        }

        return false;
      } finally {
        if (requestId === requestVersionRef.current) {
          requestInProgressRef.current = false;

          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [selectedCategory, debouncedSearch, showToast],
  );

  // --------------------------------------------------
  // INITIAL LOAD AND FILTER CHANGES
  // --------------------------------------------------

  useEffect(() => {
    fetchProducts(true);
  }, [fetchProducts]);

  // --------------------------------------------------
  // INFINITE SCROLL
  // --------------------------------------------------

  const handleLoadMore = useCallback(() => {
    if (
      loading ||
      refreshing ||
      loadingMore ||
      !hasMoreRef.current ||
      requestInProgressRef.current
    ) {
      return;
    }

    fetchProducts(false);
  }, [loading, refreshing, loadingMore, fetchProducts]);

  // --------------------------------------------------
  // WISHLIST HELPERS
  // --------------------------------------------------

  const getWishlistEntries = (data: any): any[] => {
    if (Array.isArray(data)) return data;

    if (!data || typeof data !== "object") return [];

    if (data.wishlist?.products && Array.isArray(data.wishlist.products)) {
      return data.wishlist.products;
    }

    if (Array.isArray(data.products)) return data.products;

    if (Array.isArray(data.wishlist)) return data.wishlist;

    if (Array.isArray(data.items)) return data.items;

    if (data.data) return getWishlistEntries(data.data);

    return [];
  };

  const getWishlistProductId = (item: any): string => {
    if (typeof item === "string") return item;

    return (
      item?.productId?._id || item?.productId || item?._id || item?.id || ""
    );
  };

  // --------------------------------------------------
  // FETCH WISHLIST
  // --------------------------------------------------

  const fetchWishlist = useCallback(async () => {
    if (!user) {
      setWishlistIds(new Set());
      return;
    }

    try {
      const response = await authedFetch("/wishlist");

      if (!response.ok) {
        throw new Error("Unable to load wishlist");
      }

      const result = await response.json();

      const entries = getWishlistEntries(result);

      const ids = entries
        .map(getWishlistProductId)
        .filter((id): id is string => Boolean(id));

      setWishlistIds(new Set(ids));
    } catch (err) {
      console.error("Wishlist fetch error:", err);
    }
  }, [user]);

  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  // --------------------------------------------------
  // PULL TO REFRESH
  // --------------------------------------------------

  const handleRefresh = async () => {
    try {
      setRefreshing(true);

      const [productsSuccess] = await Promise.all([
        fetchProducts(true),
        fetchWishlist(),
        fetchCategories(true),
      ]);

      if (productsSuccess) {
        showToast("Store refreshed successfully!", "success");
      }
    } catch (err) {
      console.error("Store refresh error:", err);

      showToast("Unable to refresh store. Please try again.", "error");
    } finally {
      setRefreshing(false);
    }
  };

  // --------------------------------------------------
  // TOGGLE WISHLIST
  // --------------------------------------------------

  const toggleWishlist = async (product: Product) => {
    const productId = getProductId(product);

    if (!productId) return;

    if (!user) {
      Alert.alert("Login Required", "Please log in to manage your wishlist.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Login",
          onPress: () => router.push("/login"),
        },
      ]);

      return;
    }

    if (wishlistLoadingIds.has(productId)) return;

    const isAlreadySaved = wishlistIds.has(productId);

    setWishlistLoadingIds((previous) => {
      const next = new Set(previous);
      next.add(productId);
      return next;
    });

    try {
      const response = isAlreadySaved
        ? await authedFetch(`/wishlist/${productId}`, {
            method: "DELETE",
          })
        : await authedFetch("/wishlist", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ productId }),
          });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to update wishlist");
      }

      setWishlistIds((previous) => {
        const next = new Set(previous);

        if (isAlreadySaved) {
          next.delete(productId);
        } else {
          next.add(productId);
        }

        return next;
      });

      showToast(
        isAlreadySaved ? "Removed from wishlist" : "Added to wishlist ❤️",
        "success",
      );
    } catch (err) {
      console.error("Wishlist update error:", err);

      showToast(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
        "error",
      );
    } finally {
      setWishlistLoadingIds((previous) => {
        const next = new Set(previous);
        next.delete(productId);
        return next;
      });
    }
  };

  // --------------------------------------------------
  // CATEGORY NAME HELPER
  // --------------------------------------------------

  const getSearchCategoryName = (product: Product) => {
    if (typeof product.category === "object" && product.category?.name) {
      return product.category.name;
    }

    const categoryId = getCategoryId(product.category);

    return categories.find((cat) => cat._id === categoryId)?.name || "";
  };

  // --------------------------------------------------
  // SEARCH SUGGESTIONS
  // --------------------------------------------------

  const suggestedProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return [];

    return products
      .filter((product) => {
        const categoryName = getSearchCategoryName(product);

        return (
          product.name.toLowerCase().includes(query) ||
          product.description?.toLowerCase().includes(query) ||
          categoryName.toLowerCase().includes(query)
        );
      })
      .slice(0, 5);
  }, [products, search, categories]);

  // --------------------------------------------------
  // FEATURED PRODUCTS
  // --------------------------------------------------

  const featuredProducts = useMemo(() => {
    const featured = products.filter((product) => product.isFeatured === true);

    return featured.length > 0 ? featured.slice(0, 10) : products.slice(0, 10);
  }, [products]);

  const isFiltering = debouncedSearch.length > 0 || selectedCategory !== "all";

  const handleAddToCart = async (product: Product) => {
    if (addingProductId) return;

    if (product.stock !== undefined && product.stock <= 0) {
      showToast("This product is currently out of stock.", "error");
      return;
    }

    if (product.isAvailableToday === false) {
      showToast("This product is not available today.", "error");
      return;
    }

    try {
      setAddingProductId(product._id);

      await addToCart(product._id, 1);

      showToast(`${product.name} added to cart successfully!`, "success");
    } catch (err) {
      console.error("Add to cart error:", err);

      showToast(
        err instanceof Error
          ? err.message
          : "Something went wrong while adding this product to your cart.",
        "error",
      );
    } finally {
      setAddingProductId(null);
    }
  };

  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

  const goToProduct = (id: string) => {
    if (!id) return;

    router.push({
      pathname: "/product/[id]",
      params: { id },
    });
  };

  const goToProducts = () => {
    router.push("/product");
  };

  const goToSearchResults = () => {
    const term = search.trim();

    if (term) {
      addRecentSearch(term);
      setSearchFocused(false);

      router.push({
        pathname: "/product",
        params: { search: term },
      });
    } else {
      goToProducts();
    }
  };

  // --------------------------------------------------
  // PRODUCT INDICATORS
  // --------------------------------------------------

  const renderProductIndicators = (item: Product) => {
    const stockStatus = getStockStatus(item);
    const unavailableToday = isUnavailableToday(item);

    return (
      <View style={styles.indicatorsContainer}>
        {(item.isFreshToday || item.isFeatured) && (
          <View style={styles.productTagRow}>
            {item.isFreshToday && (
              <View style={styles.freshTag}>
                <Text style={styles.freshTagText}>{t("freshTagText")}</Text>
              </View>
            )}

            {item.isFeatured && (
              <View style={styles.featuredTag}>
                <Text style={styles.featuredTagText}>{t("featured")}</Text>
              </View>
            )}
          </View>
        )}

        {!unavailableToday && (
          <View
            style={[
              styles.stockStatus,
              { backgroundColor: stockStatus.background },
            ]}
          >
            <View
              style={[
                styles.stockStatusDot,
                { backgroundColor: stockStatus.color },
              ]}
            />

            <Text
              style={[styles.stockStatusText, { color: stockStatus.color }]}
            >
              {stockStatus.label}
            </Text>
          </View>
        )}

        {unavailableToday && (
          <View style={styles.stockStatusUnavailable}>
            <Text style={styles.stockStatusUnavailableText}>
              {t("stockStatusUnavailableText")}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // --------------------------------------------------
  // WISHLIST BUTTON
  // --------------------------------------------------

  const renderWishlistButton = (item: Product) => {
    const productId = getProductId(item);

    const isWishlistLoading = wishlistLoadingIds.has(productId);

    const isWishlisted = wishlistIds.has(productId);

    return (
      <Pressable
        style={styles.wishlistButton}
        onPress={(event) => {
          event.stopPropagation();
          toggleWishlist(item);
        }}
        disabled={isWishlistLoading}
        hitSlop={5}
      >
        {isWishlistLoading ? (
          <ActivityIndicator size="small" color="#E11D48" />
        ) : (
          <Heart
            size={17}
            color={isWishlisted ? "#E11D48" : "#555555"}
            fill={isWishlisted ? "#E11D48" : "transparent"}
            strokeWidth={2.2}
          />
        )}
      </Pressable>
    );
  };

  // --------------------------------------------------
  // PRODUCT CARD
  // --------------------------------------------------

  // --------------------------------------------------
  // PRODUCT CARD - MATCHES PRODUCTS LIST
  // --------------------------------------------------

  const renderProduct = ({ item: product }: { item: Product }) => {
    const image = getProductImage(product);
    const productId = getProductId(product);

    const isOutOfStock = product.stock !== undefined && product.stock <= 0;
    const isUnavailableToday = product.isAvailableToday === false;
    const cannotAdd = isOutOfStock || isUnavailableToday;

    const stockStatus = getStockStatus(product);

    const isAdding = addingProductId === productId;

    const isWishlisted = wishlistIds.has(productId);
    const isWishlistLoading = wishlistLoadingIds.has(productId);

    const discount =
      product.oldPrice && product.oldPrice > product.price
        ? Math.round(
            ((product.oldPrice - product.price) / product.oldPrice) * 100,
          )
        : 0;

    return (
      <View style={styles.productCard}>
        {/* PRODUCT IMAGE */}
        <Pressable onPress={() => goToProduct(productId)}>
          <View style={styles.imageWrap}>
            {image ? (
              <Image
                source={{ uri: image }}
                style={styles.productImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.noImage}>
                <Text style={styles.noImageEmoji}>🛍️</Text>
                <Text style={styles.noImageText}>{t("noImageText")}</Text>
              </View>
            )}

            {/* DISCOUNT */}
            {discount > 0 && (
              <View style={styles.discountBadge}>
                <Text style={styles.discountText}>
                  {discount}% {t("off")}
                </Text>
              </View>
            )}

            {/* PRODUCT BADGE */}
            {!!product.badge && (
              <View style={styles.badge}>
                <Text style={styles.badgeText} numberOfLines={1}>
                  {product.badge}
                </Text>
              </View>
            )}

            {/* WISHLIST */}
            <Pressable
              style={styles.wishlistButton}
              onPress={(event) => {
                event.stopPropagation();
                toggleWishlist(product);
              }}
              disabled={isWishlistLoading}
            >
              {isWishlistLoading ? (
                <ActivityIndicator size="small" color="#E11D48" />
              ) : (
                <Heart
                  size={17}
                  color={isWishlisted ? "#E11D48" : "#555"}
                  fill={isWishlisted ? "#E11D48" : "transparent"}
                  strokeWidth={2.2}
                />
              )}
            </Pressable>

            {/* STOCK OVERLAY */}
            {cannotAdd && (
              <View style={styles.stockOverlay}>
                <Text style={styles.stockOverlayText}>
                  {isUnavailableToday
                    ? t("stockStatusUnavailableText")
                    : t("outOfStock")}
                </Text>
              </View>
            )}
          </View>
        </Pressable>

        {/* PRODUCT INFORMATION */}
        <View style={styles.productInfo}>
          <Pressable onPress={() => goToProduct(productId)}>
            <Text style={styles.productName} numberOfLines={2}>
              {product.name}
            </Text>
          </Pressable>

          {/* FRESH AND FEATURED TAGS */}
          {(product.isFreshToday || product.isFeatured) && (
            <View style={styles.productTagRow}>
              {product.isFreshToday && (
                <View style={styles.freshTag}>
                  <Text style={styles.freshTagText}>{t("freshTagText")}</Text>
                </View>
              )}

              {product.isFeatured && (
                <View style={styles.featuredTag}>
                  <Text style={styles.featuredTagText}>{t("featured")}</Text>
                </View>
              )}
            </View>
          )}

          {/* RATING */}
          {!!product.rating && (
            <View style={styles.ratingRow}>
              <Text style={styles.ratingStar}>★</Text>
              <Text style={styles.ratingText}>{product.rating.toFixed(1)}</Text>

              {typeof product.reviews === "number" && (
                <Text style={styles.reviewText}>({product.reviews})</Text>
              )}
            </View>
          )}

          {/* STOCK STATUS */}
          {!isUnavailableToday && (
            <View
              style={[
                styles.stockStatus,
                { backgroundColor: stockStatus.background },
              ]}
            >
              <View
                style={[
                  styles.stockStatusDot,
                  { backgroundColor: stockStatus.color },
                ]}
              />

              <Text
                style={[styles.stockStatusText, { color: stockStatus.color }]}
              >
                {stockStatus.label}
              </Text>
            </View>
          )}

          {isUnavailableToday && (
            <View style={styles.stockStatusUnavailable}>
              <Text style={styles.stockStatusUnavailableText}>
                {t("stockStatusUnavailableText")}
              </Text>
            </View>
          )}

          {/* PRICE */}
          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatPrice(product.price)}</Text>
            {/* UNIT */}
            {!!product.unit && <Text style={styles.unit}>/{product.unit}</Text>}

            {!!product.oldPrice && product.oldPrice > product.price && (
              <Text style={styles.oldPrice}>
                {formatPrice(product.oldPrice)}
              </Text>
            )}
          </View>

          {/* ADD TO CART */}
          <Pressable
            style={[styles.addButton, cannotAdd && styles.disabledButton]}
            onPress={() => handleAddToCart(product)}
            disabled={cannotAdd || !!addingProductId}
          >
            {isAdding ? (
              <ActivityIndicator size="small" color="#15803d" />
            ) : (
              <Text style={styles.addButtonText}>
                {isUnavailableToday
                  ? t("stockStatusUnavailableText")
                  : isOutOfStock
                    ? t("outOfStock")
                    : `${t("add")} +`}
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  };

  // --------------------------------------------------
  // FEATURED PRODUCT CARD
  // --------------------------------------------------

  const renderFeatured = ({ item }: { item: Product }) => {
    const image = getProductImage(item);

    const unavailableToday = isUnavailableToday(item);
    const cannotAdd = cannotAddToCart(item);

    return (
      <Pressable
        style={styles.featuredCard}
        onPress={() => goToProduct(getProductId(item))}
      >
        <View style={styles.featuredImageWrap}>
          {image ? (
            <Image
              source={{ uri: image }}
              style={styles.featuredImg}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.featuredImg, styles.imagePlaceholder]}>
              <Text style={{ fontSize: 30 }}>📦</Text>
            </View>
          )}

          {renderWishlistButton(item)}

          {/* SAME OUT-OF-STOCK OVERLAY AS PRODUCTS LIST */}
          {cannotAdd && (
            <View style={styles.stockOverlay}>
              <Text style={styles.stockOverlayText}>
                {unavailableToday
                  ? t("stockStatusUnavailableText")
                  : t("outOfStock")}
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.featuredTitle} numberOfLines={1}>
          {item.name}
        </Text>

        {renderProductIndicators(item)}

        <View style={styles.featuredPriceLine}>
          <Text style={styles.featuredPrice}>{formatPrice(item.price)}</Text>

          {item.unit ? (
            <Text style={styles.featuredUnit}>/{item.unit}</Text>
          ) : null}
        </View>
      </Pressable>
    );
  };

  // --------------------------------------------------
  // SEARCH SUGGESTION ITEM
  // --------------------------------------------------

  const renderSuggestion = (item: Product) => {
    const image = getProductImage(item);

    return (
      <Pressable
        key={getProductId(item)}
        style={styles.suggestionItem}
        onPress={() => goToProduct(getProductId(item))}
      >
        {image ? (
          <Image source={{ uri: image }} style={styles.suggestionImage} />
        ) : (
          <View style={styles.suggestionImagePlaceholder}>
            <Text>📦</Text>
          </View>
        )}

        <View style={styles.suggestionDetails}>
          <Text style={styles.suggestionName} numberOfLines={1}>
            {item.name}
          </Text>

          <Text style={styles.suggestionPrice}>
            {formatPrice(item.price)}
            {item.unit ? ` / ${item.unit}` : ""}
          </Text>
        </View>

        <ArrowUpRight size={17} color={COLORS.muted} />
      </Pressable>
    );
  };

  // --------------------------------------------------
  // LIST HEADER
  // --------------------------------------------------

  const renderListHeader = () => (
    <>
      <View style={styles.scrollableHeader}>
        <ScreenHeader />
      </View>

      {/* SEARCH */}

      <View style={styles.scrollableSearch}>
        <View
          style={[styles.searchWrap, searchFocused && styles.searchFocused]}
        >
          <Search size={19} color={COLORS.muted} />

          <TextInput
            placeholder="Search eggs, milk, vegetables..."
            placeholderTextColor={COLORS.muted}
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            onFocus={() => setSearchFocused(true)}
            returnKeyType="search"
            onSubmitEditing={handleSearchSubmit}
            autoCorrect={false}
          />

          {search.length > 0 && (
            <Pressable onPress={clearSearch} hitSlop={10}>
              <X size={19} color={COLORS.muted} />
            </Pressable>
          )}
        </View>

        {/* SEARCH SUGGESTIONS */}

        {searchFocused && (
          <View style={styles.suggestionContainer}>
            {search.trim().length > 0 ? (
              <>
                <View style={styles.suggestionHeader}>
                  <Text style={styles.suggestionHeading}>
                    SUGGESTED PRODUCTS
                  </Text>

                  <Pressable onPress={goToSearchResults}>
                    <Text style={styles.viewAllSearchText}>{t("viewAll")}</Text>
                  </Pressable>
                </View>

                {suggestedProducts.length > 0 ? (
                  suggestedProducts.map(renderSuggestion)
                ) : (
                  <Text style={styles.noRecentText}>
                    {loading
                      ? t("searchingProducts")
                      : t("noMatchingProductsLoaded")}
                  </Text>
                )}

                <Pressable
                  style={styles.viewAllSearch}
                  onPress={goToSearchResults}
                >
                  <Text style={styles.viewAllSearchText}>
                    {t("seeAllResultsFor")} "{search.trim()}"
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.recentHeader}>
                  <Text style={styles.suggestionHeading}>
                    {t("recentSearches").toUpperCase()}
                  </Text>

                  {recentSearches.length > 0 && (
                    <Pressable onPress={() => setRecentSearches([])}>
                      <Text style={styles.clearRecentText}>Clear</Text>
                    </Pressable>
                  )}
                </View>

                {recentSearches.length > 0 ? (
                  recentSearches.map((term, index) => (
                    <Pressable
                      key={`${term}-${index}`}
                      style={styles.recentItem}
                      onPress={() => handleSuggestionSelect(term)}
                    >
                      <Clock size={16} color={COLORS.muted} />

                      <Text style={styles.recentText}>{term}</Text>

                      <ArrowUpRight size={16} color={COLORS.muted} />
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.noRecentText}>
                    {t("recentSearchesEmpty")}
                  </Text>
                )}
              </>
            )}

            <Pressable
              style={styles.closeSuggestions}
              onPress={() => setSearchFocused(false)}
            >
              <Text style={styles.closeSuggestionsText}>{t("close")}</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* GREETING */}

      <Animated.View
        style={[
          styles.greetingAnimated,
          {
            opacity: greetingOpacity,
            transform: [{ translateY: greetingTranslateY }],
          },
        ]}
      >
        <View style={styles.greetingWrap}>
          <Text style={styles.greeting}>{t("welcomeToTetariStore")} 👋</Text>

          <Text style={styles.subGreeting}>
            {t("freshProductsQualityTrust")}
          </Text>
        </View>
      </Animated.View>

      {/* CATEGORIES */}

      <ScrollView
        ref={categoryScrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categories}
      >
        <Pressable
          style={[
            styles.categoryChip,
            selectedCategory === "all" && styles.activeCategoryChip,
          ]}
          onPress={() => setSelectedCategory("all")}
        >
          <Text
            style={[
              styles.categoryLabel,
              selectedCategory === "all" && styles.activeCategoryLabel,
            ]}
          >
            {t("all")}
          </Text>
        </Pressable>

        {categories.map((cat) => {
          const active = selectedCategory === cat._id;

          return (
            <Pressable
              key={cat._id}
              style={[styles.categoryChip, active && styles.activeCategoryChip]}
              onPress={() => setSelectedCategory(cat._id)}
            >
              <Text
                style={[
                  styles.categoryLabel,
                  active && styles.activeCategoryLabel,
                ]}
              >
                {cat.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* PROMOTIONAL BANNER */}

      {!isFiltering && (
        <Pressable
          style={styles.banner}
          onPress={() => {
            if (featuredProducts.length > 0) {
              goToProduct(getProductId(featuredProducts[0]));
            } else {
              goToProducts();
            }
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTag}>{t("tetariStore")}</Text>

            <Text style={styles.bannerTitle}>{t("farmFresh")}</Text>

            <Text style={styles.bannerSub}>
              {t("qualityProductsAtYourDoorstep")}
            </Text>
          </View>

          <Text style={{ fontSize: 48 }}>🌿</Text>
        </Pressable>
      )}

      {/* FEATURED PRODUCTS */}

      {!isFiltering && featuredProducts.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t("featuredProducts")}</Text>

            <Pressable onPress={goToProducts}>
              <Text style={styles.seeAll}>{t("seeAll")}</Text>
            </Pressable>
          </View>

          <FlatList
            horizontal
            data={featuredProducts}
            keyExtractor={(item) => getProductId(item)}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.featuredList}
            renderItem={renderFeatured}
          />
        </>
      )}

      {/* PRODUCT SECTION */}

      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>
            {isFiltering
              ? debouncedSearch
                ? t("searchResults")
                : t("filteredProducts")
              : t("popularProducts")}
          </Text>

          {isFiltering && (
            <Text style={styles.sectionSubtitle}>
              {debouncedSearch
                ? `${t("showingProductsMatching")} "${debouncedSearch}"`
                : t("productsInSelectedCategory")}
            </Text>
          )}
        </View>

        {!isFiltering ? (
          <Pressable onPress={goToProducts} hitSlop={10}>
            <Text style={styles.seeAll}>{t("seeAll")}</Text>
          </Pressable>
        ) : (
          <Text style={styles.resultCount}>
            {products.length > 0 ? `${products.length} loaded` : ""}
          </Text>
        )}
      </View>
    </>
  );

  // --------------------------------------------------
  // EMPTY STATE
  // --------------------------------------------------

  const renderEmpty = () => {
    if (loading) return null;

    return (
      <View style={styles.emptyContainer}>
        <Text style={{ fontSize: 42 }}>🛍️</Text>

        <Text style={styles.emptyTitle}>{t("noProductsFound")}</Text>

        <Text style={styles.emptyText}>{t("trySearchingAnotherProduct")}</Text>

        {isFiltering && (
          <Pressable
            onPress={() => {
              clearSearch();
              setSelectedCategory("all");
              setSearchFocused(false);
            }}
          >
            <Text style={styles.seeAll}>{t("clearFilters")}</Text>
          </Pressable>
        )}

        {error ? (
          <Pressable
            style={styles.retryBtn}
            onPress={() => fetchProducts(true)}
          >
            <Text style={styles.addBtnText}>{t("tryAgain")}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  // --------------------------------------------------
  // LIST FOOTER
  // --------------------------------------------------

  const renderListFooter = () => (
    <View>
      {loadingMore && (
        <View style={styles.loadingMore}>
          <ActivityIndicator size="small" color={COLORS.accent} />

          <Text style={styles.loadingMoreText}>{t("loadingMoreProducts")}</Text>
        </View>
      )}

      {!loadingMore && products.length > 0 && !hasMore && (
        <Text style={styles.endMessage}>{t("allProductsViewed")}</Text>
      )}

      {error && products.length > 0 && (
        <Pressable
          style={styles.loadMoreRetry}
          onPress={() => fetchProducts(false)}
        >
          <Text style={styles.seeAll}>{t("couldntLoadMoreRetry")}</Text>
        </Pressable>
      )}

      <Pressable
        style={styles.refreshBtn}
        onPress={handleRefresh}
        disabled={refreshing}
      >
        <Text style={styles.refreshText}>
          {refreshing ? t("refreshing") : `↻ ${t("refreshStore")}`}
        </Text>
      </Pressable>

      <AppFooter />
    </View>
  );

  // --------------------------------------------------
  // INITIAL LOADING
  // --------------------------------------------------

  if (loading && products.length === 0 && !isFiltering) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accent} />

          <Text style={styles.loadingText}>{t("loadingTetariStore")}</Text>
        </View>
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // INITIAL ERROR
  // --------------------------------------------------

  if (error && products.length === 0 && !isFiltering) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}>
          <Text style={{ fontSize: 42 }}>⚠️</Text>

          <Text style={styles.errorTitle}>{t("unableToLoadStore")}</Text>

          <Text style={styles.errorText}>{error}</Text>

          <Pressable
            style={styles.retryBtn}
            onPress={() => fetchProducts(true)}
          >
            <Text style={styles.addBtnText}>{t("tryAgain")}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // MAIN UI
  // --------------------------------------------------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Animated.FlatList
        data={products}
        keyExtractor={(item) => getProductId(item)}
        numColumns={2}
        renderItem={({ item }) => (
          <View style={styles.gridItem}>{renderProduct({ item })}</View>
        )}
        ListHeaderComponent={renderListHeader()}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={renderListFooter}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [
            {
              nativeEvent: {
                contentOffset: { y: scrollY },
              },
            },
          ],
          { useNativeDriver: true },
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[COLORS.accent]}
            tintColor={COLORS.accent}
            progressBackgroundColor={COLORS.card}
          />
        }
      />
    </SafeAreaView>
  );
}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 25,
  },

  loadingText: {
    color: COLORS.sub,
    marginTop: SPACING.md,
    fontSize: 14,
  },

  loadingMore: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SPACING.xl,
    gap: SPACING.sm,
  },

  loadingMoreText: {
    color: COLORS.sub,
    fontSize: 13,
  },

  endMessage: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: "center",
    paddingVertical: SPACING.xl,
  },

  loadMoreRetry: {
    alignItems: "center",
    paddingVertical: SPACING.lg,
  },

  errorTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "700",
    marginTop: SPACING.md,
  },

  errorText: {
    color: COLORS.sub,
    textAlign: "center",
    marginTop: SPACING.sm,
  },

  retryBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 25,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.sm + 2,
    marginTop: SPACING.xl,
  },

  scrollableHeader: {
    backgroundColor: COLORS.bg,
  },

  scrollableSearch: {
    backgroundColor: COLORS.bg,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
    zIndex: 20,
  },

  greetingAnimated: {
    overflow: "hidden",
  },

  greetingWrap: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },

  greeting: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "700",
  },

  subGreeting: {
    color: COLORS.sub,
    fontSize: 13,
    marginTop: 3,
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg - 2,
    height: 50,
  },

  searchFocused: {
    borderColor: COLORS.accent,
  },

  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    marginLeft: SPACING.sm,
    paddingVertical: 0,
  },

  suggestionContainer: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    marginTop: SPACING.sm,
    padding: SPACING.md,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },

  suggestionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.sm,
  },

  suggestionHeading: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.cardAlt,
    gap: SPACING.md,
  },

  suggestionImage: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
  },

  suggestionImagePlaceholder: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },

  suggestionDetails: {
    flex: 1,
  },

  suggestionName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "600",
  },

  suggestionPrice: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },

  viewAllSearch: {
    alignItems: "center",
    paddingVertical: SPACING.md,
  },

  viewAllSearchText: {
    color: COLORS.accentText,
    fontSize: 13,
    fontWeight: "700",
  },

  recentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  clearRecentText: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "600",
  },

  recentItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },

  recentText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
  },

  noRecentText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: SPACING.md,
    lineHeight: 19,
  },

  closeSuggestions: {
    alignItems: "center",
    paddingTop: SPACING.sm,
  },

  closeSuggestionsText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: "600",
  },

  categories: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    gap: SPACING.sm + 2,
  },

  categoryChip: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 17,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.pill,
  },

  activeCategoryChip: {
    backgroundColor: COLORS.accent,
  },

  categoryLabel: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "600",
  },

  activeCategoryLabel: {
    color: COLORS.accentDark,
  },

  banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.accent,
    marginHorizontal: SPACING.xl,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
  },

  bannerTag: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.accentDark,
  },

  bannerTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: COLORS.accentDark,
    marginTop: SPACING.xs,
  },

  bannerSub: {
    fontSize: 12,
    color: COLORS.accentDark,
    marginTop: 3,
    opacity: 0.8,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: SPACING.xl,
    marginTop: SPACING.xxl,
    marginBottom: SPACING.md,
  },

  sectionTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "700",
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  seeAll: {
    color: COLORS.accentText,
    fontSize: 13,
    fontWeight: "600",
  },

  resultCount: {
    color: COLORS.muted,
    fontSize: 12,
  },

  featuredList: {
    paddingHorizontal: SPACING.xl,
    gap: SPACING.md,
  },

  featuredCard: {
    width: 175,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.sm + 2,
  },

  featuredImageWrap: {
    position: "relative",
  },

  featuredImg: {
    width: "100%",
    height: 110,
    borderRadius: RADIUS.md,
  },

  featuredTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "600",
    marginTop: SPACING.sm,
  },

  featuredPriceLine: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
    marginTop: 5,
  },

  featuredPrice: {
    color: COLORS.accentText,
    fontSize: 14,
    fontWeight: "700",
  },

  featuredUnit: {
    color: COLORS.muted,
    fontSize: 11,
  },

  listContent: {
    paddingBottom: 10,
    flexGrow: 1,
  },

  gridRow: {
    justifyContent: "space-between",
    paddingHorizontal: SPACING.xl,
    marginBottom: SPACING.md,
  },

  gridItem: {
    width: "48.5%",
  },

  productCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    padding: 9,
    borderWidth: 1,
    borderColor: "#ECEFEB",
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 5,
  },

  imageWrap: {
    width: "100%",
    height: 130,
    borderRadius: 11,
    overflow: "hidden",
    backgroundColor: "#F2F5F0",
    position: "relative",
  },

  productImage: {
    width: "100%",
    height: "100%",
  },

  noImage: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  noImageEmoji: {
    fontSize: 28,
  },

  noImageText: {
    color: "#9CA3AF",
    fontSize: 10,
    marginTop: 5,
  },

  discountBadge: {
    position: "absolute",
    top: 7,
    left: 7,
    backgroundColor: "#DC2626",
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 5,
  },

  discountText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900",
  },

  badge: {
    position: "absolute",
    bottom: 7,
    left: 7,
    backgroundColor: "#15803D",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 5,
    maxWidth: "75%",
  },

  badgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
  },

  wishlistButton: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 31,
    height: 31,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    zIndex: 10,
  },

  productImageWrap: {
    position: "relative",
  },

  productImg: {
    width: "100%",
    height: 120,
    borderRadius: RADIUS.md,
  },

  imagePlaceholder: {
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },

  productBadge: {
    position: "absolute",
    top: SPACING.sm,
    left: SPACING.sm,
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: 6,
    zIndex: 2,
  },

  productBadgeText: {
    color: COLORS.accentDark,
    fontSize: 10,
    fontWeight: "700",
  },

  // --------------------------------------------------
  // STOCK OVERLAY - EXACT SAME AS PRODUCTS LIST
  // --------------------------------------------------

  stockOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },

  stockOverlayText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },

  productInfo: {
    paddingTop: 10,
  },

  productName: {
    color: "#202820",
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    minHeight: 36,
  },

  productTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "500",
    marginTop: SPACING.sm,
    minHeight: 36,
  },

  // --------------------------------------------------
  // PRODUCT TAGS
  // --------------------------------------------------

  indicatorsContainer: {
    marginTop: 5,
    marginBottom: 3,
  },

  productTagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 6,
  },

  freshTag: {
    backgroundColor: "#E8F7EC",
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },

  freshTagText: {
    color: "#15803D",
    fontSize: 9,
    fontWeight: "800",
  },

  featuredTag: {
    backgroundColor: "#FFF7ED",
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },

  featuredTagText: {
    color: "#C2410C",
    fontSize: 9,
    fontWeight: "800",
  },

  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 5,
  },

  ratingStar: {
    color: "#EAB308",
    fontSize: 12,
    marginRight: 3,
  },

  ratingText: {
    color: "#4B5563",
    fontSize: 10,
    fontWeight: "800",
  },

  reviewText: {
    color: "#9CA3AF",
    fontSize: 9,
    marginLeft: 3,
  },

  // --------------------------------------------------
  // STOCK STATUS - SAME AS PRODUCTS LIST
  // --------------------------------------------------

  stockStatus: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
    marginTop: 6,
  },

  stockStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  stockStatusText: {
    fontSize: 9,
    fontWeight: "800",
  },

  stockStatusUnavailable: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF2F2",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
    marginTop: 6,
  },

  stockStatusUnavailableText: {
    color: "#DC2626",
    fontSize: 9,
    fontWeight: "800",
  },

  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 6,
    gap: 6,
  },

  price: {
    color: "#15803D",
    fontSize: 16,
    fontWeight: "900",
  },

  // --------------------------------------------------
  // PRICE AND ACTION
  // --------------------------------------------------

  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
  },

  priceWrapper: {
    flex: 1,
    minWidth: 0,
  },

  priceLine: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    gap: 4,
  },

  productPrice: {
    color: COLORS.accentText,
    fontWeight: "700",
    fontSize: 14,
  },

  oldPrice: {
    color: "#A0A0A0",
    fontSize: 10,
    textDecorationLine: "line-through",
  },

  addButton: {
    height: 35,
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#15803D",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },

  disabledButton: {
    backgroundColor: "#F0F0F0",
    borderColor: "#D1D5DB",
  },

  addButtonText: {
    color: "#15803D",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.3,
  },

  rating: {
    color: COLORS.muted,
    fontSize: 11,
    marginLeft: 3,
  },

  unit: {
    color: "#8A9289",
    fontSize: 10,
    marginTop: 5,
  },

  addBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm + 2,
    paddingVertical: 9,
    alignItems: "center",
    marginTop: SPACING.sm + 2,
  },

  addBtnText: {
    color: COLORS.accentDark,
    fontWeight: "700",
    fontSize: 13,
  },

  unavailableButtonText: {
    color: "#15803D",
  },

  // --------------------------------------------------
  // EMPTY AND FOOTER
  // --------------------------------------------------

  emptyContainer: {
    alignItems: "center",
    paddingVertical: 40,
    flex: 1,
  },

  emptyTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "700",
    marginTop: SPACING.md,
  },

  emptyText: {
    color: COLORS.sub,
    fontSize: 13,
    marginTop: 5,
    marginBottom: SPACING.lg - 1,
  },

  refreshBtn: {
    alignSelf: "center",
    padding: SPACING.md,
    marginTop: SPACING.xl,
  },

  refreshText: {
    color: COLORS.accentText,
    fontSize: 13,
    fontWeight: "600",
  },
});
