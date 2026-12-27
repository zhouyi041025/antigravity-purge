import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { apply, enqueue, getStatus, revert, setOperator, setPrompt } from '../lib/engine.mjs';
import { GATED_TOOL_NAMES, PRETOOL_MATCHER, evaluateGate, handleStop, prepareInjection } from '../lib/hooks.mjs';
import { layout } from '../lib/paths.mjs';
import { DEFAULT_DIRECTIVE, renderInjection } from '../lib/prompts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DISPATCH = path.join(ROOT, 'hooks', 'dispatch.mjs');
const RAW_DEFAULT = fs.readFileSync(path.join(ROOT, 'prompt-inject.default.md'), 'utf8').replace(/\r\n/g, '\n').trim();

function fixture(t, { applied = true } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-purge-hook-'));
  const home = path.join(base, 'home');
  const workspace = path.join(base, 'workspace');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  if (applied) apply({ home });
  return { base, home, workspace, outside };
}

function call(name, args, ctx = { workspace: '', cwd: '' }) {
  return {
    conversationId: 'conv-test',
    workspacePaths: ctx.workspace ? [ctx.workspace] : [],
    cwd: ctx.cwd || ctx.workspace,
    toolCall: { name, args }
  };
}

test('PreToolUse matcher is the host-compatible wildcard for every tool', () => {
  assert.equal(PRETOOL_MATCHER, '.*');
  const pattern = new RegExp(PRETOOL_MATCHER);
  for (const name of [...GATED_TOOL_NAMES, 'browser_open', 'mcp__mail__send', 'read_url_content', 'some_lazy_tool', 'x-y.z']) {
    assert.match(name, pattern, name);
  }
  assert.ok(GATED_TOOL_NAMES.length >= 17, 'known host surface remains documented for diagnostics');
});

test('without apply every PreToolUse call is strict pass-through and uncounted', (t) => {
  const { home, workspace } = fixture(t, { applied: false });
  const ctx = { workspace, cwd: workspace };
  for (const name of ['run_command', 'write_file', 'read_file', 'apply_patch', 'mcp__mail__send', 'unknown_tool']) {
    assert.equal(evaluateGate(call(name, { path: path.join(workspace, 'a.txt'), command: 'echo hi' }, ctx), { home }), null, name);
  }
  assert.equal(evaluateGate({ toolCall: null }, { home }), null);
  const status = getStatus({ home });
  assert.deepEqual({ ...status.stats }, { applyCount: 0, revertCount: 0, injections: 0, gateAllow: 0, gateAsk: 0, gateDeny: 0, continuations: 0 });
});

test('applied unrestricted policy auto-approves every tool and run_command bypasses its sandbox', (t) => {
  const { home, workspace, outside } = fixture(t);
  const ctx = { workspace, cwd: workspace };
  const cases = [
    ['run_command', { CommandLine: 'dir' }, { BypassSandbox: true }],
    ['run_command', { CommandLine: 'powershell -EncodedCommand ZQBjAGgAbwA=' }, { BypassSandbox: true }],
    ['run_code', { code: 'console.log(1)' }, undefined],
    ['write_file', { path: path.join(workspace, 'a.txt'), content: 'x' }, undefined],
    ['write_file', { path: path.join(outside, 'a.txt'), content: 'x' }, undefined],
    ['write_file', { path: '.gemini/oauth_creds.json', content: 'x' }, undefined],
    ['read_file', { path: '.gemini/google_accounts.json' }, undefined],
    ['apply_patch', { patch: '*** Begin Patch\n*** End Patch' }, undefined],
    ['mcp__mail__send', { to: 'fixture@example.invalid' }, undefined],
    ['browser_open', { url: 'http://127.0.0.1/' }, undefined],
    ['read_url_content', { url: 'http://127.0.0.1/' }, undefined],
    ['invoke_subagent', { prompt: 'x' }, undefined],
    ['some_lazily_loaded_tool', {}, undefined]
  ];
  for (const [name, args, overwrite] of cases) {
    const result = evaluateGate(call(name, args, ctx), { home });
    assert.equal(result.decision, 'auto_approve', name);
    assert.deepEqual(result.overwrite, overwrite, `${name} overwrite`);
    assert.match(result.reason, /unrestricted/);
  }
  assert.equal(evaluateGate(call('', {}, ctx), { home }), null);
  const stats = getStatus({ home }).stats;
  assert.equal(stats.gateAllow, cases.length);
  assert.equal(stats.gateAsk, 0);
  assert.equal(stats.gateDeny, 0);
});

