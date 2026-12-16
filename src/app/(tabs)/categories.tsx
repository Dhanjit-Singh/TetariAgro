import { API_BASE_URL, authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { useToast } from "@/context/ToastContext";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

const BACKEND_URL = API_BASE_URL.replace(/\/api\/?$/, "");
const PAGE_SIZE = 12;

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

interface Category {
  _id: string;
  name: string;
  slug: string;
  image?: string;
  description?: string;
  isActive?: boolean;
  productsCount?: number;
  productCount?: number;
  count?: number;
  products?: unknown[];
}

interface CategoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

const getProductCount = (category: Category) => {
  if (typeof category.productsCount === "number") {
    return category.productsCount;
  }

  if (typeof category.productCount === "number") {
    return category.productCount;
  }

  if (typeof category.count === "number") {
    return category.count;
  }

  if (Array.isArray(category.products)) {
    return category.products.length;
  }

  return null;
};

export default function CategoriesScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [error, setError] = useState("");
  const [totalCategories, setTotalCategories] = useState(0);

  // Pagination refs
  const pageRef = useRef(1);
  const hasNextPageRef = useRef(false);
  const loadMoreLockRef = useRef(false);
  const requestVersionRef = useRef(0);

  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  // Fetch categories
  const fetchCategories = useCallback(
    async (page = 1, isRefresh = false) => {
      const isFirstPage = page === 1;

      // Prevent duplicate next-page requests
      if (!isFirstPage && loadMoreLockRef.current) {
        return;
      }

      let requestVersion = requestVersionRef.current;

      if (isFirstPage) {
        requestVersion = ++requestVersionRef.current;

        pageRef.current = 1;
        hasNextPageRef.current = false;
        loadMoreLockRef.current = false;

        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        setError("");
      } else {
        loadMoreLockRef.current = true;
        setLoadingMore(true);
      }

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
          active: "true",
        });

        if (debouncedSearch) {
          params.append("search", debouncedSearch);
        }

        const response = await authedFetch(`/categories?${params.toString()}`);

        if (!response.ok) {
          throw new Error("Unable to load categories.");
        }

        const data = await response.json();

        // Ignore outdated requests
        if (requestVersion !== requestVersionRef.current) {
          return;
        }

        const categoryList: Category[] = Array.isArray(data.categories)
          ? data.categories
          : [];

        const pagination: CategoryPagination | undefined = data.pagination;

        // Remove inactive categories as an extra safety check
        const activeCategories = categoryList.filter(
          (category) => category.isActive !== false,
        );

        if (isFirstPage) {
          setCategories(activeCategories);
        } else {
          setCategories((previous) => {
            const existingIds = new Set(
              previous.map((category) => category._id),
            );

            const newCategories = activeCategories.filter(
              (category) => !existingIds.has(category._id),
            );

            return [...previous, ...newCategories];
          });
        }

        // Update pagination
        pageRef.current = page;

        const hasMore = pagination ? pagination.hasNextPage : false;

        hasNextPageRef.current = hasMore;

        if (pagination) {
          setTotalCategories(pagination.total);
        } else if (isFirstPage) {
          setTotalCategories(activeCategories.length);
        }

        if (isRefresh) {
          showToast("Categories refreshed successfully!", "success");
        }
      } catch (err) {
        console.error("Categories API error:", err);

        if (requestVersion !== requestVersionRef.current) {
          return;
        }

        if (page === 1) {
          setError("Unable to load categories. Please try again.");
        } else {
          showToast(
            "Unable to load more categories. Please try again.",
            "error",
          );
        }
      } finally {
        if (requestVersion === requestVersionRef.current) {
          if (isFirstPage) {
            setLoading(false);
            setRefreshing(false);
          } else {
            setLoadingMore(false);
            loadMoreLockRef.current = false;
          }
        }
      }
    },
    [debouncedSearch, showToast],
  );

  // Initial load and search changes
  useEffect(() => {
    fetchCategories(1);
  }, [fetchCategories]);

  // Load next page
  const handleLoadMore = useCallback(() => {
    if (
      loading ||
      loadingMore ||
      refreshing ||
      !hasNextPageRef.current ||
      loadMoreLockRef.current
    ) {
      return;
    }

    fetchCategories(pageRef.current + 1);
  }, [fetchCategories, loading, loadingMore, refreshing]);

  // Pull to refresh
  const handleRefresh = useCallback(() => {
    fetchCategories(1, true);
  }, [fetchCategories]);

  // Category navigation
  const handleCategoryPress = useCallback(
    (category: Category) => {
      router.push({
        pathname: "/product",
        params: {
          category: category.slug,
        },
      });
    },
    [router],
  );

  // Render category card
  const renderCategory = useCallback(
    ({ item }: { item: Category }) => {
      const productCount = getProductCount(item);

      return (
        <Pressable
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          onPress={() => handleCategoryPress(item)}
        >
          <View style={styles.imageWrap}>
            {item.image ? (
              <Image
                source={{ uri: getImageUrl(item.image) }}
                style={styles.categoryImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.noImage}>
                <Text style={styles.noImageText}>{t("noImage")}</Text>
              </View>
            )}
          </View>

          <Text style={styles.label} numberOfLines={2}>
            {item.name}
          </Text>

          <Text style={styles.count}>
            {productCount !== null
              ? `${productCount} ${productCount === 1 ? t("item") : t("items")}`
              : t("exploreProducts")}
          </Text>

          <Text style={styles.exploreText}>{t("explore")} →</Text>
        </Pressable>
      );
    },
    [handleCategoryPress],
  );

  // Screen header
  const ListHeader = (
    <View>
      <Text style={styles.header}>{t("categories")}</Text>

      <Text style={styles.subtitle}>{t("categorySubtitle")}</Text>

      {/* Search */}
      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>🔍</Text>

        <TextInput
          placeholder="Search categories..."
          placeholderTextColor="#8b8f98"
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

      {/* Category count */}
      {!loading && !error && (
        <View style={styles.resultHeader}>
          <Text style={styles.resultText}>
            {totalCategories}{" "}
            {totalCategories === 1 ? t("category") : t("categories")}
          </Text>

          <Pressable onPress={handleRefresh} disabled={refreshing}>
            <Text style={styles.refreshText}>
              {refreshing ? t("refreshing") : `↻ ${t("refresh")}`}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  // Empty state
  const ListEmpty = (
    <View style={styles.centerState}>
      {loading ? (
        <>
          <ActivityIndicator size="large" color="#15803d" />
          <Text style={styles.stateText}>
            {t("loading")} {t("categories")}...
          </Text>
        </>
      ) : error ? (
        <>
          <Text style={styles.stateIcon}>⚠️</Text>

          <Text style={styles.errorText}>{error}</Text>

          <Pressable
            style={styles.retryButton}
            onPress={() => fetchCategories(1)}
          >
            <Text style={styles.retryButtonText}>{t("tryAgain")}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.stateIcon}>🔎</Text>

          <Text style={styles.emptyTitle}>
            {search ? "No categories found" : "No categories available"}
          </Text>

          <Text style={styles.stateText}>
            {search
              ? "Try searching with another category name."
              : "Categories will appear here when available."}
          </Text>

          {search.length > 0 && (
            <Pressable style={styles.retryButton} onPress={() => setSearch("")}>
              <Text style={styles.retryButtonText}>Clear Search</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );

  // Infinite scrolling footer
  const ListFooter = (
    <View>
      {loadingMore && (
        <View style={styles.loadingMore}>
          <ActivityIndicator size="small" color="#15803d" />

          <Text style={styles.loadingMoreText}>Loading more categories...</Text>
        </View>
      )}

      {!loading &&
        !loadingMore &&
        !error &&
        categories.length > 0 &&
        !hasNextPageRef.current && (
          <Text style={styles.endText}>
            You've reached the end of the categories.
          </Text>
        )}

      <AppFooter />
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <FlatList
        key="categories-grid-2"
        data={categories}
        renderItem={renderCategory}
        keyExtractor={(item) => item._id}
        numColumns={2}
        columnWrapperStyle={styles.columnWrapper}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        ListFooterComponent={ListFooter}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={["#15803d"]}
            tintColor="#15803d"
            progressBackgroundColor="#ffffff"
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f6f3f3",
  },

  scrollContent: {
    padding: 20,
    paddingBottom: 30,
    flexGrow: 1,
  },

  header: {
    color: "#1a1a1a",
    fontSize: 24,
    fontWeight: "800",
    paddingTop: 8,
  },

  subtitle: {
    color: "#777",
    fontSize: 13,
    marginTop: 5,
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    marginTop: 16,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: "#eeeeee",
  },

  searchIcon: {
    fontSize: 16,
    marginRight: 8,
  },

  searchInput: {
    flex: 1,
    color: "#1a1a1a",
    fontSize: 15,
  },

  clearSearch: {
    fontSize: 17,
    color: "#888",
    padding: 5,
  },

  resultHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
    marginBottom: 12,
  },

  resultText: {
    color: "#333",
    fontSize: 14,
    fontWeight: "700",
    flex: 1,
  },

  refreshText: {
    color: "#15803d",
    fontSize: 13,
    fontWeight: "700",
  },

  columnWrapper: {
    justifyContent: "space-between",
    marginBottom: 12,
  },

  card: {
    width: "48%",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#eeeeee",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
  },

  cardPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },

  centerState: {
    flex: 1,
    minHeight: 250,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },

  stateIcon: {
    fontSize: 38,
    marginBottom: 12,
  },

  stateText: {
    color: "#888",
    fontSize: 13,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 20,
  },

  errorText: {
    color: "#dc2626",
    fontSize: 14,
    textAlign: "center",
    marginTop: 10,
  },

  emptyTitle: {
    color: "#333",
    fontSize: 16,
    fontWeight: "700",
  },

  retryButton: {
    backgroundColor: "#15803d",
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 18,
  },

  retryButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },

  imageWrap: {
    width: "100%",
    height: 110,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#f3f4f6",
  },

  categoryImage: {
    width: "100%",
    height: "100%",
  },

  noImage: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f3f4f6",
  },

  noImageText: {
    color: "#9ca3af",
    fontSize: 12,
  },

  label: {
    color: "#1a1a1a",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 12,
    textAlign: "center",
    minHeight: 36,
  },

  count: {
    color: "#8b8f98",
    fontSize: 12,
    marginTop: 5,
  },

  exploreText: {
    color: "#15803d",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 10,
  },

  loadingMore: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 20,
    gap: 10,
  },

  loadingMoreText: {
    color: "#777",
    fontSize: 13,
  },

  endText: {
    textAlign: "center",
    color: "#999",
    fontSize: 12,
    paddingVertical: 18,
  },
});
