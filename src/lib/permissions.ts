import type { PermissionKey, PermissionSettings } from '../types/app';
import { applyLocalEmergencyLock, getLocalPermissionSettings, saveLocalPermissionSettings } from './localDemo';
import { cancelAIRequests, getSecurityState, updateSecurity } from './api';
import { stopVoice } from './voice';
export type { PermissionKey };
export const riskyPermissionKeys: PermissionKey[] = ['open_apps', 'open_websites', 'file_read_access', 'file_write_access', 'clipboard_helper', 'pdf_processing', 'voice_placeholder', 'browser_automation', 'device_control_placeholder', 'system_command_access', 'full_device_control', 'memory_access'];
export async function getEffectivePermissionSettings(userId: string): Promise<PermissionSettings> {
  try {
    const state = await getSecurityState();
    const settings = state.locked ? Object.fromEntries(Object.keys(state.permissions).map(key => [key, false])) as PermissionSettings : state.permissions;
    await saveLocalPermissionSettings(userId, settings);
    return settings;
  } catch {
    const local = await getLocalPermissionSettings(userId);
    for (const key of riskyPermissionKeys) local[key] = false;
    return local;
  }
}
export async function updateEffectivePermissionSetting(userId: string, _settings: PermissionSettings, key: PermissionKey, value: boolean) { return updateEffectivePermissionSettings(userId, { [key]: value }); }
export async function updateEffectivePermissionSettings(userId: string, patch: Partial<PermissionSettings>) {
  if (patch.voice_placeholder === false) stopVoice();
  const state = await getSecurityState();
  const next = await updateSecurity({ permissions: { ...state.permissions, ...patch } });
  await saveLocalPermissionSettings(userId, next.permissions);
  return next.permissions;
}
export async function applyEmergencyLockPermissions(userId: string, locked: boolean) {
  cancelAIRequests();
  if (locked) await applyLocalEmergencyLock(userId, true);
  const state = await updateSecurity({ locked });
  await applyLocalEmergencyLock(userId, locked);
  await saveLocalPermissionSettings(userId, state.permissions);
  return state.permissions;
}
