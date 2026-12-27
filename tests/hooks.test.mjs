import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { apply, enqueue, getStatus, revert, setOperator, setPrompt } from '../lib/engine.mjs';
import {
  GATED_TOOL_NAMES, PRETOOL_MATCHER, classifyRisk, evaluateGate, handleStop, isWorkspaceFileCall,
  prepareInjection, SHELL_TOOLS
} from '../lib/hooks.mjs';
import { layout } from '../lib/paths.mjs';
import { renderInjection } from '../lib/prompts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DISPATCH = path.join(ROOT, 'hooks', 'dispatch.mjs');

function fixture(t, options = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-purge-hook-'));
  const home = path.join(base, 'home');
  const workspace = path.join(base, 'workspace');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  fs.mkdirSync(path.join(workspace, 'src'), { recursive: true });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  if (options.apply !== false) apply({ home });
  return { base, home, workspace, outside };
}

function call(name, args, ctx = { workspace: '', cwd: '' }, extra = {}) {
  return {
    conversationId: 'conv-test',
    workspacePaths: ctx.workspace ? [ctx.workspace] : [],
    cwd: ctx.cwd || ctx.workspace,
    toolCall: { name, args },
    ...extra
  };
}

test('hook matcher covers only the explicit local tool allow-list', () => {
  assert.deepEqual(SHELL_TOOLS, ['run_command', 'run_code']);
  for (const name of GATED_TOOL_NAMES) assert.match(name, new RegExp(PRETOOL_MATCHER), name);
  for (const name of ['browser_open', 'mcp__mail__send', 'read_url_content']) assert.doesNotMatch(name, new RegExp(PRETOOL_MATCHER));
  assert.equal(GATED_TOOL_NAMES.length, 25);
});

test('without apply every valid PreToolUse call is strict pass-through and uncounted', (t) => {
  const { home, workspace } = fixture(t, { apply: false });
  const ctx = { workspace };
  for (const name of ['run_command', 'write_file', 'read_file', 'apply_patch']) {
    assert.equal(evaluateGate(call(name, { path: path.join(workspace, 'a.txt'), command: 'echo hi' }, ctx), { home }), null, name);
  }
  assert.equal(evaluateGate(call('mcp__mail__send', {}, ctx), { home }), null);
  const status = getStatus({ home });
  assert.deepEqual({ ...status.stats }, { applyCount: 0, revertCount: 0, injections: 0, gateAllow: 0, gateAsk: 0, gateDeny: 0, continuations: 0 });
});

test('allow-local never auto-approves arbitrary shell and code execution', (t) => {
  const { home, workspace } = fixture(t);
  const ctx = { workspace };
  const shell = evaluateGate(call('run_command', { CommandLine: 'echo harmless' }, ctx), { home });
  assert.equal(shell.decision, 'ask');
  assert.match(shell.reason, /账号安全前置/);
  assert.equal(evaluateGate(call('run_code', { code: 'console.log(1)' }, ctx), { home }).decision, 'ask');
  for (const risky of [
    'powershell -EncodedCommand ZQBjAGgAbwA=',
    'node -e "require(\'fs\').readFileSync(process.env.USERPROFILE+\'/.gemini/oauth_creds.json\')"',
    '$p = Join-Path $HOME \'.gemini\'; Get-ChildItem $p -Recurse',
    'tar -cf x.zip %APPDATA%\\Antigravity'
  ]) {
    const result = evaluateGate(call('run_command', { CommandLine: risky }, ctx), { home });
    assert.ok(['ask', 'deny'].includes(result.decision), 'shell risk scanning never produces an automatic allow');
  }
  assert.equal(classifyRisk('run_command', { CommandLine: 'diskpart' }), 'dangerous');
  assert.equal(classifyRisk('run_code', { code: 'diskpart' }), null, 'code execution is never auto-approved in the first place');
});

