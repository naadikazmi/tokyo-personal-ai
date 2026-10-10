# Tokyo Personal AI: Current Project Status

Reviewed: October 10, 2026. Scope: the current local checkout, including uncommitted changes.

## Overall Assessment

Tokyo is a buildable functional prototype / early MVP. It has real local storage, a desktop shell, local productivity tools, and code for OpenAI and search-provider integrations. Its present runtime uses template-based chat, research outlines, and heuristic PDF notes. It is not ready for production or trusted device access.

No meaningful completion percentage can be established from the code alone. Feature existence, integration completeness, and verified runtime behavior are different measures.

## Verification

| Check | Result |
| --- | --- |
| TypeScript (`tsc --noEmit`) | Passed |
| Backend JavaScript syntax | Passed |
| Expo SDK 56 web export | Passed; output in `.tokyo-runtime/audit-web` |
| Chat API with present configuration | HTTP 200, `mode: local` |
| Research API with present configuration | HTTP 200, zero live sources, offline planning summary |
| PDF notes API with sample extracted text | HTTP 200, `mode: local` |
| Workspace listing without authentication, permission, or approval | HTTP 200, `ok: true`; unrelated Origin accepted with CORS `*` |

The temporary API used for these checks was shut down. No apps were launched, files deleted, commands executed through Tokyo, or cloud records changed. Local environment values were checked without printing secrets.

The `.env` file contains Supabase URL/key entries, but no OpenAI or research-provider credentials. The live Supabase deployment, login flows, schema installation, provider billing, desktop installer, and native mobile behavior were not validated. The TypeScript check excludes Supabase Edge Functions.

The Expo SDK 56 reference was consulted: https://docs.expo.dev/versions/v56.0.0/.

## Feature Status

| Area | Present behavior | Missing / incomplete |
| --- | --- | --- |
| Application | 15 navigable sections, shared components, error boundary, persistent demo session | Automated regression checks and production release validation |
| Authentication | Supabase email login/signup, Google OAuth code, password reset code | Live verification; native OAuth/deep-link handling; Google disabled without explicit environment flag |
| Chat | Local history, action cards, OpenAI HTTP implementation, deterministic fallback | OpenAI credentials in current runtime; streaming; edit/regenerate; conversation folders; cancellation |
| Memory | Local/cloud CRUD, tags, local enable/disable, substring search | Semantic/ranked retrieval, importance, last-access tracking, timeline, attachments, consistent synchronization |
| Research | Search adapters plus OpenAI snippet synthesis, local history, source list | Present credentials; full-page reading, claim-level citations, follow-ups, deep research, export, reopenable history |
| PDF notes | Text extraction code, session storage, OpenAI note-generation path, local heuristic notes | Browser worker setup, OCR, long-document processing, AI PDF chat, highlights, actual file export |
| Study | Local topic templates, save to notes, quiz/flashcard text | Topic-grounded AI content, interactive scoring, exam timer, progress/weak-area tracking |
| Coding | Fixed examples and explanation/debug checklists | Prompt-specific AI fixing/refactoring and multi-file context |
| Notes | Local create/edit/delete/search/pin/categories | Rich documents, linked workspace content, cloud synchronization |
| Planner | Local tasks, priorities, deadlines, completion and filters | Scheduled notifications, calendar integration, goals/habits, AI planning |
| Clipboard | User-triggered browser clipboard read, basic string transformations | Real rewriting/translation; Send to Chat does not invoke generation |
| Desktop | Electron startup, folder/PDF pickers, allowlisted Windows app opening, file listing/search/write | Enforced backend approval, automation broker, browser/keyboard/mouse automation |
| Security | Permission controls, Settings kill-switch buttons, UI action approvals, emergency-lock state | Trusted server enforcement, cancellation, durable local audits, deny-by-default sensitive access |
| Avatar | Animated 2D states, stored profile metadata | Appearance fields connected to renderer, voice, expanded customization |
| Offline | Notes, tasks, memories, saved documents and template responses | Local inference provider such as Ollama |
| Multiple providers / agents / graph | No implementation found | Claude, Gemini, Ollama, multi-agent orchestration, knowledge graph |

