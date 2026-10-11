import { fetch as streamingFetch } from 'expo/fetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ActionResult, ChatMessage, Memory, PdfGeneratedNotes, PdfPageText, PermissionSettings, ResearchReport, SystemHealth } from '../types/app';

const runtimeUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('apiBaseUrl') : null;
export const apiBaseUrl = (runtimeUrl || process.env.EXPO_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8083').replace(/\/$/, '');
const localUrl = new URL(apiBaseUrl);
if (!['localhost', '127.0.0.1', '[::1]'].includes(localUrl.hostname) || localUrl.protocol !== 'http:') throw new Error('Tokyo requires a local API address.');
let sessionToken = '';
const sessionKey = `tokyo:api-session:${apiBaseUrl}`;
const controllers = new Set<AbortController>();
export function cancelAIRequests() { for (const controller of controllers) controller.abort(); }
export type AIConfig = { provider: 'openai' | 'claude' | 'gemini' | 'ollama'; model: string };
export async function getAIConfig(): Promise<AIConfig> {
  const raw = await AsyncStorage.getItem('tokyo:ai-config');
  try { return raw ? JSON.parse(raw) : { provider: 'openai', model: '' }; } catch { return { provider: 'openai', model: '' }; }
}
export async function saveAIConfig(value: AIConfig) { await AsyncStorage.setItem('tokyo:ai-config', JSON.stringify(value)); }
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); this.name = 'ApiError'; }
}
async function token() {
  if (typeof window !== 'undefined' && window.tokyoDesktop?.getSession) {
    const session = await window.tokyoDesktop.getSession();
    if (session) return session.token;
  }
  try { return sessionToken || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(sessionKey) || '' : ''); }
  catch { return sessionToken; }
}
export async function pairApi(code: string) {
  const result = await request<{ token: string }>('/api/session', { method: 'POST', body: JSON.stringify({ code: code.trim() }) });
  sessionToken = result.token;
  try { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(sessionKey, result.token); } catch { /* Memory-only pairing still works. */ }
}
async function request<T>(route: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), route.includes('generate-notes') ? 900000 : 240000);
  controllers.add(controller);
  try {
    const response = await fetch(`${apiBaseUrl}${route}`, { ...options, signal: options.signal || controller.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}`, ...options.headers } });
    const payload = await response.json();
    if (!response.ok) throw new ApiError(payload.error || `HTTP ${response.status}`, response.status, payload.code);
    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') throw new ApiError('Request cancelled or timed out.', 0, 'CANCELLED');
    throw new ApiError('The local API is unavailable. Start Tokyo and pair it in Settings.', 0, 'API_UNREACHABLE');
  } finally { clearTimeout(timeout); controllers.delete(controller); }
}
const post = <T>(route: string, body: unknown) => request<T>(route, { method: 'POST', body: JSON.stringify(body) });
export const getSettingsStatus = () => request<SystemHealth & { providers: Array<{ id: AIConfig['provider']; name: string; model: string; configured: boolean; local: boolean }> }>('/api/settings/status');
export type SecurityState = { locked: boolean; permissions: PermissionSettings; workspace: string };
export const getSecurityState = () => request<SecurityState>('/api/security');
export const updateSecurity = (patch: Partial<SecurityState>) => post<SecurityState>('/api/security', patch);
export const getAuditLogs = () => request<{ logs: Array<{ id: string; created_at: string; action_type: string; result: string; permission_used: string | null; detail: string }> }>('/api/audit');
type ChatParams = { userId: string; messages: ChatMessage[]; memories: Memory[]; assistantName: string; personality: string; agentMode?: 'normal' | 'coding' };
export async function sendChatToApi(params: ChatParams) { return post<{ reply: string; mode: 'ai' }>('/api/chat', { ...params, ...await getAIConfig() }); }
export async function streamChat(params: ChatParams, onDelta: (text: string) => void, signal?: AbortSignal) {
  const controller = new AbortController();
  controllers.add(controller);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timeout = setTimeout(abort, 240000);
  try {
    const response = await streamingFetch(`${apiBaseUrl}/api/chat/stream`, { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` }, body: JSON.stringify({ ...params, ...await getAIConfig() }) });
    if (!response.ok) { const body = await response.json(); throw new ApiError(body.error || 'Chat failed.', response.status, body.code); }
    const reader = response.body?.getReader();
    if (!reader) throw new Error('This runtime does not support streaming.');
    const decoder = new TextDecoder();
    let buffer = ''; let reply = ''; let done = false;
    try {
      while (true) {
        const part = await reader.read(); if (part.done) break;
        buffer += decoder.decode(part.value, { stream: true });
        let end;
        while ((end = buffer.indexOf('\n\n')) !== -1) {
          const frame = buffer.slice(0, end); buffer = buffer.slice(end + 2);
          const line = frame.split('\n').find(item => item.startsWith('data: '));
          if (!line) continue;
          const event = JSON.parse(line.slice(6));
          if (event.error) throw new Error(event.error);
          if (event.delta) { reply += event.delta; onDelta(reply); }
          if (event.done) { done = true; reply = event.reply; }
        }
      }
      if (!done) throw new Error('The response was interrupted. Retry generation.');
      return reply;
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', abort); controllers.delete(controller); }
}
export type ResearchSource = 'default' | 'wikipedia' | 'openlibrary';
export async function runResearchApi(userId: string, query: string, deep = false, previous = '', sourcesOnly = false, source: ResearchSource = 'default') { return post<{ report: ResearchReport }>('/api/research', { userId, query, deep, previous, sourcesOnly, searchProvider: source === 'default' ? undefined : source, ...await getAIConfig() }); }
export async function testSupabaseApi(_userId: string): Promise<{ ok: boolean; message: string }> { throw new Error('Use your signed-in session to verify cloud synchronization.'); }
export async function executeBackendAction(type: string, payload: Record<string, string>) {
  const { approvalId } = await post<{ approvalId: string }>('/api/actions/approve', { type, payload });
  return post<ActionResult>('/api/actions/execute', { type, payload, approvalId });
}
export const getBackendActionStatus = () => request<{ desktop: boolean; platform: string; safeWorkspace: string }>('/api/actions/status');
export async function extractLocalPdfFile(filePath: string) {
  const { approvalId } = await post<{ approvalId: string }>('/api/actions/approve', { type: 'extract_pdf', payload: { filePath } });
  return post<{ file_name: string; file_size: number; file_path: string; page_count: number; pages: PdfPageText[] }>('/api/pdf/extract-file', { filePath, approvalId });
}
export async function generatePdfNotesApi(fileName: string, pages: PdfPageText[], cloudConsent = false) { return post<{ notes: PdfGeneratedNotes; mode: string }>('/api/pdf/generate-notes', { fileName, pages, cloudConsent, ...await getAIConfig() }); }
export async function askPdfApi(pages: PdfPageText[], question: string, cloudConsent: boolean) { return post<{ answer: string; pages: number[] }>('/api/pdf/question', { pages, question, cloudConsent, ...await getAIConfig() }); }
export async function generateText(kind: 'study' | 'coding' | 'clipboard', mode: string, prompt: string) { return post<{ text: string }>('/api/generate', { kind, mode, prompt, ...await getAIConfig() }); }
export async function generateStudyDeck(topic: string) { return post<Pick<PdfGeneratedNotes, 'flashcards' | 'mcqs'>>('/api/study/deck', { topic, ...await getAIConfig() }); }
