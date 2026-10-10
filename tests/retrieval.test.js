const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync(require.resolve('../src/lib/retrieval.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const exportsObject = {};
vm.runInNewContext(code, { exports: exportsObject });
const { rankMemories } = exportsObject;
const memory = (id, title, content, extra = {}) => ({ id, title, content, user_id: 'test', tags: [], created_at: '2026-01-01', updated_at: '2026-01-01', enabled: true, ...extra });
test('memory retrieval excludes disabled and unrelated memories', () => {
  const items = [memory('a', 'Architecture', 'Study structures'), memory('b', 'Private architecture', 'Secret', { enabled: false }), memory('c', 'Health', 'Appointments')];
  assert.equal(rankMemories(items, 'What did I tell you about architecture?').map(x => x.id).join(','), 'a');
  assert.equal(rankMemories(items, 'unrelated topic').length, 0);
});
test('stop-word-only requests do not disclose all memories', () => {
  assert.equal(rankMemories([memory('a', 'Private', 'Details')], 'What did you tell me?').length, 0);
});
test('memory search handles legacy missing tags and invalid timestamps', () => {
  const found = rankMemories([memory('a', 'Study goals', 'Architecture', { tags: null, updated_at: '' })], 'What were my study goals?');
  assert.equal(found[0].id, 'a');
});
