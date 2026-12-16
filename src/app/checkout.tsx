// src/app/checkout.tsx

import { authedFetch } from "@/api/client";
import { useCart } from "@/context/CartContext";
import {
  BOTTOM_BAR_HEIGHT,
  COLORS,
  FONT,
  RADIUS,
  SPACING,
} from "@/theme/theme";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

// ---------- Configuration ----------

const PAYMENT_METHODS = [
  { id: "card", label: "Credit / Debit Card", icon: "💳" },
  { id: "upi", label: "UPI", icon: "📱" },
  { id: "cod", label: "Cash on Delivery", icon: "💵" },
] as const;

type PaymentMethod = (typeof PAYMENT_METHODS)[number]["id"];

// ---------- Address Type ----------

type SavedAddress = {
  _id: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  villageId: string;
  village: string;
  tola: string;
  houseIdentifier: string;
  deliveryInstructions: string;
  country: string;
  addressType: string;
  isDefault: boolean;
};

// ---------- Address Normalizer ----------

const normalizeAddress = (item: any): SavedAddress => ({
  _id: String(item._id ?? item.id ?? ""),
  fullName: item.fullName ?? item.name ?? "",
  phone: item.phone ?? "",
  addressLine1: item.addressLine1 ?? item.address ?? "",
  addressLine2: item.addressLine2 ?? "",
  landmark: item.landmark ?? "",
  city: item.city ?? "",
  district: item.district ?? "",
  state: item.state ?? "",
  pincode: String(item.pincode ?? item.zip ?? ""),

  villageId: String(item.villageId?._id ?? item.villageId ?? ""),
  village: item.village ?? "",
  tola: item.tola ?? "",
  houseIdentifier: item.houseIdentifier ?? "",
  deliveryInstructions: item.deliveryInstructions ?? "",
  country: item.country ?? "India",

  addressType: item.addressType ?? item.type ?? "Home",
  isDefault: Boolean(item.isDefault),
});

// ---------- Screen ----------

