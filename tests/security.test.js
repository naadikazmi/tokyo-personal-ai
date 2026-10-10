const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSecurity } = require('../server/security');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tokyo-security-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const workspace = path.join(directory, 'workspace'); fs.mkdirSync(workspace);
  return { directory, workspace, security: createSecurity({ directory }) };
}
test('sensitive capabilities are denied by default', t => {
  const { security } = fixture(t);
  for (const permission of ['open_apps', 'memory_access', 'pdf_processing', 'file_read_access', 'file_write_access', 'research_only']) assert.throws(() => security.checkPermission(permission), { code: 'PERMISSION_REQUIRED' });
});
test('API requires the session token and rejects Unicode mismatches safely', t => {
  const { security } = fixture(t);
  assert.throws(() => security.authenticate({ headers: {} }), { status: 401 });
  assert.throws(() => security.pair('é'.repeat(24)), { status: 401 });
  const { token } = security.pair(security.pairingCode);
  assert.doesNotThrow(() => security.authenticate({ headers: { authorization: `Bearer ${token}` } }));
});
test('reject foreign origins and DNS rebinding hosts', t => {
  const { security } = fixture(t);
  assert.throws(() => security.checkRequest({ headers: { host: 'evil.example:8083' } }));
  assert.throws(() => security.checkRequest({ headers: { host: 'localhost:8083', origin: 'https://evil.example' } }));
  assert.doesNotThrow(() => security.checkRequest({ headers: { host: 'localhost:8083', origin: 'http://localhost:8082' } }));
});
test('action approvals are payload-bound and single use', t => {
  const { security } = fixture(t); security.update({ permissions: { open_websites: true } });
  const payload = { url: 'https://example.com' };
  const first = security.approve('open_website', payload);
  assert.throws(() => security.consume(first.approvalId, 'open_website', { url: 'https://other.example' }));
  const second = security.approve('open_website', payload);
  assert.equal(security.consume(second.approvalId, 'open_website', payload), 'open_websites');
  assert.throws(() => security.consume(second.approvalId, 'open_website', payload));
});
test('lock aborts jobs, revokes permissions and invalidates approvals', t => {
  const { security } = fixture(t); security.update({ permissions: { open_websites: true } });
  const job = security.job('chat_only'); const payload = { url: 'https://example.com' };
  const { approvalId } = security.approve('open_website', payload);
  security.update({ locked: true }); assert.equal(job.signal.aborted, true);
  assert.throws(() => security.consume(approvalId, 'open_website', payload));
  assert.throws(() => security.update({ permissions: { open_websites: true } }));
  security.update({ locked: false }); assert.equal(security.getState().permissions.open_websites, false);
  job.release();
});
test('invalid security updates do not partly grant permissions', t => {
  const { security, directory } = fixture(t);
  assert.throws(() => security.update({ permissions: { file_read_access: true }, workspace: path.join(directory, 'missing') }));
  assert.equal(security.getState().permissions.file_read_access, false);
});
test('workspace rejects path traversal and unapproved roots', t => {
  const { security, workspace, directory } = fixture(t); security.update({ workspace });
  assert.equal(security.inside(workspace, 'note.txt'), path.join(workspace, 'note.txt'));
  assert.throws(() => security.inside(workspace, '../outside.txt'));
  assert.throws(() => security.workspace(directory));
});
test('PDF approval requires native picker registration', t => {
  const { security, workspace } = fixture(t); security.update({ permissions: { pdf_processing: true } });
  const filePath = path.join(workspace, 'document.pdf'); fs.writeFileSync(filePath, '%PDF-test');
  assert.throws(() => security.approve('extract_pdf', { filePath }));
  security.registerDocument(filePath);
  assert.ok(security.approve('extract_pdf', { filePath }).approvalId);
});
test('security persists across restarts but session credentials rotate', t => {
  const { security, directory } = fixture(t); security.update({ locked: true });
  const restarted = createSecurity({ directory });
  assert.equal(restarted.getState().locked, true);
  assert.notEqual(restarted.token, security.token);
  assert.ok(restarted.logs().some(log => log.action_type === 'security_updated'));
});
