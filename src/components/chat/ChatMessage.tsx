import { StyleSheet, Text, View } from "react-native";
import { MarkdownContent } from "../ui/MarkdownContent";
import { IconButton } from "../ui/IconButton";
import { PrimaryButton } from "../PrimaryButton";
import type { ChatMessage as Message, PendingAction } from "../../types/app";
import { colors, spacing } from "../../lib/theme";
export function ChatMessage({
  message,
  name,
  busy,
  locked,
  onEdit,
  onSave,
  onAction,
}: {
  message: Message;
  name: string;
  busy: boolean;
  locked: boolean;
  onEdit: () => void;
  onSave: () => void;
  onAction: (action: PendingAction, approve: boolean) => void;
}) {
  return (
    <View style={[styles.message, message.role === "user" && styles.user]}>
      <View style={styles.header}>
        <Text style={styles.label}>
          {message.role === "user"
            ? "You"
            : message.role === "action"
              ? "Approval required"
              : name}
        </Text>
        {message.created_at ? (
          <Text style={styles.time}>
            {new Date(message.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        ) : null}
      </View>
      <MarkdownContent content={message.content} />
      {message.memory_ids?.length ? (
        <Text style={styles.time}>
          {message.memory_ids.length} relevant memories used
        </Text>
      ) : null}
      {message.action ? (
        <>
          <Text style={styles.time}>
            {message.action.status} | {message.action.risk_level} risk
          </Text>
          {message.action.status === "pending" && (
            <View style={styles.actions}>
              {message.action.kind !== "unsupported" && (
                <PrimaryButton
                  title="Approve"
                  disabled={busy || locked}
                  onPress={() => onAction(message.action!, true)}
                />
              )}
              <PrimaryButton
                title="Cancel"
                tone="neutral"
                disabled={busy}
                onPress={() => onAction(message.action!, false)}
              />
            </View>
          )}
        </>
      ) : (
        <View style={styles.actions}>
          {message.role === "user" ? (
            <IconButton
              icon="create-outline"
              label="Edit message"
              disabled={busy}
              onPress={onEdit}
            />
          ) : (
            <IconButton
              icon="bookmark-outline"
              label="Save message to notes"
              disabled={busy || locked}
              onPress={onSave}
            />
          )}
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  message: {
    width: "100%",
    maxWidth: 840,
    alignSelf: "center",
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  user: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    borderRadius: 6,
    marginVertical: spacing.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: { color: colors.text, fontSize: 13, fontWeight: "600" },
  time: { color: colors.muted, fontSize: 11, lineHeight: 18 },
  actions: { flexDirection: "row", gap: spacing.sm },
});
