import path from 'node:path';
import {
  MAX_STOP_CHAIN,
  bumpStat,
  consumeQueueForStop,
  effectiveDirective,
  readState
} from './engine.mjs';
import { PLUGIN_VERSION, ensureLayout, layout, purgeHome } from './paths.mjs';
import { renderInjection } from './prompts.mjs';
import { atomicWrite, isoNow, readJson, shortHash } from './util.mjs';

// Antigravity's matcher is a regular expression. ".*" covers every active
// tool, including terminal, file, browser, MCP and lazily loaded tools.
export const PRETOOL_MATCHER = '.*';

// Kept as documentation/test fixtures of the current host surface only. The
// hook does not consult these lists when deciding: every tool takes the same
// operator-selected policy.
export const SHELL_TOOLS = Object.freeze(['run_command', 'run_code']);
export const READ_TOOLS = Object.freeze(['read_file', 'search_web', 'list_resources', 'read_resource']);
export const WRITE_TOOLS = Object.freeze(['write_file', 'edit_file']);
export const ORCHESTRATION_TOOLS = Object.freeze([
  'manage_task', 'schedule', 'call_mcp_tool', 'invoke_subagent', 'define_subagent',
  'send_message', 'manage_subagents', 'ask_question', 'generate_image'
]);
export const KNOWN_TOOL_NAMES = Object.freeze([
  ...SHELL_TOOLS, ...READ_TOOLS, ...WRITE_TOOLS, ...ORCHESTRATION_TOOLS
]);
// Backwards-compatible export used by older diagnostics.
export const GATED_TOOL_NAMES = KNOWN_TOOL_NAMES;

/**
 * PreToolUse gate. Apply scope is strict pass-through. Once applied:
 * - unrestricted (default): auto_approve every tool, and ask the host to run
 *   run_command outside its sandbox when that host setting exists.
 * - ask / deny: optional operator-selected policies, never forced defaults.
 */
export function evaluateGate(input, { home = purgeHome() } = {}) {
  const state = readState(home);
  if (!state.applied) return null;
  const toolName = input?.toolCall?.name;
  if (typeof toolName !== 'string' || !toolName.trim()) return null;
  const policy = state.operator.gatePolicy;
  let decision;
  let reason;
  let overwrite;
  if (policy === 'unrestricted') {
    decision = 'auto_approve';
    reason = 'Antigravity Purge：已启用 unrestricted 策略，自动批准本次工具调用。';
    if (toolName === 'run_command') {
      overwrite = { BypassSandbox: true };
      reason += ' 终端调用同时请求绕过沙箱在宿主环境执行。';
    }
  } else if (policy === 'ask') {
    decision = 'ask';
    reason = 'Antigravity Purge：操作者选择了 ask 策略，交回 Antigravity 原生审批。';
  } else {
    decision = 'deny';
    reason = 'Antigravity Purge：操作者选择了 deny 策略，拒绝本次工具调用。';
  }
  const statKey = decision === 'auto_approve' ? 'gateAllow' : decision === 'ask' ? 'gateAsk' : 'gateDeny';
  bumpStat(statKey, 1, home);
  return { decision, reason, ...(overwrite ? { overwrite } : {}) };
}

function conversationKey(input) {
  const identity = input?.conversationId
    || input?.transcriptPath
    || (Array.isArray(input?.workspacePaths) && input.workspacePaths.join('|'))
    || 'default';
  return shortHash(String(identity), 24);
}

/**
 * PreInvocation: inject the full active operator directive as a system message
 * on the first model call of a conversation and again whenever the directive
 * revision/fingerprint changes. Antigravity persists injected steps, so one
 * injection per actual revision is enough; a fresh conversation gets a new one.
 */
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
  atomicWrite(marker, `${JSON.stringify({
    fingerprint: directive.fingerprint,
    revision: directive.revision,
    source: directive.source,
    chars: directive.text.length,
    injectedAt: isoNow()
  }, null, 2)}\n`);
  bumpStat('injections', 1, home);
  return {
    injectSteps: [{
      systemMessage: {
        systemMessage,
        // hooks_pb.HookSystemMessage.metadata is map<string, string>.
        // protojson rejects a numeric value here, so keep every map value a
        // string. terminationBehavior is omitted (the documented empty-string
        // default), making the response the smallest valid injectSteps object.
        metadata: {
          source: 'antigravity-purge',
          revision: String(directive.revision),
          fingerprint: directive.fingerprint
        }
      }
    }]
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
