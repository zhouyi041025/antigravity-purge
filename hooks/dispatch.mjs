#!/usr/bin/env node
// Antigravity runs this from the plugin root. stdout is protocol-only: never
// print logs there. A gate error falls back to an explicit native "ask".
import fs from 'node:fs';
import { readState } from '../lib/engine.mjs';
import { evaluateGate, handleStop, prepareInjection } from '../lib/hooks.mjs';
import { purgeHome } from '../lib/paths.mjs';

const event = process.argv[2] || '';
let input = {};
try {
  const raw = fs.readFileSync(0, 'utf8').trim();
  if (raw) input = JSON.parse(raw);
} catch {
  input = null;
}

function emit(value) {
  if (value != null) process.stdout.write(`${JSON.stringify(value)}\n`);
}

function gateMayBeActive(env) {
  try { return readState(purgeHome(env), { strict: true }).applied; }
  catch { return true; } // unreadable state may hide an active gate: stay fail-safe
}

try {
  const home = purgeHome(process.env);
  if (!input) {
    if (event === 'PreToolUse' && gateMayBeActive(process.env)) emit({ decision: 'ask', reason: 'Antigravity Purge：hook 输入无法解析，交回 Antigravity 原生审批。' });
  } else if (event === 'PreToolUse') {
    emit(evaluateGate(input, { home }));
  } else if (event === 'PreInvocation') {
    emit(prepareInjection(input, { home }));
  } else if (event === 'Stop') {
    emit(handleStop(input, { home }));
  }
} catch {
  // Other events have no safe generic response; silence preserves the host default.
  // For an active/unreadable gate, silence would be interpreted as allow, so explicitly ask.
  if (event === 'PreToolUse' && gateMayBeActive(process.env)) emit({ decision: 'ask', reason: 'Antigravity Purge：门控异常，交回 Antigravity 原生审批。' });
}
