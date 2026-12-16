import { API_BASE_URL, apiUrl, authedFetch } from "@/api/client";
import { BottomActionBar } from "@/components/BottomActionBar";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { BOTTOM_BAR_HEIGHT, COLORS, RADIUS, SPACING } from "@/theme/theme";

import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ChevronDown,
  Heart,
  MessageSquare,
  Pencil,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react-native";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";

import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

// =====================================================
// TYPES
// =====================================================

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
  reviewCount?: number;
  reviews?: number;
  stock?: number;
  isActive?: boolean;
  isFeatured?: boolean;
  badge?: string;
  unit?: string;
  category?: string | { _id: string; name?: string };
}

interface ReviewUser {
  _id?: string;
  name?: string;
}

interface Review {
  _id: string;
  user: ReviewUser | string;
  product: string;
  rating: number;
  title?: string;
  comment: string;
  status: "pending" | "published" | "rejected";
  verifiedPurchase?: boolean;
  createdAt: string;
  updatedAt?: string;
}

interface RatingDistribution {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

interface ReviewResponse {
  success: boolean;
  product?: {
    id: string;
    rating: number;
    reviewCount: number;
  };
  ratingDistribution?: RatingDistribution;
  total?: number;
  reviews?: Review[];
}

interface MyReviewResponse {
  success: boolean;
  canReview?: boolean;
  hasPurchased?: boolean;
  review?: Review | null;
}

// =====================================================
// HELPERS
// =====================================================

const BACKEND_URL = API_BASE_URL.replace(/\/api\/?$/, "");

const getImageUrl = (image?: string) => {
  if (!image) return undefined;

  if (image.startsWith("http")) return image;

  return `${BACKEND_URL}/${image.replace(/^\/+/, "")}`;
};

const formatPrice = (price: number) =>
  `₹${Number(price || 0).toLocaleString("en-IN")}`;

const getCategoryName = (category: Product["category"]) => {
  if (!category) return "Farm Fresh Products";

  return typeof category === "string"
    ? category
    : category.name || "Farm Fresh Products";
};

const formatReviewDate = (date?: string) => {
  if (!date) return "";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "";

  return parsedDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getReviewUserName = (user: ReviewUser | string) => {
  if (typeof user === "string") return "Customer";

  return user?.name || "Customer";
};

// =====================================================
// STAR DISPLAY
// =====================================================

function StarDisplay({ rating, size = 15 }: { rating: number; size?: number }) {
  return (
    <View style={styles.starDisplay}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          color="#F59E0B"
          fill={star <= Math.round(rating) ? "#F59E0B" : "transparent"}
          strokeWidth={1.8}
        />
      ))}
    </View>
  );
}

// =====================================================
// REVIEW RATING SELECTOR
// =====================================================

function RatingSelector({
  rating,
  onChange,
  disabled = false,
}: {
  rating: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.ratingSelector}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          key={star}
          onPress={() => onChange(star)}
          disabled={disabled}
          hitSlop={7}
          style={styles.ratingSelectorButton}
        >
          <Star
            size={34}
            color="#F59E0B"
            fill={star <= rating ? "#F59E0B" : "transparent"}
            strokeWidth={1.8}
          />
        </Pressable>
      ))}
    </View>
  );
}

// =====================================================
// ZOOMABLE FULLSCREEN IMAGE
// =====================================================

