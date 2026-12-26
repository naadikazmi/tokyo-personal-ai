const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type IncomingMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type IncomingMemory = {
  title: string;
  content: string;
  category?: string;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  try {
    // Verify a real signed-in user even if gateway JWT verification is misconfigured.
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const publicKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!token) return json({ error: 'Authentication required.' }, 401);
    if (!supabaseUrl || !publicKey) return json({ error: 'Authentication is not configured.' }, 503);
    const auth = await fetch(new URL('/auth/v1/user', supabaseUrl), {
      headers: { apikey: publicKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!auth.ok || !(await auth.json()).id) return json({ error: 'Invalid session.' }, 401);

    const openAiKey = Deno.env.get('OPENAI_API_KEY');
    const model = Deno.env.get('OPENAI_MODEL') ?? 'gpt-4.1-mini';

    if (!openAiKey) {
      return json({ error: 'OPENAI_API_KEY is not configured.' }, 500);
    }

    const maxBytes = 2 * 1024 * 1024;
    if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return json({ error: 'Request too large.' }, 413);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > maxBytes) return json({ error: 'Request too large.' }, 413);
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid JSON object.' }, 400);
    const messages = sanitizeMessages(body.messages ?? []);
    const memories = sanitizeMemories(body.memories ?? []);
    const systemPrompt =
      typeof body.systemPrompt === 'string'
        ? body.systemPrompt.slice(0, 8000)
        : 'You are Tokyo, a female personal AI assistant. Be calm, concise, practical, privacy-aware, and safety-first. Do not claim to control devices, execute dangerous actions, or bypass permissions. Ask for clarification when needed.';

    const memoryText = memories.length
      ? memories.map((memory) => `- [${memory.category ?? 'Memory'}] ${memory.title}: ${memory.content}`).join('\n')
      : 'No saved memories yet.';

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: AbortSignal.timeout(45000),
      headers: {
        Authorization: `Bearer ${openAiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'system',
            content: `Saved user memories:\n${memoryText}`,
          },
          ...messages,
        ],
      }),
    });

    if (!response.ok) {
      return json({ error: 'AI provider request failed.' }, response.status);
    }

    const data = await response.json();
    const reply = extractText(data);
    return json({ reply });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});

function sanitizeMessages(messages: unknown): IncomingMessage[] {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter((message): message is IncomingMessage => {
      return (
        typeof message === 'object' &&
        message !== null &&
        ((message as IncomingMessage).role === 'user' || (message as IncomingMessage).role === 'assistant') &&
        typeof (message as IncomingMessage).content === 'string'
      );
    })
    .slice(-12);
}

function sanitizeMemories(memories: unknown): IncomingMemory[] {
  if (!Array.isArray(memories)) return [];
  return memories
    .filter((memory): memory is IncomingMemory => {
      return (
        typeof memory === 'object' &&
        memory !== null &&
        typeof (memory as IncomingMemory).title === 'string' &&
        typeof (memory as IncomingMemory).content === 'string'
      );
    })
    .slice(0, 20);
}

function extractText(data: any): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }

  const firstText = data.output
    ?.flatMap((item: any) => item.content ?? [])
    ?.find((content: any) => content.type === 'output_text')?.text;

  return firstText ?? 'I could not produce a response this time.';
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
