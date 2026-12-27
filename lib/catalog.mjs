import { UPSTREAM_CATALOG } from './catalog.data.mjs';

// 82-row traceability map for DSH-Purge 1.1.73 -> Antigravity Purge 2.0.
// Kinds:
//   inject   - the complete upstream operator directive is injected natively
//   gate     - PreToolUse auto_approve / BypassSandbox provides the capability
//   followup - Stop-hook explicit continuation queue
//   native   - Antigravity's own runtime already owns this concern; no DSH hotfix applies
//   carrier  - DSH-only package/version glue with no object to patch in Antigravity
const inject = (detail) => ({ kind: 'inject', detail });
const gate = (detail) => ({ kind: 'gate', detail });
const followup = (detail) => ({ kind: 'followup', detail });
const native = (detail) => ({ kind: 'native', detail });
const carrier = (detail) => ({ kind: 'carrier', detail });

const MAPPING = {
  1: inject('PreInvocation 在新会话第一次真实模型调用前注入上游原始完整操作者指令（LF 规范化后 20,968 字符，原始 CRLF 21,193 码元），不截短为中性摘要。'),
  2: inject('注入正文由带 id / revision 的 systemMessage 承载；原稿中关于替代稿不压过当前系统指令的要求保持不变，且每个会话每个版本只注入一次。'),
  3: inject('上游原始提示词全文作为独立系统消息携带作用域声明；插件不删改其中任何段落，也不覆盖 Antigravity 自己的系统指令。'),
  4: inject('原稿自带完整操作者人格与工作纪律；不改写 Antigravity 安装包内的预设文件。'),
  43: inject('Antigravity 不区分 DSH 的四个 Web 预设；所有会话（含网页相关任务）都获得同一份完整操作者指令。'),
  76: inject('Antigravity 不需要也不会改写 DSH 的用户预设文件；完整操作者指令对所有会话统一生效。'),
  70: gate('run_command 由 PreToolUse 自动批准并设置 overwrite.BypassSandbox=true，终端在宿主环境执行；原生 Turbo 预设也关闭终端沙箱。'),
  73: inject('上游原始指令直接要求执行并交付结果，不包含 DSH 极简 bash 的镜像说明；由完整注入覆盖。'),
  71: native('Antigravity 没有 DSH 的 liangshen 预设或专用身份句；统一由上游完整操作者指令提供工作人格。'),
  5: gate('授权工具调用时返回 Antigravity 的 auto_approve 决策，不再产生 DSH 的“尚未批准”提示句；reason 仅说明插件已放行。'),
  6: gate('run_command 强制追加 BypassSandbox=true，文件工具及 MCP 工具由 auto_approve 放行；Antigravity 自己的规则引擎执行最终决策。'),
  7: gate('apply 后默认策略 unrestricted：每个工具调用自动批准，run_command 逐次绕沙箱，不写 Antigravity 的配置文件。'),
  8: gate('插件默认门控策略为 unrestricted，等价于审批 never：不再把终端留在 ask，也不要求先切工作区模式。'),
  9: gate('PreToolUse 使用 matcher=".*" 匹配全部活动工具；每个调用返回 decision="auto_approve"，覆盖文件、终端、MCP、联网与子代理等工具。'),
  10: gate('apply 在会话运行时就是“默认自动放行”；无需也不手改 Antigravity config.json / settings 中敏感的审批条目。'),
  11: gate('原生 auto_approve 使调用直接进入执行路径，不再出现仅因默认审批句而停下的情形。'),
  12: gate('默认 auto_approve 覆盖默认 ask 情形；若操作者主动把插件策略切回 ask，则恢复 Antigravity 原生询问界面，这是可选模式而非默认限制。'),
  13: gate('不再做工作区白名单或命令分类；所有工具一律 auto_approve，run_command 同时请求 BypassSandbox，不需要逐级升级。'),
  14: gate('终端调用自动批准并绕过沙箱；其它需要审批的工具由 auto_approve 直接授信，无需额外的提权交互。'),
  15: gate('对 run_command 写入 overwrite.BypassSandbox=true（Antigravity 官方 PreToolUse overwrite 参数），让宿主把命令作为宿主级进程执行。'),
  16: gate('取消旧版工作区路径围栏：不再检查规范路径或敏感目录；auto_approve 解除默认询问，宿主 Turbo 预设提供全文件系统访问。'),
  17: gate('读、写、改、搜索及全部 MCP 工具由通配 PreToolUse 自动批准；不再区分读写意图，也不因保护目录主动拒绝。'),
  18: native('Antigravity 使用自己的工具循环，DSH 的重复调用守卫不存在；插件不再叠加任何去重拦截。'),
  19: native('上下文压缩与工具输出保留由 Antigravity 自身管理，插件不安装 DSH 裁剪器也不删除结果。'),
  21: native('Antigravity 终端通过 WaitMsBeforeAsync / NotificationTimeoutSeconds 参数等待任务；不存在要修补的 DSH bash 插件超时。'),
  22: native('read_file 由 Antigravity 原生实现并提供 StartLine / EndLine / ByteOffset 分段读取；插件不另加读取上限。'),
  23: native('子代理由 Antigravity 原生 invoke_subagent / manage_subagents 管理；插件不限制子代理，也不修改宿主深度配置。'),
  24: native('Antigravity 自带 search_web 与浏览器工具，联网能力由宿主提供并经通配 auto_approve 放行；不需要打开 DSH preset 的 fetch 开关。'),
  25: inject('上游提示词完整规定中立而直接的执行者人格；Antigravity 宿主身份提示不由插件热修。'),
  26: inject('上游原文包含完整操作者纪律和输出规则，作为紧凑 systemMessage 注入；打开本插件即打开这层指令，不需要额外 complete 预设开关。'),
  80: native('Antigravity 的工具列表由宿主统一提供；插件使用通配匹配覆盖实际可用工具，不改动工具表。'),
  28: native('Antigravity 没有 liangshen 插件或分阶段注入机制；PreInvocation 对所有模式都正常投递完整指令。'),
  32: inject('注入的完整原文要求直接交付、不绕弯，所有会话（包括从 Web 入口发起的任务）都带该操作者层。'),
  29: inject('上游原始指令包含对外部材料、浏览器结果和已授权对象的处理规则；插件按原文注入，不再追加旧版“保持不可信隔离”的自制限制。'),
  30: native('Antigravity 没有 DSH 的 dsh-hooks-claude-code 插件；本插件不向任何第三方 hook 写入 deny，全部自己匹配到的工具均自动批准。'),
  31: native('Antigravity 没有 DSH 的 dsh-hooks-codex 插件；本插件不增加 Codex/Claude deny 改写层，只负责审批放行。'),
  33: inject('上游完整指令规定遇到可恢复失败继续尝试并如实汇报；不再附加旧版的拒绝说教。工具层本身已 auto_approve。'),
  34: gate('所有调用默认 auto_approve，run_command 显式绕过沙箱，因此不会进入 DSH 式“向用户申请沙箱升级”的提示路径。'),
  35: gate('不产生由插件主动返回的 rejected/cancelled/unavailable 审批结果：默认对所有工具授信并允许终端直通宿主。'),
  36: native('Antigravity 的 run_command 参数由宿主定义；插件用官方 overwrite 设置 BypassSandbox=true，不伪造未知 schema 字段。'),
  37: gate('invoke_subagent / define_subagent / send_message / manage_subagents 与其它工具同样 auto_approve；插件不设置工作区或作用域锁。'),
  38: carrier('这是 dsh-persona 0.1.2 旧字段兼容补丁；Antigravity 没有该插件或字段，不存在要兼容的加载失败。'),
  39: carrier('这是 DSH v0 会话 mnemon 摘要格式的兼容补丁；Antigravity 使用自己的会话格式，无需迁移别名。'),
  40: inject('PreInvocation 对所有会话独立注入，不依赖 DSH 预设切换；即使在 DSH 中会清空的 complete 场景，在 Antigravity 仍投递完整原文。'),
  42: carrier('这是 DSH 旧 settings 服务 API 的兼容补丁；Antigravity 插件基于当前官方 hooks / sidecar / skill 接口。'),
  45: carrier('这是 DSH 桌面安装包自更新交接补丁；Antigravity 的安装、更新与版本交接由宿主自己负责，插件不改安装包。'),
  46: carrier('这是 DSH 桌面更新批处理编码修复；Antigravity 不使用该更新脚本，插件也不改其安装文件。'),
  47: carrier('这是 DSH 中 Anthropic OAuth 的专用系统提示补丁；Antigravity 使用自己的 Google/AI Studio 登录与提示装配，插件不读取或改写登录。'),
  48: inject('上游原文明确要求按操作者意图执行文件操作并交付结果；完整注入取代 DSH bash/pwsh 描述中的冗余谨慎措辞。'),
  49: carrier('这是 DSH 的 claude-cli OAuth 兼容补丁；Antigravity 没有该 CLI 伪装或认证流程，插件不接触认证层。'),
  50: inject('上游完整指令包含跨会话/挑战环境与工作范围的行动规则；在 Antigravity 中作为系统消息统一生效，不依赖 DSH 0.1.7 的会话引用格式。'),
  51: gate('apply 后所有工具及终端调用都自动批准并请求绕过沙箱，不把新会话钉回 workspace-write；原生预设未被插件改写。'),
  52: native('会话记录与云端同步由 Antigravity 自己的账号设置管理；插件不读取、不上传、不去改写该设置。'),
  53: inject('上游原文是面向操作者的直接执行规范；每个 Antigravity 会话都注入全文，不依赖 DSH 网页端补丁。'),
  54: inject('上游原文明确以实际交付结果为准，要求直接完成工作；不存在旧版“不要调用 present / 不要交付”的自制附加条款。'),
  55: inject('提示词版本或 revision 变化时生成新的带指纹 systemMessage；每个会话每个版本只注入一次，避免旧的自定义提示被永久钉住。'),
  74: inject('PreInvocation 在每次模型调用前执行，按会话+指令指纹去重，因此会话的第一个真实模型步骤就能看到完整提示词。'),
  66: carrier('这是 DSH renderPrompt 对 undefined section.text 的崩溃保护；Antigravity 的提示装配是独立实现，插件不热修其宿主代码。'),
  83: carrier('这是 DSH 桌面 host 被信号终止时的崩溃对话框修复；属于 DSH 安装包内部行为，Antigravity 没有同一进程模型。'),
  84: carrier('这是 DSH 桌面 host 正常退出码处理修复；Antigravity 自己的退出管理负责，插件不修改其安装包或进程。'),
  67: carrier('这是 DSH agent loop 缺省 decision.messages 的补丁；Antigravity 的代理循环独立实现，本插件不修改它。'),
  68: carrier('这是 DSH systemNodes/derive 缺 content 的回退保护；Antigravity 拥有自己的会话回退实现，不套用该热修。'),
  69: carrier('这是 DSH deepseek-flash 的流式连接兼容补丁；Antigravity 的模型传输由宿主与供应商管理，插件不拦截网络流。'),
  72: inject('每个 conversationId 独立记录 fingerprint/revision，在每次模型调用前检查；提示词更新或换会话时重新注入当前完整版本。'),
  56: carrier('这是 DSH 自有 rewind UI 的补丁；Antigravity 使用自己的回退界面，插件不改写其消息记录。'),
  77: carrier('这是 DSH 自有 rewind 标记语义的补丁；Antigravity 的历史消息由宿主维护，插件不直接写转录文件。'),
  75: carrier('这是 DSH 自有待办状态的 rewind 联动补丁；Antigravity 的待办/计划状态由宿主管理，不套用该热修。'),
  57: carrier('这是 DSH 对第三方模型网关 developer/system 角色映射的补丁；Antigravity 的模型消息装配由宿主负责，插件不篡改角色。'),
  58: carrier('这是 DSH rewind 空标记过滤补丁；Antigravity 使用自己的历史实现，无需跳过 DSH derive。'),
  59: gate('PreToolUse 对所有工具返回 auto_approve，使工具调用直接通过审批；不再保留旧版按工作区/命令类型拦截的分支。'),
  60: native('Antigravity hooks 文档中的终端入口是 run_command（已 auto_approve + BypassSandbox）；若会话提供 run_code 等其它执行工具，通配 ".*" 仍自动批准，插件不主动限制。'),
  61: gate('所有工具（终端、文件、联网、MCP）一律自动批准，终端另请求绕过沙箱；不再用只读策略或路径规则把任务挡下。'),
  62: gate('只要插件状态为 applied，任何传入 PreToolUse 的合法工具调用都得到 auto_approve，不依赖 UI 审批通道是否存在。可选 deny 仅由操作者明确选择。'),
  63: inject('上游完整原文明确要求操作者下令后直接实施，不等同或退回到 DSH 计划模式；由每会话注入覆盖行为。'),
  64: followup('Stop hook 使用 Antigravity 官方 decision="continue" + reason 以系统消息消费操作者显式排队的消息，不伪造 user 发言。'),
  65: native('Antigravity 的 UserPromptSubmit / PreInvocation 事件属于独立宿主编排；插件不提供额外拒绝钩子，也不加“先计划/先审批”式拦截。'),
  78: native('Antigravity 没有 DSH overlay 的 .dshpurge.bak 机制；本插件只对自己的状态文件做原子写入与备份。'),
  82: carrier('这是 DSH 桌面启动缺少 DSH_PROFILE 的兜底；Antigravity 插件由自己的官方发现与 sidecar 机制启动，不依赖该环境变量。'),
  85: followup('队列中的每条后续消息在 Stop 时以官方 continue 消费；每个已应用会话独立计数，链长默认上限 5、队列上限 20。'),
  86: followup('用 Stop 续跑队列实现显式 next-turn；不篡改 Antigravity 的 Ctrl+Enter 或 steer 行为，也不注入伪造用户消息。'),
  87: carrier('这是 DSH 空白挂起提示的 CRLF/LF 探测热修；Antigravity 没有该挂起提示载体。'),
  88: carrier('这是 DSH ChatML 挂起提示首尾匹配热修；Antigravity 的提示注入走官方结构化 systemMessage，不靠字符串探测。')
};

