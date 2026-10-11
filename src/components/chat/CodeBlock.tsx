import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { CodeBlockContent } from "./CodeBlockContent";
import { IconButton } from "../ui/IconButton";
import { colors, spacing } from "../../lib/theme";
export function CodeBlock({
  code,
  language,
}: {
  code: string;
  language: string;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <Text style={styles.label}>{language || "Code"}</Text>
        <IconButton
          icon={copied ? "checkmark" : "copy-outline"}
          label={copied ? "Code copied" : "Copy code"}
          onPress={() => {
            void (async () => {
              try {
                if (typeof navigator === "undefined" || !navigator.clipboard)
                  throw new Error("Clipboard unavailable.");
                await navigator.clipboard.writeText(code);
                setCopied(true);
                setError("");
              } catch {
                setError("Could not copy. Select the code to copy it.");
              }
            })();
          }}
        />
      </View>
      <ScrollView
        horizontal
        style={styles.scroll}
        contentContainerStyle={{ padding: spacing.md }}
      >
        <CodeBlockContent code={code} language={language} />
      </ScrollView>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  block: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    overflow: "hidden",
    marginVertical: spacing.sm,
    maxWidth: "100%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: spacing.md,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  label: { color: colors.muted, fontSize: 11 },
  scroll: { maxWidth: "100%" },
  error: { color: colors.warning, padding: spacing.sm, fontSize: 12 },
});
