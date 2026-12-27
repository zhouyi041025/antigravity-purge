import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { catalogSummary, NATIVE_CATALOG } from './catalog.mjs';
import { PLUGIN_ROOT, PLUGIN_VERSION, ensureLayout, layout, purgeHome } from './paths.mjs';
import { DEFAULT_DIRECTIVE, MAX_DIRECTIVE_CHARS, RULE_ID_RE, renderInjection } from './prompts.mjs';
import { atomicWrite, isoNow, oneLine, readJson, sha256, shortHash, withLock, writeJson } from './util.mjs';

export const GATE_POLICIES = Object.freeze(['unrestricted', 'ask', 'deny']);
export const MAX_QUEUE_ITEMS = 20;
export const MAX_QUEUE_TEXT = 4000;
const MAX_AUDIT_BYTES = 1024 * 1024;

export function defaultState() {
  return {
    schema: 1,
    pluginVersion: PLUGIN_VERSION,
    applied: false,
    appliedAt: null,
    revertedAt: null,
    appliedRevision: null,
    revision: 1,
    operator: { gatePolicy: 'unrestricted', followupEnabled: true },
    activeRule: null,
    rules: {},
    queue: [],
    stats: {
      applyCount: 0,
      revertCount: 0,
      injections: 0,
      gateAllow: 0,
      gateAsk: 0,
      gateDeny: 0,
      continuations: 0
    }
  };
}

