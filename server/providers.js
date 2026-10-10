const { fail } = require('./security');

function providers() {
  return [
    { id: 'openai', name: 'OpenAI', model: process.env.OPENAI_MODEL || 'gpt-4.1-mini', configured: Boolean(process.env.OPENAI_API_KEY), local: false },
    { id: 'claude', name: 'Claude', model: process.env.ANTHROPIC_MODEL || '', configured: Boolean(process.env.ANTHROPIC_API_KEY), local: false },
    { id: 'gemini', name: 'Gemini', model: process.env.GEMINI_MODEL || '', configured: Boolean(process.env.GEMINI_API_KEY), local: false },
    { id: 'ollama', name: 'Ollama', model: process.env.OLLAMA_MODEL || '', configured: Boolean(process.env.OLLAMA_MODEL), local: true },
  ];
}

async function* records(body, ndjson = false) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true }).replace(/\r/g, '');
    if (buffer.length > 2000000) throw fail('Provider event exceeded the size limit.', 502);
    let boundary;
    const separator = ndjson ? '\n' : '\n\n';
    while ((boundary = buffer.indexOf(separator)) !== -1) {
      const frame = buffer.slice(0, boundary); buffer = buffer.slice(boundary + separator.length);
      const data = ndjson ? frame : frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
      if (data.trim() && data !== '[DONE]') yield JSON.parse(data);
    }
  }
  if (ndjson && buffer.trim()) yield JSON.parse(buffer);
}

async function generate({ messages, provider = 'openai', model, signal, onDelta, json = false }) {
  const config = providers().find(item => item.id === provider);
  if (!config || !config.configured) throw fail(`Configure ${config?.name || provider} in the server .env file, or select a configured provider in Settings.`, 503, 'PROVIDER_NOT_CONFIGURED');
  model = String(model || config.model).trim();
  if (!model || model.length > 120 || !/^[a-zA-Z0-9_.:/-]+$/.test(model)) throw fail('Set a valid model name in Settings or the server environment.', 400, 'MODEL_REQUIRED');
  const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const conversation = messages.filter(m => m.role !== 'system');
  const headers = { 'Content-Type': 'application/json' };
  let url;
  let body;
  if (provider === 'openai') {
    url = 'https://api.openai.com/v1/responses'; headers.Authorization = `Bearer ${process.env.OPENAI_API_KEY}`;
    body = { model, instructions: system, input: conversation, store: false, stream: true, max_output_tokens: 6500, ...(json ? { text: { format: { type: 'json_object' } } } : {}) };
  } else if (provider === 'claude') {
    url = 'https://api.anthropic.com/v1/messages'; headers['x-api-key'] = process.env.ANTHROPIC_API_KEY; headers['anthropic-version'] = '2023-06-01';
    body = { model, system, messages: conversation, max_tokens: 6500, stream: true };
  } else if (provider === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    headers['x-goog-api-key'] = process.env.GEMINI_API_KEY;
    body = { systemInstruction: { parts: [{ text: system }] }, contents: conversation.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), generationConfig: { maxOutputTokens: 6500, ...(json ? { responseMimeType: 'application/json' } : {}) } };
  } else {
    const host = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(host.hostname)) throw fail('Ollama must use a loopback address.', 400);
    url = new URL('/api/chat', host).href;
    body = { model, messages, stream: true, ...(json ? { format: 'json' } : {}) };
  }
  const timeout = AbortSignal.timeout(180000);
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw fail(`${config.name}: ${data.error?.message || data.error || `HTTP ${response.status}`}`, response.status === 401 ? 502 : response.status, 'PROVIDER_ERROR');
  }
  let text = '';
  let completed = false;
  for await (const event of records(response.body, provider === 'ollama')) {
    if (event.error || event.type === 'response.failed' || event.type === 'error') throw fail(event.error?.message || event.response?.error?.message || 'Provider generation failed.', 502, 'PROVIDER_ERROR');
    if (event.type === 'response.incomplete') throw fail('The model reached its output limit. Try a smaller request.', 502, 'INCOMPLETE_RESPONSE');
    let delta = '';
    if (provider === 'openai') { if (event.type === 'response.output_text.delta') delta = event.delta || ''; if (event.type === 'response.completed') completed = true; }
    if (provider === 'claude') { if (event.type === 'content_block_delta') delta = event.delta?.text || ''; if (event.type === 'message_stop') completed = true; }
    if (provider === 'gemini') { delta = (event.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join(''); if (event.candidates?.[0]?.finishReason === 'STOP') completed = true; }
    if (provider === 'ollama') { delta = event.message?.content || ''; if (event.done) completed = true; }
    text += delta;
    if (text.length > 150000) throw fail('Response exceeded the output limit.', 502);
    if (delta && onDelta) onDelta(delta);
  }
  if (!completed || !text.trim()) throw fail('The provider stream ended without a complete answer.', 502, 'INCOMPLETE_RESPONSE');
  return text.trim();
}

module.exports = { generate, providers, records };
