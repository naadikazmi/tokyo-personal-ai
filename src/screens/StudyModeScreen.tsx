import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '../components/PrimaryButton';
import { FlashcardPractice, QuizPractice } from '../components/StudyPractice';
import type { PdfGeneratedNotes } from '../types/app';
import { Screen } from '../components/Screen';
import { logActivity } from '../lib/activity';
import { generateText, generateStudyDeck } from '../lib/api';
import { notifyUser } from '../lib/dialogs';
import { saveLocalNote } from '../lib/localDemo';
import { getEffectivePermissionSettings } from '../lib/permissions';
import { colors, spacing } from '../lib/theme';

type Props = {
  userId: string;
};

type StudyMode = 'explain' | 'notes' | 'exam' | 'quiz' | 'flashcards' | 'steps';
type SavedDeck = { subject: string; deck: Pick<PdfGeneratedNotes, 'flashcards' | 'mcqs'>; date: string };

const modes: Array<{ key: StudyMode; label: string }> = [
  { key: 'explain', label: 'Explain' },
  { key: 'notes', label: 'Short notes' },
  { key: 'exam', label: 'Exam answer' },
  { key: 'quiz', label: 'Quiz' },
  { key: 'flashcards', label: 'Flashcards' },
  { key: 'steps', label: 'Step by step' },
];

