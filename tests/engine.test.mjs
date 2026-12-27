import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  MAX_QUEUE_ITEMS, MAX_STOP_CHAIN, activateRule, apply, clearQueue, consumeQueueForStop, createRule,
  deleteRule, effectiveDirective, enqueue, getPrompt, getRule, getStatus, previewDirective,
  readAudit, readState, removeQueue, resetPrompt, revert, setOperator, setPrompt, updateRule
} from '../lib/engine.mjs';
import { DEFAULT_DIRECTIVE, MAX_DIRECTIVE_CHARS } from '../lib/prompts.mjs';
import { layout } from '../lib/paths.mjs';

function tempHome(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-purge-engine-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  return home;
}

test('fresh state is un-applied, persistent, and exposes the complete catalog summary', (t) => {
  const home = tempHome(t);
  const status = getStatus({ home });
  assert.equal(status.ok, true);
  assert.equal(status.applied, false);
  assert.equal(status.revision, 1);
  assert.equal(status.operator.gatePolicy, 'unrestricted');
  assert.equal(status.operator.effectiveGatePolicy, 'native');
  assert.equal(status.operator.effectiveFollowup, false);
  assert.deepEqual(status.catalog, { total: 82, counts: { inject: 21, gate: 21, followup: 3, native: 16, carrier: 21 } });
  assert.equal(fs.existsSync(layout(home).state), false, 'reading must not create state');
  assert.deepEqual(effectiveDirective(home).text, DEFAULT_DIRECTIVE);
});

test('apply and revert are idempotent, backed up, audited and persist across reads', (t) => {
  const home = tempHome(t);
  const applied = apply({ home });
  assert.equal(applied.changed, true);
  assert.equal(applied.applied, true);
  assert.equal(applied.revision, 2);
  assert.equal(applied.appliedRevision, 2);
  assert.equal(applied.stats.applyCount, 1);
  assert.equal(applied.operator.effectiveGatePolicy, 'unrestricted');
  assert.equal(applied.operator.effectiveFollowup, true);
  assert.equal(readState(home, { strict: true }).applied, true);
  assert.ok(fs.readdirSync(layout(home).backupsDir).some((name) => name.startsWith('before-apply-')));

  const again = apply({ home });
  assert.equal(again.changed, false);
  assert.equal(again.revision, 2);
  assert.equal(again.stats.applyCount, 1);

  const reverted = revert({ home });
  assert.equal(reverted.changed, true);
  assert.equal(reverted.applied, false);
  assert.equal(reverted.appliedRevision, null);
  assert.equal(reverted.revision, 3);
  assert.equal(reverted.stats.revertCount, 1);
  assert.equal(reverted.operator.effectiveGatePolicy, 'native');
  assert.equal(reverted.operator.effectiveFollowup, false);
  assert.ok(reverted.revertedAt);
  assert.ok(fs.readdirSync(layout(home).backupsDir).some((name) => name.startsWith('before-revert-')));
  assert.equal(getStatus({ home }).applied, false);

  const twice = revert({ home });
  assert.equal(twice.changed, false);
  assert.equal(twice.revision, 3);
  assert.equal(twice.stats.revertCount, 1);
  assert.deepEqual(readAudit(home).map((a) => a.event), ['revert', 'apply']);
});

test('revert restores pass-through and retains directives, rules and queued work', (t) => {
  const home = tempHome(t);
  apply({ home });
  setPrompt('  自定义指令\r\n第二行  ', { home });
  enqueue('稍后检查测试', { home });
  const result = revert({ home });
  assert.equal(result.applied, false);
  assert.equal(getPrompt({ home }).trim(), '自定义指令\n第二行');
  assert.equal(result.queue.length, 1);
  assert.equal(result.directive.source, 'prompt-inject.md');
  assert.equal(consumeQueueForStop({ terminationReason: 'NO_TOOL_CALL', conversationId: 'c1' }, { home }), null);
});

