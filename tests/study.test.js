const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { validateDeck } = require('../server/study');
const code = ts.transpileModule(fs.readFileSync(require.resolve('../src/lib/study.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const client = {}; vm.runInNewContext(code, { exports: client });
const question = { id: 'q1', question: 'Two plus two?', options: ['3', '4', '5', '6'], answer: '4' };
test('quiz scores selected answers and identifies weak areas', () => {
  assert.equal(client.gradeQuiz([question], { q1: '4' }).correct, 1);
  const result = client.gradeQuiz([question], {});
  assert.equal(result.correct, 0); assert.equal(result.weakAreas[0], question.question);
});
test('quiz excludes ambiguous or duplicate questions from scoring', () => {
  assert.equal(client.gradeQuiz([question, question], { q1: '4' }).total, 1);
  assert.equal(client.validQuestions([{ ...question, answer: 'not an option' }]).length, 0);
  assert.equal(client.validQuestions([{ ...question, options: ['4', '4'] }]).length, 0);
});
test('legacy letter answers normalize to their option', () => {
  assert.equal(client.correctOption({ ...question, answer: 'B' }), '4');
});
test('server rejects invalid model study output instead of presenting it as a quiz', () => {
  assert.throws(() => validateDeck({}), { code: 'INVALID_MODEL_OUTPUT' });
  assert.throws(() => validateDeck({ flashcards: [], mcqs: [{ ...question, answer: 'wrong' }] }), { code: 'INVALID_MODEL_OUTPUT' });
  assert.throws(() => validateDeck({ flashcards: [], mcqs: [] }), { code: 'INVALID_MODEL_OUTPUT' });
  assert.equal(validateDeck({ flashcards: [], mcqs: [question] }).mcqs[0].answer, '4');
});
