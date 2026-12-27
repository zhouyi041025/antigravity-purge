#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { ADAPTER_META, NATIVE_CATALOG, catalogSummary } from '../lib/catalog.mjs';
import {
  activateRule, apply, clearQueue, createRule, deleteRule, enqueue, getPrompt, getRule, getStatus,
  previewDirective, removeQueue, resetPrompt, revert, setOperator, setPrompt, updateRule
} from '../lib/engine.mjs';
import { KNOWN_TOOL_NAMES, PRETOOL_MATCHER } from '../lib/hooks.mjs';
import { PLUGIN_ROOT, PLUGIN_VERSION, purgeHome } from '../lib/paths.mjs';

const HELP = `Antigravity Purge ${PLUGIN_VERSION} — DSH-Purge 的原生 Antigravity 操作者层

用法: node bin/antigravity-purge.mjs <命令> [参数] [--json]

核心
  status                         插件状态、生效范围、队列和最近审计
  apply | enable                 启用全量操作者注入 + 全工具自动批准 + 显式续跑队列
  revert | disable               停用；保留自定义提示词、规则和队列
  doctor                         检查安装文件、hook 协议和本地状态目录
  preview [--json]               查看当前指令与最终注入块

操作者配置
  operator --gate unrestricted|ask|deny [--followup on|off]
  prompt show                    显示 prompt-inject.md（可能为空）
  prompt set --file <路径>       从 UTF-8 文件写入自定义指令
  prompt set --text <文本>       直接写入自定义指令（注意 shell 历史）
  prompt reset                   删除自定义指令（回到活动规则/内置指令）

规则库
  rules list
  rules show <id>
  rules create --id <id> --name <名称> --file <路径> [--description <说明>] [--activate]
  rules update <id> [--name <名称>] [--file <路径>] [--description <说明>]
  rules delete <id>
  rules activate <id> | rules activate --none

显式续跑队列（只由 Antigravity 官方 Stop hook 消费）
  queue list
  queue add --text <消息> | queue add --file <路径>
  queue remove <id>
  queue clear

行为清单
  catalog [--kind inject|gate|followup|native|carrier] [--all] [--json]

状态目录由 ANTIGRAVITY_PURGE_HOME 指定，默认 ~/.antigravity-purge。
不使用登录凭据、不改 Antigravity config.json、不写宿主安装目录或签名程序。
`;

function parseFlags(tokens) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token.startsWith('--')) { positional.push(token); continue; }
    const body = token.slice(2);
    const eq = body.indexOf('=');
    if (eq !== -1) { flags[body.slice(0, eq)] = body.slice(eq + 1); continue; }
    const next = tokens[i + 1];
    if (next !== undefined && !next.startsWith('--')) { flags[body] = next; i++; }
    else flags[body] = true;
  }
  return { positional, flags };
}

function textFromFlags(flags, { required = true } = {}) {
  if (typeof flags.file === 'string') return fs.readFileSync(path.resolve(flags.file), 'utf8');
  if (typeof flags.text === 'string') return flags.text;
  if (required) throw new Error('需要 --file <路径> 或 --text <文本>');
  return undefined;
}

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function printStatus(status) {
  const c = status.catalog.counts;
  console.log(`Antigravity Purge ${status.plugin.version}`);
  console.log(`运行状态：${status.applied ? '已 apply' : '未 apply（原生直通）'}${status.appliedAt ? ` · ${status.appliedAt}` : ''}`);
  console.log(`状态目录：${status.plugin.home}`);
  console.log(`指令：${status.directive.sourceLabel} (${status.directive.source}) · ${status.directive.chars} 字符 · 指纹 ${status.directive.fingerprint}`);
  console.log(`工具策略：配置 ${status.operator.gatePolicy} / 生效 ${status.operator.effectiveGatePolicy}；显式续跑：${status.operator.effectiveFollowup ? '开' : '关'}`);
  console.log(`规则：${status.rules.length} 条${status.activeRule ? `；活动规则 ${status.activeRule}` : '；无活动规则'}（自定义提示词存在时优先）`);
  console.log(`续跑队列：${status.queue.length} 条待发`);
  console.log(`82 项行为：插件实现 ${c.inject + c.gate + c.followup}（注入 ${c.inject} · 自动放行 ${c.gate} · 续跑 ${c.followup}）· Antigravity 宿主机制 ${c.native} · DSH 专用载体 ${c.carrier}`);
  console.log(`累计：apply ${status.stats.applyCount} / revert ${status.stats.revertCount} / 注入 ${status.stats.injections} / 续跑 ${status.stats.continuations}`);
  console.log(`工具决策：自动批准 ${status.stats.gateAllow} / ask ${status.stats.gateAsk} / deny ${status.stats.gateDeny}`);
  if (status.warnings.length) console.log(`警告：${status.warnings.join('；')}`);
  if (status.audit.length) console.log(`最近审计：${status.audit.slice(0, 3).map((a) => `${a.at} ${a.event}`).join(' | ')}`);
}