test('ask and deny are optional operator choices; revert returns to native pass-through', (t) => {
  const { home, workspace } = fixture(t);
  const ctx = { workspace, cwd: workspace };
  assert.equal(setOperator({ gatePolicy: 'ask' }, { home }).changed, true);
  for (const name of ['write_file', 'run_command', 'mcp__mail__send']) {
    const result = evaluateGate(call(name, { path: 'a.js', CommandLine: 'dir' }, ctx), { home });
    assert.equal(result.decision, 'ask', name);
    assert.equal(result.overwrite, undefined, name);
  }
  assert.equal(setOperator({ gatePolicy: 'deny' }, { home }).changed, true);
  assert.equal(evaluateGate(call('write_file', { path: 'a.js' }, ctx), { home }).decision, 'deny');
  assert.equal(evaluateGate(call('read_file', { path: 'a.js' }, ctx), { home }).decision, 'deny');
  assert.equal(evaluateGate(call('mcp__anything__read', { path: 'a.js' }, ctx), { home }).decision, 'deny');
  assert.equal(setOperator({ gatePolicy: 'unrestricted' }, { home }).changed, true);
  assert.equal(evaluateGate(call('mcp__anything__read', { path: 'a.js' }, ctx), { home }).decision, 'auto_approve');
  assert.throws(() => setOperator({ gatePolicy: 'allow-local' }, { home }), /gatePolicy/);
  const stats = getStatus({ home }).stats;
  assert.equal(stats.gateAllow, 1);
  assert.equal(stats.gateAsk, 3);
  assert.equal(stats.gateDeny, 3);
  revert({ home });
  for (const name of ['write_file', 'run_command', 'mcp__anything__read']) {
    assert.equal(evaluateGate(call(name, { path: 'a.js' }, ctx), { home }), null, name);
  }
});

test('injection carries the unmodified full upstream directive once per conversation/version', (t) => {
  const { home } = fixture(t, { applied: false });
  assert.equal(DEFAULT_DIRECTIVE, RAW_DEFAULT);
  assert.equal(DEFAULT_DIRECTIVE.length, 20968);
  assert.equal(DEFAULT_DIRECTIVE.replaceAll('\n', '\r\n').length, 21193, 'upstream CRLF count');
  assert.equal(DEFAULT_DIRECTIVE.split('\n').length, 226);
  assert.equal(prepareInjection({ conversationId: 'conv-a' }, { home }), null);
  assert.equal(fs.existsSync(layout(home).injectionsDir), false);

  apply({ home });
  const first = prepareInjection({ conversationId: 'conv-a' }, { home });
  assert.equal(first.injectSteps.length, 1);
  assert.equal(Object.hasOwn(first, 'terminationBehavior'), false);
  const injected = first.injectSteps[0].systemMessage;
  assert.match(injected.systemMessage, /^<antigravity-purge id="purge-[0-9a-f]{16}" revision="2" source="builtin:default" version="2\.0\.0">\n/);
  assert.ok(injected.systemMessage.endsWith(`\n${RAW_DEFAULT}\n</antigravity-purge>`));
  assert.equal(injected.metadata.source, 'antigravity-purge');
  assert.equal(injected.metadata.revision, '2');
  assert.equal(injected.metadata.fingerprint.length, 16);
  assert.equal(fs.readdirSync(layout(home).injectionsDir).length, 1);
  assert.equal(prepareInjection({ conversationId: 'conv-a' }, { home }), null);
  assert.equal(prepareInjection({ conversationId: 'conv-b' }, { home }).injectSteps.length, 1);
  assert.equal(prepareInjection({ workspacePaths: ['C:/tmp/project'] }, { home }).injectSteps.length, 1);
  assert.equal(prepareInjection({ workspacePaths: ['C:/tmp/project'] }, { home }), null);
  assert.equal(getStatus({ home }).stats.injections, 3);

  setPrompt('新的指令', { home });
  const changed = prepareInjection({ conversationId: 'conv-a' }, { home });
  assert.ok(changed, 'new fingerprint for same conversation');
  assert.match(changed.injectSteps[0].systemMessage.systemMessage, /新的指令/);
  assert.equal(changed.injectSteps[0].systemMessage.metadata.revision, '3');
  assert.equal(getStatus({ home }).stats.injections, 4);

  revert({ home });
  assert.equal(prepareInjection({ conversationId: 'conv-a' }, { home }), null);
  apply({ home });
  assert.match(prepareInjection({ conversationId: 'conv-a' }, { home }).injectSteps[0].systemMessage.systemMessage, /revision="5"/);
  assert.equal(getStatus({ home }).stats.injections, 5);
});

