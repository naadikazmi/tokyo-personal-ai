import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ReactNode } from "react";
import { colors, spacing } from "../../lib/theme";
export function DiagnosticSection({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={styles.heading}
      >
        <Text style={styles.title}>{title}</Text>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          color={colors.muted}
          size={18}
        />
      </Pressable>
      {open ? <View style={{ maxHeight: 600 }}>{children}</View> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  section: {
    borderTopWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.lg,
  },
  heading: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
});
