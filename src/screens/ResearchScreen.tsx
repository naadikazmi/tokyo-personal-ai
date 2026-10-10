import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { downloadText } from '../lib/export';

import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { runResearchApi, type ResearchSource } from '../lib/api';
import { logActivity } from '../lib/activity';
import { confirmAction, notifyUser } from '../lib/dialogs';
import { clearLocalResearchHistory, getLocalResearchHistory, saveLocalResearchReport } from '../lib/localDemo';
import { getEffectivePermissionSettings } from '../lib/permissions';
import { classifySafetyIntent } from '../lib/safety';
import { colors, spacing } from '../lib/theme';
import type { ResearchReport } from '../types/app';

type Props = {
  emergencyLocked: boolean;
  userId: string;
};

export function ResearchScreen({ emergencyLocked, userId }: Props) {
  const [topic, setTopic] = useState('');
  const [researchAllowed, setResearchAllowed] = useState(true);
  const [activeReport, setActiveReport] = useState<ResearchReport | null>(null);
  const [history, setHistory] = useState<ResearchReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [deep, setDeep] = useState(false);
  const [sourcesOnly, setSourcesOnly] = useState(true);
  const [source, setSource] = useState<ResearchSource>('wikipedia');
  const [followUp, setFollowUp] = useState(false);
  const [notes, setNotes] = useState('');
  useEffect(() => { setNotes(''); if (activeReport) AsyncStorage.getItem(`tokyo:${userId}:research-notes:${activeReport.id}`).then(value => setNotes(value || '')); }, [activeReport?.id, userId]);

  useEffect(() => {
    load();
  }, [userId]);

  const load = async () => {
    const permissions = await getEffectivePermissionSettings(userId);
    setResearchAllowed(permissions.research_only);
    const reports = await getLocalResearchHistory(userId);
    setHistory(reports);
    setActiveReport(reports[0] ?? null);
  };

  const runResearch = async () => {
    if (loading) return;
    if (!topic.trim()) {
      notifyUser('Topic required', 'Enter a topic for Tokyo to research.');
      return;
    }
    if (emergencyLocked || !researchAllowed) {
      notifyUser('Research unavailable', emergencyLocked ? 'Emergency lock is active.' : 'Research access is off.');
      return;
    }
    const safety = classifySafetyIntent(topic.trim());

    setLoading(true);
    setErrorMessage('');
    try {
      const { report } = await runResearchApi(userId, topic.trim(), deep, followUp ? activeReport?.result.short_summary || '' : '', sourcesOnly, source);
      await saveLocalResearchReport(userId, report);
      setActiveReport(report);
      setTopic('');
      await load();
      logActivity(userId, safety.blocked || safety.educationalReply ? 'safety_filtered_research' : 'research_request', report.query, { source_count: report.sources.length, reason: safety.reason });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Research failed. Check backend logs.';
      console.error('Research request failed:', error);
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = async () => {
    const confirmed = await confirmAction('Clear research history?', 'This removes local research history on this device.', 'Clear');
    if (!confirmed) return;
    await clearLocalResearchHistory(userId);
    setHistory([]);
    setActiveReport(null);
    logActivity(userId, 'research_history_cleared');
  };

  return (
    <Screen>
      <Text style={styles.heading}>Research Mode</Text>
      <Text style={styles.help}>
        Live search evidence with numbered citations. Source excerpts may be incomplete; verify important claims against the originals.
      </Text>
      {errorMessage ? (
        <View style={styles.warning}>
          <Text style={styles.warningText}>{errorMessage}</Text>
        </View>
      ) : null}
      {!researchAllowed || emergencyLocked ? (
        <View style={styles.warning}>
          <Text style={styles.warningText}>
            {emergencyLocked ? 'Emergency lock is active.' : 'Research permission is turned off.'}
          </Text>
        </View>
      ) : null}

      <View style={styles.form}>
        <View style={styles.sourceRow}>
          {([{ id: 'wikipedia', label: 'Wikipedia' }, { id: 'openlibrary', label: 'Open Library' }, { id: 'default', label: 'Server default' }] as const).map(item => (
            <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: source === item.id }} disabled={loading} onPress={() => setSource(item.id)} style={[styles.sourceOption, source === item.id && styles.sourceSelected]}>
              <Text style={styles.text}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        {source === 'openlibrary' ? <Text style={styles.help}>Book catalog records from Open Library. Full book text is not retrieved.</Text> : null}
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: sourcesOnly }} onPress={() => setSourcesOnly(!sourcesOnly)}><Text style={styles.text}>{sourcesOnly ? '[x]' : '[ ]'} Sources only (no AI synthesis)</Text></Pressable>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: deep }} onPress={() => setDeep(!deep)}><Text style={styles.text}>{deep ? '[x]' : '[ ]'} Deep research (multiple searches)</Text></Pressable>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: followUp }} onPress={() => setFollowUp(!followUp)}><Text style={styles.text}>{followUp ? '[x]' : '[ ]'} Follow up on current report</Text></Pressable>
        <TextInput
          placeholder="Research topic"
          placeholderTextColor={colors.muted}
          value={topic}
          onChangeText={setTopic}
          style={styles.input}
        />
        <PrimaryButton disabled={loading} title={loading ? 'Researching...' : 'Run research'} onPress={runResearch} />
        <PrimaryButton tone="neutral" title="Clear history" onPress={clearHistory} />
      </View>

      {activeReport ? <ResearchCard report={activeReport} /> : <Text style={styles.empty}>No research history yet.</Text>}
      {activeReport ? <View style={styles.form}>
        <TextInput multiline accessibilityLabel="Research notes" placeholder="Your research notes" placeholderTextColor={colors.muted} value={notes} onChangeText={setNotes} style={styles.input} />
        <PrimaryButton title="Save notes" tone="neutral" onPress={async () => { await AsyncStorage.setItem(`tokyo:${userId}:research-notes:${activeReport.id}`, notes); notifyUser('Saved', 'Research notes saved locally.'); }} />
        <PrimaryButton title="Export report" tone="neutral" onPress={() => downloadText('tokyo-research.md', [`# ${activeReport.query}`, activeReport.result.short_summary, ...activeReport.result.key_points.map(point => `- ${point}`), '## Recommendation', activeReport.result.recommendation, '## Sources', ...activeReport.sources.map((source, index) => `[${index + 1}] ${source.title}: ${source.url}`), '## Notes', notes].join('\n\n'))} />
      </View> : null}

      <Text style={styles.sectionTitle}>History</Text>
      {history.map((report) => (
        <Pressable key={report.id} onPress={() => setActiveReport(report)} style={styles.historyCard}>
          <Text style={styles.historyTitle}>{report.query}</Text>
          <Text style={styles.historyDate}>{new Date(report.created_at).toLocaleString()}</Text>
        </Pressable>
      ))}
    </Screen>
  );
}

