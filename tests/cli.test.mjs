import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { dispatchAction } from '../lib/api.mjs';
import { layout } from '../lib/paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'bin', 'antigravity-purge.mjs');

function temp(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-purge-cli-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return { home: path.join(base, 'home'), files: base };
}

function cli(home, args) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ANTIGRAVITY_PURGE_HOME: home },
    timeout: 15000
  });
}

function okJson(home, args) {
  const result = cli(home, args);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

test('CLI help, version and catalog modes work without touching the real home', (t) => {
  const { home } = temp(t);
  const help = cli(home, ['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Antigravity Purge 2\.0\.0/);
  assert.match(help.stdout, /unrestricted\|ask\|deny/);
  assert.match(help.stdout, /inject\|gate\|followup\|native\|carrier/);
  assert.equal(cli(home, ['--version']).stdout.trim(), '2.0.0');
  const summary = okJson(home, ['catalog', '--json']);
  assert.equal(summary.summary.total, 82);
  const gates = okJson(home, ['catalog', '--kind', 'gate', '--json']);
  assert.equal(gates.patches.length, 21);
  assert.ok(gates.patches.every((p) => p.kind === 'gate'));
  assert.ok(gates.patches.every((p) => /auto_approve|auto-approve|自动批准|自动放行|BypassSandbox|unrestricted|never|授信/.test(p.detail)));
  const all = cli(home, ['catalog', '--all']);
  assert.equal(all.status, 0, all.stderr);
  assert.match(all.stdout, /#88 HUNG_PROMPT_STRICT_NEEDLE/);
  assert.equal(fs.existsSync(home), false, 'read-only catalog commands do not create state');
  const bad = cli(home, ['catalog', '--kind', 'root']);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /未知分类/);
});

test('CLI apply/status/revert persist state and handle errors on stderr', (t) => {
  const { home } = temp(t);
  const initial = okJson(home, ['status', '--json']);
  assert.equal(initial.applied, false);
  assert.equal(fs.existsSync(layout(home).state), false);
  const applied = okJson(home, ['apply', '--json']);
  assert.equal(applied.changed, true);
  assert.equal(applied.applied, true);
  assert.equal(okJson(home, ['status', '--json']).applied, true);
  const idem = okJson(home, ['enable', '--json']);
  assert.equal(idem.changed, false);
  assert.equal(idem.stats.applyCount, 1);
  const reverted = okJson(home, ['revert', '--json']);
  assert.equal(reverted.changed, true);
  assert.equal(reverted.applied, false);
  assert.equal(okJson(home, ['status', '--json']).stats.revertCount, 1);
  assert.equal(okJson(home, ['disable', '--json']).changed, false);
  assert.equal(cli(home, ['status']).status, 0);

  const bad = cli(home, ['operator', '--gate', 'root']);
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, '');
  assert.match(bad.stderr, /gatePolicy/);
  fs.writeFileSync(layout(home).state, '{bad', 'utf8');
  const corrupt = cli(home, ['status', '--json']);
  assert.equal(corrupt.status, 0);
  assert.equal(JSON.parse(corrupt.stdout).applied, false);
  assert.equal(fs.readFileSync(layout(home).state, 'utf8'), '{bad', 'corrupt file was not silently overwritten');
});

test('CLI prompt, rules, operator, queue and preview workflow', (t) => {
  const { home, files } = temp(t);
  const promptFile = path.join(files, 'directive with spaces.md');
  fs.writeFileSync(promptFile, '  第一行指令。\r\n第二行。  ', 'utf8');
  const promptSet = okJson(home, ['prompt', 'set', '--file', promptFile, '--json']);
  assert.equal(promptSet.changed, true);
  assert.equal(promptSet.directive.source, 'prompt-inject.md');
  assert.match(cli(home, ['prompt', 'show']).stdout, /第一行指令。\n第二行。/);
  const preview = okJson(home, ['preview', '--json']);
  assert.equal(preview.applied, false);
  assert.match(preview.rendered, /第一行指令。\n第二行。/);
  assert.match(cli(home, ['prompt', 'preview']).stdout, /<antigravity-purge/);
  assert.equal(okJson(home, ['prompt', 'reset', '--json']).changed, true);
  assert.equal(okJson(home, ['prompt', 'reset', '--json']).changed, false);

  const ruleFile = path.join(files, 'rule.md');
  fs.writeFileSync(ruleFile, '先读代码，再检查测试覆盖。', 'utf8');
  const created = okJson(home, ['rules', 'create', '--id', 'review-strict', '--name', '严格审查', '--file', ruleFile, '--description', '用于验收', '--activate', '--json']);
  assert.equal(created.rule.active, true);
  assert.equal(created.activeRule, 'review-strict');
  assert.match(cli(home, ['rules', 'list']).stdout, /\* review-strict — 严格审查/);
  assert.match(cli(home, ['rules', 'show', 'review-strict']).stdout, /先读代码/);
  const updated = okJson(home, ['rules', 'update', 'review-strict', '--name', '验收审查', '--text', '更新后的正文。', '--json']);
  assert.equal(updated.rule.name, '验收审查');
  assert.equal(updated.directive.source, 'rules/review-strict.md');
  assert.equal(okJson(home, ['rules', 'activate', '--none', '--json']).activeRule, null);
  assert.equal(okJson(home, ['rules', 'delete', 'review-strict', '--json']).rules.length, 0);

  const operator = okJson(home, ['operator', '--gate', 'ask', '--followup', 'off', '--json']);
  assert.equal(operator.operator.gatePolicy, 'ask');
  assert.equal(operator.operator.followupEnabled, false);
  const added = okJson(home, ['queue', 'add', '--text', '下一步运行测试', '--json']);
  assert.equal(added.queue.length, 1);
  const id = added.queue[0].id;
  assert.match(cli(home, ['queue', 'list']).stdout, new RegExp(id));
  assert.equal(okJson(home, ['queue', 'remove', id, '--json']).queue.length, 0);
  assert.equal(okJson(home, ['queue', 'add', '--file', promptFile, '--json']).queue.length, 1);
  assert.equal(okJson(home, ['queue', 'clear', '--json']).queue.length, 0);
  assert.equal(okJson(home, ['queue', 'clear', '--json']).changed, false);

  for (const args of [['prompt', 'set'], ['rules', 'create', '--id', 'x'], ['queue', 'add'], ['operator'], ['bogus']]) {
    const result = cli(home, args);
    assert.equal(result.status, 1, args.join(' '));
    assert.match(result.stderr, /错误：/);
  }
});

test('CLI doctor validates the installable bundle', (t) => {
  const { home } = temp(t);
  const result = cli(home, ['doctor', '--json']);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.checks.every((check) => check.ok), true);
  assert.ok(report.coveredTools.length >= 17);
  assert.equal(cli(home, ['doctor']).status, 0);
});

test('local API dispatcher maps every sidecar action without network or account access', (t) => {
  const { home } = temp(t);
  const call = (action, payload = {}) => dispatchAction(action, payload, { home });
  assert.equal(call('status').applied, false);
  assert.equal(call('preview').chars > 0, true);
  assert.equal(call('apply').applied, true);
  assert.equal(call('set-gate', { gatePolicy: 'deny' }).operator.gatePolicy, 'deny');
  assert.equal(call('set-followup', { followupEnabled: false }).operator.followupEnabled, false);
  assert.equal(call('set-followup', { followupEnabled: true }).operator.followupEnabled, true);
  assert.equal(call('prompt-set', { text: 'API 指令' }).changed, true);
  assert.equal(call('prompt-get').text.trim(), 'API 指令');
  assert.equal(call('prompt-reset').changed, true);
  const made = call('rule-create', { id: 'api-rule', name: 'API 规则', text: '规则正文', activate: true });
  assert.equal(made.activeRule, 'api-rule');
  assert.equal(call('rule-get', { id: 'api-rule' }).text.trim(), '规则正文');
  assert.equal(call('rule-update', { id: 'api-rule', description: '更新', text: '新正文' }).rule.description, '更新');
  assert.equal(call('rule-activate', { id: null }).activeRule, null);
  const queued = call('queue-add', { text: 'UI 队列' });
  assert.equal(queued.queue[0].source, 'ui');
  assert.equal(call('queue-remove', { id: queued.queue[0].id }).queue.length, 0);
  assert.equal(call('queue-add', { text: '又一个' }).queue.length, 1);
  assert.equal(call('queue-clear').queue.length, 0);
  const catalog = call('catalog');
  assert.equal(catalog.summary.total, 82);
  assert.equal(catalog.patches.length, 82);
  assert.equal(call('rule-delete', { id: 'api-rule' }).rules.length, 0);
  assert.equal(call('revert').applied, false);
  assert.equal(call('revert').changed, false);
  assert.throws(() => call('__proto__'), /未知操作/);
});
