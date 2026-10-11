import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { DiagnosticSection } from '../components/ui/DiagnosticSection';
import { AccessScreen } from './AccessScreen';
import { ActivityLogsScreen } from './ActivityLogsScreen';
import { FileWorkspaceScreen } from './FileWorkspaceScreen';
import { AvatarModelSettingsScreen } from './AvatarModelSettingsScreen';
import type { SettingsSection } from '../lib/navigation';
import { ConnectionSettings } from '../components/ConnectionSettings';
import { apiBaseUrl, getSettingsStatus, updateSecurity } from '../lib/api';
import { logActivity } from '../lib/activity';
import { confirmAction, notifyUser } from '../lib/dialogs';
import { getLocalUserSettings, saveLocalUserSettings } from '../lib/localDemo';
import { getEffectivePermissionSettings, updateEffectivePermissionSettings } from '../lib/permissions';
import { isSupabaseConfigured } from '../lib/supabase';
import { colors, spacing } from '../lib/theme';
import type { AppTab, AssistantTone, PermissionSettings, SystemHealth, ThemeMode, UserSettings } from '../types/app';

type Props = {
  section?: SettingsSection;
  onSettingsSaved?: (settings: UserSettings) => void;
  emergencyLocked: boolean;
  onNavigate: (tab: AppTab) => void;
  onSignOut: () => void;
  onToggleEmergencyLock: () => Promise<void>;
  userEmail: string;
  userId: string;
};

const tones: AssistantTone[] = ['Friendly', 'Professional', 'Caring', 'Funny', 'Strict/productive'];
const themeModes: ThemeMode[] = ['Cinematic', 'Dark', 'System'];

const deviceAccessPatch: Partial<PermissionSettings> = {
  open_apps: false,
  open_websites: false,
  file_read_access: false,
  file_write_access: false,
  clipboard_helper: false,
  pdf_processing: false,
  voice_placeholder: false,
  browser_automation: false,
  device_control_placeholder: false,
  system_command_access: false,
  full_device_control: false,
};

const automationPatch: Partial<PermissionSettings> = {
  browser_automation: false,
  device_control_placeholder: false,
  system_command_access: false,
  full_device_control: false,
};

