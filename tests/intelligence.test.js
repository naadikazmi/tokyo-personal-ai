const test = require('node:test');
const assert = require('node:assert/strict');
const { chunks, retrieve, research } = require('../server/intelligence');
test('document chunks preserve late pages and reject oversize documents', () => {
  const pages = Array.from({ length: 100 }, (_, index) => ({ page: index + 1, text: `Evidence for section ${index + 1}` }));
  assert.equal(chunks(pages).at(-1).page, 100);
  assert.throws(() => chunks([{ page: 1, text: 'a'.repeat(1000000) }]), { status: 413 });
  assert.throws(() => chunks([{ page: 1, text: '' }]), { code: 'OCR_REQUIRED' });
});
test('PDF retrieval returns relevant pages, not arbitrary context', () => {
  const pages = [{ page: 1, text: 'Architecture uses structural systems.' }, { page: 200, text: 'Photosynthesis occurs in plants.' }];
  assert.equal(retrieve(pages, 'Explain photosynthesis')[0].page, 200);
  assert.equal(retrieve(pages, 'unrelated term').length, 0);
});
test('sources-only research does not require or invent AI synthesis', async () => {
  const result = await research({ query: 'Architecture', sourcesOnly: true, deep: true }, {}, async () => [{ title: 'Architecture', url: 'https://example.com/architecture', snippet: 'Retrieved excerpt' }]);
  assert.match(result.report.result.short_summary, /no AI synthesis/);
  assert.match(result.report.result.key_points[0], /Retrieved excerpt/);
  assert.equal(result.report.sources.length, 1);
});
