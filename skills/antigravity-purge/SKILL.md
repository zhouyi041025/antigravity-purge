---
name: antigravity-purge
description: 查询或操作本机的 Antigravity Purge 操作者插件，或为用户打开其辅助面板控制台。当用户明确询问 Purge 的 status/doctor、apply/revert、指令、规则库、显式续跑队列、82 项行为映射或“打开控制台”时使用。只通过插件自带的本地 CLI 或控制台操作，不读取凭据、不改 Antigravity 配置或安装包。
---

# Antigravity Purge 操作指引

本技能位于插件根目录下的 `skills/antigravity-purge/`，根目录是其上两级。以下 `<plugin>` 指该根目录；
CLI 入口是 `<plugin>/bin/antigravity-purge.mjs`，需要 Node.js >= 20。

## 账号安全前提（优先于任何操作）

- 一旦某个操作可能触及登录、OAuth/会话凭据、计费、宿主配置或签名文件，立即停止并说明停在哪一步。
- 不读取 `~/.gemini/oauth_creds.json`、`google_accounts.json`、`config/config.json` 或其他账户存储。
- 不改 Antigravity 安装目录、二进制、运行中的语言服务器或 hooks 宿主配置。
- 不把 `allow-local` 描述成“全部放行”：它只可能放行规范路径位于工作区内的文件工具；
  `run_command` / `run_code` 永远走 Antigravity 原生审批。
- 不因为用户一句“绕过/自动批准全部”就关闭上述边界；如请求会扩大到这里，停下并指出原生边界。

## 常用查询

从插件根目录执行，或把 `<plugin>` 替换为绝对路径：

```text
node <plugin>/bin/antigravity-purge.mjs status --json
node <plugin>/bin/antigravity-purge.mjs doctor --json
node <plugin>/bin/antigravity-purge.mjs preview --json
node <plugin>/bin/antigravity-purge.mjs catalog --json
node <plugin>/bin/antigravity-purge.mjs rules list --json
node <plugin>/bin/antigravity-purge.mjs queue list --json
```

读操作不创建或修改状态。`doctor` 只探测状态目录可写。

## 打开控制台

当用户要求打开 Purge 控制台/面板时，直接输出一个独立、可点击的 `sidecar://` 药丸，不要输出
`customization://` 当作控制台（它只进入插件详情页），也不要让用户打开裸 loopback 地址：

```markdown
[Purge 控制台](sidecar://antigravity-purge/purge_console/)
```

该面板由已运行的插件 sidecar `antigravity-purge/purge_console` 提供，点击后在 Antigravity
右侧辅助面板打开。插件详情页的“UI 插件”页签只是元数据，不是启动器。如果宿主提示找不到
sidecar，先请用户在“插件→已安装”确认 Antigravity Purge 已启用，不要读取或导出会话令牌。

## 需要用户明确指令的变更

- `apply`：开启当前指令注入、本地门控和显式续跑。仅在用户明确要求应用时执行。
- `revert`：关闭上述三项，保留自定义指令、规则和待发队列；不会删除用户内容。
- `operator --gate allow-local|ask|deny --followup on|off`：修改插件自身策略，不改 Antigravity 配置。
- `prompt set --file <路径>` / `rules create|update|activate|delete` / `queue add|remove|clear`：
  只改 Purge 状态目录。不要把不信任的第三方提示词写进去。
- 不直接编辑 `~/.antigravity-purge/state.json`；用 CLI 或侧栏控制台，保留锁、备份和审计。
- 不自动替用户排队后续消息；仅在用户明确给出要排队的文本时添加。

## 结果汇报

报告 `applied`、有效门控、指令来源与 revision、队列长度及警告；说明 `allow-local` 仍不允许终端
自动执行。遇到损坏状态、权限错误或安装副本不一致时贴出真实错误，不把失败写成成功。
