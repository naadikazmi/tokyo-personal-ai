const test = require('node:test');
const assert = require('node:assert/strict');
const { records, generate } = require('../server/providers');
async function* bytes(text) { const encoded = new TextEncoder().encode(text); for (let i = 0; i < encoded.length; i += 3) yield encoded.slice(i, i + 3); }
test('SSE parsing survives split frames and Unicode bytes', async () => {
  const output = [];
  for await (const event of records(bytes('data: {"text":"caf\u00e9"}\r\n\r\ndata: [DONE]\n\n'))) output.push(event);
  assert.deepEqual(output, [{ text: 'caf\u00e9' }]);
});
test('NDJSON handles last unterminated line', async () => {
  const output = [];
  for await (const event of records(bytes('{"done":false}\n{"done":true}'), true)) output.push(event);
  assert.deepEqual(output, [{ done: false }, { done: true }]);
});
test('OpenAI streams actual deltas and disables provider storage', async t => {
  const old = process.env.OPENAI_API_KEY; process.env.OPENAI_API_KEY = 'unit-test-not-a-key';
  t.after(() => { if (old === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = old; });
  const deltas = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(JSON.parse(options.body).store, false);
    return new Response('data: {"type":"response.output_text.delta","delta":"Hello"}\n\ndata: {"type":"response.completed"}\n\n');
  });
  assert.equal(await generate({ messages: [{ role: 'user', content: 'Hi' }], onDelta: delta => deltas.push(delta) }), 'Hello');
  assert.deepEqual(deltas, ['Hello']);
});
test('missing providers fail explicitly without fake responses', async () => {
  await assert.rejects(generate({ provider: 'not-a-provider', messages: [] }), { code: 'PROVIDER_NOT_CONFIGURED' });
});
