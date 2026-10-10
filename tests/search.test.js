const test = require('node:test');
const assert = require('node:assert/strict');
const { searchWeb } = require('../server/search');
test('Wikipedia search needs no key and preserves source links', async t => {
  const old = process.env.RESEARCH_PROVIDER; process.env.RESEARCH_PROVIDER = 'wikipedia';
  t.after(() => { if (old === undefined) delete process.env.RESEARCH_PROVIDER; else process.env.RESEARCH_PROVIDER = old; });
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(new URL(url).hostname, 'en.wikipedia.org');
    assert.equal(new URL(url).searchParams.get('gsrsearch'), 'test & query');
    assert.ok(options.signal); assert.equal(options.redirect, 'error');
    return Response.json({ query: { pages: [{ title: 'Source', fullurl: 'https://en.wikipedia.org/wiki/Source', extract: 'Actual excerpt', index: 1 }] } });
  });
  const sources = await searchWeb('test & query');
  assert.equal(sources[0].snippet, 'Actual excerpt');
});