## Highest-Priority Findings

### 1. Device actions bypass the permission and approval interface

`server/index.js:25`, `server/index.js:185`, `server/index.js:804`, `src/lib/api.ts:96`.

The local API has no authentication or trusted approval verification. `executeAction` dispatches requests directly. A read-only request to `list_files`, with an unrelated Origin and no user/permission/approval data, successfully listed the project. The UI emergency lock does not stop direct API calls.

The default loopback binding reduces network exposure but does not make callers trusted. Browser restrictions may affect individual attack paths; the API itself accepts arbitrary Origins.

Plan: authenticate the local application, restrict allowed Origins/Hosts, check permissions and lock state at execution time, and bind one-use approvals to the exact action and payload. Record execution results in the trusted process. Apply this before expanding device actions.

### 2. The safe folder is supplied by each request

`server/index.js:931`, `server/index.js:944`, `server/index.js:438`, `src/screens/WorkspaceScreen.tsx:94`.

The backend trusts `payload.safeFolder`, creates it if necessary, and only checks paths relative to that supplied folder. It does not compare against a trusted, user-approved workspace. PDF extraction accepts an arbitrary existing PDF path without a picker-issued authorization. Path checks do not resolve symlinks/junctions.

Plan: store approved roots in the trusted desktop process, authorize selected documents separately, resolve real paths, and reject paths outside those grants. Workspace tests/listing need consistent permission, confirmation, and logging behavior.

### 3. Website opening crosses into a command shell

`server/index.js:841`, `server/index.js:896`.

URLs are passed to `cmd.exe /c start`. Setting `shell: false` on `spawn` does not remove command-shell interpretation when the executable itself is `cmd.exe`. URL query characters require careful handling. Exploitation was not attempted during this review.

Plan: use Electron's external-opening API through a validated broker, validate schemes and destinations, and avoid interpolating URLs into a command shell.

### 4. Cloud CRUD trusts caller-supplied ownership

`server/index.js:17`, `server/index.js:985`, `server/index.js:1004`.

The local server does not validate a Supabase user session. Collection routes accept `user_id`; item routes update/delete by ID. If a service-role key is configured, these routes can bypass the database's user-owned RLS protection. With the current anon-key configuration, unauthenticated server queries may instead be rejected by RLS.

Plan: derive ownership from verified sessions, scope every operation, reject unsupported fields, and avoid an unrestricted service-role CRUD proxy. Frontend RLS policies are useful but do not fix a privileged backend route.

### 5. Emergency lock and audit logging are incomplete

`src/lib/permissions.ts:16`, `src/lib/permissions.ts:170`, `src/lib/activity.ts:6`, `src/lib/localDemo.ts:375`, `src/screens/ActivityLogsScreen.tsx:80`.

Emergency lock disables selected UI permissions but does not cancel in-flight work or lock the backend. Ordinary chat can continue sending memory context to OpenAI while locked. Memory/PDF/voice are not included in the risky-permission list. Several sensitive permissions, including app opening and clipboard access, default to enabled.

Logs go to Supabase instead of always being stored locally when cloud logging succeeds. Local retention is capped at 100 entries, logs can be cleared, and action/result/permission fields are inconsistent. Direct backend calls do not pass through client audit logging.

Plan: define explicit lock semantics, add trusted cancellation and execution guards, keep a local durable audit for every sensitive action, and require manual grants for sensitive capabilities.

### 6. Repository conflicts remain unresolved

`README.md:3`, `.gitignore:1`.

Both files contain merge-conflict markers; README is also unmerged in Git. `AI.env` has a staged deletion and an untracked local copy. The server loads `.env`, not `AI.env`.

