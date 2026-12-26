'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function httpError(message, code, status) {
  return Object.assign(new Error(message), { code, status });
}

function isLoopbackHost(host) {
  try {
    const u = new URL('http://' + host);
    return LOOPBACK_HOSTS.has(u.hostname) && !u.username && !u.password && u.pathname === '/' && !u.search && !u.hash;
  } catch {
    return false;
  }
}

function isTrustedOrigin(origin, configured = '') {
  if (typeof origin !== 'string' || !origin) return false;
  try {
    const u = new URL(origin);
    if (u.origin !== origin || u.protocol !== 'http:' || !LOOPBACK_HOSTS.has(u.hostname)) return false;
    const exact = configured.split(',').map(value => value.trim()).filter(Boolean);
    if (exact.length) return exact.includes(origin);
    // The existing Windows/Expo launchers may select any of 50 web ports.
    // Override with exact origins for a narrower deployment.
    const port = Number(u.port);
    return port >= 8082 && port <= 8131;
  } catch {
    return false;
  }
}

function validateRequest(req, configuredOrigins) {
  if (!isLoopbackHost(req.headers.host || '')) {
    throw httpError('Tokyo accepts only loopback hosts.', 'HOST_NOT_ALLOWED', 403);
  }
  const origin = req.headers.origin;
  if (origin && !isTrustedOrigin(origin, configuredOrigins)) {
    throw httpError('Request origin is not allowed.', 'ORIGIN_NOT_ALLOWED', 403);
  }
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  const size = Number(req.headers['content-length'] || 0);
  if (size > maxBytes) {
    req.resume();
    return Promise.reject(httpError('Request body is too large.', 'BODY_TOO_LARGE', 413));
  }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    req.resume();
    return Promise.reject(httpError('Content-Type must be application/json.', 'UNSUPPORTED_CONTENT_TYPE', 415));
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let length = 0;
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      reject(error);
    };
    req.on('data', chunk => {
      if (settled) return;
      length += chunk.length;
      if (length > maxBytes) {
        fail(httpError('Request body is too large.', 'BODY_TOO_LARGE', 413));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', fail);
    req.on('aborted', () => fail(httpError('Request aborted.', 'REQUEST_ABORTED', 400)));
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const data = raw ? JSON.parse(raw) : {};
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected an object');
        resolve(data);
      } catch {
        reject(httpError('Invalid JSON object.', 'INVALID_JSON', 400));
      }
    });
  });
}

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}

function approvedWorkspace(configuredRoot, requestedRoot) {
  if (!requestedRoot || path.resolve(String(requestedRoot)) !== path.resolve(configuredRoot)) {
    throw httpError('Select the server-configured workspace folder. See TOKYO_SAFE_WORKSPACE in the README.', 'WORKSPACE_NOT_APPROVED', 403);
  }
  fs.mkdirSync(configuredRoot, { recursive: true });
  return fs.realpathSync(configuredRoot);
}

function resolveWorkspaceTarget(root, target, { mustExist = true } = {}) {
  const candidate = path.resolve(root, String(target || '.'));
  if (!isInside(root, candidate)) throw httpError('Path is outside the approved workspace.', 'PATH_OUTSIDE_SAFE_FOLDER', 403);
  if (mustExist) {
    const real = fs.realpathSync(candidate);
    if (!isInside(root, real)) throw httpError('Path resolves outside the approved workspace.', 'PATH_OUTSIDE_SAFE_FOLDER', 403);
    return real;
  }
  const parent = fs.realpathSync(path.dirname(candidate));
  if (!isInside(root, parent)) throw httpError('Path resolves outside the approved workspace.', 'PATH_OUTSIDE_SAFE_FOLDER', 403);
  return path.join(parent, path.basename(candidate));
}

function createNewTextFile(root, filename, content) {
  if (typeof filename !== 'string' || !/^[^<>:"/\\|?*\x00-\x1f]+\.txt$/i.test(filename) || filename.length > 180 || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(filename)) {
    throw httpError('Choose a plain .txt filename.', 'INVALID_FILENAME', 400);
  }
  const target = resolveWorkspaceTarget(root, filename, { mustExist: false });
  try {
    // Exclusive creation: never overwrite existing files or follow a final symlink.
    fs.writeFileSync(target, String(content), { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') throw httpError('A file with this name already exists.', 'FILE_EXISTS', 409);
    throw error;
  }
  return target;
}

function isPublicSupabaseKey(key) {
  if (typeof key !== 'string' || !key || key.startsWith('sb_secret_')) return false;
  if (key.startsWith('sb_publishable_')) return true;
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

function bearerToken(headers) {
  const match = /^Bearer ([^\s]+)$/i.exec(headers.authorization || '');
  return match ? match[1] : null;
}

function ownedPayload(payload, userId, allowedFields) {
  const result = {};
  for (const field of allowedFields) {
    if (Object.hasOwn(payload, field)) result[field] = payload[field];
  }
  return { ...result, user_id: userId };
}

module.exports = {
  httpError, isLoopbackHost, isTrustedOrigin, validateRequest, readJsonBody,
  isInside, approvedWorkspace, resolveWorkspaceTarget, createNewTextFile, isPublicSupabaseKey, bearerToken, ownedPayload,
};
