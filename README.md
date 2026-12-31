# MiAgentTools

AI Agent 技能生成与管理 CLI —— 按技能类型分类生成 `iagent_` 前缀的 SKILL 与斜杠指令，安装到目标项目的 AI 工具目录（`.claude/`、`.pi/`、`.codex/`、`.opencode/`）。

架构参考 [OpenSpec](https://github.com/Fission-AI/OpenSpec) 的"模板层 → 生成层（适配器）→ 命令层"三层设计。

## 安装

### 方式一：npm 全局安装（推荐，任意目录可用 `iagent` 命令）

```bash
npm install -g mi-agent-tools
```

验证安装：

```bash
iagent --version    # 输出 5.27.0
iagent --help       # 查看全部命令
```

免全局安装、临时试用（版本号亦可省略，默认取 `latest`）：

```bash
npx mi-agent-tools@5.27.0 --version
npx mi-agent-tools init
```

卸载：

```bash
npm uninstall -g mi-agent-tools
```

### 方式二：源码本地全局安装（参与开发时用）

```bash
cd <MiAgentTools 仓库路径>

# 安装依赖并构建
pnpm install
pnpm build

# 全局链接（把 iagent 命令挂到 PATH）
pnpm link --global
```

> **前置条件**：`pnpm link --global` 要求 `PNPM_HOME` 已设置**且该目录在 PATH 中**。未满足时先执行
> `pnpm setup`，然后**重开终端 / 编辑器**——已启动的进程不会感知新写入的环境变量，会分别报
> `ERR_PNPM_NO_GLOBAL_BIN_DIR`（变量未生效）或 `The configured global bin directory ... is not in PATH`
> （PATH 未生效）。已实测确认。
>
> **提示**：pnpm 10 偶发首次 link 不生成全局 bin 软链接 —— 若 `iagent --version` 报"命令不存在"，
> 再执行一次 `pnpm link --global` 即可。已实测：链接后在任意目录（含 Git Bash / cmd / PowerShell）
> `iagent` 直接可用。

卸载全局链接：

```bash
pnpm uninstall --global mi-agent-tools
```

### 方式三：项目内直接运行源码（不装全局命令）

```bash
cd <MiAgentTools 仓库路径>
node bin/iagent.js <command>     # 效果与 iagent <command> 完全一致
```

### 方式四：目标项目本地依赖（固定版本）

在目标项目中：

```bash
# 从 npm 安装固定版本
npm install --save-dev mi-agent-tools@5.27.0
npx iagent init

# 或从本地仓库路径安装（开发联调用）
pnpm add file:<MiAgentTools 仓库路径>
pnpm exec iagent init
```

## 快速开始

```bash
cd your-project

# 生成全部技能与指令到默认工具目录（.claude/ .pi/ .codex/；OpenCode 为可选，需 --tools opencode）
iagent init

# 只生成指定工具
iagent init --tools claude,pi

# 查看已安装技能（按类型分组，多工具间去重）
iagent list

# 校验技能规范符合性
iagent validate

# 枚举项目技能并校验完整性 + 维度覆盖复核（技能基线，供探索 / 实现阶段消费）
iagent skills --json
iagent skills --json --dimension testing   # 按维度筛选（8 维度之一）

# 按类型生成新技能骨架
iagent generate --type tools --name env-check --desc "环境检查"
```

### 支持的目标工具

技能 ID 采用 canonical kebab-case：`iagent-<workflowId>`（如 `iagent-spec-explore`），
workflowId 即既有指令 id（如 `spec-explore`）。旧下划线形态 `iagent_<name>` 仅作兼容解析，
`iagent init` / `update` 会自动迁移既有产物。

| 工具 | 技能目录 | 指令产物 | 说明 |
| :--- | :--- | :--- | :--- |
| Claude Code | `.claude/skills/iagent-<workflowId>/` | `.claude/commands/iagent/<id>.md` | YAML frontmatter（name/allowed-tools/category/tags）+ Markdown |
| Pi | `.pi/skills/iagent-<workflowId>/` | `.pi/prompts/iagent-<id>.md` | Pi prompt 模板：扁平前缀、frontmatter 仅 description + 记账字段；参数经 `$ARGUMENTS` 注入；另生成 `.pi/agents/` 原生 agent 定义（orchestrator + 阶段） |
| Codex | `.codex/skills/iagent-<workflowId>/` | —（skills-only） | 仅生成技能，以 `$iagent-<id>` 引用触发（如 `$iagent-spec-apply`） |
| OpenCode V2 | `.opencode/skills/iagent-<workflowId>/` | `.opencode/commands/iagent-<id>.md` | V2 口径：指令含 `agent`/`subagent` 元数据；项目级 `.opencode/agents/` 与 `.opencode/opencode.jsonc`（`permissions`）随 init 生成。**可选（opt-in）** |

### 宿主原生编排

技能/指令产物按目标宿主**原生编排能力**生成（共享工作流协议 + 宿主适配器）：

| 宿主 | 技能加载 | 阶段委派 | 确认门 / 状态 |
| :--- | :--- | :--- | :--- |
| Claude Code | `Skill` 工具 | `Skill` / `Agent` | `AskUserQuestion` / hooks |
| OpenCode V2 | `skill` 工具 | `subagent` + 项目级 agent | `question` / `permissions` |
| Pi strict | `/skill:name` | `Agent({ subagent_type })` + `.pi/agents/` 定义 | Extension workflow / gate 工具 |
| Pi degraded | `/skill:name` | 无（本地执行，显式声明不构成委派） | 无 |
| Codex | `$iagent-<id>` 引用加载 SKILL.md | 无（本地执行，显式声明不构成委派） | 无（门以阻塞回执上报） |

**Pi 严格编排运行时**：默认安装 npm 包 `@tintinweb/pi-subagents`（latest，项目级），并在
`.pi/agents/` 生成 `iagent-orchestrator.md` 与 `iagent-<workflowId>.md`（`name` 即
`subagent_type`）。strict 需同时满足：Pi 版本兼容、运行时包已安装、所需 agent 定义可解析。
`iagent init` 默认尝试安装；任一条不满足时**不阻断**，继续生成标记为 `degraded` 的产物并写入
`.iagent/pi-runtime.json` 诊断（`nativeEntries` 列出缺失/不可解析项）。恢复 strict 可重试安装后
重新执行 `iagent update`（Pi 内需 `/reload`）。

**升级刷新语义**：`iagent init` 不覆盖已存在的技能与指令产物，升级后请执行
`iagent update`（或 `iagent init --force`）刷新。`.pi/agents/iagent-*.md` 为纯生成物，
每轮直接重建并清理不再属于生效集的 orphan，不设手改保护；用户自建 agent 不受影响。

### 工具选择配置

`iagent init` 会把本次选择的工具集回写 `.iagent/config.yaml` 的 `tools` 字段（持久化）；
`iagent update` 仅在显式传入 `--tools` 时回写，避免常规刷新意外改动持久选择：

```yaml
# .iagent/config.yaml
tools:
  - claude
  - pi
  # 注释掉 codex 即不生成 Codex 适配产物
  # 加入 opencode 才生成 OpenCode 适配产物（可选工具，默认不生成）
```

优先级：`--tools` CLI 参数 > config.yaml `tools` 字段 > 默认工具集（claude / pi / codex；**OpenCode 为可选，未配置不生成**）。

```bash
# 指定工具并持久化到 config.yaml
iagent init --tools claude,pi

# 未传 --tools：读取 config.yaml 的 tools 字段；为空或缺省时用全部工具
iagent init

# update 仅在显式指定时回写（不带则只读）
iagent update --tools claude
```

`iagent init` 会在目标项目生成 **SKILL 与斜杠指令两套入口**（Pi、Codex 工具同理）：

| 使用方式 | Claude Code | Pi | OpenCode | Codex |
| :--- | :--- | :--- | :--- | :--- |
| 斜杠指令 | `/iagent:spec-apply` | `/iagent-spec-apply` | `/iagent-spec-apply` | —（skills-only） |
| 技能触发 | 按 description 自动匹配 | 按 description 自动匹配 | 按 description 自动匹配 | `$iagent-spec-apply` |

**使用步骤**（以 Claude Code 为例）：

1. 在目标项目执行 `iagent init`
2. 打开该项目的 Claude Code / Pi / OpenCode / Codex 会话
3. 输入 `/iagent:workflow <需求>`（Codex 用 `$iagent-workflow`），或直接用自然语言描述需求
4. AI 按技能指引完成探索→提案→验证→实现→归档

常用斜杠指令对照：

| 斜杠指令 | 功能 |
| :--- | :--- |
| `/iagent:workflow` | 一站式引导工作流（探索→提案→验证→实现→归档） |
| `/iagent:auto-workflow` | 全自动管线（探索→提案→验证→自动实现→review→归档；仅 L1-L5 与流程确认门需拍板，归档前经归档确认门） |
| `/iagent:spec-update` | 修订已实现的变更（测试后发现问题：读取既有提案→偏差定位→章节回写→内联修复与验证） |
| `/iagent:debug` | 一站式调试（复现→根因→修复→回归测试） |
| `/iagent:project-init` | 初始化项目（目录结构、配置、脚手架） |
| `/iagent:test` | 生成测试（目标驱动：先写用例再通过） |
| `/iagent:commit` / `/iagent:svn-commit` | 提交变更（Git / SVN） |
| `/iagent:review` | 审查代码（R1-R9 九维：正确性 / 前端 / 后端 / 数据库 / 数据安全 / 通用安全 / 性能 / 可维护性 / 兼容性；P0/P1/P2 分级；可用于设计 / 实现 / 代码三阶段） |

> 查看当前目录用 AI 直接执行 `pwd`；查看已装技能用 `iagent list`；查看工具版本用 `iagent --version`。
> 完整的技能清单见 [技能使用说明书](docs/skills-manual.md) 或运行 `iagent list`。

### 修订已实现变更：spec-update

变更已实现、用户测试后发现问题时，用 `/iagent:spec-update <变更名> <问题描述>` 走**既有提案的增量修订通道**（六步顺序固定，全程内联，不新建变更、不复制提案）：

| 步 | 做什么 | 出口 / 护栏 |
| :--- | :--- | :--- |
| 1 前置校验 | 变更在活动区且 `tasks.md` 全勾选 | 未完成 → 指向 `spec-apply`；**已归档 → 阻断并提示新建提案**（归档目录只读） |
| 2 读取既有提案与实现 | 读 proposal / specs / design / tasks / exploration + CodeGraph 定位实现 | 不复制变更目录、不新建变更；结论须带 `文件:行` |
| 3 偏差定位 | 既有提案 ↔ 实际实现 ↔ 用户现象三方比对 | 无结论 → 三出口（补充证据 / 改用 `debug` / 返回），**不改制品** |
| 4 回写清单 → 门 → 回写 | **⛔ 破坏性改动确认门**后只改命中章节 + 快照回滚 | 门不可豁免；写失败整体回滚 |
| 5 分支准入 → 内联修复 → 验证 | `iagent/update-<change>` 分支；内联改码 + 编译与受影响测试 | 失败 → 代码保留、制品回滚，不自动 checkout/reset |
| 6 修订记录 → 合并 → 回执 | 追加 `revision.md`（含**回归证据**）+ 验证 PASS 后自动合并 | 冲突不 abort；回执 `mergeAuthorized` |

> **BREAKING（5.0.0）**：不再支持对已归档变更「复活复制为 `update-<原名>-<日期>`」（改为阻断并提示新建提案）；
> 不再产出 `capability-comparison.md`（修复前后证据改记入 `revision.md` 的回归证据行）；
> `spec-update` 不再随装注入 `spec-apply` / `spec-verify` / `test` / `debug`（实现与验证全部内联）。

```bash
# 在目标项目的 AI 会话中（Claude Code 示例）
/iagent:spec-update checkout-flow "下单后库存未扣减，重复提交会产生两次扣减"
```

> 与 `/iagent:debug` 的边界：孤立缺陷的根因排查用 `debug`；**已实现变更的提案修订**用 `spec-update`
> （`debug` 的「同步提案」只是修复后的附属动作）。边界决策见 [ADR-0003](openspec/docs/adr/0003-spec-update-boundary-with-debug.md)。

## 技能分类体系

每个技能归属一个技能类型（`init` / `impl` / `test` / `commit` / `review` / `release` / `tools` / `docs` / `spec`）。技能名格式为 `iagent_<功能名>`，类型只写入 frontmatter 的 `metadata.type`，不进入技能名。

| 类型 | 中文名 | 内置技能 | 斜杠指令 |
| :--- | :--- | :--- | :--- |
| `init` | 初始化 | `iagent_project_init` | `/iagent:project-init` |
| `impl` | 实现 | `iagent_workflow`、`iagent_auto_workflow`、`iagent_debug`、`iagent_proposal_review`、`iagent_migration`、`iagent_migration_check` | `/iagent:workflow` 等 |
| `test` | 测试 | `iagent_test` | `/iagent:test` |
| `commit` | 提交 | `iagent_commit`、`iagent_svn_commit` | `/iagent:commit`、`/iagent:svn-commit` |
| `review` | 审查 | `iagent_review`（R1-R9 九维 + 三阶段接入：设计 / 实现 / 代码） | `/iagent:review` |
| `docs` | 文档 | `iagent_feature_doc`、`iagent_requirement_doc` | `/iagent:feature-doc` 等 |
| `spec` | 规格 | `iagent_spec_explore` 等 8 个 | `/iagent:spec-explore` 等 |

> `release` 与 `tools` 类型保留在类型体系中（供 `iagent generate --type` 扩展），当前无内置技能。

安装产物结构（以 Claude Code 为例，Pi/OpenCode/Codex 目录对称）：

```text
your-project/
├── .claude/
│   ├── skills/
│   │   └── iagent-<workflowId>/SKILL.md      # Agent Skill（中文正文）
│   └── commands/
│       └── iagent/<指令 id>.md              # 斜杠指令（frontmatter + 正文）
├── .pi/                                     # Pi 工具
│   ├── skills/
│   ├── agents/                              # 原生 agent 定义（orchestrator + 阶段）
│   └── prompts/iagent-<指令 id>.md          # Pi prompt 模板（扁平前缀）
├── .opencode/                               # OpenCode 工具（可选/opt-in）
│   ├── skills/
│   └── commands/iagent-<指令 id>.md         # 斜杠指令（扁平前缀，含 $ARGUMENTS 注入）
└── .codex/                                  # Codex 工具（仅 skills）
    └── skills/
```

## CLI 命令

| 命令 | 说明 | 主要参数 |
| :--- | :--- | :--- |
| `iagent init` | 生成全部技能 + 指令到当前项目，并检测依赖（codegraph 自动安装 / ego lite 只检测） | `--tools <ids>`、`--force`、`--no-deps`、`--no-scan`、`--no-migrate`、`--onboarding` |
| `iagent list` | 列出已安装技能（按类型分组，多工具间去重） | `--json` |
| `iagent show <query>` | 查看技能详情（frontmatter / 类型 / 白名单 / 正文预览） | `--json` |
| `iagent validate` | 校验已安装技能规范符合性（frontmatter / 类型 / 命名，多工具间去重） | `--json` |
| `iagent rules` | 枚举项目规则源（`config.yaml` / `rules/*.md` / `CLAUDE.md` / `AGENTS.md`） | `--json` |
| `iagent knowledge` | 枚举项目知识源（`README.md` / `CLAUDE.md` / `AGENTS.md` / `docs/project/**` / 项目技能）及标题大纲 | `--json` |
| `iagent codegraph` | 查询 CodeGraph 锁状态并清理已死 PID 的陈旧锁产物（`status` / `cleanup`） | `--json`、`--dry-run` |
| `iagent lessons` | 教训库：记录使用中发现的问题，后续技能按类型自动加载（`add` / `list` / `verify`） | `--topic`、`--type`、`--scope`、`--json` |
| `iagent skills` | 枚举项目技能并校验完整性与维度覆盖（`.iagent` 优先、宿主目录回退） | `--json`、`--phase`、`--scope`、`--dimension` |
| `iagent update` | 更新技能到内置模板最新版（手改保护） | `--tools <ids>`、`--force`、`--no-migrate` |
| `iagent generate` | 按类型生成新技能骨架（写入 `skills/` 并安装） | `--type`、`--name`、`--desc`、`--force` |
| `iagent uninstall` | 移除 iagent 技能与指令（非 iagent 技能不碰） | `--yes`、`--purge-config` |
| `iagent completion` | 安装/卸载 shell 补全 | `<install\|uninstall>`、`--shell <bash\|powershell>` |
| `iagent config` | 查看 / 配置生效 workflow 集 | `--show`、`--set <ids>` |
| `iagent spec` | 规格驱动工作流子命令（`new` / `status` / `validate` / `conformance` / `instructions` / `archive` / `fingerprint` 等） | `--change <name>` 等 |
| `iagent version` | 按实际实现影响面判定版本等级（只读） | `--from <ref>`、`--level <major\|minor\|patch>`、`--json` |
| `iagent version bump` | 递增版本号并归档变更日志 | `--dry-run`、`--level`、`--no-changelog`、`--no-readme` |
| `iagent --version` | 显示 CLI 版本号 | — |

`version` 以「同版本 tag 或引入当前版本号的提交」为基线，读取基线之后的提交、Git diff 与
`CHANGELOG.md` 的 `[Unreleased]`，按**实际实现影响面**取最高等级：

| 等级 | 自动信号（任一命中） |
| :--- | :--- |
| major（大版本） | `feat!:` / `BREAKING CHANGE:` / `Release-Level: major`；`### BREAKING` 条目；删除技能模板或 CLI 命令、移除 CLI 注册或技能类型、移除 `package.json` 契约字段、提高 Node 最低版本 |
| minor（次版本） | `feat:` 提交 / `Release-Level: minor`；`### Added` 条目；新增技能模板、CLI 命令、技能类型或包契约字段 |
| patch（小版本） | 其余（fix / docs / refactor / test / build / chore），无信号时默认 |

`iagent version bump` 写回 `package.json`，把 `[Unreleased]` 归档为 `## [<版本>] - 日期`
（为空时按提交自动合成并提示复核），同步底部链接与 README 版本示例；`--dry-run` 只预览。
提交正文写 `Release-Level: major|minor|patch` 可显式声明等级，与自动信号冲突时取较大者。

`show` 支持完整名（`iagent_spec_apply`）、去前缀段（`spec-apply`）、前缀（`iagent_spec` / `mi`）与片段（≥3 字符，如 `migra`）匹配；
多命中时列出候选，`--json` 输出结构化详情。

`uninstall` 默认保留 `.iagent/` 配置（用户维护的 rules 不丢）；先干跑展示影响面，
`--yes` 才执行，`--purge-config` 连配置一起删。

更多：[快速上手指南](docs/getting-started.md) · [AI 代理导航（AGENTS.md）](AGENTS.md) · [变更日志](CHANGELOG.md)

`validate` 校验项：`iagent_` 前缀、frontmatter `name` = 目录名、`description` / `allowed-tools` / `metadata.type` 必填、`type` 为 9 类之一；存在 CRITICAL 时退出码 1（可接入 CI）。

`update` 保护策略：内容与内置一致 → 跳过（幂等）；产物未被改动（`generatedFingerprint`
内容指纹自洽）→ 自动升级；检测到用户手改 → 跳过并列出（`--force` 才覆盖）。
无指纹字段的存量产物回退到 `generatedBy` 版本号判定。

## 依赖自检（codegraph / ego lite）

`iagent init` 会在生成技能后检测后续功能集成所需的外部依赖（已存在则跳过，绝不升级覆盖）：

| 依赖 | 检测项 | 缺失时的行为 |
| :--- | :--- | :--- |
| [codegraph](https://github.com/colbymchenry/codegraph)（代码知识图谱） | CLI 命令可用性；用户级 MCP 注册（`~/.claude.json`） | **自动安装**：`npm install -g @colbymchenry/codegraph`；`claude mcp add codegraph -s user -- codegraph serve --mcp` |
| [ego lite](https://lite.ego.app/)（面向 AI Agent 的浏览器，web 前端 UI 自动操作验证用） | `ego-browser` 运行时可用性 | **只检测不安装**：报告「未安装（由 project-init 引导）」；安装引导在 `iagent_project_init` 的 Step 0.5，需用户确认（仅 macOS / Windows，官方 GUI 安装器 + onboarding） |

安装失败仅输出警告与手动执行命令，不阻断技能生成主流程；`--no-deps` 可跳过整个依赖步骤。

`iagent_test` 的 **UI 自动操作层**通过 ego lite 的 `ego-browser` 在真实浏览器中执行页面操作；
该层缺省关闭（`.iagent/config.yaml` 的 `testGate.uiVerification: false`），仅在显式开启或
`tasks.md` 含 `[UI测试]` 任务时执行，且环境不可用时不阻断实现与归档。

## Shell 补全

```bash
# 安装（bash + PowerShell 两个都装）
iagent completion install

# 只装某一个
iagent completion install --shell bash
iagent completion install --shell powershell

# 卸载（只删 iagent 管理的标记块，不动其他配置）
iagent completion uninstall
```

- **bash**：脚本写入 `~/.iagent-completion.sh`，`~/.bashrc` 中以 `IAGENT-COMPLETION:START/END` 标记块 source；新开终端或 `source ~/.bashrc` 后生效
- **PowerShell**：脚本写入 `Documents/PowerShell/IagentCompletion.ps1`，`$PROFILE` 中标记块 dot-source；新开窗口生效（兼容 PowerShell 5.1 与 7+）
- 补全覆盖全部 CLI 命令 + 常用选项（如 `generate --type`、`list --json`、`spec <子命令>`）

## 项目级配置（.iagent/ 目录）

`iagent init` 会在项目根创建 `.iagent/` 配置目录：

- `config.yaml`：已存在则**逐字保留**，不重生成、不覆盖你的修改
- `rules/`：常量域按最新模板常量**重建/修复**（缺失补建、旧版常量对齐），人工域区间内逐字保留

```text
.iagent/
├── config.yaml          # 项目背景 + 规则引用 + 项目技能声明
├── rules/
│   ├── coding-rules.md      # impl 域规则（每行一条，# 为注释）
│   ├── testing-rules.md     # test 域规则
│   ├── spec.md              # spec 域规则
│   └── commit.md            # 映射外类型仍在 rules/ 建 <type>.md（示例：commit）
├── skills/                  # 项目专属前后端设计与实现技能（可蒸馏生成或手写）
│   ├── frontend-design.md
│   └── backend-design.md
└── lessons/                 # 教训库：运行期反馈（技能收尾自评自动写入，按类型加载）
    └── template-generation.md
```

**config.yaml 通过 `rules` 列表显式引用规则文件**（列表项写**类型 id**（canonical）或**语义名**（等价写法），两者都生效）：

```yaml
context: |                       # 项目背景 —— generate 骨架时注入正文头部
  技术栈：JDK 17 + Spring Boot 3 + MySQL 8
  分层约定：Controller → Service → DAO

rules:                           # 引用 rules/ 下的文件，顺序即注入顺序
  - impl                     # 删除某行即停用对应规则；等价写法 coding-rules
  - test                     # 新增类型：映射外类型在 rules/ 建 <type>.md 并在此登记

tools:                           # 目标 AI 工具（iagent init/update 据此过滤生成）
  - claude                       # 删除该段或留空则回退默认工具集（claude, pi, codex）
  - pi
  - codex
  # - opencode                   # 可选（opt-in）工具：加入才生成 OpenCode 适配产物

skills:                          # 项目专属前后端设计 / 实现技能（可选；按角色分组）
  frontend:
    - frontend-design
  backend:
    - backend-design
```

规则文件格式（`.iagent/rules/coding-rules.md`）：

```markdown
# coding-rules.md 项目规则（impl 域，每行一条，# 开头为注释）
零猜测：未明确的字段、参数与业务规则一律标 [待确认] 并询问用户，禁止猜测或推迟为 todo
严格分层，禁止跨层调用；异常统一走 ErrorCode

<!-- 人工域:开始 -->
# 人工域：可自由增删规则行，自动更新逐字保留
本项目 DAO 层禁止直接拼接 SQL，统一走 Mapper
<!-- 人工域:结束 -->
```

规则文件分两段：**常量域**（头注释 + 蒸馏基线规则行，由 `iagent init` / `iagent update`
确定性维护）与**人工域**（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 之间，自动更新
逐字保留）。手写规则请一律置于人工域区间内。

- **条目形态**：`impl`（类型 id）与 `coding-rules`（语义名，带 `.md` 亦可）**等价**，解析时归一化为同一类型并按首次出现去重；无法识别的条目（如 `tr_impl`）不生效，`iagent config show` 会给出告警，配置原文保持不变
- **config 保留语义**：`iagent init` / `iagent update` 对已存在的 config.yaml 只做 **`rules:` 段的非破坏对齐** —— 管理型三类型（impl / test / spec）缺哪个追加哪个，既有条目、顺序、注释与其它段逐字保留；三类型已覆盖时零写入

`iagent generate` 生成的骨架会自动带上 `context`（引用块）与该类型被引用的 `rules`（约束列表）；
未在 config.yaml 引用的规则文件不生效。引用了但文件缺失的类型会记入 `missingRuleFiles`。

### 教训库（.iagent/lessons/）

`.iagent/lessons/<topic>.md` 沉淀**使用过程中踩过的坑**：`iagent` 的 4 个技能
（`debug` / `spec-apply` / `spec-verify-proposal` / `review`）在阶段收尾自评时，若本阶段出现过
失败、重试或修复，会经 `iagent lessons add` **自动写入**一条教训；后续技能在规则基线之后按
类型加载相关条目，避免重复犯错。

教训与既有载体**语义分离、互不替代**：

| 载体 | 语义 | 写入方 |
| :--- | :--- | :--- |
| `.iagent/rules/*.md` | 事前约束（应然） | 人写 / `project-init` 蒸馏 |
| `.iagent/skills/*.md` | 人写设计规范 | `project-init` 蒸馏 / 手写 |
| `openspec/specs/<cap>/explorations.md` | 探索期记忆 | 归档技能 |
| `.iagent/lessons/*.md` | 运行期反馈（实然） | 技能收尾自评 |

条目形态（每文件可顺序承载多条，`topic` 为 kebab-case）：

```markdown
## L-1 改模板后必须重生成快照
- **症状**：skills-parity 测试失败
- **根因**：改了 src/core/templates/ 但未重生成 skills/ 快照
- **正确做法**：pnpm build && pnpm generate:skills
- **证据**：src/core/templates/workflows/debug.ts:1
- **适用范围**：spec, impl | src/core/templates/**
- **发现于**：add-lesson-capture / apply / 2026-12-10
- **状态**：active
```

`状态` 取 `active` / `待合并` / `superseded（由 L-xx 取代）`。`add` 以「标题 + 根因」指纹去重：
完全一致返回 `duplicate`（不写盘），内容不同则新增条目并把旧条目标「待合并」，**不覆盖、不删除**
历史条目。

```bash
iagent lessons add --topic template-generation --title "..." --root-cause "..." --fix "..." --evidence "a.ts:1"
iagent lessons list --json --type spec --scope "src/core/templates/**"   # 后续技能按此加载
iagent lessons verify                                                    # 无证据 / 待合并 / 悬空取代 / 超大 topic
```

失败处置：写入 / 读取失败只记 WARN，**不会阻断**技能收尾或归档。

### 项目技能（.iagent/skills/）

`.iagent/skills/` 承载项目专属的**维度**设计与实现规范（8 个维度：`domain` / `architecture` /
`data-contracts` / `frontend` / `service` / `integration` / `testing` / `build-release`）。
`iagent project-init` 会在规则蒸馏之后，先由确定性扫描判定**项目类型**，再按「项目类型 × 维度」
覆盖矩阵逐维度**蒸馏**生成技能（C1-C6 内容完整性自检通过才落盘），也可手工编写后在
`config.yaml` 的 `skills:` 段登记：

```markdown
---
name: data-contracts            # 必须等于文件名主干（data-contracts.md）
description: 本项目数据与接口契约
phases: both                    # design | implement | both
scope: backend                  # frontend | backend | both
dimension: data-contracts       # 8 维度之一（可选；存量技能可缺省）
frameworks: [postgresql, fastapi]
source: distilled               # distilled | user
---
## 框架与版本
- FastAPI + SQLAlchemy 2.x（证据：apps/server/pyproject.toml:12）
## 目录与分层
...
## 维度关注点
- 存储结构 …（证据：apps/server/models.py:31）
```

- **项目类型（确定性）**：`src/core/project-type.ts` 由扫描基线判定
  `cli-tool` / `library` / `frontend-app` / `backend-service` / `web-fullstack` /
  `monorepo-multi-app` / `legacy-web` / `unknown`；类型写入 `.iagent/scan-baseline.json`
  （基线 v3，旧 v2 基线仍可读 → `unknown` 回退通用维度集）
- **覆盖矩阵**：`src/core/skill-coverage.ts` 给出「项目类型 × 8 维度 → 适用性 / 执行者 / 关注点」；
  `frontend` 维度由 `frontend-skill-gen` 生成、`service` 维度由 `backend-skill-gen` 生成，
  其余 6 个跨切维度由 `project-init` 第 11 步内联；**每个维度恰好一个执行者**
- **产物形态**：默认每维度一份 `<dimension>.md`（`phases: both`）；某阶段 >150 行时拆
  `<dimension>-design.md` + `<dimension>-implement.md`；单文件 ≤300 行
- **覆盖清单与复核**：蒸馏落盘 `.iagent/skill-coverage.json`；`iagent skills --json` 输出
  `coverage { projectType, expected, missing, notApplicable, legacy }` 使「全量覆盖」可核对
  （`missing` 记 WARN 不阻断；存量侧别技能归入 `legacy`，不删除不改写）
- **载体与回退**：默认 `.iagent/skills/<name>.md`；文件缺失时按 `tools` 顺序回退宿主技能目录
  `<skillsDir>/skills/<name>/SKILL.md`（`.iagent` 优先、不合并两份内容）
- **阶段与维度感知**：探索 / 排查的**设计阶段**只加载 `phases` 含 `design|both` 的技能；实现阶段
  （apply / debug fix）只加载 `implement|both`；`--dimension <id>` 可再按维度收窄。
  `skills-not-read` 只统计 implement|both（design-only 不要求），`skills-incomplete` 为 WARN
- **完整性**：`iagent skills --json` 输出 `validation`（缺章节 / 空章节 / 占位符 / 无证据规则数 /
  `nameMismatch`）；必需章节为 `框架与版本` / `目录与分层` / `维度关注点` / `设计规范` / `实现规范` /
  `约定与禁止项` / `证据索引` / `不适用项`，拆分文件可按 `phases` 把对方阶段章节标「不适用 + 依据」
- **蒸馏纪律**：证据驱动、零猜测（候选依赖 ≠ 使用）、无证据的维度不生成、失败非阻断；
  已存在文件逐份确认（重新生成 / 修改 / 跳过），人工域标记区间逐字保留

```bash
# 查看项目技能配置、路径解析、完整性与维度覆盖复核
iagent skills
iagent skills --json
iagent skills --json --dimension frontend
```

## init 后的下一步引导

首次 `iagent init`（`.iagent/` 配置刚创建）时，终端会输出按生命周期排序的使用引导：

```text
═══════════════════════════════════════════════════════
  下一步：在 Claude Code 中试试这些指令
═══════════════════════════════════════════════════════

  /iagent:tools-pwd
    在 Claude Code 中试试最简单的技能：问"当前目录是什么"
  ...
```

已初始化过的项目不重复打扰；想再看用 `iagent init --onboarding`。

## 架构

```text
src/core/templates/workflows/*.ts      模板层：技能模板（内容，中文）+ registry.ts 注册表
            │
src/core/command-generation/           生成层：格式化 + 路径解析
  ├── adapters/
  │   ├── claude.ts                    Claude Code 适配器（.claude/commands/iagent/）
  │   ├── pi.ts                        Pi 适配器（.pi/prompts/iagent-<id>.md）
  │   └── opencode.ts                  OpenCode 适配器（.opencode/commands/iagent-<id>.md）
  ├── generator.ts                     generateCommand / generateSkillContent
  └── yaml.ts                          YAML 转义
            │
src/cli/index.ts + src/commands/        命令层：iagent init / list / generate / update / spec …
```

设计要点：

- **内容与形式分离**：模板层定义工具无关的技能内容；适配器负责目标工具的路径与 frontmatter 格式
- **适配器可扩展**：新增 AI 工具只需实现 `ToolCommandAdapter` 并在 `CommandAdapterRegistry` 注册；skills-invocable 工具（如 Codex）无需适配器，仅生成技能
- **指令 id 派生**：`iagent_spec_apply` → `spec-apply`；落点按工具布局（Claude 命名空间子目录，Pi / OpenCode 扁平前缀 `iagent-<id>.md`）
- **工具选择**：`--tools` CLI 参数或 `.iagent/config.yaml` 的 `tools` 字段控制生成哪些工具的产物；init 持久化所选、update 仅显式 `--tools` 时回写；OpenCode 为可选（opt-in），未配置不生成

### 本地开发调试（修改本项目代码后）

```bash
pnpm build                  # 重新编译 dist/
node bin/iagent.js list      # 直接验证新逻辑

# 已 pnpm link --global 的场景：dist/ 是真实引用（软链接指向本仓库），
# 重新 build 后全局 iagent 命令即刻生效，无需重新 link
```

## 开发

```bash
pnpm build          # 构建（tsc → dist/）
pnpm test           # 运行 vitest 测试（2036 个用例 / 97 个测试文件）
pnpm lint           # eslint 检查（src/ + test/）
pnpm generate:skills  # 重新生成 skills/ 静态快照（改模板后必须运行）
pnpm dev            # 监听模式编译
```

工程保障：

- **本地校验链**：提交前依次执行 `pnpm build` → `pnpm lint` → `pnpm test`（Windows / Linux 双平台已验证）
- **快照防漂移**：`test/skills-parity.test.ts` 保证 `skills/` 提交内容与模板一致
- 项目自身已 dogfood：`.claude/` 目录下的技能即由 `iagent init` 生成（**本机产物，不入库** ——
  `.iagent/` / `.claude/` / `.codegraph/` / `.openspec-tmp/` 由 `.gitignore` 排除；`openspec/`
  仅放行 `changes/**` 提案制品与 `docs/adr/**` 决策记录；可提交的模板真源是 `skills/` 静态快照）

## 约束与规范

- 技能名强制 `iagent_` 前缀；frontmatter `metadata.type` 必须为 9 类之一
- SKILL 正文使用中文；`name` / `description` 保留规范标识
- `generate` 的 `--name` 必须为 kebab-case；非法类型与命名直接报错
- 覆盖已存在文件必须显式 `--force`
