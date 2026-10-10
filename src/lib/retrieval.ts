import type { Memory } from '../types/app';
const stop = new Set(['what', 'did', 'tell', 'about', 'were', 'the', 'and', 'for', 'this', 'that', 'with', 'have', 'you', 'my', 'me', 'are', 'was']);
export function searchTerms(text: string) {
  return [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).filter(word => !stop.has(word)).map(word => word.replace(/(ing|ies|s)$/, match => match === 'ies' ? 'y' : '')))];
}
export function rankMemories(memories: Memory[], query: string, limit = 8, includeDisabled = false) {
  const terms = searchTerms(query);
  if (query.trim() && !terms.length) return [];
  const candidates = memories.filter(memory => includeDisabled || memory.enabled !== false).map(memory => ({
    memory,
    title: new Set(searchTerms(`${memory.title} ${memory.category || ''} ${(memory.tags || []).join(' ')}`)),
    content: new Set(searchTerms(memory.content)),
  }));
  const frequencies = new Map(terms.map(term => [term, candidates.filter(item => item.title.has(term) || item.content.has(term)).length]));
  return candidates.map(({ memory, title, content }) => {
    const relevance = terms.reduce((score, term) => {
      const frequency = frequencies.get(term) || 0;
      const idf = Math.log(1 + candidates.length / (1 + frequency));
      return score + idf * (title.has(term) ? 3 : content.has(term) ? 1 : 0);
    }, 0);
    const timestamp = Date.parse(memory.updated_at);
    const recent = Number.isFinite(timestamp) ? Math.exp(-Math.max(0, Date.now() - timestamp) / (86400000 * 90)) : 0;
    return { memory, relevance, score: relevance + Math.min(10, memory.importance || 5) * 0.03 + recent * 0.1 };
  }).filter(item => !terms.length || item.relevance > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(item => item.memory);
}
