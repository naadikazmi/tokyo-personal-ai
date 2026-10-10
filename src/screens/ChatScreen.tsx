import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TokyoModelStage } from '../components/avatar/TokyoModelStage';
import { PrimaryButton } from '../components/PrimaryButton';
import { detectActionIntent, executePendingAction } from '../lib/actions';
import { sendAssistantMessage } from '../lib/assistant';
import { logActivity } from '../lib/activity';
import { confirmAction } from '../lib/dialogs';
import { createConversation, getConversations, saveConversations, type Conversation } from '../lib/conversations';
import { getLocalUserSettings, newId, saveLocalNote } from '../lib/localDemo';
import { loadMemories } from '../lib/memory';
import { getEffectivePermissionSettings } from '../lib/permissions';
import { startDictation, speak, stopVoice } from '../lib/voice';
import { colors, spacing } from '../lib/theme';
import type { AppTab, AvatarState, ChatMessage, PendingAction } from '../types/app';

type Props = { emergencyLocked: boolean; onAvatarStateChange?: (state: AvatarState) => void; onNavigate: (tab: AppTab) => void; userId: string };
export function ChatScreen({ emergencyLocked, onAvatarStateChange, onNavigate, userId }: Props) {
  const { width } = useWindowDimensions();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const conversationsRef = useRef<Conversation[]>([]);
  const [activeId, setActiveId] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [state, setState] = useState<AvatarState>('idle');
  const [name, setName] = useState('Tokyo');
  const [folder, setFolder] = useState('All');
  const [folderDraft, setFolderDraft] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const inFlight = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const list = useRef<FlatList<ChatMessage>>(null);
  const active = conversations.find(item => item.id === activeId);
  const messages = active?.messages || [];
  const mood = (value: AvatarState) => { if (mounted.current) setState(value); onAvatarStateChange?.(value); };
  useEffect(() => {
    mounted.current = true;
    AsyncStorage.getItem(`tokyo:${userId}:chat-draft`).then(value => { if (value && mounted.current) { setDraft(value); void AsyncStorage.removeItem(`tokyo:${userId}:chat-draft`); } });
    getConversations(userId).then(items => { if (!mounted.current) return; conversationsRef.current = items; setConversations(items); setActiveId(items[0]?.id || ''); }).catch(error => setNotice(error.message));
    getLocalUserSettings(userId).then(settings => { if (mounted.current) setName(settings.assistant_name); });
    return () => { mounted.current = false; request.current?.abort(); stopVoice(); };
  }, [userId]);
  useEffect(() => { if (emergencyLocked) { request.current?.abort(); stopVoice(); mood('warning'); } else mood('idle'); }, [emergencyLocked]);
  const persist = async (id: string, nextMessages: ChatMessage[], transient = false) => {
    const next = conversationsRef.current.map(item => item.id === id ? { ...item, messages: nextMessages, title: item.title === 'New conversation' ? nextMessages.find(m => m.role === 'user')?.content.slice(0, 48) || item.title : item.title, updated_at: new Date().toISOString() } : item);
    conversationsRef.current = next;
    if (mounted.current) setConversations(next);
    if (!transient) await saveConversations(userId, next);
  };
  const run = async (base: ChatMessage[]) => {
    if (inFlight.current || emergencyLocked || !activeId) return;
    inFlight.current = true; setBusy(true); setNotice('');
    const id = activeId;
    request.current = new AbortController();
    try {
      const permissions = await getEffectivePermissionSettings(userId);
      if (!permissions.chat_only) throw new Error('Enable chat in Permissions. Pair the local API in Settings first.');
      await persist(id, base);
      const settings = await getLocalUserSettings(userId);
      const action = detectActionIntent({ text: base.at(-1)?.content || '', emergencyLocked, permissions });
      if (action) { await persist(id, [...base, { id: newId(), role: 'action', content: action.description, action }]); await logActivity(userId, 'action_requested', action.title); mood('serious'); return; }
      const memories = permissions.memory_access ? await loadMemories(userId) : [];
      const replyId = newId(); mood('thinking');
      const { reply, memoryIds } = await sendAssistantMessage(base, memories, permissions, settings, text => { void persist(id, [...base, { id: replyId, role: 'assistant', content: text }], true); }, request.current.signal);
      await persist(id, [...base, { id: replyId, role: 'assistant', content: reply, memory_ids: memoryIds, created_at: new Date().toISOString() }]);
      await logActivity(userId, 'chat_response_completed', undefined, { memory_count: memoryIds.length });
      mood('happy');
    } catch (error) {
      await persist(id, base);
      if (mounted.current) setNotice(request.current?.signal.aborted ? 'Generation stopped. You can retry.' : error instanceof Error ? error.message : 'Chat failed.');
      mood('error');
    } finally { inFlight.current = false; if (mounted.current) setBusy(false); request.current = null; }
  };
  const send = async () => {
    if (!draft.trim() || inFlight.current) return;
    const index = editId ? messages.findIndex(m => m.id === editId) : -1;
    const base = index >= 0 ? messages.slice(0, index) : messages;
    const text = draft.trim(); setDraft(''); setEditId(null);
    await run([...base, { id: newId(), role: 'user', content: text, created_at: new Date().toISOString() }]);
  };
  const regenerate = () => { const index = messages.map(m => m.role).lastIndexOf('user'); if (index >= 0) void run(messages.slice(0, index + 1)); };
  const actionResult = async (action: PendingAction, approve: boolean) => {
    if (busy || inFlight.current || action.status !== 'pending') return;
    inFlight.current = true; setBusy(true);
    try {
      const permission = await getEffectivePermissionSettings(userId);
      if (emergencyLocked) throw new Error('Tokyo is locked.');
      const current = detectActionIntent({ text: [...messages].reverse().find(m => m.role === 'user')?.content || '', permissions: permission, emergencyLocked });
      if (approve && (!current || current.kind === 'unsupported')) throw new Error('This action is no longer permitted.');
      const settings = await getLocalUserSettings(userId);
      const result = approve ? await executePendingAction(userId, { ...action, payload: { ...action.payload, safeFolder: settings.safe_workspace_folder || '' } }) : { ok: false, message: 'Action cancelled.' };
      const next = messages.map(m => m.action?.id === action.id ? { ...m, action: { ...action, status: approve ? result.ok ? 'completed' as const : 'failed' as const : 'cancelled' as const } } : m);
      await persist(activeId, [...next, { id: newId(), role: 'assistant', content: result.message }]);
      if (!approve) await logActivity(userId, 'action_cancelled', action.title);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Action failed.'); }
    finally { setBusy(false); inFlight.current = false; }
  };
  const voice = async (input: boolean) => {
    try {
      const permissions = await getEffectivePermissionSettings(userId);
      if (emergencyLocked || !permissions.voice_placeholder) throw new Error('Enable voice access in Permissions first.');
      if (input) {
        if (!await confirmAction('Use microphone?', 'Your browser speech service may send audio to its provider for transcription. Recording stops after this utterance.', 'Start')) return;
        mood('listening'); startDictation(setDraft, () => mood('idle'), setNotice);
        await logActivity(userId, 'voice_input_started', undefined, { permission_used: 'voice_placeholder' });
      } else {
        const text = [...messages].reverse().find(m => m.role === 'assistant')?.content;
        if (!text) return;
        mood('speaking'); speak(text, () => mood('idle'));
        await logActivity(userId, 'voice_playback_started');
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Voice failed.'); mood('error'); }
  };
  const newChat = async () => {
    const item = createConversation(); const next = [item, ...conversationsRef.current];
    conversationsRef.current = next; setConversations(next); setActiveId(item.id); setDraft(''); setEditId(null); await saveConversations(userId, next);
  };
  const folders = ['All', ...new Set(conversations.map(c => c.folder))];
  return <View style={[styles.root, width < 1000 && styles.stacked]}>
    {width < 1000 && <PrimaryButton tone="neutral" title={showHistory ? 'Hide conversations' : 'Conversations'} onPress={() => setShowHistory(!showHistory)} />}
    {(width >= 1000 || showHistory) &&
    <ScrollView style={[styles.rail, { flexGrow: 0, flexShrink: 0 }, width < 1000 && styles.smallRail]} contentContainerStyle={{ gap: spacing.sm }}>
      {width >= 1000 ? <TokyoModelStage state={state} animated /> : null}
      <PrimaryButton title="New conversation" disabled={busy} onPress={newChat} />
      <View style={styles.row}>{folders.map(value => <Pressable key={value} onPress={() => setFolder(value)}><Text style={[styles.muted, folder === value && styles.selected]}>{value}</Text></Pressable>)}</View>
      <FlatList data={conversations.filter(c => folder === 'All' || c.folder === folder)} keyExtractor={item => item.id} style={width < 1000 ? { maxHeight: 90 } : { maxHeight: 230 }} renderItem={({ item }) => <Pressable disabled={busy} onPress={() => { setActiveId(item.id); setDraft(''); setEditId(null); setNotice(''); }} style={[styles.conversation, activeId === item.id && styles.active]}><Text numberOfLines={2} style={styles.text}>{item.title}</Text></Pressable>} />
      <TextInput accessibilityLabel="Conversation folder" placeholder="Move to folder" placeholderTextColor={colors.muted} value={folderDraft} onChangeText={setFolderDraft} style={styles.field} />
      <PrimaryButton title="Move conversation" tone="neutral" disabled={busy || !active || !folderDraft.trim()} onPress={async () => { const next = conversationsRef.current.map(c => c.id === activeId ? { ...c, folder: folderDraft.trim() } : c); conversationsRef.current = next; setConversations(next); await saveConversations(userId, next); setFolderDraft(''); }} />
      <PrimaryButton title="AI settings" tone="neutral" onPress={() => onNavigate('settings')} />
    </ScrollView>}
    <View style={styles.panel}>
      <View style={styles.header}><Text style={styles.heading}>{name}</Text><Text style={styles.muted}>{busy ? 'Working' : emergencyLocked ? 'Locked' : 'Ready'}</Text></View>
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      <FlatList ref={list} data={messages} keyExtractor={item => item.id} style={{ flex: 1 }} contentContainerStyle={styles.messages} onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })} ListEmptyComponent={<Text style={styles.muted}>Start a conversation.</Text>} renderItem={({ item }) => <View style={[styles.bubble, item.role === 'user' && styles.userBubble]}>
        <Text style={styles.label}>{item.role === 'user' ? 'You' : item.role === 'action' ? 'Approval required' : name}</Text>
        <Text selectable style={styles.text}>{item.content}</Text>
        {item.memory_ids?.length ? <Text style={styles.muted}>{item.memory_ids.length} relevant memories used</Text> : null}
        {item.action ? <><Text style={styles.muted}>{item.action.status} | {item.action.risk_level} risk</Text>{item.action.status === 'pending' ? <View style={styles.row}>{item.action.kind !== 'unsupported' ? <PrimaryButton title="Approve" disabled={busy || emergencyLocked} onPress={() => actionResult(item.action!, true)} /> : null}<PrimaryButton title="Cancel" tone="neutral" disabled={busy} onPress={() => actionResult(item.action!, false)} /></View> : null}</> : <View style={styles.row}>
          {item.role === 'user' ? <Pressable disabled={busy} onPress={() => { setEditId(item.id); setDraft(item.content); }}><Text style={styles.link}>Edit</Text></Pressable> : <Pressable disabled={busy} onPress={async () => { await saveLocalNote(userId, { title: item.content.slice(0, 60), content: item.content, source: 'chat', category: 'Other', pinned: false }); setNotice('Saved to Notes.'); }}><Text style={styles.link}>Save to Notes</Text></Pressable>}
        </View>}
      </View>} />
      <View style={styles.row}><PrimaryButton title="Microphone" tone="neutral" disabled={busy || emergencyLocked} onPress={() => voice(true)} /><PrimaryButton title="Read aloud" tone="neutral" disabled={busy || emergencyLocked} onPress={() => voice(false)} /><PrimaryButton title="Stop voice" tone="neutral" onPress={() => { stopVoice(); mood('idle'); }} /><PrimaryButton title="Regenerate" tone="neutral" disabled={busy || emergencyLocked || !messages.some(m => m.role === 'user')} onPress={regenerate} /></View>
      {editId ? <Text style={styles.muted}>Editing this message replaces its following replies.</Text> : null}
      <View style={styles.composer}><TextInput accessibilityLabel="Message Tokyo" multiline placeholder="Message Tokyo..." placeholderTextColor={colors.muted} value={draft} editable={!busy && !emergencyLocked} onChangeText={setDraft} style={styles.input} />{busy ? <PrimaryButton title="Stop" tone="danger" onPress={() => request.current?.abort()} /> : <PrimaryButton title={editId ? 'Save & resend' : 'Send'} disabled={!draft.trim() || emergencyLocked || !active} onPress={send} />}</View>
      <PrimaryButton title="Delete conversation" tone="neutral" disabled={busy || !active} onPress={async () => { if (!await confirmAction('Delete conversation?', 'This permanently removes this local conversation.', 'Delete')) return; const next = conversationsRef.current.filter(c => c.id !== activeId); if (!next.length) next.push(createConversation()); conversationsRef.current = next; setConversations(next); setActiveId(next[0].id); await saveConversations(userId, next); }} />
    </View>
  </View>;
}
const styles = StyleSheet.create({ root: { flex: 1, flexDirection: 'row', minHeight: 0 }, stacked: { flexDirection: 'column' }, rail: { width: 290, padding: spacing.md, gap: spacing.sm, borderRightWidth: 1, borderColor: colors.border }, smallRail: { width: '100%', maxHeight: 220 }, panel: { flex: 1, minWidth: 0, padding: spacing.md, gap: spacing.sm }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, heading: { color: colors.text, fontSize: 22, fontWeight: '700' }, messages: { gap: spacing.md, paddingVertical: spacing.md }, bubble: { padding: spacing.md, backgroundColor: colors.surface, borderRadius: 8, gap: spacing.sm, maxWidth: '96%', alignSelf: 'flex-start' }, userBubble: { backgroundColor: colors.surfaceAlt, alignSelf: 'flex-end' }, label: { color: colors.muted, fontSize: 12, fontWeight: '700' }, text: { color: colors.text, lineHeight: 23, fontSize: 15 }, muted: { color: colors.muted, fontSize: 12, lineHeight: 18 }, link: { color: colors.primary }, selected: { color: colors.primary }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }, composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }, input: { flex: 1, minHeight: 70, maxHeight: 180, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 6, padding: spacing.md }, field: { color: colors.text, borderBottomWidth: 1, borderColor: colors.border, padding: spacing.sm }, notice: { color: colors.warning, lineHeight: 21 }, conversation: { padding: spacing.sm, borderLeftWidth: 2, borderColor: 'transparent' }, active: { borderColor: colors.primary, backgroundColor: colors.surface } });
