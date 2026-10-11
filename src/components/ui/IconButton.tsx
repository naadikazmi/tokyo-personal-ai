import Ionicons from "@expo/vector-icons/Ionicons";
import { Platform, Pressable, StyleSheet } from "react-native";
import { useState, type ComponentProps } from "react";
import { colors } from "../../lib/theme";
export type IconName = ComponentProps<typeof Ionicons>["name"];
export function IconButton({
  icon,
  label,
  onPress,
  disabled,
  danger = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      {...(Platform.OS === "web" ? { title: label } : {})}
      style={({ pressed }) => [
        styles.button,
        (pressed || hovered) && styles.hover,
        disabled && { opacity: 0.35 },
      ]}
    >
      <Ionicons
        name={icon}
        size={19}
        color={danger ? colors.danger : colors.text}
      />
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
  },
  hover: { backgroundColor: colors.surfaceHover },
});
