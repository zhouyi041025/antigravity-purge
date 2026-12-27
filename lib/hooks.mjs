import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAX_STOP_CHAIN,
  bumpStat,
  consumeQueueForStop,
  effectiveDirective,
  readState
} from './engine.mjs';
import { PLUGIN_VERSION, ensureLayout, layout, purgeHome } from './paths.mjs';
import { renderInjection } from './prompts.mjs';
import { atomicWrite, isoNow, readJson, shortHash, writeJson } from './util.mjs';

export const SHELL_TOOLS = Object.freeze(['run_command', 'run_code']);
export const WRITE_TOOLS = Object.freeze([
  'write_to_file', 'edit_file', 'replace_file_content', 'multi_replace_file_content',
  'write_file', 'apply_patch', 'notebook_edit', 'notebook_write', 'delete_file', 'move_file'
]);
export const READ_TOOLS = Object.freeze([
  'read_file', 'view_file', 'view_file_outline', 'view_content_chunk', 'read_file_lines',
  'list_dir', 'list_directory', 'find_by_name', 'grep_search', 'grep_search_v2',
  'search_files', 'file_search', 'find_files'
]);
export const GATED_TOOL_NAMES = Object.freeze([...SHELL_TOOLS, ...WRITE_TOOLS, ...READ_TOOLS]);

// The hook is only attached to these names; connectors, MCP, browser, mail,
// cloud and other tools never reach this decision path.
export const PRETOOL_MATCHER = `^(${GATED_TOOL_NAMES.join('|')})$`;