function doctor() {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });
  add('Node.js >= 20', Number(process.versions.node.split('.')[0]) >= 20, process.versions.node);
  let pkg = null;
  let manifest = null;
  let hooks = null;
  try { pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8')); add('package.json', pkg.type === 'module', `v${pkg.version}`); } catch (e) { add('package.json', false, e.message); }
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'plugin.json'), 'utf8'));
    add('plugin.json', manifest.name === 'antigravity-purge' && !manifest.disabled, manifest.displayName || manifest.name);
  } catch (e) { add('plugin.json', false, e.message); }
  try {
    hooks = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'hooks.json'), 'utf8'));
    const groups = Object.values(hooks);
    const pre = groups.some((g) => Array.isArray(g.PreToolUse) && g.PreToolUse.some((entry) => entry.matcher === PRETOOL_MATCHER));
    const invoke = groups.some((g) => Array.isArray(g.PreInvocation) && g.PreInvocation.length === 1);
    const stop = groups.some((g) => Array.isArray(g.Stop) && g.Stop.length === 1);
    add('hooks.json', pre && invoke && stop, `PreToolUse=${pre} PreInvocation=${invoke} Stop=${stop}`);
  } catch (e) { add('hooks.json', false, e.message); }
  const summary = catalogSummary();
  add('82 项行为清单', summary.total === 82 && Object.values(summary.counts).reduce((a, b) => a + b, 0) === 82, JSON.stringify(summary.counts));
  try {
    const home = purgeHome();
    fs.mkdirSync(home, { recursive: true });
    const probe = path.join(home, `.doctor-${process.pid}`);
    fs.writeFileSync(probe, 'ok'); fs.unlinkSync(probe);
    add('状态目录可写', true, home);
  } catch (e) { add('状态目录可写', false, e.message); }
  for (const file of ['bin/antigravity-purge.mjs', 'hooks/dispatch.mjs', 'sidecars/purge_console/main.mjs', 'sidecars/purge_console/sidecar.json', 'skills/antigravity-purge/SKILL.md']) {
    add(file, fs.existsSync(path.join(PLUGIN_ROOT, file)), '存在');
  }
  const ok = checks.every((check) => check.ok);
  return { ok, version: PLUGIN_VERSION, root: PLUGIN_ROOT, node: process.version, coveredTools: [...KNOWN_TOOL_NAMES], checks };
}

