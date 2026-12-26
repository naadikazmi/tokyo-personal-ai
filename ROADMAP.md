# Tokyo Personal AI roadmap

This is a proposed, living roadmap for an early-stage local-first assistant.
Items are not delivery commitments or claims of completed features.

## Next milestone: secure, usable local assistant

- [ ] Add a trusted local-session/IPC authorization design and server-enforced action approvals, emergency lock, and revocation.
- [ ] Verify authentication and per-user RLS with two isolated Supabase test users.
- [ ] Validate new and upgraded database migrations; provide test data and repeatable setup instructions.
- [ ] Unify local/cloud memory reads and writes, conflict resolution, and intentional deletion.
- [ ] Test Windows launcher, local browser mode and Electron packaging, including startup with missing API configuration.
- [ ] Add frontend integration tests for chat, permission denials and fallback behavior.

## Follow-up: useful AI workflows

- [ ] Streaming chat, cancellation, conversation threads and clear provider errors.
- [ ] Evidence-linked research outputs with independently checkable citations.
- [ ] PDF chunking with page coverage, citations and opt-in cloud processing.
- [ ] Accessible study and planning tools that distinguish templates from actual AI outputs.
- [ ] User-controlled backup/export and deletion across local and optional cloud storage.

## Later: desktop experience

- [ ] Signed Windows builds and verified release artifacts.
- [ ] Secure storage for credentials and explicit integration scopes.
- [ ] Original customizable avatars and opt-in speech recognition/synthesis.
- [ ] Optional mobile and offline model support after desktop safety and reliability are validated.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and testing instructions.
Open an issue before implementing broad changes. We welcome focused fixes,
tests, accessibility improvements and documentation based on actual use.
