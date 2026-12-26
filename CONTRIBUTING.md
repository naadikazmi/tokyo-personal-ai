# Contributing to Tokyo Personal AI

Thank you for helping improve Tokyo. The project is a local-first desktop personal assistant; privacy, user control, and safe defaults are central to its design.

## Start with an issue

- Search [existing issues](https://github.com/naadikazmi/tokyo-personal-ai/issues) before opening a new one.
- For a bug, include the Windows/OS version, Node.js version, launch method, expected and actual behavior, and steps to reproduce. Specify whether local/demo mode or optional services were enabled.
- For a feature, describe the user need and intended behavior. Discuss dependency, schema, AI provider, permission, or device-access changes before developing them.
- Redact credentials, personal data, private paths, account identifiers, and conversation content from screenshots and logs. For security-sensitive reports, avoid posting exploit details publicly; check the repository's Security tab for private reporting availability, or request a private channel from the maintainer without including sensitive details.

## Development setup

1. Fork the repository and clone your fork.
2. Install Node.js 22 LTS or newer and npm. Windows is the primary desktop target.
3. Run:

   ```powershell
   npm ci
   Copy-Item .env.example .env
   npm run dev
   ```

4. Work in local/demo mode initially. If an integration needs testing, use your own test-service credentials and a disposable Supabase project. The [README](README.md#environment-variables) explains configuration.
5. Create a focused branch, for example `docs/improve-setup`, `fix/chat-error`, or `feat/planner-filter`.

Read [AGENTS.md](AGENTS.md). Before writing Expo code, consult the [Expo SDK 56 documentation](https://docs.expo.dev/versions/v56.0.0/) as required by the repository instructions.

## Coding guidelines

- Follow the existing TypeScript/React Native patterns, strict TypeScript settings, and shared UI components.
- Keep changes narrowly scoped and avoid unrelated rewrites, dependency upgrades, or formatting churn.
- Preserve local/demo behavior and handle missing credentials, network failures, and optional integrations gracefully.
- Treat client-supplied identities, paths, and approval flags as untrusted inputs when developing backend code. Design for least privilege, server-side authorization, input validation, and per-user ownership where applicable.
- Preserve and strengthen confirmation prompts, allowlists, Emergency Lock, and audit logging. Do not introduce arbitrary command execution, destructive file operations, or expanded device access without design review.
- Do not commit `.env` files containing secrets, API keys, access/refresh tokens, private logs, personal data, generated builds, or dependencies. Keep example configuration free of real credentials.
- Document new environment variables, migration requirements, limitations, and permission changes. Keep third-party license notices intact.

## Checks before submitting

Install dependencies with `npm ci`, then run the checks appropriate to your changes:

```powershell
npx tsc --noEmit
node --check server/index.js
npm run build:web
```

For changes affecting the Electron shell or startup flow, also test `npm run desktop:dev`; for packaging changes, test `npm run desktop:pack` on Windows. Do not commit the generated output.

Run `npm test` for the backend regression suite. Add tests for behavior changes and use `npm run typecheck` for TypeScript. See [SECURITY.md](SECURITY.md) for private vulnerability reporting. Manually smoke-test the affected flows and record what you ran. Depending on the change, test demo startup, chat fallback, integration error handling, permission denials, Emergency Lock, safe workspace boundaries, and authentication or data synchronization with disposable test accounts. Avoid claims that checks passed if they were not run.

## Pull request process

1. Make clear, descriptive commits (for example, `docs: clarify demo configuration`).
2. Push your branch to your fork and open a pull request targeting `main`.
3. Explain the problem, the approach, and any user-visible behavior changes. Link related issues.
4. List the exact checks run, their results, and any known limitations. Include sanitized screenshots for UI changes.
5. Highlight security, privacy, dependency, licensing, database, and configuration impacts where relevant.
6. Respond to review feedback and keep the pull request focused.

## Conduct and licensing

Be respectful, constructive, and welcoming. Only submit work you have the right to contribute. Contributions to original project material are intended to be offered under the repository's [MIT License](LICENSE); preserve upstream copyright notices and clearly identify separately licensed third-party content.
