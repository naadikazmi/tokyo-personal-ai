import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocalChatMessages, newId } from './localDemo';
import type { ChatMessage } from '../types/app';
export type Conversation = { id: string; title: string; folder: string; messages: ChatMessage[]; updated_at: string };
export const createConversation = (): Conversation => ({ id: newId(), title: 'New conversation', folder: 'General', messages: [], updated_at: new Date().toISOString() });
export async function getConversations(userId: string): Promise<Conversation[]> {
  const value = await AsyncStorage.getItem(`tokyo:${userId}:conversations`);
  if (value) return JSON.parse(value);
  const legacy = await getLocalChatMessages(userId);
  return [{ ...createConversation(), title: legacy.length ? 'Previous conversation' : 'New conversation', messages: legacy }];
}
export async function saveConversations(userId: string, conversations: Conversation[]) {
  await AsyncStorage.setItem(`tokyo:${userId}:conversations`, JSON.stringify(conversations));
}