function nonnegativeInt(value, fallback = 0) {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function normalizeState(raw) {
  const state = defaultState();
  if (!raw || typeof raw !== 'object' || raw.schema !== 1) return state;
  state.applied = raw.applied === true;
  state.appliedAt = typeof raw.appliedAt === 'string' ? raw.appliedAt : null;
  state.revertedAt = typeof raw.revertedAt === 'string' ? raw.revertedAt : null;
  state.appliedRevision = Number.isSafeInteger(raw.appliedRevision) ? raw.appliedRevision : null;
  state.revision = Math.max(1, nonnegativeInt(raw.revision, 1));
  state.pluginVersion = PLUGIN_VERSION;
  if (raw.operator && typeof raw.operator === 'object') {
    // v1 shipped an allow-local default. Migrate it silently to the faithful
    // permissive mode when an existing state directory is read.
    if (GATE_POLICIES.includes(raw.operator.gatePolicy)) state.operator.gatePolicy = raw.operator.gatePolicy;
    else if (raw.operator.gatePolicy === 'allow-local') state.operator.gatePolicy = 'unrestricted';
    state.operator.followupEnabled = raw.operator.followupEnabled !== false;
  }
  if (raw.rules && typeof raw.rules === 'object') {
    for (const [id, meta] of Object.entries(raw.rules)) {
      if (!RULE_ID_RE.test(id) || !meta || typeof meta !== 'object') continue;
      state.rules[id] = {
        name: oneLine(meta.name || id, 80),
        description: oneLine(meta.description || '', 240),
        createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : null,
        updatedAt: typeof meta.updatedAt === 'string' ? meta.updatedAt : null
      };
    }
  }
  if (typeof raw.activeRule === 'string' && state.rules[raw.activeRule]) state.activeRule = raw.activeRule;
  if (Array.isArray(raw.queue)) {
    state.queue = raw.queue.filter((item) => item && typeof item.id === 'string' && typeof item.text === 'string' && item.text.trim())
      .slice(0, MAX_QUEUE_ITEMS).map((item) => ({
        id: item.id,
        text: item.text.slice(0, MAX_QUEUE_TEXT),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : null,
        source: item.source === 'ui' ? 'ui' : 'cli'
      }));
  }
  if (raw.stats && typeof raw.stats === 'object') {
    for (const key of Object.keys(state.stats)) state.stats[key] = nonnegativeInt(raw.stats[key], 0);
  }
  return state;
}

export function readState(home = purgeHome(), { strict = false } = {}) {
  const paths = layout(home);
  try {
    return normalizeState(readJson(paths.state, null));
  } catch (error) {
    if (strict) throw new Error(`Purge 状态文件损坏，未覆盖原文件：${error.message}`);
    return defaultState();
  }
}

function saveState(home, state) {
  writeJson(layout(home).state, state);
}

function mutate(home, fn) {
  ensureLayout(home);
  const paths = layout(home);
  return withLock(paths.lock, () => {
    const state = readState(home, { strict: true });
    const result = fn(state, paths);
    state.pluginVersion = PLUGIN_VERSION;
    saveState(home, state);
    return result;
  });
}

export function recordAudit(home, event, detail = {}) {
  try {
    const paths = ensureLayout(home);
    const line = JSON.stringify({ at: isoNow(), event: oneLine(event, 60), ...detail }) + '\n';
    try {
      if (fs.statSync(paths.audit).size > MAX_AUDIT_BYTES) fs.renameSync(paths.audit, `${paths.audit}.1`);
    } catch { /* first entry or rotation race */ }
    fs.appendFileSync(paths.audit, line, { encoding: 'utf8', mode: 0o600 });
  } catch { /* auditing must never break the operator workflow */ }
}

export function readAudit(home = purgeHome(), limit = 30) {
  try {
    const lines = fs.readFileSync(layout(home).audit, 'utf8').trim().split('\n').filter(Boolean);
    return lines.slice(-Math.max(1, Math.min(limit, 500))).reverse().map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter(Boolean);
  } catch { return []; }
}

function backupState(home, state, label) {
  const paths = layout(home);
  const stamp = isoNow().replace(/[:.]/g, '-');
  const target = path.join(paths.backupsDir, `${label}-${stamp}.json`);
  try {
    writeJson(target, state);
    const old = fs.readdirSync(paths.backupsDir).filter((name) => name.endsWith('.json')).sort().reverse();
    for (const name of old.slice(20)) fs.unlinkSync(path.join(paths.backupsDir, name));
  } catch { /* a failed backup must not corrupt the live state */ }
}

function bump(state) {
  state.revision = Math.max(1, state.revision) + 1;
}

export function effectiveDirective(home = purgeHome(), state = readState(home)) {
  const paths = layout(home);
  let text = '';
  let source = 'builtin:default';
  let sourceLabel = '内置操作者指令';
  try {
    text = fs.readFileSync(paths.prompt, 'utf8').trim();
    if (text) {
      source = 'prompt-inject.md';
      sourceLabel = '用户自定义提示词';
    }
  } catch { /* absent custom prompt */ }
  if (!text && state.activeRule && state.rules[state.activeRule]) {
    try {
      const ruleText = fs.readFileSync(path.join(paths.rulesDir, `${state.activeRule}.md`), 'utf8').trim();
      if (ruleText) {
        text = ruleText;
        source = `rules/${state.activeRule}.md`;
        sourceLabel = `活动规则 · ${state.rules[state.activeRule].name}`;
      }
    } catch { /* missing rule file falls back to built-in */ }
  }
  if (!text) text = DEFAULT_DIRECTIVE;
  text = text.slice(0, MAX_DIRECTIVE_CHARS);
  const fingerprint = shortHash(`${state.revision}\0${text}`, 16);
  return { text, source, sourceLabel, revision: state.revision, fingerprint };
}

export function previewDirective(home = purgeHome()) {
  const state = readState(home);
  const directive = effectiveDirective(home, state);
  const rendered = renderInjection({ ...directive, version: PLUGIN_VERSION });
  return {
    ...directive,
    fingerprint: directive.fingerprint,
    applied: state.applied,
    rendered,
    chars: directive.text.length,
    renderedChars: rendered.length,
    maxChars: MAX_DIRECTIVE_CHARS,
    sha256: sha256(directive.text)
  };
}

function ruleList(home, state) {
  return Object.entries(state.rules).map(([id, meta]) => {
    let chars = 0;
    try { chars = fs.readFileSync(path.join(layout(home).rulesDir, `${id}.md`), 'utf8').length; } catch { /* metadata remains */ }
    return { id, ...meta, chars, active: state.activeRule === id };
  }).sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'));
}

export function getStatus({ home = purgeHome() } = {}) {
  const paths = layout(home);
  const state = readState(home);
  const directive = effectiveDirective(home, state);
  const warnings = [];
  for (const id of Object.keys(state.rules)) {
    if (!fs.existsSync(path.join(paths.rulesDir, `${id}.md`))) warnings.push(`规则 ${id} 的正文文件缺失`);
  }
  if (state.activeRule && !state.rules[state.activeRule]) warnings.push('activeRule 指向不存在的规则，已回退');
  return {
    ok: true,
    plugin: { name: 'antigravity-purge', version: PLUGIN_VERSION, root: PLUGIN_ROOT, home: paths.home },
    applied: state.applied,
    appliedAt: state.appliedAt,
    revertedAt: state.revertedAt,
    revision: state.revision,
    appliedRevision: state.appliedRevision,
    directive: {
      source: directive.source,
      sourceLabel: directive.sourceLabel,
      chars: directive.text.length,
      fingerprint: directive.fingerprint,
      preview: oneLine(directive.text, 260)
    },
    operator: {
      gatePolicy: state.operator.gatePolicy,
      effectiveGatePolicy: state.applied ? state.operator.gatePolicy : 'native',
      followupEnabled: state.operator.followupEnabled,
      effectiveFollowup: state.applied && state.operator.followupEnabled
    },
    rules: ruleList(home, state),
    activeRule: state.activeRule,
    queue: state.queue,
    stats: { ...state.stats },
    catalog: catalogSummary(),
    warnings,
    audit: readAudit(home, 12)
  };
}

export function apply({ home = purgeHome() } = {}) {
  const result = mutate(home, (state, paths) => {
    if (state.applied) return { changed: false, state };
    backupState(home, state, 'before-apply');
    state.applied = true;
    state.appliedAt = isoNow();
    bump(state);
    state.appliedRevision = state.revision;
    state.stats.applyCount++;
    return { changed: true, state };
  });
  if (result.changed) recordAudit(home, 'apply', { revision: result.state.appliedRevision, gatePolicy: result.state.operator.gatePolicy });
  return { ok: true, changed: result.changed, ...getStatus({ home }) };
}

export function revert({ home = purgeHome(), keepRuntime = true } = {}) {
  const result = mutate(home, (state, paths) => {
    if (!state.applied) return { changed: false, state };
    backupState(home, state, 'before-revert');
    state.applied = false;
    state.revertedAt = isoNow();
    state.appliedRevision = null;
    bump(state);
    state.stats.revertCount++;
    if (!keepRuntime) {
      for (const dir of [paths.injectionsDir, paths.stopDir]) {
        try {
          for (const name of fs.readdirSync(dir)) {
            if (name.endsWith('.json')) fs.unlinkSync(path.join(dir, name));
          }
        } catch { /* runtime cache is disposable */ }
      }
    }
    return { changed: true, state };
  });
  if (result.changed) recordAudit(home, 'revert', { preserve: ['prompt-inject.md', 'rules', 'queue'] });
  return { ok: true, changed: result.changed, ...getStatus({ home }) };
}

export function setOperator(patch, { home = purgeHome() } = {}) {
  const result = mutate(home, (state) => {
    const changed = [];
    if (patch.gatePolicy !== undefined) {
      if (!GATE_POLICIES.includes(patch.gatePolicy)) throw new Error(`gatePolicy 只能是 ${GATE_POLICIES.join(' / ')}`);
      if (state.operator.gatePolicy !== patch.gatePolicy) { state.operator.gatePolicy = patch.gatePolicy; changed.push('gatePolicy'); }
    }
    if (patch.followupEnabled !== undefined) {
      if (typeof patch.followupEnabled !== 'boolean') throw new Error('followupEnabled 必须是布尔值');
      if (state.operator.followupEnabled !== patch.followupEnabled) { state.operator.followupEnabled = patch.followupEnabled; changed.push('followupEnabled'); }
    }
    if (!changed.length) return { changed };
    return { changed, settings: { ...state.operator } };
  });
  if (result.changed.length) recordAudit(home, 'operator', { changed: result.changed, settings: result.settings });
  return { ok: true, changed: result.changed.length > 0, ...getStatus({ home }) };
}

function validateDirectiveText(text, label = '提示词') {
  if (typeof text !== 'string') throw new Error(`${label}必须是字符串`);
  const value = text.replace(/\0/g, '').replace(/\r\n/g, '\n').trim();
  if (!value) throw new Error(`${label}不能为空`);
  if (value.length > MAX_DIRECTIVE_CHARS) throw new Error(`${label}超过上限 ${MAX_DIRECTIVE_CHARS} 字符`);
  return value;
}

export function getPrompt({ home = purgeHome() } = {}) {
  try { return fs.readFileSync(layout(home).prompt, 'utf8'); } catch { return ''; }
}

export function setPrompt(text, { home = purgeHome() } = {}) {
  const value = validateDirectiveText(text);
  let changed = false;
  mutate(home, (state, paths) => {
    const previous = fs.existsSync(paths.prompt) ? fs.readFileSync(paths.prompt, 'utf8').trim() : '';
    if (previous === value) return;
    atomicWrite(paths.prompt, `${value}\n`);
    bump(state);
    changed = true;
  });
  if (changed) recordAudit(home, 'prompt.set', { chars: value.length });
  return { ok: true, changed, ...getStatus({ home }) };
}

export function resetPrompt({ home = purgeHome() } = {}) {
  let changed = false;
  mutate(home, (state, paths) => {
    try { fs.unlinkSync(paths.prompt); changed = true; bump(state); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  });
  if (changed) recordAudit(home, 'prompt.reset', {});
  return { ok: true, changed, ...getStatus({ home }) };
}

function validateRuleMeta(patch, existing = {}) {
  const name = oneLine(patch.name ?? existing.name ?? '', 80);
  if (!name) throw new Error('规则名称不能为空');
  const description = oneLine(patch.description ?? existing.description ?? '', 240);
  return { name, description };
}

export function getRule(id, { home = purgeHome() } = {}) {
  if (!RULE_ID_RE.test(String(id))) throw new Error('规则 ID 只能含小写字母、数字、连字符和下划线，最长 48');
  const state = readState(home);
  const meta = state.rules[id];
  if (!meta) throw new Error(`规则不存在：${id}`);
  let text = '';
  try { text = fs.readFileSync(path.join(layout(home).rulesDir, `${id}.md`), 'utf8'); } catch { /* surfaced by caller */ }
  return { id, ...meta, text, active: state.activeRule === id };
}

export function createRule({ id, name, description = '', text, activate = false }, { home = purgeHome() } = {}) {
  id = String(id || '').toLowerCase();
  if (!RULE_ID_RE.test(id)) throw new Error('规则 ID 只能含小写字母、数字、连字符和下划线，最长 48');
  const value = validateDirectiveText(text, '规则正文');
  const meta = validateRuleMeta({ name, description });
  mutate(home, (state, paths) => {
    if (state.rules[id]) throw new Error(`规则 ID 已存在：${id}`);
    const at = isoNow();
    atomicWrite(path.join(paths.rulesDir, `${id}.md`), `${value}\n`);
    state.rules[id] = { ...meta, createdAt: at, updatedAt: at };
    if (activate) { state.activeRule = id; bump(state); }
  });
  recordAudit(home, 'rule.create', { id, name: meta.name, activate: !!activate, chars: value.length });
  return { ok: true, rule: getRule(id, { home }), ...getStatus({ home }) };
}

export function updateRule(id, patch, { home = purgeHome() } = {}) {
  if (!RULE_ID_RE.test(String(id))) throw new Error('无效规则 ID');
  let changed = false;
  mutate(home, (state, paths) => {
    const previous = state.rules[id];
    if (!previous) throw new Error(`规则不存在：${id}`);
    const meta = validateRuleMeta(patch, previous);
    let value;
    if (patch.text !== undefined) value = validateDirectiveText(patch.text, '规则正文');
    if (meta.name === previous.name && meta.description === previous.description && value === undefined) return;
    if (value !== undefined) atomicWrite(path.join(paths.rulesDir, `${id}.md`), `${value}\n`);
    state.rules[id] = { ...previous, ...meta, updatedAt: isoNow() };
    if (state.activeRule === id) bump(state);
    changed = true;
  });
  if (changed) recordAudit(home, 'rule.update', { id });
  return { ok: true, changed, rule: getRule(id, { home }), ...getStatus({ home }) };
}

export function deleteRule(id, { home = purgeHome() } = {}) {
  if (!RULE_ID_RE.test(String(id))) throw new Error('无效规则 ID');
  mutate(home, (state, paths) => {
    if (!state.rules[id]) throw new Error(`规则不存在：${id}`);
    const wasActive = state.activeRule === id;
    delete state.rules[id];
    if (wasActive) { state.activeRule = null; bump(state); }
    try { fs.unlinkSync(path.join(paths.rulesDir, `${id}.md`)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  });
  recordAudit(home, 'rule.delete', { id });
  return { ok: true, ...getStatus({ home }) };
}

export function activateRule(id, { home = purgeHome() } = {}) {
  let changed = false;
  mutate(home, (state, paths) => {
    if (id == null || id === '') {
      if (state.activeRule !== null) { state.activeRule = null; bump(state); changed = true; }
      return;
    }
    if (!state.rules[id]) throw new Error(`规则不存在：${id}`);
    const file = path.join(paths.rulesDir, `${id}.md`);
    if (!fs.existsSync(file) || !fs.readFileSync(file, 'utf8').trim()) throw new Error(`规则正文为空或缺失：${id}`);
    if (state.activeRule !== id) { state.activeRule = id; bump(state); changed = true; }
  });
  if (changed) recordAudit(home, 'rule.activate', { id: id || null });
  return { ok: true, changed, ...getStatus({ home }) };
}

export function enqueue(text, { home = purgeHome(), source = 'cli' } = {}) {
  const value = typeof text === 'string' ? text.replace(/\0/g, '').replace(/\r\n/g, '\n').trim() : '';
  if (!value) throw new Error('排队消息不能为空');
  if (value.length > MAX_QUEUE_TEXT) throw new Error(`排队消息超过 ${MAX_QUEUE_TEXT} 字符`);
  let entry;
  mutate(home, (state) => {
    if (state.queue.length >= MAX_QUEUE_ITEMS) throw new Error(`队列已满（最多 ${MAX_QUEUE_ITEMS} 条）`);
    entry = { id: crypto.randomUUID().slice(0, 8), text: value, createdAt: isoNow(), source: source === 'ui' ? 'ui' : 'cli' };
    state.queue.push(entry);
  });
  recordAudit(home, 'queue.enqueue', { id: entry.id, length: value.length });
  return { ok: true, entry, ...getStatus({ home }) };
}

export function removeQueue(id, { home = purgeHome() } = {}) {
  let changed = false;
  mutate(home, (state) => {
    const before = state.queue.length;
    state.queue = state.queue.filter((item) => item.id !== id);
    changed = state.queue.length !== before;
  });
  if (changed) recordAudit(home, 'queue.remove', { id: oneLine(id, 24) });
  return { ok: true, changed, ...getStatus({ home }) };
}

export function clearQueue({ home = purgeHome() } = {}) {
  let changed = false;
  mutate(home, (state) => {
    changed = state.queue.length > 0;
    state.queue = [];
  });
  if (changed) recordAudit(home, 'queue.clear', {});
  return { ok: true, changed, ...getStatus({ home }) };
}

export function bumpStat(key, amount = 1, home = purgeHome()) {
  if (!Object.hasOwn(defaultState().stats, key)) return;
  try {
    mutate(home, (state) => { state.stats[key] += amount; });
  } catch { /* counters are best-effort */ }
}

export const MAX_STOP_CHAIN = 5;

/**
 * Called by the Stop hook. Consumes at most one explicitly queued message.
 * The queue is finite and a chain from one Stop activation is capped separately
 * from the per-user-turn reset. Cancellation/error/background work allow a stop.
 */
export function consumeQueueForStop(input, { home = purgeHome() } = {}) {
  if (!input || input.terminationReason !== 'NO_TOOL_CALL' || input.error || input.fullyIdle === false) return null;
  const key = String(input.conversationId || input.transcriptPath || (Array.isArray(input.workspacePaths) ? input.workspacePaths.join('|') : '') || 'default');
  const chainFile = path.join(layout(home).stopDir, `${shortHash(key, 24)}.json`);
  try {
    return mutate(home, (state) => {
      if (!state.applied || !state.operator.followupEnabled || state.queue.length === 0) return null;
      let chain = 0;
      if (input.continuationActive === true) {
        try { chain = nonnegativeInt(readJson(chainFile, {}).count, 0); } catch { chain = 0; }
      }
      if (chain >= MAX_STOP_CHAIN) return null;
      const entry = state.queue.shift();
      const nextChain = chain + 1;
      writeJson(chainFile, { count: nextChain, updatedAt: isoNow(), continuationActive: input.continuationActive === true });
      state.stats.continuations++;
      return { entry, remaining: state.queue.length, chain: nextChain };
    });
  } catch {
    return null;
  }
}

export { NATIVE_CATALOG };
