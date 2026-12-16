// src/app/addresses.tsx

import { authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useAuth } from "@/context/AuthContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import {
  BriefcaseBusiness,
  Check,
  Home,
  MapPin,
  MapPinned,
  Pencil,
  Phone,
  Plus,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// ---------- Types ----------

type AddressType = "home" | "office" | "other";

interface Address {
  _id: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  village?: string;
  villageId?: string;
  tola?: string;
  houseIdentifier?: string;
  deliveryInstructions?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  addressType: AddressType;
  isDefault: boolean;
}

interface DeliveryVillage {
  id: string;
  name: string;
  deliveryCharge: number;
  minimumOrderAmount: number;
  freeDeliveryThreshold: number;
  estimatedDeliveryMin: number;
  estimatedDeliveryMax: number;
  deliveryDays: string[];
}

interface DeliveryCheckResponse {
  success: boolean;
  available: boolean;
  message?: string;
  area: {
    id: string;
    name: string;
    pincode: string;
    state: string;
    district: string;
  } | null;
  villages: DeliveryVillage[];
}

interface AddressForm {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  villageId: string;
  village: string;
  tola: string;
  houseIdentifier: string;
  deliveryInstructions: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  addressType: AddressType;
  isDefault: boolean;
}

const EMPTY_FORM: AddressForm = {
  fullName: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  villageId: "",
  village: "",
  tola: "",
  houseIdentifier: "",
  deliveryInstructions: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  country: "India",
  addressType: "home",
  isDefault: false,
};

// ---------- Helpers ----------

const getAddressIcon = (type: AddressType) => {
  switch (type) {
    case "home":
      return Home;
    case "office":
      return BriefcaseBusiness;
    default:
      return MapPinned;
  }
};

const getAddressLabel = (type: AddressType) => {
  switch (type) {
    case "home":
      return "Home";
    case "office":
      return "Office";
    default:
      return "Other";
  }
};

// ---------- Screen ----------

