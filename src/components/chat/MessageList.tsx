import { useRef } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { ChatMessage } from "./ChatMessage";
import type { ChatMessage as Message, PendingAction } from "../../types/app";
import { colors, spacing } from "../../lib/theme";
export function MessageList({
  messages,
  name,
  busy,
  locked,
  onEdit,
  onSave,
  onAction,
}: {
  messages: Message[];
  name: string;
  busy: boolean;
  locked: boolean;
  onEdit: (message: Message) => void;
  onSave: (message: Message) => void;
  onAction: (action: PendingAction, approve: boolean) => void;
}) {
  const list = useRef<FlatList<Message>>(null);
  const follow = useRef(true);
  return (
    <FlatList
      ref={list}
      data={messages}
      keyExtractor={(message) => message.id}
      style={{ flex: 1, minHeight: 0 }}
      contentContainerStyle={styles.content}
      onScroll={({ nativeEvent: event }) => {
        follow.current =
          event.contentSize.height -
            event.contentOffset.y -
            event.layoutMeasurement.height <
          100;
      }}
      scrollEventThrottle={80}
      onContentSizeChange={() => {
        if (follow.current) list.current?.scrollToEnd({ animated: false });
      }}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.title}>What are we working on?</Text>
          <Text style={styles.subtitle}>{name}</Text>
        </View>
      }
      renderItem={({ item }) => (
        <ChatMessage
          message={item}
          name={name}
          busy={busy}
          locked={locked}
          onEdit={() => onEdit(item)}
          onSave={() => onSave(item)}
          onAction={onAction}
        />
      )}
    />
  );
}
const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  empty: {
    flex: 1,
    minHeight: 120,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "600",
    textAlign: "center",
  },
  subtitle: { color: colors.muted, fontSize: 14 },
});
