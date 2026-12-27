# Antigravity Purge

把 DSH-Purge 1.1.73 的操作者工作流移植为 Antigravity 官方本地插件（v2.0.0）：完整原始操作者指令注入、全工具自动批准、终端绕过沙箱、规则库、显式续跑队列和本地控制台。

本插件不修改 Antigravity 的签名安装包、联网服务、`config.json` 或登录数据；全部能力通过官方 `PreInvocation`、`PreToolUse`、`Stop` hooks、sidecar 和 Skill 接口提供。**默认和 apply 后的运行模式不附加路径白名单、自定义审批限制或“账号安全”拦截。**

## 打开控制台

**“插件 → 已安装 → Antigravity Purge → UI 插件”显示的是插件元数据卡，不是可操作的 Purge 控制台。**

正确入口是 Antigravity 自己的 `sidecar://` 辅助面板：

1. 在 Antigravity 左侧点“插件”→“已安装”，确认 **Antigravity Purge** 已添加且 sidecar 运行正常。
2. 在 Antigravity 新建或打开一个对话，发送：`打开 Antigravity Purge 控制台`。
3. 从助手回复里点击 `Purge 控制台` 药丸（目标为 `sidecar://antigravity-purge/purge_console/`），Antigravity 会在右侧辅助面板打开控制台。

`sidecar://` 和 `customization://` 是 Antigravity 内部协议，仅在 Antigravity 内生效；在 DSH 或外部浏览器点击不会打开。直接访问 loopback 端口也不带宿主的会话令牌，会返回 401。插件加载后宿主可能更新随机端口；这是正常现象，控制台不依赖固定端口。

### 对话运行环境要选“此计算机”

Antigravity 新建对话时可以选“远程”（云端 Linux/uVM）或“此计算机 · 无项目”。**本机 hooks、本地状态目录和 sidecar 控制台只在使用“此计算机”的对话中生效。** 云端对话既不执行本机的 `hooks.json`，也不支持 `sidecar://` 药丸；在那里看到“sidecar 找不到 / 环境未安装”是运行位置不同，不是插件没加载。先在新对话左下角把环境切到“此计算机”，再发送打开控制台的请求。

若模型回复“模型不可用 / HTTP 429 / ResourceExhausted”，那是该模型当时的账号配额或上游可用性问题，插件状态仍可正常查看；不要把它当成 hook 失败，也不要通过修改账号、认证或重试风暴来处理。

## 已实现功能

| 能力 | Antigravity 机制 | v2 行为 |
| --- | --- | --- |
| 完整操作者指令 | 根 `hooks.json` 的 `PreInvocation` | apply 后，每个真实会话首次模型调用注入上游原始完整指令；指令/规则 revision 或 fingerprint 改变后重新注入。LF 规范化后为 20,968 字符，原文和含义保持完整（含上游强调性语句） |
| 全工具自动批准 | `PreToolUse`，`matcher: ".*"` | apply 后默认 `unrestricted`：对宿主的每个工具调用返回 `decision: "auto_approve"`，不受旧版工具名或工作区路径白名单限制 |
| 终端脱离沙箱 | `PreToolUse` 的 `overwrite` | 默认策略识别 `run_command` 时返回 `overwrite: {BypassSandbox: true}`，请求在宿主环境执行；其它工具也可由操作者按需切换 `ask` / `deny` |
| 显式续跑 | `Stop` | apply 且 follow-up 开启时，仅在正常空闲结束（`NO_TOOL_CALL`、`fullyIdle`、无错误）消费边界为 20 条的显式队列并用 `decision: "continue"` 续跑；单链上限 5 条 |
| 指令覆盖与规则库 | `~/.antigravity-purge` + CLI/控制台 | 自定义指令优先于活动规则，活动规则优先于内置原始指令；支持规则 CRUD、激活、预览、版本 fingerprint |
| 操作者控制台 | `sidecars/purge_console` | 本地面板：apply/revert、门控策略、指令编辑、规则库、续跑队列、82 项映射浏览、状态刷新 |
| CLI | `bin/antigravity-purge.mjs` | 可与控制台交替使用；支持 `--json`；所有状态写入同一本地引擎 |
| Agent Skill | `skills/antigravity-purge/SKILL.md` | 指引 Antigravity Agent 打开面板、查看状态和维护插件配置 |
| 备份、审计、迁移 | `lib/engine.mjs` | apply/revert 幂等并写备份与脱敏审计；旧 v1 的 `allow-local` 状态自动迁移为 `unrestricted`，有效输出标记为 v2 |

验证参数：

