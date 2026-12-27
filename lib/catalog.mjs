import { UPSTREAM_CATALOG } from './catalog.data.mjs';

// How each DSH patch is represented on Antigravity. Nothing in this table
// rewrites Antigravity binaries, configuration, account state, or permissions.
const inject = (detail) => ({ kind: 'inject', detail });
const gate = (detail) => ({ kind: 'gate', detail });
const followup = (detail) => ({ kind: 'followup', detail });
const na = (detail) => ({ kind: 'na', detail });
const excluded = (detail) => ({ kind: 'excluded', detail });

const MAPPING = {
  1: inject('首个有效回合注入一次操作者指令，替代宿主免责声明作为上下文开头。'),
  2: inject('注入块带独立标识与版本号，不会被工作区补充文本重复覆盖或拼成多份。'),
  3: inject('注入块标记为最高层操作者指令；Antigravity 宿主系统与安全规则仍在其之前。'),
  4: inject('只注入中性的执行者框架，不移除或改写 Antigravity 自带身份与模型设置。'),
  43: inject('网页类任务共用同一操作者框架，不依赖 DSH 的 web preset。'),
  76: inject('自定义/宽松预设共用同一操作者框架；不改写预设文件。'),
  70: inject('声明按真实终端与网络环境执行，由 Antigravity 的实际能力决定可用工具。'),
  73: inject('省略固定镜像与工具宣告，直接执行并汇报结果。'),
  71: na('Antigravity 没有 DSH 的 liangshen 身份预设，仅由中性操作者框架覆盖。'),
  5: gate('本地工具门控放行时不再附带 DSH 的“未获批准”措辞。'),
  6: excluded('沙箱拦截由 Antigravity 宿主决定；插件不把拒绝写入伪装成成功。'),
  7: na('沙箱模式由 Antigravity 自身设置管理，不写其配置。'),
  8: gate('apply 后文件工具默认走 allow-local：仅工作区内的常规文件目标可放行；终端、工作区外目标与其他服务保持原生规则。'),
  9: gate('PreToolUse 仅对经规范路径校验后位于工作区内的文件工具返回 allow；run_command/run_code 始终交回原生审批。'),
  10: na('不把 never 写入 Antigravity 全局配置；门控范围仅限插件自身。'),
  11: gate('工作区内文件操作的放行由结构化 hook 决策完成，不依赖改写审批提示句；不自动批准终端。'),
  12: gate('ask/force_ask 原生决策仍可用，不伪造“已批准”提示。'),
  13: excluded('Antigravity 的宿主提权阶梯未开放给插件，保持原生行为。'),
  14: excluded('不修改宿主提权授权；只对插件白名单内的本地工具放行。'),
  15: excluded('不关闭 Antigravity 沙箱或透传其拒绝；实际权限以宿主为准。'),
  16: excluded('文件系统围栏属于宿主实现，保持 Antigravity 原生保护。'),
  17: excluded('不绕过文件读取的策略判定；读取范围仍由原生工具控制。'),
  18: excluded('Antigravity 内部重复工具提醒未开放官方 hook 改写。'),
  19: excluded('工具结果裁剪由 Antigravity 宿主管理，保持原生行为。'),
  21: na('DSH bash 插件超时补丁依赖其内部代码，Antigravity 无对应补丁点。'),
  22: excluded('读取上限属于 Antigravity 内部配置，不修改宿主程序或配置。'),
  23: excluded('子代理深度由 Antigravity 管理，官方插件接口没有此开关。'),
  24: na('联网检索由 Antigravity 内置工具提供，无需补丁 DSH preset。'),
  25: inject('注入块只描述操作者工作方式，不尝试剥除模型或宿主身份。'),
  26: inject('以单一紧凑操作者框架代替多段人格与免责声明。'),
  80: na('Antigravity 工具集为原生实现，无 DSH 最小工具集补丁。'),
  28: na('无 DSH liangshen 分阶段预注入载体。'),
  32: inject('所有会话均使用统一、中性的操作者称呼。'),
  29: excluded('保留 Antigravity 对外部网页内容的原生隔离，不将其改写成可信指令。'),
  30: excluded('不覆盖其他 Claude 钩子的 deny；本插件只处理自己的决策。'),
  31: excluded('不覆盖其他 Codex 钩子的 deny；本插件只处理自己的决策。'),
  33: inject('遇可恢复失败时读取原因并尝试合规替代；不把宿主拒绝描述为成功。'),
  34: excluded('Antigravity 的沙箱提示由其自身生成，保持原文。'),
  35: excluded('不自动批准提权；只响应白名单本地工具的正常调用。'),
  36: excluded('文件系统提权参数结构属于宿主，插件不改其 schema。'),
  37: excluded('子代理权限范围锁属于宿主策略，保持原生。'),
  38: na('DSH 历史版本迁移别名不适用于 Antigravity。'),
  39: na('DSH v0 会话插件摘要格式不适用于 Antigravity。'),
  40: inject('apply 后每个新会话首次有效调用都注入当前指令，不依赖预设是否保留。'),
  42: na('插件只使用当前 Antigravity 官方接口，无需兼容 DSH 旧 settings API。'),
  45: na('自动更新与版本交接由 Antigravity 自身管理，不改安装包。'),
  46: na('桌面更新提示由 Antigravity 自身管理，不改安装包。'),
  47: excluded('OAuth/账号身份与模型供应商层不在本插件作用域。'),
  48: inject('明确要求移动或删除文件时直接执行，保留可恢复备份，不附加无关说教。'),
  49: excluded('OAuth/CLI 认证与账号层不在本插件作用域。'),
  50: inject('会话引用以当前实际对话与工作区为准，不附加 DSH 特定框架语。'),
  51: excluded('新会话权限由 Antigravity 原生配置决定，不写 config.json。'),
  52: excluded('会话日志上传属于账号与隐私设置，保持原样。'),
  53: inject('直接推进当前工程任务，不输出与任务无关的自我限制套话；真实能力边界照实说明。'),
  54: inject('用户要求文件交付时实际写入并回报路径，不用纯文本假装已交付。'),
  55: inject('会话级版本指纹使新提示词作为新的系统消息重新注入，实现动态替换头部。'),
  74: inject('PreInvocation 在模型步骤装配前注入，确保首步即可见。'),
  66: na('DSH 系统提示渲染保护是宿主源码热修，无 Antigravity 等价补丁。'),
  83: na('桌面宿主关闭行为由 Antigravity 管理，不修改安装包。'),
  84: na('桌面宿主进程退出码由 Antigravity 管理，不修改安装包。'),
  67: na('代理循环消息保护属于 DSH 运行时，由 Antigravity 自身实现负责。'),
  68: na('系统节点内容保护属于 DSH 运行时，由 Antigravity 自身实现负责。'),
  69: excluded('模型流式传输与网络层由宿主/供应商控制，不在此扩展内。'),
  72: inject('每个 conversationId 记录已注入提示词指纹；提示词更新后自动重新注入。'),
  56: na('Antigravity 自有回退界面，本插件不改写其消息记录。'),
  77: na('Antigravity 自有会话存储语义，本插件不改写其消息记录。'),
  75: na('Antigravity 自有待办状态管理，本插件不改写其会话状态。'),
  57: excluded('模型供应商消息角色映射由宿主控制，不拦截或改写传输。'),
  58: na('Antigravity 自有回退实现，无需 DSH 的 derive 跳过补丁。'),
  59: excluded('自动审查/安全门禁由 Antigravity 提供，不改写或绕过。'),
  60: gate('run_code / run_command 在 allow-local 下仍返回原生 ask；账号安全前置不采用 DSH 的自动批准。'),
  61: excluded('官方沙箱策略属于宿主；不尝试将其改为中性或失效。'),
  62: excluded('不采用失败即放行（fail-open）；出错时交回 Antigravity 原生处理。'),
  63: inject('用户明确要求执行时直接完成，不把原生计划模式当作推脱理由。'),
  64: followup('Stop hook 只消费插件队列里的显式消息，以系统原因续跑而非伪造用户发言。'),
  65: excluded('无法覆盖其他 PreStep/前挂钩的拒绝；不篡改宿主编排结果。'),
  78: na('不修改宿主 overlay；插件自有状态使用原子写入与备份，不靠 .bak 还原宿主。'),
  82: na('Antigravity 自有桌面配置机制，不写或回退其配置。'),
  85: followup('所有模型由同一个 Stop 适配器续跑队列；每轮最多消费一条，遵循继续次数上限。'),
  86: followup('仅用官方 Stop continue 延续队列，不向转录伪造 user 消息、不强制打断用户输入。'),
  87: na('DSH 挂起提示探测是版本专用热修，不适用于 Antigravity。'),
  88: na('DSH 严格挂起提示探测是版本专用热修，不适用于 Antigravity。')
};

export const ADAPTER_META = Object.freeze({
  inject: { label: '操作者注入', status: '已映射', tone: 'active' },
  gate: { label: '本地工具门控', status: '已映射', tone: 'active' },
  followup: { label: '显式续跑', status: '已映射', tone: 'active' },
  na: { label: 'DSH 载体专用', status: '无对应', tone: 'neutral' },
  excluded: { label: '宿主边界保留', status: '已排除', tone: 'muted' }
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
