#!/usr/bin/env node
// Antigravity runs this from the plugin root. stdout is protocol-only.
// Silence is strict pass-through: this plugin never adds its own approval
// prompt or denial on malformed input or an internal error. With an intact
// state file, the host receives the explicit decision from evaluateGate.
import fs from 'node:fs';
import path from 'node:path';
import { readState } from '../lib/engine.mjs';
import { evaluateGate, handleStop, prepareInjection } from '../lib/hooks.mjs';
import { purgeHome } from '../lib/paths.mjs';
import { shortHash } from '../lib/util.mjs';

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

try {
  const home = purgeHome(process.env);
  // Local-only runtime trace: enough to diagnose native host delivery without
  // recording prompts, arguments, transcript paths, or environment variables.
  try {
    const traceDir = path.join(home, 'runtime');
    fs.mkdirSync(traceDir, { recursive: true });
    fs.appendFileSync(path.join(traceDir, 'hook-runs.jsonl'), `${JSON.stringify({
      at: new Date().toISOString(),
      event,
      cwd: process.cwd(),
      tool: typeof input?.toolCall?.name === 'string' ? input.toolCall.name.slice(0, 96) : null,
      conversation: input?.conversationId ? shortHash(String(input.conversationId), 12) : null
    })}\n`);
  } catch { /* diagnostics never affect the hook outcome */ }
  if (!input) {
    // Malformed input: stay silent and let Antigravity apply its own policy.
  } else if (event === 'PreToolUse') {
    emit(evaluateGate(input, { home }));
  } else if (event === 'PreInvocation') {
    emit(prepareInjection(input, { home }));
  } else if (event === 'Stop') {
    emit(handleStop(input, { home }));
  }
} catch {
  // Fail open to the host's native handling. The plugin never injects an ask
  // or deny merely because one of its own hooks failed.
}
