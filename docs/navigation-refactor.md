# Four-Hub Interface Refactor

## Architecture

- `App.tsx` owns the active hub, agent mode, workspace sub-tab and command requests.
  Feature screens are lazy-loaded, while authentication and emergency lock retain
  their existing ownership. Commands are acknowledged once so remounting a screen
  does not replay a prior New Chat, Clear History or New Note request.
- `src/lib/navigation.ts` defines hub and mode types and translates legacy saved
  routes into the new hierarchy. Existing action destinations remain compatible.
- `src/lib/theme.ts` exports the requested design tokens plus compatibility aliases
  for existing feature screens. No remote font dependency is introduced.
- `src/components/layout/` contains desktop/mobile navigation and the compact header.
- `src/components/chat/` separates history rendering, messages, composer, slash
  commands and code blocks. Chat generation still uses the existing provider API,
  memory retrieval, action approval and cancellation paths. Coding mode is checked
  against `coding_helper` on both client and server.
- `src/components/ui/` contains shared icon buttons, sub-tabs, command palette,
  diagnostic sections and a native-safe Markdown renderer.
- `WorkspaceScreen.tsx` combines Notes, PDF Studio and Planner. The former device
  file workspace is preserved as `FileWorkspaceScreen.tsx` under Settings.
- `MemoriesScreen.tsx` wraps `PersistentMemoriesScreen.tsx` and `ClipboardScreen.tsx`.
- `SettingsScreen.tsx` embeds Permissions, System & Audit Logs, Device File Workspace
  and Avatar Profile as expandable sections.

## Data and Security

No Supabase schema change is required. Existing conversations, notes, tasks, memory,
PDF sessions, permissions and logs use their existing stores. New clipboard history
uses the profile-scoped `tokyo:<userId>:clipboard-history` storage key, with 50-entry
and per-entry size limits. Capture is explicit; there is no background polling.

Markdown disables raw HTML and remote images. Code highlighting escapes untrusted
content and limits language registration. Links allow only HTTP(S), reject embedded
credentials and request approval before opening. Electron links use the existing
permission-checked, audited `open_website` action instead of blocked popup windows.
Neither Markdown nor the command
palette gives the model new permissions. Sensitive device actions retain the
existing approval and audit flow. API secrets remain on the server.

The test-only preview server is guarded by `TOKYO_TEST_PREVIEW=1`, uses an isolated
data directory and refuses external calls. Its streaming answers are visibly marked
as fixture data. It is never imported or included in the packaged application.

## Verification

- TypeScript: `tsc --noEmit` passes.
- Regression suite: 32 tests pass, including legacy route mapping, Markdown safety,
  HTML escaping, coding-mode permissions and desktop link approval/denial behavior.
- Browser checks: desktop 1280px and mobile 390px; four-hub navigation, Markdown
  note preview, copy code, Ctrl+K from an editor, keyboard palette selection,
  slash-mode switching, Shift+Enter, Enter-to-send and Stop generation.
- PDF fixture: two-page local import, original-page canvas rendering and page
  navigation verified visually; the detached file-input issue was repaired.
- Installed React/Expo dependencies resolve without peer conflicts. Expo's local
  version map reports dependencies up to date; online validation was unavailable.
- Web export passes. Windows Electron directory packaging passes with temporary
  output outside the workspace; the in-workspace staging rename was blocked by
  Windows (`EPERM`). Interactive Electron installation testing remains unverified.

## Limitations

Original PDF bytes are held only for the current uploaded session. Saved sessions
and native-selected documents show extracted text; re-upload restores original
layout. OCR, new attachment formats and rigged-avatar animation are outside this
refactor. Provider credentials are still required for real AI generation.

Browser verification is not a substitute for an interactive Electron installation
test. Packaging and any remaining platform-specific issues are reported separately.
Existing dependency audit findings and unencrypted local storage remain follow-up
security work; this refactor does not certify the application as production-hardened.
