// src/theme/theme.ts
export const COLORS = {
  bg: "#f6f3f3",
  card: "#ffffff",
  cardAlt: "#efeded",
  text: "#1a1a1a",
  sub: "#5a5f66",
  muted: "#8b8f98",
  border: "#e4e1e1",
  accent: "#0cf359",
  accentDark: "#0a2e18",
  accentText: "#0a9e3e",
  success: "#16a34a",
  successBg: "#e6fced",
  successText: "#0a5c28",
  danger: "#ef4444",
  errorBg: "#fde8e8",
  errorText: "#9b1c1c",
  overlay: "rgba(0,0,0,0.6)",
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const FONT = {
  h1: { fontSize: 25, fontWeight: "800" as const },
  h2: { fontSize: 19, fontWeight: "800" as const },
  h3: { fontSize: 17, fontWeight: "700" as const },
  body: { fontSize: 14, fontWeight: "400" as const },
  small: { fontSize: 12, fontWeight: "500" as const },
  tiny: { fontSize: 10, fontWeight: "600" as const },
};

// Height of the fixed bottom action bar (excluding safe-area inset)
export const BOTTOM_BAR_HEIGHT = 96;

export const useBottomBarPadding = () => {
  // can't use hooks here, so instead compute inline in screens:
  // insets.bottom + BOTTOM_BAR_HEIGHT + 32
};