export function StudyModeScreen({ userId }: Props) {
  const [topic, setTopic] = useState('');
  const [mode, setMode] = useState<StudyMode>('explain');
  const [output, setOutput] = useState('');
  const [studyAllowed, setStudyAllowed] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [deck, setDeck] = useState<Pick<PdfGeneratedNotes, 'flashcards' | 'mcqs'> | null>(null);
  const [deckSubject, setDeckSubject] = useState('');
  const [savedDecks, setSavedDecks] = useState<SavedDeck[]>([]);
  const [deckVersion, setDeckVersion] = useState('');
  const studyContent = output || (deck ? [...deck.flashcards.map(card => `Q: ${card.question}\nA: ${card.answer}`), ...deck.mcqs.map(question => `${question.question}\n${question.options.join('\n')}\nAnswer: ${question.answer}`)].join('\n\n') : '');

  useEffect(() => {
    AsyncStorage.getItem(`tokyo:${userId}:study-decks`).then(raw => {
      const value = JSON.parse(raw || '[]');
      if (Array.isArray(value)) setSavedDecks(value.filter(item => item?.subject && Array.isArray(item.deck?.flashcards) && Array.isArray(item.deck?.mcqs)));
    }).catch(() => notifyUser('Study library unavailable', 'Could not read saved decks.'));
    getEffectivePermissionSettings(userId)
      .then((settings) => setStudyAllowed(settings.study_mode))
      .catch(() => setStudyAllowed(false));
  }, [userId]);

  const generate = async (nextMode: StudyMode = mode) => {
    if (generating) return;
    if (!studyAllowed) {
      notifyUser('Study Mode disabled', 'Enable Study Mode in Permissions to generate study help.');
      return;
    }
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      notifyUser('Topic required', 'Enter the topic you want Tokyo to help with.');
      return;
    }
    setGenerating(true);
    try {
      if (nextMode === 'quiz' || nextMode === 'flashcards') {
        const result = await generateStudyDeck(cleanTopic); setDeck(result); setDeckSubject(cleanTopic); setOutput('');
        const date = new Date().toISOString(); setDeckVersion(date);
        const next = [{ subject: cleanTopic, deck: result, date }, ...savedDecks.filter(item => item.subject !== cleanTopic)];
        await AsyncStorage.setItem(`tokyo:${userId}:study-decks`, JSON.stringify(next)); setSavedDecks(next);
      } else { const result = await generateText('study', nextMode, cleanTopic); setOutput(result.text); setDeck(null); }
      await logActivity(userId, 'study_mode_generated', cleanTopic, { mode: nextMode });
    }
    catch (error) { notifyUser('Study generation failed', error instanceof Error ? error.message : 'Try again.'); }
    finally { setGenerating(false); }
  };

  const saveAsNote = async () => {
    if (!studyAllowed) {
      notifyUser('Study Mode disabled', 'Enable Study Mode in Permissions to save generated study help.');
      return;
    }
    if (!studyContent.trim()) {
      notifyUser('Nothing to save', 'Generate study content first.');
      return;
    }
    await saveLocalNote(userId, {
      title: `Study: ${topic.trim() || 'Untitled'}`.slice(0, 90),
      content: studyContent,
      source: 'manual',
      category: 'Study',
      pinned: false,
    });
    await logActivity(userId, 'study_note_saved', topic.trim(), { mode });
    notifyUser('Saved', 'Study content was saved to Notes.');
  };

  return (
    <Screen>
      <Text style={styles.heading}>Study Mode</Text>
      <Text style={styles.help}>{generating ? 'Generating study material...' : 'Study material from your selected AI provider.'}</Text>
      {!studyAllowed ? <Text style={styles.warning}>Study Mode permission is off. Existing notes stay available; generation is paused.</Text> : null}

      <View style={styles.form}>
        <TextInput
          placeholder="Topic, e.g. OOP inheritance, DLD counters, operating systems"
          placeholderTextColor={colors.muted}
          value={topic}
          onChangeText={setTopic}
          style={styles.input}
        />
        <View style={styles.modeRow}>
          {modes.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setMode(item.key)}
              style={[styles.modeButton, mode === item.key && styles.activeModeButton]}
            >
              <Text style={[styles.modeText, mode === item.key && styles.activeModeText]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.actions}>
          <PrimaryButton disabled={!studyAllowed || generating} title="Generate" onPress={generate} />
          <PrimaryButton tone="neutral" title="Copy" onPress={() => copyText(studyContent)} />
          <PrimaryButton disabled={!studyAllowed} tone="neutral" title="Save to Notes" onPress={saveAsNote} />
          <PrimaryButton disabled={!studyAllowed || generating} tone="neutral" title="Create Flashcards" onPress={() => { setMode('flashcards'); void generate('flashcards'); }} />
          <PrimaryButton disabled={!studyAllowed || generating} tone="neutral" title="Generate Quiz" onPress={() => { setMode('quiz'); void generate('quiz'); }} />
          <PrimaryButton disabled={!studyAllowed || generating} tone="neutral" title="Explain Easier" onPress={() => { setMode('explain'); void generate('explain'); }} />
        </View>
      </View>

      {deck ? <View style={{ gap: spacing.lg }}>
        <Text style={styles.outputTitle}>{deckSubject}</Text>
        <FlashcardPractice key={`cards-${deckVersion}`} cards={deck.flashcards} />
        <QuizPractice key={`quiz-${deckVersion}`} userId={userId} subject={deckSubject} questions={deck.mcqs} />
      </View> : output ? (
        <View style={styles.outputCard}>
          <Text style={styles.outputTitle}>Generated study help</Text>
          <Text style={styles.output}>{output}</Text>
        </View>
      ) : (
        <Text style={styles.empty}>No study material yet.</Text>
      )}
      {savedDecks.length ? <View style={{ gap: spacing.sm, marginTop: spacing.lg }}><Text style={styles.outputTitle}>Saved study decks</Text>{savedDecks.map(item => <PrimaryButton key={item.subject} tone="neutral" title={item.subject} onPress={() => { setDeck(item.deck); setDeckSubject(item.subject); setDeckVersion(item.date); setTopic(item.subject); setOutput(''); }} />)}</View> : null}
    </Screen>
  );
}


async function copyText(text: string) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText && text.trim()) {
    await navigator.clipboard.writeText(text);
  }
}

const styles = StyleSheet.create({
  heading: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
  },
  help: {
    color: colors.muted,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    lineHeight: 20,
  },
  warning: {
    color: colors.warning,
    marginBottom: spacing.md,
    fontWeight: '900',
  },
  form: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: spacing.md,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  modeButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  activeModeButton: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryDark,
  },
  modeText: {
    color: colors.muted,
    fontWeight: '800',
  },
  activeModeText: {
    color: colors.text,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  outputCard: {
    padding: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primaryDark,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  outputTitle: {
    color: colors.text,
    fontWeight: '900',
  },
  output: {
    color: colors.text,
    lineHeight: 22,
  },
  empty: {
    color: colors.muted,
    padding: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