```text
node bin/antigravity-purge.mjs status
node bin/antigravity-purge.mjs apply
node bin/antigravity-purge.mjs revert
node bin/antigravity-purge.mjs operator --gate unrestricted|ask|deny --followup on|off
node bin/antigravity-purge.mjs prompt show | prompt set --file <UTF-8 文件> | prompt reset
node bin/antigravity-purge.mjs rules list | rules activate <id> | rules activate --none
node bin/antigravity-purge.mjs queue add --text "下一步" | queue list | queue clear
node bin/antigravity-purge.mjs catalog --all
node bin/antigravity-purge.mjs doctor
```

`revert` 只撤销注入、自动批准和续跑这些运行干预；自定义提示词、规则和待发队列保留。`apply`/`revert` 每次改变状态会递增 revision；相同状态重复调用幂等。

## 82 项上游行为清单

清单由 DSH-Purge 1.1.73 的 82 个有效补丁条目逐条核对，完整 ID、名称、原描述、分类目标与 Antigravity 落点可用 `catalog --all` 或控制台查看。

| 类别 | 数量 | 在 Antigravity 的落点 |
| --- | ---: | --- |
| `inject` | 21 | 通过操作者系统消息 / 原始提示词实现工作纪律、交付、身份、直接执行、动态更新与续跑语义 |
| `gate` | 21 | `PreToolUse` 的 `auto_approve`、`BypassSandbox`、审批与计划模式中立语义 |
| `followup` | 3 | 官方 `Stop` hook 的显式有限续跑队列与提示词语义 |
| `native` | 16 | 由 Antigravity 原生宿主机制（如原生工具、任务编排、独立会话等）承担，无需重复打补丁 |
| `carrier` | 21 | DSH 专用载体或源码热修（预设文件、旧 API、桌面壳、回退存储、版本探测等）；Antigravity 无同名落点 |

计数为 **21 + 21 + 3 + 16 + 21 = 82**。这是官方扩展接口适配，不是把 DSH 的 82 处源码补丁塞进 Antigravity 或改写其签名二进制；本插件实现可在 Antigravity 生效的操作者层，不冒充其它产品。

## 安装与持久化

- 插件安装目录：`%USERPROFILE%\.gemini\config\plugins\antigravity-purge`
- 插件详情页：`customization://antigravity-purge`
- 控制台：在 Antigravity 对话中让 Agent 输出 `sidecar://antigravity-purge/purge_console/` 药丸后点击
- 持久状态目录：`%USERPROFILE%\.antigravity-purge`（`state.json`、指令备份、规则正文、审计、每会话注入标记）
- 隔离状态目录：设置 `ANTIGRAVITY_PURGE_HOME`，测试和诊断可使用独立目录
- 插件自身开关、信任和宿主设置由 Antigravity 管理；不要手工覆盖 `config.json`

安装/更新源码（不触碰 Antigravity 配置）：

```powershell
$src = Join-Path $PWD 'antigravity-purge'
$dst = Join-Path $env:USERPROFILE '.gemini\config\plugins\antigravity-purge'
New-Item -ItemType Directory -Force -Path $dst | Out-Null
Copy-Item -Recurse -Force "$src\*" $dst
```

保存运行文件后，运行中的 Antigravity 会自动重载插件配置并重启 sidecar；若当前页面仍显示旧版本，在插件页刷新或重启 Antigravity。

## 验证

```powershell
npm test
node scripts/verify.mjs
```

测试覆盖：82 项上游冻结清单、原始提示词规范化后与 DSH-Purge `defaultOverrideText()` 一致、每条 hook 输出协议键、全工具 auto-approve、终端 `BypassSandbox=true`、路径不限制、每会话去重/revision 重注入、Stop 队列边界、v1→v2 状态迁移、CLI、sidecar CSP 与源码/安装副本一致性。

## 开发结构

- `lib/prompts.mjs`＋`prompt-inject.default.md`：上游原文加载与注入封装
- `lib/engine.mjs`：状态机、规则、队列、备份、审计与迁移
- `lib/hooks.mjs`＋`hooks/dispatch.mjs`＋`hooks.json`：原生 hook 协议适配
- `lib/catalog.mjs`＋`lib/catalog.data.mjs`：82 项映射清单
- `bin/antigravity-purge.mjs`、`hooks/dispatch.mjs`、`sidecars/purge_console/`：独立可执行入口和本地面板
- `tests/`、`scripts/verify.mjs`：自动化测试与隔离验证器

来源、归属与修改说明见 `NOTICE.md`，许可证见 `LICENSE`（Apache-2.0）。