function ZoomableFullscreenImage({
  uri,
  width,
  height,
  onZoomChange,
}: {
  uri: string;
  width: number;
  height: number;
  onZoomChange: (zoomed: boolean) => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  const [isZoomed, setIsZoomed] = useState(false);

  const pinch = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value;
    })
    .onUpdate((event) => {
      const nextScale = savedScale.value * event.scale;

      scale.value = Math.max(1, Math.min(4, nextScale));
    })
    .onEnd(() => {
      if (scale.value <= 1.02) {
        scale.value = withSpring(1);

        translateX.value = withSpring(0);
        translateY.value = withSpring(0);

        savedScale.value = 1;
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;

        runOnJS(setIsZoomed)(false);
        runOnJS(onZoomChange)(false);
      } else {
        savedScale.value = scale.value;

        runOnJS(setIsZoomed)(true);
        runOnJS(onZoomChange)(true);
      }
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(300)
    .maxDistance(25)
    .onEnd((_event, success) => {
      if (!success) return;

      if (scale.value > 1.05) {
        scale.value = withTiming(1, { duration: 220 });

        translateX.value = withTiming(0, { duration: 220 });
        translateY.value = withTiming(0, { duration: 220 });

        savedScale.value = 1;
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;

        runOnJS(setIsZoomed)(false);
        runOnJS(onZoomChange)(false);
      } else {
        scale.value = withTiming(2.5, { duration: 250 });

        savedScale.value = 2.5;

        translateX.value = withTiming(0, { duration: 200 });
        translateY.value = withTiming(0, { duration: 200 });

        savedTranslateX.value = 0;
        savedTranslateY.value = 0;

        runOnJS(setIsZoomed)(true);
        runOnJS(onZoomChange)(true);
      }
    });

  const pan = Gesture.Pan()
    .enabled(isZoomed)
    .maxPointers(1)
    .onStart(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    })
    .onUpdate((event) => {
      if (scale.value <= 1) return;

      const maxX = (width * (scale.value - 1)) / 2;
      const maxY = (height * (scale.value - 1)) / 2;

      const nextX = savedTranslateX.value + event.translationX;
      const nextY = savedTranslateY.value + event.translationY;

      translateX.value = Math.max(-maxX, Math.min(maxX, nextX));
      translateY.value = Math.max(-maxY, Math.min(maxY, nextY));
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const composedGesture = Gesture.Exclusive(
    doubleTap,
    Gesture.Simultaneous(pinch, pan),
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={composedGesture}>
      <View
        collapsable={false}
        style={{
          width,
          height,
          justifyContent: "center",
          alignItems: "center",
          overflow: "hidden",
        }}
      >
        <Animated.Image
          source={{ uri }}
          style={[styles.fullscreenImage, animatedStyle]}
          resizeMode="contain"
        />
      </View>
    </GestureDetector>
  );
}

// =====================================================
// PRODUCT DETAILS SCREEN
// =====================================================

export default function ProductDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { id } = useLocalSearchParams<{ id: string }>();

  const { addToCart } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();

  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  // ===================================================
  // PRODUCT STATES
  // ===================================================

  const [product, setProduct] = useState<Product | null>(null);

  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isWishlisted, setIsWishlisted] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);

  const [addingToCart, setAddingToCart] = useState(false);

  // ===================================================
  // FULLSCREEN IMAGE STATES
  // ===================================================

  const [fullscreenVisible, setFullscreenVisible] = useState(false);
  const [fullscreenImageIndex, setFullscreenImageIndex] = useState(0);
  const [fullscreenZoomed, setFullscreenZoomed] = useState(false);

  // ===================================================
  // REVIEW STATES
  // ===================================================

  const [reviews, setReviews] = useState<Review[]>([]);

  const [ratingDistribution, setRatingDistribution] =
    useState<RatingDistribution>({
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    });

  const [reviewTotal, setReviewTotal] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(true);

  const [myReview, setMyReview] = useState<Review | null>(null);
  const [canReview, setCanReview] = useState(false);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [myReviewLoading, setMyReviewLoading] = useState(false);

  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");

  const [showAllReviews, setShowAllReviews] = useState(false);

  const isEditingReview = Boolean(myReview);

  // ===================================================
  // PRODUCT IMAGES
  // ===================================================

  const productImages = useMemo(() => {
    if (!product) return [];

    const images = product.images?.length
      ? product.images
      : product.image
        ? [product.image]
        : [];

    return images
      .map((image) => getImageUrl(image))
      .filter((image): image is string => Boolean(image));
  }, [product]);

  // ===================================================
  // FETCH PRODUCT
  // ===================================================

  const fetchProduct = useCallback(async () => {
    if (!id) {
      setError("Product ID is missing");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(apiUrl(`/products/${id}`));

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Product not found");
        }

        throw new Error("Unable to fetch product details");
      }

      const data = await response.json();

      const productData: Product | null =
        data.product || data.data?.product || data.data || data;

      if (
        !productData ||
        typeof productData !== "object" ||
        !productData.name
      ) {
        throw new Error("Invalid product information received");
      }

      if (productData.isActive === false) {
        throw new Error("This product is currently unavailable");
      }

      setProduct(productData);
      setSelectedImage(0);
      setQuantity(1);
    } catch (err) {
      console.error("Product details API error:", err);

      const message =
        err instanceof Error ? err.message : "Unable to load product details.";

      setProduct(null);
      setError(message);

      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  // ===================================================
  // FETCH WISHLIST
  // ===================================================

  const fetchWishlist = useCallback(async () => {
    if (!user) {
      setIsWishlisted(false);
      return;
    }

    try {
      const response = await authedFetch("/wishlist");

      if (!response.ok) {
        throw new Error("Unable to fetch wishlist");
      }

      const data = await response.json();

      const wishlistProducts = data.wishlist?.products || [];

      const exists = wishlistProducts.some(
        (item: any) => String(item._id || item.id) === String(id),
      );

      setIsWishlisted(exists);
    } catch (error) {
      console.error("Wishlist fetch error:", error);
    }
  }, [user, id]);

  // ===================================================
  // FETCH PUBLIC REVIEWS
  // ===================================================

  const fetchReviews = useCallback(async () => {
    if (!id) return;

    try {
      setReviewsLoading(true);

      const response = await fetch(
        apiUrl(`/reviews/product/${id}?page=1&limit=20`),
      );

      if (!response.ok) {
        throw new Error("Unable to fetch product reviews");
      }

      const data: ReviewResponse = await response.json();

      if (data.success) {
        setReviews(data.reviews || []);
        setReviewTotal(data.total ?? 0);

        if (data.ratingDistribution) {
          setRatingDistribution({
            1: Number(data.ratingDistribution[1] || 0),
            2: Number(data.ratingDistribution[2] || 0),
            3: Number(data.ratingDistribution[3] || 0),
            4: Number(data.ratingDistribution[4] || 0),
            5: Number(data.ratingDistribution[5] || 0),
          });
        }

        if (data.product) {
          setProduct((previous) =>
            previous
              ? {
                  ...previous,
                  rating: data.product!.rating,
                  reviewCount: data.product!.reviewCount,
                }
              : previous,
          );
        }
      }
    } catch (error) {
      console.error("Fetch reviews error:", error);
    } finally {
      setReviewsLoading(false);
    }
  }, [id]);

  // ===================================================
  // FETCH CUSTOMER'S OWN REVIEW
  // ===================================================

  const fetchMyReview = useCallback(async () => {
    if (!id) return;

    if (!user) {
      setMyReview(null);
      setCanReview(false);
      setHasPurchased(false);
      return;
    }

    try {
      setMyReviewLoading(true);

      const response = await authedFetch(`/reviews/mine/${id}`);

      if (!response.ok) {
        throw new Error("Unable to fetch your review");
      }

      const data: MyReviewResponse = await response.json();

      if (data.success) {
        setMyReview(data.review || null);
        setCanReview(Boolean(data.canReview));
        setHasPurchased(Boolean(data.hasPurchased));
      }
    } catch (error) {
      console.error("Fetch my review error:", error);
    } finally {
      setMyReviewLoading(false);
    }
  }, [id, user]);

  // ===================================================
  // TOGGLE WISHLIST
  // ===================================================

  const toggleWishlist = async () => {
    if (!user) {
      router.push("/login" as any);
      return;
    }

    if (!product || wishlistLoading) return;

    const productId = product._id || product.id;

    if (!productId) return;

    try {
      setWishlistLoading(true);

      if (isWishlisted) {
        const response = await authedFetch(`/wishlist/${productId}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          throw new Error("Unable to remove from wishlist");
        }

        setIsWishlisted(false);

        showToast("Removed from wishlist", "success");
      } else {
        const response = await authedFetch("/wishlist", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            productId,
          }),
        });

        if (!response.ok) {
          throw new Error("Unable to add to wishlist");
        }

        setIsWishlisted(true);

        showToast("Added to wishlist ❤️", "success");
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Wishlist update failed",
        "error",
      );
    } finally {
      setWishlistLoading(false);
    }
  };

  // ===================================================
  // QUANTITY CONTROLS
  // ===================================================

  const increaseQuantity = () => {
    if (!product) return;

    const availableStock = Number(product.stock ?? 0);

    if (quantity < availableStock) {
      setQuantity((previous) => previous + 1);
    } else {
      showToast("Maximum available stock reached", "error");
    }
  };

  const decreaseQuantity = () => {
    setQuantity((previous) => Math.max(1, previous - 1));
  };

  // ===================================================
  // ADD TO CART / BUY NOW
  // ===================================================

  const handleAddToCart = async (buyNow = false) => {
    if (!product || addingToCart) return;

    const availableStock = Number(product.stock ?? 0);

    if (availableStock <= 0) {
      showToast("This product is out of stock", "error");
      return;
    }

    if (quantity > availableStock) {
      showToast("Requested quantity is not available", "error");
      return;
    }

    const productId = product._id || product.id;

    if (!productId) {
      showToast("Invalid product information", "error");
      return;
    }

    try {
      setAddingToCart(true);

      await addToCart(productId, quantity);

      if (buyNow) {
        router.push("/checkout" as any);
      } else {
        showToast("✓ Added to cart", "success");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Unable to add to cart",
        "error",
      );
    } finally {
      setAddingToCart(false);
    }
  };

  // ===================================================
  // OPEN REVIEW MODAL
  // ===================================================

  const openReviewModal = () => {
    if (!user) {
      Alert.alert("Login Required", "Please login to write a product review.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Login",
          onPress: () => router.push("/login" as any),
        },
      ]);

      return;
    }

    if (!myReview && !canReview) {
      showToast(
        "You can review this product after receiving your order.",
        "error",
      );
      return;
    }

    if (myReview) {
      setReviewRating(myReview.rating);
      setReviewTitle(myReview.title || "");
      setReviewComment(myReview.comment || "");
    } else {
      setReviewRating(5);
      setReviewTitle("");
      setReviewComment("");
    }

    setReviewModalVisible(true);
  };

  const closeReviewModal = () => {
    if (submittingReview) return;

    setReviewModalVisible(false);
  };

  // ===================================================
  // SUBMIT / UPDATE REVIEW
  // ===================================================

  const handleSubmitReview = async () => {
    if (!user) {
      router.push("/login" as any);
      return;
    }

    if (!product || submittingReview) return;

    if (reviewRating < 1 || reviewRating > 5) {
      showToast("Please select a rating", "error");
      return;
    }

    if (reviewComment.trim().length < 3) {
      showToast("Please write at least 3 characters", "error");
      return;
    }

    if (reviewComment.trim().length > 2000) {
      showToast("Review cannot exceed 2000 characters", "error");
      return;
    }

    if (reviewTitle.trim().length > 150) {
      showToast("Title cannot exceed 150 characters", "error");
      return;
    }

    try {
      setSubmittingReview(true);

      const isEditing = Boolean(myReview);

      const endpoint = isEditing ? `/reviews/${myReview!._id}` : "/reviews";

      const response = await authedFetch(endpoint, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          isEditing
            ? {
                rating: reviewRating,
                title: reviewTitle.trim(),
                comment: reviewComment.trim(),
              }
            : {
                productId: product._id || product.id,
                rating: reviewRating,
                title: reviewTitle.trim(),
                comment: reviewComment.trim(),
              },
        ),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to submit your review");
      }

      setReviewModalVisible(false);

      showToast(
        isEditing
          ? "Review updated. Awaiting approval."
          : "Review submitted. Awaiting approval.",
        "success",
      );

      await Promise.all([fetchMyReview(), fetchReviews()]);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Unable to submit review",
        "error",
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  // ===================================================
  // DELETE REVIEW
  // ===================================================

  const handleDeleteReview = () => {
    if (!myReview) return;

    Alert.alert(
      "Delete Review",
      "Are you sure you want to delete your review? This action cannot be undone.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const response = await authedFetch(`/reviews/${myReview._id}`, {
                method: "DELETE",
              });

              const data = await response.json();

              if (!response.ok) {
                throw new Error(data.message || "Unable to delete review");
              }

              setMyReview(null);

              showToast("Review deleted successfully", "success");

              await Promise.all([fetchMyReview(), fetchReviews()]);
            } catch (error) {
              showToast(
                error instanceof Error
                  ? error.message
                  : "Unable to delete review",
                "error",
              );
            }
          },
        },
      ],
    );
  };

  // ===================================================
  // EFFECTS
  // ===================================================

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]);

  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  useEffect(() => {
    fetchMyReview();
  }, [fetchMyReview]);

  // ===================================================
  // FULLSCREEN IMAGE CONTROLS
  // ===================================================

  const openFullscreenImage = (index: number) => {
    setFullscreenImageIndex(index);
    setSelectedImage(index);
    setFullscreenZoomed(false);
    setFullscreenVisible(true);
  };

  const closeFullscreenImage = () => {
    setFullscreenVisible(false);
    setFullscreenZoomed(false);
  };

  const handleFullscreenImageChange = (event: any) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / screenWidth);

    setFullscreenImageIndex(index);
    setSelectedImage(index);
    setFullscreenZoomed(false);
  };

  // ===================================================
  // LOADING SCREEN
  // ===================================================

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accent} />

          <Text style={styles.loadingText}>Loading product details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ===================================================
  // ERROR SCREEN
  // ===================================================

  if (error || !product) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <StatusBar barStyle="dark-content" />

        <ScreenHeader showBack title="Product Details" showCart={true} />

        <View style={styles.center}>
          <Text style={{ fontSize: 45 }}>📦</Text>

          <Text style={styles.errorTitle}>Product unavailable</Text>

          <Text style={styles.errorText}>
            {error || "We couldn't find this product."}
          </Text>

          <Pressable style={styles.primaryBtn} onPress={fetchProduct}>
            <Text style={styles.primaryBtnText}>Try Again</Text>
          </Pressable>

          <Pressable onPress={() => router.back()}>
            <Text style={styles.backToStore}>Back to Store</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ===================================================
  // PRODUCT CALCULATIONS
  // ===================================================

  const inStock = Number(product.stock ?? 0) > 0;

  const hasDiscount =
    Boolean(product.oldPrice) && product.oldPrice! > product.price;

  const discount = hasDiscount
    ? Math.round(
        ((product.oldPrice! - product.price) / product.oldPrice!) * 100,
      )
    : 0;

  const totalPrice = product.price * quantity;

  const averageRating = Number(product.rating || 0);
  const totalReviews = Number(product.reviewCount ?? reviewTotal);

  const visibleReviews = showAllReviews ? reviews : reviews.slice(0, 5);

  // ===================================================
  // MAIN UI
  // ===================================================

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: BOTTOM_BAR_HEIGHT + insets.bottom + 32,
        }}
      >
        {/* HEADER */}

        <ScreenHeader showBack />

        {/* PRODUCT IMAGE GALLERY */}

        <View style={styles.galleryContainer}>
          <View style={styles.mainImageContainer}>
            {productImages.length > 0 ? (
              <Pressable
                style={styles.mainImagePressable}
                onPress={() => openFullscreenImage(selectedImage)}
              >
                <Image
                  source={{
                    uri: productImages[selectedImage],
                  }}
                  style={styles.mainImage}
                  resizeMode="contain"
                />
              </Pressable>
            ) : (
              <View style={[styles.mainImage, styles.imagePlaceholder]}>
                <Text style={{ fontSize: 75 }}>📦</Text>

                <Text style={styles.placeholderText}>No product image</Text>
              </View>
            )}

            {/* WISHLIST */}

            <Pressable
              style={[
                styles.wishlistButton,
                wishlistLoading && { opacity: 0.6 },
              ]}
              onPress={toggleWishlist}
              disabled={wishlistLoading}
            >
              {wishlistLoading ? (
                <ActivityIndicator size="small" color="#EF4444" />
              ) : (
                <Heart
                  size={19}
                  color={isWishlisted ? "#EF4444" : "#555555"}
                  fill={isWishlisted ? "#EF4444" : "transparent"}
                  strokeWidth={2.2}
                />
              )}
            </Pressable>

            {/* PRODUCT BADGE */}

            {product.badge ? (
              <View style={styles.productBadge}>
                <Text style={styles.productBadgeText}>{product.badge}</Text>
              </View>
            ) : null}

            {/* DISCOUNT */}

            {hasDiscount && (
              <View style={styles.discountBadge}>
                <Text style={styles.discountText}>{discount}% OFF</Text>
              </View>
            )}

            {/* IMAGE COUNTER */}

            {productImages.length > 1 && (
              <View style={styles.imageCounter}>
                <Text style={styles.imageCounterText}>
                  {selectedImage + 1}/{productImages.length}
                </Text>
              </View>
            )}
          </View>

          {/* IMAGE THUMBNAILS */}

          {productImages.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbnailList}
            >
              {productImages.map((image, index) => (
                <Pressable
                  key={`${image}-${index}`}
                  onPress={() => setSelectedImage(index)}
                  style={[
                    styles.thumbnailWrapper,
                    selectedImage === index && styles.activeThumbnail,
                  ]}
                >
                  <Image
                    source={{ uri: image }}
                    style={styles.thumbnail}
                    resizeMode="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        {/* PRODUCT DETAILS */}

        <View style={styles.detailsContainer}>
          <Text style={styles.categoryText}>
            {getCategoryName(product.category)}
          </Text>

          <Text style={styles.productName}>{product.name}</Text>

          {/* PRODUCT RATING */}

          <Pressable
            style={styles.ratingRow}
            onPress={() => {
              // Scroll users to reviews by using the review section below.
              setShowAllReviews(true);
            }}
          >
            {averageRating > 0 ? (
              <>
                <View style={styles.ratingBadge}>
                  <Text style={styles.ratingText}>
                    ★ {averageRating.toFixed(1)}
                  </Text>
                </View>

                <StarDisplay rating={averageRating} size={13} />

                <Text style={styles.reviewText}>
                  {totalReviews} {totalReviews === 1 ? "Review" : "Reviews"}
                </Text>
              </>
            ) : (
              <Text style={styles.noRating}>No ratings yet</Text>
            )}

            <View style={styles.verifiedTag}>
              <Text style={styles.verifiedText}>✓ Quality Product</Text>
            </View>
          </Pressable>

          {/* PRICE */}

          <View style={styles.priceSection}>
            <View style={styles.priceRow}>
              <Text style={styles.currentPrice}>
                {formatPrice(product.price)}
              </Text>

              {hasDiscount && (
                <Text style={styles.oldPrice}>
                  {formatPrice(product.oldPrice!)}
                </Text>
              )}

              {hasDiscount && (
                <Text style={styles.saveText}>Save {discount}%</Text>
              )}
            </View>

            {product.unit && (
              <Text style={styles.unitText}>Price per {product.unit}</Text>
            )}
          </View>

          {/* STOCK STATUS */}

          <View style={styles.stockContainer}>
            <View
              style={[
                styles.stockDot,
                {
                  backgroundColor: inStock ? COLORS.success : COLORS.danger,
                },
              ]}
            />

            <Text
              style={[
                styles.stockText,
                {
                  color: inStock ? COLORS.accentText : COLORS.danger,
                },
              ]}
            >
              {inStock
                ? product.stock! <= 5
                  ? `Only ${product.stock} left in stock`
                  : "In Stock - Ready to deliver"
                : "Out of Stock"}
            </Text>
          </View>

          <View style={styles.separator} />

          {/* QUANTITY SELECTOR */}

          <View style={styles.quantitySection}>
            <View>
              <Text style={styles.sectionTitle}>Select Quantity</Text>

              <Text style={styles.quantitySubtitle}>
                Choose how much you need
              </Text>
            </View>

            <View style={styles.quantitySelector}>
              <Pressable
                style={styles.quantityButton}
                onPress={decreaseQuantity}
                disabled={quantity <= 1}
              >
                <Text
                  style={[
                    styles.quantityButtonText,
                    quantity <= 1 && styles.disabledText,
                  ]}
                >
                  −
                </Text>
              </Pressable>

              <Text style={styles.quantityValue}>{quantity}</Text>

              <Pressable
                style={styles.quantityButton}
                onPress={increaseQuantity}
                disabled={!inStock || quantity >= (product.stock ?? 0)}
              >
                <Text style={styles.quantityButtonText}>+</Text>
              </Pressable>
            </View>
          </View>

          {/* TOTAL AMOUNT */}

          <View style={styles.totalContainer}>
            <Text style={styles.totalLabel}>Total Amount</Text>

            <Text style={styles.totalPrice}>{formatPrice(totalPrice)}</Text>
          </View>

          <View style={styles.separator} />

          {/* DESCRIPTION */}

          <View style={styles.descriptionSection}>
            <Text style={styles.sectionTitle}>Product Description</Text>

            <Text style={styles.descriptionText}>
              {product.description ||
                "Fresh quality product, carefully selected for you. Enjoy quality and freshness with TetariSTORE."}
            </Text>
          </View>

          <View style={styles.separator} />

          {/* =========================================
              RATINGS & REVIEWS
          ========================================= */}

          <View style={styles.reviewsSection}>
            <View style={styles.reviewsHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>Ratings & Reviews</Text>

                <Text style={styles.reviewsSubtitle}>
                  Genuine feedback from our customers
                </Text>
              </View>

              <MessageSquare size={23} color={COLORS.accentText} />
            </View>

            {/* RATING SUMMARY */}

            <View style={styles.ratingSummaryCard}>
              <View style={styles.ratingSummaryLeft}>
                <Text style={styles.averageRating}>
                  {averageRating > 0 ? averageRating.toFixed(1) : "0.0"}
                </Text>

                <StarDisplay rating={averageRating} size={16} />

                <Text style={styles.totalRatingText}>
                  {totalReviews} {totalReviews === 1 ? "Rating" : "Ratings"}
                </Text>
              </View>

              <View style={styles.ratingDistribution}>
                {[5, 4, 3, 2, 1].map((star) => {
                  const count =
                    ratingDistribution[star as keyof RatingDistribution] || 0;

                  const percentage =
                    reviewTotal > 0 ? (count / reviewTotal) * 100 : 0;

                  return (
                    <View key={star} style={styles.ratingDistributionRow}>
                      <Text style={styles.distributionStar}>{star} ★</Text>

                      <View style={styles.distributionTrack}>
                        <View
                          style={[
                            styles.distributionFill,
                            {
                              width: `${percentage}%`,
                            },
                          ]}
                        />
                      </View>

                      <Text style={styles.distributionCount}>{count}</Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* CUSTOMER REVIEW ACTION */}

            <View style={styles.writeReviewCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.writeReviewTitle}>
                  {myReview ? "Your review" : "Share your experience"}
                </Text>

                <Text style={styles.writeReviewSubtitle}>
                  {myReview
                    ? myReview.status === "published"
                      ? "Your review is visible to customers."
                      : myReview.status === "rejected"
                        ? "Your review was rejected. You can edit and resubmit it."
                        : "Your review is waiting for admin approval."
                    : canReview
                      ? "Tell other customers what you think."
                      : hasPurchased
                        ? "Your review is being checked."
                        : "Reviews are available after a delivered order."}
                </Text>
              </View>

              {myReview ? (
                <View style={styles.myReviewActions}>
                  <Pressable
                    style={styles.editReviewButton}
                    onPress={openReviewModal}
                  >
                    <Pencil size={15} color={COLORS.accentText} />
                    <Text style={styles.editReviewText}>Edit</Text>
                  </Pressable>

                  <Pressable
                    style={styles.deleteReviewButton}
                    onPress={handleDeleteReview}
                  >
                    <Trash2 size={16} color={COLORS.danger} />
                  </Pressable>
                </View>
              ) : canReview ? (
                <Pressable
                  style={styles.writeReviewButton}
                  onPress={openReviewModal}
                >
                  <Text style={styles.writeReviewButtonText}>Write Review</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={styles.writeReviewButtonDisabled}
                  onPress={() => {
                    if (!user) {
                      router.push("/login" as any);
                    } else {
                      showToast(
                        "You can review after receiving this product.",
                        "error",
                      );
                    }
                  }}
                >
                  <Text style={styles.writeReviewButtonText}>
                    {user ? "Not Eligible" : "Login"}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* OWN REVIEW STATUS */}

            {myReview && (
              <View
                style={[
                  styles.reviewStatusCard,
                  myReview.status === "published" &&
                    styles.reviewStatusPublished,
                  myReview.status === "rejected" && styles.reviewStatusRejected,
                ]}
              >
                <View style={styles.reviewStatusHeader}>
                  {myReview.status === "published" ? (
                    <ShieldCheck size={17} color={COLORS.success} />
                  ) : (
                    <MessageSquare
                      size={17}
                      color={
                        myReview.status === "rejected"
                          ? COLORS.danger
                          : COLORS.accentText
                      }
                    />
                  )}

                  <Text
                    style={[
                      styles.reviewStatusTitle,
                      myReview.status === "published" && {
                        color: COLORS.success,
                      },
                      myReview.status === "rejected" && {
                        color: COLORS.danger,
                      },
                    ]}
                  >
                    {myReview.status === "published"
                      ? "Your review is published"
                      : myReview.status === "rejected"
                        ? "Your review was rejected"
                        : "Your review is pending approval"}
                  </Text>
                </View>

                <Text style={styles.reviewStatusDescription}>
                  {myReview.status === "published"
                    ? "Thank you for sharing your experience with other customers."
                    : myReview.status === "rejected"
                      ? "You can edit your review and submit it again for approval."
                      : "Our team will review your feedback before making it public."}
                </Text>
              </View>
            )}

            {/* PUBLIC REVIEWS */}

            <View style={styles.customerReviewsHeader}>
              <Text style={styles.customerReviewsTitle}>Customer Reviews</Text>

              <Text style={styles.customerReviewsCount}>
                {reviewTotal} total
              </Text>
            </View>

            {reviewsLoading ? (
              <View style={styles.reviewsLoading}>
                <ActivityIndicator size="small" color={COLORS.accent} />

                <Text style={styles.reviewsLoadingText}>
                  Loading customer reviews...
                </Text>
              </View>
            ) : reviews.length === 0 ? (
              <View style={styles.emptyReviews}>
                <View style={styles.emptyReviewIcon}>
                  <MessageSquare size={27} color={COLORS.muted} />
                </View>

                <Text style={styles.emptyReviewsTitle}>No reviews yet</Text>

                <Text style={styles.emptyReviewsText}>
                  Be the first customer to share your experience with this
                  product.
                </Text>
              </View>
            ) : (
              <>
                {visibleReviews.map((review) => (
                  <View key={review._id} style={styles.reviewCard}>
                    <View style={styles.reviewCardHeader}>
                      <View style={styles.reviewAvatar}>
                        <Text style={styles.reviewAvatarText}>
                          {getReviewUserName(review.user)
                            .charAt(0)
                            .toUpperCase()}
                        </Text>
                      </View>

                      <View style={styles.reviewCustomerInfo}>
                        <Text style={styles.reviewCustomerName}>
                          {getReviewUserName(review.user)}
                        </Text>

                        <Text style={styles.reviewDate}>
                          {formatReviewDate(review.createdAt)}
                        </Text>
                      </View>

                      {review.verifiedPurchase && (
                        <View style={styles.verifiedPurchaseBadge}>
                          <ShieldCheck size={12} color={COLORS.success} />

                          <Text style={styles.verifiedPurchaseText}>
                            Verified
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.reviewRatingLine}>
                      <StarDisplay rating={review.rating} size={14} />

                      <Text style={styles.reviewRatingValue}>
                        {review.rating}.0
                      </Text>
                    </View>

                    {review.title ? (
                      <Text style={styles.reviewTitle}>{review.title}</Text>
                    ) : null}

                    <Text style={styles.reviewComment}>{review.comment}</Text>
                  </View>
                ))}

                {reviews.length > 5 && (
                  <Pressable
                    style={styles.showReviewsButton}
                    onPress={() => setShowAllReviews((previous) => !previous)}
                  >
                    <Text style={styles.showReviewsText}>
                      {showAllReviews ? "Show Less" : "Show All Reviews"}
                    </Text>

                    <ChevronDown
                      size={17}
                      color={COLORS.accentText}
                      style={
                        showAllReviews
                          ? { transform: [{ rotate: "180deg" }] }
                          : undefined
                      }
                    />
                  </Pressable>
                )}
              </>
            )}
          </View>

          <View style={styles.separator} />

          {/* WHY CHOOSE TETARISTORE */}

          <Text style={styles.sectionTitle}>Why Choose TetariSTORE?</Text>

          <View style={styles.featuresContainer}>
            {[
              {
                icon: "🌿",
                title: "Farm Fresh",
                sub: "Quality products",
              },
              {
                icon: "✓",
                title: "Quality Assured",
                sub: "Carefully selected",
              },
              {
                icon: "🚚",
                title: "Home Delivery",
                sub: "At your doorstep",
              },
              {
                icon: "🤝",
                title: "Trusted Store",
                sub: "Customer first",
              },
            ].map((feature) => (
              <View key={feature.title} style={styles.featureItem}>
                <Text style={styles.featureIcon}>{feature.icon}</Text>

                <View style={styles.featureContent}>
                  <Text style={styles.featureTitle}>{feature.title}</Text>

                  <Text style={styles.featureSubtitle}>{feature.sub}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* =========================================
          REVIEW WRITING MODAL
      ========================================= */}

      <Modal
        visible={reviewModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={closeReviewModal}
      >
        <KeyboardAvoidingView
          style={styles.reviewModalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeReviewModal}
          />

          <View
            style={[
              styles.reviewModalContainer,
              {
                paddingBottom: Math.max(insets.bottom, 18),
              },
            ]}
          >
            <View style={styles.reviewModalHandle} />

            <View style={styles.reviewModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.reviewModalTitle}>
                  {isEditingReview ? "Edit Your Review" : "Write a Review"}
                </Text>

                <Text style={styles.reviewModalSubtitle}>
                  Share your experience with other customers
                </Text>
              </View>

              <Pressable
                style={styles.reviewModalClose}
                onPress={closeReviewModal}
                disabled={submittingReview}
              >
                <X size={21} color={COLORS.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.reviewProductMini}>
                {productImages[0] ? (
                  <Image
                    source={{ uri: productImages[0] }}
                    style={styles.reviewProductImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.reviewProductImagePlaceholder}>
                    <Text style={{ fontSize: 25 }}>📦</Text>
                  </View>
                )}

                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewProductName} numberOfLines={2}>
                    {product.name}
                  </Text>

                  <Text style={styles.reviewProductPrice}>
                    {formatPrice(product.price)}
                  </Text>
                </View>
              </View>

              {/* STAR RATING */}

              <View style={styles.reviewFormSection}>
                <Text style={styles.reviewFormLabel}>Your Rating</Text>

                <RatingSelector
                  rating={reviewRating}
                  onChange={setReviewRating}
                  disabled={submittingReview}
                />

                <Text style={styles.selectedRatingText}>
                  {
                    ["", "Poor", "Fair", "Good", "Very Good", "Excellent"][
                      reviewRating
                    ]
                  }
                </Text>
              </View>

              {/* REVIEW TITLE */}

              <View style={styles.reviewFormSection}>
                <Text style={styles.reviewFormLabel}>
                  Review Title{" "}
                  <Text style={styles.optionalText}>(Optional)</Text>
                </Text>

                <TextInput
                  style={styles.reviewTitleInput}
                  placeholder="Give your review a title"
                  placeholderTextColor={COLORS.muted}
                  value={reviewTitle}
                  onChangeText={setReviewTitle}
                  maxLength={150}
                  editable={!submittingReview}
                />

                <Text style={styles.characterCount}>
                  {reviewTitle.length}/150
                </Text>
              </View>

              {/* REVIEW COMMENT */}

              <View style={styles.reviewFormSection}>
                <Text style={styles.reviewFormLabel}>Your Experience</Text>

                <TextInput
                  style={styles.reviewCommentInput}
                  placeholder="What did you like or dislike about this product?"
                  placeholderTextColor={COLORS.muted}
                  value={reviewComment}
                  onChangeText={setReviewComment}
                  multiline
                  textAlignVertical="top"
                  maxLength={2000}
                  editable={!submittingReview}
                />

                <Text style={styles.characterCount}>
                  {reviewComment.length}/2000
                </Text>
              </View>

              {/* VERIFIED NOTICE */}

              <View style={styles.reviewVerifiedNotice}>
                <ShieldCheck size={18} color={COLORS.success} />

                <Text style={styles.reviewVerifiedNoticeText}>
                  Reviews are available to customers who have received this
                  product. Your review will be checked before publication.
                </Text>
              </View>

              {/* SUBMIT */}

              <Pressable
                style={[
                  styles.submitReviewButton,
                  submittingReview && { opacity: 0.65 },
                ]}
                onPress={handleSubmitReview}
                disabled={submittingReview}
              >
                {submittingReview ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={17} color="#FFFFFF" />

                    <Text style={styles.submitReviewButtonText}>
                      {isEditingReview ? "Update Review" : "Submit Review"}
                    </Text>
                  </>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* =========================================
          FULLSCREEN IMAGE VIEWER
      ========================================= */}

      <Modal
        visible={fullscreenVisible}
        animationType="fade"
        transparent={false}
        statusBarTranslucent
        onRequestClose={closeFullscreenImage}
      >
        <GestureHandlerRootView style={{ flex: 1 }}>
          <View style={styles.fullscreenContainer}>
            <StatusBar hidden />

            <Pressable
              style={styles.fullscreenCloseButton}
              onPress={closeFullscreenImage}
              hitSlop={12}
            >
              <X size={26} color="#FFFFFF" />
            </Pressable>

            {productImages.length > 1 && (
              <View style={styles.fullscreenCounter}>
                <Text style={styles.fullscreenCounterText}>
                  {fullscreenImageIndex + 1} / {productImages.length}
                </Text>
              </View>
            )}

            <FlatList
              data={productImages}
              horizontal
              pagingEnabled={!fullscreenZoomed}
              scrollEnabled={!fullscreenZoomed}
              initialScrollIndex={fullscreenImageIndex}
              getItemLayout={(_, index) => ({
                length: screenWidth,
                offset: screenWidth * index,
                index,
              })}
              keyExtractor={(item, index) => `${item}-${index}`}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleFullscreenImageChange}
              renderItem={({ item, index }) => (
                <View
                  style={[
                    styles.fullscreenImagePage,
                    {
                      width: screenWidth,
                      height: screenHeight,
                    },
                  ]}
                >
                  <ZoomableFullscreenImage
                    key={`${item}-${index}`}
                    uri={item}
                    width={screenWidth}
                    height={screenHeight}
                    onZoomChange={(zoomed) => {
                      if (index === fullscreenImageIndex) {
                        setFullscreenZoomed(zoomed);
                      }
                    }}
                  />
                </View>
              )}
            />
          </View>
        </GestureHandlerRootView>
      </Modal>

      {/* =========================================
          FIXED BOTTOM ACTION BAR
      ========================================= */}

      <BottomActionBar label="Total Price" value={formatPrice(totalPrice)}>
        <Pressable
          style={[
            styles.addCartButton,
            (!inStock || addingToCart) && styles.disabledButton,
          ]}
          disabled={!inStock || addingToCart}
          onPress={() => handleAddToCart(false)}
        >
          {addingToCart ? (
            <ActivityIndicator color={COLORS.accentDark} size="small" />
          ) : (
            <Text style={styles.addCartText}>Add to Cart</Text>
          )}
        </Pressable>

        <Pressable
          style={[
            styles.buyNowButton,
            (!inStock || addingToCart) && styles.disabledButton,
          ]}
          disabled={!inStock || addingToCart}
          onPress={() => handleAddToCart(true)}
        >
          {addingToCart ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.buyNowText}>Buy Now</Text>
          )}
        </Pressable>
      </BottomActionBar>
    </SafeAreaView>
  );
}

// =====================================================
// STYLES
// =====================================================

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
    marginTop: SPACING.md + 2,
    fontSize: 14,
  },

  // Gallery

  galleryContainer: {
    backgroundColor: COLORS.card,
    paddingBottom: SPACING.lg - 1,
  },

  mainImageContainer: {
    width: "100%",
    height: 330,
    backgroundColor: COLORS.cardAlt,
    position: "relative",
  },

  mainImage: {
    width: "100%",
    height: "100%",
  },

  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },

  placeholderText: {
    color: COLORS.muted,
    marginTop: 10,
    fontSize: 13,
  },

  productBadge: {
    position: "absolute",
    top: 16,
    left: 18,
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },

  productBadgeText: {
    color: COLORS.accentDark,
    fontWeight: "800",
    fontSize: 11,
  },

  discountBadge: {
    position: "absolute",
    top: 16,
    right: 18,
    backgroundColor: COLORS.success,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },

  discountText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 11,
  },

  imageCounter: {
    position: "absolute",
    right: 18,
    bottom: 15,
    backgroundColor: COLORS.overlay,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },

  imageCounterText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },

  thumbnailList: {
    paddingHorizontal: 18,
    paddingTop: SPACING.md + 2,
    gap: SPACING.sm + 2,
  },

  thumbnailWrapper: {
    width: 65,
    height: 65,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "transparent",
    overflow: "hidden",
  },

  activeThumbnail: {
    borderColor: COLORS.accent,
  },

  thumbnail: {
    width: "100%",
    height: "100%",
  },

  // Details

  detailsContainer: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
  },

  categoryText: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
  },

  productName: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: "800",
    marginTop: 7,
    lineHeight: 33,
  },

  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 9,
    marginTop: SPACING.md,
  },

  ratingBadge: {
    backgroundColor: COLORS.success,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
  },

  ratingText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 12,
  },

  noRating: {
    color: COLORS.muted,
    fontSize: 12,
  },

  reviewText: {
    color: COLORS.sub,
    fontSize: 12,
  },

  verifiedTag: {
    backgroundColor: COLORS.successBg,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 5,
    borderRadius: 6,
  },

  verifiedText: {
    color: COLORS.accentText,
    fontSize: 10,
    fontWeight: "600",
  },

  // Price

  priceSection: {
    marginTop: SPACING.xxl - 2,
    backgroundColor: COLORS.card,
    padding: SPACING.lg - 1,
    borderRadius: RADIUS.lg,
  },

  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },

  currentPrice: {
    color: COLORS.accentText,
    fontSize: 27,
    fontWeight: "800",
  },

  oldPrice: {
    color: COLORS.muted,
    fontSize: 16,
    textDecorationLine: "line-through",
  },

  saveText: {
    color: COLORS.accentText,
    fontSize: 11,
    fontWeight: "700",
    backgroundColor: COLORS.successBg,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 5,
    borderRadius: 5,
  },

  unitText: {
    color: COLORS.sub,
    fontSize: 12,
    marginTop: 5,
  },

  // Stock

  stockContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 17,
    gap: SPACING.sm,
  },

  stockDot: {
    width: 9,
    height: 9,
    borderRadius: 10,
  },

  stockText: {
    fontSize: 13,
    fontWeight: "600",
  },

  separator: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.xxl - 2,
  },

  // Quantity

  quantitySection: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "700",
  },

  quantitySubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: SPACING.xs,
  },

  quantitySelector: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md - 2,
    padding: SPACING.xs,
  },

  quantityButton: {
    width: 35,
    height: 35,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.cardAlt,
    borderRadius: RADIUS.sm,
  },

  quantityButtonText: {
    color: COLORS.accentText,
    fontSize: 22,
    fontWeight: "700",
  },

  disabledText: {
    color: "#c0c0c0",
  },

  quantityValue: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "700",
    minWidth: 38,
    textAlign: "center",
  },

  // Total

  totalContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: COLORS.card,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    marginTop: SPACING.xl,
  },

  totalLabel: {
    color: COLORS.sub,
    fontSize: 14,
    fontWeight: "600",
  },

  totalPrice: {
    color: COLORS.accentText,
    fontSize: 21,
    fontWeight: "800",
  },

  // Description

  descriptionSection: {
    gap: 10,
  },

  descriptionText: {
    color: COLORS.sub,
    fontSize: 14,
    lineHeight: 23,
  },

  // Features

  featuresContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: SPACING.md,
    marginTop: SPACING.lg - 1,
  },

  featureItem: {
    width: "48%",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },

  featureIcon: {
    fontSize: 22,
  },

  featureContent: {
    flex: 1,
  },

  featureTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
  },

  featureSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 3,
  },

  // Bottom Action Bar

  addCartButton: {
    flex: 1,
    backgroundColor: COLORS.accent,
    paddingVertical: SPACING.lg - 2,
    borderRadius: RADIUS.md - 1,
    alignItems: "center",
    justifyContent: "center",
  },

  addCartText: {
    color: COLORS.accentDark,
    fontWeight: "800",
    fontSize: 13,
  },

  buyNowButton: {
    flex: 1,
    backgroundColor: COLORS.success,
    paddingVertical: SPACING.lg - 2,
    borderRadius: RADIUS.md - 1,
    alignItems: "center",
    justifyContent: "center",
  },

  buyNowText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 13,
  },

  disabledButton: {
    opacity: 0.45,
  },

  // Error Screen

  errorTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: "800",
    marginTop: SPACING.lg - 1,
  },

  errorText: {
    color: COLORS.sub,
    textAlign: "center",
    marginTop: 9,
    lineHeight: 21,
  },

  primaryBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 30,
    paddingVertical: SPACING.md + 1,
    borderRadius: RADIUS.md - 2,
    marginTop: SPACING.xxl - 2,
  },

  primaryBtnText: {
    color: COLORS.accentDark,
    fontWeight: "800",
  },

  backToStore: {
    color: COLORS.accentText,
    marginTop: SPACING.xl,
    fontWeight: "600",
  },

  // Wishlist

  wishlistButton: {
    position: "absolute",
    top: SPACING.md,
    right: SPACING.md,
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    shadowColor: "#000000",
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    zIndex: 10,
  },

  mainImagePressable: {
    width: "100%",
    height: "100%",
  },

  // ===================================================
  // REVIEW SECTION
  // ===================================================

  reviewsSection: {
    gap: SPACING.lg,
  },

  reviewsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  reviewsSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
  },

  ratingSummaryCard: {
    flexDirection: "row",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.lg,
    alignItems: "center",
  },

  ratingSummaryLeft: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 95,
    gap: 7,
  },

  averageRating: {
    color: COLORS.text,
    fontSize: 39,
    fontWeight: "800",
  },

  starDisplay: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },

  totalRatingText: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: "center",
  },

  ratingDistribution: {
    flex: 1,
    gap: 8,
  },

  ratingDistributionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  distributionStar: {
    color: COLORS.sub,
    fontSize: 11,
    width: 27,
    fontWeight: "600",
  },

  distributionTrack: {
    flex: 1,
    height: 7,
    backgroundColor: COLORS.border,
    borderRadius: 10,
    overflow: "hidden",
  },

  distributionFill: {
    height: "100%",
    backgroundColor: "#F59E0B",
    borderRadius: 10,
  },

  distributionCount: {
    width: 19,
    color: COLORS.muted,
    fontSize: 10,
    textAlign: "right",
  },

  // Write Review

  writeReviewCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },

  writeReviewTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
  },

  writeReviewSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },

  writeReviewButton: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },

  writeReviewButtonDisabled: {
    backgroundColor: COLORS.muted,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },

  writeReviewButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 11,
  },

  myReviewActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  editReviewButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },

  editReviewText: {
    color: COLORS.accentText,
    fontSize: 11,
    fontWeight: "700",
  },

  deleteReviewButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: "#FEECEC",
    alignItems: "center",
    justifyContent: "center",
  },

  // Own Review Status

  reviewStatusCard: {
    backgroundColor: COLORS.cardAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 7,
  },

  reviewStatusPublished: {
    backgroundColor: COLORS.successBg,
  },

  reviewStatusRejected: {
    backgroundColor: "#FEECEC",
  },

  reviewStatusHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  reviewStatusTitle: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "800",
  },

  reviewStatusDescription: {
    color: COLORS.sub,
    fontSize: 11,
    lineHeight: 17,
  },

  // Customer Reviews

  customerReviewsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: SPACING.sm,
  },

  customerReviewsTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
  },

  customerReviewsCount: {
    color: COLORS.muted,
    fontSize: 11,
  },

  reviewsLoading: {
    alignItems: "center",
    paddingVertical: 25,
    gap: 10,
  },

  reviewsLoadingText: {
    color: COLORS.muted,
    fontSize: 12,
  },

  emptyReviews: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    padding: SPACING.xl,
  },

  emptyReviewIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyReviewsTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
    marginTop: SPACING.md,
  },

  emptyReviewsText: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 6,
  },

  reviewCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 10,
  },

  reviewCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  reviewAvatar: {
    width: 39,
    height: 39,
    borderRadius: 20,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },

  reviewAvatarText: {
    color: COLORS.accentText,
    fontWeight: "800",
    fontSize: 16,
  },

  reviewCustomerInfo: {
    flex: 1,
  },

  reviewCustomerName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },

  reviewDate: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 3,
  },

  verifiedPurchaseBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 20,
  },

  verifiedPurchaseText: {
    color: COLORS.accentText,
    fontSize: 9,
    fontWeight: "800",
  },

  reviewRatingLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  reviewRatingValue: {
    color: COLORS.sub,
    fontSize: 11,
    fontWeight: "700",
  },

  reviewTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },

  reviewComment: {
    color: COLORS.sub,
    fontSize: 12,
    lineHeight: 20,
  },

  showReviewsButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
  },

  showReviewsText: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "800",
  },

  // ===================================================
  // REVIEW MODAL
  // ===================================================

  reviewModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "flex-end",
  },

  reviewModalContainer: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    paddingHorizontal: SPACING.xl,
    paddingTop: 12,
    maxHeight: "90%",
  },

  reviewModalHandle: {
    width: 42,
    height: 5,
    borderRadius: 5,
    backgroundColor: COLORS.border,
    alignSelf: "center",
    marginBottom: SPACING.lg,
  },

  reviewModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.lg,
  },

  reviewModalTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "800",
  },

  reviewModalSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  reviewModalClose: {
    width: 38,
    height: 38,
    borderRadius: 20,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },

  reviewProductMini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.xl,
  },

  reviewProductImage: {
    width: 58,
    height: 58,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardAlt,
  },

  reviewProductImagePlaceholder: {
    width: 58,
    height: 58,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardAlt,
    alignItems: "center",
    justifyContent: "center",
  },

  reviewProductName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },

  reviewProductPrice: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 5,
  },

  reviewFormSection: {
    marginBottom: SPACING.xl,
  },

  reviewFormLabel: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 10,
  },

  optionalText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: "500",
  },

  ratingSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 13,
    paddingVertical: 8,
  },

  ratingSelectorButton: {
    padding: 3,
  },

  selectedRatingText: {
    color: "#D97706",
    textAlign: "center",
    fontWeight: "800",
    fontSize: 12,
    marginTop: 3,
  },

  reviewTitleInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 13,
  },

  reviewCommentInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 13,
    minHeight: 125,
    lineHeight: 21,
  },

  characterCount: {
    color: COLORS.muted,
    fontSize: 10,
    textAlign: "right",
    marginTop: 5,
  },

  reviewVerifiedNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: COLORS.successBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },

  reviewVerifiedNoticeText: {
    flex: 1,
    color: COLORS.accentText,
    fontSize: 11,
    lineHeight: 17,
  },

  submitReviewButton: {
    backgroundColor: COLORS.success,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingVertical: 15,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.lg,
  },

  submitReviewButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  // Fullscreen Viewer

  fullscreenContainer: {
    flex: 1,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },

  fullscreenImagePage: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000000",
  },

  fullscreenImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "#000000",
  },

  fullscreenCloseButton: {
    position: "absolute",
    top: 55,
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(236, 227, 227, 0.15)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 20,
  },

  fullscreenCounter: {
    position: "absolute",
    top: 58,
    right: 20,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    zIndex: 20,
  },

  fullscreenCounterText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
});
