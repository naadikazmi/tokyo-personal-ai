const { fail } = require('./security');

function searchStatus() {
  const provider = (process.env.RESEARCH_PROVIDER || 'wikipedia').toLowerCase();
  const configured = provider === 'wikipedia' || (['tavily', 'brave', 'serpapi'].includes(provider) && Boolean(process.env.RESEARCH_API_KEY));
  return { provider, connected: configured, message: provider === 'wikipedia' ? 'Wikipedia encyclopedia search; not general web search. Connectivity unverified.' : `${provider}: ${configured ? 'configured; connectivity unverified' : 'configuration required'}.` };
}
async function fetchJson(url, options, signal) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.any([signal || new AbortController().signal, AbortSignal.timeout(20000)]) });
  if (!response.ok) throw fail(`Search provider returned HTTP ${response.status}.`, 502, 'SEARCH_FAILED');
  const data = await response.json();
  if (data.error) throw fail('Search provider rejected the request. Check its configuration.', 502, 'SEARCH_FAILED');
  return data;
}
function valid(source) {
  try { const url = new URL(source.url); return typeof source.title === 'string' && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password; }
  catch { return false; }
}
async function searchWeb(query, signal) {
  const { provider, connected } = searchStatus();
  if (!connected) throw fail('Configure RESEARCH_PROVIDER and RESEARCH_API_KEY, or select wikipedia in the server environment.', 503, 'SEARCH_NOT_CONFIGURED');
  query = String(query).slice(0, 2000);
  const key = process.env.RESEARCH_API_KEY;
  let results;
  if (provider === 'wikipedia') {
    const params = new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: query, gsrnamespace: '0', gsrlimit: '5', prop: 'extracts|info', inprop: 'url', exintro: '1', explaintext: '1', exlimit: 'max', format: 'json', formatversion: '2' });
    const data = await fetchJson(`https://en.wikipedia.org/w/api.php?${params}`, { headers: { 'User-Agent': 'TokyoPersonalAI/1.0 (https://github.com/naadikazmi/tokyo-personal-ai)' } }, signal);
    results = (data.query?.pages || []).sort((a, b) => a.index - b.index).map(page => ({ title: page.title, url: page.fullurl || `https://en.wikipedia.org/?curid=${page.pageid}`, snippet: String(page.extract || '').slice(0, 6000) }));
  } else if (provider === 'tavily') {
    const data = await fetchJson('https://api.tavily.com/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: key, query, search_depth: 'basic', max_results: 5 }) }, signal);
    results = (data.results || []).map(item => ({ title: item.title, url: item.url, snippet: item.content }));
  } else if (provider === 'brave') {
    const data = await fetchJson(`https://api.search.brave.com/res/v1/web/search?${new URLSearchParams({ q: query, count: '5' })}`, { headers: { 'X-Subscription-Token': key, Accept: 'application/json' } }, signal);
    results = (data.web?.results || []).map(item => ({ title: item.title, url: item.url, snippet: item.description }));
  } else {
    const data = await fetchJson(`https://serpapi.com/search.json?${new URLSearchParams({ engine: 'google', q: query, api_key: key })}`, {}, signal);
    results = (data.organic_results || []).map(item => ({ title: item.title, url: item.link, snippet: item.snippet }));
  }
  return results.filter(valid).slice(0, 5).map(source => ({ ...source, snippet: String(source.snippet || '').slice(0, 6000) }));
}
module.exports = { searchWeb, searchStatus };
