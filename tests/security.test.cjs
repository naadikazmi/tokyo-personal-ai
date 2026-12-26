const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const {
  isLoopbackHost, isTrustedOrigin, validateRequest, readJsonBody, approvedWorkspace,
  resolveWorkspaceTarget, createNewTextFile, bearerToken, ownedPayload, isPublicSupabaseKey,
} = require('../server/security');

test('only loopback hosts and expected app origins are accepted', () => {
  assert.equal(isLoopbackHost('127.0.0.1:8083'), true);
  assert.equal(isLoopbackHost('localhost:8083'), true);
  assert.equal(isLoopbackHost('[::1]:8083'), true);
  assert.equal(isLoopbackHost('example.org'), false);
  assert.equal(isTrustedOrigin('http://127.0.0.1:8082'), true);
  assert.equal(isTrustedOrigin('http://localhost:8090'), true);
  assert.equal(isTrustedOrigin('https://example.org'), false);
  assert.equal(isTrustedOrigin('null'), false);
  assert.equal(isTrustedOrigin('http://127.0.0.1:8083', 'http://127.0.0.1:8082'), false);
  assert.throws(() => validateRequest({ headers: { host: 'example.org' } }), { code: 'HOST_NOT_ALLOWED' });
  assert.throws(() => validateRequest({ headers: { host: 'localhost:8083', origin: 'https://example.org' } }), { code: 'ORIGIN_NOT_ALLOWED' });
});

function req(chunks, headers = {}) {
  return Object.assign(Readable.from(chunks.map(value => Buffer.from(value))), { headers });
}

test('JSON request bodies are parsed, typed and bounded', async () => {
  const headers = { 'content-type': 'application/json' };
  assert.deepEqual(await readJsonBody(req(['{"ok":', 'true}'], headers)), { ok: true });
  await assert.rejects(readJsonBody(req(['[]'], headers)), { code: 'INVALID_JSON' });
  await assert.rejects(readJsonBody(req(['{'], headers)), { code: 'INVALID_JSON' });
  await assert.rejects(readJsonBody(req(['abc'], { 'content-type': 'text/plain' })), { code: 'UNSUPPORTED_CONTENT_TYPE' });
  await assert.rejects(readJsonBody(req(['1234', '5678'], headers), 6), { code: 'BODY_TOO_LARGE' });
  await assert.rejects(readJsonBody(req(['{}'], { ...headers, 'content-length': '99' }), 10), { code: 'BODY_TOO_LARGE' });
});

test('workspace cannot be changed by a request or escape the approved root', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokyo-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'approved');
  const outside = path.join(dir, 'outside');
  fs.mkdirSync(outside);
  const approved = approvedWorkspace(root, root);
  assert.throws(() => approvedWorkspace(root, outside), { code: 'WORKSPACE_NOT_APPROVED' });
  assert.throws(() => resolveWorkspaceTarget(approved, '../outside'), { code: 'PATH_OUTSIDE_SAFE_FOLDER' });
  const link = path.join(approved, 'link');
  try { fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch { return; } // Platforms without symlink privileges still test lexical confinement.
  assert.throws(() => resolveWorkspaceTarget(approved, 'link'), { code: 'PATH_OUTSIDE_SAFE_FOLDER' });
});

test('text files are exclusive, validated, and confined', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tokyo-text-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const real = fs.realpathSync(root);
  const file = createNewTextFile(real, 'notes.txt', 'original');
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  assert.throws(() => createNewTextFile(real, 'notes.txt', 'changed'), { code: 'FILE_EXISTS' });
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  for (const filename of ['../escape.txt', 'run.exe', 'CON.txt', 'folder/test.txt']) {
    assert.throws(() => createNewTextFile(real, filename, 'x'), { code: 'INVALID_FILENAME' });
  }
});

test('cloud payloads use verified identity and discard non-allowed fields', () => {
  assert.deepEqual(ownedPayload({ user_id: 'other', id: 'record', content: 'test' }, 'verified', ['content']), {
    user_id: 'verified', content: 'test',
  });
  assert.equal(bearerToken({ authorization: 'Bearer token' }), 'token');
  assert.equal(bearerToken({ authorization: 'Basic token' }), null);
  assert.equal(isPublicSupabaseKey('sb_secret_example'), false);
  assert.equal(isPublicSupabaseKey('sb_publishable_example'), true);
  const fakeJwt = role => 'header.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.signature';
  assert.equal(isPublicSupabaseKey(fakeJwt('anon')), true);
  assert.equal(isPublicSupabaseKey(fakeJwt('service_role')), false);
});
