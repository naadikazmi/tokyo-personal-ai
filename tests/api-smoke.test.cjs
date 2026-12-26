const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

test('local server rejects disallowed origins and disables device actions by default', async t => {
  // Run against a clean, isolated copy so developer .env settings and keys cannot affect tests.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tokyo-api-smoke-'));
  const dir = path.join(root, 'server');
  fs.mkdirSync(dir);
  for (const file of ['index.js', 'security.js']) fs.copyFileSync(path.join(__dirname, '../server', file), path.join(dir, file));
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP };
  const child = spawn(process.execPath, ['-e', "require('./server/index.js').startServer({preferredPort:19083}).then(x=>console.log('READY '+x.port));"], {
    cwd: root,
    env: Object.fromEntries(Object.entries(env).filter(([,value]) => value !== undefined)),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => {
    child.kill();
    await new Promise(resolve => child.exitCode !== null || child.signalCode !== null ? resolve() : child.once('exit', resolve));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const port = await new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => reject(new Error('API startup timed out')), 10000);
    child.stdout.on('data', data => {
      output += data;
      const match = /READY (\d+)/.exec(output);
      if (match) { clearTimeout(timeout); resolve(Number(match[1])); }
    });
    child.once('error', error => { clearTimeout(timeout); reject(error); });
    child.once('exit', code => { clearTimeout(timeout); reject(new Error('API exited: ' + code)); });
  });
  const url = 'http://127.0.0.1:' + port;
  const health = await fetch(url + '/api/settings/status', { headers: { Origin: 'http://127.0.0.1:8082' } });
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('access-control-allow-origin'), 'http://127.0.0.1:8082');
  const denied = await fetch(url + '/api/settings/status', { headers: { Origin: 'https://example.org' } });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  const disabled = await fetch(url + '/api/actions/execute', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:8082' },
    body: JSON.stringify({ type: 'test_workspace', payload: {} }),
  });
  assert.equal(disabled.status, 403);
  assert.equal((await disabled.json()).code, 'DEVICE_ACTIONS_DISABLED');
  const wrongType = await fetch(url + '/api/chat', { method: 'POST', body: '{}' });
  assert.equal(wrongType.status, 415);
  const chat = await fetch(url + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }) });
  assert.equal(chat.status, 200);
  assert.equal((await chat.json()).mode, 'local');
  const cloud = await fetch(url + '/api/memories');
  assert.equal(cloud.status, 503);
});