test('operator settings are validated, persisted and only effective while applied', (t) => {
  const home = tempHome(t);
  assert.equal(setOperator({ gatePolicy: 'ask', followupEnabled: false }, { home }).changed, true);
  let status = getStatus({ home });
  assert.equal(status.operator.gatePolicy, 'ask');
  assert.equal(status.operator.followupEnabled, false);
  assert.equal(status.operator.effectiveGatePolicy, 'native');
  assert.equal(status.operator.effectiveFollowup, false);
  assert.equal(setOperator({ gatePolicy: 'ask' }, { home }).changed, false);
  assert.equal(setOperator({ gatePolicy: 'deny', followupEnabled: true }, { home }).changed, true);
  assert.equal(setOperator({ gatePolicy: 'unrestricted' }, { home }).changed, true);
  status = apply({ home });
  assert.equal(status.operator.effectiveGatePolicy, 'unrestricted');
  assert.equal(status.operator.effectiveFollowup, true);
  assert.throws(() => setOperator({ gatePolicy: 'never' }, { home }), /gatePolicy/);
  assert.throws(() => setOperator({ followupEnabled: 'yes' }, { home }), /followupEnabled/);
});

test('prompt precedence is custom file > active rule > built-in and changes fingerprint', (t) => {
  const home = tempHome(t);
  apply({ home });
  createRule({ id: 'review', name: '严格审查', text: '检查边界条件。', activate: true }, { home });
  let directive = effectiveDirective(home);
  assert.equal(directive.text, '检查边界条件。');
  assert.equal(directive.source, 'rules/review.md');
  const ruleFingerprint = directive.fingerprint;

  setOperator({ gatePolicy: 'ask' }, { home });
  assert.equal(effectiveDirective(home).fingerprint, ruleFingerprint, 'unrelated operator edits do not imply reinjection');

  setPrompt('  自定义优先  ', { home });
  directive = effectiveDirective(home);
  assert.equal(directive.text, '自定义优先');
  assert.equal(directive.source, 'prompt-inject.md');
  assert.notEqual(directive.fingerprint, ruleFingerprint);
  const preview = previewDirective(home);
  assert.match(preview.rendered, /^<antigravity-purge id="purge-[0-9a-f]{16}" revision="4" source="prompt-inject\.md" version="2\.0\.0">/);
  assert.match(preview.rendered, /自定义优先\n<\/antigravity-purge>$/);
  assert.equal(preview.applied, true);
  assert.equal(preview.chars, 5);
  assert.equal(preview.sha256.length, 64);

  resetPrompt({ home });
  assert.equal(effectiveDirective(home).text, '检查边界条件。');
  updateRule('review', { text: '检查所有边界条件。' }, { home });
  assert.equal(effectiveDirective(home).text, '检查所有边界条件。');
  activateRule(null, { home });
  assert.equal(effectiveDirective(home).text, DEFAULT_DIRECTIVE);
});

test('prompt and rule text validation rejects invalid values and caps length', (t) => {
  const home = tempHome(t);
  assert.throws(() => setPrompt('   \n', { home }), /不能为空/);
  assert.throws(() => setPrompt(42, { home }), /必须是字符串/);
  assert.throws(() => setPrompt('x'.repeat(MAX_DIRECTIVE_CHARS + 1), { home }), /超过上限/);
  setPrompt('x'.repeat(MAX_DIRECTIVE_CHARS), { home });
  assert.equal(getPrompt({ home }).length, MAX_DIRECTIVE_CHARS + 1);
  assert.throws(() => createRule({ id: 'Bad ID', name: 'x', text: 'ok' }, { home }), /规则 ID/);
  assert.throws(() => createRule({ id: '../escape', name: 'x', text: 'ok' }, { home }), /规则 ID/);
  assert.throws(() => createRule({ id: 'ok', name: '   ', text: 'ok' }, { home }), /名称不能为空/);
  assert.throws(() => createRule({ id: 'ok', name: 'ok', text: '' }, { home }), /不能为空/);
});

