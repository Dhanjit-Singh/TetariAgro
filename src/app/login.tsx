// src/app/login.tsx
import { useAuth } from "@/context/AuthContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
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

type Mode = "login" | "register";

export default function LoginScreen() {
  const router = useRouter();
  const { login, register } = useAuth(); // 👈 single source of truth

  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const isRegister = mode === "register";

  const handleSubmit = async () => {
    setError("");

    if (isRegister && name.trim().length < 2) {
      setError("Please enter your full name");
      return;
    }

    if (isRegister && !/^[6-9]\d{9}$/.test(phone.trim())) {
      setError("Please enter a valid 10-digit mobile number");
      return;
    }

    if (!email.includes("@") || email.length < 5) {
      setError("Please enter a valid email address");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    try {
      setSubmitting(true);

      const result = isRegister
        ? await register(name, email, phone, password)
        : await login(email, password);

      if (!result.success) {
        setError(result.message || "Something went wrong");
        return;
      }

      // ✅ IMPORTANT: do NOT call SecureStore or router.replace here.
      // AuthContext has already:
      //   - saved the token to SecureStore
      //   - set isAuthenticated = true
      // The guard in _layout.tsx will auto-redirect to /(tabs).
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMode = () => {
    setMode(isRegister ? "login" : "register");
    setError("");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandWrap}>
            <Text style={styles.brand}>
              Tetari<Text style={styles.brandAccent}>STORE</Text>
            </Text>
            <Text style={styles.tagline}>FARM FRESH • QUALITY • TRUST</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>
              {isRegister ? "Create your account" : "Welcome back"}
            </Text>
            <Text style={styles.subtitle}>
              {isRegister
                ? "Sign up to start shopping farm fresh products"
                : "Log in to continue your shopping"}
            </Text>

            {isRegister && (
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Full Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Your name"
                  placeholderTextColor={COLORS.muted}
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  autoComplete="name"
                  returnKeyType="next"
                />
              </View>
            )}

            {isRegister && (
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Mobile Number</Text>
                <TextInput
                  style={styles.input}
                  placeholder="10-digit mobile number"
                  placeholderTextColor={COLORS.muted}
                  value={phone}
                  onChangeText={(value) =>
                    setPhone(value.replace(/\D/g, "").slice(0, 10))
                  }
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  maxLength={10}
                  returnKeyType="next"
                />
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor={COLORS.muted}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                returnKeyType="next"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Password</Text>
              <TextInput
                style={styles.input}
                placeholder="Minimum 6 characters"
                placeholderTextColor={COLORS.muted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={isRegister ? "new-password" : "current-password"}
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
              />
            </View>

            {error !== "" && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Pressable
              style={[styles.submitBtn, submitting && styles.submitDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.accentDark} />
              ) : (
                <Text style={styles.submitText}>
                  {isRegister ? "Create Account" : "Log In"}
                </Text>
              )}
            </Pressable>

            <View style={styles.toggleRow}>
              <Text style={styles.toggleText}>
                {isRegister
                  ? "Already have an account?"
                  : "Don't have an account?"}
              </Text>
              <Pressable onPress={toggleMode}>
                <Text style={styles.toggleLink}>
                  {isRegister ? " Log In" : " Sign Up"}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxl + 16,
    paddingBottom: SPACING.xxl,
  },
  brandWrap: { alignItems: "center", marginBottom: SPACING.xxl + 8 },
  brand: {
    fontSize: 26,
    fontWeight: "800",
    color: COLORS.text,
    letterSpacing: 0.4,
  },
  brandAccent: { color: COLORS.accentText },
  tagline: {
    color: COLORS.muted,
    fontSize: 9,
    letterSpacing: 1.6,
    marginTop: SPACING.sm,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
  },
  title: { color: COLORS.text, fontSize: 21, fontWeight: "800" },
  subtitle: {
    color: COLORS.sub,
    fontSize: 13,
    marginTop: SPACING.xs + 2,
    marginBottom: SPACING.xl,
  },
  field: { marginBottom: SPACING.lg - 2 },
  fieldLabel: {
    color: COLORS.sub,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: SPACING.sm,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  input: {
    backgroundColor: COLORS.cardAlt,
    borderRadius: RADIUS.md,
    height: 50,
    paddingHorizontal: SPACING.lg - 2,
    color: COLORS.text,
    fontSize: 15,
  },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm + 2,
    marginBottom: SPACING.md,
  },
  errorText: {
    color: COLORS.errorText,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  submitBtn: {
    backgroundColor: COLORS.accent,
    height: 52,
    borderRadius: RADIUS.md + 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.xs,
  },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: COLORS.accentDark, fontWeight: "800", fontSize: 15 },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: SPACING.xl,
  },
  toggleText: { color: COLORS.sub, fontSize: 13 },
  toggleLink: { color: COLORS.accentText, fontSize: 13, fontWeight: "700" },
});
