// src/components/BottomActionBar.tsx
import { BOTTOM_BAR_HEIGHT, COLORS, SPACING } from "@/theme/theme";
import { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Props = {
  /** Left label, e.g. "Total Price" */
  label?: string;
  /** Left value, e.g. "₹1,299" */
  value?: string;
  /** Right side content — buttons */
  children: ReactNode;
};

export function BottomActionBar({ label, value, children }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: SPACING.md + insets.bottom,
          height: BOTTOM_BAR_HEIGHT + insets.bottom,
        },
      ]}
    >
      {label !== undefined && (
        <View style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value}>{value}</Text>
        </View>
      )}
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.sm + 2,
  },
  label: { color: COLORS.sub, fontSize: 12 },
  value: { color: COLORS.accentText, fontSize: 19, fontWeight: "800" },
  actions: { flexDirection: "row", gap: SPACING.sm + 2 },
});
