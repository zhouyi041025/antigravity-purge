import {
  activateRule, apply, clearQueue, createRule, deleteRule, enqueue, getPrompt, getRule, getStatus,
  previewDirective, removeQueue, resetPrompt, revert, setOperator, setPrompt, updateRule
} from './engine.mjs';
import { NATIVE_CATALOG, catalogSummary } from './catalog.mjs';

/** Pure local dispatcher used by the sidecar. It never talks to the network. */
export function dispatchAction(action, payload = {}, { home } = {}) {
  const opts = home ? { home } : {};
  switch (action) {
    case 'status': return getStatus(opts);
    case 'preview': return previewDirective(opts.home);
    case 'apply': return apply(opts);
    case 'revert': return revert(opts);
    case 'set-gate': return setOperator({ gatePolicy: payload.gatePolicy }, opts);
    case 'set-followup': return setOperator({ followupEnabled: payload.followupEnabled === true }, opts);
    case 'prompt-get': return { text: getPrompt(opts) };
    case 'prompt-set': return setPrompt(payload.text, opts);
    case 'prompt-reset': return resetPrompt(opts);
    case 'rule-create': return createRule({
      id: payload.id, name: payload.name, description: payload.description || '',
      text: payload.text, activate: payload.activate === true
    }, opts);
    case 'rule-get': return getRule(payload.id, opts);
    case 'rule-update': {
      const patch = {};
      if (payload.name !== undefined) patch.name = payload.name;
      if (payload.description !== undefined) patch.description = payload.description;
      if (payload.text !== undefined) patch.text = payload.text;
      return updateRule(payload.id, patch, opts);
    }
    case 'rule-delete': return deleteRule(payload.id, opts);
    case 'rule-activate': return activateRule(payload.id ?? null, opts);
    case 'queue-add': return enqueue(payload.text, { ...opts, source: 'ui' });
    case 'queue-remove': return removeQueue(payload.id, opts);
    case 'queue-clear': return clearQueue(opts);
    case 'catalog': return { summary: catalogSummary(), patches: NATIVE_CATALOG };
    default: throw new Error(`未知操作：${action}`);
  }
}
