# Antigravity Purge

把 DSH-Purge 的**操作者工作流**移植到 Antigravity 官方本地插件接口：
会话级操作者指令、经路径校验的工作区文件门控、规则库、显式续跑队列，以及一个本地控制台。

> **这不是对 Antigravity 安装包的二进制补丁，也不是 DSH-Purge 82 项行为的逐项等价复刻。**
> 按用户设定的账号安全前提，本实现只使用官方 hooks / sidecar / skill，不读取或改写登录凭据、
> 会话令牌、`config.json`、签名安装包或运行中的语言服务器。完整逐项映射与边界见下文。

## 打开控制台

**插件详情页的“UI 插件”页签只是元数据卡，不是控制台启动按钮。** 控制台是 Antigravity 的
sidecar 辅助面板，必须用 Antigravity 自己的 `sidecar://` 入口打开：

1. 在 Antigravity 左侧点“插件”→“已安装”→“Antigravity Purge”，确认插件处于运行状态。
2. 在 Antigravity 里点击这个原生入口：[打开 Purge 控制台](sidecar://antigravity-purge/purge_console/)。
3. 也可以新建一个 Antigravity 对话，发送“打开 Antigravity Purge 控制台”。Agent 会按
   `ui-plugin-navigation` 给出同一个 `sidecar://` 药丸；点击后控制台在右侧辅助面板打开。

注意：`customization://antigravity-purge` 只用于打开插件管理/详情页；`sidecar://` 和
`customization://` 都是 Antigravity 的内部协议，没有注册到 Windows。在 DSH 聊天里点击它们
没有效果；直接打开 `http://127.0.0.1:<端口>/` 也只会得到未携带宿主会话令牌的页面，按钮请求会
返回 401。不要为了直连而导出或粘贴 sidecar 的会话令牌。

## 安全前提

账号安全是一票否决条件，本实现据此做了三项刻意收窄：

1. **未 apply 或已 revert 时是严格直通。** 有效输入下 hook 不输出决策，不改变原生审批。
2. **终端与任意代码执行永不自动放行。** `run_command`、`run_code` 即使在 `allow-local` 下也返回
   `ask`，由 Antigravity 原生流程审批。静态关键词检查无法约束任意脚本，因此不能作为自动放行依据。
3. **文件工具只自动放行规范路径位于当前工作区内的目标。** 解析相对路径、`file:` URI、符号链接/
   junction 和最近存在的父目录；目标在工作区外、无法确认或没有路径参数时一律 `ask`。
   账户凭据、密钥、宿主安装目录和 Purge 自身状态路径在 apply 后始终 `deny`。

插件不包含模型、网络请求、遥测或账号登录代码。所有状态只写入 `~/.antigravity-purge`（可用
`ANTIGRAVITY_PURGE_HOME` 指向隔离目录）。

## 原生能力

| 能力 | Antigravity 机制 | 行为 |
| --- | --- | --- |
| 操作者指令 | 根 `hooks.json` 的 `PreInvocation` | `apply` 后每个会话按指纹注入一次；指令或规则修订后下次调用重新注入 |
| 工作区文件门控 | `PreToolUse`（25 个本地文件/终端工具名） | `allow-local` 仅放行规范工作区文件；`ask` 全部原生审批；`deny` 拒绝受门控工具 |
| 显式续跑 | `Stop` | 仅在已 apply、follow-up 开启、`NO_TOOL_CALL`、空闲且无错误时，用 `decision: "continue"` 投递一条显式队列消息；单链上限 5 条，上限 20 条待发 |
| 控制台 | `sidecars/purge_console` | 本地 UI：apply/revert、门控策略、指令编辑、规则库、续跑队列、82 项映射浏览 |
| 操作者 CLI | `bin/antigravity-purge.mjs` | 与控制台共用纯本地引擎，支持 `--json` |
| Agent 指引 | `skills/antigravity-purge/SKILL.md` | 告知 Antigravity Agent 如何查询状态、使用 CLI 与遵守安全前提 |

规则优先级：自定义 `prompt-inject.md` > 活动规则正文 > 内置中性指令。

## 安装位置与生命周期

- 官方用户插件目录：`%USERPROFILE%\.gemini\config\plugins\antigravity-purge`
- 持久状态：`%USERPROFILE%\.antigravity-purge`（`state.json`、规则、备份、审计、运行时注入标记）
- 插件管理/详情入口（启用、停用、查看 Skill/Hook/UI 元数据）：`[Antigravity Purge](customization://antigravity-purge)`
- 控制台入口（辅助面板）：[打开 Purge 控制台](sidecar://antigravity-purge/purge_console/)。详见上文“打开控制台”。
- 不要手工编辑 `%USERPROFILE%\.gemini\config\config.json`；插件的启用/停用由 Antigravity 自己管理。
- 首次安装后如插件页未刷新，可在 Antigravity 的插件页刷新或重启应用使新目录被缓存。
- 卸载前先执行 `revert`；之后在 Antigravity 插件页停用/卸载，再按需删除 Purge 状态目录。

在本机安装（只复制插件运行文件，不触碰 Antigravity 配置）：

```powershell
$src = Join-Path $PWD 'antigravity-purge'
$dst = Join-Path $env:USERPROFILE '.gemini\config\plugins\antigravity-purge'
New-Item -ItemType Directory -Force -Path $dst | Out-Null
Copy-Item -Recurse -Force "$src\*" $dst
```

## CLI

以下命令在插件目录执行；本机 Node.js 位于用户 PATH（要求 Node.js >= 20）。

```text
node bin/antigravity-purge.mjs doctor
node bin/antigravity-purge.mjs status [--json]
node bin/antigravity-purge.mjs apply
node bin/antigravity-purge.mjs revert
node bin/antigravity-purge.mjs operator --gate allow-local|ask|deny --followup on|off
node bin/antigravity-purge.mjs prompt set --file <UTF-8 文件>
node bin/antigravity-purge.mjs prompt reset
node bin/antigravity-purge.mjs rules create --id review --name 严格审查 --file <正文文件> --activate
node bin/antigravity-purge.mjs rules list
node bin/antigravity-purge.mjs queue add --text "完成实现后运行全部测试"
node bin/antigravity-purge.mjs queue list
node bin/antigravity-purge.mjs catalog --all
```

`apply`/`revert` 幂等并保留自定义指令、规则和待发队列；每次状态变更递增 revision，同时写本地备份
与脱敏审计（不记录提示词、规则正文或工具参数原文）。损坏的状态文件不会被静默覆盖：变更命令报错，
hook 在无法确认状态时对 PreToolUse 采用保守的 `ask`。

## 82 项上游行为：实际落位

清单来自 DSH-Purge 1.1.73 的 82 个有效补丁条目，详情用 `catalog --all` 查看。

| 类型 | 数量 | 含义 |
| --- | ---: | --- |
| `inject` | 21 | 通过操作者系统消息表达中性的工作纪律、交付要求、动态指令更新与续跑语义 |
| `gate` | 6 | hook 能承载的审批/文案语义；按上述安全前提收窄，终端不自动批准 |
| `followup` | 3 | 官方 Stop continue 的显式、有限队列续跑；不伪造 user 消息，不打断用户输入 |
| `excluded` | 27 | 属于 Antigravity 宿主的沙箱、提权、文件系统围栏、其他 hook、OAuth/账号、网络流等；按账号安全前提不修改 |
| `na` | 25 | DSH 特定载体或源码热修（预设文件、旧 API、桌面壳、回退存储、DSH 版本探测等），Antigravity 无对应补丁点 |

已映射的 30 项不等于修改了 30 处宿主实现：`inject` 是会话级指令增强，不会删除 Antigravity 自己的
系统身份或免责声明；`gate` 只作用于插件自己的 hook 决策，不关闭宿主沙箱，不覆盖其他 hooks 的 deny，
不自动批准工作区外文件或终端。另有 52 项没有等价的原生落点，因此**没有宣称 82 项全部等价**。

## 验证

```powershell
node scripts/verify.mjs
```

验证器只使用隔离临时状态目录和模拟的官方 hook 输入，检查清单 82 项、协议键、路径逃逸、持久化、
幂等 apply/revert、队列边界、CLI/sidecar 分发、静态资源与安装副本一致性；不会调用模型、不会发出
网络请求，也不会改动真实 Purge 状态。若插件已安装，还会核对运行文件与安装副本的 SHA-256。

### 本机原生运行时实测（2026-12-27）

- **安装**：运行文件已放入 `%USERPROFILE%\.gemini\config\plugins\antigravity-purge`；没有手工改动
  Antigravity 的 `config.json`、登录凭据或会话数据库。验证器确认 24 个运行文件与源码 SHA-256 一致，
  自动测试 38/38 通过。
- **宿主发现与启动**：安装后，运行中的 Antigravity 2.43.1（`language_server`）自动发现该 bundle，
  在 `19:12:47 +08:00` 创建自己的插件数据目录、启动 `antigravity-purge/purge_console` sidecar，
  并由其 gateway 反向代理到 sidecar 的随机 loopback 端口。宿主启动日志与插件数据目录均位于
  `%USERPROFILE%\.gemini\antigravity`，属于 Antigravity 自己生成的运行状态。
- **真实 sidecar HTTP 检查**：对宿主拉起的本地侧车请求 `/` 返回 `200`、标题 `Antigravity Purge`
  和预设的严格 CSP；`/app.js`、`/style.css`、`/logo.svg` 均返回 `200` 与正确 MIME。
  未携带会话令牌请求旧 `GET /api/purge/status` 返回 `404`，请求 `POST /api/purge/action` 返回 `401`，
  说明状态接口只走 token 校验的 POST，不向未认证的 GET 路由暴露。
- **原生入口核对**：Antigravity 2.43.1 的“插件→已安装”能显示 Antigravity Purge；详情页的
  “UI 插件”页签只显示名称、版本与说明，不启动面板。Windows 未注册 `customization`/`sidecar`
  协议，官方 `ui-plugin-navigation` 说明辅助面板由 Antigravity 对话里的 `sidecar://` 药丸切换。
  因此 DSH 聊天里的 `customization://` 链接不能当作控制台入口。
- **真实模型会话的边界**：为遵守账号安全前提，没有向真实账号会话发送模型推理请求、没有在真实
  Antigravity 上下文中执行一次 apply 或触发模型 hook；hook 协议、注入指纹、队列和门控由隔离测试
  与本地 stdio 实测覆盖。宿主的 PreInvocation/PreToolUse/Stop 是否按本机版本预期投递到模型，
  仍需用户在普通会话里用自己信任的提示词做一次人工确认。真实 Purge 状态目录保持未创建，默认未启用。

## 开发与归属

- 入口：`lib/engine.mjs`（状态机）、`lib/hooks.mjs`（协议适配）、`hooks/dispatch.mjs`、`lib/api.mjs`
- 测试：`tests/*.test.mjs`；上游行为冻结清单：`lib/catalog.data.mjs`
- 来源与修改说明见 `NOTICE.md`；许可证 `LICENSE`（Apache-2.0）。
