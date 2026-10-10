import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { getAIConfig, getSecurityState, getSettingsStatus, pairApi, saveAIConfig, type AIConfig } from '../lib/api';
import { PrimaryButton } from './PrimaryButton';
import { colors, spacing } from '../lib/theme';
export function ConnectionSettings() {
  const [code, setCode] = useState('');
  const [paired, setPaired] = useState(false);
  const [config, setConfig] = useState<AIConfig>({ provider: 'openai', model: '' });
  const [providers, setProviders] = useState<Awaited<ReturnType<typeof getSettingsStatus>>['providers']>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getAIConfig().then(setConfig).catch(() => {});
    getSettingsStatus().then(value => setProviders(value.providers || [])).catch(error => setMessage(error.message));
    getSecurityState().then(() => setPaired(true)).catch(() => setPaired(false));
  }, []);
  const pair = async () => {
    setBusy(true);
    try { await pairApi(code); setPaired(true); setCode(''); setMessage('Paired. Grant capabilities in Permissions.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Pairing failed.'); }
    finally { setBusy(false); }
  };
  return <View style={styles.section}>
    <Text style={styles.title}>AI & Local Connection</Text>
    <Text style={styles.text}>{paired ? 'Local session connected' : 'Pairing required'}</Text>
    {!paired ? <><Text style={styles.text}>Enter the pairing code shown by the Tokyo launcher on this computer.</Text><TextInput accessibilityLabel="Local pairing code" secureTextEntry autoCapitalize="none" value={code} onChangeText={setCode} placeholder="Pairing code" placeholderTextColor={colors.muted} style={styles.input} /><PrimaryButton title="Pair this browser" disabled={busy || !code.trim()} onPress={pair} /></> : null}
    <View style={styles.row}>{(['openai', 'claude', 'gemini', 'ollama'] as const).map(provider => <Pressable key={provider} accessibilityRole="radio" accessibilityState={{ checked: config.provider === provider }} onPress={() => setConfig({ provider, model: providers.find(p => p.id === provider)?.model || '' })} style={[styles.option, config.provider === provider && styles.selected]}><Text style={styles.text}>{provider === 'ollama' ? 'Ollama (local)' : provider}</Text></Pressable>)}</View>
    <TextInput accessibilityLabel="AI model name" value={config.model} onChangeText={model => setConfig({ ...config, model })} autoCapitalize="none" placeholder="Model name (blank uses server default)" placeholderTextColor={colors.muted} style={styles.input} />
    <Text style={styles.text}>{providers.find(p => p.id === config.provider)?.configured ? 'Provider configured; availability is checked when you send a request.' : 'Provider setup required in the server .env file. API keys stay on this computer.'}</Text>
    <PrimaryButton title="Save AI settings" onPress={async () => { await saveAIConfig(config); setMessage('AI provider saved.'); }} />
    {message ? <Text accessibilityLiveRegion="polite" style={styles.text}>{message}</Text> : null}
  </View>;
}
const styles = StyleSheet.create({ section: { gap: spacing.md, paddingVertical: spacing.lg, borderBottomWidth: 1, borderColor: colors.border }, title: { color: colors.text, fontSize: 18, fontWeight: '700' }, text: { color: colors.text, lineHeight: 20 }, input: { color: colors.text, backgroundColor: colors.surface, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 6 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, option: { padding: spacing.sm, borderBottomWidth: 2, borderColor: 'transparent' }, selected: { borderColor: colors.primary } });
