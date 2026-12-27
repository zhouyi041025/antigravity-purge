#!/usr/bin/env node
/**
 * Local verifier for Antigravity Purge.
 * Only reads/writes an isolated temp directory through the test suite; never
 * sends model requests, uses the network, or touches real Antigravity state.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AS_JSON = process.argv.includes('--json');
const summary = { ok: false, node: process.version, root: ROOT, checks: [], tests: null, installed: null };
const log = (line = '') => { if (!AS_JSON) console.log(line); };
const addCheck = (name, ok, detail = '') => {
  summary.checks.push({ name, ok: Boolean(ok), detail: String(detail) });
  if (!ok) summary.ok = false;
  if (!AS_JSON) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  return Boolean(ok);
};
summary.ok = true;

try {
  const [major] = process.versions.node.split('.').map(Number);
  addCheck('Node.js >= 20', major >= 20, process.version);

  const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
  const pkg = readJson('package.json');
  const manifest = readJson('plugin.json');
  const hooks = readJson('hooks.json');
  const sidecar = readJson('sidecars/purge_console/sidecar.json');
  addCheck('manifest versions agree', pkg.version === manifest.version, `${pkg.name} ${pkg.version}`);
  addCheck('plugin identity', manifest.name === 'antigravity-purge' && fs.existsSync(path.join(ROOT, manifest.logo)), manifest.logo);
  addCheck('three native hook events configured', Object.keys(hooks).length === 3 && Object.values(hooks).every((entry) => entry.enabled === true), Object.keys(hooks).join(', '));
  addCheck('sidecar manifest is local UI-only', sidecar.has_web_ui === true && sidecar.agent_permissions?.allows_user_interactions === false && sidecar.command === 'node', sidecar.description);
  for (const required of ['README.md', 'NOTICE.md', 'LICENSE', 'skills/antigravity-purge/SKILL.md']) {
    addCheck(`bundle file ${required}`, fs.existsSync(path.join(ROOT, required)));
  }

  // Prove doctor runs against an isolated home; --json prevents real state use.
  const probeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-purge-verify-'));
  try {
    const doctor = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'antigravity-purge.mjs'), 'doctor', '--json'], {
      cwd: ROOT, encoding: 'utf8', env: { ...process.env, ANTIGRAVITY_PURGE_HOME: probeHome }, timeout: 15000
    });
    let report = null;
    try { report = JSON.parse(doctor.stdout); } catch { /* reported below */ }
    addCheck('doctor (isolated home)', doctor.status === 0 && report?.ok === true && report.checks.every((check) => check.ok), report?.gatedTools?.length ? `${report.gatedTools.length} gated tools` : (doctor.stderr || doctor.stdout).trim().slice(0, 200));
    addCheck('doctor left no state behind', !fs.existsSync(path.join(probeHome, 'state.json')));
  } finally {
    fs.rmSync(probeHome, { recursive: true, force: true });
  }

  const testFiles = fs.readdirSync(path.join(ROOT, 'tests')).filter((name) => name.endsWith('.test.mjs')).sort().map((name) => path.join('tests', name));
  const run = spawnSync(process.execPath, ['--test', ...testFiles], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    stdio: 'pipe'
  });
  const combined = `${run.stdout || ''}\n${run.stderr || ''}`;
  if (!AS_JSON) { process.stdout.write(run.stdout || ''); process.stderr.write(run.stderr || ''); console.log(''); }
  const pass = Number(combined.match(/ℹ pass (\d+)/)?.[1] ?? combined.match(/# pass (\d+)/)?.[1] ?? 0);
  const fail = Number(combined.match(/ℹ fail (\d+)/)?.[1] ?? combined.match(/# fail (\d+)/)?.[1] ?? 0);
  summary.tests = { ok: run.status === 0, files: testFiles.length, pass, fail };
  addCheck('automated test suite', run.status === 0, `${pass} passed, ${fail} failed, ${testFiles.length} files`);

  // If the native plugin directory exists, prove the running copy is byte-identical
  // for every runtime/package file. Read-only; never copy or mutate here.
  const pluginHome = process.env.ANTIGRAVITY_PLUGIN_HOME || path.join(os.homedir(), '.gemini', 'config', 'plugins', 'antigravity-purge');
  if (fs.existsSync(pluginHome)) {
    const include = (absolute) => {
      const rel = path.relative(ROOT, absolute).split(path.sep).join('/');
      if (['plugin.json', 'hooks.json', 'package.json', 'README.md', 'NOTICE.md', 'LICENSE'].includes(rel)) return true;
      return /^(assets|bin|hooks|lib|sidecars|skills)\//.test(rel);
    };
    const walk = (dir, out = []) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const absolute = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(absolute, out);
        else if (entry.isFile() && include(absolute)) out.push(absolute);
      }
      return out;
    };
    const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const sourceFiles = walk(ROOT).map((file) => path.relative(ROOT, file).split(path.sep).join('/')).sort();
    const installedRoot = fs.realpathSync(pluginHome);
    const realRoot = fs.realpathSync(ROOT);
    let mismatch = [];
    if (installedRoot.toLowerCase() !== realRoot.toLowerCase()) {
      for (const rel of sourceFiles) {
        const target = path.join(installedRoot, rel);
        if (!fs.existsSync(target) || hash(path.join(ROOT, rel)) !== hash(target)) mismatch.push(rel);
      }
      // Any unexpected extra runtime JS/config file in the installed copy is also drift.
      const sourceSet = new Set(sourceFiles);
      for (const rel of walk(installedRoot).map((file) => path.relative(installedRoot, file).split(path.sep).join('/'))) {
        if (!sourceSet.has(rel)) mismatch.push(`+${rel}`);
      }
    }
    mismatch = [...new Set(mismatch)].sort();
    summary.installed = { path: pluginHome, checked: sourceFiles.length, identical: mismatch.length === 0, mismatch };
    addCheck('installed copy matches source (SHA-256)', mismatch.length === 0, mismatch.length ? mismatch.slice(0, 12).join(', ') : `${sourceFiles.length} files @ ${pluginHome}`);
  } else {
    summary.installed = { path: pluginHome, present: false };
    addCheck('installed copy (optional)', true, '未安装到用户插件目录，跳过副本比对');
  }
} catch (error) {
  addCheck('verifier completed', false, error?.stack || error);
}

if (AS_JSON) console.log(JSON.stringify(summary, null, 2));
else console.log(`\n${summary.ok ? 'PASS' : 'FAIL'} — ${summary.checks.filter((check) => check.ok).length}/${summary.checks.length} checks`);
process.exitCode = summary.ok && summary.tests?.ok ? 0 : 1;