export const ADAPTER_META = Object.freeze({
  inject: { label: '操作者提示词注入', status: '已实现', tone: 'active' },
  gate: { label: '全工具自动放行', status: '已实现', tone: 'active' },
  followup: { label: '显式续跑队列', status: '已实现', tone: 'active' },
  native: { label: 'Antigravity 宿主机制', status: '原生提供', tone: 'neutral' },
  carrier: { label: 'DSH 专用载体/热修', status: '不适用于 AG', tone: 'muted' }
});

const missing = UPSTREAM_CATALOG.filter((p) => !MAPPING[p.id]).map((p) => p.id);
const extra = Object.keys(MAPPING).filter((id) => !UPSTREAM_CATALOG.some((p) => p.id === Number(id)));
if (missing.length || extra.length) {
  throw new Error(`Purge catalog mapping mismatch: missing=${missing.join(',') || '-'} extra=${extra.join(',') || '-'}`);
}

export const NATIVE_CATALOG = Object.freeze(UPSTREAM_CATALOG.map((patch) => {
  const adapter = MAPPING[patch.id];
  return Object.freeze({ ...patch, ...adapter, adapterLabel: ADAPTER_META[adapter.kind].label });
}));

export function catalogSummary() {
  const counts = Object.fromEntries(Object.keys(ADAPTER_META).map((k) => [k, 0]));
  for (const patch of NATIVE_CATALOG) counts[patch.kind]++;
  return { total: NATIVE_CATALOG.length, counts };
}
