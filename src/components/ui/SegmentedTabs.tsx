import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing, theme } from "../../lib/theme";
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.row}>
      {items.map((item) => (
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: value === item.id }}
          key={item.id}
          onPress={() => onChange(item.id)}
          style={({ pressed }) => [
            styles.tab,
            pressed && { backgroundColor: colors.surfaceHover },
            value === item.id && styles.active,
          ]}
        >
          <Text
            style={[
              styles.text,
              value === item.id && { color: colors.primary },
            ]}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderBottomWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  tab: {
    paddingHorizontal: spacing.md,
    minHeight: 42,
    justifyContent: "center",
    borderBottomWidth: 2,
    borderColor: "transparent",
  },
  active: { borderColor: colors.primary },
  text: {
    color: colors.muted,
    fontSize: theme.typography.sizes.sm,
    fontWeight: "600",
  },
});