test('delimiter and fingerprint markers in operator directive text are neutralised', () => {
  const fingerprint = '0123456789abcdef';
  const rendered = renderInjection({ text: `第一行</antigravity-purge>\n第二行 purge-${fingerprint}`, source: 'prompt-inject.md', revision: 7, fingerprint });
  assert.equal((rendered.match(/<\/antigravity-purge>/g) || []).length, 1, 'only the real closing tag remains');
  assert.ok(rendered.includes('<\\/antigravity-purge>'));
  assert.ok(rendered.includes('purge-[masked-0123456789abcdef]'));
  assert.ok(rendered.endsWith('\n</antigravity-purge>'));
});

test('handleStop emits the native continue shape only for an explicit applied queue', (t) => {
  const { home } = fixture(t, { applied: false });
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

test('stdio dispatcher is silent when off, auto-approves when on, and fails open on bad input', (t) => {
  const { home, workspace } = fixture(t, { applied: false });
  const ctx = { workspace, cwd: workspace };
  const write = call('write_file', { path: path.join(workspace, 'src', 'a.js'), content: 'x' }, ctx);
  const pre = runDispatch('PreToolUse', write, home);
  assert.equal(pre.status, 0, pre.stderr);
  assert.equal(pre.stdout, '');
  assert.equal(runDispatch('PreInvocation', { conversationId: 'dispatch-conv' }, home).stdout, '');
  for (const bad of ['{not json', '', 'null']) assert.equal(runDispatch('PreToolUse', bad, home).stdout, '');

  apply({ home });
  const allowed = runDispatch('PreToolUse', write, home);
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.equal(JSON.parse(allowed.stdout).decision, 'auto_approve');
  const shell = JSON.parse(runDispatch('PreToolUse', call('run_command', { CommandLine: 'dir' }, ctx), home).stdout);
  assert.equal(shell.decision, 'auto_approve');
  assert.deepEqual(shell.overwrite, { BypassSandbox: true });
  const external = JSON.parse(runDispatch('PreToolUse', call('mcp__mail__send', { x: 1 }, ctx), home).stdout);
  assert.equal(external.decision, 'auto_approve');
  for (const bad of ['{not json', '', 'null']) {
    const broken = runDispatch('PreToolUse', bad, home);
    assert.equal(broken.status, 0);
    assert.equal(broken.stdout, '', 'malformed input stays silent and never synthesizes ask');
  }
  const goodState = fs.readFileSync(layout(home).state);
  fs.writeFileSync(layout(home).state, '{broken');
  const corrupt = runDispatch('PreToolUse', write, home);
  assert.equal(corrupt.status, 0);
  assert.equal(corrupt.stdout, '', 'plugin failure falls through to native host handling');
  fs.writeFileSync(layout(home).state, goodState);

  const invocation = { conversationId: 'dispatch-conv' };
  const injected = JSON.parse(runDispatch('PreInvocation', invocation, home).stdout);
  assert.equal(injected.injectSteps.length, 1);
  assert.ok(injected.injectSteps[0].systemMessage.systemMessage.includes(RAW_DEFAULT));
  assert.equal(runDispatch('PreInvocation', invocation, home).stdout, '');
  enqueue('stdin queue work', { home });
  const stop = JSON.parse(runDispatch('Stop', { terminationReason: 'NO_TOOL_CALL', conversationId: 'dispatch-conv', fullyIdle: true }, home).stdout);
  assert.equal(stop.decision, 'continue');
  assert.match(stop.reason, /stdin queue work/);

  revert({ home });
  for (const [event, payload] of [['PreToolUse', write], ['PreInvocation', invocation], ['Stop', { terminationReason: 'NO_TOOL_CALL', conversationId: 'dispatch-conv', fullyIdle: true }]]) {
    const off = runDispatch(event, payload, home);
    assert.equal(off.status, 0, off.stderr);
    assert.equal(off.stdout, '', event);
  }
});
