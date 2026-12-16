import { API_BASE_URL, authedFetch } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useProducts } from "@/context/ProductContext";
import { useToast } from "@/context/ToastContext";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ArrowUpDown, Check, Filter, Heart, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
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

interface Category {
  _id: string;
  name: string;
  slug?: string;
  image?: string;
  isActive?: boolean;
}

interface Product {
  _id: string;
  name: string;
  slug?: string;
  description?: string;
  shortDescription?: string;

  category?:
    | string
    | {
        _id: string;
        name?: string;
        slug?: string;
      };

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
  lowStockThreshold?: number;
  isAvailableToday?: boolean;
  isFreshToday?: boolean;
  harvestDate?: string;
  collectionDate?: string;
  processingDate?: string;
  availabilityNote?: string;
  isFeatured?: boolean;
  createdAt?: string;
}

type SortType =
  | "recommended"
  | "popular"
  | "low"
  | "high"
  | "rating"
  | "newest";

interface FilterValues {
  minPrice: string;
  maxPrice: string;
  inStockOnly: boolean;
  minRating: number;
}

// --------------------------------------------------
// CONSTANTS
// --------------------------------------------------

const PAGE_SIZE = 12;

const DEFAULT_FILTERS: FilterValues = {
  minPrice: "",
  maxPrice: "",
  inStockOnly: false,
  minRating: 0,
};

const SORT_OPTIONS: {
  label: string;
  value: SortType;
  description: string;
}[] = [
  {
    label: "Recommended",
    value: "recommended",
    description: "Our suggested products",
  },
  {
    label: "Popularity",
    value: "popular",
    description: "Most reviewed products first",
  },
  {
    label: "Price: Low to High",
    value: "low",
    description: "Find products at lower prices",
  },
  {
    label: "Price: High to Low",
    value: "high",
    description: "Higher priced products first",
  },
  {
    label: "Highest Rated",
    value: "rating",
    description: "Best customer ratings first",
  },
  {
    label: "Newest First",
    value: "newest",
    description: "Recently added products",
  },
];

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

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

const getProductImage = (product: Product) => {
  return product.image || product.images?.[0];
};

const formatPrice = (price: number) => {
  return `₹${Number(price || 0).toLocaleString("en-IN")}`;
};

const getStockStatus = (product: Product) => {
  const stock = product.stock;
  const threshold = product.lowStockThreshold ?? 5;

  if (stock !== undefined && stock <= 0) {
    return { label: "Out of Stock", color: "#DC2626", background: "#FEF2F2" };
  }

  if (stock !== undefined && stock <= threshold) {
    return { label: "Limited Stock", color: "#B45309", background: "#FFFBEB" };
  }

  return { label: "In Stock", color: "#15803D", background: "#F0FDF4" };
};

const getCategoryIcon = (name: string) => {
  const value = name.toLowerCase();

  if (
    value.includes("vegetable") ||
    value.includes("sabji") ||
    value.includes("sabzi")
  ) {
    return "🥦";
  }

  if (value.includes("fruit")) return "🍎";

  if (
    value.includes("dairy") ||
    value.includes("milk") ||
    value.includes("egg")
  ) {
    return "🥛";
  }

  if (
    value.includes("meat") ||
    value.includes("chicken") ||
    value.includes("goat")
  ) {
    return "🍗";
  }

  if (value.includes("fish") || value.includes("seafood")) return "🐟";

  if (value.includes("duck")) return "🦆";

  if (
    value.includes("kirana") ||
    value.includes("grocery") ||
    value.includes("grain") ||
    value.includes("rice") ||
    value.includes("dal")
  ) {
    return "🛒";
  }

  if (value.includes("snack")) return "🍿";

  if (value.includes("beverage") || value.includes("drink")) return "🥤";

  if (value.includes("bakery") || value.includes("bread")) return "🥐";

  if (value.includes("organic")) return "🌱";

  if (value.includes("home")) return "🏠";

  return "🛍️";
};

// --------------------------------------------------
// RESPONSE HELPER
// --------------------------------------------------

const getProductList = (data: any): Product[] => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  if (Array.isArray(data?.data?.products)) return data.data.products;
  if (Array.isArray(data?.data)) return data.data;

  return [];
};

// --------------------------------------------------
// MAIN SCREEN
// --------------------------------------------------

