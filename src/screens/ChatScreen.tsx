import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MessageList } from "../components/chat/MessageList";
import { ChatInput } from "../components/chat/ChatInput";
import { IconButton } from "../components/ui/IconButton";
import { detectActionIntent, executePendingAction } from "../lib/actions";
import { sendAssistantMessage } from "../lib/assistant";
import { logActivity } from "../lib/activity";
import { confirmAction } from "../lib/dialogs";
import {
  createConversation,
  getConversations,
  saveConversations,
  type Conversation,
} from "../lib/conversations";
import { getLocalUserSettings, newId, saveLocalNote } from "../lib/localDemo";
import { loadMemories } from "../lib/memory";
import { getEffectivePermissionSettings } from "../lib/permissions";
import { startDictation, speak, stopVoice } from "../lib/voice";
import { colors, spacing } from "../lib/theme";
import type { AgentMode } from "../lib/navigation";
import type {
  AppTab,
  AvatarState,
  ChatMessage,
  PendingAction,
} from "../types/app";
type Props = {
  emergencyLocked: boolean;
  onAvatarStateChange?: (state: AvatarState) => void;
  onNavigate: (tab: AppTab) => void;
  userId: string;
  mode?: "normal" | "coding";
  onModeChange?: (mode: AgentMode) => void;
  newChatRequest?: number;
  clearHistoryRequest?: number;
  onCommandHandled?: (command: "new" | "clear") => void;
  avatarVisible?: boolean;
  avatarAnimated?: boolean;
};
export function ChatScreen({
  emergencyLocked,
  onAvatarStateChange,
  onNavigate,
  userId,
  mode = "normal",
  onModeChange,
  newChatRequest = 0,
  clearHistoryRequest = 0,
  onCommandHandled,
}: Props) {
  const { width } = useWindowDimensions();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const store = useRef<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("Tokyo");
  const [folder, setFolder] = useState("All");
  const [folderDraft, setFolderDraft] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const inFlight = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const handledNew = useRef(0);
  const handledClear = useRef(0);
  const active = conversations.find((item) => item.id === activeId);
  const messages = active?.messages || [];
  const mood = (value: AvatarState) => onAvatarStateChange?.(value);
  const replaceStore = (next: Conversation[]) => {
    store.current = next;
    if (mounted.current) setConversations(next);
  };
  useEffect(() => {
    mounted.current = true;
    void AsyncStorage.getItem(`tokyo:${userId}:chat-draft`).then((value) => {
      if (value && mounted.current) {
        setDraft(value);
        void AsyncStorage.removeItem(`tokyo:${userId}:chat-draft`);
      }
    });
    void getConversations(userId)
      .then((items) => {
        if (!mounted.current) return;
        replaceStore(items);
        setActiveId(items[0]?.id || "");
        setLoaded(true);
      })
      .catch((error) => setNotice(error.message));
    void getLocalUserSettings(userId).then((settings) => {
      if (mounted.current) setName(settings.assistant_name);
    });
    return () => {
      mounted.current = false;
      request.current?.abort();
      stopVoice();
    };
  }, [userId]);
  useEffect(() => {
    if (emergencyLocked) {
      request.current?.abort();
      stopVoice();
      mood("warning");
    } else mood("idle");
  }, [emergencyLocked]);
  const persist = async (
    id: string,
    nextMessages: ChatMessage[],
    transient = false,
  ) => {
    const next = store.current.map((item) =>
      item.id === id
        ? {
            ...item,
            messages: nextMessages,
            title:
              item.title === "New conversation"
                ? nextMessages
                    .find((message) => message.role === "user")
                    ?.content.slice(0, 48) || item.title
                : item.title,
            updated_at: new Date().toISOString(),
          }
        : item,
    );
    replaceStore(next);
    if (!transient) await saveConversations(userId, next);
  };
  const newChat = async () => {
    if (inFlight.current) return;
    const item = createConversation();
    const next = [item, ...store.current];
    replaceStore(next);
    setActiveId(item.id);
    setDraft("");
    setEditId(null);
    setNotice("");
    await saveConversations(userId, next);
  };
  useEffect(() => {
    if (!newChatRequest) {
      handledNew.current = 0;
      return;
    }
    if (loaded && !busy && newChatRequest !== handledNew.current) {
      handledNew.current = newChatRequest;
      onCommandHandled?.("new");
      void newChat().catch((error) => setNotice(error.message));
    }
  }, [loaded, busy, newChatRequest]);
  useEffect(() => {
    if (!clearHistoryRequest) {
      handledClear.current = 0;
      return;
    }
    if (!loaded || busy || clearHistoryRequest === handledClear.current) return;
    handledClear.current = clearHistoryRequest;
    onCommandHandled?.("clear");
    void (async () => {
      if (
        !(await confirmAction(
          "Clear chat history?",
          "Permanently remove all local conversations?",
          "Clear",
        ))
      )
        return;
      const item = createConversation();
      replaceStore([item]);
      setActiveId(item.id);
      setDraft("");
      setEditId(null);
      await saveConversations(userId, [item]);
      await logActivity(userId, "chat_history_cleared");
    })().catch((error) => setNotice(error.message));
  }, [loaded, busy, clearHistoryRequest]);
  const run = async (base: ChatMessage[]) => {
    if (inFlight.current || emergencyLocked || !activeId) return;
    inFlight.current = true;
    setBusy(true);
    setNotice("");
    const id = activeId;
    request.current = new AbortController();
    const controller = request.current;
    try {
      const permissions = await getEffectivePermissionSettings(userId);
      if (
        !permissions.chat_only ||
        (mode === "coding" && !permissions.coding_helper)
      )
        throw new Error("Enable the selected mode in Settings permissions.");
      controller.signal.throwIfAborted();
      await persist(id, base);
      const settings = await getLocalUserSettings(userId);
      const action = detectActionIntent({
        text: base.at(-1)?.content || "",
        emergencyLocked,
        permissions,
      });
      if (action) {
        controller.signal.throwIfAborted();
        await persist(id, [
          ...base,
          { id: newId(), role: "action", content: action.description, action },
        ]);
        await logActivity(userId, "action_requested", action.title);
        mood("serious");
        return;
      }
      const memories = permissions.memory_access
        ? await loadMemories(userId)
        : [];
      controller.signal.throwIfAborted();
      const replyId = newId();
      mood("thinking");
      const { reply, memoryIds } = await sendAssistantMessage(
        base,
        memories,
        permissions,
        settings,
        (text) => {
          void persist(
            id,
            [...base, { id: replyId, role: "assistant", content: text }],
            true,
          );
        },
        controller.signal,
        mode,
      );
      await persist(id, [
        ...base,
        {
          id: replyId,
          role: "assistant",
          content: reply,
          memory_ids: memoryIds,
          created_at: new Date().toISOString(),
        },
      ]);
      await logActivity(userId, "chat_response_completed", undefined, {
        memory_count: memoryIds.length,
        mode,
      });
      mood("happy");
    } catch (error) {
      await persist(id, base);
      if (mounted.current)
        setNotice(
          controller.signal.aborted
            ? "Generation stopped. You can retry."
            : error instanceof Error
              ? error.message
              : "Chat failed.",
        );
      mood("error");
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
      request.current = null;
    }
  };
  const slash = (command: string) => {
    setDraft("");
    if (command === "/plan") onNavigate("planner");
    else
      onModeChange?.(
        command === "/code"
          ? "coding"
          : command === "/research"
            ? "research"
            : "study",
      );
  };
  const send = async () => {
    if (!draft.trim() || inFlight.current) return;
    if (["/code", "/research", "/study", "/plan"].includes(draft.trim())) {
      slash(draft.trim());
      return;
    }
    const index = editId
      ? messages.findIndex((message) => message.id === editId)
      : -1;
    const base = index >= 0 ? messages.slice(0, index) : messages;
    const text = draft.trim();
    setDraft("");
    setEditId(null);
    await run([
      ...base,
      {
        id: newId(),
        role: "user",
        content: text,
        created_at: new Date().toISOString(),
      },
    ]);
  };
  const regenerate = () => {
    const index = messages.map((message) => message.role).lastIndexOf("user");
    if (index >= 0) void run(messages.slice(0, index + 1));
  };
  const actionResult = async (action: PendingAction, approve: boolean) => {
    if (busy || inFlight.current || action.status !== "pending") return;
    inFlight.current = true;
    setBusy(true);
    try {
      const permission = await getEffectivePermissionSettings(userId);
      if (emergencyLocked) throw new Error("Tokyo is locked.");
      const current = detectActionIntent({
        text:
          [...messages].reverse().find((message) => message.role === "user")
            ?.content || "",
        permissions: permission,
        emergencyLocked,
      });
      if (approve && (!current || current.kind === "unsupported"))
        throw new Error("This action is no longer permitted.");
      const settings = await getLocalUserSettings(userId);
      const result = approve
        ? await executePendingAction(userId, {
            ...action,
            payload: {
              ...action.payload,
              safeFolder: settings.safe_workspace_folder || "",
            },
          })
        : { ok: false, message: "Action cancelled." };
      const next = messages.map((message) =>
        message.action?.id === action.id
          ? {
              ...message,
              action: {
                ...action,
                status: approve
                  ? result.ok
                    ? ("completed" as const)
                    : ("failed" as const)
                  : ("cancelled" as const),
              },
            }
          : message,
      );
      await persist(activeId, [
        ...next,
        {
          id: newId(),
          role: "assistant",
          content: result.message,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };
  const voice = async (input: boolean) => {
    try {
      const permissions = await getEffectivePermissionSettings(userId);
      if (emergencyLocked || !permissions.voice_placeholder)
        throw new Error("Enable voice access in Settings permissions.");
      if (input) {
        if (
          !(await confirmAction(
            "Use microphone?",
            "Your browser speech service may send audio to its provider for transcription.",
            "Start",
          ))
        )
          return;
        mood("listening");
        startDictation(setDraft, () => mood("idle"), setNotice);
      } else {
        const text = [...messages]
          .reverse()
          .find((message) => message.role === "assistant")?.content;
        if (text) {
          mood("speaking");
          speak(text, () => mood("idle"));
        }
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Voice failed.");
      mood("error");
    }
  };
  const saveMessage = async (message: ChatMessage) => {
    try {
      const permissions = await getEffectivePermissionSettings(userId);
      if (emergencyLocked || !permissions.notes_access)
        throw new Error("Notes access is disabled.");
      await saveLocalNote(userId, {
        title: message.content.slice(0, 60),
        content: message.content,
        source: "chat",
        category: "Other",
        pinned: false,
      });
      setNotice("Saved to Notes.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Save failed.");
    }
  };
  const folders = ["All", ...new Set(conversations.map((item) => item.folder))];
  return (
    <View style={[styles.root, width < 1100 && { flexDirection: "column" }]}>
      {(width >= 1100 || showHistory) && (
        <ScrollView
          style={[
            styles.rail,
            width < 1100 && { width: "100%", maxHeight: 200 },
          ]}
          contentContainerStyle={{ gap: spacing.sm }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.row}>
            <Text style={styles.label}>Conversations</Text>
            <IconButton
              icon="add"
              label="New chat"
              disabled={busy}
              onPress={() => {
                void newChat();
              }}
            />
          </View>
          <View style={styles.row}>
            {folders.map((value) => (
              <Pressable key={value} onPress={() => setFolder(value)}>
                <Text
                  style={[
                    styles.muted,
                    folder === value && { color: colors.primary },
                  ]}
                >
                  {value}
                </Text>
              </Pressable>
            ))}
          </View>
          {conversations
            .filter((item) => folder === "All" || item.folder === folder)
            .map((item) => (
              <Pressable
                key={item.id}
                disabled={busy}
                onPress={() => {
                  setActiveId(item.id);
                  setDraft("");
                  setEditId(null);
                  setNotice("");
                }}
                style={[
                  styles.conversation,
                  activeId === item.id && {
                    backgroundColor: colors.surfaceHover,
                  },
                ]}
              >
                <Text numberOfLines={2} style={styles.text}>
                  {item.title}
                </Text>
              </Pressable>
            ))}
          <TextInput
            accessibilityLabel="Conversation folder"
            value={folderDraft}
            onChangeText={setFolderDraft}
            placeholder="Folder name"
            placeholderTextColor={colors.muted}
            style={styles.folderInput}
          />
          <View style={styles.row}>
            <IconButton
              icon="folder-outline"
              label="Move conversation to folder"
              disabled={busy || !active || !folderDraft.trim()}
              onPress={() => {
                void (async () => {
                  const next = store.current.map((item) =>
                    item.id === activeId
                      ? { ...item, folder: folderDraft.trim() }
                      : item,
                  );
                  replaceStore(next);
                  await saveConversations(userId, next);
                  setFolderDraft("");
                })();
              }}
            />
            <IconButton
              icon="trash-outline"
              label="Delete conversation"
              danger
              disabled={busy || !active}
              onPress={() => {
                void (async () => {
                  if (
                    !(await confirmAction(
                      "Delete conversation?",
                      "Permanently remove this conversation?",
                      "Delete",
                    ))
                  )
                    return;
                  const next = store.current.filter(
                    (item) => item.id !== activeId,
                  );
                  if (!next.length) next.push(createConversation());
                  replaceStore(next);
                  setActiveId(next[0].id);
                  await saveConversations(userId, next);
                })();
              }}
            />
          </View>
        </ScrollView>
      )}
      <View style={styles.panel}>
        <View style={styles.toolbar}>
          <View style={styles.row}>
            {width < 1100 && (
              <IconButton
                icon="time-outline"
                label={
                  showHistory ? "Hide conversations" : "Show conversations"
                }
                onPress={() => setShowHistory(!showHistory)}
              />
            )}
            <Text style={styles.muted}>
              {mode === "coding" ? "Coding assistant" : name}
              {busy ? " · Working" : ""}
            </Text>
          </View>
          <View style={styles.row}>
            <IconButton
              icon="add"
              label="New chat"
              disabled={busy}
              onPress={() => {
                void newChat();
              }}
            />
            <IconButton
              icon="refresh"
              label="Regenerate response"
              disabled={
                busy ||
                emergencyLocked ||
                !messages.some((message) => message.role === "user")
              }
              onPress={regenerate}
            />
            <IconButton
              icon="mic-outline"
              label="Use microphone"
              disabled={busy || emergencyLocked}
              onPress={() => {
                void voice(true);
              }}
            />
            <IconButton
              icon="volume-high-outline"
              label="Read response aloud"
              disabled={busy || emergencyLocked}
              onPress={() => {
                void voice(false);
              }}
            />
            <IconButton
              icon="volume-mute-outline"
              label="Stop voice"
              onPress={() => {
                stopVoice();
                mood("idle");
              }}
            />
          </View>
        </View>
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        ) : null}
        <MessageList
          messages={messages}
          name={name}
          busy={busy}
          locked={emergencyLocked}
          onEdit={(message) => {
            setEditId(message.id);
            setDraft(message.content);
          }}
          onSave={(message) => {
            void saveMessage(message);
          }}
          onAction={(action, approve) => {
            void actionResult(action, approve);
          }}
        />
        {editId ? (
          <Text style={styles.notice}>
            Editing replaces the following replies.
          </Text>
        ) : null}
        <ChatInput
          value={draft}
          onChange={setDraft}
          busy={busy}
          locked={emergencyLocked || !active}
          onSend={() => {
            void send();
          }}
          onStop={() => request.current?.abort()}
          onAttach={() => onNavigate("pdfNotes")}
          onSlash={slash}
        />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, flexDirection: "row" },
  rail: {
    width: 220,
    flexGrow: 0,
    flexShrink: 0,
    borderRightWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  panel: { flex: 1, minWidth: 0, minHeight: 0 },
  toolbar: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    flexWrap: "wrap",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  label: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "600" },
  text: { color: colors.text, fontSize: 13, lineHeight: 20 },
  muted: { color: colors.muted, fontSize: 12 },
  notice: {
    color: colors.warning,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    fontSize: 13,
    lineHeight: 20,
  },
  conversation: { minHeight: 40, padding: spacing.sm, borderRadius: 6 },
  folderInput: {
    color: colors.text,
    borderBottomWidth: 1,
    borderColor: colors.border,
    minHeight: 40,
    padding: spacing.sm,
  },
});
