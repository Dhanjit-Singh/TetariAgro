// src/app/edit-profile.tsx
import { authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useAuth } from "@/context/AuthContext";
import { COLORS, FONT, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import { Camera, Check, Mail, Phone, User } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function EditProfileScreen() {
  const router = useRouter();
  const { user, updateUser } = useAuth();

  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user?.name || "");
    setEmail(user?.email || "");
    setPhone(user?.phone || "");
  }, [user]);

  const initials =
    name
      .trim()
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "👤";

  const validateForm = () => {
    if (!name.trim()) {
      Alert.alert("Required Field", "Please enter your full name.");
      return false;
    }
    if (phone.trim() && !/^[0-9]{10}$/.test(phone.trim())) {
      Alert.alert(
        "Invalid Mobile Number",
        "Please enter a valid 10-digit mobile number.",
      );
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    try {
      setSaving(true);

      const res = await authedFetch("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data?.message ||
            (res.status === 401
              ? "Please log in again"
              : "Unable to update your profile"),
        );
      }

      if (data?.user) {
        updateUser({
          name: data.user.name,
          phone: data.user.phone,
        });
      }

      Alert.alert("Saved", "Your profile has been updated.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (error) {
      Alert.alert(
        "Update Failed",
        error instanceof Error
          ? error.message
          : "Unable to update your profile.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    router.back();
  };

  // ---------- Login guard ----------

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScreenHeader title="Edit Profile" showBack showCart={true} />
        <View style={styles.center}>
          <View style={styles.errorIconWrap}>
            <User size={40} color={COLORS.errorText} />
          </View>
          <Text style={styles.errorTitle}>Login Required</Text>
          <Text style={styles.errorText}>
            Please log in to edit your profile.
          </Text>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.replace("/login" as any)}
          >
            <Text style={styles.primaryBtnText}>Login</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Main UI ----------

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header INSIDE ScrollView — scrolls with content */}
          <ScreenHeader title="Edit Profile" showBack showCart={true} />

          <View style={styles.body}>
            {/* Page heading */}
            <View style={styles.headingBlock}>
              <Text style={styles.headingTitle}>Personal Information</Text>
              <Text style={styles.headingSubtitle}>
                Update your personal details to keep your account up to date.
              </Text>
            </View>

            {/* Avatar card */}
            <View style={styles.avatarCard}>
              <View style={styles.avatarWrapper}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials}</Text>
                </View>

                <Pressable
                  style={styles.cameraButton}
                  onPress={() =>
                    Alert.alert(
                      "Profile Photo",
                      "Photo upload will be enabled after connecting the backend.",
                    )
                  }
                >
                  <Camera size={14} color={COLORS.card} />
                </Pressable>
              </View>

              <Text style={styles.avatarName}>
                {name.trim() || "Your Name"}
              </Text>
              <Text style={styles.avatarSubtitle}>TetariSTORE Customer</Text>
            </View>

            {/* Form card */}
            <Text style={styles.sectionTitle}>Account Details</Text>

            <View style={styles.formCard}>
              {/* Full Name */}
              <View style={styles.fieldContainer}>
                <Text style={styles.label}>Full Name</Text>
                <View style={styles.inputWrapper}>
                  <User size={18} color={COLORS.muted} />
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your full name"
                    placeholderTextColor={COLORS.muted}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>
              </View>

              {/* Email (locked) */}
              <View style={styles.fieldContainer}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Email Address</Text>
                  <View style={styles.lockedBadge}>
                    <Text style={styles.lockedBadgeText}>LOCKED</Text>
                  </View>
                </View>
                <View
                  style={[styles.inputWrapper, styles.inputWrapperDisabled]}
                >
                  <Mail size={18} color={COLORS.muted} />
                  <TextInput
                    style={[styles.input, { color: COLORS.muted }]}
                    value={email}
                    editable={false}
                    selectTextOnFocus={false}
                  />
                </View>
                <Text style={styles.helperText}>
                  Email is your account identity and cannot be changed.
                </Text>
              </View>

              {/* Phone */}
              <View style={[styles.fieldContainer, { marginBottom: 0 }]}>
                <Text style={styles.label}>Mobile Number</Text>
                <View style={styles.inputWrapper}>
                  <Phone size={18} color={COLORS.muted} />
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your mobile number"
                    placeholderTextColor={COLORS.muted}
                    value={phone}
                    onChangeText={(value) =>
                      setPhone(value.replace(/[^0-9]/g, "").slice(0, 10))
                    }
                    keyboardType="phone-pad"
                    maxLength={10}
                    returnKeyType="done"
                  />
                </View>
              </View>
            </View>

            {/* Info box */}
            <View style={styles.infoBox}>
              <Text style={styles.infoIcon}>ℹ️</Text>
              <Text style={styles.infoText}>
                Keep your contact information updated so we can provide order
                updates and delivery notifications.
              </Text>
            </View>

            {/* Actions */}
            <View style={styles.buttonContainer}>
              <Pressable
                style={[styles.primaryBtn, saving && styles.disabledBtn]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={COLORS.accentDark} />
                ) : (
                  <>
                    <Check size={18} color={COLORS.accentDark} />
                    <Text style={styles.primaryBtnText}>Save Changes</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={styles.secondaryBtn}
                onPress={handleCancel}
                disabled={saving}
              >
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
            </View>

            <Text style={styles.footerText}>FARM FRESH • QUALITY • TRUST</Text>
          </View>
          <AppFooter />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ---------- Styles ----------

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },

  keyboardContainer: { flex: 1 },

  scrollContent: { paddingBottom: SPACING.xxl + 15 },

  body: { paddingHorizontal: SPACING.xl },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xxl,
  },

  headingBlock: {
    marginTop: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  headingTitle: { color: COLORS.text, ...FONT.h1 },
  headingSubtitle: {
    color: COLORS.sub,
    ...FONT.small,
    lineHeight: 19,
    marginTop: SPACING.xs,
  },

  avatarCard: {
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.xl,
  },

  avatarWrapper: { position: "relative" },

  avatar: {
    width: 105,
    height: 105,
    borderRadius: 53,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: COLORS.card,
    shadowColor: COLORS.accent,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  avatarText: {
    color: COLORS.accentDark,
    fontSize: 34,
    fontWeight: "900",
  },

  cameraButton: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.accentText,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: COLORS.card,
  },

  avatarName: {
    color: COLORS.text,
    ...FONT.h3,
    marginTop: SPACING.md,
  },
  avatarSubtitle: {
    color: COLORS.muted,
    ...FONT.tiny,
    marginTop: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  sectionTitle: {
    color: COLORS.text,
    ...FONT.h3,
    marginBottom: SPACING.md,
  },

  formCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
  },

  fieldContainer: { marginBottom: SPACING.lg },

  label: {
    color: COLORS.text,
    ...FONT.small,
    fontWeight: "700",
    marginBottom: SPACING.sm,
  },

  inputWrapper: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
  },

  input: {
    flex: 1,
    color: COLORS.text,
    ...FONT.body,
    paddingVertical: SPACING.md,
    marginLeft: SPACING.sm,
  },

  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: COLORS.successBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.lg,
    gap: SPACING.sm,
  },
  infoIcon: { fontSize: 15 },
  infoText: {
    flex: 1,
    color: COLORS.accentText,
    ...FONT.tiny,
    lineHeight: 18,
  },

  buttonContainer: {
    marginTop: SPACING.xl,
    gap: SPACING.md,
  },

  primaryBtn: {
    minHeight: 53,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
  },
  primaryBtnText: {
    color: COLORS.accentDark,
    ...FONT.h3,
  },

  secondaryBtn: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryBtnText: {
    color: COLORS.text,
    ...FONT.h3,
  },

  disabledBtn: { opacity: 0.6 },

  footerText: {
    color: COLORS.muted,
    ...FONT.tiny,
    fontWeight: "700",
    letterSpacing: 1,
    textAlign: "center",
    marginTop: SPACING.xxl,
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
  errorTitle: {
    color: COLORS.text,
    ...FONT.h2,
    marginTop: SPACING.sm,
  },
  errorText: {
    color: COLORS.sub,
    ...FONT.small,
    textAlign: "center",
    marginTop: SPACING.sm,
    marginBottom: SPACING.lg,
  },

  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.sm,
  },

  lockedBadge: {
    backgroundColor: COLORS.cardAlt,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },

  lockedBadgeText: {
    color: COLORS.muted,
    ...FONT.tiny,
    fontWeight: "800",
    letterSpacing: 0.5,
  },

  inputWrapperDisabled: {
    backgroundColor: COLORS.cardAlt,
    opacity: 0.85,
  },

  helperText: {
    color: COLORS.muted,
    ...FONT.tiny,
    marginTop: SPACING.xs,
    lineHeight: 16,
  },
});
