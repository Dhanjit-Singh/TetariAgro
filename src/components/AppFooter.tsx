import { COLORS, SPACING } from "@/theme/theme";
import { StyleSheet, Text, View } from "react-native";

interface AppFooterProps {
  showVersion?: boolean;
}

export function AppFooter({ showVersion = true }: AppFooterProps) {
  return (
    <View style={styles.footer}>
      <View style={styles.brandRow}>
        <Text style={styles.brand}>Tetari</Text>
        <Text style={styles.brandStore}>STORE</Text>
      </View>

      <Text style={styles.tagline}>FARM FRESH • QUALITY • TRUST</Text>

      <Text style={styles.description}>Fresh from farm to your doorstep.</Text>

      {showVersion && <Text style={styles.version}>Version 1.0.0</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    alignItems: "center",
    marginTop: 10,
    paddingTop: 10,
    paddingBottom: SPACING.md,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  brand: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: "900",
    letterSpacing: 0.3,
  },

  brandStore: {
    color: COLORS.accentText,
    fontSize: 21,
    fontWeight: "900",
    letterSpacing: 0.3,
  },

  tagline: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 5,
  },

  description: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: SPACING.sm,
  },

  version: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: SPACING.md,
  },
});
