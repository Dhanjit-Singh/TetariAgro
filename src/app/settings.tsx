import { useToast } from "@/context/ToastContext";
import {
  Bell,
  ChevronRight,
  CircleHelp,
  FileText,
  Info,
  Languages,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Volume2,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { changeAppLanguage, type AppLanguage } from "@/localization/i18n";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

interface UserPreferences {
  orderNotifications: boolean;
  offersNotifications: boolean;
  soundEnabled: boolean;
}

type PreferenceKey = keyof UserPreferences;

const DEFAULT_PREFERENCES: UserPreferences = {
  orderNotifications: true,
  offersNotifications: false,
  soundEnabled: true,
};

export default function SettingsScreen() {
  const { showToast } = useToast();
  const router = useRouter();
  const { t, i18n } = useTranslation();

  const currentLanguage: AppLanguage =
    i18n.resolvedLanguage === "hi" ? "hi" : "en";

  const [preferences, setPreferences] =
    useState<UserPreferences>(DEFAULT_PREFERENCES);

  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const handleLanguageChange = async (language: AppLanguage) => {
    if (language === currentLanguage) return;

    try {
      await changeAppLanguage(language);

      showToast(
        language === "hi"
          ? t("languageChangedHindi")
          : t("languageChangedEnglish"),
        "success",
      );
    } catch (error) {
      console.error("Language change error:", error);

      showToast("Unable to change language. Please try again.", "error");
    }
  };

  // Fetch saved settings from MongoDB
  useEffect(() => {
    let isMounted = true;

    const loadSettings = async () => {
      try {
        setLoadingSettings(true);

        const response = await authedFetch("/settings");
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Failed to load settings.");
        }

        if (isMounted && data.preferences) {
          setPreferences({
            orderNotifications: data.preferences.orderNotifications ?? true,

            offersNotifications: data.preferences.offersNotifications ?? false,

            soundEnabled: data.preferences.soundEnabled ?? true,
          });
        }
      } catch (error) {
        console.error("Load settings error:", error);

        if (isMounted) {
          showToast(
            error instanceof Error
              ? error.message
              : "Unable to load your settings.",
            "error",
          );
        }
      } finally {
        if (isMounted) {
          setLoadingSettings(false);
        }
      }
    };

    loadSettings();

    return () => {
      isMounted = false;
    };
  }, [showToast]);

  // Save an individual setting to MongoDB
  const updateSetting = async (key: PreferenceKey, value: boolean) => {
    const previousValue = preferences[key];

    // Update the UI immediately
    setPreferences((previous) => ({
      ...previous,
      [key]: value,
    }));

    try {
      setSavingSettings(true);

      const response = await authedFetch("/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          [key]: value,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to save settings.");
      }

      if (data.preferences) {
        setPreferences({
          orderNotifications: data.preferences.orderNotifications ?? true,

          offersNotifications: data.preferences.offersNotifications ?? false,

          soundEnabled: data.preferences.soundEnabled ?? true,
        });
      }
      showToast("Settings updated successfully!", "success");
    } catch (error) {
      console.error("Update settings error:", error);

      // Restore the previous value if saving fails
      setPreferences((previous) => ({
        ...previous,
        [key]: previousValue,
      }));

      showToast(
        error instanceof Error
          ? error.message
          : "Unable to save your setting. Please try again.",
        "error",
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const showComingSoon = (title: string) => {
    showToast(`${title} feature will be available soon.`, "info");
  };

  const SettingRow = ({
    icon,
    title,
    subtitle,
    onPress,
  }: {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    onPress: () => void;
  }) => (
    <Pressable
      style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
      onPress={onPress}
    >
      <View style={styles.iconBox}>{icon}</View>

      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>

      <ChevronRight size={19} color={COLORS.muted} />
    </Pressable>
  );

  const ToggleRow = ({
    icon,
    title,
    subtitle,
    value,
    onValueChange,
  }: {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    value: boolean;
    onValueChange: (value: boolean) => void;
  }) => (
    <View style={styles.settingRow}>
      <View style={styles.iconBox}>{icon}</View>

      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>

      <Switch
        value={value}
        disabled={loadingSettings || savingSettings}
        onValueChange={onValueChange}
        trackColor={{
          false: COLORS.border,
          true: COLORS.accent,
        }}
        thumbColor={value ? COLORS.accentDark : COLORS.card}
      />
    </View>
  );

  const settingIcon = (Icon: typeof Bell) => (
    <Icon size={20} color={COLORS.accentText} />
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: 50,
          },
        ]}
      >
        {/* Header */}
        <ScreenHeader title="Settings" showCart={true} />

        <View style={styles.content}>
          {/* Page Introduction */}
          <View style={styles.intro}>
            <Text style={styles.heading}>{t("appSetting")}</Text>

            <Text style={styles.description}>{t("appSettingDescription")}</Text>
          </View>

          {/* Notifications */}
          <Text style={styles.sectionTitle}>{t("notifications")}</Text>

          <View style={styles.sectionCard}>
            <ToggleRow
              icon={settingIcon(Bell)}
              title={t("orderUpdates")}
              subtitle={t("receiveOrderAndDeliveryUpdates")}
              value={preferences.orderNotifications}
              onValueChange={(value) =>
                updateSetting("orderNotifications", value)
              }
            />

            <View style={styles.separator} />

            <ToggleRow
              icon={settingIcon(MessageSquare)}
              title={t("offersAndPromotions")}
              subtitle={t("receiveSpecialOffersAndDeals")}
              value={preferences.offersNotifications}
              onValueChange={(value) =>
                updateSetting("offersNotifications", value)
              }
            />
          </View>

          {/* App Preferences */}
          <Text style={styles.sectionTitle}>{t("appPreferences")}</Text>

          <View style={styles.sectionCard}>
            <ToggleRow
              icon={settingIcon(Volume2)}
              title={t("appSound")}
              subtitle={t("enableOrDisableAppSounds")}
              value={preferences.soundEnabled}
              onValueChange={(value) => updateSetting("soundEnabled", value)}
            />

            <View style={styles.separator} />

            <SettingRow
              icon={settingIcon(Smartphone)}
              title={t("appPreferences")}
              subtitle={t("manageYourAppExperience")}
              onPress={() => showComingSoon(t("appPreferences"))}
            />
          </View>

          <View style={styles.separator} />

          <View style={styles.languageRow}>
            <View style={styles.iconBox}>{settingIcon(Languages)}</View>

            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{t("language")}</Text>
              <Text style={styles.rowSubtitle}>{t("chooseLanguage")}</Text>
            </View>
          </View>

          <View style={styles.languageOptions}>
            <Pressable
              style={[
                styles.languageButton,
                currentLanguage === "en" && styles.languageButtonActive,
              ]}
              onPress={() => handleLanguageChange("en")}
            >
              <Text
                style={[
                  styles.languageText,
                  currentLanguage === "en" && styles.languageTextActive,
                ]}
              >
                English
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.languageButton,
                currentLanguage === "hi" && styles.languageButtonActive,
              ]}
              onPress={() => handleLanguageChange("hi")}
            >
              <Text
                style={[
                  styles.languageText,
                  currentLanguage === "hi" && styles.languageTextActive,
                ]}
              >
                हिंदी
              </Text>
            </Pressable>
          </View>

          <View style={styles.separator} />

          {/* Privacy & Legal */}
          <Text style={styles.sectionTitle}>{t("privacyAndLegal")}</Text>

          <View style={styles.sectionCard}>
            <SettingRow
              icon={settingIcon(ShieldCheck)}
              title={t("privacyPolicy")}
              subtitle={t("learnHowWeProtectYourInformation")}
              onPress={() => showComingSoon(t("privacyPolicy"))}
            />

            <View style={styles.separator} />

            <SettingRow
              icon={settingIcon(FileText)}
              title={t("termsAndConditions")}
              subtitle={t("readOurTermsAndConditions")}
              onPress={() => showComingSoon(t("termsAndConditions"))}
            />
          </View>

          {/* Help & Support */}
          <Text style={styles.sectionTitle}>{t("helpAndSupport")}</Text>

          <View style={styles.sectionCard}>
            <SettingRow
              icon={settingIcon(CircleHelp)}
              title={t("helpAndSupport")}
              subtitle={t("getHelpWithYourQuestions")}
              onPress={() => router.push("/help-support")}
            />

            <View style={styles.separator} />

            <SettingRow
              icon={settingIcon(MessageSquare)}
              title={t("contactUs")}
              subtitle={t("getInTouchWithOurTeam")}
              onPress={() => showComingSoon(t("contactUs"))}
            />
          </View>

          {/* About */}
          <Text style={styles.sectionTitle}>{t("about")}</Text>

          <View style={styles.sectionCard}>
            <SettingRow
              icon={settingIcon(Info)}
              title={t("aboutTetariSTORE")}
              subtitle={t("learnMoreAboutOurStore")}
              onPress={() =>
                showToast("TetariSTORE • Farm Fresh • Quality • Trust", "info")
              }
            />

            <View style={styles.separator} />

            <View style={styles.versionRow}>
              <View style={styles.iconBox}>{settingIcon(Smartphone)}</View>

              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t("appVersion")}</Text>
                <Text style={styles.rowSubtitle}>{t("version1")}</Text>
              </View>
            </View>
          </View>

          {/* Footer */}
          <AppFooter />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 30,
  },

  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },

  intro: {
    marginBottom: SPACING.lg,
  },

  heading: {
    fontSize: 25,
    fontWeight: "800",
    color: COLORS.text,
  },

  description: {
    fontSize: 14,
    color: COLORS.sub,
    marginTop: 6,
    lineHeight: 21,
  },

  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: SPACING.md,
  },

  savingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: SPACING.md,
  },

  loadingText: {
    fontSize: 12,
    color: COLORS.muted,
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: COLORS.muted,
    letterSpacing: 1,
    marginBottom: 10,
    marginTop: SPACING.sm,
  },

  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  settingRow: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: SPACING.md,
  },

  versionRow: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: SPACING.md,
  },

  iconBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    justifyContent: "center",
    alignItems: "center",
  },

  rowText: {
    flex: 1,
  },

  rowTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
  },

  rowSubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
    lineHeight: 17,
  },

  separator: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  pressed: {
    opacity: 0.65,
  },

  footer: {
    alignItems: "center",
    paddingVertical: 24,
    marginTop: 2,
  },

  brand: {
    fontSize: 22,
    fontWeight: "900",
    color: COLORS.text,
  },

  brandBlue: {
    color: COLORS.accentText,
  },

  tagline: {
    color: COLORS.accentText,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 8,
  },

  footerText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 8,
  },

  languageRow: {
    minHeight: 65,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },

  languageOptions: {
    flexDirection: "row",
    gap: 12,
    paddingBottom: 16,
    paddingLeft: 54,
  },

  languageButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    backgroundColor: COLORS.bg,
  },

  languageButtonActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },

  languageText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },

  languageTextActive: {
    color: COLORS.card,
  },
});