export default function AddressesScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [defaultLoadingId, setDefaultLoadingId] = useState<string | null>(null);

  const [deliveryVillages, setDeliveryVillages] = useState<DeliveryVillage[]>(
    [],
  );
  const [checkedPincode, setCheckedPincode] = useState("");
  const [checkingPincode, setCheckingPincode] = useState(false);
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [deliveryMessage, setDeliveryMessage] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [form, setForm] = useState<AddressForm>(EMPTY_FORM);

  const deliveryRequestId = useRef(0);

  // ---------- Fetch Addresses ----------

  const fetchAddresses = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const response = await authedFetch("/addresses");

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to fetch addresses");
      }

      const addressList: Address[] =
        data.addresses || data.data?.addresses || [];

      setAddresses(addressList);
    } catch (error) {
      console.error("Fetch addresses error:", error);

      Alert.alert(
        "Error",
        error instanceof Error
          ? error.message
          : "Unable to load your addresses.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    fetchAddresses();
  }, [user, fetchAddresses]);

  const checkDeliveryAvailability = useCallback(async (pincode: string) => {
    const requestId = ++deliveryRequestId.current;

    if (!/^[0-9]{6}$/.test(pincode)) {
      setDeliveryVillages([]);
      setCheckedPincode("");
      setDeliveryAvailable(false);
      setDeliveryMessage("");
      setCheckingPincode(false);
      return;
    }

    try {
      setCheckingPincode(true);
      setCheckedPincode("");
      setDeliveryVillages([]);
      setDeliveryAvailable(false);
      setDeliveryMessage("");

      const response = await authedFetch(`/delivery/check/${pincode}`);
      const data: DeliveryCheckResponse = await response.json();

      // Ignore an outdated response.
      if (requestId !== deliveryRequestId.current) return;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to check delivery availability",
        );
      }

      if (!data.available || !data.villages?.length) {
        setDeliveryVillages([]);
        setDeliveryAvailable(false);
        setCheckedPincode(pincode);
        setDeliveryMessage(
          data.message || "Delivery is not available in this PIN code yet.",
        );

        setForm((previous) => ({
          ...previous,
          villageId: "",
          village: "",
        }));

        return;
      }

      setDeliveryVillages(data.villages);
      setDeliveryAvailable(true);
      setCheckedPincode(pincode);

      setDeliveryMessage(
        `${data.villages.length} delivery village(s) available.`,
      );

      if (data.area) {
        setForm((previous) => ({
          ...previous,
          city: previous.city || data.area!.district,
          state: previous.state || data.area!.state,
        }));
      }

      setForm((previous) => {
        if (
          previous.villageId &&
          !data.villages.some((village) => village.id === previous.villageId)
        ) {
          return {
            ...previous,
            villageId: "",
            village: "",
          };
        }

        return previous;
      });
    } catch (error) {
      if (requestId !== deliveryRequestId.current) return;

      console.error("Delivery availability error:", error);

      setDeliveryVillages([]);
      setCheckedPincode("");
      setDeliveryAvailable(false);
      setDeliveryMessage(
        error instanceof Error
          ? error.message
          : "Unable to check delivery availability.",
      );

      setForm((previous) => ({
        ...previous,
        villageId: "",
        village: "",
      }));
    } finally {
      if (requestId === deliveryRequestId.current) {
        setCheckingPincode(false);
      }
    }
  }, []);

  useEffect(() => {
    // Invalidate any previous request when the PIN changes or modal closes.
    deliveryRequestId.current += 1;

    setCheckedPincode("");
    setDeliveryVillages([]);
    setDeliveryAvailable(false);
    setDeliveryMessage("");
    setCheckingPincode(false);

    if (!modalVisible || !/^[0-9]{6}$/.test(form.pincode)) {
      return;
    }

    const pincode = form.pincode;

    const timer = setTimeout(() => {
      checkDeliveryAvailability(pincode);
    }, 500);

    return () => {
      clearTimeout(timer);
    };
  }, [form.pincode, modalVisible, checkDeliveryAvailability]);

  // ---------- Form Helpers ----------

  const updateField = <K extends keyof AddressForm>(
    key: K,
    value: AddressForm[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const openAddModal = () => {
    setEditingAddress(null);

    setForm({
      ...EMPTY_FORM,
      fullName: user?.name || "",
      phone: user?.phone || "",
      isDefault: addresses.length === 0,
    });

    setModalVisible(true);
  };

  const openEditModal = (address: Address) => {
    setEditingAddress(address);

    setForm({
      fullName: address.fullName || "",
      phone: address.phone || "",
      addressLine1: address.addressLine1 || "",
      addressLine2: address.addressLine2 || "",
      landmark: address.landmark || "",
      city: address.city || "",
      state: address.state || "",
      pincode: address.pincode || "",
      country: address.country || "India",
      addressType: address.addressType || "home",
      isDefault: address.isDefault || false,
      villageId: address.villageId || "",
      village: address.village || "",
      tola: address.tola || "",
      houseIdentifier: address.houseIdentifier || "",
      deliveryInstructions: address.deliveryInstructions || "",
    });

    setModalVisible(true);
  };

  const closeModal = () => {
    if (saving) return;

    deliveryRequestId.current += 1;
    setModalVisible(false);
    setEditingAddress(null);
    setForm(EMPTY_FORM);
    setDeliveryVillages([]);
    setCheckedPincode("");
    setDeliveryAvailable(false);
    setDeliveryMessage("");
    setCheckingPincode(false);
  };

  // ---------- Validation ----------

  const validateForm = () => {
    if (!form.fullName.trim()) {
      Alert.alert("Required", "Please enter the recipient's name.");
      return false;
    }

    if (!/^[0-9]{10}$/.test(form.phone.trim())) {
      Alert.alert("Invalid Phone", "Enter a valid 10-digit mobile number.");
      return false;
    }

    if (!/^[0-9]{6}$/.test(form.pincode.trim())) {
      Alert.alert("Invalid Pincode", "Enter a valid 6-digit pincode.");
      return false;
    }

    if (
      !deliveryAvailable ||
      checkedPincode !== form.pincode ||
      !form.villageId
    ) {
      Alert.alert(
        "Select Village",
        "Please check your PIN code and select your delivery village.",
      );
      return false;
    }

    if (!form.city.trim() || !form.state.trim()) {
      Alert.alert("Required", "Please enter your district/city and state.");
      return false;
    }

    const hasAddressDetails = [
      form.addressLine1,
      form.addressLine2,
      form.tola,
      form.houseIdentifier,
      form.landmark,
      form.deliveryInstructions,
    ].some((value) => value.trim());

    if (!hasAddressDetails) {
      Alert.alert(
        "Required",
        "Please provide a house number, tola, area, landmark or delivery instruction.",
      );
      return false;
    }

    return true;
  };

  // ---------- Save Address ----------

  const handleSaveAddress = async () => {
    if (!validateForm()) return;

    try {
      setSaving(true);

      const selectedVillage = deliveryVillages.find(
        (village) => village.id === form.villageId,
      );

      const payload = {
        ...form,
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        addressLine1: form.addressLine1.trim(),
        addressLine2: form.addressLine2.trim(),
        villageId: form.villageId,
        village: selectedVillage?.name || form.village,
        tola: form.tola.trim(),
        houseIdentifier: form.houseIdentifier.trim(),
        deliveryInstructions: form.deliveryInstructions.trim(),
        landmark: form.landmark.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        country: form.country.trim(),
      };

      const isEditing = Boolean(editingAddress);

      const url = isEditing
        ? `/addresses/${editingAddress!._id}`
        : "/addresses";

      const response = await authedFetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to save address");
      }

      deliveryRequestId.current += 1;
      setModalVisible(false);
      setEditingAddress(null);
      setForm(EMPTY_FORM);

      await fetchAddresses(true);

      Alert.alert(
        "Success",
        isEditing
          ? "Your address has been updated successfully."
          : "Your new address has been saved successfully.",
      );
    } catch (error) {
      console.error("Save address error:", error);

      Alert.alert(
        "Save Failed",
        error instanceof Error ? error.message : "Unable to save your address.",
      );
    } finally {
      setSaving(false);
    }
  };

  // ---------- Delete Address ----------

  const handleDeleteAddress = (address: Address) => {
    Alert.alert(
      "Delete Address",
      "Are you sure you want to delete this address?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteAddress(address._id),
        },
      ],
    );
  };

  const deleteAddress = async (id: string) => {
    try {
      setDeletingId(id);

      const response = await authedFetch(`/addresses/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to delete address");
      }

      setAddresses((previous) =>
        previous.filter((address) => address._id !== id),
      );

      Alert.alert("Deleted", "Address deleted successfully.");
    } catch (error) {
      Alert.alert(
        "Delete Failed",
        error instanceof Error ? error.message : "Unable to delete address.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  // ---------- Set Default Address ----------

  const handleSetDefault = async (address: Address) => {
    if (address.isDefault) return;

    try {
      setDefaultLoadingId(address._id);

      // Confirm this route against your backend router.
      const response = await authedFetch(`/addresses/${address._id}/default`, {
        method: "PATCH",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to set default address");
      }

      await fetchAddresses(true);

      Alert.alert("Success", "Default address updated successfully.");
    } catch (error) {
      Alert.alert(
        "Update Failed",
        error instanceof Error
          ? error.message
          : "Unable to update default address.",
      );
    } finally {
      setDefaultLoadingId(null);
    }
  };

  // ---------- Login Check ----------

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScreenHeader title="My Addresses" showBack showCart={false} />

        <View style={styles.center}>
          <MapPin size={45} color={COLORS.muted} />

          <Text style={styles.emptyTitle}>Login Required</Text>

          <Text style={styles.emptySubtitle}>
            Please log in to manage your delivery addresses.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace("/login" as any)}
          >
            <Text style={styles.primaryButtonText}>Login</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Loading ----------

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScreenHeader title="My Addresses" showBack showCart={false} />

        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accent} />
          <Text style={styles.loadingText}>Loading your addresses...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Main UI ----------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: 50,
          },
        ]}
      >
        <ScreenHeader title="My Addresses" showBack showCart={true} />

        <View style={styles.body}>
          {/* Heading */}

          <View style={styles.heading}>
            <View style={styles.headingTextContainer}>
              <Text style={styles.headingTitle}>Delivery Addresses</Text>
              <Text style={styles.headingSubtitle}>
                Manage your saved delivery locations.
              </Text>
            </View>

            <View style={styles.countBadge}>
              <Text style={styles.countText}>{addresses.length}</Text>
            </View>
          </View>

          {/* Add Address Button */}

          <Pressable style={styles.addButton} onPress={openAddModal}>
            <View style={styles.addIcon}>
              <Plus size={20} color={COLORS.accentDark} />
            </View>

            <View style={styles.addButtonContent}>
              <Text style={styles.addButtonTitle}>Add New Address</Text>
              <Text style={styles.addButtonSubtitle}>
                Add a delivery location
              </Text>
            </View>

            <Text style={styles.addArrow}>›</Text>
          </Pressable>

          {/* Address List */}

          <View style={styles.listHeading}>
            <Text style={styles.sectionTitle}>Saved Addresses</Text>

            <Pressable
              onPress={() => fetchAddresses(true)}
              disabled={refreshing}
            >
              {refreshing ? (
                <ActivityIndicator size="small" color={COLORS.accent} />
              ) : (
                <Text style={styles.refreshText}>Refresh</Text>
              )}
            </Pressable>
          </View>

          {addresses.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <MapPin size={35} color={COLORS.accentText} />
              </View>

              <Text style={styles.emptyTitle}>No Addresses Yet</Text>

              <Text style={styles.emptySubtitle}>
                You haven't saved any delivery addresses. Add your first address
                to make checkout faster.
              </Text>

              <Pressable style={styles.emptyAddButton} onPress={openAddModal}>
                <Plus size={17} color={COLORS.accentDark} />
                <Text style={styles.emptyAddText}>Add Your First Address</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.addressList}>
              {addresses.map((address) => {
                const AddressIcon = getAddressIcon(address.addressType);

                return (
                  <View key={address._id} style={styles.addressCard}>
                    {/* Card Header */}

                    <View style={styles.cardHeader}>
                      <View style={styles.addressTypeRow}>
                        <View style={styles.addressTypeIcon}>
                          <AddressIcon size={19} color={COLORS.accentText} />
                        </View>

                        <Text style={styles.addressType}>
                          {getAddressLabel(address.addressType)}
                        </Text>
                      </View>

                      {address.isDefault && (
                        <View style={styles.defaultBadge}>
                          <Star
                            size={12}
                            color={COLORS.accentText}
                            fill={COLORS.accentText}
                          />
                          <Text style={styles.defaultBadgeText}>DEFAULT</Text>
                        </View>
                      )}
                    </View>

                    {/* Recipient */}

                    <View style={styles.recipientRow}>
                      <Text style={styles.recipientName}>
                        {address.fullName}
                      </Text>
                    </View>

                    <View style={styles.detailRow}>
                      <Phone size={14} color={COLORS.muted} />
                      <Text style={styles.detailText}>{address.phone}</Text>
                    </View>

                    {/* Full Address */}

                    <View style={styles.fullAddressRow}>
                      <MapPin size={15} color={COLORS.muted} />

                      <Text style={styles.fullAddress}>
                        {[
                          address.addressLine1,
                          address.addressLine2,
                          address.village,
                          address.tola,
                          address.houseIdentifier,
                          address.landmark,
                          address.city,
                          address.state,
                          address.pincode,
                          address.country,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </Text>
                    </View>

                    <View style={styles.cardDivider} />

                    {address.deliveryInstructions ? (
                      <Text style={styles.deliveryInstructionText}>
                        Delivery note: {address.deliveryInstructions}
                      </Text>
                    ) : null}

                    {/* Actions */}

                    <View style={styles.cardActions}>
                      {!address.isDefault ? (
                        <Pressable
                          style={styles.defaultAction}
                          onPress={() => handleSetDefault(address)}
                          disabled={defaultLoadingId === address._id}
                        >
                          {defaultLoadingId === address._id ? (
                            <ActivityIndicator
                              size="small"
                              color={COLORS.accentText}
                            />
                          ) : (
                            <>
                              <Star size={15} color={COLORS.accentText} />
                              <Text style={styles.defaultActionText}>
                                Set Default
                              </Text>
                            </>
                          )}
                        </Pressable>
                      ) : (
                        <View style={styles.defaultAction}>
                          <Check size={15} color={COLORS.accentText} />
                          <Text style={styles.defaultActionText}>
                            Default Address
                          </Text>
                        </View>
                      )}

                      <View style={styles.actionButtons}>
                        <Pressable
                          style={styles.editAction}
                          onPress={() => openEditModal(address)}
                        >
                          <Pencil size={15} color={COLORS.accentText} />
                          <Text style={styles.editActionText}>Edit</Text>
                        </Pressable>

                        <Pressable
                          style={styles.deleteAction}
                          onPress={() => handleDeleteAddress(address)}
                          disabled={deletingId === address._id}
                        >
                          {deletingId === address._id ? (
                            <ActivityIndicator
                              size="small"
                              color={COLORS.danger}
                            />
                          ) : (
                            <>
                              <Trash2 size={15} color={COLORS.danger} />
                              <Text style={styles.deleteActionText}>
                                Delete
                              </Text>
                            </>
                          )}
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Footer Information */}

          <View style={styles.infoBox}>
            <MapPin size={17} color={COLORS.accentText} />

            <Text style={styles.infoText}>
              Your saved addresses make ordering easier. Choose your default
              address for faster checkout.
            </Text>
          </View>

          <AppFooter />
        </View>
      </ScrollView>

      {/* ---------- Add / Edit Modal ---------- */}

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeModal}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            style={styles.modalKeyboard}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View style={styles.modalContainer}>
              {/* Modal Header */}

              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingAddress ? "Edit Address" : "Add New Address"}
                  </Text>

                  <Text style={styles.modalSubtitle}>
                    Enter your delivery details
                  </Text>
                </View>

                <Pressable
                  style={styles.closeButton}
                  onPress={closeModal}
                  disabled={saving}
                >
                  <X size={21} color={COLORS.text} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.modalScroll}
              >
                {/* Recipient Name */}

                <FormField
                  label="Full Name *"
                  value={form.fullName}
                  placeholder="Enter recipient name"
                  onChangeText={(value) => updateField("fullName", value)}
                  icon={<User size={17} color={COLORS.muted} />}
                />

                {/* Phone */}

                <FormField
                  label="Mobile Number *"
                  value={form.phone}
                  placeholder="10-digit mobile number"
                  keyboardType="phone-pad"
                  maxLength={10}
                  onChangeText={(value) =>
                    updateField(
                      "phone",
                      value.replace(/[^0-9]/g, "").slice(0, 10),
                    )
                  }
                  icon={<Phone size={17} color={COLORS.muted} />}
                />

                {/* Address Line 1 */}

                <FormField
                  label="House / Flat / Street"
                  value={form.addressLine1}
                  placeholder="House no., building, street"
                  onChangeText={(value) => updateField("addressLine1", value)}
                  multiline
                />

                {/* Address Line 2 */}

                <FormField
                  label="Area / Colony"
                  value={form.addressLine2}
                  placeholder="Area, colony (optional)"
                  onChangeText={(value) => updateField("addressLine2", value)}
                />

                {/* Landmark */}

                <FormField
                  label="Landmark"
                  value={form.landmark}
                  placeholder="Nearby landmark (optional)"
                  onChangeText={(value) => updateField("landmark", value)}
                />

                {/* City */}

                <FormField
                  label="District / City *"
                  value={form.city}
                  placeholder="Enter district or city"
                  onChangeText={(value) => updateField("city", value)}
                />

                <FormField
                  label="Tola / Mohalla"
                  value={form.tola}
                  placeholder="Enter tola or mohalla"
                  onChangeText={(value) => updateField("tola", value)}
                />

                <FormField
                  label="House / Family Identifier"
                  value={form.houseIdentifier}
                  placeholder="House number or family identifier"
                  onChangeText={(value) =>
                    updateField("houseIdentifier", value)
                  }
                />

                <FormField
                  label="Delivery Instructions"
                  value={form.deliveryInstructions}
                  placeholder="How can the delivery person find your home?"
                  onChangeText={(value) =>
                    updateField("deliveryInstructions", value)
                  }
                  multiline
                />

                {/* State */}

                <FormField
                  label="State *"
                  value={form.state}
                  placeholder="Enter state"
                  onChangeText={(value) => updateField("state", value)}
                />

                {/* Pincode */}

                <FormField
                  label="Pincode *"
                  value={form.pincode}
                  placeholder="6-digit pincode"
                  keyboardType="number-pad"
                  maxLength={6}
                  onChangeText={(value) =>
                    updateField(
                      "pincode",
                      value.replace(/[^0-9]/g, "").slice(0, 6),
                    )
                  }
                />

                {/* Delivery Village */}

                <View style={styles.fieldContainer}>
                  <Text style={styles.fieldLabel}>Delivery Village *</Text>

                  {!/^[0-9]{6}$/.test(form.pincode) ? (
                    <Text style={styles.deliveryHint}>
                      Enter your 6-digit PIN code to find available villages.
                    </Text>
                  ) : checkingPincode ? (
                    <View style={styles.deliveryStatus}>
                      <ActivityIndicator size="small" color={COLORS.accent} />
                      <Text style={styles.deliveryHint}>
                        Checking delivery availability...
                      </Text>
                    </View>
                  ) : deliveryVillages.length > 0 ? (
                    <>
                      <Text style={styles.deliverySuccess}>
                        {deliveryMessage}
                      </Text>

                      <View style={styles.villageList}>
                        {deliveryVillages.map((village) => {
                          const selected = form.villageId === village.id;

                          return (
                            <Pressable
                              key={village.id}
                              style={[
                                styles.villageOption,
                                selected && styles.villageOptionSelected,
                              ]}
                              onPress={() => {
                                setForm((previous) => ({
                                  ...previous,
                                  villageId: village.id,
                                  village: village.name,
                                }));
                              }}
                            >
                              <View style={styles.villageOptionContent}>
                                <MapPin
                                  size={17}
                                  color={
                                    selected ? COLORS.accentText : COLORS.muted
                                  }
                                />

                                <Text
                                  style={[
                                    styles.villageOptionText,
                                    selected &&
                                      styles.villageOptionTextSelected,
                                  ]}
                                >
                                  {village.name}
                                </Text>
                              </View>

                              {selected && (
                                <Check size={18} color={COLORS.accentText} />
                              )}
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  ) : (
                    <Text style={styles.deliveryError}>
                      {deliveryMessage || "No delivery villages available."}
                    </Text>
                  )}
                </View>

                {/* Country */}

                <FormField
                  label="Country"
                  value={form.country}
                  placeholder="Country"
                  onChangeText={(value) => updateField("country", value)}
                />

                {/* Address Type */}

                <Text style={styles.fieldLabel}>Address Type</Text>

                <View style={styles.typeSelector}>
                  {(["home", "office", "other"] as AddressType[]).map(
                    (type) => {
                      const Icon = getAddressIcon(type);
                      const selected = form.addressType === type;

                      return (
                        <Pressable
                          key={type}
                          style={[
                            styles.typeOption,
                            selected && styles.typeOptionSelected,
                          ]}
                          onPress={() => updateField("addressType", type)}
                        >
                          <Icon
                            size={17}
                            color={selected ? COLORS.accentText : COLORS.muted}
                          />

                          <Text
                            style={[
                              styles.typeOptionText,
                              selected && styles.typeOptionTextSelected,
                            ]}
                          >
                            {getAddressLabel(type)}
                          </Text>
                        </Pressable>
                      );
                    },
                  )}
                </View>

                {/* Default Checkbox */}

                <Pressable
                  style={styles.defaultCheckboxRow}
                  onPress={() => updateField("isDefault", !form.isDefault)}
                >
                  <View
                    style={[
                      styles.checkbox,
                      form.isDefault && styles.checkboxSelected,
                    ]}
                  >
                    {form.isDefault && (
                      <Check size={14} color="#FFFFFF" strokeWidth={3} />
                    )}
                  </View>

                  <View style={styles.defaultCheckboxContent}>
                    <Text style={styles.defaultCheckboxTitle}>
                      Set as default address
                    </Text>

                    <Text style={styles.defaultCheckboxSubtitle}>
                      Use this address automatically during checkout.
                    </Text>
                  </View>
                </Pressable>

                {/* Save Button */}

                <Pressable
                  style={[
                    styles.modalSaveButton,
                    saving && styles.disabledButton,
                  ]}
                  onPress={handleSaveAddress}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color={COLORS.accentDark} />
                  ) : (
                    <>
                      <Check size={18} color={COLORS.accentDark} />
                      <Text style={styles.modalSaveText}>
                        {editingAddress ? "Update Address" : "Save Address"}
                      </Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  style={styles.modalCancelButton}
                  onPress={closeModal}
                  disabled={saving}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ---------- Reusable Form Field ----------

interface FormFieldProps {
  label: string;
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "phone-pad" | "number-pad";
  maxLength?: number;
  multiline?: boolean;
  icon?: React.ReactNode;
}

function FormField({
  label,
  value,
  placeholder,
  onChangeText,
  keyboardType = "default",
  maxLength,
  multiline = false,
  icon,
}: FormFieldProps) {
  return (
    <View style={styles.fieldContainer}>
      <Text style={styles.fieldLabel}>{label}</Text>

      <View
        style={[styles.formInputWrapper, multiline && styles.multilineWrapper]}
      >
        {icon}

        <TextInput
          style={[styles.formInput, multiline && styles.multilineInput]}
          value={value}
          placeholder={placeholder}
          placeholderTextColor={COLORS.muted}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          maxLength={maxLength}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          autoCapitalize={keyboardType === "default" ? "words" : "none"}
        />
      </View>
    </View>
  );
}

// ---------- Styles ----------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  scrollContent: {
    paddingBottom: SPACING.xxl + 15,
  },

  body: {
    paddingHorizontal: SPACING.xl,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
  },

  loadingText: {
    color: COLORS.sub,
    fontSize: 13,
    marginTop: SPACING.md,
  },

  // Heading

  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: SPACING.xl,
    marginBottom: SPACING.lg,
  },

  headingTextContainer: {
    flex: 1,
  },

  headingTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: "800",
  },

  headingSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 5,
  },

  countBadge: {
    minWidth: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },

  countText: {
    color: COLORS.accentDark,
    fontSize: 13,
    fontWeight: "800",
  },

  // Add Button

  addButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },

  addIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },

  addButtonContent: {
    flex: 1,
    marginLeft: SPACING.md,
  },

  addButtonTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
  },

  addButtonSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  addArrow: {
    color: COLORS.muted,
    fontSize: 25,
  },

  // List

  listHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: SPACING.xxl,
    marginBottom: SPACING.md,
  },

  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "800",
  },

  refreshText: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: "700",
  },

  addressList: {
    gap: SPACING.md,
  },

  // Address Card

  addressCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  addressTypeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },

  addressTypeIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  addressType: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
  },

  defaultBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },

  defaultBadgeText: {
    color: COLORS.accentText,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
  },

  recipientRow: {
    marginTop: SPACING.lg,
  },

  recipientName: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "800",
  },

  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },

  detailText: {
    color: COLORS.sub,
    fontSize: 12,
    fontWeight: "600",
  },

  fullAddressRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },

  fullAddress: {
    flex: 1,
    color: COLORS.sub,
    fontSize: 12,
    lineHeight: 20,
  },

  cardDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.lg,
  },

  cardActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: SPACING.md,
  },

  defaultAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 32,
  },

  defaultActionText: {
    color: COLORS.accentText,
    fontSize: 11,
    fontWeight: "700",
  },

  actionButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },

  editAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 9,
    backgroundColor: COLORS.successBg,
    borderRadius: RADIUS.sm,
  },

  editActionText: {
    color: COLORS.accentText,
    fontSize: 11,
    fontWeight: "700",
  },

  deleteAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 9,
    backgroundColor: COLORS.errorBg,
    borderRadius: RADIUS.sm,
  },

  deleteActionText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: "700",
  },

  // Empty State

  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.xxl,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 38,
    backgroundColor: COLORS.successBg,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "800",
    marginTop: SPACING.lg,
  },

  emptySubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 19,
    marginTop: SPACING.sm,
  },

  emptyAddButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    marginTop: SPACING.xl,
  },

  emptyAddText: {
    color: COLORS.accentDark,
    fontSize: 12,
    fontWeight: "800",
  },

  primaryButton: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 35,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    marginTop: SPACING.xl,
  },

  primaryButtonText: {
    color: COLORS.accentDark,
    fontSize: 14,
    fontWeight: "800",
  },

  // Information

  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
    backgroundColor: COLORS.successBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    marginTop: SPACING.xl,
  },

  infoText: {
    flex: 1,
    color: COLORS.accentText,
    fontSize: 11,
    lineHeight: 18,
  },

  footerText: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1,
    textAlign: "center",
    marginTop: SPACING.xxl,
  },

  // Modal

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "flex-end",
  },

  modalKeyboard: {
    maxHeight: "94%",
    justifyContent: "flex-end",
  },

  modalContainer: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    paddingTop: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.lg,
    maxHeight: "100%",
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.lg,
  },

  modalTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "800",
  },

  modalSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },

  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
  },

  modalScroll: {
    paddingBottom: SPACING.xxl,
  },

  // Form

  fieldContainer: {
    marginBottom: SPACING.md,
  },

  fieldLabel: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: SPACING.sm,
  },

  formInputWrapper: {
    minHeight: 49,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
  },

  formInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
    paddingVertical: SPACING.md,
    marginLeft: 5,
  },

  multilineWrapper: {
    minHeight: 75,
    alignItems: "flex-start",
    paddingTop: 5,
  },

  multilineInput: {
    minHeight: 65,
    textAlignVertical: "top",
  },

  // Address Type

  typeSelector: {
    flexDirection: "row",
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },

  typeOption: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
  },

  typeOptionSelected: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.accent,
  },

  typeOptionText: {
    color: COLORS.sub,
    fontSize: 11,
    fontWeight: "600",
  },

  typeOptionTextSelected: {
    color: COLORS.accentText,
    fontWeight: "800",
  },

  // Default Checkbox

  defaultCheckboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: COLORS.muted,
    alignItems: "center",
    justifyContent: "center",
  },

  checkboxSelected: {
    backgroundColor: COLORS.accentText,
    borderColor: COLORS.accentText,
  },

  defaultCheckboxContent: {
    flex: 1,
  },

  defaultCheckboxTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
  },

  defaultCheckboxSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 3,
  },

  // Modal Buttons

  modalSaveButton: {
    minHeight: 51,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
  },

  modalSaveText: {
    color: COLORS.accentDark,
    fontSize: 14,
    fontWeight: "800",
  },

  modalCancelButton: {
    minHeight: 45,
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.sm,
  },

  modalCancelText: {
    color: COLORS.sub,
    fontSize: 13,
    fontWeight: "700",
  },

  disabledButton: {
    opacity: 0.6,
  },

  deliveryHint: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 5,
  },

  deliveryStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.md,
  },

  deliverySuccess: {
    color: COLORS.accentText,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: SPACING.sm,
  },

  deliveryError: {
    color: COLORS.danger,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 5,
  },

  villageList: {
    gap: SPACING.sm,
  },

  villageOption: {
    minHeight: 47,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
  },

  villageOptionSelected: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.accent,
  },

  villageOptionContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },

  villageOptionText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "600",
  },

  villageOptionTextSelected: {
    color: COLORS.accentText,
    fontWeight: "800",
  },

  deliveryInstructionText: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: SPACING.sm,
    marginLeft: 23,
  },
});
