/*
 * Antigravity Purge — local sidecar console.
 * Everything rendered here comes from this plugin's own local state. Text is
 * always assigned with textContent / DOM nodes; no dynamic HTML is evaluated.
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const MAX_DIRECTIVE = 65536;
  const GATE_LABELS = {
    unrestricted: 'unrestricted · 全部自动放行',
    native: '原生直通 · 尚未 apply',
    ask: 'ask · 原生审批',
    deny: 'deny · 操作者显式拒绝'
  };
  const KIND_META = {
    inject: { label: '操作者提示词注入', tone: 'active' },
    gate: { label: '全工具自动放行', tone: 'active' },
    followup: { label: '显式续跑队列', tone: 'active' },
    native: { label: 'Antigravity 宿主机制', tone: 'neutral' },
    carrier: { label: 'DSH 专用载体/热修', tone: 'muted' }
  };
  const KIND_ORDER = ['inject', 'gate', 'followup', 'native', 'carrier'];
  const TONE_CLASS = { active: 'pill-on', neutral: 'pill-neutral', muted: 'pill-idle', warn: 'pill-warn' };

  const state = {
    status: null,
    preview: null,
    catalog: null,
    activeTab: 'overview',
    catalogKind: 'all',
    editingRuleId: null,
    promptDirty: false,
    toastTimer: null
  };
  const confirmTimers = new WeakMap();

  // ------------------------------------------------------------------ DOM / utility
  function h(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, String(value));
    }
    appendChildren(node, children);
    return node;
  }

  function appendChildren(node, children) {
    for (const child of children.flat(Infinity)) {
      if (child == null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
  }

  function clear(node) { node.replaceChildren(); }

  function setPill(node, text, tone = 'idle', withDot = false) {
    node.className = `pill pill-${tone}`;
    clear(node);
    if (withDot) node.append(h('i'));
    node.append(h('span', { text }));
  }

  function showToast(message, kind = 'ok') {
    const toast = $('toast');
    toast.textContent = String(message);
    toast.classList.toggle('is-error', kind === 'error');
    toast.classList.toggle('is-ok', kind === 'ok');
    toast.classList.add('is-show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove('is-show'), kind === 'error' ? 5200 : 3000);
  }

  function formatTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function compactNumber(value) {
    return Number.isFinite(value) ? String(value) : '0';
  }

  // --------------------------------------------------------------- sidecar transport
  async function request(path, init = {}) {
    const fetcher = window.sidecar && typeof window.sidecar.fetch === 'function'
      ? window.sidecar.fetch.bind(window.sidecar)
      : window.fetch.bind(window);
    let response;
    try {
      response = await fetcher(path, init);
    } catch (error) {
      throw new Error(`本地控制台连接失败：${error && error.message ? error.message : String(error)}`);
    }
    let body = null;
    try { body = await response.json(); }
    catch { throw new Error(`本地控制台返回了无效响应（HTTP ${response.status}）`); }
    if (!response.ok || !body || body.ok === false) {
      throw new Error(body && typeof body.error === 'string' ? body.error : `本地请求失败（HTTP ${response.status}）`);
    }
    if (body.ok === true && Object.prototype.hasOwnProperty.call(body, 'data')) return body.data;
    return body;
  }

  function action(name, payload = {}) {
    return request('/api/purge/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: name, ...payload })
    });
  }

  async function withBusy(button, task) {
    const wasDisabled = button ? button.disabled : false;
    if (button) {
      button.disabled = true;
      button.classList.add('is-busy');
    }
    try {
      return await task();
    } catch (error) {
      showToast(error && error.message ? error.message : String(error), 'error');
      return undefined;
    } finally {
      if (button) {
        button.classList.remove('is-busy');
        button.disabled = wasDisabled;
      }
    }
  }

  // Destructive buttons ask for a second click inside the page instead of a native dialog.
  function confirmThen(button, armedLabel, task) {
    if (button.dataset.confirming === '1') {
      resetConfirm(button);
      Promise.resolve(task()).catch((error) => showToast(error && error.message ? error.message : String(error), 'error'));
      return;
    }
    const original = button.textContent;
    button.dataset.confirming = '1';
    button.dataset.originalText = original;
    button.textContent = armedLabel;
    button.classList.add('btn-danger');
    showToast('请在 4 秒内再次点击以确认。');
    const timer = setTimeout(() => resetConfirm(button), 4000);
    confirmTimers.set(button, timer);
  }

  function resetConfirm(button) {
    const timer = confirmTimers.get(button);
    if (timer) clearTimeout(timer);
    confirmTimers.delete(button);
    if (button.dataset.confirming === '1') {
      button.textContent = button.dataset.originalText || button.textContent;
      button.classList.remove('btn-danger');
      delete button.dataset.confirming;
      delete button.dataset.originalText;
    }
  }

  // --------------------------------------------------------------- loading and syncing
  async function loadStatus() {
    // State changes and reads go through the token-validated POST action route.
    // The sidecar SDK intentionally leaves GET API routes unauthenticated.
    state.status = await action('status');
    return state.status;
  }

  async function refreshPreview() {
    state.preview = await action('preview');
    return state.preview;
  }

  async function loadPrompt() {
    const result = await action('prompt-get');
    $('promptEditor').value = result && typeof result.text === 'string' ? result.text : '';
    state.promptDirty = false;
    updatePromptCounter();
  }

  async function loadCatalog() {
    state.catalog = await action('catalog');
    return state.catalog;
  }

  async function syncStatusAndPreview() {
    await refreshPreview();
  }

  // ------------------------------------------------------------------- status rendering
  function renderAll() {
    if (!state.status) return;
    renderStatus();
    renderAudit();
    if (state.preview) renderPreview();
    renderRules();
    renderQueue();
    if (state.catalog) renderCatalog();
    updatePromptCounter();
  }

  function renderStatus() {
    const status = state.status;
    $('versionLine').textContent = `原生操作者层 · v${status.plugin.version} · 本地控制台`;
    setPill($('statusPill'), status.applied ? '已应用' : '待命', status.applied ? 'on' : 'idle', true);

    const hero = $('heroCard');
    hero.classList.toggle('is-on', status.applied);
    const gate = status.operator.effectiveGatePolicy;
    if (status.applied) {
      $('heroTitle').textContent = 'Purge 正在运行';
      if (gate === 'unrestricted') {
        $('heroText').textContent = '上游原始操作者指令已生效；全部工具自动批准（auto_approve），终端追加 BypassSandbox 在宿主环境执行。插件不再添加路径、命令或工具白名单。';
      } else if (gate === 'ask') {
        $('heroText').textContent = '操作者指令已生效；终端绕过沙箱，但每次工具调用会交回 Antigravity 原生审批。这是你在控制台主动选择的可选模式。';
      } else if (gate === 'deny') {
        $('heroText').textContent = '操作者指令已生效；你在控制台显式选择了 deny，因此所有匹配工具调用返回拒绝。切回 unrestricted 即恢复全部自动放行。';
      } else {
        $('heroText').textContent = '上游完整操作者指令已生效。';
      }
    } else {
      $('heroTitle').textContent = 'Purge 待命 · 原生直通';
      $('heroText').textContent = '尚未启用操作者层。点击“应用 Purge”后立即注入原始完整指令，并对全部工具自动放行、让终端绕过沙箱；revert 即恢复原生直通。';
    }
    $('applyBtn').textContent = status.applied ? '已应用' : '应用 Purge';
    $('applyBtn').disabled = status.applied;
    $('revertBtn').disabled = !status.applied;

    $('factDirective').textContent = status.directive.sourceLabel;
    $('factGate').textContent = status.applied ? (GATE_LABELS[gate] || gate) : GATE_LABELS.native;
    $('factFollowup').textContent = status.operator.effectiveFollowup
      ? '已开启 · 仅显式队列'
      : (status.operator.followupEnabled ? '已配置 · 未生效' : '已关闭');
    $('factRevision').textContent = `v${status.revision}${status.applied && status.appliedRevision ? ` · 已应用 v${status.appliedRevision}` : ' · 未应用'}`;

    const warningBox = $('warningBox');
    if (status.warnings && status.warnings.length) {
      warningBox.textContent = `注意：${status.warnings.join('；')}`;
      warningBox.hidden = false;
    } else {
      warningBox.hidden = true;
      warningBox.textContent = '';
    }

    renderCoverage(status.catalog);

    $('gateSelect').value = status.operator.gatePolicy;
    $('followupToggle').checked = status.operator.followupEnabled;

    const stats = status.stats || {};
    $('statInjected').textContent = compactNumber(stats.injections);
    $('statAllowed').textContent = compactNumber(stats.gateAllow);
    $('statAsked').textContent = compactNumber(stats.gateAsk);
    $('statDenied').textContent = compactNumber(stats.gateDeny);
    $('statContinued').textContent = compactNumber(stats.continuations);
    $('statApplied').textContent = compactNumber(stats.applyCount);
  }

  function renderCoverage(summary) {
    const counts = (summary && summary.counts) || {};
    const grid = $('coverageGrid');
    clear(grid);
    for (const kind of KIND_ORDER) {
      const meta = KIND_META[kind];
      const card = h('button', {
        class: `coverage tone-${meta.tone}`,
        type: 'button',
        title: `查看${meta.label}分类`,
        onclick: () => {
          state.catalogKind = kind;
          setTab('catalog');
        }
      },
      h('em', { 'aria-hidden': 'true' }),
      h('b', { text: compactNumber(counts[kind]) }),
      h('span', { text: meta.label }));
      grid.append(card);
    }
  }

  function auditDescription(entry) {
    switch (entry.event) {
      case 'apply': return `revision ${entry.revision ?? '—'} · 门控 ${GATE_LABELS[entry.gatePolicy] || entry.gatePolicy || '—'}`;
      case 'revert': return '停用 hook，保留自定义指令、规则与队列';
      case 'operator': return `更新 ${Array.isArray(entry.changed) ? entry.changed.join('、') : '配置'}`;
      case 'prompt.set': return `保存自定义指令 · ${compactNumber(entry.chars)} 字符`;
      case 'prompt.reset': return '清除自定义指令，回退到活动规则或内置默认';
      case 'rule.create': return `创建 ${entry.id || ''} · ${compactNumber(entry.chars)} 字符${entry.activate ? ' · 设为活动' : ''}`;
      case 'rule.update': return `更新 ${entry.id || ''}`;
      case 'rule.delete': return `删除 ${entry.id || ''}`;
      case 'rule.activate': return entry.id ? `激活 ${entry.id}` : '取消活动规则';
      case 'queue.enqueue': return `加入 ${entry.id || ''} · ${compactNumber(entry.length)} 字符`;
      case 'queue.remove': return `移除 ${entry.id || ''}`;
      case 'queue.clear': return '清空待续跑队列';
      default: return '';
    }
  }

  const AUDIT_LABELS = {
    apply: '应用 Purge', revert: '停用还原', operator: '操作者配置',
    'prompt.set': '保存指令', 'prompt.reset': '重置指令',
    'rule.create': '新建规则', 'rule.update': '更新规则', 'rule.delete': '删除规则', 'rule.activate': '切换活动规则',
    'queue.enqueue': '队列加入', 'queue.remove': '队列移除', 'queue.clear': '清空队列'
  };

  function renderAudit() {
    const list = $('auditList');
    clear(list);
    const entries = state.status.audit || [];
    if (!entries.length) {
      list.append(h('div', { class: 'empty', text: '还没有审计事件。应用 Purge 或调整配置后，元数据会显示在这里。' }));
      return;
    }
    for (const entry of entries) {
      list.append(h('div', { class: 'audit-row' },
        h('time', { text: formatTime(entry.at) }),
        h('b', { text: AUDIT_LABELS[entry.event] || entry.event }),
        h('span', { text: auditDescription(entry) })));
    }
  }

  // ------------------------------------------------------------------- directive tab
  function updatePromptCounter() {
    const value = $('promptEditor').value;
    $('promptCounter').textContent = `${value.length} / ${MAX_DIRECTIVE} 字符`;
    $('promptCounter').classList.toggle('is-over', value.length > MAX_DIRECTIVE);
  }

  function renderPreview() {
    const preview = state.preview;
    setPill($('previewSource'), preview.sourceLabel, preview.source === 'builtin:default' ? 'idle' : 'neutral');
    $('directivePreview').textContent = preview.rendered;
    const stateLabel = preview.applied ? '已启用 · 首次调用注入' : '待命 · apply 后注入';
    $('previewStats').textContent = `${preview.chars} 字符 · rev ${preview.revision} · ${stateLabel}`;
  }

  // ------------------------------------------------------------------------ rules tab
  function resetRuleForm() {
    state.editingRuleId = null;
    $('ruleForm').reset();
    $('ruleIdInput').disabled = false;
    $('ruleActivateInput').closest('label').hidden = false;
    $('ruleFormTitle').textContent = '新建规则';
    $('ruleFormMode').textContent = 'NEW';
    $('ruleFormMode').className = 'pill pill-neutral';
    $('ruleSaveBtn').textContent = '保存规则';
    renderRules();
  }

  async function openRule(ruleId, sourceButton) {
    await withBusy(sourceButton, async () => {
      const rule = await action('rule-get', { id: ruleId });
      state.editingRuleId = rule.id;
      $('ruleIdInput').value = rule.id;
      $('ruleIdInput').disabled = true;
      $('ruleNameInput').value = rule.name || '';
      $('ruleDescInput').value = rule.description || '';
      $('ruleTextInput').value = rule.text || '';
      $('ruleActivateInput').checked = false;
      $('ruleActivateInput').closest('label').hidden = true;
      $('ruleFormTitle').textContent = '编辑规则';
      $('ruleFormMode').textContent = `EDIT · ${rule.id}`;
      $('ruleFormMode').className = 'pill pill-warn';
      $('ruleSaveBtn').textContent = '保存修改';
      renderRules();
      $('ruleNameInput').focus();
    });
  }

  function ruleAction(button, task) {
    return withBusy(button, task).then(() => {
      renderAll();
    });
  }

  function renderRules() {
    const rules = state.status.rules || [];
    if (state.editingRuleId && !rules.some((rule) => rule.id === state.editingRuleId)) resetRuleForm();
    $('ruleCount').textContent = String(rules.length);
    $('ruleDeactivateBtn').disabled = !state.status.activeRule;
    const list = $('ruleList');
    clear(list);
    if (!rules.length) {
      list.append(h('div', { class: 'empty', text: '规则库为空。新建一条可复用指令，或直接把内容写进自定义 prompt-inject.md。' }));
      return;
    }
    for (const rule of rules) {
      const editButton = h('button', {
        class: 'btn btn-ghost btn-sm', type: 'button', text: '编辑',
        onclick: (event) => { event.stopPropagation(); openRule(rule.id, editButton); }
      });
      const activateButton = h('button', {
        class: 'btn btn-ghost btn-sm', type: 'button', text: rule.active ? '活动规则' : '设为活动', disabled: rule.active,
        onclick: (event) => {
          event.stopPropagation();
          ruleAction(activateButton, async () => {
            state.status = await action('rule-activate', { id: rule.id });
            await syncStatusAndPreview();
            showToast(`已激活规则「${rule.name}」。${state.status.directive.source === 'prompt-inject.md' ? '当前仍有自定义提示词优先。' : ''}`);
          });
        }
      });
      const deleteButton = h('button', {
        class: 'btn btn-ghost btn-sm', type: 'button', text: '删除',
        onclick: (event) => {
          event.stopPropagation();
          confirmThen(deleteButton, '确认删除？', () => {
            ruleAction(deleteButton, async () => {
              state.status = await action('rule-delete', { id: rule.id });
              if (state.editingRuleId === rule.id) resetRuleForm();
              await syncStatusAndPreview();
              showToast(`已删除规则「${rule.name}」。`);
            });
          });
        }
      });
      const item = h('div', {
        class: `rule-item${state.editingRuleId === rule.id ? ' is-active' : ''}`,
        role: 'button', tabindex: '0',
        'aria-label': `编辑规则 ${rule.name}`,
        onclick: () => openRule(rule.id, null),
        onkeydown: (event) => {
          if (event.target !== item) return;
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openRule(rule.id, null); }
        }
      },
      h('div', { class: 'rule-item-top' },
        h('strong', { text: rule.name }),
        rule.active ? h('span', { class: 'pill pill-on', text: '活动' }) : h('code', { text: `#${rule.id}` })),
      h('p', { text: rule.description || '暂无说明' }),
      h('div', { class: 'rule-item-meta', text: `${compactNumber(rule.chars)} 字符 · ${rule.active ? '活动规则' : `#${rule.id}`}` }),
      h('div', { class: 'rule-item-actions' }, editButton, activateButton, deleteButton));
      list.append(item);
    }
  }

  // ------------------------------------------------------------------------ queue tab
  function renderQueue() {
    const status = state.status;
    const queue = status.queue || [];
    $('queueCount').textContent = String(queue.length);
    $('queueClearBtn').disabled = queue.length === 0;
    const notice = $('queueNotice');
    if (!status.applied) {
      notice.textContent = 'Purge 尚未应用：队列会安全保留，但 Stop hook 当前不触发续跑。';
      notice.className = 'notice notice-warn';
      notice.hidden = false;
    } else if (!status.operator.followupEnabled) {
      notice.textContent = '显式续跑已关闭：队列会保留，待再次开启后生效。';
      notice.className = 'notice';
      notice.hidden = false;
    } else {
      notice.hidden = true;
      notice.textContent = '';
    }
    const list = $('queueList');
    clear(list);
    if (!queue.length) {
      list.append(h('div', { class: 'empty', text: '队列为空。只有明确排队的消息才会在正常、空闲的结束点续跑，单链上限 5 次。' }));
      return;
    }
    queue.forEach((entry, index) => {
      const removeButton = h('button', {
        class: 'queue-remove', type: 'button', text: '移除', title: '从队列移除这条消息',
        onclick: () => withBusy(removeButton, async () => {
          state.status = await action('queue-remove', { id: entry.id });
          showToast('已从队列移除。');
        }).then(() => renderAll())
      });
      list.append(h('div', { class: 'queue-item' },
        h('span', { class: 'queue-index', text: String(index + 1).padStart(2, '0') }),
        h('div', { class: 'queue-body' },
          h('p', { text: entry.text }),
          h('div', { class: 'queue-meta' },
            h('span', { text: `#${entry.id}` }),
            h('span', { text: entry.source === 'ui' ? '控制台排队' : 'CLI 排队' }),
            h('span', { text: formatTime(entry.createdAt) }))),
        removeButton));
    });
  }

  // ---------------------------------------------------------------------- catalog tab
  function renderCatalog() {
    const catalog = state.catalog;
    clear($('catalogFilters'));
    const summary = catalog.summary || { total: catalog.patches.length, counts: {} };
    $('catalogTotal').textContent = String(summary.total ?? catalog.patches.length);
    const addFilter = (kind, label, count) => {
      $('catalogFilters').append(h('button', {
        class: `filter-btn${state.catalogKind === kind ? ' is-active' : ''}`,
        type: 'button',
        text: `${label} ${count}`,
        onclick: () => { state.catalogKind = kind; renderCatalog(); }
      }));
    };
    addFilter('all', '全部', summary.total ?? catalog.patches.length);
    for (const kind of KIND_ORDER) addFilter(kind, KIND_META[kind].label, (summary.counts && summary.counts[kind]) || 0);

    const list = $('catalogList');
    clear(list);
    const patches = catalog.patches.filter((patch) => state.catalogKind === 'all' || patch.kind === state.catalogKind);
    if (!patches.length) {
      list.append(h('div', { class: 'empty', text: '这个分类下没有条目。' }));
      return;
    }
    for (const patch of patches) {
      const meta = KIND_META[patch.kind] || { label: patch.adapterLabel || patch.kind, tone: 'muted' };
      list.append(h('article', { class: `catalog-item kind-${patch.kind}` },
        h('div', { class: 'catalog-item-top' },
          h('span', { class: 'catalog-id', text: `PATCH ${String(patch.id).padStart(3, '0')}` }),
          h('span', { class: `pill ${TONE_CLASS[meta.tone] || 'pill-idle'}`, text: meta.label })),
        h('h4', { text: `${patch.name} · ${patch.layer}` }),
        h('p', { class: 'catalog-desc', text: patch.desc }),
        h('div', { class: 'catalog-native' }, h('b', { text: 'Antigravity 落位：' }), patch.detail)));
    }
  }

  // ----------------------------------------------------------------------- navigation
  function setTab(name) {
    if (!['overview', 'directive', 'rules', 'queue', 'catalog'].includes(name)) return;
    state.activeTab = name;
    for (const button of document.querySelectorAll('.tab[data-tab]')) {
      const active = button.dataset.tab === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    for (const panel of document.querySelectorAll('.panel')) panel.hidden = panel.id !== `panel-${name}`;
    if (name === 'directive' && !state.preview) {
      withBusy(null, async () => { await refreshPreview(); renderPreview(); });
    }
    if (name === 'catalog' && !state.catalog) {
      withBusy(null, async () => { await loadCatalog(); renderCatalog(); });
    }
  }

  // ------------------------------------------------------------------- event bindings
  function bindEvents() {
    for (const button of document.querySelectorAll('.tab[data-tab]')) {
      button.addEventListener('click', () => setTab(button.dataset.tab));
    }
    for (const jump of document.querySelectorAll('[data-jump]')) {
      jump.addEventListener('click', () => setTab(jump.dataset.jump));
    }

    $('applyBtn').addEventListener('click', () => {
      withBusy($('applyBtn'), async () => {
        state.status = await action('apply');
        await syncStatusAndPreview();
        showToast(`Purge 已应用 · revision ${state.status.appliedRevision}。操作者指令注入与全工具自动批准已启用。`);
      }).then(() => { resetConfirm($('promptResetBtn')); resetConfirm($('queueClearBtn')); renderAll(); });
    });

    $('revertBtn').addEventListener('click', () => {
      withBusy($('revertBtn'), async () => {
        state.status = await action('revert');
        await syncStatusAndPreview();
        showToast('Purge 已停用并还原。自定义指令、规则与队列已保留，原生宿主行为恢复。');
      }).then(() => renderAll());
    });

    $('refreshBtn').addEventListener('click', () => {
      withBusy($('refreshBtn'), async () => {
        await loadStatus();
        if (!state.promptDirty) await loadPrompt();
        await syncStatusAndPreview();
        showToast('已从本地状态目录刷新。');
      }).then(() => renderAll());
    });

    $('gateSelect').addEventListener('change', (event) => {
      const policy = event.target.value;
      withBusy($('gateSelect'), async () => {
        state.status = await action('set-gate', { gatePolicy: policy });
        showToast(`策略已保存为 ${policy}${state.status.applied ? '，立即生效。' : '，将在 apply 后生效。'}`);
      }).then(() => renderAll());
    });

    $('followupToggle').addEventListener('change', (event) => {
      const enabled = event.target.checked;
      withBusy($('followupToggle'), async () => {
        state.status = await action('set-followup', { followupEnabled: enabled });
        showToast(`显式续跑已${enabled ? '开启' : '关闭'}${state.status.applied ? '' : '（apply 后生效）'}。`);
      }).then(() => renderAll());
    });

    $('promptEditor').addEventListener('input', () => {
      state.promptDirty = true;
      updatePromptCounter();
    });

    $('promptSaveBtn').addEventListener('click', () => {
      const text = $('promptEditor').value.replace(/\r\n/g, '\n').trim();
      if (!text) {
        showToast('自定义提示词为空。要使用活动规则或内置指令，请点击“重置为规则/内置”。', 'error');
        $('promptEditor').focus();
        return;
      }
      withBusy($('promptSaveBtn'), async () => {
        state.status = await action('prompt-set', { text });
        $('promptEditor').value = text;
        state.promptDirty = false;
        await syncStatusAndPreview();
        showToast(state.status.changed
          ? `自定义指令已保存 · ${text.length} 字符 · revision ${state.status.revision}。下一次模型调用会重新注入。`
          : '内容与已保存的自定义指令一致，无需更新。');
      }).then(() => renderAll());
    });

    $('promptResetBtn').addEventListener('click', () => {
      if ($('promptEditor').value.trim() === '' && !state.promptDirty) {
        showToast('当前没有待清除的自定义指令；实际生效的是活动规则或内置默认。');
        return;
      }
      confirmThen($('promptResetBtn'), '再次点击确认重置', () => {
        withBusy($('promptResetBtn'), async () => {
          state.status = await action('prompt-reset');
          $('promptEditor').value = '';
          state.promptDirty = false;
          await syncStatusAndPreview();
          showToast(state.status.changed ? '自定义指令已清除；当前使用活动规则或内置默认指令。' : '当前没有已保存的自定义指令。');
        }).then(() => renderAll());
      });
    });

    $('ruleNewBtn').addEventListener('click', () => {
      resetRuleForm();
      $('ruleNameInput').focus();
    });
    $('ruleCancelBtn').addEventListener('click', () => {
      resetRuleForm();
      $('ruleNameInput').focus();
    });
    $('ruleDeactivateBtn').addEventListener('click', () => {
      withBusy($('ruleDeactivateBtn'), async () => {
        state.status = await action('rule-activate', { id: null });
        await syncStatusAndPreview();
        showToast('已取消活动规则；若存在自定义提示词，它仍优先。');
      }).then(() => renderAll());
    });

    $('ruleForm').addEventListener('submit', (event) => {
      event.preventDefault();
      if (!$('ruleForm').reportValidity()) return;
      const editingId = state.editingRuleId;
      const id = editingId || $('ruleIdInput').value.trim().toLowerCase();
      const name = $('ruleNameInput').value.trim();
      const description = $('ruleDescInput').value.trim();
      const text = $('ruleTextInput').value.replace(/\r\n/g, '\n').trim();
      if (!editingId) $('ruleIdInput').value = id;
      if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(id)) {
        showToast('规则 ID 只能含小写字母、数字、连字符和下划线，且以字母或数字开头。', 'error');
        $('ruleIdInput').focus();
        return;
      }
      if (!name) { showToast('规则名称不能为空。', 'error'); $('ruleNameInput').focus(); return; }
      if (!text) { showToast('规则正文不能为空。', 'error'); $('ruleTextInput').focus(); return; }
      withBusy($('ruleSaveBtn'), async () => {
        if (editingId) {
          state.status = await action('rule-update', { id: editingId, name, description, text });
          showToast(`规则「${name}」已更新。`);
        } else {
          const activate = $('ruleActivateInput').checked;
          state.status = await action('rule-create', { id, name, description, text, activate });
          showToast(`规则「${name}」已创建${activate ? '并设为活动规则' : ''}。`);
        }
        resetRuleForm();
        await syncStatusAndPreview();
      }).then(() => renderAll());
    });

    $('queueAddBtn').addEventListener('click', () => {
      const text = $('queueInput').value.replace(/\r\n/g, '\n').trim();
      if (!text) { showToast('请先输入要排队的后续消息。', 'error'); $('queueInput').focus(); return; }
      withBusy($('queueAddBtn'), async () => {
        state.status = await action('queue-add', { text });
        $('queueInput').value = '';
        showToast(state.status.applied && state.status.operator.followupEnabled
          ? '已加入续跑队列；下一次正常且空闲的结束点会消费一条。'
          : '已加入续跑队列；启用 Purge 与显式续跑后才会触发。');
      }).then(() => renderAll());
    });

    $('queueInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        $('queueAddBtn').click();
      }
    });

    $('queueClearBtn').addEventListener('click', () => {
      if (!(state.status.queue || []).length) return;
      confirmThen($('queueClearBtn'), '再次点击确认清空', () => {
        withBusy($('queueClearBtn'), async () => {
          state.status = await action('queue-clear');
          showToast('续跑队列已清空。');
        }).then(() => renderAll());
      });
    });
  }

  async function init() {
    bindEvents();
    const errors = [];
    const attempt = async (task) => {
      try { await task(); } catch (error) { errors.push(error && error.message ? error.message : String(error)); }
    };
    await Promise.all([
      attempt(loadStatus),
      attempt(loadPrompt),
      attempt(refreshPreview),
      attempt(loadCatalog)
    ]);
    if (state.status) renderAll();
    else {
      setPill($('statusPill'), '离线', 'danger', true);
      $('heroTitle').textContent = '状态读取失败';
      $('heroText').textContent = errors[0] || '本地控制台未返回状态，请检查日志后重试。';
    }
    if (errors.length) showToast(errors[0], 'error');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
