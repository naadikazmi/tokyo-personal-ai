import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Screen } from '../components/Screen';
import { PrimaryButton } from '../components/PrimaryButton';
import { getLocalMemories, saveLocalMemory, toggleLocalMemory } from '../lib/localDemo';
import { loadMemories, removeMemory, syncMemories } from '../lib/memory';
import { rankMemories } from '../lib/retrieval';
import { confirmAction } from '../lib/dialogs';
import { logActivity } from '../lib/activity';
import { colors, spacing } from '../lib/theme';
import type { Memory } from '../types/app';
const categories: NonNullable<Memory['category']>[] = ['Personal', 'Work', 'Study', 'Ideas', 'Projects', 'Health', 'Research'];
export function PersistentMemoriesScreen({ userId }: { userId: string }) {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [category, setCategory] = useState<NonNullable<Memory['category']>>('Personal');
  const [importance, setImportance] = useState('5');
  const [editing, setEditing] = useState<string>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [timeline, setTimeline] = useState(false);
  useEffect(() => { getLocalMemories(userId).then(setMemories); loadMemories(userId).then(setMemories).catch(error => setNotice(error.message)); }, [userId]);
  const visible = useMemo(() => search.trim() ? rankMemories(memories, search, 100, true) : [...memories].sort((a, b) => timeline ? b.created_at.localeCompare(a.created_at) : b.updated_at.localeCompare(a.updated_at)), [memories, search, timeline]);
  const reset = () => { setTitle(''); setContent(''); setTags(''); setImportance('5'); setEditing(undefined); };
  const save = async () => {
    if (!title.trim() || !content.trim()) { setNotice('Add a title and memory content.'); return; }
    const score = Number(importance);
    if (!Number.isFinite(score) || score < 1 || score > 10) { setNotice('Importance must be between 1 and 10.'); return; }
    setBusy(true);
    try { setMemories(await saveLocalMemory(userId, { title: title.trim(), content: content.trim(), tags: tags.split(',').map(t => t.trim()).filter(Boolean), source: 'manual', category, importance: score }, editing)); await logActivity(userId, editing ? 'memory_updated' : 'memory_created', title); reset(); setNotice('Saved locally.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Save failed.'); }
    finally { setBusy(false); }
  };
  return <Screen>
    <Text style={styles.heading}>Memories</Text>
    <TextInput accessibilityLabel="Search memories" placeholder="What were my study goals?" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={styles.input} />
    <View style={styles.row}><PrimaryButton title={timeline ? 'Recent changes' : 'Timeline'} tone="neutral" onPress={() => setTimeline(!timeline)} /><PrimaryButton title="Sync with cloud" tone="neutral" disabled={busy} onPress={async () => { if (!await confirmAction('Sync memories?', 'Upload local memories to your Supabase account and synchronize deletions?', 'Sync')) return; setBusy(true); try { await syncMemories(userId); setMemories(await loadMemories(userId)); setNotice('Cloud synchronization complete.'); } catch (error) { setNotice(error instanceof Error ? error.message : 'Sync failed.'); } finally { setBusy(false); } }} /></View>
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
    <View style={styles.form}>
      <TextInput accessibilityLabel="Memory title" placeholder="Title" placeholderTextColor={colors.muted} value={title} onChangeText={setTitle} style={styles.input} />
      <TextInput accessibilityLabel="Memory content" placeholder="What should Tokyo remember?" placeholderTextColor={colors.muted} value={content} onChangeText={setContent} multiline style={[styles.input, { minHeight: 100 }]} />
      <View style={styles.row}>{categories.map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: category === value }} onPress={() => setCategory(value)}><Text style={[styles.text, category === value && styles.selected]}>{value}</Text></Pressable>)}</View>
      <TextInput accessibilityLabel="Memory tags" placeholder="Tags, separated by commas" placeholderTextColor={colors.muted} value={tags} onChangeText={setTags} style={styles.input} />
      <Text style={styles.text}>Importance (1-10)</Text><TextInput accessibilityLabel="Memory importance" keyboardType="numeric" value={importance} onChangeText={setImportance} style={styles.input} />
      <View style={styles.row}><PrimaryButton title={editing ? 'Update memory' : 'Save memory'} disabled={busy} onPress={save} />{editing ? <PrimaryButton title="Cancel edit" tone="neutral" onPress={reset} /> : null}</View>
    </View>
    {visible.length === 0 ? <Text style={styles.text}>No matching memories.</Text> : null}
    {visible.map(memory => <View key={memory.id} style={styles.item}>
      <Text style={styles.headingSmall}>{memory.title}</Text><Text style={styles.meta}>{memory.category || 'Personal'} | Importance {memory.importance || 5} | {new Date(timeline ? memory.created_at : memory.updated_at).toLocaleDateString()} | {memory.enabled === false ? 'Excluded from AI' : 'Available to AI'}</Text>
      <Text selectable style={styles.text}>{memory.content}</Text><Text style={styles.meta}>{memory.tags.join(', ')}{memory.last_accessed_at ? ` | Last used ${new Date(memory.last_accessed_at).toLocaleString()}` : ''}</Text>
      <View style={styles.row}><PrimaryButton title="Edit" tone="neutral" onPress={() => { setEditing(memory.id); setTitle(memory.title); setContent(memory.content); setTags(memory.tags.join(', ')); setCategory(memory.category || 'Personal'); setImportance(String(memory.importance || 5)); }} /><PrimaryButton title={memory.enabled === false ? 'Include in AI' : 'Exclude from AI'} tone="neutral" onPress={async () => { setMemories(await toggleLocalMemory(userId, memory.id)); await logActivity(userId, 'memory_toggled', memory.title); }} /><PrimaryButton title="Delete" tone="danger" onPress={async () => { if (!await confirmAction('Delete memory?', memory.title, 'Delete')) return; await removeMemory(userId, memory.id); setMemories(await getLocalMemories(userId)); await logActivity(userId, 'memory_deleted', memory.title); }} /></View>
    </View>)}
  </Screen>;
}
const styles = StyleSheet.create({ heading: { color: colors.text, fontSize: 24, fontWeight: '700' }, headingSmall: { color: colors.text, fontSize: 17, fontWeight: '700' }, text: { color: colors.text, lineHeight: 23 }, meta: { color: colors.muted, fontSize: 12, lineHeight: 20 }, input: { color: colors.text, padding: spacing.md, marginVertical: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: 6, backgroundColor: colors.surface }, form: { paddingVertical: spacing.lg, gap: spacing.sm, borderBottomWidth: 1, borderColor: colors.border }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }, item: { borderBottomWidth: 1, borderColor: colors.border, paddingVertical: spacing.lg, gap: spacing.sm }, selected: { color: colors.primary, fontWeight: '700' }, notice: { color: colors.warning, paddingVertical: spacing.sm } });
