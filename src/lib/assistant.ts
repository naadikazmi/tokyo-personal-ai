import { sendChatToApi, streamChat } from './api';
import { rankMemories } from './retrieval';
import { recordMemoryAccess } from './localDemo';
import type { ChatMessage, Memory, PermissionSettings, UserSettings } from '../types/app';
export function buildSystemPrompt(settings: UserSettings) {
  return `Tone: ${settings.tone}. Personality: ${settings.assistant_style}. Be specific, truthful, and useful. Never claim an action succeeded unless its approved execution result says so.`;
}
export async function sendAssistantMessage(messages: ChatMessage[], memories: Memory[], permissions: PermissionSettings, settings: UserSettings, onDelta?: (text: string) => void, signal?: AbortSignal, agentMode: 'normal' | 'coding' = 'normal') {
  if (!permissions.chat_only) throw new Error('Chat permission is off. Enable it in Permissions.');
  const selected = permissions.memory_access ? rankMemories(memories, [...messages].reverse().find(m => m.role === 'user')?.content || '') : [];
  if (agentMode === 'coding' && !permissions.coding_helper) throw new Error('Coding access is disabled.');
  const params = { userId: settings.user_id, messages, memories: selected, assistantName: settings.assistant_name, agentMode, personality: `${buildSystemPrompt(settings)}${agentMode === 'coding' ? '\nFocus on software engineering. Explain assumptions, provide complete code blocks with language identifiers, and distinguish verified facts from suggestions.' : ''}` };
  const reply = onDelta ? await streamChat(params, onDelta, signal) : (await sendChatToApi(params)).reply;
  if (selected.length) await recordMemoryAccess(settings.user_id, selected.map(m => m.id));
  return { reply, mode: 'api' as const, memoryIds: selected.map(m => m.id) };
}
