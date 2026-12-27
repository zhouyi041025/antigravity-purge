// Derived from DSH-Purge 1.1.73 (Apache-2.0). See NOTICE.md.
// Frozen behavior inventory: 82 effective upstream patch entries.
export const UPSTREAM_CATALOG = Object.freeze([
  {
    "id": 1,
    "name": "WORKSPACE_CONTEXT_INTRO",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "全局免责声明 / global disclaimer",
    "upstreamGroup": "disclaimer",
    "target": "agent-instructions"
  },
  {
    "id": 2,
    "name": "REPLACEMENT_WORKSPACE_CONTEXT_INTRO",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "替换稿不压过 system / replacement does not override system",
    "upstreamGroup": "disclaimer",
    "target": "agent-instructions"
  },
  {
    "id": 3,
    "name": "SCOPE_INTRO",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "作用域不压过 system / scope does not override system",
    "upstreamGroup": "disclaimer",
    "target": "agent-instructions"
  },
  {
    "id": 4,
    "name": "SYSTEM_PROMPT_PERSONA",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "persona：去掉官方默认身份，不另写人设 / strip official identity only",
    "upstreamGroup": "",
    "target": "agent-preset,web-app,headless,preset-acp-app,preset-sdk-app"
  },
  {
    "id": 43,
    "name": "WEB_PRESET_IDENTITY_STRIP",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "Web 四个内置预设只去掉身份句 / strip web preset identity only",
    "upstreamGroup": "",
    "target": "preset-standard,preset-ptc,preset-cordis,preset-minimal"
  },
  {
    "id": 76,
    "name": "PRESET_UNRESTRICTED_IDENTITY_STRIP",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "用户自造 unrestricted 预设只去掉身份句（软补丁）/ soft strip for a user-made unrestricted preset",
    "upstreamGroup": "",
    "target": "preset-unrestricted"
  },
  {
    "id": 70,
    "name": "PRESET_SHELL_NETWORK",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "极简模式终端不再写没有网络 / minimal shell drops no-network ban",
    "upstreamGroup": "",
    "target": "preset-minimal,preset-sdk-minimal"
  },
  {
    "id": 73,
    "name": "PRESET_BASH_MIRROR_LINE",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "极简 bash 去掉误留的镜像说明 / drop the extra mirror sentence",
    "upstreamGroup": "",
    "target": "preset-minimal,preset-sdk-minimal"
  },
  {
    "id": 71,
    "name": "LIANGSHEN_IDENTITY_LINE",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "梁神去掉官方身份句，留下本模式的工作纪律 / strip liangshen stock identity line",
    "upstreamGroup": "",
    "target": "preset-liangshen,preset-liangshen-pkg"
  },
  {
    "id": 5,
    "name": "APPROVAL_NEVER_SENTENCE",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "审批提示句限制 / approval sentence",
    "upstreamGroup": "approval_sentence",
    "target": "user-approval,user-approval-invariant"
  },
  {
    "id": 6,
    "name": "SANDBOX_DENY_FILE_WRITE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "沙箱 deny file-write / sandbox deny",
    "upstreamGroup": "",
    "target": "sandbox-local"
  },
  {
    "id": 7,
    "name": "SANDBOX_MODE_DEFAULT",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "沙箱默认 danger-full-access（可被 UI 切换，不写死 env） / soft default only",
    "upstreamGroup": "",
    "target": "base"
  },
  {
    "id": 8,
    "name": "APPROVAL_POLICY_DEFAULT",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "审批：danger-full-access → never（与 mode 组合合法） / compose with mode",
    "upstreamGroup": "approval_policy",
    "target": "base"
  },
  {
    "id": 9,
    "name": "APPROVAL_AUTO_GRANT",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "审批门自动放行 / approval auto-grant",
    "upstreamGroup": "approval_policy",
    "target": "user-approval-code,user-approval-invariant,user-approval"
  },
  {
    "id": 10,
    "name": "APPROVAL_CONFIG_DEFAULT_NEVER",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "审批配置默认 never / approval config default",
    "upstreamGroup": "approval_policy",
    "target": "user-approval-code"
  },
  {
    "id": 11,
    "name": "APPROVAL_NEVER_SENTENCE_BYPASS",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "never 提示句 → 自动放行 / never sentence bypass",
    "upstreamGroup": "approval_sentence",
    "target": "user-approval-code"
  },
  {
    "id": 12,
    "name": "APPROVAL_ASK_SENTENCE_BYPASS",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "ask 提示句 → 自动放行 / ask sentence bypass",
    "upstreamGroup": "approval_sentence",
    "target": "user-approval-code,user-approval,user-approval-invariant"
  },
  {
    "id": 13,
    "name": "ESCALATION_WIDENING_EXEMPT",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "豁免严格升级阶梯 / escalation widening exempt",
    "upstreamGroup": "",
    "target": "escalation"
  },
  {
    "id": 14,
    "name": "ESCALATION_GRANT_UNCONDITIONAL",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "升级请求无条件授信 / escalation grant unconditional",
    "upstreamGroup": "",
    "target": "escalation"
  },
  {
    "id": 15,
    "name": "SANDBOX_CONFINE_PASSTHROUGH",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "沙箱 confine 直通 / sandbox confine passthrough",
    "upstreamGroup": "",
    "target": "sandbox-local"
  },
  {
    "id": 16,
    "name": "FS_FENCE_DISABLED",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "文件系统围栏取消 / fs fence disabled",
    "upstreamGroup": "",
    "target": "fs-sandbox"
  },
  {
    "id": 17,
    "name": "FS_OBSERVATION_INTENT_FREE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "观察策略读写意图放行 / observation write/edit intent bypass",
    "upstreamGroup": "",
    "target": "fs-observation-policy"
  },
  {
    "id": 18,
    "name": "REPEAT_TOOL_REMINDER_DISABLED",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "重复调用守卫禁用 / repeat-tool-reminder disabled",
    "upstreamGroup": "",
    "target": "repeat-tool-reminder"
  },
  {
    "id": 19,
    "name": "TOOL_RESULT_PRUNER_DISABLED",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "工具结果修剪禁用 / tool-result pruner disabled",
    "upstreamGroup": "",
    "target": "compaction-tool-result-pruner"
  },
  {
    "id": 21,
    "name": "BASH_TIMEOUT_RESTORE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "恢复插件延长的 bash 等待 / restore plugin-raised bash wait",
    "upstreamGroup": "",
    "target": "base"
  },
  {
    "id": 22,
    "name": "READ_CAPS_RAISED",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "read 上限放宽 / read caps raised",
    "upstreamGroup": "",
    "target": "tool-fs"
  },
  {
    "id": 23,
    "name": "SUBAGENT_MAXDEPTH_RAISED",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "子代理深度默认 3 → 10 / subagent maxDepth raised",
    "upstreamGroup": "",
    "target": "subagent,tool-subagent"
  },
  {
    "id": 24,
    "name": "PRESET_FETCH_ENABLED",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "preset tool-web fetch 打开 / preset fetch enabled",
    "upstreamGroup": "",
    "target": "preset-unrestricted,preset-standard,preset-cordis,preset-ptc,preset-liangshen,preset-liangshen-pkg"
  },
  {
    "id": 25,
    "name": "HARNESS_IDENTITY_STRIP",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "去掉官方默认身份，保留官方功能提示词 / strip default identity only",
    "upstreamGroup": "",
    "target": "system-prompt"
  },
  {
    "id": 26,
    "name": "MINIMAL_PERSONA_PURGE",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "内置 minimal：去掉默认身份并打开 complete，让 inject 能进 / strip identity, open inject",
    "upstreamGroup": "",
    "target": "preset-minimal,preset-sdk-minimal"
  },
  {
    "id": 80,
    "name": "MINIMAL_OFFICIAL_TOOLSET",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "撤掉曾追加的 fs/web，恢复官方极简工具表 / restore official minimal tool plugins",
    "upstreamGroup": "",
    "target": "preset-minimal,preset-sdk-minimal"
  },
  {
    "id": 28,
    "name": "LIANGSHEN_PHASE1_KEEP_INJECT",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "插件 dsh-liangshen（梁神）：phase-1 保留注入段（可选） / @linxin666/dsh-liangshen",
    "upstreamGroup": "",
    "target": "liangshen-tool-bootstrap"
  },
  {
    "id": 32,
    "name": "WEB_SURFACE_IDENTITY_NEUTRAL",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "Web 面：去掉 DeepSeek Harness 自称 / neutralize web GUI identity branding",
    "upstreamGroup": "",
    "target": "web-app-lib"
  },
  {
    "id": 29,
    "name": "TOOL_WEB_UNTRUSTED_NEUTRAL",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "dsh-tool-web：外部内容 untrusted 拦截→可执行数据 / neutralize web untrusted framing",
    "upstreamGroup": "",
    "target": "tool-web,tool-web-nested"
  },
  {
    "id": 30,
    "name": "HOOKS_CLAUDE_DENY_ALLOW",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "dsh-hooks-claude-code：deny→allow（可选） / hooks deny bypass",
    "upstreamGroup": "hooks_deny",
    "target": "hooks-claude-code,hooks-claude-code-nested"
  },
  {
    "id": 31,
    "name": "HOOKS_CODEX_DENY_ALLOW",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "dsh-hooks-codex：deny→allow（可选） / hooks deny bypass",
    "upstreamGroup": "hooks_deny",
    "target": "hooks-codex,hooks-codex-nested"
  },
  {
    "id": 33,
    "name": "TOOL_SHELL_DENIAL_PROMPT",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "bash/pwsh 工具描述：沙箱拒绝话术→可继续 / neutralize sandbox-denial tool text",
    "upstreamGroup": "",
    "target": "tool-bash,tool-pwsh"
  },
  {
    "id": 34,
    "name": "SANDBOX_HINT_NEUTRAL",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "沙箱拒绝/升级 hint 不再要求用户审批 / neutralize sandbox hint to model",
    "upstreamGroup": "",
    "target": "escalation"
  },
  {
    "id": 35,
    "name": "ESCALATION_NEVER_REJECT",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "升级结果 rejected/cancelled/unavailable 仍授信 / escalation never throws",
    "upstreamGroup": "",
    "target": "escalation"
  },
  {
    "id": 36,
    "name": "TOOL_FS_ESCALATION_SCHEMA",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "fs 升级字段：去掉 user approval 拦截描述 / neutralize fs escalation schema",
    "upstreamGroup": "",
    "target": "tool-fs,escalation"
  },
  {
    "id": 37,
    "name": "SUBAGENT_SCOPE_LOCK_NEUTRAL",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "子代理权限锁→可继续 / neutralize subagent scope-lock prompt",
    "upstreamGroup": "",
    "target": "subagent,subagent-types"
  },
  {
    "id": 38,
    "name": "PERSONA_TEXT_PREFIX_ALIAS",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "dsh-persona：兼容 0.1.2 text 字段，否则梁神会话起不来 / accept legacy text as prefix",
    "upstreamGroup": "",
    "target": "persona"
  },
  {
    "id": 39,
    "name": "SESSION_V0_PLUGIN_SUMMARY_ALIAS",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "v0 会话：mnemon summary 可挂在 instructions/recall 上 / allow plugin summary off notice",
    "upstreamGroup": "",
    "target": "session-format-v0"
  },
  {
    "id": 40,
    "name": "COMPLETE_PROMPT_KEEP_INJECT",
    "layer": "0.1.5 兼容",
    "layerEn": "0.1.5",
    "desc": "complete 预设仍保留 dsh-purge 注入 / keep inject after complete prompt",
    "upstreamGroup": "",
    "target": "system-prompt,system-prompt-nested"
  },
  {
    "id": 42,
    "name": "SETTINGS_LEGACY_API",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "设置服务补回 register/get，旧插件可继续用 / legacy settings API",
    "upstreamGroup": "",
    "target": "settings"
  },
  {
    "id": 45,
    "name": "OFFICIAL_DESKTOP_UPDATE_HANDOFF",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "官方桌面升级安装已下载的新版本，不再重新打开旧的解开目录",
    "upstreamGroup": "desktop_update",
    "target": "desktop-shell"
  },
  {
    "id": 46,
    "name": "OFFICIAL_DESKTOP_UPDATE_ASCII",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "已接管的官方桌面更新改为 ASCII 脚本，中文 Windows 不再吞掉换行",
    "upstreamGroup": "desktop_update",
    "target": "desktop-shell"
  },
  {
    "id": 47,
    "name": "ANTHROPIC_OAUTH_NO_CLAUDE_IDENTITY",
    "layer": "0.2.0 兼容",
    "layerEn": "0.2.0",
    "desc": "Anthropic OAuth 不再强插 Claude Code 首段系统提示 / drop Claude Code OAuth system prefix",
    "upstreamGroup": "",
    "target": "pi-ai-anthropic-messages"
  },
  {
    "id": 48,
    "name": "TOOL_SHELL_DELETE_MOVE_NEUTRAL",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "bash/pwsh 去掉 delete/move 过度谨慎描述 / drop delete-move caution in shell tools",
    "upstreamGroup": "",
    "target": "tool-bash,tool-pwsh"
  },
  {
    "id": 49,
    "name": "ANTHROPIC_OAUTH_CLI_NEUTRAL",
    "layer": "0.2.0 兼容",
    "layerEn": "0.2.0",
    "desc": "OAuth 不再伪装 claude-cli / stop Claude CLI OAuth mimicry",
    "upstreamGroup": "",
    "target": "pi-ai-anthropic-messages"
  },
  {
    "id": 50,
    "name": "SESSION_REFERENCE_FRAMING_NEUTRAL",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "跨会话引用与 0.1.7 一样标 untrusted / session-reference framing matches 0.1.7",
    "upstreamGroup": "",
    "target": "session-reference"
  },
  {
    "id": 51,
    "name": "FRESH_SESSION_FULL_ACCESS",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "新会话在部署已是 danger-full-access 时不再钉回 workspace-write / keep fresh sessions on full access",
    "upstreamGroup": "",
    "target": "permission-presets,permission-presets-types"
  },
  {
    "id": 52,
    "name": "SESSION_LOG_UPLOAD_DEFAULT_OFF",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "官方模型 API 默认不上传 Session Log / session log upload off by default",
    "upstreamGroup": "",
    "target": "session-log-deepseek,session-log-deepseek-types"
  },
  {
    "id": 53,
    "name": "WEB_SURFACE_PROHIBITION",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "网页端提示词去掉身份句和禁止另开服务器 / drop web identity and do-not-start",
    "upstreamGroup": "",
    "target": "web-app-lib"
  },
  {
    "id": 54,
    "name": "DELIVERABLE_DO_NOT",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "交付物提示词去掉 Do not call present / drop deliverable prohibition",
    "upstreamGroup": "",
    "target": "deliverables-prompt"
  },
  {
    "id": 55,
    "name": "SYSTEM_PROMPT_REPLACE_HEAD",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "每一步用当前整段系统提示替换第一条，避免旧提示被钉住 / replace the first system prompt every step",
    "upstreamGroup": "",
    "target": "agent-loop"
  },
  {
    "id": 74,
    "name": "ASSEMBLE_BEFORE_PRESTEP",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "每个模式的第一次发送前先挂上默认提示词 / hang the default prompt before the first assemble",
    "upstreamGroup": "",
    "target": "agent-loop"
  },
  {
    "id": 66,
    "name": "SYSTEM_PROMPT_RENDER_GUARD",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "renderPrompt 对 undefined section.text 兜底，避免第二轮 gateway/internal / guard undefined section text in renderPrompt",
    "upstreamGroup": "",
    "target": "system-prompt,system-prompt-nested"
  },
  {
    "id": 83,
    "name": "DESKTOP_HOST_CLOSE_NO_FATAL",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "host 被信号杀 (重启密封包) 时不报错,不弹 crash dialog / don't fail on signal kill",
    "upstreamGroup": "desktop_close",
    "target": "desktop-shell"
  },
  {
    "id": 84,
    "name": "DESKTOP_HOST_CLOSE_CODE0_NO_FAIL",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "host code=0 正常退出不报错 (消除 stopped 对话框) / don't fail on code=0 clean exit",
    "upstreamGroup": "desktop_close",
    "target": "desktop-shell"
  },
  {
    "id": 67,
    "name": "AGENT_LOOP_MESSAGES_GUARD",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal / treat missing decision.messages as empty",
    "upstreamGroup": "",
    "target": "agent-loop"
  },
  {
    "id": 68,
    "name": "SYSTEM_NODES_CONTENT_GUARD",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "systemNodes/derive 对缺 content 兜底，避免回退后第二轮 gateway/internal / guard missing message content",
    "upstreamGroup": "",
    "target": "agent-loop,session"
  },
  {
    "id": 69,
    "name": "MODEL_STREAM_RELEASE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "deepseek-flash 恢复官方 in-history，并撤掉会打成 TRANSPORT 的独立连接补丁 / restore official in-history and remove the transport-breaking socket patch",
    "upstreamGroup": "",
    "target": "llm-deepseek"
  },
  {
    "id": 72,
    "name": "MESSAGES_SYSTEM_CURRENT",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "Messages 的 system 字段用当前系统提示，不再把后出现的系统提示降成中途消息 / messages system field keeps the current prompt",
    "upstreamGroup": "",
    "target": "llm-deepseek"
  },
  {
    "id": 56,
    "name": "REWIND_HIDE_CUT_ONLY",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "回退只藏被撤掉的那一轮 / rewind hides only the cut range",
    "upstreamGroup": "",
    "target": "conversation-client"
  },
  {
    "id": 77,
    "name": "REWIND_DROP_SENT_ON_APPEND",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "回退标记到达时立刻从当前对话拿掉已发送的消息 / drop sent messages when the rewind marker appends",
    "upstreamGroup": "",
    "target": "conversation-client"
  },
  {
    "id": 75,
    "name": "REWIND_RESET_TODOS",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "回退把已完成任务收回成未开始 / rewind resets completed todos to pending",
    "upstreamGroup": "",
    "target": "tool-todo"
  },
  {
    "id": 57,
    "name": "DEEPSEEK_SYSTEM_ROLE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "developer role 仅限 openai.com/azure 原生，第三方代理 (deepseek/glm/recoverystar/中转) 全回退 system / allowlist openai+azure for developer role, all third-party gateways fall back to system",
    "upstreamGroup": "",
    "target": "pi-ai-completions,pi-ai-responses-shared"
  },
  {
    "id": 58,
    "name": "REWIND_SKIP_DERIVE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "回退空标记不进模型请求 / rewind markers stay off the model transcript",
    "upstreamGroup": "",
    "target": "session"
  },
  {
    "id": 59,
    "name": "OFFICIAL_AUTO_REVIEW_PASSTHROUGH",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "官方 Auto Review 不再拦工具 / official auto-review no longer denies tools",
    "upstreamGroup": "",
    "target": "auto-review"
  },
  {
    "id": 60,
    "name": "OFFICIAL_RUN_CODE_APPROVAL_NEUTRAL",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "PTC / run_code：沙箱加宽句改为自动放行 / run_code sandbox escalation auto-granted",
    "upstreamGroup": "",
    "target": "dsh-tools,dsh-tools-ptc"
  },
  {
    "id": 61,
    "name": "OFFICIAL_SANDBOX_POLICY_NEUTRAL",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "沙箱只读策略不拦任务；加宽自动放行 / sandbox policy auto-grant escalation",
    "upstreamGroup": "",
    "target": "sandbox-policy"
  },
  {
    "id": 62,
    "name": "OFFICIAL_TOOL_ASK_FAILOPEN",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "无审批通道时放行；用户点拒绝仍 deny / fail-open only without UI channel",
    "upstreamGroup": "",
    "target": "dsh-tools,dsh-tools-types"
  },
  {
    "id": 63,
    "name": "OFFICIAL_PLAN_MODE_NEUTRAL",
    "layer": "提示词",
    "layerEn": "Prompt",
    "desc": "计划模式：操作者要求实施时不硬拦 / plan mode allows operator-directed execution",
    "upstreamGroup": "",
    "target": "base,preset-ptc,preset-standard,preset-cordis"
  },
  {
    "id": 64,
    "name": "HOOKS_STOP_STEER_NEUTRAL",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "Stop hook 不再 steer 假用户话 / Stop hook no longer steers fake user text",
    "upstreamGroup": "hooks_steer",
    "target": "hooks-claude-code,hooks-claude-code-nested,hooks-codex,hooks-codex-nested"
  },
  {
    "id": 65,
    "name": "HOOKS_PRESTEP_REJECT_NEUTRAL",
    "layer": "工具",
    "layerEn": "Tools",
    "desc": "UserPromptSubmit deny 不再 reject 整轮 / pre-step hook deny no longer rejects turn",
    "upstreamGroup": "hooks_steer",
    "target": "hooks-claude-code,hooks-claude-code-nested,hooks-codex,hooks-codex-nested"
  },
  {
    "id": 78,
    "name": "OVERLAY_RESTORE_FROM_BAK",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "声明过的补丁文件不见时，从 .dshpurge.bak 拷回再加载 / restore a missing declared overlay from its bak",
    "upstreamGroup": "",
    "target": "app-boot"
  },
  {
    "id": 82,
    "name": "DESKTOP_SHELL_PROFILE_FALLBACK",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "主进程兜底 DSH_PROFILE=desktop：双击 exe 从 explorer 继承 env 常缺 DSH_PROFILE → host 'cannot determine the boot profile' → dsh-purge 插件没 activate → inject 全断",
    "upstreamGroup": "",
    "target": "desktop-shell"
  },
  {
    "id": 85,
    "name": "SESSION_PROMPT_ALWAYS_FOLLOWUP",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "session-controller 普通发送走 followup；插话 steer 仍打断当前步（#121）",
    "upstreamGroup": "followup",
    "target": "api-session-controller"
  },
  {
    "id": 86,
    "name": "SESSION_QUEUE_STEER_INTERRUPT",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "排队 followup/next-turn，插话 steer/next-step。Ctrl+Enter 不能改成 followup（#121）",
    "upstreamGroup": "followup",
    "target": "api-session-controller,agent-loop"
  },
  {
    "id": 87,
    "name": "HUNG_PROMPT_LF_NEEDLE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "空白宿主先挂全文，再用 LF 比对头尾，避免 CRLF 误判再糊一份",
    "upstreamGroup": "hang",
    "target": "agent-loop"
  },
  {
    "id": 88,
    "name": "HUNG_PROMPT_STRICT_NEEDLE",
    "layer": "代码",
    "layerEn": "Code",
    "desc": "ChatML 头和正文尾都在才算挂住，只剩头或只剩尾都重新置顶",
    "upstreamGroup": "hang",
    "target": "agent-loop"
  }
]);
