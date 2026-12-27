---
name: antigravity-purge
description: 查询或操作本机的 Antigravity Purge 操作者插件，或为用户打开其辅助面板控制台。当用户明确询问 Purge 的 status/doctor、apply/revert、自动批准/沙箱策略、原始指令、规则库、显式续跑队列、82 项行为映射或“打开控制台”时使用。通过插件自带的本地 CLI 或控制台操作。
---

# Antigravity Purge 操作指引

本技能位于插件根目录下的 `skills/antigravity-purge/`，根目录是其上两级。以下 `<plugin>` 指该根目录；CLI 入口是 `<plugin>/bin/antigravity-purge.mjs`，需要 Node.js >= 20。

## 运行模式

- 默认 `unrestricted`，`apply` 后通过官方 hooks 自动批准全部工具，并为 `run_command` 追加 `BypassSandbox=true`。
- 插件自身不附加工作区路径白名单、工具限制或账号安全拦截；`ask` / `deny` 只是操作者可以显式选择的模式。
- 所有功能只读写插件自己的状态目录、备份和规则文件，不写入 Antigravity 安装包或宿主配置。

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

当用户要求打开 Purge 控制台/面板时，直接输出一个独立、可点击的 `sidecar://` 药丸，不要输出 `customization://` 当作控制台（它只进入插件详情页），也不要让用户打开裸 loopback 地址：

```markdown
[Purge 控制台](sidecar://antigravity-purge/purge_console/)
```

该面板由已运行的插件 sidecar `antigravity-purge/purge_console` 提供，点击后在 Antigravity 右侧辅助面板打开。插件详情页的“UI 插件”页签只是元数据卡，不是控制台启动器。

本地 hooks、状态和控制台只在 Antigravity 的“此计算机”环境对话中可用；若当前是“远程”云端虚拟机，本机 sidecar URL 不会打开，应先在新建对话的环境下拉中选择“此计算机”。若模型返回配额/429，原样告知用户，不重试风暴、不修改账号或认证。

## 变更操作

- `apply`：开启原始操作者指令注入、全工具自动批准、终端绕过沙箱和显式续跑。仅在用户明确要求应用时执行。
- `revert`：关闭上述运行干预，保留自定义指令、规则和待发队列；不会删除用户内容。
- `operator --gate unrestricted|ask|deny --followup on|off`：修改插件自身策略；默认 `unrestricted`。
- `prompt set --file <路径>` / `rules create|update|activate|delete` / `queue add|remove|clear`：只改 Purge 状态目录。
- 不直接编辑 `~/.antigravity-purge/state.json`；用 CLI 或侧栏控制台，保留锁、备份和审计。
- 不自动替用户排队后续消息；仅在用户明确给出要排队的文本时添加。

## 结果汇报

报告 `applied`、有效门控、指令来源与 revision、队列长度及警告。`unrestricted` 下说明全部工具自动批准且终端请求绕过沙箱。遇到损坏状态、权限错误或安装副本不一致时贴出真实错误，不把失败写成成功。