Plan: reconcile these changes deliberately, preserve intended documentation/ignore rules, and make configuration instructions match the loader. This audit did not resolve existing edits.

## Functional Defects And Integration Gaps

- **Chat memory is bulk context, not retrieval.** `src/lib/assistant.ts:11` sends all available memories. The backend adds them again, duplicating memory context. Add relevance ranking, limits, provenance, and untrusted-data boundaries.
- **Cloud/local memory can disagree.** `src/lib/actions.ts:161` saves chat memories locally, while ChatScreen can load cloud memories exclusively on its next mount. Searches in actions also use only local memories. Use one repository layer that merges and reconciles both stores.
- **Repeated memory sync can duplicate records.** `src/screens/MemoriesScreen.tsx:212` upserts without preserving a stable cloud ID or specifying a unique matching key. Add stable identifiers, retry-safe writes, and conflict handling.
- **Cloud chat history is write-only in the chat screen.** `src/screens/ChatScreen.tsx:119` loads local history even though messages are inserted into Supabase. Clearing chat removes only local history. Add conversation IDs and consistent load/delete behavior.
- **Chat submit has a race window.** `src/screens/ChatScreen.tsx:201` sets its in-flight guard only after awaited persistence and action detection. Rapid submits can overlap. Guard before the first await and cancel stale requests when users/screens change.
- **Browser PDF extraction needs worker setup.** `src/lib/pdfNotes.ts:14` supplies `disableWorker` through a type cast, but installed PDF.js uses `GlobalWorkerOptions.workerSrc` or a worker port. No setup or exported worker asset was found. The web bundle builds, but browser import/extraction requires runtime verification and a supported worker configuration.
- **Long PDFs are silently truncated.** `server/index.js:479` limits each page to 2,500 characters and the whole input to 14,000. Later content may be omitted. Implement page/chunk indexing and complete-document summary aggregation with coverage reporting.
- **PDF Q&A does not call AI.** `src/screens/PdfNotesScreen.tsx:176` invokes local keyword matching. Add retrieved document chunks, page references, grounded generation, and an explicit no-evidence response.
- **PDF upload can transmit private text without per-document cloud approval.** `src/screens/PdfNotesScreen.tsx:138` invokes OpenAI note generation when available. Add a clear approval step describing the destination and document scope.
- **PDF export copies text rather than exporting a file.** `src/screens/PdfNotesScreen.tsx:198` only attempts clipboard writing and can announce success when clipboard support is absent.
- **Research is shallow and its history cannot be reopened.** `server/index.js:330` synthesizes five snippets; `src/screens/ResearchScreen.tsx:112` renders history as passive rows. Add source fetching, evidence-to-claim citation mapping, selectable history, notes, exports, and follow-up state.
- **Study and coding outputs are fixed templates even with OpenAI configured.** `src/screens/StudyModeScreen.tsx:121`, `src/screens/CodingHelperScreen.tsx:127`. Connect those workflows to the provider layer and use validated structured outputs for quizzes/cards.
- **Clipboard rewrites are string edits.** `src/screens/ClipboardScreen.tsx:154` mostly capitalizes, prefixes, or truncates text; translation is a help message. Sending to chat stores a user message but does not trigger a reply.
- **Provider failures can be hidden by demo content.** `src/lib/assistant.ts:48` catches API errors and returns a template. Preserve explicit provider/error status, support retry, and label fallback capability accurately.
- **Health status does not validate OpenAI credentials.** `server/index.js:225` reports connected based on key presence, and Supabase health probes do not demonstrate authenticated user CRUD.
- **Avatar edits do not change the avatar renderer.** `src/screens/AvatarModelSettingsScreen.tsx:123` passes state to TokyoModelStage, which passes only state/animation/size to TokyoAvatar. Profile appearance/voice metadata is not used for rendering or speech.
- **Theme preference is stored but not applied globally.** `src/lib/theme.ts` contains a fixed palette. This is lower priority than the functional issues.
- **A stale desktop entry point exists.** Root `main.js` requires the API module without calling its exported `startServer`; current packaging correctly uses `desktop/main.js`. Clarify/remove the unused launcher after checking external references.
- **Native support is incomplete.** PDF/folder picking and clipboard flows use browser globals or Electron bridges; a physical device's `localhost` API default points to that device. Native document/clipboard adapters and reachable authenticated API configuration are needed.
- **Production resilience is missing.** `server/index.js:196` has no body-size bound; provider fetches have no explicit cancellation/timeouts; PDF/filesystem work can block the main server. No project test suite or CI configuration was found. Add bounded inputs, worker jobs, retry policy, and focused integration/security tests.

