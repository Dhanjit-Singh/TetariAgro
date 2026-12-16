import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useToast } from "@/context/ToastContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

// ---------- Types ----------

type PaymentMethod = "cod" | "upi" | "card";

interface PaymentOption {
  id: PaymentMethod;
  title: string;
  subtitle: string;
  icon: string;
  description: string;
}

// ---------- Payment Options ----------

const PAYMENT_OPTIONS: PaymentOption[] = [
  {
    id: "cod",
    title: "Cash on Delivery",
    subtitle: "Pay when your order arrives",
    icon: "💵",
    description:
      "Pay directly to the delivery partner when your order reaches you.",
  },
  {
    id: "upi",
    title: "UPI Payments",
    subtitle: "Google Pay, PhonePe, Paytm and more",
    icon: "📱",
    description:
      "Pay securely using your preferred UPI application during checkout.",
  },
  {
    id: "card",
    title: "Debit / Credit Card",
    subtitle: "Visa, Mastercard and other supported cards",
    icon: "💳",
    description: "Use a supported debit or credit card at checkout.",
  },
];

// ---------- Screen ----------

export default function PaymentMethodsScreen() {
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>("cod");

  const [refreshing, setRefreshing] = useState(false);

  // ---------- Pull to Refresh ----------

  const handleRefresh = async () => {
    if (refreshing) return;

    setRefreshing(true);

    try {
      // Payment options are currently configured locally.
      // Connect this refresh to the backend when payment
      // configuration is available.
      await Promise.resolve();

      showToast("Payment options refreshed!", "success");
    } catch (error) {
      console.error("Payment refresh error:", error);
      showToast("Unable to refresh payment options.", "error");
    } finally {
      setRefreshing(false);
    }
  };

  // ---------- Select Payment Method ----------

  const handleSelect = (method: PaymentMethod) => {
    setSelectedMethod(method);

    const selected = PAYMENT_OPTIONS.find((item) => item.id === method);

    showToast(`${selected?.title} selected`, "success");
  };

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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={["#15803d"]}
            tintColor="#15803d"
            progressBackgroundColor="#ffffff"
          />
        }
      >
        <ScreenHeader title="Payment Methods" showCart={true} />

        <View style={styles.body}>
          {/* Introduction */}

          <View style={styles.intro}>
            <View style={styles.introIcon}>
              <Text style={styles.introEmoji}>💳</Text>
            </View>

            <Text style={styles.heading}>Choose how you pay</Text>

            <Text style={styles.introSubtitle}>
              Select your preferred payment option for your TetariSTORE orders.
            </Text>
          </View>

          {/* Payment Methods */}

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Available Payment Options</Text>

            <Text style={styles.sectionSubtitle}>Select a payment method</Text>
          </View>

          <View style={styles.optionsContainer}>
            {PAYMENT_OPTIONS.map((item, index) => {
              const isSelected = selectedMethod === item.id;

              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleSelect(item.id)}
                  style={[
                    styles.optionCard,
                    isSelected && styles.optionSelected,
                    index === PAYMENT_OPTIONS.length - 1 && styles.lastOption,
                  ]}
                >
                  <View style={styles.optionTop}>
                    <View style={styles.optionIcon}>
                      <Text style={styles.optionEmoji}>{item.icon}</Text>
                    </View>

                    <View style={styles.optionInfo}>
                      <Text style={styles.optionTitle}>{item.title}</Text>

                      <Text style={styles.optionSubtitle}>{item.subtitle}</Text>
                    </View>

                    <View
                      style={[
                        styles.radioOuter,
                        isSelected && styles.radioOuterSelected,
                      ]}
                    >
                      {isSelected && <View style={styles.radioInner} />}
                    </View>
                  </View>

                  <Text style={styles.description}>{item.description}</Text>

                  {isSelected && (
                    <View style={styles.selectedBadge}>
                      <Text style={styles.selectedBadgeText}>✓ Selected</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Security Information */}

          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>🔒 Safe & Secure Payments</Text>

            <Text style={styles.infoText}>
              Your payment details are handled through the supported payment
              process. TetariSTORE does not ask you to share your UPI PIN or
              card PIN with anyone.
            </Text>
          </View>

          {/* Important Note */}

          <View style={styles.noteCard}>
            <Text style={styles.noteTitle}>Important</Text>

            <Text style={styles.noteText}>
              Your selection on this screen is temporary. Choose your actual
              payment method during checkout. UPI and card payments require the
              corresponding payment gateway to be configured.
            </Text>
          </View>

          {/* Footer */}
          <AppFooter />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------- Styles ----------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  scrollContent: {
    flexGrow: 1,
  },

  body: {
    paddingHorizontal: SPACING.xl,
  },

  // Introduction

  intro: {
    alignItems: "center",
    marginTop: SPACING.xl,
    marginBottom: SPACING.xl,
  },

  introIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.md,
  },

  introEmoji: {
    fontSize: 34,
  },

  heading: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: "800",
    textAlign: "center",
  },

  introSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },

  // Section Heading

  sectionHeading: {
    marginTop: SPACING.md,
    marginBottom: SPACING.md,
  },

  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "800",
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },

  // Payment Options

  optionsContainer: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
  },

  optionCard: {
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.card,
  },

  optionSelected: {
    backgroundColor: COLORS.accent,
  },

  lastOption: {
    borderBottomWidth: 0,
  },

  optionTop: {
    flexDirection: "row",
    alignItems: "center",
  },

  optionIcon: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  optionEmoji: {
    fontSize: 23,
  },

  optionInfo: {
    flex: 1,
    marginLeft: SPACING.md,
  },

  optionTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
  },

  optionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  radioOuter: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: SPACING.sm,
  },

  radioOuterSelected: {
    borderColor: COLORS.accentText,
  },

  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.accentText,
  },

  description: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: SPACING.md,
  },

  selectedBadge: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.card,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    marginTop: SPACING.sm,
  },

  selectedBadgeText: {
    color: COLORS.accentText,
    fontSize: 10,
    fontWeight: "800",
  },

  // Security Information

  infoCard: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginTop: SPACING.xl,
  },

  infoTitle: {
    color: COLORS.accentDark,
    fontSize: 13,
    fontWeight: "800",
  },

  infoText: {
    color: COLORS.accentDark,
    fontSize: 11,
    lineHeight: 18,
    marginTop: SPACING.sm,
  },

  // Important Note

  noteCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginTop: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  noteTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },

  noteText: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: SPACING.sm,
  },

  // Footer

  footer: {
    alignItems: "center",
    marginTop: SPACING.xxl + 8,
  },

  footerBrand: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  footerTagline: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 5,
  },

  footerVersion: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: SPACING.md,
  },
});