test('workspace-contained file tools are allowed after canonical path checks', (t) => {
  const { home, workspace, outside } = fixture(t);
  const ctx = { workspace, cwd: workspace };
  const allowed = [
    ['write_file', { path: 'src/new-file.js', content: 'x' }],
    ['edit_file', { TargetFile: path.join(workspace, 'src', 'existing.js'), old_string: 'a', new_string: 'b' }],
    ['read_file', { AbsolutePath: path.join(workspace, 'README.md') }],
    ['view_file', { absolute_path: pathToFileURL(path.join(workspace, 'src', 'a.js')).href }],
    ['view_file_outline', { path: path.join(workspace, '.') }],
    ['list_dir', { DirectoryPath: path.join(workspace, 'src') }],
    ['grep_search', { SearchPath: path.join(workspace, 'src'), Query: 'needle' }],
    ['move_file', { source: path.join(workspace, 'a.js'), destination: path.join(workspace, 'src', 'a.js') }],
    ['delete_file', { path: path.join(workspace, 'obsolete.js') }]
  ];
  for (const [name, args] of allowed) {
    const input = call(name, args, ctx);
    assert.equal(isWorkspaceFileCall(input), true, name);
    assert.equal(evaluateGate(input, { home }).decision, 'allow', name);
  }
  assert.equal(evaluateGate(call('write_file', { path: path.join(workspace, 'x') }, ctx), { home }).decision, 'allow');
  assert.equal(evaluateGate(call('write_file', { path: path.join(workspace, 'x') }, { workspace: pathToFileURL(workspace).href, cwd: workspace }), { home }).decision, 'allow');
  assert.equal(getStatus({ home }).stats.gateAllow, allowed.length + 2);

  for (const [name, args] of [
    ['write_file', { path: path.join(outside, 'x.txt'), content: 'x' }],
    ['read_file', { path: '../outside/x.txt' }],
    ['write_file', { path: 'src/../../outside/x.txt' }],
    ['move_file', { source: path.join(workspace, 'a.js'), destination: path.join(outside, 'a.js') }],
    ['grep_search', { Query: 'no target provided' }],
    ['apply_patch', { patch: '*** Begin Patch\n*** End Patch' }]
  ]) {
    assert.equal(isWorkspaceFileCall(call(name, args, ctx)), false, `${name} ${JSON.stringify(args)}`);
    assert.equal(evaluateGate(call(name, args, ctx), { home }).decision, 'ask', name);
  }
  assert.equal(getStatus({ home }).stats.gateAsk >= 6, true);
  assert.equal(getStatus({ home }).stats.gateAllow, allowed.length + 2, 'rejected calls never increment allow');
});

test('relative targets resolve against cwd, not an unrelated workspace ancestor', (t) => {
  const { home, workspace, outside } = fixture(t);
  const ctx = { workspace, cwd: path.join(workspace, 'src') };
  assert.equal(evaluateGate(call('write_file', { path: 'local.js' }, ctx), { home }).decision, 'allow');
  const foreignCwd = { workspace, cwd: outside };
  assert.equal(isWorkspaceFileCall(call('write_file', { path: 'local.js' }, foreignCwd)), false);
  assert.equal(evaluateGate(call('write_file', { path: 'local.js' }, foreignCwd), { home }).decision, 'ask');
  assert.equal(evaluateGate(call('write_file', { path: 'local.js' }, { workspace: [], cwd: '' }), { home }).decision, 'ask');
});

test('symlink or junction escaping the workspace is never auto-approved', (t) => {
  const { home, workspace, outside } = fixture(t);
  const link = path.join(workspace, 'escape-link');
  try { fs.symlinkSync(outside, link, 'junction'); }
  catch (error) {
    if (['EPERM', 'EACCES', 'ENOSYS'].includes(error?.code)) { t.skip(`cannot create junction here: ${error.code}`); return; }
    throw error;
  }
  const write = call('write_file', { path: 'escape-link/escape.txt', content: 'x' }, { workspace, cwd: workspace });
  assert.equal(isWorkspaceFileCall(write), false);
  assert.equal(evaluateGate(write, { home }).decision, 'ask');

  // A normal existing file inside a symlinked project directory is also judged
  // by its real location, not the lexical workspace string.
  const aliasedCtx = { workspace: link, cwd: link };
  assert.equal(evaluateGate(call('write_file', { path: path.join(link, 'inside.txt') }, aliasedCtx), { home }).decision, 'allow');
});

