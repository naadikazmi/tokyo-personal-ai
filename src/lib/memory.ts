import { getSupabase } from './supabase';
import { getLocalMemories, isDemoUserId, newId, replaceLocalMemories } from './localDemo';
import type { Memory } from '../types/app';
import AsyncStorage from '@react-native-async-storage/async-storage';
const tombstoneKey = (userId: string) => `tokyo:${userId}:deleted-memories`;
async function deletedIds(userId: string): Promise<string[]> { return JSON.parse(await AsyncStorage.getItem(tombstoneKey(userId)) || '[]'); }
export async function removeMemory(userId: string, id: string) {
  await AsyncStorage.setItem(tombstoneKey(userId), JSON.stringify([...new Set([...await deletedIds(userId), id])]));
  await replaceLocalMemories(userId, (await getLocalMemories(userId)).filter(memory => memory.id !== id));
}

export async function loadMemories(userId: string) {
  const local = await getLocalMemories(userId);
  const client = getSupabase();
  if (!client || isDemoUserId(userId)) return local;
  const { data, error } = await client.from('memories').select('*').eq('user_id', userId);
  if (error || !data) return local;
  const merged = new Map<string, Memory>(local.map(memory => [memory.id, memory]));
  const deleted = new Set(await deletedIds(userId));
  for (const remote of data as Memory[]) {
    if (deleted.has(remote.id)) continue;
    const previous = merged.get(remote.id);
    if (!previous || remote.updated_at > previous.updated_at) merged.set(remote.id, remote);
  }
  return replaceLocalMemories(userId, [...merged.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
}

export async function syncMemories(userId: string) {
  const client = getSupabase();
  if (!client || isDemoUserId(userId)) throw new Error('Sign in to Supabase before syncing.');
  const deleted = await deletedIds(userId);
  for (const id of deleted.filter(value => /^[a-f\d-]{36}$/i.test(value))) {
    const { error } = await client.from('memories').delete().eq('user_id', userId).eq('id', id);
    if (error) throw new Error(error.message);
  }
  await AsyncStorage.setItem(tombstoneKey(userId), '[]');
  const memories = (await loadMemories(userId)).map(memory => ({ ...memory, id: /^[a-f\d-]{36}$/i.test(memory.id) ? memory.id : newId() }));
  // Persist generated IDs before uploading so retries target the same records.
  await replaceLocalMemories(userId, memories);
  if (!memories.length) return;
  const { error } = await client.from('memories').upsert(memories.map(({ last_accessed_at, ...memory }) => memory), { onConflict: 'id' });
  if (error) throw new Error(`Cloud sync failed: ${error.message}. Local memories are retained.`);
}