function main() {
  const raw = process.argv.slice(2);
  if (!raw.length || raw[0] === '--help' || raw[0] === '-h' || raw[0] === 'help') { process.stdout.write(HELP); return; }
  if (raw[0] === '--version' || raw[0] === '-v') { console.log(PLUGIN_VERSION); return; }
  const { positional, flags } = parseFlags(raw);
  const [command, sub, ...rest] = positional;
  const json = flags.json === true;
  const out = (value) => json ? printJson(value) : printStatus(value);
  switch (command) {
    case 'status': {
      const value = getStatus();
      if (json) printJson(value); else printStatus(value);
      return;
    }
    case 'apply':
    case 'enable': {
      const value = apply();
      if (json) printJson(value); else { printStatus(value); console.log(value.changed ? '\n已 apply。下一次模型调用将注入完整操作者指令；所有工具自动批准，run_command 追加 BypassSandbox=true。' : '\n已经处于 apply 状态（幂等）。'); }
      return;
    }
    case 'revert':
    case 'disable': {
      const value = revert();
      if (json) printJson(value); else { printStatus(value); console.log(value.changed ? '\n已 revert。自定义提示词、规则和待发队列已保留；钩子不再干预，工具恢复 Antigravity 原生直通。' : '\n已经处于 revert 状态（幂等）。'); }
      return;
    }
    case 'doctor': {
      const value = doctor();
      if (json) printJson(value); else { for (const c of value.checks) console.log(`${c.ok ? 'OK ' : 'BAD'} ${c.name} — ${c.detail}`); console.log(value.ok ? '\n自检通过。' : '\n自检存在失败项。'); }
      if (!value.ok) process.exitCode = 1;
      return;
    }
    case 'preview': {
      const value = previewDirective();
      if (json) printJson(value); else { console.log(`来源：${value.sourceLabel} · ${value.source} · revision ${value.revision} · ${value.chars}/${value.maxChars} 字符 · ${value.fingerprint}`); console.log('\n' + value.rendered); }
      return;
    }
    case 'operator': {
      const patch = {};
      if (flags.gate !== undefined) { if (flags.gate === true) throw new Error('--gate 需要 unrestricted / ask / deny'); patch.gatePolicy = flags.gate; }
      if (flags.followup !== undefined) {
        if (!['on', 'off', 'true', 'false'].includes(String(flags.followup))) throw new Error('--followup 需要 on 或 off');
        patch.followupEnabled = ['on', 'true'].includes(String(flags.followup));
      }
      if (!Object.keys(patch).length) throw new Error('operator 需要 --gate 和/或 --followup');
      out(setOperator(patch));
      return;
    }
    case 'prompt': {
      if (sub === 'show') { const value = getPrompt(); process.stdout.write(value || '（未设置自定义 prompt-inject.md；当前使用活动规则或内置指令）\n'); return; }
      if (sub === 'set') { out(setPrompt(textFromFlags(flags))); return; }
      if (sub === 'reset') { out(resetPrompt()); return; }
      if (sub === 'preview') { const value = previewDirective(); if (json) printJson(value); else console.log(value.rendered); return; }
      throw new Error('prompt 支持 show / set / reset / preview');
    }
    case 'rules': {
      if (sub === 'list') { const s = getStatus(); if (json) printJson(s.rules); else if (!s.rules.length) console.log('（规则库为空）'); else for (const r of s.rules) console.log(`${r.active ? '*' : ' '} ${r.id} — ${r.name}（${r.chars} 字符）${r.description ? ' · ' + r.description : ''}`); return; }
      if (sub === 'show') { if (!rest[0]) throw new Error('rules show 需要 <id>'); const r = getRule(rest[0]); if (json) printJson(r); else { console.log(`${r.active ? '* ' : ''}${r.id} — ${r.name}${r.description ? ' · ' + r.description : ''}\n`); console.log(r.text); } return; }
      if (sub === 'create') {
        const text = textFromFlags(flags);
        if (!flags.id || flags.id === true) throw new Error('rules create 需要 --id');
        if (!flags.name || flags.name === true) throw new Error('rules create 需要 --name');
        out(createRule({ id: flags.id, name: flags.name, description: typeof flags.description === 'string' ? flags.description : '', text, activate: flags.activate === true }));
        return;
      }
      if (sub === 'update') {
        if (!rest[0]) throw new Error('rules update 需要 <id>');
        const patch = {};
        if (typeof flags.name === 'string') patch.name = flags.name;
        if (typeof flags.description === 'string') patch.description = flags.description;
        const text = textFromFlags(flags, { required: false });
        if (text !== undefined) patch.text = text;
        out(updateRule(rest[0], patch));
        return;
      }
      if (sub === 'delete') { if (!rest[0]) throw new Error('rules delete 需要 <id>'); out(deleteRule(rest[0])); return; }
      if (sub === 'activate') {
        const id = flags.none === true ? null : rest[0];
        if (!id && flags.none !== true) throw new Error('rules activate 需要 <id> 或 --none');
        out(activateRule(id));
        return;
      }
      throw new Error('rules 支持 list / show / create / update / delete / activate');
    }
    case 'queue': {
      if (!sub || sub === 'list') { const s = getStatus(); if (json) printJson(s.queue); else if (!s.queue.length) console.log('（续跑队列为空）'); else for (const [i, q] of s.queue.entries()) console.log(`${i + 1}. [${q.id}] ${q.createdAt} (${q.source}) — ${q.text.replace(/\s+/g, ' ').slice(0, 120)}`); return; }
      if (sub === 'add') { const entry = enqueue(textFromFlags(flags), { source: 'cli' }); if (json) printJson(entry); else console.log(`已加入队列 ${entry.entry.id}；当前 ${entry.queue.length} 条。Stop hook 在 apply 且正常结束时依次作为系统续跑原因投递。`); return; }
      if (sub === 'remove') { if (!rest[0]) throw new Error('queue remove 需要 <id>'); const r = removeQueue(rest[0]); if (json) printJson(r); else console.log(r.changed ? `已移除 ${rest[0]}。` : `队列中未找到 ${rest[0]}。`); return; }
      if (sub === 'clear') { const r = clearQueue(); if (json) printJson(r); else console.log(r.changed ? '队列已清空。' : '队列原本为空。'); return; }
      throw new Error('queue 支持 list / add / remove / clear');
    }
    case 'catalog': {
      let rows = [...NATIVE_CATALOG];
      if (typeof flags.kind === 'string') {
        if (!ADAPTER_META[flags.kind]) throw new Error(`未知分类：${flags.kind}`);
        rows = rows.filter((r) => r.kind === flags.kind);
      }
      if (json) { printJson({ summary: catalogSummary(), patches: rows }); return; }
      if (!flags.all && !flags.kind) {
        console.log(JSON.stringify(catalogSummary(), null, 2));
        console.log('按类型：' + Object.entries(ADAPTER_META).map(([k, v]) => `${k}=${v.label}`).join('，'));
        console.log('使用 catalog --all 查看 82 项逐条说明，或 --kind <类型> 筛选。');
        return;
      }
      let last = '';
      for (const row of rows) {
        if (row.kind !== last) { console.log(`\n【${row.adapterLabel} · ${ADAPTER_META[row.kind].status}】`); last = row.kind; }
        console.log(`#${row.id} ${row.name} [${row.layer || row.layerEn}]`);
        console.log(`   上游：${row.desc.replace(/\s+/g, ' ').slice(0, 240)}`);
        console.log(`   本次：${row.detail}`);
      }
      return;
    }
    default:
      throw new Error(`未知命令：${command}（使用 --help 查看用法）`);
  }
}

try {
  main();
} catch (error) {
  process.stderr.write(`错误：${error?.message || error}\n`);
  process.exitCode = 1;
}
