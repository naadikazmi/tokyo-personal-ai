# Tokyo Personal AI Master Upgrade Roadmap

Tokyo should become a local-first personal AI operating system, not a UI showcase. The implementation order below keeps security, permissions, and audit logging ahead of every feature that can touch files, documents, clipboard, automation, or memory.

## Architecture

### Core Layers

- `src/lib/ai/`: model provider abstraction for OpenAI, Claude, Gemini, Ollama, streaming, retries, and tool-call normalization.
- `src/lib/security/`: permission checks, approval request builders, sensitive-action policy, audit event schema, and emergency lock helpers.
- `src/lib/memory/`: memory CRUD, natural-language retrieval, importance scoring, timelines, attachment references, and graph edges.
- `src/lib/research/`: source search, source normalization, synthesis, citations, follow-up runs, and research workspace persistence.
- `src/lib/documents/`: PDF/DOCX/PPTX/TXT/audio/image extraction and attachment analysis.
- `src/lib/workspace/`: notes, tasks, documents, AI action plans, and safe workspace operations.
- `server/providers/`: server-only model/search integrations and secrets.
- `server/tools/`: desktop-safe tool executors with permission tokens and audit writes.

### State Management

Keep the current local-first pattern, but split persistence by domain:

- Local: AsyncStorage for lightweight settings and chat history; SQLite later for indexed memories, notes, documents, and research.
- Cloud: Supabase only after auth is configured, with RLS on every user-owned table.
- Runtime: React state for active screens; hooks per domain, for example `useSecurityState`, `useMemorySearch`, `useResearchRun`, `usePdfChat`.

## Priority 1

### Real Chat

Files to modify:

- `src/lib/assistant.ts`
- `src/lib/api.ts`
- `server/index.js`
- `src/screens/ChatScreen.tsx`
- `src/types/app.ts`

Implementation:

- Add `AiProvider` interface with `complete`, `stream`, and `toolPlan` methods.
- Move OpenAI calls from generic `server/index.js` into `server/providers/openai.js`.
- Add streaming endpoint `POST /api/chat/stream` using Server-Sent Events.
- Add chat message editing, regenerate, and chat folders.
- Send retrieved memory and document snippets as structured context, not raw all-memory dumps.

Security:

- AI may propose sensitive actions but cannot execute them directly.
- Every tool call must produce a pending action with permission key, preview text, and audit log entry.

### Real Memory V2

Files to modify:

- `src/types/app.ts`
- `src/lib/localDemo.ts`
- `src/screens/MemoriesScreen.tsx`
- `src/lib/assistant.ts`
- `supabase/migrations/*`

Database:

- `memories`: add `category`, `importance`, `last_accessed_at`, `summary`, `keywords`, `project_id`.
- `memory_attachments`: `memory_id`, `file_name`, `mime_type`, `local_uri`, `summary`, `keywords`, `created_at`.
- `memory_edges`: `source_id`, `target_id`, `relation`, `weight`.

TypeScript:

```ts
export type MemoryCategory = 'Personal' | 'Work' | 'Study' | 'Ideas' | 'Projects' | 'Health' | 'Research';

export type MemoryV2 = Memory & {
  category: MemoryCategory;
  importance: 1 | 2 | 3 | 4 | 5;
  last_accessed_at?: string;
  summary?: string;
  keywords: string[];
  attachments: MemoryAttachment[];
};
```

Implementation:

- Build keyword and semantic-style local search first.
- Add memory timeline and category filters.
- Add attachment import metadata before supporting binary storage.
- Update chat retrieval to fetch only top relevant enabled memories.

### Real Research

Files to modify:

- `server/index.js`
- `src/screens/ResearchScreen.tsx`
- `src/types/app.ts`
- `src/lib/api.ts`
- `src/lib/localDemo.ts`

Implementation:

- Replace one-shot summaries with a research run model: query, search results, source cards, notes, citations, synthesis, follow-up questions.
- Store source title, URL, snippet, provider rank, fetched_at, and citation id.
- Add export to Markdown.
- Add deep research as queued multi-step runs, not blocking UI.

Security:

- Cite sources explicitly.
- Label confidence and stale/current status.
- Refuse to invent citations when providers are unavailable.

### Real PDF Notes

Files to modify:

- `src/lib/pdfNotes.ts`
- `server/index.js`
- `src/screens/PdfNotesScreen.tsx`
- `src/types/app.ts`
- `src/lib/localDemo.ts`

Implementation:

- Add per-page chunks and persistent highlights.
- Add PDF chat with retrieval over extracted page chunks.
- Use OpenAI only through the local backend; never expose keys in Expo code.
- Add OCR later behind a separate permission because scanned PDFs can contain sensitive images.

Database:

- `documents`: file metadata and extracted text index.
- `document_chunks`: page, text, embedding later, token count.
- `document_highlights`: page, text, note, color.

## Priority 2

### Voice

Use Expo SDK 56-compatible packages only. Prefer `expo-audio` for recording and `expo-speech` or provider TTS for output after explicit microphone/speaker permission.

Files:

- `src/screens/ChatScreen.tsx`
- `src/lib/voice/`
- `src/types/app.ts`

Security:

- No background microphone.
- Visible recording state.
- Store transcripts only after confirmation.

### Desktop Actions

Files:

- `server/index.js`
- `src/lib/actions.ts`
- `desktop/preload.js`
- `desktop/main.js`

Implementation:

- Keep allowlists.
- Add action preview objects.
- Add read-only file metadata actions before write actions.
- Add command execution only as a future critical permission with typed commands, no arbitrary shell text.

### Multi-Agent System

Files:

- `src/lib/ai/agents.ts`
- `server/providers/*`
- `src/screens/ResearchScreen.tsx`

Agents:

- Planner agent
- Research agent
- Memory curator
- Document analyst
- Security reviewer

Security:

- Agents produce plans; only the user can approve sensitive execution.

## Priority 3

### Avatar Engine

Files:

- `src/components/avatar/*`
- `src/screens/AvatarModelSettingsScreen.tsx`
- `src/types/app.ts`
- `src/lib/localDemo.ts`

Implementation:

- Extend avatar profile with hair, eyes, outfit, background, voice, and personality.
- Add states: happy, thinking, researching, writing, excited, concerned.
- Keep the character original: confident, strategic, fearless, but not a copied character.

### UI Improvements

Files:

- `src/components/*`
- `src/screens/*`
- `src/lib/theme.ts`

Implementation:

- Polish after real functionality works.
- Keep cyberpunk/professional style without blocking usability.
- Add responsive layouts, focused empty states, and animation only where it clarifies state.

## Current Audit Findings

- `README.md` has unresolved merge conflict markers and cannot be treated as reliable documentation.
- Chat falls back to deterministic templates in `src/lib/assistant.ts` and `server/index.js`.
- Study and Coding screens are fully local template generators.
- Research has provider hooks but is still a shallow one-shot synthesis flow.
- PDF notes can extract text PDFs but local generated notes are heuristic; OCR and real PDF chat are missing.
- Memory retrieval passes saved memories directly into chat rather than ranking and retrieving relevant context.
- Voice is explicitly a placeholder.
- Desktop automation is limited to allowlisted app/URL/file actions.
- The local API has permissive CORS and no request authentication, which is acceptable only for loopback development.

## Security Baseline Implemented First

- Settings now has a Security section.
- Users can disable all device access, disable automation, disable memory access, lock Tokyo, and open audit logs.
- Bulk permission updates are centralized in `src/lib/permissions.ts`.
- Security actions write audit logs with result and permission metadata.
