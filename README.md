# Tokyo Personal AI

Local-first Windows assistant built with Expo SDK 56, React Native, TypeScript,
Electron and a loopback Node API. Optional cloud synchronization uses Supabase.

This is an actively developed assistant, not a finished autonomous operating system.
AI failures are shown explicitly: there are no simulated chat or research answers.

## Run

Use Node.js 22 LTS or newer:

```powershell
npm install
npm run dev
```

The launcher prints the browser URL and a browser pairing code. Open Settings,
enter that code, and pair the browser with this API process. Restarting the API
requires pairing again. Never share the code. Default ports are 8082 (web) and
8083 (API); launchers find available alternatives.

For Electron development:

```powershell
npm run desktop:dev
```

Electron starts its own API and obtains its session through an isolated preload
bridge. Do not launch a second API for that desktop instance. Local-only mode
does not require a Supabase account; select Continue as Demo User.

## Application Hubs

The application has four primary destinations: Chat, Workspace, Memory and Settings.
At widths of 768px and above, a collapsible sidebar replaces the mobile bottom tabs.
Chat contains Normal, Coding, Research and Study modes; the avatar opens separately
from the compact header. Conversations, folders, message editing, regeneration and
cancellation remain available. Markdown responses include highlighted, copyable code.

Workspace combines Notes (Markdown editor and live preview), PDF Studio (page viewer
and document questions) and Planner. Memory combines persistent memories and the
explicitly captured Clipboard Stream. Settings contains provider configuration,
permissions, audit logs, the device file workspace and avatar settings.

Ctrl+K / Cmd+K opens searchable navigation, agent modes and quick actions. Destructive
history actions still ask for confirmation. `/code`, `/research`, `/study` and `/plan`
select their corresponding workspace. The attachment button opens PDF Studio; it
does not silently upload arbitrary documents to a cloud provider.

Fresh browser PDF imports render the original pages. Reopened saved sessions and
desktop-selected sessions show a labeled extracted-text preview: original PDF bytes
are not persisted in browser storage. Re-upload a PDF to restore its original layout.
Clipboard history is local, capped at 50 explicitly captured text entries, and not
polled automatically. Local storage is not encrypted.

## AI Configuration

Use `.env.example` as the configuration reference. Put private provider credentials
only in the server `.env` file or environment, never in `EXPO_PUBLIC_*` variables.
Restart the API after changing server configuration. Select the provider and
model under Settings. Credentials are not entered into the browser UI.

| Provider | Server configuration |
| --- | --- |
| OpenAI | `OPENAI_API_KEY`, optional `OPENAI_MODEL` |
| Claude | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| Ollama | `OLLAMA_MODEL`, optional loopback `OLLAMA_BASE_URL` |

Ollama must already be installed, running, and have the chosen model downloaded.
Cloud providers may incur charges. Chat sends the conversation and, only when
enabled, selected memories to that provider. PDF generation requests separate
document-sharing consent. Local notes, history and saved documents remain
usable without AI credentials. Offline AI requires a working local Ollama model.

## Research

Wikipedia encyclopedia search is available by default without an API key.
Research also includes Open Library book search from the public-apis directory.
Choose Wikipedia or Open Library in Research without editing `.env`. Sources only
is selected initially so both work without AI credentials. Open Library returns
book titles, authors, publication years and subjects, not the contents of books.
Requests are limited to five records and spaced at least 1.1 seconds apart.
The existing research permission, cancellation and audit controls apply.
Select Sources only to retrieve excerpts without an AI provider. This is not a
general web search or independent multi-source verification service.

For wider web search set `RESEARCH_PROVIDER` to `tavily`, `brave`, or `serpapi`,
and supply `RESEARCH_API_KEY`. Enable research permission manually. Queries go
to the selected search provider when you run research. AI synthesis needs a
configured model. Deep research performs up to four searches; reports validate
citation IDs, but users must still verify factual claims against original sources.

