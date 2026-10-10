# Functional Upgrade Status

## Architecture

React screens -> authenticated loopback API -> permission gate -> provider/search
adapter. Desktop actions additionally require a one-use approval. The Electron
preload exposes only narrow IPC methods, with sender validation in the main process.
Local browser data and the authoritative server security/audit store are separate.

## Implemented

| Area | Files | Behavior |
| --- | --- | --- |
| Security | `server/security.js`, `server/index.js`, `desktop/main.js`, `desktop/preload.js`, `src/lib/permissions.ts` | Session pairing, host/origin checks, permission checks, lock cancellation, payload-bound approvals, workspace confinement, local audit |
| Providers | `server/providers.js`, `src/lib/api.ts`, `src/components/ConnectionSettings.tsx` | OpenAI Responses streaming; Claude, Gemini and loopback Ollama adapters; explicit configuration/errors |
| Chat | `src/screens/ChatScreen.tsx`, `src/lib/assistant.ts`, `src/lib/conversations.ts` | Streaming, stop, edit, regenerate, local conversations/folders, action approvals |
| Memory | `src/lib/memory.ts`, `src/lib/retrieval.ts`, `src/screens/MemoriesScreen.tsx` | Ranked lexical retrieval, categories, importance, last-access timestamps, stable sync IDs and delete tombstones |
| Research | `server/search.js`, `server/intelligence.js`, `src/screens/ResearchScreen.tsx` | Free Wikipedia and Open Library sources-only search with an in-app selector, paid web-search adapters, model synthesis, citation-ID validation, follow-ups, multi-query research, notes/export |
| PDFs | `src/lib/pdfNotes.ts`, `src/screens/PdfNotesScreen.tsx`, `server/intelligence.js`, `scripts/sync-pdf-worker.js` | Text extraction, all-chunk processing, notes/questions, sharing consent, local worker, Markdown download |
| Study/coding/clipboard | Corresponding files under `src/screens/` | Real provider generation instead of canned templates |
| Practice and progress | `src/components/StudyPractice.tsx`, `src/lib/study.ts`, `server/study.js` | Flip cards, scored MCQs, timed exams, saved study decks, weak-question review and strict model-output validation |
| Voice | `src/lib/voice.ts`, `src/screens/ChatScreen.tsx` | User-triggered browser recognition and speech synthesis, stop controls |
| Portrait | `src/components/avatar/TokyoAvatar.tsx`, `assets/tokyo-realistic.png` | Generated original realistic adult character with active-state indicator |
| Database | `supabase/migrations/20261010_memory_v2_profiles.sql` | Memory metadata/index and owner-protected profiles table |

## Verification

- TypeScript check passed during implementation; rerun after any further edits.
- 28 automated tests passed, including real loopback HTTP access-control tests,
  two-page PDF extraction, memory filtering, and quiz scoring/schema checks.
- Live Wikipedia query returned five titled, source-linked excerpts.
- Original portrait and chat controls inspected in the browser.
- Browser pairing and the no-provider error path verified without canned replies.
- Isolated browser test with deterministic fixture data verified card reveal,
  answer selection, 50% scoring, weak-question feedback, automatic timed submission,
  and persistence of decks/scores across reloads. Fixtures are confined
  to `tests/preview-server.js` and are never part of the production AI path.
- Desktop and 390-pixel chat layouts inspected; production Expo web export passed.
- Retired the unused Supabase chat function locally. Any previously deployed copy
  must be removed or redeployed separately; local edits do not alter deployments.
- Real cloud AI generation, Supabase migrations/sync, microphone capture and
  packaged installer behavior need environment-specific acceptance testing.

## Remaining Work, In Order

1. Production hardening: encrypted local database and secret vault, XSS/CSP review,
   OS-level approval isolation, configurable audit retention, signed installers, upgrade
   migrations, backup/restore, dependency vulnerability review and abuse limits.
2. Priority 1 acceptance: configure a real model, test streaming cancellation,
   costs and provider errors; test Supabase RLS with two users; compare PDF notes
   to source text; evaluate citation accuracy and retrieval recall on a real corpus.
3. Advanced knowledge: embeddings/background indexing, attachment storage and
   extraction for DOCX/PPTX/images/audio/video, OCR, document highlighting, versioned
   knowledge graph, attachment privacy and deletion semantics.
4. Study/productivity: MCQ practice, timed exams, saved decks, flashcard flipping and
   local scores/weak-question history are implemented. Remaining: true/false and
   short-answer assessment, broader subject analytics, goals/habits, calendar OAuth
   and real reminder scheduling.
5. Priority 2: reliable native voice, narrowly scoped automation executors with
   native confirmation, and multi-agent orchestration with budgets and cancellation.
   No unrestricted shell executor should be added.
6. Priority 3: commissioned/licensed rigged 3D character, expression blendshapes,
   lip synchronization and genuine hair/eye/outfit customization. The current
   realistic portrait is not a 3D model. Existing style/voice profile metadata does
   not yet alter the portrait's physical appearance.

Do not call this perfect or production-certified. The functional foundation is
substantially stronger, but the complete master specification is not finished.