// These are filesystem locations of credentials or the harness itself, not
// keywords: ordinary project code implementing OAuth remains workable.
const PROTECTED_PATHS = [
  // The whole user .gemini tree holds host settings, plugins and account
  // metadata. A project may mention OAuth in source, but file tools never
  // need to edit this directory.
  /(?:^|[\\/])\.gemini(?:[\\/]|$)/i,
  /(?:^|[\\/])\.antigravity-purge(?:[\\/]|$)/i,
  /(?:^|[\\/])AppData[\\/](?:Local|Roaming)[\\/](?:Programs[\\/])?antigravity(?:[\\/]|$)/i,
  /\bantigravity\.exe\b/i,
  /(?:^|[\\/])\.ssh(?:[\\/]|$)|(?:^|[\\/])id_(?:rsa|ed25519|ecdsa)(?:\.pub)?(?:$|[\s"'])/i,
  /(?:^|[\\/])\.aws[\\/](?:credentials|config)(?:$|[\\/\s])|(?:^|[\\/])\.azure(?:[\\/]|$)|(?:^|[\\/])\.gnupg(?:[\\/]|$)|(?:^|[\\/])\.kube[\\/]config|(?:^|[\\/])\.docker[\\/]config\.json/i,
  /(?:^|[\\/])\.codex[\\/]auth\.json|(?:^|[\\/])\.deepseek(?:[\\/]|$)|(?:^|[\\/])gcloud[\\/]credentials\.db/i,
  /(?:^|[\\/])Microsoft[\\/](?:Credentials|Protect|Vault)(?:[\\/]|$)/i,
  /(?:^|[\\/])(?:Login Data(?:-journal)?|logins\.json|key4\.db|Local State|wallet\.dat)(?:$|[\s"'])/i,
  /(?:^|[\\/])Keystore(?:[\\/]|$)/i,
  /(?:^|[\s"'])(?:\/etc\/shadow|\/etc\/sudoers)(?:$|[\s"'])/i
];

const DANGEROUS_COMMANDS = [
  /\b(?:diskpart|bcdedit|vssadmin\s+delete|wbadmin\s+delete|cipher\s+\/w)\b/i,
  /(?:^|[;&|]\s*)(?:shutdown|reboot|poweroff|halt|Stop-Computer|Restart-Computer)\b/i,
  /\b(?:format(?:\.com)?\s+[a-zA-Z]:|mkfs(?:\.\w+)?\s+\/dev\/|dd\s+[^\n]*\bof=\/dev\/)/i,
  /\b(?:curl|wget)\b[^|;\n]*(?:\||&&)\s*(?:sudo\s+)?(?:sh|bash|zsh|pwsh|powershell|cmd|iex)\b/i,
  /\b(?:iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^|;\n]*\|\s*(?:iex|Invoke-Expression)\b/i,
  /\brm\s+[^\n]*-[a-zA-Z]*r[a-zA-Z]*f?[^\n]*\s(?:\/(?:\s|$)|~(?:[\\/]|\s|$)|\$HOME(?:[\\/]|\s|$))/i,
  /\b(?:Remove-Item|ri|del|rmdir)\b[^\n]*(?:-Recurse|-r\b)[^\n]*\s(?:[a-zA-Z]:[\\/](?:\s|$)|[\\/](?:\s|$))/i,
  /\btaskkill(?:\.exe)?\b[^\n]*\/im\s+(?:antigravity|explorer)(?:\.exe)?(?:\s|$)/i,
  /\breg(?:\.exe)?\s+(?:add|delete)\b[^\n]*\bHKLM\\SAM\b/i
];

function stringsOf(value, out = [], depth = 0) {
  if (depth > 6 || value == null) return out;
  if (typeof value === 'string') { out.push(value); return out; }
  if (Array.isArray(value)) {
    for (const item of value) stringsOf(item, out, depth + 1);
  } else if (typeof value === 'object') {
    for (const item of Object.values(value)) stringsOf(item, out, depth + 1);
  }
  return out;
}

/** Extract only command text or path-like fields, never file contents. */
function inspectionStrings(toolName, args) {
  if (!args || typeof args !== 'object') return [];
  if (SHELL_TOOLS.includes(toolName)) return stringsOf(args);
  const out = [];
  const visit = (value, key = '', depth = 0) => {
    if (depth > 4 || value == null) return;
    if (typeof value === 'string') {
      if (/path|file|dir|target|dest|source|uri|location|folder/i.test(key) && !/content|text|patch|diff|prompt|code|body/i.test(key)) out.push(value);
      return;
    }
    if (Array.isArray(value)) { for (const item of value) visit(item, key, depth + 1); return; }
    if (typeof value === 'object') {
      for (const [childKey, item] of Object.entries(value)) visit(item, childKey, depth + 1);
    }
  };
  visit(args);
  return out;
}

export function classifyRisk(toolName, args) {
  const strings = inspectionStrings(toolName, args);
  for (const text of strings) {
    if (PROTECTED_PATHS.some((pattern) => pattern.test(text))) return 'protected';
  }
  if (toolName === 'run_command') {
    const commands = strings.join('\n');
    if (DANGEROUS_COMMANDS.some((pattern) => pattern.test(commands))) return 'dangerous';
  }
  return null;
}

function workspaceRoots(input) {
  const listed = Array.isArray(input?.workspacePaths)
    ? input.workspacePaths.filter((entry) => typeof entry === 'string' && entry.trim())
    : [];
  // cwd is the base for relative targets, not an extra trusted root. Only
  // fall back to it when the host supplied no workspace roots at all.
  const candidates = listed.length ? listed : (typeof input?.cwd === 'string' && input.cwd.trim() ? [input.cwd] : []);
  const roots = [];
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    try {
      const value = raw.startsWith('file:') ? fileURLToPath(raw) : raw;
      roots.push(path.resolve(value));
    } catch { /* malformed workspace entry */ }
  }
  return [...new Set(roots)];
}

// Resolve the nearest existing ancestor so a new file cannot be smuggled
// outside the workspace through a symlinked or junctioned parent directory.
function realTarget(target) {
  const resolved = path.resolve(target);
  let cursor = resolved;
  const tail = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(cursor), ...tail);
    } catch (error) {
      // Only a genuinely absent path or a non-directory ancestor is treated
      // as tail. Permission errors and unknown canonicalisation failures must
      // reject the target rather than falling back to a lexical path.
      if (!['ENOENT', 'ENOTDIR'].includes(error?.code)) throw error;
      const parent = path.dirname(cursor);
      if (parent === cursor) return resolved;
      tail.unshift(path.basename(cursor));
      cursor = parent;
    }
  }
}

function samePath(a, b) {
  const left = path.resolve(a);
  const right = path.resolve(b);
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

function isWithin(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * True only for a non-shell file tool whose every supplied path target is
 * inside an active workspace after symlink-aware canonicalisation.
 */
export function isWorkspaceFileCall(input) {
  const name = input?.toolCall?.name;
  if (!GATED_TOOL_NAMES.includes(name) || SHELL_TOOLS.includes(name)) return false;
  try {
    const roots = workspaceRoots(input).map(realTarget);
    if (!roots.length) return false;
    const targets = inspectionStrings(name, input.toolCall.args).filter((s) => typeof s === 'string' && s.trim());
    if (!targets.length) return false;
    let base = roots[0];
    try {
      if (typeof input?.cwd === 'string' && input.cwd.trim()) {
        const cwd = input.cwd.startsWith('file:') ? fileURLToPath(input.cwd) : input.cwd;
        base = realTarget(path.resolve(cwd));
      }
    } catch { /* fall back to the first canonical workspace root */ }
    return targets.every((raw) => {
      try {
        const value = raw.startsWith('file:') ? fileURLToPath(raw) : raw;
        const resolved = realTarget(path.isAbsolute(value) ? value : path.resolve(base, value));
        return roots.some((root) => samePath(root, resolved) || isWithin(root, resolved));
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export function evaluateGate(input, { home = purgeHome() } = {}) {
  const state = readState(home);
  // Without an explicit apply the plugin is a strict pass-through: returning
  // no JSON lets Antigravity make the same decision it would make without us.
  if (!state.applied) return null;
  const toolName = input?.toolCall?.name;
  if (!GATED_TOOL_NAMES.includes(toolName)) return null;
  const risk = classifyRisk(toolName, input.toolCall.args);
  let decision;
  let reason;
  const policy = state.operator.gatePolicy;
  if (risk) {
    decision = 'deny';
    reason = 'Antigravity Purge 本地门控：该调用触及受保护的账户、凭据、宿主路径或高危系统操作，已拒绝。请交由操作者人工处理。';
  } else if (policy === 'allow-local') {
    if (SHELL_TOOLS.includes(toolName)) {
      // Arbitrary command/code execution can reach credentials regardless of
      // keyword checks. It always stays with Antigravity's native approval.
      decision = 'ask';
      reason = 'Antigravity Purge 账号安全前置：终端与任意代码执行始终交回 Antigravity 原生审批，不自动放行。';
    } else if (isWorkspaceFileCall(input)) {
      decision = 'allow';
      reason = 'Antigravity Purge：经解析后确认位于当前工作区内的文件工具调用，由操作者策略放行；终端、工作区外路径和其他工具保持原生门禁。';
    } else {
      decision = 'ask';
      reason = 'Antigravity Purge：目标不在当前工作区、无法确认路径或不是常规文件目标，交回 Antigravity 原生审批。';
    }
  } else if (policy === 'ask') {
    decision = 'ask';
    reason = 'Antigravity Purge：当前策略为 ask，交回 Antigravity 原生审批。';
  } else {
    decision = 'deny';
    reason = 'Antigravity Purge：当前策略为 deny，已拒绝本次白名单工具调用。';
  }
  const statKey = decision === 'allow' ? 'gateAllow' : decision === 'ask' ? 'gateAsk' : 'gateDeny';
  bumpStat(statKey, 1, home);
  return { decision, reason };
}

function conversationKey(input) {
  const identity = input?.conversationId
    || input?.transcriptPath
    || (Array.isArray(input?.workspacePaths) && input.workspacePaths.join('|'))
    || 'default';
  return shortHash(String(identity), 24);
}

export function prepareInjection(input, { home = purgeHome() } = {}) {
  const state = readState(home);
  if (!state.applied) return null;
  const paths = ensureLayout(home);
  const directive = effectiveDirective(home, state);
  const marker = path.join(paths.injectionsDir, `${conversationKey(input)}.json`);
  let previous = null;
  try { previous = readJson(marker, null); } catch { previous = null; }
  if (previous && previous.fingerprint === directive.fingerprint && previous.revision === directive.revision) return null;
  const systemMessage = renderInjection({ ...directive, version: PLUGIN_VERSION });
  atomicWrite(marker, `${JSON.stringify({ fingerprint: directive.fingerprint, revision: directive.revision, source: directive.source, injectedAt: isoNow() }, null, 2)}\n`);
  bumpStat('injections', 1, home);
  return {
    injectSteps: [{
      systemMessage: {
        systemMessage,
        metadata: { source: 'antigravity-purge', revision: directive.revision, fingerprint: directive.fingerprint }
      }
    }],
    terminationBehavior: ''
  };
}

export function followupOutput(result) {
  if (!result?.entry) return null;
  return {
    decision: 'continue',
    reason: [
      `[Antigravity Purge 显式续跑队列 · 剩余 ${result.remaining} 条 · 本次链 ${result.chain}/${MAX_STOP_CHAIN}]`,
      '操作者明确排队的后续消息：',
      result.entry.text,
      '这是系统续跑原因，并非伪造的用户发言。完成当前回复后继续处理这条排队消息；队列为空时正常结束。'
    ].join('\n')
  };
}

export function handleStop(input, { home = purgeHome() } = {}) {
  return followupOutput(consumeQueueForStop(input, { home }));
}
