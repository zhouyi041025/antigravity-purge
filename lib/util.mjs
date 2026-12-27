import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

export function shortHash(value, length = 16) {
  return sha256(value).slice(0, length);
}

export function isoNow() {
  return new Date().toISOString();
}

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error && error.code === 'ENOENT') return fallback;
    throw error;
  }
}

export function atomicWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, data, { encoding: 'utf8', mode: 0o600 });
    try {
      fs.renameSync(tmp, file);
    } catch (error) {
      // Windows can reject a replace rename while a reader has the target open.
      if (!['EPERM', 'EACCES', 'EEXIST'].includes(error?.code)) throw error;
      fs.copyFileSync(tmp, file);
      fs.unlinkSync(tmp);
    }
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* already renamed or cleaned */ }
  }
}

export function writeJson(file, value) {
  atomicWrite(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** A small cross-process lock for the plugin's own state directory. */
export function withLock(lockFile, fn, { timeoutMs = 1800, staleMs = 15000 } = {}) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const deadline = Date.now() + timeoutMs;
  let fd;
  for (;;) {
    try {
      fd = fs.openSync(lockFile, 'wx');
      fs.writeSync(fd, `${process.pid} ${isoNow()}\n`);
      break;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      try {
        const stat = fs.statSync(lockFile);
        if (Date.now() - stat.mtimeMs > staleMs) {
          fs.unlinkSync(lockFile);
          continue;
        }
      } catch (inner) {
        if (inner?.code === 'ENOENT') continue;
        throw inner;
      }
      if (Date.now() >= deadline) throw new Error('Purge 状态目录正被另一进程占用，请稍后重试。');
      sleepSync(12);
    }
  }
  try {
    return fn();
  } finally {
    try { fs.closeSync(fd); } catch { /* ignore */ }
    try { fs.unlinkSync(lockFile); } catch { /* ignore */ }
  }
}

export function oneLine(value, max = 400) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max);
}

/** Only ever persist a redacted shape, never raw tool arguments. */
export function redactForAudit(value, depth = 0) {
  if (depth > 2) return '[nested]';
  if (value == null) return value;
  if (typeof value === 'string') {
    let text = oneLine(value, 160);
    text = text.replace(/(token|secret|password|passwd|api[_-]?key|authorization|cookie)\s*[:=]\s*\S+/gi, '$1=[redacted]');
    text = text.replace(/\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]+)\b/g, '[redacted]');
    return text;
  }
  if (Array.isArray(value)) return value.slice(0, 8).map((item) => redactForAudit(item, depth + 1));
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).slice(0, 12).map(([key, item]) => {
      if (/token|secret|password|passwd|api.?key|authorization|cookie|prompt|code|content/i.test(key)) return [key, '[redacted]'];
      return [key, redactForAudit(item, depth + 1)];
    }));
  }
  return value;
}
