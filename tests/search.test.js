const test = require('node:test');
const assert = require('node:assert/strict');
const { searchWeb, searchStatus } = require('../server/search');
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

test('Open Library normalizes catalog records and discards unsafe work keys', async t => {
  t.mock.method(global, 'fetch', async (url, options) => {
    const request = new URL(url);
    assert.equal(request.hostname, 'openlibrary.org');
    assert.equal(request.searchParams.get('q'), 'architecture & design');
    assert.equal(request.searchParams.get('limit'), '5');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
    assert.equal(options.headers.Authorization, undefined);
    return Response.json({ docs: [
      { key: '/works/OL123W', title: 'Architecture', author_name: ['An Author'], first_publish_year: 2001, subject: ['Design'] },
      { key: 'OL456W', title: 'Another Book' },
      { key: '//evil.example/book', title: 'Invalid' },
    ] });
  });
  const results = await searchWeb('architecture & design', undefined, 'openlibrary');
  assert.equal(results.length, 2);
  assert.equal(results[0].url, 'https://openlibrary.org/works/OL123W');
  assert.match(results[0].snippet, /Authors: An Author/);
  assert.match(results[0].snippet, /First published: 2001/);
  assert.match(results[0].snippet, /full text was not retrieved/);
  assert.equal(results[1].url, 'https://openlibrary.org/works/OL456W');
  assert.equal(searchStatus('openlibrary').connected, true);
});

test('Public source overrides reject arbitrary endpoints and propagate provider failures', async t => {
  let calls = 0;
  t.mock.method(global, 'fetch', async () => { calls++; return new Response('', { status: 429 }); });
  await assert.rejects(searchWeb('test', undefined, 'https://localhost/private'), error => error.code === 'INVALID_SEARCH_PROVIDER');
  assert.equal(calls, 0);
  await assert.rejects(searchWeb('test', undefined, 'openlibrary'), error => error.code === 'SEARCH_FAILED');
});

test('Cancelled book requests do not reach the provider', async t => {
  t.mock.method(global, 'fetch', async (_url, options) => { options.signal.throwIfAborted(); throw new Error('Unexpected fetch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(searchWeb('test', controller.signal, 'openlibrary'), error => error.name === 'AbortError');
});