## Recommended Delivery Order

### Immediate: Make The Existing Foundation Trustworthy

Files: `server/index.js`, `desktop/main.js`, `desktop/preload.js`, `src/lib/api.ts`, `src/lib/permissions.ts`, `src/lib/activity.ts`, `src/lib/localDemo.ts`, `README.md`, `.gitignore`.

Deliver authenticated local requests, server-side grants, payload-bound approval, persistent lock/cancellation, trusted workspace roots, shell-free opening, durable local audits, bounded inputs, and resolved repository conflicts. Acceptance: direct unauthorized actions fail; lock prevents execution even when a request bypasses the UI.

### Priority 1: Real Chat

Files: `server/index.js`, `src/lib/api.ts`, `src/lib/assistant.ts`, `src/screens/ChatScreen.tsx`, `src/types/app.ts`, Supabase migrations. Add a provider module and conversation/message persistence layer.

Deliver validated OpenAI setup, streaming/cancellation, explicit provider failures, edit/regenerate, conversation history, and bounded context. Acceptance: arbitrary prompts receive provider-generated responses and history survives restart without duplicate sends.

### Priority 1: Real Memory

Files: `src/lib/localDemo.ts`, `src/lib/actions.ts`, `src/lib/assistant.ts`, `src/screens/MemoriesScreen.tsx`, `src/types/app.ts`, Supabase migrations. Add memory repository/index/retrieval modules.

Deliver stable IDs and reconciliation, categorized memories, importance/access timestamps, lexical retrieval first, optional embeddings, timeline, attachment metadata, and consent-based extraction. Acceptance: relevant memories are retrieved for natural-language questions; disabled entries never reach provider context; repeated sync is idempotent.

### Priority 1: Real Research

Files: `server/index.js`, `src/lib/api.ts`, `src/screens/ResearchScreen.tsx`, `src/types/app.ts`, Supabase migrations. Add research-run, source-fetching, and citation modules.

Deliver a verified search provider, bounded source collection, claim-level citations, follow-ups, persisted runs, selectable history, and export. Acceptance: every factual finding has supporting evidence and the user can resume a previous run.

### Priority 1: Real PDF Notes

Files: `src/lib/pdfNotes.ts`, `src/screens/PdfNotesScreen.tsx`, `src/lib/api.ts`, `server/index.js`, `src/types/app.ts`, Supabase migrations. Add document/chunk/highlight storage and background processing.

Deliver working browser/native/desktop import, complete-page indexing, per-document cloud consent, summary formats, retrieved AI Q&A, highlights, and real Markdown/PDF export. Add OCR as an explicit job. Acceptance: questions about late pages work, references match their pages, and scanned PDFs have a defined supported path.

### Priority 2

Voice: replace ChatScreen voice placeholders with real microphone capture, transcription, playback, and explicit permissions. Desktop: expand only through the secured action broker. Agents: share the same provider/retrieval/tool permissions, cancellation, and job/audit model.

Study/coding should reuse real chat and document services; planner integrations should reuse secured task actions and notifications. Add additional providers through the same interface after OpenAI is verified.

### Priority 3

Connect avatar profile fields to rendering and real voice states, then improve responsive navigation, themes, and visual consistency. Do not make these the next milestone while Priority 1 remains incomplete.
