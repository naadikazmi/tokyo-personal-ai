import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { hubs } from "./DesktopSidebar";
import type { Hub } from "../../lib/navigation";
import { colors } from "../../lib/theme";
export function TabBar({
  active,
  onChange,
}: {
  active: Hub;
  onChange: (hub: Hub) => void;
}) {
  return (
    <View style={styles.bar}>
      {hubs.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="tab"
          accessibilityLabel={item.label}
          accessibilityState={{ selected: active === item.id }}
          onPress={() => onChange(item.id)}
          style={styles.item}
        >
          <Ionicons
            name={item.icon}
            size={21}
            color={active === item.id ? colors.primary : colors.muted}
          />
          <Text
            style={[
              styles.label,
              active === item.id && { color: colors.primary },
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
  bar: {
    flexDirection: "row",
    flexShrink: 0,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingBottom: 6,
  },
  item: {
    flex: 1,
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  label: { color: colors.muted, fontSize: 11, fontWeight: "500" },
});