export default function ProductsScreen() {
  const router = useRouter();

  const { addToCart } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();

  // Shared product and category context
  const {
    categories,
    fetchProducts: fetchSharedProducts,
    hasLoaded: sharedDataLoaded,
  } = useProducts();

  const { category } = useLocalSearchParams<{
    category?: string;
  }>();

  const categorySlug = Array.isArray(category) ? category[0] : category;

  // --------------------------------------------------
  // PRODUCT DATA
  // --------------------------------------------------

  const [products, setProducts] = useState<Product[]>([]);

  const categoriesRef = useRef<Category[]>([]);

  // --------------------------------------------------
  // SEARCH AND CATEGORY
  // --------------------------------------------------

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [selectedCategory, setSelectedCategory] = useState(
    categorySlug || "all",
  );

  const [sortType, setSortType] = useState<SortType>("recommended");

  // --------------------------------------------------
  // ADVANCED FILTERS
  // --------------------------------------------------

  const [filters, setFilters] = useState<FilterValues>(DEFAULT_FILTERS);

  const [draftFilters, setDraftFilters] =
    useState<FilterValues>(DEFAULT_FILTERS);

  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [filterError, setFilterError] = useState("");

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  // --------------------------------------------------
  // PAGINATION
  // --------------------------------------------------

  const [hasMore, setHasMore] = useState(true);

  const pageRef = useRef(0);
  const hasMoreRef = useRef(true);
  const requestInProgress = useRef(false);
  const requestVersionRef = useRef(0);

  // --------------------------------------------------
  // CART
  // --------------------------------------------------

  const [addingProductId, setAddingProductId] = useState<string | null>(null);

  // --------------------------------------------------
  // WISHLIST
  // --------------------------------------------------

  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  const [wishlistLoadingIds, setWishlistLoadingIds] = useState<Set<string>>(
    new Set(),
  );

  // --------------------------------------------------
  // SYNC CATEGORY FROM ROUTE
  // --------------------------------------------------

  useEffect(() => {
    setSelectedCategory(categorySlug || "all");
  }, [categorySlug]);

  // --------------------------------------------------
  // DEBOUNCE SEARCH
  // --------------------------------------------------

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 400);

    return () => clearTimeout(timeout);
  }, [search]);

  // --------------------------------------------------
  // SYNC SHARED CATEGORIES
  // --------------------------------------------------

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  // --------------------------------------------------
  // LOAD SHARED DATA
  // --------------------------------------------------

  useEffect(() => {
    fetchSharedProducts();
  }, [fetchSharedProducts]);

  // --------------------------------------------------
  // FETCH PRODUCTS
  // --------------------------------------------------

  const fetchProducts = useCallback(
    async (reset = true, isRefresh = false) => {
      if (!reset) {
        if (requestInProgress.current || !hasMoreRef.current) {
          return false;
        }
      }

      const requestVersion = ++requestVersionRef.current;

      requestInProgress.current = true;

      const requestedPage = reset ? 1 : pageRef.current + 1;

      if (reset) {
        pageRef.current = 0;
        hasMoreRef.current = true;
        setHasMore(true);
        setError("");

        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
      } else {
        setLoadingMore(true);
      }

      try {
        const query = new URLSearchParams();

        query.append("active", "true");
        query.append("page", String(requestedPage));
        query.append("limit", String(PAGE_SIZE));

        // CATEGORY

        if (selectedCategory !== "all") {
          const selected = categoriesRef.current.find(
            (item) =>
              item.slug === selectedCategory || item._id === selectedCategory,
          );

          query.append("category", selected?._id || selectedCategory);
        }

        // SEARCH

        if (debouncedSearch) {
          query.append("search", debouncedSearch);
        }

        // PRICE FILTERS

        if (filters.minPrice.trim()) {
          query.append("minPrice", filters.minPrice.trim());
        }

        if (filters.maxPrice.trim()) {
          query.append("maxPrice", filters.maxPrice.trim());
        }

        // SORTING

        const backendSort: Record<SortType, string> = {
          recommended: "newest",
          popular: "newest",
          low: "price_asc",
          high: "price_desc",
          rating: "rating",
          newest: "newest",
        };

        query.append("sort", backendSort[sortType]);

        const response = await authedFetch(`/products?${query.toString()}`);

        if (!response.ok) {
          throw new Error("Unable to load products.");
        }

        const data = await response.json();

        // Ignore outdated requests.
        if (requestVersion !== requestVersionRef.current) {
          return false;
        }

        const productList = getProductList(data);

        const activeProducts = productList.filter(
          (product) => product.isActive !== false,
        );

        // RESET OR APPEND PRODUCTS

        if (reset) {
          setProducts(activeProducts);
        } else {
          setProducts((previous) => {
            const existingIds = new Set(previous.map((item) => item._id));

            const newProducts = activeProducts.filter(
              (item) => !existingIds.has(item._id),
            );

            return [...previous, ...newProducts];
          });
        }

        // UPDATE PAGINATION

        const nextPageAvailable =
          data.pagination?.hasNextPage ?? activeProducts.length === PAGE_SIZE;

        pageRef.current = requestedPage;
        hasMoreRef.current = nextPageAvailable;
        setHasMore(nextPageAvailable);

        return true;
      } catch (err) {
        if (requestVersion !== requestVersionRef.current) {
          return false;
        }

        console.error("Products API error:", err);

        if (reset) {
          const message = "Unable to load products. Please try again.";

          setError(message);
          showToast(message, "error");
        } else {
          showToast("Unable to load more products. Please try again.", "error");
        }

        return false;
      } finally {
        if (requestVersion === requestVersionRef.current) {
          requestInProgress.current = false;
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [
      selectedCategory,
      debouncedSearch,
      filters.minPrice,
      filters.maxPrice,
      sortType,
      showToast,
    ],
  );

  // --------------------------------------------------
  // LOAD PRODUCTS WHEN FILTERS CHANGE
  // --------------------------------------------------

  useEffect(() => {
    if (!sharedDataLoaded) return;

    fetchProducts(true);
  }, [sharedDataLoaded, fetchProducts]);

  // --------------------------------------------------
  // WISHLIST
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

      const wishlistProducts = result.wishlist?.products || [];

      const ids = wishlistProducts
        .map((product: any) => product._id || product.id)
        .filter((id: string) => Boolean(id));

      setWishlistIds(new Set(ids));
    } catch (err) {
      console.error("Wishlist fetch error:", err);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      fetchWishlist();
    }, [fetchWishlist]),
  );

  // --------------------------------------------------
  // REFRESH
  // --------------------------------------------------

  const handleRefresh = useCallback(async () => {
    // Refresh shared categories/products as well.
    await fetchSharedProducts(true);

    const success = await fetchProducts(true, true);

    await fetchWishlist();

    if (success) {
      showToast("Products refreshed successfully!", "success");
    }
  }, [fetchSharedProducts, fetchProducts, fetchWishlist, showToast]);

  // --------------------------------------------------
  // CATEGORY FILTERING
  // --------------------------------------------------

  const selectedCategoryInfo = useMemo(
    () =>
      categories.find(
        (item) =>
          item.slug === selectedCategory || item._id === selectedCategory,
      ),
    [categories, selectedCategory],
  );

  const categoryFilteredProducts = useMemo(() => {
    if (selectedCategory === "all") {
      return products;
    }

    const selected = categories.find(
      (item) => item.slug === selectedCategory || item._id === selectedCategory,
    );

    if (!selected) {
      return products;
    }

    return products.filter((product) => {
      const productCategory = product.category;

      if (!productCategory) return false;

      if (typeof productCategory === "string") {
        return (
          productCategory === selected._id || productCategory === selected.slug
        );
      }

      return (
        productCategory._id === selected._id ||
        (!!selected.slug && productCategory.slug === selected.slug)
      );
    });
  }, [products, categories, selectedCategory]);

  // --------------------------------------------------
  // SEARCH + ADVANCED FILTERING
  // --------------------------------------------------

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    let result = categoryFilteredProducts.filter((product) => {
      if (!query) return true;

      return (
        product.name?.toLowerCase().includes(query) ||
        product.description?.toLowerCase().includes(query) ||
        product.shortDescription?.toLowerCase().includes(query)
      );
    });

    if (filters.minPrice.trim() !== "") {
      const min = Number(filters.minPrice);

      if (Number.isFinite(min)) {
        result = result.filter((product) => product.price >= min);
      }
    }

    if (filters.maxPrice.trim() !== "") {
      const max = Number(filters.maxPrice);

      if (Number.isFinite(max)) {
        result = result.filter((product) => product.price <= max);
      }
    }

    if (filters.inStockOnly) {
      result = result.filter(
        (product) =>
          (product.stock === undefined || product.stock > 0) &&
          product.isAvailableToday !== false,
      );
    }

    if (filters.minRating > 0) {
      result = result.filter(
        (product) =>
          typeof product.rating === "number" &&
          product.rating >= filters.minRating,
      );
    }

    const sorted = [...result];

    if (sortType === "low") {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortType === "high") {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortType === "rating") {
      sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (sortType === "popular") {
      sorted.sort((a, b) => {
        const reviewDifference = (b.reviewCount || 0) - (a.reviewCount || 0);

        if (reviewDifference !== 0) {
          return reviewDifference;
        }

        return (b.rating || 0) - (a.rating || 0);
      });
    } else if (sortType === "newest") {
      sorted.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;

        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;

        return dateB - dateA;
      });
    }

    return sorted;
  }, [categoryFilteredProducts, search, filters, sortType]);

  // --------------------------------------------------
  // FILTER COUNT
  // --------------------------------------------------

  const activeFilterCount = useMemo(() => {
    let count = 0;

    if (filters.minPrice.trim() !== "") count++;
    if (filters.maxPrice.trim() !== "") count++;
    if (filters.inStockOnly) count++;
    if (filters.minRating > 0) count++;

    return count;
  }, [filters]);

  // --------------------------------------------------
  // SORT LABEL
  // --------------------------------------------------

  const sortLabel =
    SORT_OPTIONS.find((option) => option.value === sortType)?.label ||
    "Recommended";

  // --------------------------------------------------
  // FILTER MODAL ACTIONS
  // --------------------------------------------------

  const openFilterModal = () => {
    setDraftFilters({ ...filters });
    setFilterError("");
    setFilterModalVisible(true);
  };

  const applyFilters = () => {
    const min =
      draftFilters.minPrice.trim() === ""
        ? null
        : Number(draftFilters.minPrice);

    const max =
      draftFilters.maxPrice.trim() === ""
        ? null
        : Number(draftFilters.maxPrice);

    if (
      (min !== null && (!Number.isFinite(min) || min < 0)) ||
      (max !== null && (!Number.isFinite(max) || max < 0))
    ) {
      setFilterError("Please enter valid positive price values.");
      return;
    }

    if (min !== null && max !== null && min > max) {
      setFilterError("Minimum price cannot be greater than maximum price.");
      return;
    }

    setFilters({ ...draftFilters });
    setFilterError("");
    setFilterModalVisible(false);

    showToast("Filters applied successfully!", "success");
  };

  const resetDraftFilters = () => {
    setDraftFilters(DEFAULT_FILTERS);
    setFilterError("");
  };

  const clearAllFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setDraftFilters(DEFAULT_FILTERS);
    setSearch("");
    setSelectedCategory("all");

    showToast("All filters cleared", "success");
  };

  // --------------------------------------------------
  // REMOVE INDIVIDUAL FILTER
  // --------------------------------------------------

  const removeMinPrice = () => {
    setFilters((previous) => ({
      ...previous,
      minPrice: "",
    }));
  };

  const removeMaxPrice = () => {
    setFilters((previous) => ({
      ...previous,
      maxPrice: "",
    }));
  };

  const removeStockFilter = () => {
    setFilters((previous) => ({
      ...previous,
      inStockOnly: false,
    }));
  };

  const removeRatingFilter = () => {
    setFilters((previous) => ({
      ...previous,
      minRating: 0,
    }));
  };

  // --------------------------------------------------
  // SORT MODAL
  // --------------------------------------------------

  const selectSort = (value: SortType) => {
    setSortType(value);
    setSortModalVisible(false);
  };

  // --------------------------------------------------
  // WISHLIST ACTION
  // --------------------------------------------------

  const toggleWishlist = async (product: Product) => {
    const productId = product._id;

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
          : "Unable to update wishlist. Please try again.",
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
  // PRODUCT DETAILS
  // --------------------------------------------------

  const handleProductPress = (product: Product) => {
    router.push(`/product/${product._id}`);
  };

  // --------------------------------------------------
  // ADD TO CART
  // --------------------------------------------------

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
  // PRODUCT CARD
  // --------------------------------------------------

  const renderProductCard = ({ item: product }: { item: Product }) => {
    const image = getProductImage(product);

    const isOutOfStock = product.stock !== undefined && product.stock <= 0;
    const isUnavailableToday = product.isAvailableToday === false;
    const stockStatus = getStockStatus(product);
    const cannotAdd = isOutOfStock || isUnavailableToday;

    const isAdding = addingProductId === product._id;

    const isWishlisted = wishlistIds.has(product._id);

    const isWishlistLoading = wishlistLoadingIds.has(product._id);

    const discount =
      product.oldPrice && product.oldPrice > product.price
        ? Math.round(
            ((product.oldPrice - product.price) / product.oldPrice) * 100,
          )
        : 0;

    return (
      <View style={styles.productCard}>
        <Pressable onPress={() => handleProductPress(product)}>
          <View style={styles.imageWrap}>
            {image ? (
              <Image
                source={{ uri: getImageUrl(image) }}
                style={styles.productImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.noImage}>
                <Text style={styles.noImageEmoji}>🛍️</Text>
                <Text style={styles.noImageText}>Image unavailable</Text>
              </View>
            )}

            {discount > 0 && (
              <View style={styles.discountBadge}>
                <Text style={styles.discountText}>{discount}% OFF</Text>
              </View>
            )}

            {!!product.badge && (
              <View style={styles.badge}>
                <Text style={styles.badgeText} numberOfLines={1}>
                  {product.badge}
                </Text>
              </View>
            )}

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

            {cannotAdd && (
              <View style={styles.stockOverlay}>
                <Text style={styles.stockOverlayText}>
                  {isUnavailableToday ? "Not Available Today" : "Out of Stock"}
                </Text>
              </View>
            )}
          </View>
        </Pressable>

        <View style={styles.productInfo}>
          <Pressable onPress={() => handleProductPress(product)}>
            <Text style={styles.productName} numberOfLines={2}>
              {product.name}
            </Text>
          </Pressable>

          {(product.isFreshToday || product.isFeatured) && (
            <View style={styles.productTagRow}>
              {product.isFreshToday && (
                <View style={styles.freshTag}>
                  <Text style={styles.freshTagText}>Fresh Today</Text>
                </View>
              )}
              {product.isFeatured && (
                <View style={styles.featuredTag}>
                  <Text style={styles.featuredTagText}>Featured</Text>
                </View>
              )}
            </View>
          )}

          {!!product.rating && (
            <View style={styles.ratingRow}>
              <Text style={styles.ratingStar}>★</Text>

              <Text style={styles.ratingText}>{product.rating.toFixed(1)}</Text>

              {typeof product.reviewCount === "number" && (
                <Text style={styles.reviewText}>({product.reviewCount})</Text>
              )}
            </View>
          )}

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
                Not Available Today
              </Text>
            </View>
          )}

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatPrice(product.price)}</Text>
            {!!product.unit && (
              <Text style={styles.unit}> /{product.unit}</Text>
            )}

            {!!product.oldPrice && product.oldPrice > product.price && (
              <Text style={styles.oldPrice}>
                {formatPrice(product.oldPrice)}
              </Text>
            )}
          </View>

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
                  ? "NOT AVAILABLE"
                  : isOutOfStock
                    ? "OUT OF STOCK"
                    : "ADD +"}
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  };

  // --------------------------------------------------
  // LIST HEADER
  // --------------------------------------------------

  const ListHeader = (
    <View>
      <ScreenHeader showBack title="Product List" showCart={true} />

      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>🔍</Text>

        <TextInput
          placeholder="Search vegetables, milk, eggs, rice..."
          placeholderTextColor="#9CA3AF"
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />

        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")}>
            <Text style={styles.clearSearch}>✕</Text>
          </Pressable>
        )}
      </View>

      {/* CATEGORY FILTERS */}

      <View style={styles.categorySection}>
        <Text style={styles.sectionTitle}>Shop by category</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryList}
        >
          <Pressable
            onPress={() => setSelectedCategory("all")}
            style={[
              styles.categoryChip,
              selectedCategory === "all" && styles.categoryChipActive,
            ]}
          >
            <Text style={styles.categoryEmoji}>🛍️</Text>

            <Text
              style={[
                styles.categoryChipText,
                selectedCategory === "all" && styles.categoryChipTextActive,
              ]}
            >
              All
            </Text>
          </Pressable>

          {categories.map((item) => {
            const itemCategoryKey = item.slug || item._id;
            const isSelected = selectedCategory === itemCategoryKey;

            return (
              <Pressable
                key={item._id}
                onPress={() => setSelectedCategory(itemCategoryKey)}
                style={[
                  styles.categoryChip,
                  isSelected && styles.categoryChipActive,
                ]}
              >
                <Text style={styles.categoryEmoji}>
                  {getCategoryIcon(item.name)}
                </Text>

                <Text
                  style={[
                    styles.categoryChipText,
                    isSelected && styles.categoryChipTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* RESULTS HEADER */}

      {!loading && !error && (
        <View style={styles.resultHeader}>
          <View style={styles.resultHeading}>
            <Text style={styles.resultTitle}>
              {search ? "Search Results" : "Available Products"}
            </Text>

            <Text style={styles.resultText}>
              Showing {filteredProducts.length} products
            </Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              style={[
                styles.actionButton,
                activeFilterCount > 0 && styles.actionButtonActive,
              ]}
              onPress={openFilterModal}
            >
              <Filter
                size={16}
                color={activeFilterCount > 0 ? "#FFFFFF" : "#15803D"}
              />

              <Text
                style={[
                  styles.actionButtonText,
                  activeFilterCount > 0 && styles.actionButtonTextActive,
                ]}
              >
                Filter
              </Text>

              {activeFilterCount > 0 && (
                <View style={styles.filterCount}>
                  <Text style={styles.filterCountText}>
                    {activeFilterCount}
                  </Text>
                </View>
              )}
            </Pressable>

            <Pressable
              style={styles.actionButton}
              onPress={() => setSortModalVisible(true)}
            >
              <ArrowUpDown size={16} color="#15803D" />

              <Text style={styles.actionButtonText} numberOfLines={1}>
                Sort
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* ACTIVE FILTER CHIPS */}

      {!loading && !error && activeFilterCount > 0 && (
        <View style={styles.activeFiltersSection}>
          <View style={styles.activeFiltersHeader}>
            <Text style={styles.activeFiltersTitle}>Active filters</Text>

            <Pressable onPress={clearAllFilters}>
              <Text style={styles.clearAllText}>Clear All</Text>
            </Pressable>
          </View>

          <View style={styles.activeChips}>
            {filters.minPrice.trim() !== "" && (
              <Pressable style={styles.activeChip} onPress={removeMinPrice}>
                <Text style={styles.activeChipText}>
                  Min: {formatPrice(Number(filters.minPrice))}
                </Text>
                <X size={13} color="#15803D" />
              </Pressable>
            )}

            {filters.maxPrice.trim() !== "" && (
              <Pressable style={styles.activeChip} onPress={removeMaxPrice}>
                <Text style={styles.activeChipText}>
                  Max: {formatPrice(Number(filters.maxPrice))}
                </Text>
                <X size={13} color="#15803D" />
              </Pressable>
            )}

            {filters.inStockOnly && (
              <Pressable style={styles.activeChip} onPress={removeStockFilter}>
                <Text style={styles.activeChipText}>In Stock</Text>
                <X size={13} color="#15803D" />
              </Pressable>
            )}

            {filters.minRating > 0 && (
              <Pressable style={styles.activeChip} onPress={removeRatingFilter}>
                <Text style={styles.activeChipText}>
                  {filters.minRating}+ Rating
                </Text>
                <X size={13} color="#15803D" />
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );

  // --------------------------------------------------
  // EMPTY / ERROR / LOADING STATE
  // --------------------------------------------------

  const ListEmpty = (
    <View style={styles.centerState}>
      {loading ? (
        <>
          <ActivityIndicator size="large" color="#15803d" />

          <Text style={styles.stateText}>
            Finding fresh products for you...
          </Text>
        </>
      ) : error ? (
        <>
          <Text style={styles.stateIcon}>⚠️</Text>

          <Text style={styles.errorText}>{error}</Text>

          <Pressable
            style={styles.retryButton}
            onPress={() => fetchProducts(true)}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.stateIcon}>
            {activeFilterCount > 0 || search ? "🔎" : "🛒"}
          </Text>

          <Text style={styles.emptyTitle}>
            {activeFilterCount > 0 || search
              ? "No matching products"
              : "No products available"}
          </Text>

          <Text style={styles.stateText}>
            {activeFilterCount > 0 || search
              ? "Try changing your search or filters to discover more products."
              : "Products from this category will appear here."}
          </Text>

          {(activeFilterCount > 0 || search || selectedCategory !== "all") && (
            <Pressable style={styles.retryButton} onPress={clearAllFilters}>
              <Text style={styles.retryButtonText}>
                Clear Filters & View All
              </Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );

  // --------------------------------------------------
  // LIST FOOTER
  // --------------------------------------------------

  const ListFooter = (
    <View>
      {loadingMore && (
        <View style={styles.listFooter}>
          <ActivityIndicator size="small" color="#15803D" />
          <Text style={styles.stateText}>Loading more products...</Text>
        </View>
      )}

      {!loading && !error && !loadingMore && filteredProducts.length > 0 && (
        <View style={styles.bottomMessage}>
          <Text style={styles.bottomEmoji}>🌱</Text>

          <Text style={styles.bottomMessageTitle}>Freshness you can trust</Text>

          <Text style={styles.bottomMessageText}>
            Farm products, groceries and everyday essentials together at
            TetariSTORE.
          </Text>
        </View>
      )}
    </View>
  );

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <FlatList
        data={loading || error ? [] : filteredProducts}
        keyExtractor={(item) => item._id}
        renderItem={renderProductCard}
        numColumns={2}
        columnWrapperStyle={styles.grid}
        contentContainerStyle={styles.scrollContent}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        ListFooterComponent={ListFooter}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={["#15803d"]}
            tintColor="#15803d"
            progressBackgroundColor="#ffffff"
          />
        }
        onEndReached={() => {
          if (
            !loading &&
            !refreshing &&
            !loadingMore &&
            !requestInProgress.current &&
            hasMoreRef.current &&
            !error
          ) {
            fetchProducts(false);
          }
        }}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        extraData={{
          wishlistIds,
          wishlistLoadingIds,
          addingProductId,
        }}
      />

      {/* ADVANCED FILTER MODAL */}

      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setFilterModalVisible(false)}
          />

          <View style={styles.bottomSheet}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Filter Products</Text>

                <Text style={styles.sheetSubtitle}>
                  Find exactly what you're looking for
                </Text>
              </View>

              <Pressable
                style={styles.closeButton}
                onPress={() => setFilterModalVisible(false)}
              >
                <X size={20} color="#374151" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.sheetContent}
            >
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Price Range</Text>

                <Text style={styles.filterDescription}>
                  Set your preferred price range
                </Text>

                <View style={styles.priceInputs}>
                  <View style={styles.priceInputContainer}>
                    <Text style={styles.inputLabel}>Minimum Price</Text>

                    <View style={styles.priceInputWrap}>
                      <Text style={styles.rupeeSymbol}>₹</Text>

                      <TextInput
                        style={styles.priceInput}
                        placeholder="0"
                        placeholderTextColor="#A0A0A0"
                        keyboardType="numeric"
                        value={draftFilters.minPrice}
                        onChangeText={(value) => {
                          setDraftFilters((previous) => ({
                            ...previous,
                            minPrice: value.replace(/[^0-9]/g, ""),
                          }));
                          setFilterError("");
                        }}
                      />
                    </View>
                  </View>

                  <View style={styles.priceInputContainer}>
                    <Text style={styles.inputLabel}>Maximum Price</Text>

                    <View style={styles.priceInputWrap}>
                      <Text style={styles.rupeeSymbol}>₹</Text>

                      <TextInput
                        style={styles.priceInput}
                        placeholder="Any"
                        placeholderTextColor="#A0A0A0"
                        keyboardType="numeric"
                        value={draftFilters.maxPrice}
                        onChangeText={(value) => {
                          setDraftFilters((previous) => ({
                            ...previous,
                            maxPrice: value.replace(/[^0-9]/g, ""),
                          }));
                          setFilterError("");
                        }}
                      />
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Availability</Text>

                <Pressable
                  style={styles.stockOption}
                  onPress={() =>
                    setDraftFilters((previous) => ({
                      ...previous,
                      inStockOnly: !previous.inStockOnly,
                    }))
                  }
                >
                  <View style={styles.stockOptionInfo}>
                    <View style={styles.stockIconWrap}>
                      <Check size={17} color="#15803D" />
                    </View>

                    <View>
                      <Text style={styles.stockOptionTitle}>In Stock Only</Text>

                      <Text style={styles.stockOptionSubtitle}>
                        Show currently available products
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.checkbox,
                      draftFilters.inStockOnly && styles.checkboxActive,
                    ]}
                  >
                    {draftFilters.inStockOnly && (
                      <Check size={14} color="#FFFFFF" strokeWidth={3} />
                    )}
                  </View>
                </Pressable>
              </View>

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Customer Rating</Text>

                <Text style={styles.filterDescription}>
                  Show products with at least this rating
                </Text>

                <View style={styles.ratingOptions}>
                  {[0, 3, 4, 4.5].map((rating) => {
                    const selected = draftFilters.minRating === rating;

                    return (
                      <Pressable
                        key={rating}
                        style={[
                          styles.ratingOption,
                          selected && styles.ratingOptionActive,
                        ]}
                        onPress={() =>
                          setDraftFilters((previous) => ({
                            ...previous,
                            minRating: rating,
                          }))
                        }
                      >
                        {rating === 0 ? (
                          <Text
                            style={[
                              styles.ratingOptionText,
                              selected && styles.ratingOptionTextActive,
                            ]}
                          >
                            All
                          </Text>
                        ) : (
                          <>
                            <Text
                              style={[
                                styles.ratingOptionStar,
                                selected && styles.ratingOptionTextActive,
                              ]}
                            >
                              ★
                            </Text>

                            <Text
                              style={[
                                styles.ratingOptionText,
                                selected && styles.ratingOptionTextActive,
                              ]}
                            >
                              {rating}+
                            </Text>
                          </>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {!!filterError && (
                <View style={styles.filterErrorBox}>
                  <Text style={styles.filterErrorText}>{filterError}</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.sheetFooter}>
              <Pressable style={styles.resetButton} onPress={resetDraftFilters}>
                <Text style={styles.resetButtonText}>Reset All</Text>
              </Pressable>

              <Pressable style={styles.applyButton} onPress={applyFilters}>
                <Text style={styles.applyButtonText}>Apply Filters</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* SORT MODAL */}

      <Modal
        visible={sortModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSortModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setSortModalVisible(false)}
          />

          <View style={styles.bottomSheet}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Sort Products</Text>

                <Text style={styles.sheetSubtitle}>
                  Choose how you want to view products
                </Text>
              </View>

              <Pressable
                style={styles.closeButton}
                onPress={() => setSortModalVisible(false)}
              >
                <X size={20} color="#374151" />
              </Pressable>
            </View>

            <View style={styles.sortOptions}>
              {SORT_OPTIONS.map((option) => {
                const selected = sortType === option.value;

                return (
                  <Pressable
                    key={option.value}
                    style={[
                      styles.sortOption,
                      selected && styles.sortOptionActive,
                    ]}
                    onPress={() => selectSort(option.value)}
                  >
                    <View style={styles.sortOptionInfo}>
                      <Text
                        style={[
                          styles.sortOptionTitle,
                          selected && styles.sortOptionTitleActive,
                        ]}
                      >
                        {option.label}
                      </Text>

                      <Text style={styles.sortOptionDescription}>
                        {option.description}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.radioOuter,
                        selected && styles.radioOuterActive,
                      ]}
                    >
                      {selected && <View style={styles.radioInner} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F7F8F5",
  },

  scrollContent: {
    paddingHorizontal: 15,
    paddingBottom: 35,
    flexGrow: 1,
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    marginHorizontal: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: "#E9ECE8",
  },

  searchIcon: {
    fontSize: 16,
    marginRight: 9,
  },

  searchInput: {
    flex: 1,
    color: "#1A1A1A",
    fontSize: 13,
  },

  clearSearch: {
    fontSize: 17,
    color: "#888",
    padding: 5,
  },

  categorySection: {
    marginTop: 20,
  },

  sectionTitle: {
    color: "#202820",
    fontSize: 15,
    fontWeight: "800",
    paddingHorizontal: 2,
    marginBottom: 11,
  },

  categoryList: {
    paddingHorizontal: 1,
    gap: 9,
    paddingBottom: 3,
  },

  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8EBE6",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 22,
    gap: 6,
    maxWidth: 165,
  },

  categoryChipActive: {
    backgroundColor: "#15803D",
    borderColor: "#15803D",
  },

  categoryEmoji: {
    fontSize: 15,
  },

  categoryChipText: {
    color: "#555E55",
    fontSize: 11,
    fontWeight: "700",
  },

  categoryChipTextActive: {
    color: "#FFFFFF",
  },

  resultHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
    marginBottom: 10,
    gap: 8,
  },

  resultHeading: {
    flex: 1,
  },

  resultTitle: {
    color: "#202820",
    fontSize: 15,
    fontWeight: "800",
  },

  resultText: {
    color: "#929992",
    fontSize: 10,
    marginTop: 3,
  },

  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E9ECE8",
    gap: 5,
  },

  actionButtonActive: {
    backgroundColor: "#15803D",
    borderColor: "#15803D",
  },

  actionButtonText: {
    color: "#465046",
    fontSize: 10,
    fontWeight: "800",
  },

  actionButtonTextActive: {
    color: "#FFFFFF",
  },

  filterCount: {
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },

  filterCountText: {
    color: "#15803D",
    fontSize: 9,
    fontWeight: "900",
  },

  activeFiltersSection: {
    marginBottom: 14,
  },

  activeFiltersHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 9,
  },

  activeFiltersTitle: {
    color: "#606A60",
    fontSize: 11,
    fontWeight: "800",
  },

  clearAllText: {
    color: "#DC2626",
    fontSize: 11,
    fontWeight: "800",
  },

  activeChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },

  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EAF7ED",
    borderWidth: 1,
    borderColor: "#C9E8D0",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
  },

  activeChipText: {
    color: "#15803D",
    fontSize: 10,
    fontWeight: "800",
  },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 13,
  },

  productCard: {
    width: "48.5%",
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

  productName: {
    color: "#202820",
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    minHeight: 36,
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

  unit: {
    color: "#8A9289",
    fontSize: 10,
    marginTop: 5,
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

  centerState: {
    flex: 1,
    minHeight: 280,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },

  stateIcon: {
    fontSize: 38,
    marginBottom: 12,
  },

  stateText: {
    color: "#888888",
    fontSize: 12,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 20,
  },

  errorText: {
    color: "#DC2626",
    fontSize: 14,
    textAlign: "center",
    marginTop: 10,
  },

  emptyTitle: {
    color: "#333333",
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
  },

  retryButton: {
    backgroundColor: "#15803D",
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 18,
  },

  retryButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },

  listFooter: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 22,
    gap: 8,
  },

  bottomMessage: {
    alignItems: "center",
    paddingVertical: 30,
    paddingHorizontal: 20,
  },

  bottomEmoji: {
    fontSize: 27,
  },

  bottomMessageTitle: {
    color: "#15803D",
    fontSize: 14,
    fontWeight: "900",
    marginTop: 7,
  },

  bottomMessageText: {
    color: "#8A9289",
    fontSize: 11,
    textAlign: "center",
    lineHeight: 18,
    marginTop: 5,
  },

  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.35)",
  },

  modalBackdrop: {
    ...StyleSheet.absoluteFill,
  },

  bottomSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 28 : 48,
    maxHeight: "88%",
  },

  sheetHandle: {
    width: 42,
    height: 5,
    borderRadius: 5,
    backgroundColor: "#D9DED8",
    alignSelf: "center",
    marginBottom: 17,
  },

  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 17,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F1EE",
  },

  sheetTitle: {
    color: "#17251A",
    fontSize: 19,
    fontWeight: "900",
  },

  sheetSubtitle: {
    color: "#8A9289",
    fontSize: 11,
    marginTop: 4,
  },

  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F3F5F2",
    justifyContent: "center",
    alignItems: "center",
  },

  sheetContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },

  filterSection: {
    paddingVertical: 19,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F1EE",
  },

  filterSectionTitle: {
    color: "#202820",
    fontSize: 14,
    fontWeight: "900",
  },

  filterDescription: {
    color: "#929992",
    fontSize: 11,
    marginTop: 5,
  },

  priceInputs: {
    flexDirection: "row",
    gap: 12,
    marginTop: 15,
  },

  priceInputContainer: {
    flex: 1,
  },

  inputLabel: {
    color: "#667066",
    fontSize: 10,
    fontWeight: "800",
    marginBottom: 7,
  },

  priceInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    height: 47,
    backgroundColor: "#F8FAF7",
    borderWidth: 1,
    borderColor: "#E5E9E3",
    borderRadius: 11,
    paddingHorizontal: 12,
  },

  rupeeSymbol: {
    color: "#15803D",
    fontSize: 14,
    fontWeight: "800",
    marginRight: 5,
  },

  priceInput: {
    flex: 1,
    color: "#202820",
    fontSize: 13,
    fontWeight: "700",
    paddingVertical: 0,
  },

  stockOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 15,
  },

  stockOptionInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },

  stockIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: "#EAF7ED",
    justifyContent: "center",
    alignItems: "center",
  },

  stockOptionTitle: {
    color: "#263126",
    fontSize: 12,
    fontWeight: "800",
  },

  stockOptionSubtitle: {
    color: "#969E96",
    fontSize: 10,
    marginTop: 3,
  },

  checkbox: {
    width: 23,
    height: 23,
    borderWidth: 1.5,
    borderColor: "#CDD4CC",
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },

  checkboxActive: {
    backgroundColor: "#15803D",
    borderColor: "#15803D",
  },

  ratingOptions: {
    flexDirection: "row",
    gap: 9,
    marginTop: 15,
  },

  ratingOption: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E9E3",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },

  ratingOptionActive: {
    backgroundColor: "#EAF7ED",
    borderColor: "#15803D",
  },

  ratingOptionText: {
    color: "#606A60",
    fontSize: 11,
    fontWeight: "800",
  },

  ratingOptionTextActive: {
    color: "#15803D",
  },

  ratingOptionStar: {
    color: "#EAB308",
    fontSize: 14,
  },

  filterErrorBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    padding: 12,
    marginTop: 15,
  },

  filterErrorText: {
    color: "#DC2626",
    fontSize: 11,
    fontWeight: "700",
  },

  sheetFooter: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "#F0F1EE",
  },

  resetButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DDE3DB",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },

  resetButtonText: {
    color: "#4B594B",
    fontSize: 12,
    fontWeight: "800",
  },

  applyButton: {
    flex: 1.5,
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#15803D",
  },

  applyButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },

  sortOptions: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },

  sortOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F1EE",
  },

  sortOptionActive: {
    backgroundColor: "#F3FAF4",
    marginHorizontal: -9,
    paddingHorizontal: 9,
    borderRadius: 10,
  },

  sortOptionInfo: {
    flex: 1,
  },

  sortOptionTitle: {
    color: "#344034",
    fontSize: 13,
    fontWeight: "800",
  },

  sortOptionTitleActive: {
    color: "#15803D",
  },

  sortOptionDescription: {
    color: "#929992",
    fontSize: 10,
    marginTop: 4,
  },

  radioOuter: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#CDD4CC",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 12,
  },

  radioOuterActive: {
    borderColor: "#15803D",
  },

  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#15803D",
  },
});
