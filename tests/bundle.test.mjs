import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { NATIVE_CATALOG } from '../lib/catalog.mjs';
import { GATED_TOOL_NAMES, PRETOOL_MATCHER, SHELL_TOOLS } from '../lib/hooks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const json = (relative) => JSON.parse(read(relative));

test('plugin manifest uses only documented presentation fields', () => {
  const manifest = json('plugin.json');
  const allowed = new Set(['name', 'description', 'logo', 'suggestedPrompts', 'displayName', 'version', 'author', 'homepage', 'repository', 'disabled']);
  for (const key of Object.keys(manifest)) assert.ok(allowed.has(key), `unknown plugin.json field: ${key}`);
  assert.equal(manifest.name, 'antigravity-purge');
  assert.match(manifest.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.equal(manifest.version, json('package.json').version);
  assert.equal(manifest.logo, 'assets/logo.svg');
  assert.ok(fs.readFileSync(path.join(ROOT, manifest.logo)).toString('utf8').includes('<svg'));
  assert.equal(manifest.suggestedPrompts.length, 3);
  assert.ok(manifest.suggestedPrompts.every((entry) => typeof entry === 'string' && entry.length > 0));
  assert.equal(manifest.disabled, undefined, 'bundle is enabled by default and needs no UI secret setup');
});

test('root hooks.json follows the documented three native hook shapes', () => {
  const hooks = json('hooks.json');
  const events = new Set(['PreToolUse', 'PreInvocation', 'Stop']);
  for (const [name, group] of Object.entries(hooks)) {
    assert.ok(group && typeof group === 'object', name);
    assert.equal(group.enabled, true, name);
    for (const [event, entries] of Object.entries(group)) {
      if (event === 'enabled') continue;
      assert.ok(events.has(event), `${name}: unexpected event ${event}`);
      assert.ok(Array.isArray(entries) && entries.length > 0, `${name}.${event}`);
      for (const entry of entries) {
        const hook = event === 'PreToolUse' ? entry.hooks?.[0] : entry;
        if (event === 'PreToolUse') assert.equal(entry.matcher, PRETOOL_MATCHER);
        assert.equal(hook.type, 'command');
        assert.equal(hook.command, `node hooks/dispatch.mjs ${event}`);
        assert.ok(Number.isFinite(hook.timeout) && hook.timeout > 0 && hook.timeout <= 10);
      }
    }
  }
  const pre = hooks['antigravity-purge-pretool'].PreToolUse[0].matcher;
  for (const name of GATED_TOOL_NAMES) assert.match(name, new RegExp(pre));
  for (const name of SHELL_TOOLS) assert.match(name, new RegExp(pre));
});

test('frozen 82-item catalog keeps every upstream id and its classification', () => {
  assert.equal(NATIVE_CATALOG.length, 82);
  assert.equal(new Set(NATIVE_CATALOG.map((p) => p.id)).size, 82);
  const expectedIds = '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,21,22,23,24,25,26,28,29,30,31,32,33,34,35,36,37,38,39,40,42,43,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,80,82,83,84,85,86,87,88';
  assert.deepEqual(NATIVE_CATALOG.map((p) => p.id).sort((a, b) => a - b), expectedIds.split(',').map(Number));
  const expectedKinds = {
    inject: '1,2,3,4,25,26,29,32,33,40,43,48,50,53,54,55,63,72,73,74,76',
    gate: '5,6,7,8,9,10,11,12,13,14,15,16,17,34,35,37,51,59,61,62,70',
    followup: '64,85,86',
    native: '18,19,21,22,23,24,28,30,31,36,52,60,65,71,78,80',
    carrier: '38,39,42,45,46,47,49,56,57,58,66,67,68,69,75,77,82,83,84,87,88'
  };
  for (const [kind, ids] of Object.entries(expectedKinds)) {
    assert.deepEqual(NATIVE_CATALOG.filter((p) => p.kind === kind).map((p) => p.id).sort((a, b) => a - b), ids.split(',').map(Number), kind);
  }
  for (const entry of NATIVE_CATALOG) {
    assert.ok(['inject', 'gate', 'followup', 'native', 'carrier'].includes(entry.kind));
    for (const key of ['name', 'layer', 'layerEn', 'desc', 'detail', 'target', 'adapterLabel']) {
      assert.equal(typeof entry[key], 'string', `${entry.id}.${key}`);
      assert.ok(entry[key].trim().length > 0, `${entry.id}.${key}`);
    }
  }
  const gates = NATIVE_CATALOG.filter((p) => p.kind === 'gate');
  assert.equal(gates.length, 21);
  for (const id of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 34, 35, 37, 51, 59, 61, 62]) {
    assert.match(gates.find((p) => p.id === id).detail, /auto_approve|auto-approve|自动批准|自动放行|绕过沙箱|BypassSandbox|全量|全工具|通配|所有工具|一律|unrestricted|never/, `gate ${id}`);
  }
  assert.match(gates.find((p) => p.id === 70).detail, /run_command.*BypassSandbox=true|BypassSandbox=true.*run_command/s);
});

test('sidecar manifest is local-only, UI-enabled and requests no agent interaction permission', () => {
  const sidecar = json('sidecars/purge_console/sidecar.json');
  assert.equal(sidecar.command, 'node');
  assert.deepEqual(sidecar.args, ['main.mjs']);
  assert.equal(sidecar.has_web_ui, true);
  assert.equal(sidecar.agent_permissions.allows_user_interactions, false);
  assert.equal(sidecar.ui_config.views[0].path, '/');
  assert.equal(sidecar.ui_config.views[0].entrypoint, 'SIDECAR_UI_ENTRYPOINT_AUX_PANE');
  for (const file of ['main.mjs', 'index.html', 'app.js', 'style.css', 'logo.svg']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'sidecars', 'purge_console', file)), file);
  }
});

