// Explicit UI-test fixture. Never imported by the application or packaged build.
if (process.env.TOKYO_TEST_PREVIEW !== '1') throw new Error('This server is only for isolated UI tests.');
process.env.OPENAI_API_KEY = 'test-fixture-not-a-secret';
process.env.TOKYO_DATA_DIR = require('node:path').join(__dirname, '..', '.tokyo-runtime', 'ui-test-data');
process.env.TOKYO_ALLOWED_ORIGINS = 'http://localhost:8088';
const deck = {
  flashcards: [{ question: 'What is a prime number?', answer: 'A whole number greater than one with exactly two positive divisors.' }, { question: 'What is two plus two?', answer: 'Four.' }],
  mcqs: [{ question: 'What is two plus two?', options: ['3', '4', '5', '6'], answer: '4' }, { question: 'Which number is prime?', options: ['4', '6', '7', '9'], answer: '7' }],
};
global.fetch = async url => {
  if (url !== 'https://api.openai.com/v1/responses') throw new Error('External calls are disabled in this test fixture.');
  return new Response(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: JSON.stringify(deck) })}\n\ndata: {"type":"response.completed"}\n\n`);
};
require('../server').startServer({ preferredPort: 23200 });
