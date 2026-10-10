import type { PdfGeneratedNotes, PdfNotesSession, PdfPageText } from '../types/app';

export async function extractPdfFromFile(file: File, signal?: AbortSignal): Promise<Pick<PdfNotesSession, 'file_name' | 'file_size' | 'page_count' | 'pages'>> {
  if (file.size > 30 * 1024 * 1024) throw new Error('PDF exceeds the 30 MB limit.');
  const arrayBuffer = await file.arrayBuffer();
  const pages = await extractPdfPages(arrayBuffer, signal);
  return {
    file_name: file.name,
    file_size: file.size,
    page_count: pages.length,
    pages,
  };
}

export async function extractPdfPages(arrayBuffer: ArrayBuffer, signal?: AbortSignal): Promise<PdfPageText[]> {
  signal?.throwIfAborted();
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs';
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const abort = () => { void loadingTask.destroy(); };
  signal?.addEventListener('abort', abort, { once: true });
  const pages: PdfPageText[] = [];
  try {
  const pdf = await loadingTask.promise;
  if (pdf.numPages > 1000) throw new Error('PDF exceeds 1,000 pages.');
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    signal?.throwIfAborted();
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items
      .map((item: unknown) => (typeof (item as { str?: unknown }).str === 'string' ? (item as { str: string }).str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    pages.push({ page: pageNumber, text });
  }
  } finally { signal?.removeEventListener('abort', abort); await loadingTask.destroy(); }
  signal?.throwIfAborted();
  if (!pages.some((page) => page.text.trim())) {
    throw new Error('This PDF may be scanned/image-based. OCR is not available yet.');
  }
  return pages;
}
export function answerPdfQuestionLocal(pages: PdfPageText[], question: string) {
  const terms = tokenize(question);
  const matches = pages
    .map((page) => ({
      page: page.page,
      score: terms.reduce((sum, term) => sum + (page.text.toLowerCase().includes(term) ? 1 : 0), 0),
      text: page.text,
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (matches.length === 0) {
    return 'I could not find a strong match in the extracted PDF text. Try a keyword from the document title, heading, or definition.';
  }

  return [
    `Matching source excerpts for: ${question}`,
    ...matches.map((match) => `From page ${match.page}: ${clip(match.text, 420)}`),
  ].join('\n\n');
}

export function exportPdfNotesMarkdown(session: PdfNotesSession) {
  const notes = session.notes;
  if (!notes) return `# ${session.file_name}\n\nNo generated notes yet.`;
  return [
    `# ${session.file_name}`,
    '',
    '## Easy Notes',
    ...notes.easy_notes.map((item) => `- ${item}`),
    '',
    '## Section Summaries',
    ...notes.section_summaries.map((section) => `### ${section.title}\n${section.summary}\nPages: ${section.pages.join(', ')}`),
    '',
    '## Definitions',
    ...notes.definitions.map((item) => `- **${item.term}**: ${item.definition}${item.page ? ` (page ${item.page})` : ''}`),
    '',
    '## Flashcards',
    ...notes.flashcards.map((card) => `- Q: ${card.question}\n  A: ${card.answer}`),
    '',
    '## Quiz',
    ...notes.mcqs.map((mcq) => `- ${mcq.question}\n  Options: ${mcq.options.join(', ')}\n  Answer: ${mcq.answer}`),
  ].join('\n');
}

function tokenize(text: string) {
  return text.toLowerCase().match(/\b[a-z0-9+-]{3,}\b/g) || [];
}

function clip(text: string, limit = 160) {
  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
}
