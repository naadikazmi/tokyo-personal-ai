import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { PdfViewer } from '../components/pdf/PdfViewer';
import { MarkdownContent } from '../components/ui/MarkdownContent';

import { PrimaryButton } from '../components/PrimaryButton';
import { FlashcardPractice, QuizPractice } from '../components/StudyPractice';
import { Screen } from '../components/Screen';
import { askPdfApi, extractLocalPdfFile, generatePdfNotesApi, getAIConfig, cancelAIRequests } from '../lib/api';
import { downloadText } from '../lib/export';
import { logActivity } from '../lib/activity';
import { confirmAction, notifyUser } from '../lib/dialogs';
import { deleteLocalPdfSession, getLocalPdfSessions, saveLocalNote, saveLocalPdfSession } from '../lib/localDemo';
import {
  answerPdfQuestionLocal,
  exportPdfNotesMarkdown,
  extractPdfFromFile,
} from '../lib/pdfNotes';
import { getEffectivePermissionSettings } from '../lib/permissions';
import { colors, spacing } from '../lib/theme';
import type { PdfNotesSession } from '../types/app';

type Props = {
  emergencyLocked: boolean;
  userId: string;
};

export function PdfNotesScreen({ emergencyLocked, userId }: Props) {
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<{ id: string; file: File } | null>(null);
  const [sessions, setSessions] = useState<PdfNotesSession[]>([]);
  const [active, setActive] = useState<PdfNotesSession | null>(null);
  const [loading, setLoading] = useState(false);
  const extraction = useRef<AbortController | null>(null);
  useEffect(() => () => extraction.current?.abort(), []);
  useEffect(() => { if (emergencyLocked) extraction.current?.abort(); }, [emergencyLocked]);
  const [pdfAllowed, setPdfAllowed] = useState(true);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  useEffect(() => { setPage(1); setAnswer(''); setQuestion(''); setSearch(''); }, [active?.id]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    summaries: true,
    definitions: true,
    flashcards: true,
    quiz: true,
  });

  useEffect(() => {
    void load();
  }, [userId]);

  const load = async () => {
    const [permissions, nextSessions] = await Promise.all([
      getEffectivePermissionSettings(userId),
      getLocalPdfSessions(userId),
    ]);
    setPdfAllowed(permissions.pdf_processing);
    setSessions(nextSessions);
    setActive((current) => current ?? nextSessions[0] ?? null);
  };

  const importBrowserPdf = async () => {
    if (emergencyLocked || !(await getEffectivePermissionSettings(userId)).pdf_processing) {
      notifyUser('PDF processing disabled', 'Enable PDF processing in Permissions.');
      return;
    }
    if (typeof document === 'undefined') {
      notifyUser('Browser picker unavailable', 'Use Choose PDF in the desktop app or open Tokyo in a browser.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = async () => {
      const file = input.files?.[0];
      try { if (file) await importPdfFile(file); }
      catch (error) { setNotice(error instanceof Error ? error.message : 'PDF import failed.'); }
      finally { input.remove(); }
    };
    input.addEventListener('cancel', () => input.remove(), { once: true });
    input.click();
  };

  const importPdfFile = async (file: File) => {
    if (emergencyLocked || !(await getEffectivePermissionSettings(userId)).pdf_processing) { setNotice('PDF access is disabled.'); return; }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      notifyUser('PDF required', 'Choose a .pdf file.');
      return;
    }
    setLoading(true);
    setNotice('Extracting PDF text locally...');
    extraction.current = new AbortController();
    try {
      const extracted = await extractPdfFromFile(file, extraction.current.signal);
      const session = await saveLocalPdfSession(userId, {
        id: `${Date.now()}-pdf`,
        ...extracted,
        created_at: new Date().toISOString(),
        last_opened_at: new Date().toISOString(),
      });
      setActive(session);
      setPreview({ id: session.id, file });
      await logActivity(userId, 'pdf_uploaded', file.name, { pages: session.page_count, size: session.file_size });
      await load();
      setNotice('PDF text extracted locally. Generate notes when ready.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'This PDF may be scanned/image-based. OCR is not available yet.');
    } finally {
      setLoading(false);
    }
  };

  const chooseDesktopPdf = async () => {
    if (typeof window === 'undefined' || !window.tokyoDesktop?.choosePdf) {
      notifyUser('Desktop picker unavailable', 'Use Upload PDF in browser mode, or open the Electron desktop app.');
      return;
    }
    const result = await window.tokyoDesktop.choosePdf();
    if (result.canceled || !result.path) return;
    setLoading(true);
    setNotice('Extracting local PDF through Tokyo API...');
    try {
      const extracted = await extractLocalPdfFile(result.path);
      const session = await saveLocalPdfSession(userId, {
        id: `${Date.now()}-pdf`,
        file_name: extracted.file_name,
        file_size: extracted.file_size,
        file_path: extracted.file_path,
        page_count: extracted.page_count,
        pages: extracted.pages,
        created_at: new Date().toISOString(),
        last_opened_at: new Date().toISOString(),
      });
      setActive(session);
      await logActivity(userId, 'pdf_uploaded', extracted.file_name, { pages: session.page_count, desktop: true });
      await load();
      setNotice('PDF text extracted locally. Generate notes when ready.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'This PDF may be scanned/image-based. OCR is not available yet.');
    } finally {
      setLoading(false);
    }
  };

  const generateNotes = async () => {
    if (!active) {
      notifyUser('PDF required', 'Upload or choose a PDF first.');
      return;
    }
    if (!pdfAllowed || emergencyLocked) {
      notifyUser('PDF processing disabled', 'Enable PDF processing in Permissions.');
      return;
    }
    const config = await getAIConfig();
    if (config.provider !== 'ollama' && !await confirmAction('Send PDF text to AI?', `Send extracted text from ${active.file_name} to ${config.provider} to generate notes?`, 'Send')) return;
    setLoading(true);
    setNotice('Generating notes across every page. Large documents can take several minutes.');
    try {
      const { notes, mode } = await generatePdfNotesApi(active.file_name, active.pages, true);
      const next = await saveLocalPdfSession(userId, { ...active, notes, last_opened_at: new Date().toISOString() });
      setActive(next);
      await load();
      await logActivity(userId, 'pdf_notes_generated', active.file_name, { pages: active.page_count, mode });
      setNotice(`Notes generated with ${mode}. All ${active.page_count} extracted pages processed.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'PDF generation failed. Your document is retained.');
    } finally {
      setLoading(false);
    }
  };

  const askQuestion = async () => {
    if (!active || !question.trim() || !pdfAllowed || emergencyLocked) return;
    const config = await getAIConfig();
    if (config.provider !== 'ollama' && !await confirmAction('Send document passages?', `Send relevant passages from ${active.file_name} and your question to ${config.provider}?`, 'Send')) return;
    setLoading(true);
    try { const result = await askPdfApi(active.pages, question.trim(), true); setAnswer(result.answer); await logActivity(userId, 'pdf_qa_asked', undefined, { file: active.file_name }); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Question failed.'); }
    finally { setLoading(false); }
  };

  const saveToNotes = async () => {
    if (!active?.notes) {
      notifyUser('Generate notes first', 'Create PDF notes before saving.');
      return;
    }
    await saveLocalNote(userId, {
      title: `PDF Notes: ${active.file_name}`,
      content: exportPdfNotesMarkdown(active),
      source: 'manual',
      category: 'Study',
      pinned: true,
    });
    await logActivity(userId, 'pdf_notes_saved_to_notes', active.file_name);
    notifyUser('Saved', 'PDF notes saved to Notes.');
  };

  const exportNotes = async () => {
    if (!active) return;
    const markdown = exportPdfNotesMarkdown(active);
    downloadText(`${active.file_name.replace(/\.pdf$/i, '')}-notes.md`, markdown);
    await logActivity(userId, 'pdf_notes_exported', active.file_name);
    notifyUser('Exported', 'Markdown notes downloaded.');
  };

  const clearSession = async () => {
    if (!active) return;
    const confirmed = await confirmAction('Clear PDF session?', `Remove "${active.file_name}" from local PDF sessions?`, 'Clear');
    if (!confirmed) return;
    await deleteLocalPdfSession(userId, active.id);
    await logActivity(userId, 'pdf_session_cleared', active.file_name);
    setActive(null);
    await load();
  };

  const filteredText = useMemo(() => {
    if (!active || !search.trim()) return [];
    const query = search.trim().toLowerCase();
    return active.pages
      .filter((page) => page.text.toLowerCase().includes(query))
      .slice(0, 8);
  }, [active, search]);

  const notes = active?.notes;

  return (
    <Screen>
      <Text style={styles.heading}>PDF Notes Studio</Text>
      <Text style={styles.help}>
        Text extraction is local. Cloud note generation requires your approval to send document text to the selected provider. Scanned PDFs require OCR, which is not available yet.
      </Text>
      {emergencyLocked ? <Text style={styles.warning}>Emergency Lock is active. Existing notes are readable; cloud/AI PDF processing is paused.</Text> : null}
      {!pdfAllowed ? <Text style={styles.warning}>PDF processing permission is off.</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <View style={styles.actions}>
        <PrimaryButton disabled={loading || !pdfAllowed} title="Upload PDF" onPress={importBrowserPdf} />
        <PrimaryButton disabled={loading || !pdfAllowed} tone="neutral" title="Choose PDF" onPress={chooseDesktopPdf} />
        <PrimaryButton disabled={loading || !active || !pdfAllowed || emergencyLocked} title="Generate notes" onPress={generateNotes} />
        {loading ? <PrimaryButton title="Stop processing" tone="danger" onPress={() => { extraction.current?.abort(); cancelAIRequests(); }} /> : null}
        <PrimaryButton disabled={!active?.notes} tone="neutral" title="Save to Notes" onPress={saveToNotes} />
        <PrimaryButton disabled={!active} tone="neutral" title="Export notes" onPress={exportNotes} />
        <PrimaryButton disabled={!active} tone="danger" title="Clear PDF session" onPress={clearSession} />
      </View>

      {active ? (
        <View style={styles.fileCard}>
          <Text style={styles.fileTitle}>{active.file_name}</Text>
          <Text style={styles.meta}>{active.page_count} pages | {Math.round(active.file_size / 1024)} KB</Text>
          {active.file_path ? <Text style={styles.meta}>{active.file_path}</Text> : null}
        </View>
      ) : <Text style={styles.empty}>No PDF loaded yet.</Text>}

      {active ? (
        <View style={[styles.documentLayout, width < 1050 && { flexDirection: 'column' }]}><PdfViewer pages={active.pages} file={preview?.id === active.id ? preview.file : undefined} page={page} onPageChange={setPage} /><View style={styles.chatPanel}>
          <Text style={styles.cardTitle}>Ask about this PDF</Text>
          <TextInput
            placeholder="Ask about this PDF..."
            placeholderTextColor={colors.muted}
            value={question}
            onChangeText={setQuestion}
            style={styles.input}
          />
          <PrimaryButton disabled={loading || emergencyLocked || !pdfAllowed} title="Ask PDF question" onPress={askQuestion} />
          <PrimaryButton tone="neutral" disabled={!question.trim()} title="Find local excerpts" onPress={() => setAnswer(answerPdfQuestionLocal(active.pages, question))} />
          {answer ? <MarkdownContent content={answer} /> : null}
        </View></View>
      ) : null}

      {active ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Search extracted text</Text>
          <TextInput placeholder="Search within notes/PDF text" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={styles.input} />
          {filteredText.map((page) => (
            <Text key={page.page} style={styles.text}>From page {page.page}: {page.text.slice(0, 260)}</Text>
          ))}
        </View>
      ) : null}

      {notes ? (
        <View style={styles.notesGrid}>
          <Section title="Easy notes" id="easy" expanded={expanded} setExpanded={setExpanded}>
            {notes.easy_notes.map((item) => <Text key={item} style={styles.bullet}>Important: {item}</Text>)}
          </Section>
          <Section title="Chapter summaries" id="summaries" expanded={expanded} setExpanded={setExpanded}>
            {notes.section_summaries.map((item) => <Text key={item.title} style={styles.bullet}>Exam point: {item.title} — {item.summary} From page {item.pages.join(', ')}</Text>)}
          </Section>
          <Section title="Definitions and glossary" id="definitions" expanded={expanded} setExpanded={setExpanded}>
            {[...notes.definitions, ...notes.glossary.map((item) => ({ term: item.term, definition: item.meaning, page: item.page }))].slice(0, 14).map((item) => (
              <Text key={`${item.term}-${item.page}`} style={styles.definition}>{item.term}: {item.definition} {item.page ? `(from page ${item.page})` : ''}</Text>
            ))}
          </Section>
          <Section title="Flashcards" id="flashcards" expanded={expanded} setExpanded={setExpanded}>
            <FlashcardPractice key={`${active.id}-${active.last_opened_at}`} cards={notes.flashcards} />
          </Section>
          <Section title="Quiz mode" id="quiz" expanded={expanded} setExpanded={setExpanded}>
            <QuizPractice key={`${active.id}-${active.last_opened_at}`} userId={userId} subject={active.file_name} questions={notes.mcqs} />
          </Section>
          <Section title="Revision checklist and questions" id="revision" expanded={expanded} setExpanded={setExpanded}>
            {notes.revision_checklist.map((item) => <Text key={item} style={styles.bullet}>- {item}</Text>)}
            {notes.long_questions.map((item) => <Text key={item} style={styles.bullet}>Long: {item}</Text>)}
            {notes.short_questions.map((item) => <Text key={item} style={styles.bullet}>Short: {item}</Text>)}
          </Section>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Recent PDF notes</Text>
      {sessions.length === 0 ? <Text style={styles.empty}>No saved PDF sessions.</Text> : null}
      {sessions.map((session) => (
        <Pressable key={session.id} onPress={() => setActive(session)} style={styles.historyCard}>
          <Text style={styles.fileTitle}>{session.file_name}</Text>
          <Text style={styles.meta}>{session.page_count} pages | last opened {new Date(session.last_opened_at).toLocaleString()}</Text>
        </Pressable>
      ))}
    </Screen>
  );
}

function Section({
  title,
  id,
  expanded,
  setExpanded,
  children,
}: {
  title: string;
  id: string;
  expanded: Record<string, boolean>;
  setExpanded: (value: Record<string, boolean>) => void;
  children: ReactNode;
}) {
  const open = expanded[id] !== false;
  return (
    <View style={styles.card}>
      <Pressable onPress={() => setExpanded({ ...expanded, [id]: !open })} style={styles.sectionHeader}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.badge}>{open ? 'Hide' : 'Show'}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  documentLayout: { flexDirection: 'row', gap: spacing.lg, alignItems: 'stretch', marginBottom: spacing.lg },
  chatPanel: { flex: 1, minWidth: 0, gap: spacing.sm, padding: spacing.md, borderLeftWidth: 1, borderColor: colors.border },
  heading: { color: colors.text, fontSize: 22, fontWeight: '900' },
  help: { color: colors.muted, marginTop: spacing.xs, marginBottom: spacing.md, lineHeight: 20 },
  warning: { color: colors.warning, marginBottom: spacing.md, fontWeight: '900' },
  notice: { color: colors.primary, marginBottom: spacing.md, lineHeight: 20, fontWeight: '800' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  fileCard: { padding: spacing.md, borderRadius: 8, borderWidth: 1, borderColor: colors.primaryDark, backgroundColor: colors.surface, marginBottom: spacing.md },
  fileTitle: { color: colors.text, fontSize: 16, fontWeight: '900' },
  meta: { color: colors.muted, marginTop: spacing.xs, lineHeight: 19 },
  card: { gap: spacing.sm, padding: spacing.md, marginBottom: spacing.md, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardTitle: { color: colors.text, fontWeight: '900' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  badge: { color: colors.warning, fontWeight: '900' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: spacing.md, backgroundColor: colors.background, color: colors.text },
  text: { color: colors.text, lineHeight: 21, marginTop: spacing.sm },
  bullet: { color: colors.text, lineHeight: 21, padding: spacing.sm, borderRadius: 8, backgroundColor: colors.background, marginTop: spacing.xs },
  definition: { color: colors.text, lineHeight: 21, padding: spacing.sm, borderLeftWidth: 3, borderLeftColor: colors.primary, backgroundColor: colors.background, marginTop: spacing.xs },
  flashcard: { color: colors.text, lineHeight: 21, padding: spacing.md, borderRadius: 8, borderWidth: 1, borderColor: colors.primaryDark, backgroundColor: colors.background, marginTop: spacing.xs },
  notesGrid: { gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '900', marginTop: spacing.lg, marginBottom: spacing.md },
  historyCard: { padding: spacing.md, marginBottom: spacing.sm, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  empty: { color: colors.muted, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.surface, marginBottom: spacing.md },
});
