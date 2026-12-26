# Security policy

Tokyo Personal AI is an early-stage local-first Windows assistant. It is not a
production-ready multi-user service and should not be exposed to untrusted
networks or used to hold sensitive personal or production data.

## Reporting a vulnerability

Use GitHub's **Security** tab and **Report a vulnerability** if private
reporting is enabled. Otherwise contact the maintainer through GitHub and ask
for a private reporting channel, without posting the vulnerability details
publicly. Include the affected version/commit, platform, expected and observed
behavior, and a sanitized reproduction using disposable test data. Do not
include real tokens, personal data, or production credentials.

There is no promised response deadline, bounty, or supported production version.
Please test only instances and data you own or are authorized to use.

## Local deployment boundaries

- Keep the server on loopback. Browser cross-origin requests are restricted to
  expected loopback development origins; this is not authentication against
  other local processes.
- Use a Supabase public anon/publishable key and user access tokens. The local
  API rejects privileged-key configuration and scopes cloud record operations
  to a verified user. Never distribute service-role keys.
- Device actions are disabled by default. The optional development flag does
  not implement a hardened independent approval layer; leave it off for normal
  use. The UI emergency lock is not an OS security boundary.
- Native file access uses the server-configured workspace. Choose a disposable
  folder, not a home directory, system folder, or network share. New text files
  are created exclusively rather than overwritten.
- Local data is not an encrypted vault. Do not store passwords or other secrets
  as memories. Do not send private material to optional AI and search services.
- Apply database migrations on a test project first; review policies and
  backup existing data before applying them to real data.

## Verification

Run `npm test` for dependency-free backend regression tests. Type checking,
web builds, desktop smoke tests, RLS integration tests, and a full security
review are separate requirements. See the [roadmap](ROADMAP.md).
