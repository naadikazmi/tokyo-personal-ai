import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PrimaryButton } from './PrimaryButton';
import { correctOption, gradeQuiz, validQuestions } from '../lib/study';
import { colors, spacing } from '../lib/theme';
import type { PdfFlashcard, PdfQuizQuestion } from '../types/app';

export function FlashcardPractice({ cards }: { cards: PdfFlashcard[] }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const card = cards[index];
  if (!card) return <Text style={styles.muted}>No flashcards available.</Text>;
  const move = (direction: number) => { setIndex((index + direction + cards.length) % cards.length); setRevealed(false); };
  return <View style={styles.section}>
    <Text style={styles.muted}>Card {index + 1} of {cards.length}</Text>
    <View style={styles.flashcard}><Text selectable style={styles.text}>{revealed ? card.answer : card.question}</Text></View>
    <View style={styles.row}>
      <PrimaryButton tone="neutral" title="Previous" onPress={() => move(-1)} />
      <PrimaryButton title={revealed ? 'Show question' : 'Show answer'} onPress={() => setRevealed(!revealed)} />
      <PrimaryButton tone="neutral" title="Next" onPress={() => move(1)} />
    </View>
    {card.page ? <Text style={styles.muted}>Source page {card.page}</Text> : null}
  </View>;
}

type Attempt = { subject: string; date: string; total: number; correct: number; weakAreas: string[]; timed: boolean };
export function QuizPractice({ questions, userId, subject }: { questions: PdfQuizQuestion[]; userId: string; subject: string }) {
  const accepted = useMemo(() => validQuestions(questions), [questions]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [minutes, setMinutes] = useState('10');
  const [result, setResult] = useState<Attempt | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);
  const [notice, setNotice] = useState('');
  const finished = useRef(true);
  const historyKey = `tokyo:${userId}:study-progress`;
  useEffect(() => {
    AsyncStorage.getItem(historyKey).then(raw => {
      const value = JSON.parse(raw || '[]'); if (Array.isArray(value)) setHistory(value);
    }).catch(() => setNotice('Could not load previous attempts.'));
  }, [historyKey]);
  const finish = useCallback(async () => {
    if (finished.current) return;
    finished.current = true;
    const attempt = { ...gradeQuiz(accepted, answers), subject, date: new Date().toISOString(), timed: deadline !== null };
    setRunning(false); setDeadline(null); setResult(attempt);
    try {
      const raw = await AsyncStorage.getItem(historyKey);
      const previous = JSON.parse(raw || '[]');
      const next = [attempt, ...(Array.isArray(previous) ? previous : [])].slice(0, 100);
      await AsyncStorage.setItem(historyKey, JSON.stringify(next)); setHistory(next);
    } catch { setNotice('Score calculated, but progress could not be saved.'); }
  }, [accepted, answers, deadline, historyKey, subject]);
  useEffect(() => {
    if (!running || deadline === null) return;
    const tick = () => { const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); setRemaining(seconds); if (!seconds) void finish(); };
    tick(); const timer = setInterval(tick, 250); return () => clearInterval(timer);
  }, [deadline, finish, running]);
  const start = (timed: boolean) => {
    const duration = Number(minutes);
    if (timed && (!Number.isInteger(duration) || duration < 1 || duration > 120)) { setNotice('Choose a duration from 1 to 120 minutes.'); return; }
    setNotice(''); setAnswers({}); setResult(null); finished.current = false;
    setDeadline(timed ? Date.now() + duration * 60000 : null); setRemaining(duration * 60); setRunning(true);
  };
  if (!accepted.length) return <Text style={styles.muted}>No valid quiz questions available. Regenerate the study material.</Text>;
  return <View style={styles.section}>
    {accepted.length !== questions.length ? <Text style={styles.muted}>Some malformed questions were excluded.</Text> : null}
    {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    {!running && <View style={styles.row}>
      <PrimaryButton title="Start practice" onPress={() => start(false)} />
      <TextInput accessibilityLabel="Exam duration in minutes" keyboardType="number-pad" value={minutes} onChangeText={setMinutes} style={styles.duration} />
      <PrimaryButton tone="neutral" title="Start timed exam" onPress={() => start(true)} />
    </View>}
    {running && deadline !== null ? <Text style={styles.heading}>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} remaining</Text> : null}
    {result ? <Text accessibilityLiveRegion="polite" style={styles.heading}>Score: {result.correct}/{result.total} ({Math.round(result.correct / result.total * 100)}%)</Text> : null}
    {(running || result) && accepted.map((question, index) => <View key={question.id} style={styles.question}>
      <Text style={styles.text}>{index + 1}. {question.question}</Text>
      {question.options.map(option => <Pressable key={option} disabled={!running} accessibilityRole="radio" accessibilityState={{ checked: answers[question.id] === option, disabled: !running }} onPress={() => setAnswers(value => ({ ...value, [question.id]: option }))} style={[styles.option, answers[question.id] === option && styles.selected]}>
        <Text style={styles.text}>{answers[question.id] === option ? '(x)' : '( )'} {option}</Text>
      </Pressable>)}
      {result ? <Text style={styles.muted}>Correct answer: {correctOption(question)}{question.page ? ` | Page ${question.page}` : ''}</Text> : null}
    </View>)}
    {running && <View style={styles.row}><PrimaryButton title="Submit answers" onPress={finish} /><PrimaryButton tone="neutral" title="Cancel attempt" onPress={() => { finished.current = true; setRunning(false); setDeadline(null); setAnswers({}); }} /></View>}
    {result?.weakAreas.length ? <View style={styles.section}><Text style={styles.heading}>Review next</Text>{result.weakAreas.map((question, index) => <Text key={index} style={styles.text}>{question}</Text>)}</View> : null}
    <Text style={styles.heading}>Recent attempts</Text>
    {history.filter(item => item.subject === subject).slice(0, 5).map((item, index) => <Text key={`${item.date}-${index}`} style={styles.muted}>{new Date(item.date).toLocaleString()} | {item.correct}/{item.total}{item.timed ? ' | Timed' : ''}</Text>)}
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: spacing.sm }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 }, muted: { color: colors.muted, lineHeight: 20 },
  heading: { color: colors.text, fontWeight: '700', fontSize: 16 }, notice: { color: colors.warning },
  flashcard: { minHeight: 160, padding: spacing.md, justifyContent: 'center', backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  question: { gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1, borderColor: colors.border },
  option: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderLeftWidth: 3, borderColor: 'transparent' },
  selected: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  duration: { width: 65, minHeight: 44, borderWidth: 1, borderColor: colors.border, padding: spacing.sm, color: colors.text, borderRadius: 6 },
});