export default function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const { items, subtotal, clearCart } = useCart();

  // ---------- Saved Addresses ----------

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  // ---------- Shipping Address ----------

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [phone, setPhone] = useState("");

  const [villageId, setVillageId] = useState("");
  const [villageName, setVillageName] = useState("");
  const [tola, setTola] = useState("");
  const [houseIdentifier, setHouseIdentifier] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [country, setCountry] = useState("India");

  const [deliveryChargeSetting, setDeliveryChargeSetting] = useState<
    number | null
  >(null);
  const [minimumOrderAmount, setMinimumOrderAmount] = useState<number | null>(
    null,
  );
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState<
    number | null
  >(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState("");

  const [refreshing, setRefreshing] = useState(false);

  // ---------- Payment ----------

  const [payment, setPayment] = useState<PaymentMethod>("cod");

  // Card fields
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");

  // UPI field
  const [upiId, setUpiId] = useState("");

  // ---------- Submission ----------
  const [placing, setPlacing] = useState(false);

  const addressFetchRef = useRef(0);

  // ---------- Shipping & Totals ----------

  const deliverySettingsLoaded =
    deliveryChargeSetting !== null &&
    minimumOrderAmount !== null &&
    freeDeliveryThreshold !== null;

  const deliverySettingsReady =
    deliverySettingsLoaded && !checkingDelivery && !deliveryError;

  const shipping = deliverySettingsReady
    ? subtotal >= freeDeliveryThreshold!
      ? 0
      : deliveryChargeSetting!
    : 0;

  const total = subtotal + shipping;

  const amountToFreeShipping = deliverySettingsReady
    ? Math.max(0, freeDeliveryThreshold! - subtotal)
    : 0;

  const hasFreeShipping =
    deliverySettingsReady &&
    items.length > 0 &&
    subtotal >= freeDeliveryThreshold!;

  // ---------- Select Saved Address ----------

  const deliveryCheckRef = useRef(0);

  const selectAddress = useCallback(async (item: SavedAddress) => {
    const requestId = ++deliveryCheckRef.current;
    setSelectedAddressId(item._id);

    setName(item.fullName);
    setPhone(item.phone);
    setAddress(item.addressLine1);
    setAddressLine2(item.addressLine2);
    setLandmark(item.landmark);
    setCity(item.city);
    setState(item.state);
    setZip(item.pincode);

    setVillageId(item.villageId);
    setVillageName(item.village);
    setTola(item.tola);
    setHouseIdentifier(item.houseIdentifier);
    setDeliveryInstructions(item.deliveryInstructions);
    setCountry(item.country || "India");

    setDeliveryError("");
    setCheckingDelivery(true);
    setDeliveryChargeSetting(null);
    setMinimumOrderAmount(null);
    setFreeDeliveryThreshold(null);

    if (!item.villageId || !item.pincode) {
      setDeliveryError(
        "This address does not have a valid delivery village. Please edit the address.",
      );
      setCheckingDelivery(false);
      return;
    }

    try {
      setCheckingDelivery(true);

      const res = await authedFetch(`/delivery/check/${item.pincode}`);
      const data = await res.json().catch(() => ({}));
      if (requestId !== deliveryCheckRef.current) return;

      if (!res.ok || !data.success || !data.available) {
        throw new Error(
          data.message || "Delivery is unavailable for this PIN code.",
        );
      }

      const selectedVillage = (data.villages ?? []).find(
        (village: any) => String(village.id ?? village._id) === item.villageId,
      );

      if (!selectedVillage) {
        throw new Error(
          "This village is not currently available for delivery. Please edit your address.",
        );
      }

      setVillageName(selectedVillage.name);

      const effectiveDeliveryCharge =
        selectedVillage.deliveryCharge ?? data.area?.deliveryCharge;

      const effectiveMinimumOrder =
        selectedVillage.minimumOrderAmount ?? data.area?.minimumOrderAmount;

      const effectiveFreeThreshold =
        selectedVillage.freeDeliveryThreshold ??
        data.area?.freeDeliveryThreshold;

      const settings = [
        effectiveDeliveryCharge,
        effectiveMinimumOrder,
        effectiveFreeThreshold,
      ];

      if (
        settings.some(
          (value) =>
            value === null ||
            value === undefined ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0,
        )
      ) {
        throw new Error(
          "Delivery settings are missing or invalid for this village. Please contact support.",
        );
      }

      setDeliveryChargeSetting(Number(effectiveDeliveryCharge));
      setMinimumOrderAmount(Number(effectiveMinimumOrder));
      setFreeDeliveryThreshold(Number(effectiveFreeThreshold));
    } catch (error) {
      if (requestId === deliveryCheckRef.current) {
        setDeliveryError(
          error instanceof Error
            ? error.message
            : "Unable to verify delivery availability.",
        );
      }
    } finally {
      if (requestId === deliveryCheckRef.current) {
        setCheckingDelivery(false);
      }
    }
  }, []);

  // ---------- Fetch Saved Addresses ----------

  // ---------- Fetch Saved Addresses ----------

  const fetchAddresses = useCallback(
    async (isPullRefresh = false) => {
      const requestId = ++addressFetchRef.current;

      try {
        if (isPullRefresh) {
          setRefreshing(true);
        } else {
          setLoadingAddresses(true);
        }

        const res = await authedFetch("/addresses");
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || "Unable to load saved addresses");
        }

        const addressList = Array.isArray(data)
          ? data
          : Array.isArray(data.addresses)
            ? data.addresses
            : Array.isArray(data.data?.addresses)
              ? data.data.addresses
              : Array.isArray(data.data)
                ? data.data
                : [];

        const normalized: SavedAddress[] = addressList
          .map(normalizeAddress)
          .filter((item: SavedAddress) => item._id);

        // Ignore outdated requests.
        if (requestId !== addressFetchRef.current) return;

        setSavedAddresses(normalized);

        // Preserve the currently selected address if it still exists.
        const currentAddress = normalized.find(
          (item) => item._id === selectedAddressId,
        );

        // Otherwise select the default address or first available address.
        const addressToSelect =
          currentAddress ??
          normalized.find((item) => item.isDefault) ??
          normalized[0];

        if (addressToSelect) {
          selectAddress(addressToSelect);
        } else {
          // No saved addresses remain.
          deliveryCheckRef.current += 1;

          setSelectedAddressId(null);
          setDeliveryChargeSetting(null);
          setMinimumOrderAmount(null);
          setFreeDeliveryThreshold(null);
          setDeliveryError("");
          setCheckingDelivery(false);
        }
      } catch (error) {
        if (requestId !== addressFetchRef.current) return;

        console.log("Address loading error:", error);

        Alert.alert(
          isPullRefresh ? "Refresh failed" : "Address loading failed",
          error instanceof Error
            ? error.message
            : "Unable to load saved addresses",
        );
      } finally {
        if (requestId === addressFetchRef.current) {
          setLoadingAddresses(false);
          setRefreshing(false);
        }
      }
    },
    [selectedAddressId, selectAddress],
  );

  // Initial address loading.
  useEffect(() => {
    void fetchAddresses();

    return () => {
      addressFetchRef.current += 1;
      deliveryCheckRef.current += 1;
    };
  }, [fetchAddresses]);

  // ---------- Validation ----------

  const validate = (): string | null => {
    if (items.length === 0) return "Your cart is empty";

    if (name.trim().length < 2) {
      return "Enter your full name";
    }

    if (!/^\d{10}$/.test(phone.trim())) {
      return "Enter a valid 10-digit phone number";
    }

    if (
      !address.trim() &&
      !addressLine2.trim() &&
      !tola.trim() &&
      !houseIdentifier.trim() &&
      !landmark.trim() &&
      !deliveryInstructions.trim()
    ) {
      return "Enter at least one house number, tola, landmark or address detail";
    }

    if (!villageId) {
      return "Please select a valid delivery village";
    }

    if (deliveryError) {
      return deliveryError;
    }

    if (checkingDelivery) {
      return "Please wait while we verify delivery availability";
    }

    if (
      deliveryChargeSetting === null ||
      minimumOrderAmount === null ||
      freeDeliveryThreshold === null
    ) {
      return "Please select a delivery address and verify delivery settings";
    }

    if (subtotal < minimumOrderAmount) {
      return `Minimum order amount for this village is ₹${minimumOrderAmount}`;
    }

    if (city.trim().length < 2) {
      return "Enter your city";
    }

    if (state.trim().length < 2) {
      return "Enter your state";
    }

    if (!/^\d{6}$/.test(zip.trim())) {
      return "Enter a valid 6-digit PIN code";
    }

    if (payment === "card") {
      if (cardNumber.replace(/\s/g, "").length !== 16) {
        return "Enter a valid 16-digit card number";
      }

      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        return "Enter card expiry as MM/YY";
      }

      if (!/^\d{3,4}$/.test(cardCvv)) {
        return "Enter a valid CVV";
      }
    }

    if (payment === "upi") {
      if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(upiId.trim())) {
        return "Enter a valid UPI ID (e.g. name@bank)";
      }
    }

    return null;
  };

  // ---------- Formatting Helpers ----------

  const formatCardNumber = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 16);
    return digits.replace(/(.{4})/g, "$1 ").trim();
  };

  const formatExpiry = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);

    if (digits.length <= 2) return digits;

    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  };

  // ---------- Place Order ----------

  const handlePlaceOrder = async () => {
    const validationError = validate();

    if (validationError) {
      Alert.alert("Missing info", validationError);
      return;
    }

    try {
      setPlacing(true);

      const res = await authedFetch("/orders", {
        method: "POST",
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),

          shippingAddress: {
            fullName: name.trim(),
            phone: phone.trim(),

            addressLine1: address.trim(),
            addressLine2: addressLine2.trim(),

            villageId,
            village: villageName,
            tola: tola.trim(),
            houseIdentifier: houseIdentifier.trim(),
            deliveryInstructions: deliveryInstructions.trim(),

            landmark: landmark.trim(),
            city: city.trim(),
            state: state.trim(),
            pincode: zip.trim(),
            country,
          },

          paymentMethod: payment,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.message ||
            (res.status === 401
              ? "Please log in again"
              : "Unable to place order"),
        );
      }

      clearCart();

      router.replace({
        pathname: "/order/success",
        params: {
          orderId: data?.order?._id ?? data?._id ?? "",
        },
      } as any);
    } catch (err) {
      Alert.alert(
        "Order failed",
        err instanceof Error ? err.message : "Please try again",
      );
    } finally {
      setPlacing(false);
    }
  };

  // ---------- Empty Cart Guard ----------

  if (items.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}>
          <Text style={{ fontSize: 65 }}>🛒</Text>

          <Text style={styles.emptyTitle}>{t("nothingToCheckout")}</Text>

          <Text style={styles.emptyText}>{t("addItemsBeforeCheckout")}</Text>

          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.replace("/(tabs)" as any)}
          >
            <Text style={styles.primaryBtnText}>{t("browseProducts")}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Main UI ----------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: SPACING.xl,
          paddingTop: SPACING.sm,
          paddingBottom: SPACING.xl,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchAddresses(true)}
            colors={[COLORS.accent]}
            tintColor={COLORS.accent}
          />
        }
      >
        {/* ---------- Header ---------- */}

        <View style={styles.headerContainer}>
          <View>
            <Text style={styles.header}>{t("cartCheckout")}</Text>

            <Text style={styles.headerSubtitle}>
              {items.length} {items.length === 1 ? t("item") : t("items")}
            </Text>
          </View>

          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Text style={styles.backBtnText}>← {t("back")}</Text>
          </Pressable>
        </View>

        {/* ---------- Free Shipping Message ---------- */}

        {/* ---------- Free Shipping Message ---------- */}

        <View
          style={[
            styles.shippingBanner,
            hasFreeShipping && styles.shippingBannerUnlocked,
          ]}
        >
          <Text style={styles.shippingBannerIcon}>
            {!deliverySettingsReady ? "⏳" : hasFreeShipping ? "🎉" : "🚚"}
          </Text>

          <View style={styles.shippingBannerContent}>
            <Text style={styles.shippingBannerTitle}>
              {!deliverySettingsReady
                ? "Checking delivery settings..."
                : hasFreeShipping
                  ? t("freeShippingUnlocked")
                  : `${t("add")} ₹${amountToFreeShipping.toLocaleString("en-IN")} ${t("more")}`}
            </Text>

            <Text style={styles.shippingBannerSubtitle}>
              {!deliverySettingsReady
                ? "Select a valid delivery address to see shipping charges."
                : hasFreeShipping
                  ? t("orderQualifiesFreeDelivery")
                  : `₹${freeDeliveryThreshold!.toLocaleString("en-IN")} ${t("orMoreToGetFreeDelivery")}`}
            </Text>
          </View>
        </View>

        {/* ---------- Shipping Address ---------- */}

        <Text style={styles.sectionTitle}>{t("shippingAddress")}</Text>

        {loadingAddresses ? (
          <View style={styles.addressLoading}>
            <ActivityIndicator color={COLORS.accent} />

            <Text style={styles.addressLoadingText}>
              {t("loadingSavedAddresses")}
            </Text>
          </View>
        ) : null}

        {/* Saved Address Cards */}

        {!loadingAddresses && savedAddresses.length > 0 ? (
          <>
            <Text style={styles.addressSubtitle}>
              {t("selectSavedDeliveryAddress")}
            </Text>

            {savedAddresses.map((item) => {
              const selected = selectedAddressId === item._id;

              const addressParts = [
                item.addressLine1,
                item.addressLine2,
                item.village,
                item.tola,
                item.houseIdentifier,
                item.landmark,
                item.city,
                item.district && item.district !== item.city
                  ? item.district
                  : "",
                item.state,
                item.pincode,
              ].filter(Boolean);

              return (
                <Pressable
                  key={item._id}
                  onPress={() => selectAddress(item)}
                  style={[
                    styles.addressCard,
                    selected && styles.addressCardSelected,
                  ]}
                >
                  <View style={styles.addressCardTop}>
                    <View style={styles.addressTypeRow}>
                      <Text style={styles.addressType}>{item.addressType}</Text>

                      {item.isDefault ? (
                        <Text style={styles.defaultBadge}>
                          {t("default").toUpperCase()}
                        </Text>
                      ) : null}
                    </View>

                    <View
                      style={[
                        styles.addressRadio,
                        selected && styles.addressRadioSelected,
                      ]}
                    >
                      {selected ? (
                        <View style={styles.addressRadioInner} />
                      ) : null}
                    </View>
                  </View>

                  <Text style={styles.addressName}>{item.fullName}</Text>

                  <Text style={styles.addressPhone}>{item.phone}</Text>

                  <Text style={styles.addressDetails}>
                    {addressParts.join(", ")}
                  </Text>

                  {selected ? (
                    <Text style={styles.selectedAddressText}>
                      ✓ {t("selectedForDelivery")}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}

            <Pressable
              style={styles.differentAddressBtn}
              onPress={() => router.push("/addresses" as any)}
            >
              <Text style={styles.differentAddressText}>
                + Manage Delivery Addresses
              </Text>
            </Pressable>
          </>
        ) : null}

        {/* No Saved Address */}

        {!loadingAddresses && savedAddresses.length === 0 ? (
          <View style={styles.noAddressContainer}>
            <Text style={styles.noAddressText}>{t("noSavedAddresses")}</Text>

            <Pressable
              style={styles.addAddressBtn}
              onPress={() => router.push("/addresses" as any)}
            >
              <Text style={styles.addAddressBtnText}>
                + Add Delivery Address
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* ---------- Payment Method ---------- */}

        <Text style={styles.sectionTitle}>{t("paymentMethod")}</Text>

        {PAYMENT_METHODS.map((method) => (
          <Pressable
            key={method.id}
            style={[
              styles.paymentRow,
              payment === method.id && styles.paymentRowActive,
            ]}
            onPress={() => setPayment(method.id)}
          >
            <Text style={{ fontSize: 20 }}>{method.icon}</Text>

            <Text style={styles.paymentLabel}>{method.label}</Text>

            <View
              style={[
                styles.radio,
                payment === method.id && styles.radioActive,
              ]}
            >
              {payment === method.id ? (
                <View style={styles.radioInner} />
              ) : null}
            </View>
          </Pressable>
        ))}

        {/* ---------- Card Fields ---------- */}

        {payment === "card" ? (
          <View style={styles.inlineFields}>
            <TextInput
              style={styles.input}
              placeholder="Card number"
              placeholderTextColor={COLORS.muted}
              value={cardNumber}
              onChangeText={(text) => setCardNumber(formatCardNumber(text))}
              keyboardType="number-pad"
              maxLength={19}
            />

            <View style={styles.rowTwo}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="MM/YY"
                placeholderTextColor={COLORS.muted}
                value={cardExpiry}
                onChangeText={(text) => setCardExpiry(formatExpiry(text))}
                keyboardType="number-pad"
                maxLength={5}
              />

              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="CVV"
                placeholderTextColor={COLORS.muted}
                value={cardCvv}
                onChangeText={(text) =>
                  setCardCvv(text.replace(/\D/g, "").slice(0, 4))
                }
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry
              />
            </View>
          </View>
        ) : null}

        {/* ---------- UPI Field ---------- */}

        {payment === "upi" ? (
          <View style={styles.inlineFields}>
            <TextInput
              style={styles.input}
              placeholder="UPI ID (e.g. name@bank)"
              placeholderTextColor={COLORS.muted}
              value={upiId}
              onChangeText={setUpiId}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>
        ) : null}

        {/* ---------- Order Summary ---------- */}

        <Text style={styles.sectionTitle}>{t("orderSummary")}</Text>

        <View style={styles.summaryCard}>
          {items.map((item) => (
            <View key={item._id ?? item.productId} style={styles.itemRow}>
              <Text style={styles.itemName} numberOfLines={1}>
                {item.name}
              </Text>

              <Text style={styles.itemQty}>× {item.quantity}</Text>

              <Text style={styles.itemTotal}>
                ₹
                {(
                  (typeof item.price === "number" ? item.price : 0) *
                  item.quantity
                ).toLocaleString("en-IN")}
              </Text>
            </View>
          ))}

          <View style={styles.divider} />

          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t("cartSubtotal")}</Text>

            <Text style={styles.rowValue}>
              ₹{subtotal.toLocaleString("en-IN")}
            </Text>
          </View>

          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t("cartShipping")}</Text>

            <Text
              style={[
                styles.rowValue,
                deliverySettingsReady &&
                  shipping === 0 &&
                  styles.freeShippingValue,
              ]}
            >
              {!deliverySettingsReady
                ? "—"
                : shipping === 0
                  ? "FREE"
                  : `₹${shipping.toFixed(2)}`}
            </Text>
          </View>

          <View style={[styles.row, { marginTop: SPACING.sm }]}>
            <Text style={styles.totalLabel}>{t("total")}</Text>

            <Text style={styles.totalValue}>
              ₹
              {total.toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* ---------- Place Order Button ---------- */}

      <View
        style={[
          styles.bottomBar,
          { paddingBottom: SPACING.md + insets.bottom },
        ]}
      >
        <Pressable
          style={[
            styles.placeBtn,
            (placing || !deliverySettingsReady || !selectedAddressId) &&
              styles.disabledBtn,
          ]}
          disabled={placing || !deliverySettingsReady || !selectedAddressId}
          onPress={handlePlaceOrder}
        >
          {placing ? (
            <ActivityIndicator color={COLORS.accentDark} />
          ) : (
            <Text style={styles.placeBtnText}>
              Place Order · ₹
              {total.toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </Text>
          )}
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
    padding: SPACING.xxl,
  },

  emptyTitle: {
    color: COLORS.text,
    ...FONT.h2,
    marginTop: SPACING.lg,
  },

  emptyText: {
    color: COLORS.sub,
    ...FONT.small,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xl,
    textAlign: "center",
  },

  primaryBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.xxl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
  },

  primaryBtnText: {
    color: COLORS.accentDark,
    ...FONT.h3,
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

  backBtn: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },

  backBtnText: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "700",
  },

  // ---------- Free Shipping Banner ----------

  shippingBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.sm,
    gap: SPACING.md,
  },

  shippingBannerUnlocked: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.accent,
  },

  shippingBannerIcon: {
    fontSize: 26,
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
    ...FONT.small,
    marginTop: SPACING.xs,
    lineHeight: 18,
  },

  // ---------- Sections ----------

  sectionTitle: {
    color: COLORS.text,
    ...FONT.h3,
    marginTop: SPACING.xl,
    marginBottom: SPACING.md,
  },

  // ---------- Input Fields ----------

  input: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    color: COLORS.text,
    ...FONT.body,
    marginBottom: SPACING.md,
  },

  rowTwo: {
    flexDirection: "row",
    gap: SPACING.md,
  },

  inlineFields: {
    marginTop: SPACING.sm,
  },

  // ---------- Saved Addresses ----------

  addressLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.lg,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },

  addressLoadingText: {
    color: COLORS.sub,
    ...FONT.small,
  },

  addressSubtitle: {
    color: COLORS.sub,
    ...FONT.small,
    marginBottom: SPACING.md,
  },

  addressCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },

  addressCardSelected: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.successBg,
  },

  addressCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.md,
  },

  addressTypeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },

  addressType: {
    color: COLORS.text,
    ...FONT.h3,
  },

  defaultBadge: {
    color: COLORS.accentText,
    backgroundColor: COLORS.successBg,
    fontSize: 10,
    fontWeight: "800",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },

  addressRadio: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.muted,
    alignItems: "center",
    justifyContent: "center",
  },

  addressRadioSelected: {
    borderColor: COLORS.accent,
  },

  addressRadioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.accent,
  },

  addressName: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "800",
    marginBottom: 3,
  },

  addressPhone: {
    color: COLORS.sub,
    ...FONT.small,
    marginBottom: SPACING.sm,
  },

  addressDetails: {
    color: COLORS.sub,
    ...FONT.small,
    lineHeight: 21,
  },

  selectedAddressText: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "800",
    marginTop: SPACING.md,
  },

  differentAddressBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SPACING.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: COLORS.accent,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },

  differentAddressText: {
    color: COLORS.accentText,
    ...FONT.body,
    fontWeight: "700",
  },

  noAddressText: {
    color: COLORS.sub,
    ...FONT.small,
    marginBottom: SPACING.md,
  },

  noAddressContainer: {
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
  },

  addAddressBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SPACING.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: COLORS.accent,
    borderRadius: RADIUS.md,
  },

  addAddressBtnText: {
    color: COLORS.accentText,
    ...FONT.body,
    fontWeight: "700",
  },

  // ---------- Payment Rows ----------

  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    marginBottom: SPACING.sm,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },

  paymentRowActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.successBg,
  },

  paymentLabel: {
    flex: 1,
    color: COLORS.text,
    ...FONT.body,
  },

  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.muted,
    alignItems: "center",
    justifyContent: "center",
  },

  radioActive: {
    borderColor: COLORS.accent,
  },

  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.accent,
  },

  // ---------- Order Summary ----------

  summaryCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },

  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.sm,
  },

  itemName: {
    flex: 1,
    color: COLORS.text,
    ...FONT.body,
  },

  itemQty: {
    color: COLORS.sub,
    ...FONT.small,
    marginHorizontal: SPACING.sm,
  },

  itemTotal: {
    color: COLORS.text,
    ...FONT.body,
    fontWeight: "600",
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.md,
  },

  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: SPACING.xs,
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

  freeShippingValue: {
    color: COLORS.accentText,
    fontWeight: "800",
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

  // ---------- Bottom Bar ----------

  bottomBar: {
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    minHeight: BOTTOM_BAR_HEIGHT,
    justifyContent: "center",
  },

  placeBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },

  placeBtnText: {
    color: COLORS.accentDark,
    ...FONT.h3,
  },

  disabledBtn: {
    opacity: 0.6,
  },
});