The free API directory was used for discovery, not as a trust guarantee:
[public-apis](https://github.com/public-apis/public-apis).
Wikipedia uses the official [MediaWiki Search API](https://www.mediawiki.org/wiki/API:Search)
and [TextExtracts](https://www.mediawiki.org/wiki/Extension:TextExtracts).
Book lookup uses the official [Open Library Search API](https://openlibrary.org/dev/docs/api/search).
Retain source attribution when exporting excerpts.

## Security

- API binds to loopback only, checks browser origins and requires a session token.
- Device permissions, memory retrieval, PDF processing and voice start disabled.
- Every supported device action requires visible approval and a short-lived,
  single-use approval bound to its exact payload. Permissions are checked again
  during execution. The AI never receives permission-management tools.
- File actions are confined to the explicitly approved workspace. Existing
  targets are resolved to reject traversal and symlink escapes. Text creation
  cannot overwrite files or create executable extensions.
- Lock cancels AI jobs, invalidates approvals and disables all permissions.
  Unlock does not restore them. Already-launched applications cannot be recalled.
- Device audit records time, action, result and permission locally. Activity Logs
  displays that audit alongside local application events.
- Arbitrary command execution, deletion and unrestricted automation are not
  implemented. Do not enable broader controls expecting them to work.

Browser-development security data lives in `.tokyo-runtime/data`; packaged desktop
security data lives in the app's user-data `data` directory. Browser notes and
history use local application storage. These stores are not encrypted. The current
trust boundary is one trusted local OS user, not hostile users sharing a machine.
A compromised renderer or local process remains a risk; this is not a hardened
security sandbox. Never expose the API through a public tunnel.

## Memory and Documents

Memories support categories, importance, editing, timeline order and ranked lexical
search. Only relevant enabled memories are passed to chat. This is not embedding
search. Cloud synchronization is explicit, uses stable IDs and deletion tombstones,
and requires the supplied migrations and a signed-in Supabase session.

PDF extraction supports text PDFs up to 30 MB and 1,000 pages. Generation accepts
at most 300 chunks, processes every accepted chunk, and produces structured notes,
flashcards and quizzes. PDF questions retrieve matching excerpts with page numbers.
Scanned PDFs need OCR, which is not included. Exports are Markdown, not PDF files.
The installed PDF.js worker is copied into `public/` during install/start/build.

Study Mode and PDF notes include flip cards, selectable MCQ practice, timed exams,
scores and weak-question review. Study decks and progress are saved locally.
Malformed generated quizzes are rejected rather than silently presented as valid.
The PDF library refuses imports beyond 20 documents instead of deleting older ones.

Apply migrations in order to your own Supabase project:

1. `supabase/migrations/20260620_personal_ai_core.sql`
2. `supabase/migrations/20261010_memory_v2_profiles.sql`

Review and back up existing databases before applying migrations. Cloud deployment
is not performed automatically. The local API no longer exposes generic cloud CRUD
routes or uses a Supabase service-role credential.

## Avatar and Voice

The original realistic character portrait is `assets/tokyo-realistic.png`.
It has activity-state accents, not a rigged 3D face or lip synchronization.
Voice uses browser speech recognition and synthesis where supported. Recognition
may use the browser vendor's cloud service and requires explicit permission.
Electron/native microphone compatibility is not guaranteed.

## Verification and Packaging

```powershell
npm run typecheck
npm test
npm run build:web
npm run desktop:pack
npm run desktop:build
```

Desktop output goes to `release/`. Installer signing and distribution certification
are not configured. Provider tests mock responses; they do not validate real keys,
billing or every model's capabilities.

See [implementation status](docs/upgrade-status.md) for tested changes, limitations
and remaining work. The earlier [audit](docs/current-status-audit.md) describes the
pre-upgrade baseline and is not a current feature inventory.
See the [four-hub interface refactor](docs/navigation-refactor.md) for navigation,
component ownership, security boundaries and browser verification details.