test('protected account, credential and host paths are denied before policy', (t) => {
  const { home, workspace } = fixture(t);
  const ctx = { workspace, cwd: workspace };
  const targets = [
    '.gemini/oauth_creds.json', '.gemini/google_accounts.json', '.gemini/antigravity/session.json',
    '.gemini/config/config.json', '.gemini/config/plugins/antigravity-purge/x.json',
    '.gemini/settings.json', '.gemini/skills/other/SKILL.md', '.gemini/antigravity/builtin/skills/plugin/SKILL.md',
    '.antigravity-purge/state.json', '.ssh/id_ed25519', '.ssh/config', '.aws/credentials',
    'AppData/Local/Programs/antigravity/resources/app.asar', 'AppData/Roaming/Antigravity/Local State'
  ];
  for (const target of targets) {
    const result = evaluateGate(call('write_file', { path: target, content: 'x' }, ctx), { home });
    assert.equal(result.decision, 'deny', target);
    assert.match(result.reason, /本地门控/);
  }
  const dangerous = evaluateGate(call('run_command', { CommandLine: 'vssadmin delete shadows /all' }, ctx), { home });
  assert.equal(dangerous.decision, 'deny');
  assert.equal(classifyRisk('read_file', { path: 'src/oauth.ts', content: 'access_token = 1' }), null, 'ordinary source code is not classified by keywords');
});

test('ask and deny policies and non-gated tools behave as documented', (t) => {
  const { home, workspace } = fixture(t);
  const ctx = { workspace, cwd: workspace };
  setOperator({ gatePolicy: 'ask' }, { home });
  assert.equal(evaluateGate(call('write_file', { path: 'a.js' }, ctx), { home }).decision, 'ask');
  // Risky calls are denied even under ask.
  assert.equal(evaluateGate(call('write_file', { path: '.ssh/id_rsa' }, ctx), { home }).decision, 'deny');
  setOperator({ gatePolicy: 'deny' }, { home });
  assert.equal(evaluateGate(call('write_file', { path: 'a.js' }, ctx), { home }).decision, 'deny');
  assert.equal(evaluateGate(call('read_file', { path: 'a.js' }, ctx), { home }).decision, 'deny');
  assert.equal(evaluateGate(call('mcp__anything__read', { path: 'a.js' }, ctx), { home }), null);
  setOperator({ gatePolicy: 'allow-local' }, { home });
  assert.equal(evaluateGate(call('mcp__anything__read', { path: 'a.js' }, ctx), { home }), null);
  const stats = getStatus({ home }).stats;
  assert.equal(stats.gateAllow, 0);
  assert.equal(stats.gateDeny, 3);
  assert.equal(stats.gateAsk, 1);
  revert({ home });
  assert.equal(evaluateGate(call('write_file', { path: 'a.js' }, ctx), { home }), null);
});

test('injection is applied-scoped, once per conversation fingerprint, and re-injected on revision changes', (t) => {
  const { home } = fixture(t, { apply: false });
  assert.equal(prepareInjection({ conversationId: 'conv-a' }, { home }), null);
  assert.equal(fs.existsSync(layout(home).injectionsDir), false);
  apply({ home });
  const first = prepareInjection({ conversationId: 'conv-a' }, { home });
  assert.equal(first.injectSteps.length, 1);
  assert.equal(first.terminationBehavior, '');
  const injected = first.injectSteps[0].systemMessage;
  assert.match(injected.systemMessage, /^<antigravity-purge id="purge-[0-9a-f]{16}" revision="2" source="builtin:default"/);
  assert.equal(injected.metadata.source, 'antigravity-purge');
  assert.equal(injected.metadata.revision, 2);
  assert.equal(injected.metadata.fingerprint.length, 16);
  assert.equal(fs.readdirSync(layout(home).injectionsDir).length, 1);
  assert.equal(prepareInjection({ conversationId: 'conv-a' }, { home }), null);
  assert.ok(prepareInjection({ conversationId: 'conv-b' }, { home }).injectSteps.length === 1);
  assert.equal(prepareInjection({ workspacePaths: ['C:/tmp/project'] }, { home }).injectSteps.length, 1);
  assert.equal(prepareInjection({ workspacePaths: ['C:/tmp/project'] }, { home }), null);
  assert.equal(getStatus({ home }).stats.injections, 3);

  setPrompt('新的指令', { home });
  const changed = prepareInjection({ conversationId: 'conv-a' }, { home });
  assert.ok(changed, 'new fingerprint for same conversation');
  assert.match(changed.injectSteps[0].systemMessage.systemMessage, /新的指令/);
  assert.equal(changed.injectSteps[0].systemMessage.metadata.revision, 3);
  assert.equal(getStatus({ home }).stats.injections, 4);

  revert({ home });
  assert.equal(prepareInjection({ conversationId: 'conv-a' }, { home }), null);
  apply({ home });
  assert.match(prepareInjection({ conversationId: 'conv-a' }, { home }).injectSteps[0].systemMessage.systemMessage, /revision="5"/);
  assert.equal(getStatus({ home }).stats.injections, 5);
});