function ResearchCard({ report }: { report: ResearchReport }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{report.query}</Text>
      <Text style={styles.label}>Short summary</Text>
      <Text style={styles.text}>{report.result.short_summary}</Text>
      <List title="Key points" items={report.result.key_points} />
      <List title="Pros" items={report.result.pros} />
      <List title="Cons" items={report.result.cons} />
      <Text style={styles.label}>Recommendation</Text>
      <Text style={styles.text}>{report.result.recommendation}</Text>
      <Text style={styles.label}>Confidence level</Text>
      <Text style={styles.text}>{report.confidence}</Text>
      <Text style={styles.label}>Source links</Text>
      {report.sources.length === 0 ? <Text style={styles.text}>No live sources in offline mode.</Text> : null}
      {report.sources.map((source, index) => (
        <Pressable key={source.url} onPress={async () => { if (/^https?:\/\//i.test(source.url) && await confirmAction('Open source?', source.url, 'Open')) await Linking.openURL(source.url); }}><Text style={styles.text}>[{index + 1}] {source.title}: {source.url}</Text></Pressable>
      ))}
    </View>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <View style={styles.list}>
      <Text style={styles.label}>{title}</Text>
      {items.map((item) => (
        <Text key={item} style={styles.text}>
          - {item}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sourceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sourceOption: { paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, borderBottomWidth: 2, borderColor: 'transparent' },
  sourceSelected: { borderColor: colors.primary },
  heading: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  help: {
    color: colors.muted,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    lineHeight: 20,
  },
  warning: {
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.surface,
  },
  warningText: {
    color: colors.warning,
    fontWeight: '800',
    lineHeight: 20,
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
  card: {
    padding: spacing.lg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: spacing.md,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
  },
  text: {
    color: colors.text,
    lineHeight: 21,
  },
  list: {
    marginTop: spacing.sm,
  },
  empty: {
    color: colors.muted,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  historyCard: {
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  historyTitle: {
    color: colors.text,
    fontWeight: '800',
  },
  historyDate: {
    color: colors.muted,
    marginTop: 2,
    fontSize: 12,
  },
});
