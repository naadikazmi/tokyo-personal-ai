const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const actionPermissions = {
  open_app: 'open_apps', open_website: 'open_websites', search_files: 'file_read_access',
  list_files: 'file_read_access', test_workspace: 'file_read_access', open_path: 'file_read_access',
  create_text_file: 'file_write_access', extract_pdf: 'pdf_processing',
};
const permissionKeys = ['chat_only', 'research_only', 'study_mode', 'coding_helper', 'memory_access',
  'open_apps', 'open_websites', 'notes_access', 'planner_actions', 'file_read_access', 'file_write_access',
  'clipboard_helper', 'pdf_processing', 'voice_placeholder', 'browser_automation',
  'device_control_placeholder', 'system_command_access', 'full_device_control'];
const fail = (message, status = 403, code = 'ACCESS_DENIED') => Object.assign(new Error(message), { status, code });
const equal = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
const fingerprint = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

function createSecurity({ directory = process.env.TOKYO_DATA_DIR || path.join(__dirname, '..', '.tokyo-runtime', 'data') } = {}) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const stateFile = path.join(directory, 'security.json');
  const auditFile = path.join(directory, 'audit.jsonl');
  const defaults = Object.fromEntries(permissionKeys.map(key => [key, ['chat_only', 'notes_access', 'planner_actions', 'study_mode', 'coding_helper'].includes(key)]));
  let state = { locked: false, permissions: defaults, workspace: '' };
  if (fs.existsSync(stateFile)) {
    try { const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8')); state = { ...state, ...saved, permissions: { ...defaults, ...saved.permissions } }; }
    catch { state.locked = true; }
  }
  const token = crypto.randomBytes(32).toString('hex');
  const pairingCode = crypto.randomBytes(12).toString('hex');
  const approvals = new Map();
  const documents = new Set();
  const jobs = new Set();
  const origins = new Set((process.env.TOKYO_ALLOWED_ORIGINS || 'http://localhost:8082,http://127.0.0.1:8082,http://localhost:8081,http://127.0.0.1:8081').split(',').map(x => x.trim()).filter(Boolean));
  let pairingAttempts = 0;
  let pairingWindow = Date.now();
  const save = value => { fs.writeFileSync(`${stateFile}.tmp`, JSON.stringify(value), { mode: 0o600 }); fs.renameSync(`${stateFile}.tmp`, stateFile); };
  const audit = (action, result, permission = null, detail = '') => {
    if (fs.existsSync(auditFile) && fs.statSync(auditFile).size > 5 * 1024 * 1024) fs.renameSync(auditFile, `${auditFile}.previous`);
    fs.appendFileSync(auditFile, `${JSON.stringify({ id: crypto.randomUUID(), created_at: new Date().toISOString(), action_type: action, result, permission_used: permission, detail })}\n`, { mode: 0o600 });
  };
  function checkPermission(key) {
    if (state.locked) { audit('permission_check', 'denied', key, 'locked'); throw fail('Tokyo is locked. Unlock it in Settings.', 423, 'LOCKED'); }
    if (!state.permissions[key]) { audit('permission_check', 'denied', key); throw fail(`Enable ${key.replaceAll('_', ' ')} in Permissions first.`, 403, 'PERMISSION_REQUIRED'); }
  }
  function realWorkspace(raw) {
    if (!raw || !fs.existsSync(raw) || !fs.statSync(raw).isDirectory()) throw fail('Choose an existing workspace folder.', 400, 'INVALID_WORKSPACE');
    return fs.realpathSync(raw);
  }
  return {
    token, pairingCode, audit, checkPermission,
    addOrigin: origin => origins.add(new URL(origin).origin),
    checkRequest(req) {
      const host = new URL(`http://${req.headers.host || ''}`).hostname;
      if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw fail('Invalid local API host.');
      if (req.headers.origin && !origins.has(req.headers.origin)) throw fail('This origin is not allowed.');
    },
    authenticate(req) { if (!equal(req.headers.authorization, `Bearer ${token}`)) throw fail('Pair this browser with the local API in Settings.', 401, 'PAIRING_REQUIRED'); },
    pair(code) {
      if (Date.now() - pairingWindow > 60000) { pairingAttempts = 0; pairingWindow = Date.now(); }
      if (++pairingAttempts > 5) throw fail('Too many pairing attempts. Wait one minute.', 429, 'RATE_LIMITED');
      if (!equal(code, pairingCode)) { audit('pairing', 'denied'); throw fail('Incorrect pairing code.', 401); }
      audit('pairing', 'success'); return { token };
    },
    getState: () => structuredClone(state),
    update(patch) {
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw fail('Invalid security settings.', 400);
      const next = structuredClone(state);
      if (patch.permissions) {
        for (const [key, value] of Object.entries(patch.permissions)) {
          if (!permissionKeys.includes(key) || typeof value !== 'boolean') throw fail('Invalid permission.', 400);
          if (value && ['browser_automation', 'device_control_placeholder', 'system_command_access', 'full_device_control'].includes(key)) throw fail('This capability is not implemented and cannot be enabled.', 400);
          if (state.locked && value) throw fail('Unlock Tokyo before granting permissions.', 423);
        }
        Object.assign(next.permissions, patch.permissions);
      }
      if (typeof patch.workspace === 'string') next.workspace = patch.workspace ? realWorkspace(patch.workspace) : '';
      if (typeof patch.locked === 'boolean') next.locked = patch.locked;
      if (next.locked) for (const key of permissionKeys) next.permissions[key] = false;
      approvals.clear();
      for (const job of jobs) job.abort();
      save(next);
      state = next;
      audit('security_updated', 'success', 'security', JSON.stringify({ locked: state.locked, changed: Object.keys(patch.permissions || {}), workspaceChanged: typeof patch.workspace === 'string' }));
      return structuredClone(state);
    },
    registerDocument(file) { checkPermission('pdf_processing'); const resolved = fs.realpathSync(file); documents.add(resolved); return resolved; },
    approve(type, payload) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw fail('Invalid action payload.', 400);
      const permission = actionPermissions[type];
      if (!permission) throw fail('Unsupported action.', 400);
      checkPermission(permission);
      if (type === 'extract_pdf') {
        const resolved = fs.realpathSync(String(payload.filePath || ''));
        if (!documents.has(resolved)) throw fail('Choose this PDF using the desktop file picker first.');
      } else if (['file_read_access', 'file_write_access'].includes(permission)) {
        if (!state.workspace || realWorkspace(payload.safeFolder) !== state.workspace) throw fail('The requested folder is not the approved workspace.');
      }
      for (const [id, item] of approvals) if (item.expires < Date.now()) approvals.delete(id);
      if (approvals.size > 100) throw fail('Too many pending approvals.', 429);
      const id = crypto.randomBytes(24).toString('hex');
      approvals.set(id, { hash: fingerprint({ type, payload }), permission, expires: Date.now() + 60000 });
      audit(type, 'approved', permission); return { approvalId: id };
    },
    consume(id, type, payload) {
      const approval = approvals.get(id); approvals.delete(id);
      if (!approval || approval.expires < Date.now() || approval.hash !== fingerprint({ type, payload })) throw fail('A fresh approval for this exact action is required.', 403, 'APPROVAL_REQUIRED');
      checkPermission(approval.permission); return approval.permission;
    },
    workspace(raw) {
      if (!state.workspace || realWorkspace(raw) !== state.workspace) throw fail('Choose and approve a workspace in Settings first.');
      return state.workspace;
    },
    inside(raw, target) {
      const root = this.workspace(raw);
      const resolved = path.resolve(root, target || '.');
      const actual = fs.existsSync(resolved) ? fs.realpathSync(resolved) : path.join(fs.realpathSync(path.dirname(resolved)), path.basename(resolved));
      const relative = path.relative(root, actual);
      if (relative.startsWith('..') || path.isAbsolute(relative)) throw fail('Path is outside the approved workspace.');
      return actual;
    },
    job(permission) { checkPermission(permission); const controller = new AbortController(); jobs.add(controller); return { signal: controller.signal, release: () => jobs.delete(controller) }; },
    logs() { return fs.existsSync(auditFile) ? fs.readFileSync(auditFile, 'utf8').trim().split('\n').filter(Boolean).slice(-500).map(line => JSON.parse(line)).reverse() : []; },
  };
}
module.exports = { createSecurity, actionPermissions, fail };
