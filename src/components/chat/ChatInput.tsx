import { useState } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";
import { IconButton } from "../ui/IconButton";
import { SlashCommandPopup } from "./SlashCommandPopup";
import { colors, spacing } from "../../lib/theme";
export function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  onAttach,
  onSlash,
  busy,
  locked,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  onStop: () => void;
  onAttach: () => void;
  onSlash: (command: string) => void;
  busy: boolean;
  locked: boolean;
}) {
  const [height, setHeight] = useState(48);
  return (
    <View style={styles.outer}>
      <SlashCommandPopup query={value} onSelect={onSlash} />
      <View style={styles.composer}>
        <IconButton
          icon="attach"
          label="Attach PDF"
          disabled={busy || locked}
          onPress={onAttach}
        />
        <TextInput
          accessibilityLabel="Message Tokyo"
          multiline
          value={value}
          editable={!busy && !locked}
          onChangeText={onChange}
          onContentSizeChange={(event) =>
            setHeight(
              Math.max(48, Math.min(180, event.nativeEvent.contentSize.height)),
            )
          }
          placeholder="Message Tokyo"
          placeholderTextColor={colors.muted}
          style={[styles.input, { height }]}
          {...(Platform.OS === "web"
            ? {
                onKeyPress: (event: {
                  nativeEvent: {
                    key: string;
                    shiftKey?: boolean;
                    isComposing?: boolean;
                  };
                  preventDefault: () => void;
                }) => {
                  if (
                    event.nativeEvent.key === "Enter" &&
                    !event.nativeEvent.shiftKey &&
                    !event.nativeEvent.isComposing &&
                    !busy &&
                    !locked
                  ) {
                    event.preventDefault();
                    onSend();
                  }
                },
              }
            : {})}
        />
        {busy ? (
          <IconButton
            icon="stop"
            label="Stop generation"
            danger
            onPress={onStop}
          />
        ) : (
          <IconButton
            icon="arrow-up"
            label="Send message"
            disabled={!value.trim() || locked}
            onPress={onSend}
          />
        )}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  outer: {
    width: "100%",
    maxWidth: 840,
    alignSelf: "center",
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    backgroundColor: colors.surface,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    maxHeight: 180,
    color: colors.text,
    padding: spacing.sm,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: "top",
  },
});