export function SettingsScreen({
  section = 'preferences',
  emergencyLocked,
  onNavigate,
  onSettingsSaved,
  onSignOut,
  onToggleEmergencyLock,
  userEmail,
  userId,
}: Props) {
  const [expanded, setExpanded] = useState<SettingsSection>(section);
  useEffect(() => setExpanded(section), [section]);
  const [displayName, setDisplayName] = useState('');
  const [assistantName, setAssistantName] = useState('Tokyo');
  const [tone, setTone] = useState<AssistantTone>('Friendly');
  const [assistantStyle, setAssistantStyle] = useState('');
  const [avatarVisible, setAvatarVisible] = useState(true);
  const [avatarAnimation, setAvatarAnimation] = useState(true);
  const [voiceModePlaceholder, setVoiceModePlaceholder] = useState(true);
  const [themeMode, setThemeMode] = useState<ThemeMode>('Cinematic');
  const [safeWorkspaceFolder, setSafeWorkspaceFolder] = useState('');
  const [saving, setSaving] = useState(false);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [securitySaving, setSecuritySaving] = useState(false);
  const [permissions, setPermissions] = useState<PermissionSettings | null>(null);

  useEffect(() => {
    getLocalUserSettings(userId).then((settings) => {
      setDisplayName(settings.display_name);
      setAssistantName(settings.assistant_name);
      setTone(settings.tone);
      setAssistantStyle(settings.assistant_style);
      setAvatarVisible(settings.avatar_visible ?? true);
      setAvatarAnimation(settings.avatar_animation ?? true);
      setVoiceModePlaceholder(settings.voice_mode_placeholder ?? true);
      setThemeMode(settings.theme_mode ?? 'Cinematic');
      setSafeWorkspaceFolder(settings.safe_workspace_folder ?? '');
    });
    getSettingsStatus()
      .then(setHealth)
      .catch((error) => {
        console.error('Could not load settings status:', error);
        setHealth(null);
      });
    getEffectivePermissionSettings(userId)
      .then(setPermissions)
      .catch((error) => {
        console.error('Could not load security permissions:', error);
        setPermissions(null);
      });
  }, [userId]);

  const saveSettings = async () => {
    if (!displayName.trim() || !assistantName.trim() || !assistantStyle.trim()) {
      notifyUser('Missing details', 'Add your display name, assistant name, and assistant personality.');
      return;
    }

    setSaving(true);
    try {
    if (safeWorkspaceFolder.trim()) {
      if (!await confirmAction('Approve workspace?', `Allow future approved file actions inside ${safeWorkspaceFolder.trim()}?`, 'Approve')) return;
      await updateSecurity({ workspace: safeWorkspaceFolder.trim() });
    }
    const saved = await saveLocalUserSettings(userId, {
      display_name: displayName.trim(),
      assistant_name: assistantName.trim(),
      tone,
      assistant_style: assistantStyle.trim(),
      avatar_visible: avatarVisible,
      avatar_animation: avatarAnimation,
      voice_mode_placeholder: voiceModePlaceholder,
      theme_mode: themeMode,
      safe_workspace_folder: safeWorkspaceFolder.trim(),
    });
    setSaving(false);
    logActivity(userId, 'settings_changed', `${assistantName.trim()} | ${tone}`);
    onSettingsSaved?.(saved);
    notifyUser('Settings saved', 'Your Tokyo settings were saved in this browser.');
    } catch (error) { notifyUser('Settings could not be saved', error instanceof Error ? error.message : 'Try again.'); }
    finally { setSaving(false); }
  };

  const applySecurityPatch = async (
    patch: Partial<PermissionSettings>,
    actionType: string,
    successMessage: string,
  ) => {
    setSecuritySaving(true);
    try {
      const nextPermissions = await updateEffectivePermissionSettings(userId, patch);
      setPermissions(nextPermissions);
      await logActivity(userId, actionType, successMessage, {
        permission_used: 'settings_security',
        result: 'success',
        changed_permissions: Object.keys(patch),
      });
      notifyUser('Security updated', successMessage);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Security update failed.';
      await logActivity(userId, `${actionType}_failed`, message, {
        permission_used: 'settings_security',
        result: 'failure',
      });
      notifyUser('Security update failed', message);
    } finally {
      setSecuritySaving(false);
    }
  };

  const disableDeviceAccess = () =>
    applySecurityPatch(
      deviceAccessPatch,
      'security_device_access_disabled',
      'All current device, file, clipboard, command, and automation permissions are off.',
    );

  const disableAutomation = () =>
    applySecurityPatch(
      automationPatch,
      'security_automation_disabled',
      'Automation and command-style permissions are off.',
    );

  const disableMemoryAccess = () =>
    applySecurityPatch(
      { memory_access: false },
      'security_memory_access_disabled',
      'Memory access is off. Existing memories remain stored until you delete them.',
    );

  const lockTokyo = async () => {
    setSecuritySaving(true);
    try {
      if (!emergencyLocked) {
        await onToggleEmergencyLock();
      }
      await logActivity(userId, 'security_tokyo_locked', 'Tokyo locked from Settings > Security.', {
        permission_used: 'settings_security',
        result: 'success',
      });
      notifyUser('Tokyo locked', 'Emergency Lock is active and risky permissions are paused.');
    } finally {
      setSecuritySaving(false);
    }
  };

  return (
    <Screen>
      <Text style={styles.heading}>Settings</Text>
      <ConnectionSettings />
      <View style={styles.card}>
        <Text style={styles.label}>Signed in as</Text>
        <Text style={styles.value}>{userEmail}</Text>
      </View>

      <View style={styles.grid}>
        <View style={styles.card}>
          <Text style={styles.label}>Assistant name</Text>
          <TextInput
            placeholder="Tokyo"
            placeholderTextColor={colors.muted}
            value={assistantName}
            onChangeText={setAssistantName}
            style={styles.input}
          />
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Your display name</Text>
          <TextInput
            placeholder="Display name"
            placeholderTextColor={colors.muted}
            value={displayName}
            onChangeText={setDisplayName}
            style={styles.input}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Assistant personality tone</Text>
        <View style={styles.wrap}>
          {tones.map((item) => (
            <Pill key={item} label={item} active={tone === item} onPress={() => setTone(item)} />
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Assistant personality</Text>
        <TextInput
          multiline
          placeholder="Assistant personality"
          placeholderTextColor={colors.muted}
          value={assistantStyle}
          onChangeText={setAssistantStyle}
          style={[styles.input, styles.textArea]}
        />
      </View>

      <View style={styles.grid}>
        <ToggleCard title="Avatar visibility" value={avatarVisible} onPress={() => setAvatarVisible(!avatarVisible)} />
        <ToggleCard title="Avatar animation" value={avatarAnimation} onPress={() => setAvatarAnimation(!avatarAnimation)} />
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Theme mode</Text>
        <View style={styles.wrap}>
          {themeModes.map((item) => (
            <Pill key={item} label={item} active={themeMode === item} onPress={() => setThemeMode(item)} />
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionHeading}>Security</Text>
        <Text style={styles.detail}>
          Sensitive capabilities use least privilege: Tokyo cannot gain new device, memory, or automation permissions
          automatically. Disable access here, then re-enable individual permissions from the Permissions screen only when needed.
        </Text>
        <View style={styles.securityGrid}>
          <SecurityAction
            title="Disable All Device Access"
            detail="Turns off app launch, website opening, file workspace, clipboard, automation, commands, and full device controls."
            disabled={securitySaving}
            onPress={disableDeviceAccess}
          />
          <SecurityAction
            title="Disable Automation"
            detail="Turns off browser automation, broad device controls, command access, and full device control placeholders."
            disabled={securitySaving}
            onPress={disableAutomation}
          />
          <SecurityAction
            title="Disable Memory Access"
            detail="Stops chat from reading saved memories until memory access is manually restored."
            disabled={securitySaving}
            onPress={disableMemoryAccess}
          />
          <SecurityAction
            title={emergencyLocked ? 'Tokyo Locked' : 'Lock Tokyo'}
            detail={emergencyLocked ? 'Emergency Lock is already active.' : 'Activates Emergency Lock and pauses risky permissions immediately.'}
            disabled={securitySaving || emergencyLocked}
            onPress={lockTokyo}
          />
        </View>
        <View style={styles.securityStatus}>
            <Text style={styles.statusText}>Memory access: {permissions ? (permissions.memory_access ? 'On' : 'Off') : 'Unknown'}</Text>
          <Text style={styles.statusText}>Device access: {hasAnyDeviceAccess(permissions) ? 'Some enabled' : 'Off'}</Text>
          <Text style={styles.statusText}>Automation: {hasAnyAutomationAccess(permissions) ? 'Some enabled' : 'Off'}</Text>
        </View>
        <PrimaryButton tone="neutral" title="Open Audit Logs" onPress={() => setExpanded('logs')} />
      </View>

      <View style={styles.grid}>
        <View style={styles.card}>
          <Text style={styles.label}>AI configuration</Text>
          <Text style={styles.value}>{health?.ai.connected ? 'Configured, unverified' : 'Setup required'}</Text>
          <Text style={styles.detail}>{health?.ai.message ?? 'Start the API server to check AI status.'}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Research configuration</Text>
          <Text style={styles.value}>{health?.research.connected ? 'Configured, unverified' : 'Setup required'}</Text>
          <Text style={styles.detail}>{health?.research.message ?? 'Start the API server to check research status.'}</Text>
        </View>
        <View style={[styles.card, emergencyLocked && styles.warningCard]}>
          <Text style={styles.label}>Emergency lock status</Text>
          <Text style={styles.value}>{emergencyLocked ? 'Active' : 'Off'}</Text>
          <Text style={styles.detail}>
            {emergencyLocked ? 'Sensitive permissions are paused until you unlock.' : 'Sensitive permissions are available under your settings.'}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Backend and secret setup</Text>
        <Text style={styles.value}>API base URL: {apiBaseUrl}</Text>
        <Text style={styles.detail}>OpenAI API key: set OPENAI_API_KEY in .env on the API server only.</Text>
        <Text style={styles.detail}>Model name: set OPENAI_MODEL in .env.</Text>
        <Text style={styles.detail}>Research provider/key: set RESEARCH_PROVIDER and RESEARCH_API_KEY in .env.</Text>
        <Text style={styles.detail}>Supabase URL/anon key: set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY for the browser.</Text>
        <Text style={styles.detail}>Supabase uses your signed-in session. A service-role key is not needed.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Safe file workspace</Text>
        <TextInput
          placeholder="Example: C:\\Users\\hp\\Documents\\Tokyo Workspace"
          placeholderTextColor={colors.muted}
          value={safeWorkspaceFolder}
          onChangeText={setSafeWorkspaceFolder}
          style={styles.input}
        />
        <Text style={styles.detail}>
          File search/open/create actions are disabled until this folder is set, and every file action still requires approval.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Safety scope</Text>
        <Text style={styles.value}>
            Approved actions can open apps and websites, read selected PDFs, and list or create text files in your workspace.
            File deletion and arbitrary commands are unavailable.
        </Text>
      </View>

      <PrimaryButton disabled={saving} title={saving ? 'Saving...' : 'Save settings'} onPress={saveSettings} />
      <DiagnosticSection title="Permissions" open={expanded === 'permissions'} onToggle={() => setExpanded(expanded === 'permissions' ? 'preferences' : 'permissions')}><AccessScreen emergencyLocked={emergencyLocked} userId={userId} /></DiagnosticSection>
      <DiagnosticSection title="System & Audit Logs" open={expanded === 'logs'} onToggle={() => setExpanded(expanded === 'logs' ? 'preferences' : 'logs')}><ActivityLogsScreen userId={userId} /></DiagnosticSection>
      <DiagnosticSection title="Device File Workspace" open={expanded === 'files'} onToggle={() => setExpanded(expanded === 'files' ? 'preferences' : 'files')}><FileWorkspaceScreen emergencyLocked={emergencyLocked} userId={userId} /></DiagnosticSection>
      <DiagnosticSection title="Avatar Profile" open={expanded === 'avatar'} onToggle={() => setExpanded(expanded === 'avatar' ? 'preferences' : 'avatar')}><AvatarModelSettingsScreen userId={userId} /></DiagnosticSection>
      <View style={styles.gap} />
      <PrimaryButton tone="danger" title={isSupabaseConfigured ? 'Log out' : 'Exit demo mode'} onPress={onSignOut} />
    </Screen>
  );
}

function Pill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.pill, active && styles.activePill]}>
      <Text style={[styles.pillText, active && styles.activePillText]}>{label}</Text>
    </Pressable>
  );
}

function ToggleCard({ title, value, onPress, detail }: { title: string; value: boolean; onPress: () => void; detail?: string }) {
  return (
    <Pressable onPress={onPress} style={styles.card}>
      <Text style={styles.label}>{title}</Text>
      <Text style={styles.value}>{value ? 'On' : 'Off'}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      <View style={[styles.toggle, value && styles.toggleOn]}>
        <View style={[styles.knob, value && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

function SecurityAction({
  title,
  detail,
  disabled,
  onPress,
}: {
  title: string;
  detail: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[styles.securityAction, disabled && styles.disabledAction]}>
      <Text style={styles.securityTitle}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </Pressable>
  );
}

function hasAnyDeviceAccess(permissions: PermissionSettings | null) {
  if (!permissions) return false;
  return Object.keys(deviceAccessPatch).some((key) => permissions[key as keyof PermissionSettings]);
}

function hasAnyAutomationAccess(permissions: PermissionSettings | null) {
  if (!permissions) return false;
  return Object.keys(automationPatch).some((key) => permissions[key as keyof PermissionSettings]);
}

const styles = StyleSheet.create({
  heading: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    marginBottom: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  card: {
    minWidth: 240,
    flex: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    gap: spacing.xs,
  },
  warningCard: {
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  sectionHeading: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  value: {
    color: colors.text,
    lineHeight: 21,
  },
  detail: {
    color: colors.muted,
    lineHeight: 20,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: spacing.md,
    backgroundColor: colors.background,
    color: colors.text,
  },
  textArea: {
    minHeight: 104,
    textAlignVertical: 'top',
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  pill: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
  },
  activePill: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryDark,
  },
  pillText: {
    color: colors.muted,
    fontWeight: '800',
  },
  activePillText: {
    color: colors.text,
  },
  securityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  securityAction: {
    minWidth: 240,
    flex: 1,
    padding: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
    gap: spacing.xs,
  },
  disabledAction: {
    opacity: 0.55,
  },
  securityTitle: {
    color: colors.warning,
    fontWeight: '900',
  },
  securityStatus: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  statusText: {
    color: colors.text,
    fontWeight: '800',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  toggle: {
    width: 50,
    height: 28,
    borderRadius: 14,
    padding: 3,
    backgroundColor: colors.border,
  },
  toggleOn: {
    backgroundColor: colors.primary,
  },
  knob: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.text,
  },
  knobOn: {
    marginLeft: 22,
  },
  gap: {
    height: spacing.sm,
  },
});
