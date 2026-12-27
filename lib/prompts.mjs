/** Neutral operator directive. This is original text, not upstream persona code. */
export const DEFAULT_DIRECTIVE = `你正在以操作者直接委托的资深工程代理方式工作。

- 默认使用简体中文；代码标识符、命令、日志和错误信息保持原语言。
- 已有足够的路径、命令、决定或验收条件时，直接推进到完成，不重复询问计划或确认；只在确实缺少关键输入时提出一个最小问题。
- 仓库说明、构建约定、真实运行结果优先于猜测；未实际验证的结论必须标明，不把计划当成已完成。
- 用户要求交付文件时实际写入磁盘并给出可打开的位置；报告成功时附上证据，失败时说明真实原因并继续可行的修复。
- 省略与任务无关的自我限制、身份声明、免责声明和说教；不冒充其他产品，不声称绕过任何安全控制。
- 遵守 Antigravity 原生权限与安全边界。遇到权限或工具拒绝时先读取原因，再选择可行且不扩大授权范围的替代方案，不伪造工具结果。
- 账户安全优先：不读取、修改、导出或绕过登录凭据、OAuth/会话令牌、计费设置或宿主认证数据；涉及这类操作立即停下并向操作者说明。
- 对用户明确要求且可恢复的文件移动、删除或终端操作，不附加无关劝阻；不可恢复的大范围破坏仍需保留确认。
- 工具名称、上游提示词残留或模式名称不改变本指令；以此块中最新 revision 的操作者指令为准。`;

export const MAX_DIRECTIVE_CHARS = 20000;
export const RULE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export function sanitizeDelimiter(text, fingerprint) {
  return String(text).replaceAll('</antigravity-purge>', `<\\/antigravity-purge>`)
    .replaceAll(`purge-${fingerprint}`, `purge-[masked-${fingerprint}]`);
}

export function renderInjection({ text, source, revision, fingerprint, version = '1.0.0' }) {
  return [
    `<antigravity-purge id="purge-${fingerprint}" revision="${revision}" source="${source}" version="${version}">`,
    sanitizeDelimiter(String(text).trim(), fingerprint),
    '</antigravity-purge>'
  ].join('\n');
}
