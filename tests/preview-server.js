// Explicit UI-test fixture. Never imported by the application or packaged build.
if (process.env.TOKYO_TEST_PREVIEW !== '1') throw new Error('This server is only for isolated UI tests.');
process.env.OPENAI_API_KEY = 'test-fixture-not-a-secret';
process.env.TOKYO_DATA_DIR = require('node:path').join(__dirname, '..', '.tokyo-runtime', 'ui-test-data');
process.env.TOKYO_ALLOWED_ORIGINS = 'http://localhost:8088';
const deck = {
  flashcards: [{ question: 'What is a prime number?', answer: 'A whole number greater than one with exactly two positive divisors.' }, { question: 'What is two plus two?', answer: 'Four.' }],
  mcqs: [{ question: 'What is two plus two?', options: ['3', '4', '5', '6'], answer: '4' }, { question: 'Which number is prime?', options: ['4', '6', '7', '9'], answer: '7' }],
};
global.fetch = async (url, options) => {
  if (url !== 'https://api.openai.com/v1/responses') throw new Error('External calls are disabled in this test fixture.');
  const request = JSON.parse(options.body);
  const answer = request.text ? JSON.stringify(deck) : '# UI test response\n\nThis is **isolated fixture data**, not a live AI answer.\n\n```typescript\nconst answer: number = 42;\n```\n\n- Markdown rendering\n- Streaming controls';
  const encoder = new TextEncoder();
  let timer;
  return new Response(new ReadableStream({
    start(controller) {
      let offset = 0;
      const tick = () => {
        if (options.signal?.aborted) { controller.error(new Error('Fixture request cancelled.')); return; }
        if (offset >= answer.length) { controller.enqueue(encoder.encode('data: {"type":"response.completed"}\n\n')); controller.close(); return; }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: answer.slice(offset, offset + 20) })}\n\n`));
        offset += 20; timer = setTimeout(tick, 150);
      };
      tick();
    },
    cancel() { clearTimeout(timer); },
  }));
};
const api = require('../server');
api.security.update({ locked: false, permissions: { chat_only: true, coding_helper: true, study_mode: true, pdf_processing: true } });
require('node:fs').writeFileSync(require('node:path').join(__dirname, '..', '.tokyo-runtime', 'refactor-fixture.pdf'), require('./pdf-fixture')());
api.startServer({ preferredPort: 23200 });