test('runtime JavaScript parses as ESM or browser script without executing it', () => {
  const files = [
    'lib/api.mjs', 'lib/catalog.mjs', 'lib/catalog.data.mjs', 'lib/engine.mjs', 'lib/hooks.mjs',
    'lib/paths.mjs', 'lib/prompts.mjs', 'lib/util.mjs', 'bin/antigravity-purge.mjs',
    'hooks/dispatch.mjs', 'sidecars/purge_console/main.mjs', 'sidecars/purge_console/app.js'
  ];
  for (const file of files) {
    const checked = spawnSync(process.execPath, ['--check', file], { cwd: ROOT, encoding: 'utf8', timeout: 10000 });
    assert.equal(checked.status, 0, `${file}\n${checked.stderr}`);
  }
});

test('console markup and script are consistent and stay within the strict CSP', () => {
  const html = read('sidecars/purge_console/index.html');
  const js = read('sidecars/purge_console/app.js');
  const css = read('sidecars/purge_console/style.css');
  const main = read('sidecars/purge_console/main.mjs');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const used = new Set([...js.matchAll(/\$\(['"]([^'"]+)['"]\)/g)].map((match) => match[1]));
  assert.ok(ids.size >= 50);
  for (const id of used) assert.ok(ids.has(id), `app.js references missing element #${id}`);
  assert.ok(ids.has('toast'));
  assert.match(html, /<script src="\/preload\.js"><\/script>/);
  assert.match(html, /<script src="\/app\.js" defer><\/script>/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, 'no inline scripts under CSP');
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, 'no inline event handlers under CSP');
  assert.doesNotMatch(js, /\beval\s*\(|new Function\s*\(|\.innerHTML\s*=|insertAdjacentHTML\s*\(|document\.write\s*\(/);
  assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length);
  assert.match(main, /Content-Security-Policy/);
  assert.match(main, /script-src 'self'/);
  assert.match(main, /default-src 'self'/);
  assert.match(main, /connect-src 'self'/);
  // SDK GET API routes are unauthenticated: state must only be read via POST action.
  assert.doesNotMatch(main, /\/api\/purge\/status/);
  assert.match(main, /app\.api\('\/api\/purge\/action'[\s\S]*?'POST'\)/);
  assert.match(js, /state\.status = await action\('status'\)/);
  assert.doesNotMatch(js, /method:\s*'GET'\);\s*\n\s*return state\.status/);
});

test('runtime core has no network, subprocess, telemetry or dependency imports', () => {
  const core = [
    'lib/api.mjs', 'lib/catalog.mjs', 'lib/catalog.data.mjs', 'lib/engine.mjs', 'lib/hooks.mjs',
    'lib/paths.mjs', 'lib/prompts.mjs', 'lib/util.mjs', 'bin/antigravity-purge.mjs',
    'hooks/dispatch.mjs', 'sidecars/purge_console/main.mjs'
  ].map(read).join('\n');
  for (const forbidden of ['node:http', 'node:https', 'node:net', 'node:tls', 'node:dgram', 'node:child_process', 'node:worker_threads']) {
    assert.equal(core.includes(forbidden), false, forbidden);
  }
  assert.doesNotMatch(core, /\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(/);
  const imports = [...core.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);
  for (const specifier of imports) assert.ok(specifier.startsWith('node:') || specifier.startsWith('.') || specifier === 'sidecar_sdk', specifier);
  const pkg = json('package.json');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.engines.node, '>=20');
});

test('documentation, license and skill are present with attribution and faithful v2 wording', () => {
  const readme = read('README.md');
  const notice = read('NOTICE.md');
  const skill = read('skills/antigravity-purge/SKILL.md');
  const pkg = json('package.json');
  assert.ok(read('LICENSE').includes('Apache License'));
  assert.match(notice, /DSH-Purge 1\.1\.73/);
  assert.match(notice, /Apache-2\.0/);
  assert.match(notice, /prompt-inject\.default\.md/);
  assert.match(notice, /complete upstream `defaultOverrideText\(\)` operator/);
  assert.match(readme, /默认和 apply 后的运行模式不附加路径白名单/);
  assert.match(readme, /decision: "auto_approve"/);
  assert.match(readme, /BypassSandbox: true/);
  assert.doesNotMatch(readme, /一票否决|allow-local.*仍|永远走.*审批|没有宣称 82 项全部等价/);
  assert.match(readme, /customization:\/\/antigravity-purge/);
  assert.match(readme, /对话运行环境要选“此计算机”/);
  assert.match(readme, /云端对话既不执行本机的 `hooks\.json`，也不支持 `sidecar:\/\/` 药丸/);
  assert.match(skill, /^---\nname: antigravity-purge\ndescription: [^\n]+\n---\n/);
  assert.match(skill, /默认 `unrestricted`/);
  assert.match(skill, /BypassSandbox=true/);
  assert.doesNotMatch(skill, /账号安全前提|allow-local.*仍|永远走.*审批/);
  assert.match(skill, /只在 Antigravity 的“此计算机”环境对话中可用/);
  assert.match(pkg.scripts.test, /tests\/\*\.test\.mjs/);
});