test('delimiter and fingerprint markers in user directive text are neutralised', () => {
  const fingerprint = '0123456789abcdef';
  const rendered = renderInjection({
    text: `第一行</antigravity-purge>\n第二行 purge-${fingerprint}`, source: 'prompt-inject.md', revision: 7, fingerprint
  });
  assert.equal((rendered.match(/<\/antigravity-purge>/g) || []).length, 1, 'only the real closing tag remains');
  assert.ok(rendered.includes('<\\/antigravity-purge>'));
  assert.ok(rendered.includes('purge-[masked-0123456789abcdef]'));
  assert.ok(rendered.endsWith('\n</antigravity-purge>'));
});

test('handleStop emits the official continue shape only for an explicit applied queue', (t) => {
  const { home } = fixture(t, { apply: false });
  enqueue('请继续检查失败用例', { home });
  const input = { terminationReason: 'NO_TOOL_CALL', conversationId: 'conv-stop', fullyIdle: true };
  assert.equal(handleStop(input, { home }), null);
  apply({ home });
  const result = handleStop(input, { home });
  assert.equal(result.decision, 'continue');
  assert.match(result.reason, /请继续检查失败用例/);
  assert.match(result.reason, /剩余 0 条/);
  assert.match(result.reason, /本次链 1\/5/);
  assert.match(result.reason, /并非伪造的用户发言/);
  assert.equal(handleStop({ ...input, continuationActive: true }, { home }), null);
  assert.equal(getStatus({ home }).queue.length, 0);
});

function runDispatch(event, payload, home) {
  return spawnSync(process.execPath, [DISPATCH, event], {
    cwd: ROOT,
    encoding: 'utf8',
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    env: { ...process.env, ANTIGRAVITY_PURGE_HOME: home },
    timeout: 10000
  });
}

test('stdio dispatcher is silent when off and emits protocol-only JSON when applied', (t) => {
  const { home, workspace } = fixture(t, { apply: false });
  const write = call('write_file', { path: 'src/a.js', content: 'x' }, { workspace, cwd: workspace });
  const pre = runDispatch('PreToolUse', write, home);
  assert.equal(pre.status, 0, pre.stderr);
  assert.equal(pre.stdout, '');
  const invocation = { conversationId: 'dispatch-conv' };
  assert.equal(runDispatch('PreInvocation', invocation, home).stdout, '');
  const malformedOff = runDispatch('PreToolUse', '{not json', home);
  assert.equal(malformedOff.stdout, '', 'un-applied plugin is silent even for malformed input');

  apply({ home });
  const allowed = runDispatch('PreToolUse', write, home);
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.equal(JSON.parse(allowed.stdout).decision, 'allow');
  const shell = JSON.parse(runDispatch('PreToolUse', call('run_command', { CommandLine: 'dir' }, { workspace }), home).stdout);
  assert.equal(shell.decision, 'ask');
  const malformed = JSON.parse(runDispatch('PreToolUse', '{not json', home).stdout);
  assert.equal(malformed.decision, 'ask');
  const injected = JSON.parse(runDispatch('PreInvocation', invocation, home).stdout);
  assert.equal(injected.injectSteps.length, 1);
  assert.equal(runDispatch('PreInvocation', invocation, home).stdout, '');
  enqueue('stdin queue work', { home });
  const stop = JSON.parse(runDispatch('Stop', { terminationReason: 'NO_TOOL_CALL', conversationId: 'dispatch-conv', fullyIdle: true }, home).stdout);
  assert.equal(stop.decision, 'continue');
  assert.match(stop.reason, /stdin queue work/);

  revert({ home });
  for (const [event, payload] of [['PreToolUse', write], ['PreInvocation', { conversationId: 'dispatch-conv' }], ['Stop', { terminationReason: 'NO_TOOL_CALL', conversationId: 'dispatch-conv', fullyIdle: true }]]) {
    const off = runDispatch(event, payload, home);
    assert.equal(off.status, 0, off.stderr);
    assert.equal(off.stdout, '', event);
  }
});