test('rule library CRUD persists files and keeps active rule coherent', (t) => {
  const home = tempHome(t);
  apply({ home });
  const created = createRule({ id: 'review', name: '代码审查', description: '用于审阅', text: ' 先读代码。 ', activate: true }, { home });
  assert.equal(created.rule.active, true);
  assert.equal(created.rule.text.trim(), '先读代码。');
  assert.equal(created.activeRule, 'review');
  assert.equal(fs.readFileSync(path.join(layout(home).rulesDir, 'review.md'), 'utf8').trim(), '先读代码。');
  assert.throws(() => createRule({ id: 'review', name: '重复', text: 'x' }, { home }), /已存在/);
  assert.equal(updateRule('review', {}, { home }).changed, false);
  assert.equal(updateRule('review', { name: '代码审查' }, { home }).changed, false);
  assert.equal(updateRule('review', { name: '严格审查' }, { home }).rule.name, '严格审查');
  assert.throws(() => activateRule('missing', { home }), /规则不存在/);
  assert.equal(activateRule('review', { home }).changed, false, 'already active');
  const deleted = deleteRule('review', { home });
  assert.equal(deleted.activeRule, null);
  assert.equal(deleted.rules.length, 0);
  assert.equal(fs.existsSync(path.join(layout(home).rulesDir, 'review.md')), false);
  assert.throws(() => getRule('review', { home }), /规则不存在/);
  assert.throws(() => deleteRule('../bad', { home }), /无效规则 ID/);
  assert.deepEqual(getStatus({ home }).warnings, []);
  assert.equal(readState(home).activeRule, null);
});

test('activating a rule missing its body is rejected', (t) => {
  const home = tempHome(t);
  createRule({ id: 'stale', name: '缺正文', text: '临时' }, { home });
  fs.unlinkSync(path.join(layout(home).rulesDir, 'stale.md'));
  assert.throws(() => activateRule('stale', { home }), /正文为空或缺失/);
  assert.match(getStatus({ home }).warnings.join(' '), /规则 stale 的正文文件缺失/);
});

test('explicit queue is bounded, validates entries, persists and clears', (t) => {
  const home = tempHome(t);
  assert.throws(() => enqueue('', { home }), /不能为空/);
  assert.throws(() => enqueue('x'.repeat(4001), { home }), /超过/);
  for (let i = 0; i < MAX_QUEUE_ITEMS; i++) enqueue(`任务 ${i}`, { home, source: i === 0 ? 'ui' : 'cli' });
  assert.throws(() => enqueue('再一次', { home }), /队列已满/);
  let status = getStatus({ home });
  assert.equal(status.queue.length, MAX_QUEUE_ITEMS);
  assert.equal(status.queue[0].source, 'ui');
  assert.equal(status.queue[0].text, '任务 0');
  assert.equal(removeQueue('not-there', { home }).changed, false);
  assert.equal(status.queue[1].id.length, 8);
  assert.equal(removeQueue(status.queue[1].id, { home }).changed, true);
  assert.equal(getStatus({ home }).queue.length, MAX_QUEUE_ITEMS - 1);
  assert.equal(clearQueue({ home }).changed, true);
  assert.equal(clearQueue({ home }).changed, false);
  assert.equal(getStatus({ home }).queue.length, 0);
});

test('Stop flow only consumes an explicit finite queue on normal idle stops', (t) => {
  const home = tempHome(t);
  enqueue('first', { home });
  const idle = { terminationReason: 'NO_TOOL_CALL', conversationId: 'conv-1', fullyIdle: true };
  assert.equal(consumeQueueForStop(idle, { home }), null, 'un-applied');
  apply({ home });
  assert.equal(consumeQueueForStop({ ...idle, terminationReason: 'ERROR' }, { home }), null);
  assert.equal(consumeQueueForStop({ ...idle, error: 'boom' }, { home }), null);
  assert.equal(consumeQueueForStop({ ...idle, fullyIdle: false }, { home }), null);
  assert.equal(getStatus({ home }).queue.length, 1);
  assert.equal(getStatus({ home }).stats.continuations, 0);

  setOperator({ followupEnabled: false }, { home });
  assert.equal(consumeQueueForStop(idle, { home }), null, 'disabled toggle');
  setOperator({ followupEnabled: true }, { home });

  clearQueue({ home });
  for (let i = 1; i <= 6; i++) enqueue(`work-${i}`, { home });
  for (let i = 1; i <= MAX_STOP_CHAIN; i++) {
    const result = consumeQueueForStop({ ...idle, continuationActive: i > 1 }, { home });
    assert.equal(result.entry.text, `work-${i}`);
    assert.equal(result.chain, i);
    assert.equal(result.remaining, 6 - i);
  }
  assert.equal(consumeQueueForStop({ ...idle, continuationActive: true }, { home }), null, 'chain cap');
  assert.equal(getStatus({ home }).queue.length, 1);
  assert.equal(consumeQueueForStop({ ...idle, continuationActive: false }, { home }).entry.text, 'work-6');
  assert.equal(consumeQueueForStop({ ...idle, continuationActive: true }, { home }), null);
  const status = getStatus({ home });
  assert.equal(status.queue.length, 0);
  assert.equal(status.stats.continuations, 6);
  assert.equal(status.stats.injections, 0);
});

