import { useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors, spacing } from "../../lib/theme";
import { IconButton } from "./IconButton";
export type Command = {
  id: string;
  label: string;
  group: string;
  run: () => void;
};
export function CommandPalette({
  open,
  onClose,
  commands,
}: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const input = useRef<TextInput>(null);
  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
    }
  }, [open]);
  const filtered = commands.filter((command) =>
    `${command.label} ${command.group}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const execute = (command: Command) => {
    onClose();
    command.run();
  };
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => input.current?.focus()}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Dismiss command palette"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={styles.dialog}>
          <View style={styles.header}>
            <TextInput
              ref={input}
              autoFocus
              accessibilityLabel="Search commands"
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                setSelected(0);
              }}
              placeholder="Search commands"
              placeholderTextColor={colors.muted}
              style={styles.input}
              onKeyPress={({ nativeEvent }) => {
                if (nativeEvent.key === "Escape") onClose();
                if (nativeEvent.key === "ArrowDown")
                  setSelected((index) =>
                    Math.min(index + 1, filtered.length - 1),
                  );
                if (nativeEvent.key === "ArrowUp")
                  setSelected((index) => Math.max(0, index - 1));
                if (nativeEvent.key === "Enter" && filtered[selected])
                  execute(filtered[selected]);
              }}
            />
            <IconButton
              icon="close"
              label="Close command palette"
              onPress={onClose}
            />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 360 }}
          >
            {filtered.map((command, index) => (
              <Pressable
                accessibilityRole="button"
                key={command.id}
                onPress={() => execute(command)}
                style={[
                  styles.command,
                  selected === index && {
                    backgroundColor: colors.surfaceHover,
                  },
                ]}
              >
                <Text style={styles.label}>{command.label}</Text>
                <Text style={styles.group}>{command.group}</Text>
              </Pressable>
            ))}
            {!filtered.length && (
              <Text style={styles.empty}>No matching commands.</Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "#00000099",
    alignItems: "center",
    paddingTop: 80,
    paddingHorizontal: spacing.lg,
  },
  dialog: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "80%",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 44,
    color: colors.text,
    padding: spacing.sm,
    fontSize: 15,
  },
  command: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
    minHeight: 44,
    alignItems: "center",
    paddingHorizontal: spacing.lg,
  },
  label: { flex: 1, color: colors.text, fontSize: 14 },
  group: { color: colors.muted, fontSize: 11 },
  empty: { padding: spacing.lg, color: colors.muted },
});
