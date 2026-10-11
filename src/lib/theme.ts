export const theme = {
  colors: {
    background: "#090D16",
    surface: "#111726",
    surfaceHover: "#182032",
    surfaceBorder: "#1F2B42",
    primary: "#00E5FF",
    primaryGlow: "rgba(0, 229, 255, 0.25)",
    accent: "#FF4FD8",
    accentGlow: "rgba(255, 79, 216, 0.25)",
    text: "#F3F4F6",
    textMuted: "#9CA3AF",
    danger: "#EF4444",
    success: "#10B981",
    warning: "#F59E0B",
  },
  typography: {
    fontFamily: "Inter, system-ui, -apple-system, sans-serif",
    fontMono: "JetBrains Mono, Menlo, monospace",
    sizes: { xs: 11, sm: 13, base: 15, lg: 18, xl: 22, "2xl": 28 },
    lineHeights: { xs: 16, sm: 18, base: 22, lg: 26, xl: 30, "2xl": 36 },
    weights: { regular: "400", medium: "500", semibold: "600", bold: "700" },
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32 },
  radii: { sm: 6, md: 10, lg: 14, full: 9999 },
} as const;

// Compatibility aliases keep existing feature screens on the same token palette.
export const colors = {
  ...theme.colors,
  backgroundAlt: theme.colors.surface,
  surfaceAlt: theme.colors.surfaceHover,
  surfaceGlass: "#111726E6",
  primaryDark: "#007D8C",
  accentSoft: "#301529",
  dangerSoft: "#31171C",
  successSoft: "#102C23",
  warningSoft: "#33270D",
  muted: theme.colors.textMuted,
  border: theme.colors.surfaceBorder,
  line: "#334155",
};
export const spacing = theme.spacing;
export const shadow = {
  shadowColor: "#000000",
  shadowOpacity: 0.12,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};
