import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "../../lib/theme";
export const slashCommands = [
  { command: "/code", label: "Coding" },
  { command: "/research", label: "Research" },
  { command: "/study", label: "Study" },
  { command: "/plan", label: "Planner" },
] as const;
export function SlashCommandPopup({
  query,
  onSelect,
}: {
  query: string;
  onSelect: (command: string) => void;
}) {
  if (!query.startsWith("/") || query.includes(" ")) return null;
  const matches = slashCommands.filter((item) =>
    item.command.startsWith(query.toLowerCase()),
  );
  if (!matches.length) return null;
  return (
    <View style={styles.popup}>
      {matches.map((item) => (
        <Pressable
          key={item.command}
          accessibilityRole="button"
          accessibilityLabel={`${item.label} mode`}
          onPress={() => onSelect(item.command)}
          style={styles.row}
        >
          <Text style={styles.command}>{item.command}</Text>
          <Text style={styles.label}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  popup: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 6,
    marginBottom: spacing.sm,
  },
  row: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  command: {
    color: colors.primary,
    width: 90,
    fontFamily: "monospace",
    fontSize: 13,
  },
  label: { color: colors.text, fontSize: 13 },
});