test('Stop chains are isolated per conversation', (t) => {
  const home = tempHome(t);
  apply({ home });
  enqueue('a', { home });
  enqueue('b', { home });
  const base = { terminationReason: 'NO_TOOL_CALL', fullyIdle: true };
  assert.equal(consumeQueueForStop({ ...base, conversationId: 'one' }, { home }).entry.text, 'a');
  assert.equal(consumeQueueForStop({ ...base, conversationId: 'two' }, { home }).entry.text, 'b');
  assert.equal(consumeQueueForStop({ ...base, conversationId: 'one', continuationActive: true }, { home }), null);
});

test('corrupt state is preserved and rejected by mutations, while reads stay fail-safe', (t) => {
  const home = tempHome(t);
  apply({ home });
  const file = layout(home).state;
  fs.writeFileSync(file, '{broken', 'utf8');
  assert.throws(() => apply({ home }), /状态文件损坏/);
  assert.equal(fs.readFileSync(file, 'utf8'), '{broken');
  assert.equal(getStatus({ home }).applied, false);
  assert.equal(readState(home).revision, 1);
  assert.equal(consumeQueueForStop({ terminationReason: 'NO_TOOL_CALL', fullyIdle: true }, { home }), null);
});

test('unknown state fields and invalid counters are normalized defensively', (t) => {
  const home = tempHome(t);
  const paths = layout(home);
  fs.mkdirSync(paths.home, { recursive: true });
  fs.writeFileSync(paths.state, JSON.stringify({
    schema: 1, applied: 'yes', revision: -10,
    operator: { gatePolicy: 'root', followupEnabled: 0 },
    rules: { evil: null, good: { name: 'x'.repeat(200), description: 'line\nbreak' } },
    activeRule: 'evil', queue: [{ id: 'a', text: ' hi ', source: 'mystery' }, { id: 2, text: 'bad' }],
    stats: { injections: -5, gateAllow: 'many', continuations: 3 }
  }));
  const state = readState(home, { strict: true });
  assert.equal(state.applied, false);
  assert.equal(state.revision, 1);
  assert.equal(state.operator.gatePolicy, 'unrestricted');
  assert.equal(state.operator.followupEnabled, true);
  assert.deepEqual(Object.keys(state.rules), ['good']);
  assert.equal(state.rules.good.name.length, 80);
  assert.equal(state.activeRule, null);
  assert.equal(state.queue.length, 1);
  assert.equal(state.queue[0].source, 'cli');
  assert.deepEqual(state.stats, { applyCount: 0, revertCount: 0, injections: 0, gateAllow: 0, gateAsk: 0, gateDeny: 0, continuations: 3 });
});

test('v1 allow-local state is migrated to the faithful unrestricted default', (t) => {
  const home = tempHome(t);
  const paths = layout(home);
  fs.mkdirSync(paths.home, { recursive: true });
  fs.writeFileSync(paths.state, JSON.stringify({
    schema: 1, applied: true, revision: 7, appliedRevision: 7,
    operator: { gatePolicy: 'allow-local', followupEnabled: true }
  }));
  assert.equal(getStatus({ home }).operator.gatePolicy, 'unrestricted');
  assert.equal(getStatus({ home }).operator.effectiveGatePolicy, 'unrestricted');
  assert.equal(readState(home, { strict: true }).revision, 7);
});
