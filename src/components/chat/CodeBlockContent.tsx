import { Text } from "react-native";
import { colors } from "../../lib/theme";
export function CodeBlockContent({ code }: { code: string; language: string }) {
  return (
    <Text
      selectable
      style={{
        color: colors.text,
        fontFamily: "monospace",
        fontSize: 13,
        lineHeight: 20,
      }}
    >
      {code}
    </Text>
  );
}
