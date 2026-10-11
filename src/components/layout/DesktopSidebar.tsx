import { useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { Hub } from "../../lib/navigation";
import { colors, spacing } from "../../lib/theme";
import { IconButton, type IconName } from "../ui/IconButton";
export const hubs: Array<{ id: Hub; label: string; icon: IconName }> = [
  { id: "chat", label: "Chat", icon: "chatbubble-outline" },
  { id: "workspace", label: "Workspace", icon: "documents-outline" },
  { id: "memory", label: "Memory", icon: "albums-outline" },
  { id: "settings", label: "Settings", icon: "settings-outline" },
];
export function DesktopSidebar({
  active,
  onChange,
  onCommands,
}: {
  active: Hub;
  onChange: (hub: Hub) => void;
  onCommands: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <View style={[styles.sidebar, { width: collapsed ? 68 : 200 }]}>
      <View style={styles.brand}>
        {!collapsed && <Text style={styles.title}>Tokyo</Text>}
        <IconButton
          icon={collapsed ? "chevron-forward" : "chevron-back"}
          label={collapsed ? "Expand navigation" : "Collapse navigation"}
          onPress={() => setCollapsed(!collapsed)}
        />
      </View>
      {hubs.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="tab"
          accessibilityLabel={item.label}
          accessibilityState={{ selected: active === item.id }}
          {...(Platform.OS === "web" ? { title: item.label } : {})}
          onPress={() => onChange(item.id)}
          style={({ pressed }) => [
            styles.item,
            (pressed || active === item.id) && styles.selected,
          ]}
        >
          <Ionicons
            name={item.icon}
            size={21}
            color={active === item.id ? colors.primary : colors.muted}
          />
          {!collapsed && (
            <Text
              style={[
                styles.label,
                active === item.id && { color: colors.text },
              ]}
            >
              {item.label}
            </Text>
          )}
        </Pressable>
      ))}
      <View style={{ flex: 1 }} />
      <View style={styles.brand}>
        <IconButton
          icon="search-outline"
          label="Open command palette"
          onPress={onCommands}
        />
        {!collapsed && <Text style={styles.label}>Commands</Text>}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  sidebar: {
    backgroundColor: colors.surface,
    padding: spacing.sm,
    borderRightWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 52,
  },
  title: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 22,
    paddingLeft: spacing.sm,
  },
  item: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: 6,
  },
  selected: { backgroundColor: colors.surfaceHover },
  label: { color: colors.muted, fontSize: 14, fontWeight: "500" },
});
