import type { ActionResult, ChatMessage, Memory, PdfGeneratedNotes, PdfPageText, ResearchReport, SystemHealth } from '../types/app';

import { getSupabase } from './supabase';

const defaultApiBaseUrl = 'http://127.0.0.1:8083';

function safeApiBaseUrl(candidate: string | undefined) {
  if (!candidate) return null;
  try {
    const url = new URL(candidate.trim());
    if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

const runtimeApiBaseUrl =
  typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('apiBaseUrl')?.trim() : undefined;
export const apiBaseUrl =
  safeApiBaseUrl(runtimeApiBaseUrl) || safeApiBaseUrl(process.env.EXPO_PUBLIC_API_BASE_URL) || defaultApiBaseUrl;

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  config: { suppressConsoleError?: boolean } = {},
): Promise<T> {
  let response: Response;
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  // Only cloud-backed routes need a user access token; do not forward refresh tokens.
  const needsSession = path.startsWith('/api/memories') || path.startsWith('/api/avatars') ||
    path.startsWith('/api/activity-logs') || path === '/api/research' ||
    path === '/api/permissions/update' || path === '/api/emergency-lock';
  if (needsSession) {
    const supabase = getSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) headers.set('Authorization', `Bearer ${data.session.access_token}`);
    }
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (error) {
    if (!config.suppressConsoleError) {
      console.error(`API request failed before response: ${path}`, error);
    }
    if (controller.signal.aborted) throw new ApiError('Request timed out. Please try again.', 0, 'API_TIMEOUT');
    throw new ApiError('Local API server is not reachable. Start it with npm run api or npm run dev.', 0, 'API_UNREACHABLE');
  } finally {
    clearTimeout(timeout);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload.error === 'string' ? payload.error : `Request failed with HTTP ${response.status}.`;
    if (!config.suppressConsoleError) {
      console.error(`API request failed: ${path}`, payload);
    }
    throw new ApiError(message, response.status, payload.code);
  }

  return payload as T;
}

export async function getSettingsStatus() {
  return request<SystemHealth>('/api/settings/status');
}

export async function sendChatToApi(params: {
  userId: string;
  messages: ChatMessage[];
  memories: Memory[];
  assistantName: string;
  personality: string;
}) {
  return request<{ reply: string; mode?: 'openai' | 'local' }>(
    '/api/chat',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    { suppressConsoleError: true },
  );
}

export async function runResearchApi(userId: string, query: string) {
  return request<{ report: ResearchReport }>('/api/research', {
    method: 'POST',
    body: JSON.stringify({ userId, query }),
  });
}

export async function testSupabaseApi(userId: string) {
  return request<{ ok: boolean; message: string }>('/api/activity-logs', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, action_type: 'health_check', detail: 'Supabase activity log test' }),
  });
}

export async function executeBackendAction(type: string, payload: Record<string, string>) {
  try {
    return await request<ActionResult>('/api/actions/execute', {
      method: 'POST',
      body: JSON.stringify({ type, payload }),
    });
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Device action failed.' };
  }
}

export async function getBackendActionStatus() {
  return request<{ desktop: boolean; platform: string; safeWorkspace: string; deviceActionsEnabled: boolean }>('/api/actions/status');
}

export async function extractLocalPdfFile(filePath: string) {
  return request<{
    file_name: string;
    file_size: number;
    file_path: string;
    page_count: number;
    pages: PdfPageText[];
  }>('/api/pdf/extract-file', {
    method: 'POST',
    body: JSON.stringify({ filePath }),
  });
}

export async function generatePdfNotesApi(fileName: string, pages: PdfPageText[]) {
  return request<{ notes: PdfGeneratedNotes; mode: 'openai' | 'local' }>('/api/pdf/generate-notes', {
    method: 'POST',
    body: JSON.stringify({ fileName, pages }),
  });
}
