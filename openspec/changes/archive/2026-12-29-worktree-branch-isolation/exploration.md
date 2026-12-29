# 探索：worktree 分支隔离流程

## Background

用户请求（原始）：

> 优化调整当前项目explore\workflow\auto-workflow\debug\update及其他变更操作流程中git分支能力调整，调整为worktree分支处理，每个workflow、auto-workflow、debug、update及explore等流程，整体流程在同一个worktree中处理，使数据在处理过程中能完整隔离

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TypeScript 5.9 + Node ≥20.19 + Commander.js 14 + Vitest 3；分层：模板层 → 生成层 → 命令层；单一真源约定；改技能模板后须 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 守则 10.5：分支隔离与合并门（工作分支 `iagent/<change-name>`、脏工作区暂停、合并门归 `destructive-change`、合并冲突不得 abort/reset --hard）；守则 10 归档自动提交窄通道；守则 1/2 模板与白名单约束 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 `openspec/changes/` Markdown；handoff 包跨阶段只读复用；就绪门 5 判定；终检顺序固定 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 与本次强相关：Git 写操作经 `src/core/git-capability.ts`；分支前缀 `iagent/`；合并冲突不得 abort / reset --hard；归档提交只暂存固定清单；技能模板正文是唯一源；路径断言归一化 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | 与本次相关：外部 CLI 用例注入 runner；改技能模板后须 `pnpm build && pnpm generate:skills`；文档锚点机械校验 |
| `CLAUDE.md` | always | 否 | 未读 | 不存在（合法终态） |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读 | ok | 同一概念只允许一个真源；业务规则落点优先 `src/core/` 内核；纯判定写成无 I/O 纯函数并注入依赖 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读 | ok | 命令层薄、内核层厚；跨域共享协议正文放 `src/core/templates/`；`src/core/` 不依赖命令层 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok | `--json` 字段需增量；`git` 命令现为 status/init/branch/merge；`.openspec-tmp/` 不进提交面 |
| `.iagent/skills/integration.md` | integration | 是 | 已读 | ok | Git 能力经 `src/core/git-capability.ts`（runner 注入）；外部进程统一 `child-process.ts`；失败降级记 WARN 不阻断主流程 |
| `.iagent/skills/testing.md` | testing | 是 | 已读 | ok | 外部命令用例注入 runner，禁止真实 spawn；纯函数内核优先单测；临时目录自建自删 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读 | ok | 改模板后 `pnpm build && pnpm generate:skills`；`skills/` 快照勿手编；版本信号采集同步 |

> `iagent skills --json --phase design` 的 `validation.status` 全部为 `ok`；本次输出 `coverage` 字段未返回（输出无 coverage 键），记 WARN，不阻断。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 优化调整当前项目explore\workflow\auto-workflow\debug\update及其他变更操作流程中git分支能力调整，调整为worktree分支处理，每个workflow、auto-workflow、debug、update及explore等流程，整体流程在同一个worktree中处理，使数据在处理过程中能完整隔离

**确认后的提示词基线**: 将当前项目各变更流程（explore / workflow / auto-workflow / debug / update 及其他变更操作流程）中的 git 分支隔离能力调整为 git worktree 隔离：每个流程从实现入口到结束在同一 git worktree（独立工作目录 + 独立工作分支）中处理，流程数据（代码、openspec 制品、`.openspec-tmp` 等）完整隔离；流程完成后合并回基准分支并清理 worktree。用户确认补充：① spec-propose / spec-apply 等需要修改文件的流程纳入；② worktree 创建时机仍从实现入口开始；③ worktree 存放在仓库内子目录，增加 `.gitignore` 策略，流程完成后合并回基准分支；④ 主工作区存在未提交改动时 worktree 流程正常处理；⑤ 归档时自动合并并移除 worktree，若有用户指令则按用户实际指令处理。

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## Codebase Findings

### Capability Exploration Memory (injected)

- `openspec/specs/git-capability/explorations.md`（`git-branch-isolation`，2026-11-23）：D1 分支粒度 = 每变更一条 `iagent/<change-name>`（debug `iagent/debug-<keyword>`、update `iagent/update-<change>`、独立 apply `iagent/apply-<timestamp>`）；D3 创建前检查 `git status --porcelain`，脏工作区暂停三出口；D5 合并点 = archive Step 7.5 之后 / debug Phase 7 / update Step 8；D6 `merge --no-ff`，冲突不 abort；D7 合并门归 `destructive-change`；D10 内核函数 + `iagent git branch|merge` 子命令；D16 apply Step 10.5 分支模式精确提交；D18 handoff `## 分支状态` 四字段（apply 写、其余只读）。边界：无 Git / detached HEAD 降级、分支已存在复用需切换、合并冲突暂停、归档后合并失败不回滚。
- `openspec/specs/git-capability-cli/explorations.md`：Git 能力经 `iagent git status|init` 确定性调用；门白名单 5 类不可扩张。
- `openspec/specs/spec-update/explorations.md`：`simplify-spec-update` 后六步内联，分支隔离复用共享渲染器。

### Discovered Files

- `src/core/git-capability.ts`: Git 能力内核（detectGit / isGitRepository / initRepository / isWorkingTreeClean:341 / currentBranch:356 / createWorkBranch:373 / mergeWorkBranch:451 / deleteMergedBranch:497 / stagePathsAndCommit:239 / push:265），全部支持注入 `GitCommandRunner`（`:20`）
- `src/commands/git.ts`: `iagent git` 命令组（status / init / branch / merge；runGitStatus:66、runGitBranch:107、runGitMerge:142、buildGitCommand:156）
- `src/core/templates/branch-isolation.ts`: 分支隔离协议单一源（renderBranchStateSection:29、renderApplyBranchAdmission:39、renderApplyBranchCommit:56、renderArchiveMergeSection:63、renderAutoMergeSection:70、renderBranchNonGoals:77、BRANCH_ISOLATION_FULL:82、BRANCH_MERGE_FULL:104）
- `src/core/templates/workflows/spec-apply.ts:436-440`: Step 5.5 后分支准入；`:525` Step 10.5 分支模式分叉
- `src/core/templates/workflows/spec-archive.ts:433`: Step 7.6 归档合并工作分支
- `src/core/templates/workflows/spec-update.ts:88`: 第 5 步分支准入；`:90` 验证后自动合并
- `src/core/templates/workflows/debug.ts:402`: Phase 4 修复起点（正文无分支准入）；`:506-508`: Phase 7 验证后自动合并
- `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts` / `spec-explore.ts` / `spec-propose.ts`: 无分支 / worktree 引用（隔离仅从 apply 开始）
- `openspec/specs/git-branch-capability/spec.md`、`openspec/specs/branch-isolated-workflow/spec.md`、`openspec/specs/git-capability-cli/spec.md`
- `test/branch-isolated-workflow.test.ts`、`test/git-command.test.ts:119`、`test/archive-auto-commit.test.ts`、`test/spec-update-skill.test.ts:218`
- `.gitignore`: `.iagent/`、`.claude/`、`.codegraph/`、`.openspec-tmp/`、`openspec/*`（仅放行 `openspec/changes/` 与 `openspec/docs/adr/`）
- `AGENTS.md` 守则 10.5（分支隔离与合并门）、`.iagent/rules/coding-rules.md:26`（Git 写操作经 git-capability.ts）

### Identified Symbols

- `createWorkBranch` (`src/core/git-capability.ts:373`): 当前用 `git checkout -b` 切换主工作区分支
- `mergeWorkBranch` (`src/core/git-capability.ts:451`): `git merge --no-ff`，`into` 时先 `git checkout`
- `deleteMergedBranch` (`src/core/git-capability.ts:497`): `git branch -d`
- `runGitBranch` / `runGitMerge` (`src/commands/git.ts:107` / `:142`): CLI 适配层
- `renderBranchStateSection` / `renderApplyBranchAdmission` / `renderArchiveMergeSection` / `renderAutoMergeSection` (`src/core/templates/branch-isolation.ts`): 四技能共享渲染器
- `currentBranch` (`src/core/git-capability.ts:356`): 基分支探测

### Pattern Matches

- 注入 runner 范式：`GitCommandRunner` (`src/core/git-capability.ts:20`) — 测试无真实进程
- 协议单一源渲染：`src/core/templates/branch-isolation.ts` 被 apply / archive / debug / update 四模板插值
- 门白名单 5 类不可扩张：`src/core/host-orchestration/protocol.ts`、`test/branch-isolated-workflow.test.ts:93`

## Analysis

### Deep Analysis Trigger

- Triggered: Yes
- Reason: 输入含「优化 / 调整」修改意图（Scope.Modify），且基础扫描命中既有分支内核与四技能模板
- Scope: `src/core/git-capability.ts`、`src/commands/git.ts`、`src/core/templates/branch-isolation.ts`、`spec-apply` / `spec-archive` / `spec-update` / `debug` / `workflow` / `auto-workflow` / `spec-explore` / `spec-propose` 模板、相关 specs 与测试

### Security Findings

- Semgrep MCP 未暴露 → 跳过（不阻塞）

### Architecture Flow

```text
CLI 层: iagent git status|branch|merge (src/commands/git.ts)
   ↓
内核层: git-capability.ts (detect/init/createWorkBranch/mergeWorkBranch/deleteMergedBranch)
   ↓
模板层: branch-isolation.ts 渲染器
   ↓
四技能: spec-apply / spec-archive / spec-update / debug (references/branch-isolation.md + 主文件插值)
   ↓
编排器: workflow / auto-workflow（Phase 4 委派 apply，Phase 5 归档）
```

### Business Flow

```text
apply Step 5.5 门 → 分支准入(脏检查→create branch)→ handoff 写 ## 分支状态 → Step 6 批调度
→ Step 10.5 精确提交到工作分支 → 编译/测试/一致性 → 父流程验证
archive Step 7.5 提交 → Step 7.6 合并门(merge → delete branch, 推送) → Step 8 摘要 → Step 9 清理
debug Phase 4 修复(无准入) → Phase 7 验证 PASS → 自动合并(mergeAuthorized/mergeResult)
spec-update Step 5 分支准入 → 内联修复/验证 → Step 6 自动合并
```

## Implementation Deep-Dive

### Design Rationale

- 分支能力放在 `src/core/git-capability.ts`，全部命令经注入 `GitCommandRunner` 执行，测试注入 mock 而非真实 spawn（`src/core/git-capability.ts:20`，testing.md 约定）。
- 分支协议正文提取为 `branch-isolation.ts` 单一源渲染器，四技能插值引用（AGENTS.md 守则 10.5；`src/core/templates/branch-isolation.ts:1-10`）。
- 门白名单固定 5 类、`GATE_SKIP_IDS` 不放宽合并门（AGENTS.md 守则 10.5 ②；`test/branch-isolated-workflow.test.ts:93`）。

### Constraints

- 技能主文件预算：行数 ≤500 且字符数 ≤24,000（`test/skill-size-budget.test.ts`）→ 新增协议正文需下沉 `references/`。
- 改模板后必须 `pnpm build && pnpm generate:skills`（AGENTS.md 守则 1）。
- `.iagent/`、`.claude/`、`.codegraph/`、`.openspec-tmp/`、`openspec/specs/**`、`openspec/explorations/**`、`openspec/CONTEXT.md` 均被 `.gitignore` 忽略（`.gitignore:20-44`）→ 新 git worktree 检出不会含这些本机/未跟踪数据（关键约束，见边界场景）。
- 归档合并门归 `destructive-change`，不可豁免、MUST NOT 被 `gate-skip` 跳过（AGENTS.md 守则 10.5 ②）。

### Trade-offs

- worktree 存放在仓库内子目录（用户已确认）：便于路径相对化与清理，但需 `.gitignore` 策略且需防被扫描/提交；置于 `.iagent/worktrees/` 可复用既有忽略规则，置于 `.worktrees/` 需新增忽略条目。
- 创建时机从实现入口开始（用户已确认）：保持探索阶段轻量，但 propose 阶段如需写制品且纳入隔离，则需明确 propose 是否属于「实现入口」并解决跨主/工作区文件迁移与未跟踪数据种子化问题。

### Pattern Usage

- 协议单一源渲染函数 + `references/*.md` 下沉（`branch-isolation.ts`）
- CLI `--json` 确定性输出供技能正文解析（`git-capability-cli` 规格）
- 失败降级 `branchMode=none` + WARN 不阻断（`test/branch-isolated-workflow.test.ts:68`）

### Historical Context

- `git-branch-isolation` 变更（2026-11-23 归档）：引入工作分支 `iagent/<change-name>`、分支状态四字段、合并门、debug/update 自动合并（`openspec/specs/git-capability/explorations.md`）。
- 此前 `add-git-integration`（2026-11-22）：Git 能力内核与 `iagent git status|init`。

### Implicit Assumptions

- 当前流程假设主工作区即流程工作区，且 `openspec/` 数据位于同一目录。
- 当前 debug 正文缺少分支准入段（仅 Phase 7 自动合并），`branchMode` 依赖外部/上游写入（发现缺口，需在方案中补齐或统一由 worktree 机制承载）。

## 功能流程图

```mermaid
flowchart TD
    N1["流程入口判定与 Git 探测"] --> N2["创建/复用 worktree + 种子化数据"]
    N2 --> N3["在 worktree 内实现 / 修复 / 验证并落证据"]
    N3 --> N4["写 handoff 分支状态（含 worktreePath）"]
    N4 --> N5["合并回基分支"]
    N5 --> N6["移除 worktree 与流程工作区清理"]
    N1 -. "无 Git / 非仓库 / detached HEAD" .-> N7["降级 branchMode=none + WARN（主工作区执行）"]
    N7 -.-> N6
    N2 -. "创建失败 / 非法名" .-> N7
    N2 -. "已存在" .-> N3
    N5 -. "冲突或主工作区脏 / 当前分支≠baseBranch" .-> N8["暂停列清单，保留 worktree 与分支"]
    N6 -. "移除失败" .-> N9["WARN + 残留路径，不阻断"]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 判定流程实现入口并探测 Git 状态 | 流程进入实现入口（propose/apply/update/debug 各自入口） | `src/core/templates/branch-isolation.ts:39`、`src/commands/git.ts:66`；`debug.ts:402` 与 `spec-propose.ts` 入口为 [新建] | 无 Git / 非仓库 / detached HEAD → N7 |
| N2 | 创建/复用 worktree 与工作分支 `.worktrees/<name>`，种子化 `.iagent/`+`openspec/`、链接依赖目录 | N1 探测通过 | [新建] `src/core/git-capability.ts` worktree 能力 + `src/commands/git.ts` `worktree` 子命令（现状 `createWorkBranch:373` 为 checkout -b，需改造）；`.gitignore` 追加 `.worktrees/` | 已存在（校验分支一致）→ N3；创建失败/非法名 → N7；种子化失败 → WARN 继续 |
| N3 | 在 worktree 内执行实现/修复/验证，写证据到 worktree 内 `.openspec-tmp/` | worktree 就绪；流程内读写与 cwd 以 worktreePath 为根 | `spec-apply.ts:436`、`spec-update.ts:88`、`debug.ts:402`（均改为 worktree 根）；`branch-isolation.ts:56` 提交语义 | 编译/测试/一致性失败 → 暂停或修复循环，不回滚 worktree |
| N4 | 写 handoff `## 分支状态`（`branch` / `baseBranch` / `worktreePath` / `branchMode=worktree` / `createdAt`）并跨阶段只读复用 | N2/N3 完成 | `src/core/templates/branch-isolation.ts:29`、`src/core/templates/workflows/spec-apply.ts:438`、`openspec/specs/branch-isolated-workflow/spec.md` | 段缺失或旧 `work-branch` → `branchMode=none` + WARN，不猜 worktreePath（BS7） |
| N5 | 合并回基分支（归档默认自动 / debug、update 验证 PASS 自动 / 用户指令优先） | 流程收束；主工作区当前分支 = baseBranch | `src/core/templates/workflows/spec-archive.ts:433`、`branch-isolation.ts:63,70`；改造为 `git -C <mainRoot> merge --no-ff <branch>` + 自动合并移除 | 冲突 / 主工作区脏 / 当前分支≠baseBranch → N8 |
| N6 | 移除 worktree（`git worktree remove`）、删除已合并分支、清理 `.openspec-tmp/` | N5 合并成功或降级 none 跳过 | `src/core/templates/workflows/spec-archive.ts` Step 9 清理区；[新建] worktree remove 调用 | 移除/清理失败 → N9 |
| N7 | 降级在主工作区照常执行（`branchMode=none`） | 无 Git 或创建失败 | `src/core/templates/branch-isolation.ts:42-45`（降级路径）；`test/branch-isolated-workflow.test.ts:68` | — |
| N8 | 合并受阻暂停：列冲突/失败清单，保留 worktree 与分支 | N5 冲突 / 主工作区脏 / 分支漂移 | `src/core/templates/branch-isolation.ts:64`（不 abort 约束） | 用户处置后重试 N5；MUST NOT abort/reset/stash |
| N9 | 清理失败只记 WARN + 残留路径 | N6 移除失败 | `src/core/templates/workflows/spec-archive.ts:449` 清理失败处置 | 不阻断流程 |

> 已通过流程最终确认门（2026-12-29 用户确认）—— 本流程图作为 propose / verify 的流程基准（`flowBaselineConfirmed=true`）。
> 节点证据：带 `[新建]` 者为本次变更新增能力；其余为既有代码改造。

## Questions

- Q1（提示词校验门）：哪些流程纳入？ → A：spec-propose / spec-apply 等需要修改文件的流程纳入。
- Q2（提示词校验门）：worktree 创建时机？ → A：仍从实现入口开始。
- Q3（提示词校验门）：存放位置与收束？ → A：仓库内子目录，增加 `.gitignore` 策略，流程完成后合并回基准分支。
- Q4（提示词校验门）：主工作区有未提交改动？ → A：worktree 流程正常处理。
- Q5（提示词校验门）：移除与合并落点？ → A：归档时自动合并移除；如果有用户指令，按用户实际指令处理。
- Q6（grill 批量 1：L1-L3）：L1 意图（入口落点 / 特殊流程 / 归档合并语义）、L2 方案（路径与 .gitignore / 种子化 / CLI / 状态载体）、L3 异常（无 Git 降级 / 已存在与失败 / 脏状态与合并）整批确认 → A：确认，按建议继续。
- Q7（grill 批量 2：L4-L5）：L4 无跨决策硬冲突（既有规格差异属变更范围）；L5 边界场景 BS1-BS10 确认 → A：确认，按建议继续，进入流程图确认门。
- Q8（流程最终确认门）：功能流程图（N1-N9）与节点清单确认 → A：确认，按流程图继续。
- Q9（探索收束）：聚合一致性门扫描 D1-D16，0 个硬冲突（D1 与 D7 的 explore 范围已按 D2/D7 收敛为「独立 explore 不创建 worktree，后续 propose/apply 入口创建」）；CONTEXT.md 校验同步新增术语 3 条。

## 术语表

> 已有术语（自 `openspec/CONTEXT.md` 注入，共 261 条，完整定义以 CONTEXT.md 为准）：

| 术语 | 定义 | 避免使用 |
| --- | --- | --- |
| spec 技能 | iagent 中规格驱动工作流的技能类别：type='spec'，技能名 iagent_spec_* 前缀，含 explore/propose/apply/archive/bulk-archive/verify/verify-proposal 七个技能。 | spec skill（英混）、openspec 技能 |
| iagent spec 命令组 | iagent CLI 的 spec 子命令（new / status / instructions / archive），自研实现，替代对 openspec CLI 的依赖。 | spec CLI、openspec CLI 命令（迁移后语境） |
| 变更（change） | openspec/changes/&lt;name&gt;/ 下的规格驱动工作单元，含 proposal/design/specs/tasks 等 artifact。 | 任务、issue |
| artifact | 变更内的制品文件（proposal / specs / design / tasks），存在 requires 依赖顺序，由依赖图拓扑排序决定生成次序。 | 文档、deliverable |
| delta spec | 变更内 specs/&lt;capability&gt;/spec.md 的增量规格（ADDED/MODIFIED/REMOVED/RENAMED 标注），归档时合并到主 spec。 | 增量文档 |
| 主 spec | openspec/specs/&lt;capability&gt;/spec.md 能力规格，delta spec 的合并目标。 | 规格主文件 |
| 探索文件 | openspec/explorations/*.md 是探索期的**暂存**探索记录；提案生成时**移动**（非复制）为变更目录的 exploration.md，移动成功且目标校验通过后删除暂存区源文件（流程中只保留一份）；移动失败保留源件。MUST NOT 追溯搬迁或删除规则生效前的历史文件。 | 探索文档 |
| 能力探索记忆 | openspec/specs/&lt;capability&gt;/explorations.md 归档时累积的决策/术语/边界记忆，冲突时标"已过时"不删历史。 | 能力记忆 |
| 依赖图 | iagent CLI 内置硬编码的 spec-driven artifact requires 关系（proposal→specs/design→tasks）与拓扑顺序。 | build graph、schema.yaml（iagent 不读取） |
| 前置验证门 | spec-verify-proposal 技能的量化评分机制（D1-D5 核心维度 + D6-D10 条件维度，统一 90% 阈值），在提案后、实现前执行，被 spec-propose 引用。 | verify-before-apply（源项目旧名）、D1-D9（已废止的维度子集表述） |
| 后置验证 | spec-verify 技能的 Completeness/Correctness/Coherence 三维度检查，在实现后、归档前执行。 | verify-change（源项目旧名） |
| workflow | iagent 可安装的技能+指令成对单元，id 由技能名派生（去 `iagent_` 前缀 + 下划线转连字符，如 `iagent_spec_explore` → `spec-explore`），共 27 个。技能名中的类型段非必需——类型语义以 frontmatter `metadata.type` 为准，名字可省略类型段（如 `iagent_release_package` → `release-package`，type 仍为 `tr_release`）。 | 工作流（歧义时）、workflow id 混用技能名 |
| 默认集 | `.iagent/config.yaml` 未配置 `workflows` 时的生效 workflow 集（DEFAULT_WORKFLOWS，8 项：tr-init-project + tr-test-generate + spec 全 6）。 | core profile（OpenSpec 概念，iagent 不用）、基础集 |
| workflows 字段 | `.iagent/config.yaml` 中声明本项目要安装哪些 workflow 的列表字段，与 rules 字段正交（rules 管规则注入，workflows 管装哪些）。 | profile 字段、workflows 配置项（口语混称） |
| 依赖注入 | 生效 workflow 集的自动补全机制——选了 spec-propose 自动补 spec-verify-proposal，选了 spec-archive 或 spec-bulk-archive 自动补 spec-verify，选了 tr-impl-auto-migration 自动补 tr-docs-feature-doc 与 tr-impl-migration-check；spec-apply 不注入。 | 自动补全（过于宽泛）、隐式依赖 |
| 迁移技能套件 | 从源项目（OpenSpec）迁移的三个可选扩展技能——tr-docs-feature-doc（源项目扫描生成需求文档，type tr_docs）、tr-impl-migration-check（迁移后六层一致性检查）、tr-impl-auto-migration（一站式迁移编排），均不入默认集，经 workflows 字段勾选或依赖注入安装。 | migration skills（英混）、OpenSpec 技能（源项目语境） |
| 提示词校验门 | 5 个工作流技能（explore / workflow / auto-workflow / debug / genfull）在探索动作之前执行的入口校验——按清晰度维度自检用户输入，清晰则一句话复述理解后直通（零打扰），不明确则先做提示词优化（输出【优化后提示词】与【优化说明】，推断项标 [推断]、未知项标 [待确认]）并阻塞等待用户确认或修改；调试技能改用缺陷五维。文本单一源为 `src/core/templates/prompt-gate.ts`，构建期内联进 5 个技能正文。 | 提示词门（口语简称）、与蒸馏确认门混淆（后者是 auto-migration 内部的需求蒸馏）、与前置验证门混淆（后者是制品评分机制） |
| 提示词基线 | 经提示词校验门确认后的提示词版本，与「原始提示词」一并写入探索产物的 `## 提示词基线` 段；下游（提案 / 设计 / 规格 / 任务）以基线为唯一语义来源，基线变更须回到校验门重新确认。保留原始提示词供审计优化是否篡改用户意图。 | 优化后提示词（仅指门的输出物，非落盘产物）、需求基线（无此术语） |
| 清晰度维度 | 提示词校验门的判定维度集——需求版六维（目标 / 对象 / 范围 / 约束 / 验收 / 歧义），缺陷版五维（症状 / 复现步骤 / 期望 vs 实际 / 环境 / 歧义）；其中不计入硬不明确判据的维度（需求版的约束与验收、缺陷版的环境）缺失时不阻断。 | 检查清单（过于宽泛）、歧义等级（含义不同） |
| B组架构融入检查 | 迁移检查中叠加的三项架构一致性检查——C11 残留源项目错误处理体系（P0）、C12 重复实现目标项目已有工具（P1）、C13 分层/命名/目录约定一致性（P2），与 C1-C6 对抗检查互补，语言无关表述。 | B组检查（无上下文简称）、group-B checks |
| reconcile 扫描 | init/update 检测已安装但不在生效集内的 iagent 产物，保留不删仅输出提示（引导 iagent uninstall 或手动删除）。 | 对账（口语）、自动清理（行为相反） |
| 批量归档技能 | iagent_spec_bulk_archive（从 OpenSpec bulk-archive 迁移），单次操作批量归档多个已完成变更——多选、批量状态收集（并行只读子代理 ≤3）、spec 冲突代码库证据三分支裁决、三阶段分层并行归档（失败隔离）、ARCHIVE-INDEX 主代理单点更新、CodeGraph 项目级单次同步；不入默认集，经 workflows 勾选安装（依赖注入 spec-verify）。 | bulk-archive（源项目旧名）、批量归档命令（它是技能非 CLI 子命令） |
| 双模板漂移 | spec-*.ts 中 skill instructions 与 command content 两份手工维护字符串产生内容不一致的现象（2026-09-14 对比 OpenSpec v1.1.20 时实录 4 处，含 1 处防护语句缺口），由 AGENTS.md 修改守则第 7 条约束双写。 | 模板漂移（口语）、template drift |
| 单一 prompt 源 | 防漂移方案——模板正文仅维护 skill 版一份作为唯一源，command 压缩版由代码从源派生生成，消除手工双写。2026-09-14 决策接受，2026-09-16 随 refactor-spec-workflow-template-single-source 归档落地（command 版由 derive-command.ts 派生）；2026-10-17 随 improve-template-language-consistency 由 8 个模板（project-init + 7 spec）**全量收束至 20 个内置配对**。 | 单源模板（口语）、single prompt source |
| 派生函数 (deriveCommandContent) | `src/core/templates/derive-command.ts` 的纯函数——输入 skill instructions 唯一源正文，按段落级 HTML 注释标记 `<!-- CMD:SKIP -->` / `<!-- /CMD:SKIP -->` 裁剪仅 skill 版可见段落、未标记段落默认保留进 command 版（fail-safe，防漏标致防护语句缺失），输出时剥离全部标记注释。**全部 20 个内置配对**的 command content 均由此派生（2026-10-17 起全量收束），模板派生一致性测试（test/template-derivation.test.ts）保证源码无第二份手工正文。 | 派生器、command 生成器（那是 command-generation 产物层，非模板派生层） |
| skip_specs | 变更在 `.openspec.yaml` 声明的可选布尔字段（缺省 false），对齐源项目 OpenSpec v1.1.20 语义。声明时 specs artifact 视为 `skipped` 满足态（与 done 等价满足下游依赖但不创建 delta spec 文件），适用于纯代码/纯文档变更；声明但 specs/ 下仍存在文件时报 conflict 态。 | 跳过 specs（口语）、skip-specs（连字符形式） |
| 提案 | OpenSpec 变更的 proposal.md artifact，自动打包技能第3部分（升级信息归集）的变更来源输入——从提案的 design/tasks 抽取 SQL 与配置说明，与打包产出文件交叉归集。 | 提案文档（口语）、proposal（英混时与 artifact 概念混） |
| 功能流程图 | 探索阶段产出的结构化中间制品（探索产物 `## 功能流程图` 段）——Mermaid 流程图 + 关键操作节点清单表，描述**被探索功能自身的业务操作/处理流程**；经流程最终确认门确认后成为 propose / verify 的流程基准。5 个技能中 4 个流程技能强制产出，`iagent_spec_explore` 条件触发（无流程时记"本次无功能流程"直通）。 | 流程图（无上下文简称）、业务流程图（那是 tr-docs-requirement-doc 从 design.md 派生的下游表达）、架构图 |
| 关键操作节点 | 功能流程图中的最小可验证操作单元（一次用户操作 / 业务判定 / 数据写入 / 外部调用），节点 id 形如 `N<序号>` 在 Mermaid 图与清单表中稳定一致，且**必须**可追溯代码证据（`文件:行`）；新建功能节点标 `[新建]` 并写明预期产物，不要求预测文件路径。 | 步骤（口语）、任务（与 tasks.md 混淆） |
| 流程最终确认门 | 探索阶段末尾对功能流程图与节点清单的阻塞确认门，确认后制品成为流程基准；复用提示词校验门的四条出口模型（确认 / 修改 / 拒绝后按原理解继续 / 显式授权按推断继续），MUST NOT 死锁。 | 确认门（与提示词校验门混淆）、流程图门（口语简称） |
| 节点覆盖度 | `iagent_spec_verify_proposal` 新增的量化维度——design / tasks 覆盖的节点数 ÷ 流程图总节点数；判定优先按节点 id 显式标注（tasks 任务标 `[N4]`），未标注时允许 AI 语义等价判定；纳入 90% 统一阈值、同权重。无 `## 功能流程图` 段的变更该维度 SKIP（不计入分母）。 | 覆盖率（过于宽泛）、流程覆盖（语义不清） |
| 流程基准 | 经流程最终确认门确认的功能流程图制品，作为**独立于提案自身**的交叉验证锚点——区别于 D9（Business Steps，检查提案自身是否拆解复杂操作的"自证"），流程基准提供"他证"。 | 基线（与提示词基线混淆）、流程图基线 |
| 缺陷链路 | `iagent_debug` 的功能流程图变体（探索产物 `## 功能流程（缺陷链路）` 段）——只列缺陷相关节点（前置条件 → 触发 → 异常 → 根因），新增 `🔴异常` / `🟠根因` 标记列；验证口径为修复方案与回归测试是否覆盖"异常节点 + 根因节点"，而非全节点覆盖度。 | 缺陷流程（口语）、复现步骤（那是 debug Phase 1 强制复现的另一产物） |
| 排查深度分级 | `iagent_debug` Phase 2 在常规查询（2.2.1–2.2.3）之后、深度探索之前，按 bug 大小与影响范围选定排查路径的判定步骤（编号 `2.2.3.5`，十进制插入不重排既有编号）。属**事前**判定，区别于原 2.2.4「未定位根因才升级」的事后触发。 | 分级门（口语）、探索深度（易与 `iagent_spec_explore` 的探索阶段混淆） |
| 轻量路径（路径 A） | 排查深度分级判为小范围/根因显式时采用的路径——止步于 2.2.1–2.2.3 常规查询，不执行 6 维根因深度分析。仍须产出 2.5 缺陷链路图（与分级解耦）。 | 快速路径、简化模式 |
| 深度路径（路径 B） | 排查深度分级判为大范围/跨模块/根因不明时采用的路径——进入 2.2.4 执行 `codegraph_explore` + 6 维根因深度分析。触发信号三条：爆炸半径超阈 / 跨 ≥2 模块 / 2.2.2 未一步定位根因；CodeGraph 不可用时信号 (a) 降级为 Grep 代理指标，分级仍生效。 | 重路径、完整模式 |
| 升级兜底 | 原 2.2.4 的事后触发条件（常规查询未定位单一高置信根因）在分级改造后的角色——作为轻量路径的纠偏出口。**不是独立步骤**：其内容即 2.2.4 深度探索本身，仅触发条件扩展为「深度信号 ∨ 轻量路径未定位根因」。 | 2.2.5（不存在该编号）、兜底步骤（会诱发误建空步骤） |
| 归档生成制品 | `需求文档.md` 的归档步骤 4.8 是兼容分支：变更没有显式文档状态且文件缺失时，为历史变更非交互生成；文档已存在时就地增量对齐并保留人工域。父 workflow 明确记录 `skipped-by-user` 时 MUST NOT 因文件缺失自动补生成；已确认生成但首次调用失败时记 WARN，archive MUST NOT 静默重试。新 workflow / auto-workflow / debug 在验证后由父编排提供生成确认桥。 | 默认归档生成、提案验证后无确认自动生成 |
| 人工域 | `需求文档.md` 中由人工填写、重生成时 MUST NOT 覆盖的段落——`## 基本信息`（需求编号/需求名称/交付时间，含占位符状态）与 `## 八、评审记录`；其余一~七章节由制品重新派生。保护动作生效于 `iagent_spec_archive` 归档的预归档需求文档生成检查点（步骤 4.8），`iagent_spec_bulk_archive` 的 a.6 同语义。界定方式已推广为**显式标记** `<!-- 人工域:开始 -->` / `<!-- 人工域:结束 -->`（见「人工域标记」条，用于项目知识文档）；按章节的既有界定**仍然适用**于需求文档（`iagent_spec_archive` 的步骤 4.8）。 | 手填段、只读段 |
| 就地增量对齐 | `iagent_spec_archive` 归档生成步骤的「已存在」分支在需求文档**已存在**时直接改写该文件的更新方式（`iagent_spec_bulk_archive` 的 a.6 同语义）——人工域逐字保留，一~七按当前制品重新派生；区别于调 `iagent_requirement_doc` skill 重生成（其侧规则为"目标已存在则静默覆盖"）。 | 覆盖重生成（指 skill 侧静默覆盖行为）、合并（易与 git merge 混淆） |
| 测试层级（Test Level） | `iagent_test` v3.1 新增的判定维度，取值单元测试（Unit）/ 功能级测试（Functional），与**语言/框架 schema 路由正交**——语言维度决定"用什么框架写"，层级维度决定"测到哪一层"。判定依据按序命中：功能入口 → 功能级；跨 ≥2 组件协作 → 功能级；其余 → 单元。项目缺功能级工具链（Java 无 `spring-boot-starter-test`、Node 无 `supertest`）时降级为单元并提示，MUST NOT 生成无法运行的代码。 | 测试类型（易与框架类型混淆）、测试范围 |
| 该不该测闸门 / 不测清单 | `iagent_test` v3.1 在场景设计**之前**的判定环节，含一份不测清单（纯数据类的取值读写方法、无分支的转发方法、私有方法、框架生命周期回调、自动生成的代码）。落入清单的目标不进入 BCDE 场景设计，且 MUST 输出"已评估、判定不生成测试"的结论与依据——**不得静默跳过**，使"没写测试"与"没评估过"可区分。 | 测试豁免（暗示豁免权而非判定结论） |
| 用例优先级分级 | `iagent_test` v3.1 的用例三级标注——P0 核心业务链路（必生成）/ P1 常规业务（默认生成）/ P2 边界补充（**需显式确认才生成**）。分级**影响生成决策**而非仅作标注，是把"减少低价值用例"落成机制的执行手段。 | 用例权重（易误解为执行顺序） |
| 覆盖度度量 | `iagent_test` v3.1 在运行验证后输出的度量，走两条路径——优先**实测**（Java JaCoCo / Node c8 或 coverage），无工具链时降级为**静态「规格场景 → 用例」映射矩阵**。降级结果 MUST 显式标注"未实测覆盖度"，MUST NOT 被表述为实测数据；两种路径都必须列出未覆盖清单，MUST NOT 仅给百分比。 | 覆盖率（易被误读为仅指实测行覆盖） |
| `[测试]` 任务标签 | tasks.md 的一等任务类型标签，与 `[代码]` / `[DB脚本]` / `[使用说明]` 并列四类。带**层级**（`[单元]`/`[功能]`）与**优先级**（`[P0]`/`[P1]`/`[P2]`）子标注，形如 `- [ ] [测试][单元][P0] 3.1 ...`。`tr-commit-push` 早已按该标签工作，但此前无任何模板产出它——2026-09-28 由 `improve-tr-test-generate-case-rationalize` 拉通三处口径。归档摘要的补充标注按**标签白名单**识别（MUST NOT 用"收集所有方括号"实现，否则子标注会被误收为任务类型）。 | 测试任务（泛指）、`[单元]`/`[P0]` 当作独立任务类型 |
| 测试执行关卡 | `iagent_spec_apply` 在编译检查（Step 8，保持 `-DskipTests`）**之后**新增的独立关卡（Step 9）。与编译检查**刻意分离**——编译失败是硬错误，测试失败可能是存量红/断言不符/环境问题，需不同处置分支。判定边界为**仅变更范围**（`[测试]` 任务产出 + 变更文件的既有测试）：范围外存量失败仅 WARN 不阻塞（存量已红的项目很常见，全量判定会让关卡不可用而促使绕过）；范围内失败自动修复重试上限 3 次后暂停且不进入归档；项目无测试框架时降级 WARN 跳过。`tr-impl-auto-workflow` Phase 4 继承并自动通关。 | 测试门（易与确认门混淆）、全量测试检查 |
| 派发单元（dispatch unit） | `iagent_spec_apply` 批次调度中由一个子代理串行实现的同组任务集合（同 `group` 标签的任务聚合而成）；并发上限约束的是同时运行的**派发单元**数。2026-09-28 由 `improve-workflow-subagent-resource-sharing` 首次写入规格（此前派发协议零规格覆盖）。 | 任务组（易与 tasks.md 的 `group` 字段混淆）、子代理（那是执行者，非任务集合） |
| 共享上下文包（context pack） | 协调者在首次派发前**一次性**产出的紧凑上下文制品 `context-pack.md`，落于流程级临时工作区 `.openspec-tmp/apply-<change-name>/`；含六节 —— `## 变更摘要` / `## 契约` / `## 规范要点` / `## 文件归属表` / `## Codebase 摘要` / `## 已产出（跨单元可见）`。**子代理的唯一必读制品**；产出后只追加登记表，不重产整包。 |  |
| 产出登记表（output ledger） | 上下文包内的 `## 已产出（跨单元可见）` 节——每批完成后协调者**追加**该批产出文件与公开签名，使后续批次子代理无需重扫代码即可获知前序产出（消除跨波次重复探索）。 | 进度表（那是 tasks.md 的职责）、变更日志 |
| 回执最小化 | 子代理的单元完成回执固定四列 `<任务 id> \| <状态> \| <产出文件> \| <公开签名>`，**MUST NOT 粘贴代码正文**；失败任务仍 MUST 含失败原因摘要。其中**公开签名**指该单元产出中可被其他单元引用的符号签名（函数/方法/类型/接口/导出常量/CLI 命令），无则记「无」（不留空、不编造）。 | 完成报告（易理解为含详述） |
| 共享指令前缀 | 调度指令结构中**单元无关**的部分（包路径 / `## 规范要点` 引用 / 回执格式 / 禁止项）固定置于前缀位，单元差异（本单元任务清单）后置，使前缀在同一流程内跨派发**字节一致**（为提供方前缀缓存创造条件，不承诺命中）。 | 模板（那是载体，非结构约定） |
| 包缺口回执 | 子代理发现上下文包未覆盖其所需信息时，补查后 MUST 在回执中回报的字段——列出"缺什么、补查了什么"；协调者据此回填包（回填失败仅 WARN 不阻断）。同时确立**包是制品的蒸馏视图而非替代品**——缺项时 MUST 补查制品本身，MUST NOT 凭包猜测字段或契约。 | 异常报告（那是失败路径） |
| 探查摘要（investigation digest） | `iagent_debug` 的流程级探查缓存 `.openspec-tmp/debug-<keyword>/investigation-digest.md`（`<keyword>` 为调试主题的 kebab-case 关键词，与探索文件关键词同规则）——Phase 2 起始**先读复用**、仅做**增量查询**、逐步骤**增量写入**；修复改动代码后受影响范围标 `> 已失效（由 <bug 标识> 修复改动代码）` 并重新查询；Phase 7 收尾统一清理。**仅为流程内缓存**，不替代诊断记录与 Phase 6 对 `exploration.md` 的持久化。 | 诊断记录（那是 Phase 6 的交付物）、排查缓存（口语） |
| 工具调用白名单（allowed-tools 白名单） | 技能与斜杠指令 frontmatter 的 `allowed-tools` 取值，是 Claude Code 的**权限放行清单**——列出的工具在该技能/指令被调用的那一轮免审批直通；**未列出的工具仍可调用**（只是需要审批），故它不是限制清单。按「只读检索 + 调用类扩展（CodeGraph MCP / `Skill(...)` 委派 / `Agent, Task` 派发）+ 技能专有条目」三层组合，共享常量单一源为 `src/core/templates/tool-whitelist.ts`；指令侧由 `getCommandTemplates()` 从配对技能单点回填。 | **与「归档标签白名单」混淆**（后者是 tasks.md 任务类型标签的识别白名单，见 spec-workflow-skills 能力规格）、权限白名单（口语，易与 deny 段混淆） |
| 会话级权限载体 | 项目 `.claude/settings.json` 的 `permissions.allow`，由 `iagent init` / `iagent update` 从技能模板白名单汇总后**非破坏合并**写入（`src/core/permissions.ts`）。存在的理由：frontmatter 的授权**仅覆盖调用当轮**、用户下一条消息即释放，跨轮次长管线需要会话级放行。语义为「不删既有条目、不碰 `deny`、过滤 `Bash(*)` 一类全量放行条目、既有文件非法 JSON 时保留原文件仅告警、幂等」。 | 全局权限（它只作用于本项目的会话，非全局）、白名单文件（载体是设置文件的 allow 段，非独立文件） |
| 项目扫描（project scan） | `iagent init` 与 `iagent_project_init` 协同的「项目知识文档沉淀」能力总称，含**确定性预扫描**（CLI 侧）与**语义扫描**（技能侧）两段，产出五类文档 + 索引 + `AGENTS.md`。 | 项目分析、代码扫描（歧义，易与 codegraph 索引混淆）、与 **reconcile 扫描**混用 |
| 确定性预扫描（deterministic pre-scan） | `iagent init` 由纯 Node 代码执行的**机器可判定事实**提取（标志文件 / 构建设施 / 目录骨架 / 依赖清单 / 配置键名 / 路由声明位置），产出**扫描基线**。不做语义判定、不执行项目内脚本、**只输出键名与路径 MUST NOT 输出取值**。 | CLI 扫描（口语）、静态分析（易误解为代码级分析） |
| 扫描基线（scan baseline） | 确定性预扫描的产物 `.iagent/scan-baseline.json`（本机产物，不入库）。定位为**给技能读的脚手架**——免去技能重复机械探测，非交付物。 | 扫描结果（歧义，那指五类文档）、缓存（它非纯缓存，含负向结论） |
| 信号与候选（signal / candidate） | 扫描器输出的**判定层级**——「信号」= 观察到的事实（发现 `build.xml`）；「候选」= 可能的技术栈线索（发现 `spring-2.0.5.jar`）。扫描器 MUST NOT 输出框架结论（实测某项目有 spring jar 但源码仅 1 处 import，机械判定必误报）。 | 检测结果（混层）、框架判定（那是技能职责） |
| 人工域标记（manual-zone marker） | `<!-- 人工域:开始 -->` … `<!-- 人工域:结束 -->` 成对注释，界定文档中逐字保留的段落；未标记段落一律可重派生。机制与 `derive-command.ts` 的 `<!-- CMD:SKIP -->` 同构，渲染时不可见。破损情形一律取**保留侧**（未闭合保留至文末、嵌套乱序保留最外层最大连续区间，均记 WARN）。 | 保护标记（与指纹手改保护混）、注释块 |
| 不适用类（not-applicable category） | 五类中因项目中无对应内容而不生成文档的类（如纯前端项目无数据库）；索引 MUST 列出该类并标「不适用 + 探测依据」，使「没探测到自己」与「没评估过」可区分。 | 空类、跳过项 |
| JSON 主产物（change.json） | 变更制品的结构化真源——proposal/design/specs 三段合并存储于变更目录 `.iagent/change.json`（schema `iagent/change/v1`），Markdown 制品（proposal.md / design.md / specs/*.md）由 `iagent spec render` 从该文件确定性渲染产出（JSON-first）；tasks.json 独立保存于变更目录根。v1.13.0 起取代旧的「JSON Sidecar」四文件加速层（manifest/decisions/capabilities 标废弃，仅保留降级读取）。 | JSON Sidecar（旧四文件模型）、JSON 加速层 |
| jsonTemplate | `iagent spec instructions <artifact-id>` 输出中的 JSON schema 示例字段（机器源）——AI 写 change.json 段 / tasks.json 时按其字段与约束执行；MD `template` 仅渲染不可用的降级手写时参照。 | JSON 模板（易与 MD template 混淆） |
| 降级链（读取链） | 消费方读取变更结构化数据的优先次序——`.iagent/change.json` 对应段 → 旧 JSON（manifest/decisions/capabilities）→ MD 散文解析，逐级 WARN、不阻断流程。 | fallback（英混）、回退路径（歧义） |
| SQLite Cross-Change Index**（**已退役**，2026-10-26 随 `upgrade-workflow-efficiency` / DEC-2）: 原设计为本地 SQLite 数据库（`openspec/changes/archive/.iagent/index.db`），归档变更时写入变更/能力/决策/需求/探索记忆索引，供探索和提案阶段快速搜索历史变更。**该能力已整体退役 | `sqlite-cross-change-index` 能力规格 6 条需求全部 REMOVED，`iagent spec reindex` 子命令、索引模块与 `sql.js` 依赖一并删除（历史 `index.db` 保留只读，本工具 MUST NOT 删除用户数据）。跨变更检索改由 Glob/Grep 与 `openspec/specs/<capability>/explorations.md`（能力探索记忆）承担。 | SQLite 索引 / index.db / 跨变更检索（均属退役前提法）；**勿**在新增规格或模板中引用 `reindex` / `index.db` |
| SkillTemplate.references | 技能模板的附加参考文件机制，将大体积文本段（Gate 全文、检查矩阵等）拆分为独立 `references/*.md` 文件，AI 按需读取。由 `writeSkillReferences` 写入，`syncReferences` 管理生命周期。 | references 机制 / 技能参考文件 |
| 需求文档生成时机 | workflow / auto-workflow / debug 的父编排在提案验证及深度复查通过后提供用户确认桥；确认生成才直接调用 `iagent_requirement_doc`，选择跳过则持久记录 `skipped-by-user` 并传给 archive。archive 对已有文档仍就地增量对齐并保留人工域；显式跳过且文档缺失时不生成；生成失败记 WARN 且不静默重试；无显式状态的历史变更保留后向兼容生成。`iagent_spec_propose` 独立调用不提供该桥（非目标）。 | 验证通过后默认自动生成需求文档 |
| 探索指南（exploration-guidance） | `iagent_spec_explore` 的 `references/exploration-guidance.md`，承载源自上游 OpenSpec `openspec-explore` 的探索散文（The Stance / What You Might Do / OpenSpec Awareness / Handling Different Entry Points / Ending Discovery）；主 SKILL.md 仅保留门控、阶段骨架与指针（行数 ≤250）。 | 探索主文件（那指 SKILL.md 本体）、stance 文档 |
| 门预算（gate budget） | 每个阶段（探索 / 提案 / 实现 / 归档）至多 **1 个流程级阻塞确认门**；澄清门（提示词/grill）与聚合一致性门不计入流程级门预算（后者默认直通）。探索阶段以功能流程图门为唯一流程级阻塞门；实现阶段为单一「实现 + 测试桥」。 | 确认门数量（泛指，含非流程级）、门上限 |
| grill 批量确认（batched grill） | 探索的 L1-L5 追问由逐决策增量门合并为 **≤2 批量确认轮次**（批量 1 = L1-L3、批量 2 = L4-L5），保留最低确认深度 **L3**；L4 无矛盾时自动直通；跳过的层级记入 Pending。每轮内逐条列出待确认项，MUST NOT 静默丢弃。 | 逐级确认（旧行为）、L1-L5 门（旧） |
| 聚合一致性门直通（aggregate-gate passthrough） | `iagent_spec_explore` 1.6.6 的 non-blocking 语义——无硬冲突时自动通过并继续（记录日志，**不计入用户停顿**），仅在检测到跨决策硬冲突（技术选型 / 依赖方向 / 约束互斥）时暂停。该门保留为 1.3.4 增量 L4 检查的兜底。 | 一致性检查门（歧义）、自动通过（易与 skip 混淆） |
| 技能模板语言一致性 | 内置技能模板生成产物（`SKILL.md`、`references/*.md`、Claude/Pi/OpenCode 指令正文）的普通解释性自然语言统一为中文，仅保留承载契约与机器语义的「特定描述」（命令、路径、标识符、协议字段、工具名、代码块与规范性固定词）；中文化真源为 `src/core/templates/` 源文本，生成器不引入运行时翻译。2026-10-17 随 improve-template-language-consistency 落地。 | 中英混排修复（口语）、翻译层（那指生成器内翻译，本方案不做） |
| 语言回归锁（template-language.test.ts） | 语言边界的回归防线——扫描技能正文、references 与 Claude/Pi/OpenCode 三类适配器产物正文，扣除白名单（围栏/行内代码、标识符、路径、协议词、固定标记、英文触发词）后，同一行出现 **≥3 个连续英文单词**即判违规；另附「已定中文译法术语禁止残留英文形」禁用短语表（如 `Prompt Validation Gate`/`Functional Flowchart`/`MANDATORY CHECKPOINT`）。以生成结果为对象，不只扫 `skills/` 快照。 | 英文检查（过宽）、拼写检查 |
| canonical workflowId | 工作流的稳定标识，取既有指令 id（commandId）的 kebab-case 形式（如 `spec-explore`）；config workflows、依赖注入、指令引用与宿主产物命名均以它为准。 | 技能名（内部 `iagent_<name>` 仅为模板注册源）、workflow 编号 |
| 宿主技能 ID | 由 canonical workflowId 派生的宿主可见技能标识 `iagent-<workflowId>`（如 `iagent-spec-explore`），用作技能目录名与 frontmatter `name`；旧 `iagent_<name>` 仅作 legacy alias。 | 内部技能名（`iagent_<name>`）、裸 workflowId |
| strict 编排 | 宿主具备协议要求的全部能力（技能加载、参数传递、委派、回执、门控、状态）时的运行模式，阶段委派与门控使用宿主原生机制。 | 完整模式（口语）、强模式 |
| degraded 单 agent 模式 | 宿主缺少严格编排能力时的显式运行状态；MUST NOT 把本地串行执行标记为委派完成、子 agent 回执或严格 gate 通过。 | 降级模式（未说明单 agent）、静默 fallback |
| 宿主能力协商（capability negotiation） | 按工作流阶段声明的必需能力与宿主实际能力比对，产出 strict/degraded 与缺失能力清单；strict 缺能 MUST 阻断。 | 能力探测（仅指检测，不含判定）、权限检查 |
| 阶段回执（receipt） | 阶段完成时返回的结构化结果，至少含 `phase` / `status` / 产物位置 / 下一步允许动作 / 失败原因（如有）；回执缺失或不通过校验时不得自动推进。 | 执行报告（口语）、日志（非结构化） |
| Pi 运行时 provider | Pi 严格编排所依赖的 npm 扩展包抽象，默认 `@tintinweb/pi-subagents`（latest），可替换为 iagent 自有包；init 安装失败时落 degraded 并写 `.iagent/pi-runtime.json` 诊断。 | Pi 插件（泛指）、Extension 本体（provider 只是接入抽象） |
| OpenCode V2 项目权限 | OpenCode V2 的权限模型，使用项目级 `permissions` 数组与 agent `permissions`（动作 `skill` / `subagent` / `read` / `edit` / `question`），不使用 Claude 的 `allowed-tools` 或 V1 的 `permission` / `task`。 | allowed-tools（Claude 专用）、permission 段（V1 旧名） |
| Pi 原生委派入口（native delegation entry） | `.pi/agents/<subagent_type>.md`，是 `@tintinweb/pi-subagents` 的 `Agent({ subagent_type })` 的解析目标；仅当「文件存在 ∧ frontmatter 可解析 ∧（`name` 或文件名去扩展名）等于期望 `subagent_type`」才算**可解析**。`tools` 只写上游内置名（`read`/`write`/`edit`/`bash`/`grep`/`find`/`ls`），嵌套派发由 `allowed_subagents` 授予，`prompt_mode: append`。 | Pi 技能（那是 `.pi/skills`）、Pi prompt 模板（那是 `.pi/prompts`） |
| Pi 原生入口诊断（nativeEntries） | `.iagent/pi-runtime.json` 中记录原生委派入口状态的字段（`required` / `resolvable` / `missing` / `invalid` / `issues`），诊断码区分 `runtime-missing` / `runtime-incompatible` / `entry-missing` / `entry-invalid`；strict SHALL 同时满足「Pi 版本兼容 + 运行时包已安装 + 所需入口全部可解析」。 | Pi 运行时 provider（那是包抽象，不含入口判定）、名义 strict（仅凭包存在） |
| 规则蒸馏（rule distillation） | 把规则源提炼为 `.iagent/rules/` 默认规则行的行为——源侧为 `openspec/rules/*.md` 要点蒸馏进模板常量 `defaultRuleFileContent`（ai-coding.md→impl 域、artifact-generation.md→spec 域）；技能侧为 project-init 扫描既有测试代码（框架/命名/目录约定）蒸馏测试规则行，无证据时占位行兜底。 | 内容拷贝（非逐字搬运）、规则压缩（非本语义） |
| 语义名文件（semantic rule file） | `.iagent/rules/` 下按语义命名而非类型 id 派生的规则文件——`impl.md`→`coding-rules.md`、`test.md`→`testing-rules.md`；`spec.md` 保留原名（命名方案 a），**不做旧名兼容映射**，旧名文件检测到即整体删除并报告（BREAKING→major）。 | `<type>.md` 直拼（旧派生方式）、artifact-rules.md（统一语义名方案已弃用） |
| rules 重建/修复（rules rebuild） | init/update 的确定性 `.iagent/rules` 处理动作——文件缺失→常量重生成；人工域标记段外内容与常量对齐，**人工域内逐字保留**；`iagent update` 的新增挂点插在 legacy-migration 之后。 | 整体覆盖（错误语义，人工域受保护）、刷新（易与整体重写混淆） |
| 测试探针（test probe） | 确定性预扫描在 `signals.tests` 下记录的**只读机械事实**——标准测试目录的存在性（`test/` / `tests/` / `__tests__/` / `e2e/` / `spec/`）与测试文件名模式（`*.test.*` / `*.spec.*` / `*Test.java` 等）的命中计数；触及扫描上限时标「上限所致」。MUST NOT 读测试代码内容、MUST NOT 输出「项目使用某测试框架」结论（框架判定属语义扫描阶段）。 | 测试框架探测（那是结论，本项只是事实）、测试覆盖率（本项不执行测试） |
| 需求文档 | 由 `iagent_requirement_doc` 从变更 Markdown 制品生成的八章节评审文档，供人工评审；区别于从源项目扫描生成的迁移需求实现文档。 | feature map、迁移需求文档 |
| SKILL 调用桥接 | 父工作流已由入口意图或明确确认门获得授权后，直接调用契约中唯一指定的下一项 SKILL，不再追加“是否调用”的业务询问；不绕过宿主工具权限或 strict/degraded 能力约束。该契约的权威表述见 `host-orchestration / 已授权技能推进不增加重复业务确认` 与 `workflow-suite-skills / 确认后的下一技能直接调用`。 | 工具权限审批、重复确认（未区分具体动作） |
| `skipped-by-user` | 需求文档确认桥中用户明确选择跳过生成的状态；须持久记录于变更探索记录的 `## 需求文档状态` 段（`requirementDocStatus`）并经阶段回执传递给 archive，以禁止缺失文档的兼容自动生成。与“没有选择”（`absent`）及“生成失败”（`generation-failed`）状态区分。 | 空状态、generation-failed |
| `requirementDocStatus`（需求文档状态） | 变更 `exploration.md` 的 `## 需求文档状态` 段字段，持久记录文档桥的四值模型——落盘仅 `skipped-by-user` / `generation-failed` / `generated`，无该段或取值非法即 `absent`（不落盘）。优先级为「文档文件存在 > 持久状态」：文件存在时任何状态都走 archive 就地增量对齐，状态只裁决文件缺失分支。写入与读取均为「失败 → 自动重试同一操作一次 → 仍失败即停止」；写入失败不得伪报持久化或进入依赖阶段，读取失败不得视为 `absent`。叶技能 `iagent_requirement_doc` MUST NOT 写改该状态。 | 文档状态标记（口语）、会话内 skip 记录（不持久） |
| `generated`（需求文档已生成终态） | `requirementDocStatus` 的终态取值，表示用户曾确认生成且委派成功。archive 发现状态为 `generated` 但文件缺失时输出 WARN（"曾生成但文件缺失"）并继续归档，MUST NOT 重新生成——以此与「用户跳过」区分，避免把人工删除误判为未生成。 | absent（无状态）、generation-failed（失败态） |
| `multiple-fix-options`（条件门） | `GateSpec.condition` 的首个取值，用于 debug `fix` 阶段的修复方案确认门——存在多个可行修复方案时置 `true`（门适用，须确认）；唯一且证据充分的方案置 `false`（门不适用，跳过门确认要求）。`evaluatePhaseTransition` 判定为：`gateConditions[condition] === false` → 门不适用；`true` 或键未提供 → 门适用并按 `gateConfirmed` 确认（fail-safe）；未声明 `condition` 的既有门保持静态行为不变。 | 静态修复门、方案门开关（未说明 fail-safe 语义） |
| `nestingGaps`（Pi 嵌套委派缺口） | Pi 编排阶段 agent 生成 `allowed_subagents`（该 workflow 委派清单 ∩ 已安装 stages，前缀 `iagent-`）时，对「声明但未安装」目标记录并 WARN 的诊断字段。缺口处置区分两类：无条件必需委派缺口按能力阻断；条件委派（正文已声明 fallback / degraded 路径，如 `debug → test`）按降级路径执行并 WARN，MUST NOT 一律阻断；两类均不得把本地执行表述为委派完成。 | nativeEntries（那是运行时入口诊断，不含嵌套委派缺口） |
| spec-propose 非目标（do-not-autogenerate） | `iagent_spec_propose` 独立（interactive）调用在提案验证 PASS 后 SHALL 停止——不生成需求文档、不呈现生成/跳过桥、`allowedTools` 不含 `Skill(iagent-requirement-doc)`；文档桥仅属 workflow / auto-workflow / debug 三个父编排，用户 MAY 之后手工调用需求文档技能。 | 与「需求文档生成时机」混淆（后者描述父流程桥） |
| 扫描基线 v2 `limits` | 基线的规模与漏扫可观测段，语义为「**跳过量报告**」而非「上限报告」：`{ hit, detail, reasons[], softTimeout:{ms, exceeded}, skipped:{ignored, timeout, unreadable} }`；不再含 `maxDepth` / `maxFiles` 类字段。 | 上限 / 截断阈值（v1 语义） |
| 忽略清单（ignore list） | 决定「不进入遍历」的三级来源：① 内置固定目录名清单（`.git`/`node_modules`/`dist`/`build`/`coverage`/`.next`/`.venv`/`__pycache__` 等）；② 项目 `.gitignore`（含嵌套）；③ 自定义 ignore 文件。命中即跳过并计入 `skipped.ignored`。 | 排除规则、黑名单 |
| 软超时（soft timeout） | 遍历的时间预算（默认 30s）：超时**停止遍历但不判定失败**，记 `softTimeout.exceeded=true` 与 `skipped.timeout`，并在报告与基线中显式提示（不得静默）。 | 超时失败、中断 |
| skipped 计数器（skipped counter） | 基线内按原因统计「未处理条目数」（`ignored` / `timeout` / `unreadable`），使「没扫到」与「项目中确实没有」可区分。 | 失败数、警告数 |
| handoff 包（跨阶段上下文包） | 由 `context-pack` 泛化的**变更级**上下文制品，落 `.openspec-tmp/pipeline-<change-name>/`（不进入提交面），propose 阶段产出，verify / apply / archive 只读并追加 `## 阶段结论`；跨阶段只读消费，MUST NOT 重新蒸馏原始制品。 | context-pack（保留为 apply 内名称）、prompt 缓存 |
| 门白名单（gate whitelist） | 显式枚举「必须保留的阻塞确认门」的清单（L1-L5 需求澄清 / 流程图门 / 实现 + 测试桥 / 归档桥 / 破坏性改动确认）；不在清单内的动作（阶段宣告、技能委派、只读扫描、CodeGraph 查询、状态查询）MUST NOT 请求确认。 | 取消确认、关闭门 |
| 直通句（pass-through clause） | 模板正文中「本阶段立即开始 —— 不停顿、不宣告、不向用户提问」的强制语句（范本 `auto-workflow.ts:41`），用于消除纯委派动作的自造确认。 | 自动模式、auto 提示 |
| CodeGraph 锁阶梯（lock ladder） | 可用性探测 →（确需同步时）读 `writer.pid` 判存活 → 存活则**只读复用**既有索引；不存活才 `codegraph unlock` + 重试一次 → 仍失败则降级 Grep + WARN。与「daemon 文件监听自动同步」配套：技能 MUST NOT 无条件显式 `codegraph sync`。 | 重试机制（过宽） |
| CodeGraph 能力探测（capability probe） | 以「任一可用通道即可用」判定 CodeGraph 可用性：MCP 具名工具 → `codegraph_explore` 时效横幅 → CLI `status --json`；「工具名缺失」≠「索引不可用」。 | 能力探测（裸称，与「宿主能力协商」条目的 Avoid 词冲突）、先跑 status |
| 提案制品（proposal artifacts） | `openspec/changes/<name>/**` 下的 proposal / design / specs / tasks / exploration / 需求文档。 | 变更文件、提案文档包 |
| 提案纳管（artifact tracking） | 让 `openspec/changes/**` 进入 VCS 跟踪并随功能提交（范围为提案制品 + `exploration.md`，不含 `attachments/` 与本机缓存），提交信息尾行标 `提案: <name>`；**暂存由 apply 完成、commit 仍由用户确认**。 | 提交 openspec（口语）、自动提交（本方案不做） |
| 状态标注 —— git-first 枚举 | 备选方案（用 `git ls-files` 作文件清单来源）。用户裁决 Q1=D 时**未采纳**，改为忽略清单 + 软超时，记录以防重复提案。 | 无 |
| 状态标注 —— 索引可重建缓存 | 原「SQLite Cross-Change Index」定位。本变更（DEC-2）**移除**该索引、`sql.js` 依赖与 `reindex` 命令后退役，历史规格归档保留为记忆。 | 数据库、真源 |
| 委托模式（delegation mode） | 父技能向子技能传递的执行语义；2026-11-01 起拆为两个正交轴（执行归属轴 + 门承载轴），`auto-mode` 只属门承载轴。 | 工作模式、宿主 permission mode |
| 执行归属轴（`mode`） | `interactive` / `delegated`。`delegated` = 抑制结尾停点、抑制被委派技能自身验证、输出结构化回执、禁止「等待用户确认」停点；阶段推进主权归父编排器。 | 审批模式、权限模式 |
| 门承载轴（参数 `gate-skip`；概念轴名 `gate-policy` 不是参数键） | 声明哪些业务门已由父级确认；当前唯一取值 `design-confirmation`。`auto-mode=true` 是其兼容写法，仅映射本轴，MUST NOT 并入执行归属轴。 | 跳过所有确认、auto 模式 |
| 宿主权限层（host permission layer） | 决定单次工具调用是否需用户批准的宿主机制（Claude `allowed-tools` / `permissions.allow`、OpenCode `permissions`、Pi agent `tools`、Codex 无）；与业务确认门正交，委托模式不影响该层。 | 业务门、白名单（泛指） |
| 业务确认门（business gate） | 技能正文定义的语义门（提示词 / grill / 流程图 / 实现桥 / 归档桥 / 文档桥）；与宿主权限弹窗是两层不同机制，`delegated` 不豁免必留门。 | 确认弹窗（混淆载体） |
| 运行表面（surface） | 宿主的交互形态 —— 交互式终端 CLI / IDE·桌面 UI / headless（`-p`、SDK）；决定确认门能否落地，能力协商须显式建模。 | 模式（与 delegation mode 混） |
| 权限姿态（permission posture） | 宿主的全局审批策略（Claude default / acceptEdits / plan / bypassPermissions；OpenCode allow/ask）；决定权限层是否弹窗，与委托模式无关。 | 权限模式、委托模式 |
| Skill 委派条目形态 | `allowed-tools` 中的 `Skill(...)` 条目 MUST 使用 canonical 宿主技能 ID `iagent-<workflowId>`（与技能目录名及 frontmatter `name` 一致，由 `skillDelegation()` 从裸名归一化产出）；裸名 `Skill(<name>)` 与下划线 `Skill(iagent_xxx)` 均为**永不放行的死条目**（修复层已落地 canonical，旧条目无放行作用）。 | `Skill(iagent_xxx)`（下划线遗留形）、`Skill(*)` |
| 编译检查（compile check） | 实现完成后对变更范围执行的一次编译/类型检查，包含命令、退出码、错误数与终态。 | build check、语法检查 |
| 编译证据（compile evidence） | 编译检查的可机器校验结果（`compile-report.md` + handoff 包 `## 阶段结论` 的 `compile` 行），供父流程在归档前核对；缺失即视为未通过。 | 编译报告（既有自由文本 Output） |
| 不适用终态（not-applicable） | 无可编译产物时的合法终态，区别于「通过」；报告中 MUST 显式标注「未执行编译检查（无可编译产物）」。 | 跳过、忽略 |
| 编译检查配置（compileCheck） | `.iagent/config.yaml` 的可选段；缺省 `enabled: true`；`command` 可选（缺省按目标项目构建描述符运行时探测）；`timeoutMs` 默认 600000；`incremental` 默认 true；`autoFix` 默认 true、`maxRetries` 默认 3。 | openspec/config.yaml 的 compileCheck（旧载体，已迁移） |
| 归档写入面（archive write surface） | 归档流程被允许修改的文件集合；本裁决收敛为主 spec 侧（`openspec/specs/**`）+ `openspec/CONTEXT.md` + 归档索引文件（根入口的月份链接与全局统计、月度索引的纯追加条目）；`openspec/changes/**` 仅整目录移动，不改写内容。 | 归档范围 |
| 归档只读（archive read-only） | `openspec/changes/archive/**` 既有内容不得改写；整目录移动不属于改写。归档阶段对当前变更的需求文档也不生成 / 不对齐 / 不迁出。 | 归档禁止 |
| 归档索引（ARCHIVE-INDEX，2026-11-08 重新定义） | `openspec/changes/archive/` 下的归档元数据索引体系 = 根入口 `ARCHIVE-INDEX.md`（月份导航 + 全局模块统计）+ 月度索引 `ARCHIVE-INDEX-YYYY-MM.md`（当月归档列表 + 当月模块统计，纯追加）；任何索引文件禁止全量重建，结构损坏时 WARN 并提示人工修复。 | 归档清单、单文件索引（旧语义） |
| 索引入口（index entry） | 根 `openspec/changes/archive/ARCHIVE-INDEX.md`，承担已归档月份导航与全局模块统计；仅允许更新月份链接与统计重算，既有条目不改写。 | 总索引、主索引 |
| 月度索引（monthly index） | `openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md`，按归档目录名 `YYYY-MM-DD-` 前缀的月份分片，承载该月归档条目与当月模块统计；纯追加、禁止全量重建。 | 分片索引 |
| 批后编译检查（incremental compile check） | 批调度每批任务完成后执行的编译检查，与收尾全量检查并列；**复用收尾全量的同一条命令**（显式 `compileCheck.command` 或描述符探测结果），仅把报告范围限定为本批改动模块 —— 不做「轻量命令」二分、不引入第二套命令真源；由 `compileCheck.incremental` 控制（默认 true），旧 `apply.incrementalCheck` 仅 WARN 且不再生效。修复耗尽即写 `fail` 证据并暂停。 | 轻量类型检查、批级轻量命令、两套编译命令 |
| skills-only 布局（skills-only layout） | `CommandLayout` 的第三取值，代表**无自定义斜杠指令**的宿主（Codex）。该布局下不产出指令文件（`commandsDir: ''` 短路），但技能正文与 `references/*.md` 中的已知 `/iagent:<id>` SHALL 改写为宿主原生技能引用 `$iagent-<id>`；`layout === undefined` 仍保持 `/iagent:<id>`。 | 无指令宿主（未说明改写语义）、codex 目录（那只是产物落点） |
| 围栏感知参数注入（fence-aware argument injection） | Pi 与 OpenCode 指令适配器共用的 `$ARGUMENTS` 注入规则：按行追踪围栏代码块状态（` ``` ` / `~~~`），仅在代码块**外**定位**首个**顶层输入段（`**Input**:` / `**输入**：` / `**输入**:`），在段末注入 `**Provided arguments**: $ARGUMENTS`；`None required` / `无需参数` 与既有 `$ARGUMENTS` / `$1`..`$9` 跳过。「围栏隔离」与「首个顶层段」是**两条互补语义**，缺一即会误命中代码块内示例或非顶层示例段。 | 参数注入正则（未含围栏与顶层约束）、全局替换 Input 段 |
| worker 最小权限（worker least privilege） | OpenCode 阶段 worker 的权限授予边界——`action: edit` 仅在阶段模板 `allowedTools` 含 `Write` / `Edit` 时授予，只读技能（`review` / `proposal-review` / `spec-verify` / `spec-verify-proposal`）MUST NOT 获得；`action: question` 对所有阶段 worker 一律授予以支持门控与澄清交互。 | 全员授 edit（旧行为）、权限收紧（未指出按需判定） |
| 宿主原生 agent orphan（native agent orphan） | `.opencode/agents/` 与 `.pi/agents/` 下已移出生效 `workflows` 的 `iagent-*.md` 定义文件；生成侧直接清理，`scanReconcileOrphans` 同步识别并纳入 `ReconcileOrphans.agents`（语义为「宿主原生 agent 定义（Pi + OpenCode）」）。`iagent-orchestrator.md` 与用户自建非 `iagent-` 文件 MUST NOT 被清理或误报。 | 孤立技能（那是 `.claude/skills/` 等技能目录层面）、reconcile 扫描（那是保留不删的提示语义） |
| 委托门（delegation gate） | 阶段之间由调用方（父编排器）确认的阻塞式业务门，如实现桥、归档桥、设计确认门；父级以 `gate-skip` 与门账本声明已确认，被委派技能不得再次要求同一确认。属「业务确认门」的一种，不占用宿主权限层。 | 确认点、阶段门（未区分业务门与宿主权限） |
| 门账本（gate ledger） | handoff 包 `## 已确认门` 段 + 阶段回执 `confirmedGates` 字段构成的机器可读清单，记录父级已确认的门；是 `gate-skip` 文本参数的兜底通道，账本缺失或过期时仍执行门（fail-safe），MUST NOT 据此静默跳过未确认门。 | 确认记录、会话内确认状态 |
| 追溯引用 | tasks.md 中把实现 / 测试任务关联到能力规格与场景的标注字段总称（`Spec Ref` + `Scenario Ref`），用于 Requirement / Scenario 两级覆盖校验。 | 引用注释、traceability marker |
| Spec Ref | tasks.md 中指向 `capability / Requirement` 的追溯引用，用于 Requirement→Task 覆盖检查；canonical 形态 MUST 含 Requirement 名称，兼容 `- Spec Ref：` 行式与 `<!-- Spec Ref: ... -->` HTML 注释式。 | 需求引用、specRef（英混） |
| Scenario Ref | tasks.md 中指向场景的追溯引用，用于未覆盖 Scenario 检查。canonical 写**场景叶子名**（`Scenario Ref：<Scenario>`），由同一任务的 `Spec Ref` 补全 `capability / Requirement` 上下文；历史全路径写法（`capability / Requirement / Scenario`）与 HTML 注释式继续兼容。 |  |
| 场景叶子名（scenario leaf） | tasks.md 的 `Scenario Ref` 规范值——只写 `#### Scenario:` 的名称，不重复 capability / Requirement 前缀；解析器用同一任务的 `Spec Ref` 补全全路径后参与覆盖校验。任务无 Spec Ref 或有多条 Spec Ref 时叶子名无法消歧，MUST 报诊断并要求写全路径。 | 裸场景名（易与历史兼容形态混淆）、简称 |
| 引用上下文补全（reference context completion） | 解析期把 `Scenario Ref` 叶子名与同一任务的 `Spec Ref` 绑定，形成 `capability / Requirement / Scenario` 全路径的归一化动作；MUST 只使用同一任务的 Spec Ref，MUST NOT 跨任务或跨 capability 推断。 | 引用补全（口语）、自动猜测 |
| 部分校验（partial validate） | 只校验已存在制品的校验模式——缺失制品记 `incomplete`（或 `pending-ref` warning），不记 `error`；用于提案起草期，apply-ready / 归档前仍走 strict 全量校验。区分「未完成」与「已存在但结构无效」。 | 宽松校验、跳过校验 |
| 可选制品（optional artifact） | schema 中以 `id?` 标注的依赖（当前唯一 `design?`）——缺失时 `status` 报 `optional`，MUST NOT 进入 `missingDeps`、MUST NOT 使下游 `blocked`、MUST NOT 计入 `isPlanningComplete` 的必需闭包；文件存在时照常参与结构校验。 | 推荐制品、弱依赖（未说明「不阻塞」语义） |
| `pending-ref`（起草期未匹配引用） | `--partial` 校验下 specs 制品尚未完成时，tasks.md 中尚未匹配到 Requirement / Scenario 的引用降级为 `severity: warning`，不使 `valid` 为 false；specs 完成后的 strict 校验中同一引用仍为 `error`。 | 忽略引用、未覆盖场景（那是 `untested-scenario`） |
| 规划路径字段（planningHome / artifactPaths） | `iagent spec status --json` 与 `iagent spec instructions apply --json` 的绝对路径契约——`planningHome` 为规划根（`<projectRoot>/openspec`）；`artifactPaths.<id>` 含 `outputPath` / `resolvedOutputPath`（`specs` 为目录、无 glob）/ `existingOutputPaths`。消费方 MUST 直接使用这些字段，MUST NOT 拼接或猜测路径，也 MUST NOT 引用 CLI 不返回的 `actionContext`。 | actionContext（CLI 不返回）、路径猜测 |
| 复现契约（reproduction contract） | debug Startup 段声明的复现状态与证据类型——状态取 `reproduced` / `not-reproduced` / `intermittent` / `static-only`，证据类型取 `failing-test` / `manual-steps` / `log-trace` / `static-proof` / `review-finding`；状态与证据类型正交，无证据不修复。 | 复现步骤（那是具体操作序列）、复现门 |
| 证据优先（evidence-first） | debug 的第二入口——不强制复现，以日志、静态证据或审查发现建立可证伪假设；必须有 `文件:行` 证据或可建立的回归测试，否则只报告候选、不修复。与「复现优先」共用 2.2.3.5 分级、2.4 诊断包与缺陷链路。 | 问题发现（口语）、静态调试（未说明证据门槛） |
| 诊断 + 方案包 | 把根因证据、缺陷链路与修复方向合并为一次确认的包；单一高置信根因时一次呈现，多候选时先选定根因、再在同一包内确认方案。用于替代同一 bug 的「诊断门 + 方案门」两次停点。 | 诊断门 + 方案门（旧两次确认）、合并门（未说明内容） |
| 交付桥（delivery bridge） | `iagent_workflow` 实现阶段的单一确认桥——原 Phase 3.5 需求文档桥、Phase 3.7 实现桥与条件测试计划确认合并为**一次**呈现（提案摘要 + 验证评分 + 深度复查结论 + 实现方案 + 测试计划预告 + 是否生成需求文档）；**只合并确认面、不删门**，`implementation-bridge` 仍是该阶段唯一阻塞门，文档「生成 / 跳过」只是门内选项；出口含「仅生成文档」（状态 `generated`，停在规划边界、不委派 apply）。auto-workflow / debug 的文档桥**不参与**合并（仍为各自独立门）。 | 实现桥（旧单门名）、文档桥（指 auto-workflow / debug 保留的独立门）、门合并（未说明只合并确认面） |
| 续跑契约（continuation contract） | 委派阶段回执是**中间状态**而非终态回复；父编排在收到 `status=ok` 且回执校验通过后 MUST 在同一用户回合内继续下一阶段的首个工具调用，MUST NOT 以回执 / 「阶段完成」消息结束回合。只有门白名单内的确认门是合法停点。 | 自动续跑（未说明门边界）、完成回执 |
| 交互阶段 / 自动阶段 | 交互阶段 = 需要与用户交互的确认门阶段（当前仅 `spec-explore`），由主 agent 经 `Skill` 内联执行；自动阶段 = `propose` / `verify-proposal` / `proposal-review` / `test` / `apply` / `verify` / `archive`，由前台 `Agent` 子代理执行。 | 同步 / 异步阶段、前台 / 后台阶段（混淆执行方式） |
| Agent 子代理阶段委派 | Claude 宿主用**前台** `Agent`（原名 `Task`）执行自动阶段；子代理最终消息作为 `tool_result` 返回父级，父级在同一用户回合继续编排。**后台** Agent 的结果在后续回合到达，不用于严格背靠背管线。子代理 MUST 返回结构化回执并携带 EXIT GUARD。 | Skill 委派（用于交互阶段）、后台子代理 |
| 需求文档桥（已退役，由 skill-bridge-optimize 取代） | 原三父流程（workflow / auto-workflow / debug）在验证 + 深度复查后的「生成 / 跳过」业务桥整体移除；`spec-propose` 的桥引用、`spec-archive` / `spec-bulk-archive` 的只读报告一并移除。需求文档只由独立技能 `iagent-requirement-doc` 生成，且该技能不再随三父流程自动注入安装。 | 文档桥（新增语境）、归档生成、自动生成 |
| `requirementDocStatus`（已退役，由 skill-bridge-optimize 取代） | 原变更 `exploration.md` 的 `## 需求文档状态` 字段整体移除；历史变更中的该段与 `需求文档.md` 文件随变更目录原样保留，归档侧不再读取、报告、生成或迁出。 | 文档状态（新增语境）、跨阶段文档状态 |
| `iagent-requirement-doc`（独立技能定位） | 仅保留独立 / 手工调用；调用方说明改为「无自动调用方」；从 `DEPS` 与三父流程的 `allowedTools` 中移除。用户需要时须显式在 `workflows` 中选择安装并手工调用。 | 父流程文档桥、自动调用方 |
| 评审摘要（review summary） | 需求文档头部面向评审者的**无编号决策请求块**，位于「基本信息」之后、一、原始需求之前；内容为结论、范围、风险等级（Top3 风险）、待拍板问题、评审要点建议与待确认计数。八章节编号与顺序不变；评审要点属派生内容，每次重生成可刷新。 | 摘要、概述（会与「需求理解」混淆） |
| 验收标准（acceptance criteria） | 需求拆解表中每个需求项的可验证判定条件，优先来自 specs 的 Requirement / Scenario（WHEN/THEN 语义），`tasks.md` 的 `[测试]` 任务可作补充；`specs/` 缺失时整列标 `[待确认]`，MUST NOT 编造。 | 测试点（那是实现期概念） |
| 来源追溯（source traceability） | 需求项到 proposal / spec 场景 / tasks 任务的引用，采用短 ID 形式（`proposal:WC2` / `spec:<cap>:S1` / `task:T3.2`），避免表格宽度膨胀。 | 出处、引用路径（未说明短 ID 形式） |
| 待确认清单（open questions list） | 集中列出制品缺口与阻塞性的表格（7.7），替代散落在各章节的 `[待确认]` 标注；超过 10 条时表格完整列出、摘要只显示计数与阻塞数，MUST NOT 截断表格。 | 问题列表、TODO 清单 |
| 人工域（需求文档技能语境，重新定义） | `需求文档.md` 重生成时 MUST NOT 覆盖的段落——`## 基本信息` 中已填写的值（占位符不保留、缺行按占位符处理）与 `## 八、评审记录` 全文（保留至**文件末尾**，八为最后一章，自定义子小节一并保留）。保护动作生效于 `iagent-requirement-doc` 自身的「目标文件已存在」分支（生成前的解析与回填），与已退役的归档 4.8 分支无关；解析失败时不写入、保留原文件并报错。 | 手工区、保留区 |
| 就地增量对齐（需求文档技能语境，重新定义） | 目标文件已存在时，解析并保留人工域，按当前制品重建一~七章并回填人工域的更新方式；解析失败（表格破损 / 章节缺失）时**不写入**、保留原文件并报错。区别于旧版技能的静默覆盖，也区别于已退役的归档 4.8 就地增量对齐分支。 | 增量更新、局部覆盖 |
| 执行方式（executionMode） | 阶段实际执行方式，取值 `subagent` / `inline` / `local-degraded`；写入阶段回执，作为审计与阶段推进校验的一等公民，不由宿主能力推断。 | 执行类型 |
| 独立性标记（independence） | 验证者与被验证者的关系，取值 `independent`（非作者）/ `self`（作者自证）；内联只读验证必须显式声明。 | 独立性标记之外的同义说法 |
| 修复增量（fixDiff） | 修复后复验的增量输入，描述改动文件、章节、条目与行号范围；增量复验代理仅验证其覆盖的变更。 | 变更摘要 |
| 制品清单（artifact manifest） | handoff 包中的确定性文件清单，含路径 / 大小 / sha256 / 章节锚点，供子代理按需增量读取。 | 文件列表 |
| 读取范围（readScope） | 子代理实际读取的文件与章节，写入阶段回执以审计数据消费面。 | 阅读记录 |
| 增量复验（incremental re-verify） | 修复后新开只读代理，仅验证 fixDiff 覆盖的变更；禁止以 resume 重放上下文代替复验。 | 二次验证 |
| 纸迹（paper trail） | grill 会话落盘的可核对产物：CONTEXT.md 术语、ADR、探索文件的 Decisions / 边界场景。 | 记录、笔记 |
| 硬约束（hard constraint） | 顺序保证、否定式需求、数值型默认值等不可被散文稀释的精确回答。 | 细节、要求 |
| 上游 skill | `mattpocock-skills` 中的 `grill-with-docs`（依赖 `grilling` + `domain-modeling`）。 | 原版、外部技能 |
| 集成点 | iagent 技能正文中实现或引用 grill-with-docs 纪律的位置。 | 调用点 |
| 主 agent 内联（inline） | 阶段由当前主 agent 直接执行，不产生子代理上下文；回执声明 `executionMode=inline`。 | 本地执行（degraded 专用）、直接调用 |
| 单 agent 并行 | 同一回合并行发起独立只读工具调用 + 批内交错推进；写同一文件仍串行，不是独立上下文并行。 | 真并行、并发实现 |
| 兼容窗（compatibility window） | 协议允许旧 `subagent` 回执并记 deprecation WARN 的过渡期；下个 major 收紧。 | 过渡期、兼容模式 |
| 单 agent 分批 | `apply` 由主 agent 按 `group` 单元分批推进，批内独立只读可并行、写同一文件串行；进度落盘 `apply-progress.md`。 | 子代理派发、并发槽 |
| 提交说明 | 一笔 VCS 提交的注释文本，由主体单行（`前缀: 对象: 改动`）与可选溯源尾行（`提案: <变更名>`）组成。 | 提交信息、注释 |
| 对象 + 改动 | 提交说明必须同时写清的两要素——改动对象（菜单 / 文档 / 规格能力 / 接口 / 文件）与改动内容；缺一即视为说明不明确。 | 业务描述、摘要 |
| 三类提交 | 提案分类提交中按路径优先规则划分的功能代码 / 测试代码 / 文档三类分批提交。 | 分类提交（未指明三类） |
| 归档提案 | 已移入 `openspec/changes/archive/YYYY-MM-DD-<name>/` 的变更，包括其制品尚未提交到 VCS 的情形；溯源尾行使用去掉日期前缀的变更名。 | 历史提案、已归档变更（未限定路径） |
| 实现一致性（implementation conformance） | 实现代码、tasks 勾选状态与 specs 的 Requirement / Scenario 三者可核验地对齐；判定分规划层（specs↔tasks 追溯）、实现层（勾选任务→产出证据）、测试层（Scenario→测试任务）三层。 | 一致性检查（歧义）、代码审查 |
| 测试证据（test evidence） | 实现期测试门的可机器校验结果文件 `.openspec-tmp/pipeline-<change>/test-report.md`（九列 + `**summary**:` 汇总行），与编译证据同构，供父流程归档前只读判定。 | 测试报告（自由文本）、覆盖率报告 |
| 规则基线（rule baseline） | 探索阶段枚举并读取的项目规则源集合——`.iagent/config.yaml`（context + rules）、`.iagent/rules/*.md`、`CLAUDE.md`、`AGENTS.md`；含存在性与摘要，供后续阶段核对读取完整性。 | 规则清单（未含完整性）、规则蒸馏（那是源侧提炼动作） |
| 项目技能配置（project skill config） | `.iagent/config.yaml` 的 `skills:` 段——按 `frontend` / `backend` 分组的技能条目列表，是运行时加载项目技能的唯一声明真源。 | 技能清单（未说明声明载体）、skills 配置项（口语） |
| 项目技能（project skill） | 以 Markdown 文档承载项目前后端设计/实现规范的可复用技能载体；默认 `.iagent/skills/<name>.md`，文件缺失时按生效工具回退宿主技能目录同名 skill。含 frontmatter：`phases: design \| implement \| both`、可选 `scope` / `frameworks`。 | 技能文件（未区分载体）、外部技能 |
| 技能基线（skill baseline） | 探索 / 排查起点加载的配置项目技能集合及其存在性、读取状态与关键约束摘要，落探索文件 `## 项目技能基线`；与规则基线并列、互不替代。 | 技能清单（未含读取状态）、技能索引 |
| 技能蒸馏（skill distillation） | project-init 依项目前后端框架证据生成项目技能文档的语义产出过程（设计要点 + 实现规范）；确定性 CLI 不承担语义判定，候选依赖 ≠ 使用。 | 技能生成（歧义，泛指模板生成）、技能拷贝 |
| 技能回退查找（skill fallback lookup） | 项目技能路径解析顺序——`.iagent/skills/<name>.md` 优先，未命中时按生效 `tools` 顺序在宿主 `<skillsDir>/skills/<name>/SKILL.md` 查找同名 skill。 | 自动发现（指无配置扫描目录） |
| 技能拆分（skill split） | 项目复杂时把单侧技能拆为 `<side>-design.md`（`phases: design`）与 `<side>-implement.md`（`phases: implement`）；判据为同侧 ≥2 框架 / 后端 ≥3 分层族 / 单段超约 150 行，结论记入 project-init 报告。 | 技能分层、分文件（口语） |
| `skills-not-read`（技能未读诊断） | 实现一致性门的诊断码——配置声明且文件存在的项目技能未被 apply 读取时判 `fail`；配置声明但文件缺失仅 `exists=false` + WARN，不判 fail。与 `rules-not-read` 同构、按各自集合独立校验。 | 技能缺失（那是 exists=false 分支）、加载失败 |
| 续跑断言（continuation assertion） | 续跑契约的执行侧条款——收到 `status=ok` 回执后，回执的 `nextAllowed` 即本回合的下一动作：MUST 先发起该阶段的工具调用，再输出任何文字；停点前 MUST 做「门 id 自检」，只能引用门白名单内的 5 类门，引用不出即继续。 | 自动续跑（未说明门边界）、完成回执 |
| 回执内部化（receipt internalization） | 阶段回执仅作为父级消费的结构化中间状态，MUST NOT 作为面向用户的最终消息；用户可见输出至多一行进度。 | 回执展示、完成报告 |
| 阶段回执落盘（receipt store） | 编排器把阶段回执写入 `.openspec-tmp/pipeline-<change>/receipts/<phase>.json` 后再读取校验（`validateReceipt` + `resolveNextPhase`）；判定顺序为能力 → 门 → 回执，门优先；自动重试仅当 `blockedBy` 恰为 `['invalid-receipt']`。 | 会话内回执、内存回执 |
| CodeGraph busy 阶梯（busy ladder） | CodeGraph 报「busy serving other concurrent requests」时的固定处置序列——同一时刻只发一个调用（串行）；同一调用间隔 5–10s 重试 ≤2 次；仍忙则本步骤降级内置工具并记 WARN；MUST NOT 据此判索引不可用、MUST NOT 执行 unlock / sync。 | 忙等、立即降级 |
| CodeGraph 主通道（primary channel） | 跨宿主唯一保证可用的 `codegraph_explore`；`codegraph_impact` 为可选增强，`codegraph_files` / `codegraph_search` / `codegraph_context` 等为「宿主暴露时可选」通道，缺失不构成索引不可用。CLI 侧仅允许 `status` / `unlock` / `sync`，MUST NOT 把 MCP 工具名当 CLI 子命令。 | 全工具并列、索引不可用 |
| 归档基准名 | 活动区变更目录名 `openspec/changes/<name>/` 的 `<name>`（可能已含日期前缀）。_Avoid_: 变更名（有歧义时）、原目录名 |  |
| 归档目标名 | `archive/` 下最终目录名，格式 `YYYY-MM-DD-<归档基准名>` 或 `YYYY-MM-DD-<归档基准名>-<N>`。_Avoid_: 归档目录名（口语）、目标路径 |  |
| 归档名冲突 | 计算出的归档目标名在 `archive/` 下已存在（同日同名 / 已带日期前缀同名）。_Avoid_: 重名（宽泛）、目录占用 |  |
| 唯一化后缀 | 冲突时追加的 `-2`、`-3`…（自 2 起递增，仅在冲突时出现，绝不覆盖既有目录）。_Avoid_: 序号、重试后缀 |  |
| 重复归档 | 同一归档基准名在历史上被多次归档（归档目录名仅在后缀上不同）。_Avoid_: 重复提交、二次归档 |  |
| 生成侧技能（skill-gen skill） | 承载单侧（前端 / 后端）技能蒸馏协议的内置技能模板（`iagent_frontend_skill_gen` / `iagent_backend_skill_gen`，类型 `init`），可单独调用、由 project-init 委派调用；区别于其在目标项目产出的「项目技能」。 | 设计技能（与项目技能产物混淆）、generator 技能、技能生成器（泛指 command-generation 层） |
| 设计模板（design template） | 前端生成侧技能按目标项目 UI 证据蒸馏出的骨架模板产物（页面骨架 / 弹窗骨架 / 主页面↔弹窗数据交换约定），默认落 `.iagent/templates/frontend/`，供后续页面生成与弹窗生成技能读取复用；与项目技能同样受 C1-C6 证据约束，无证据不生成。 | 代码模板（非可执行代码）、组件库文档、UI 脚手架 |
| 待实现功能覆盖检查 | 提案验证门（spec-verify-proposal）的能力点——检查 proposal 声明的变更项（What Changes / Capabilities）经 specs 需求到 tasks 任务的链路是否逐级有任务承接；并入 D3（任务完整性）评估，不新增维度编号。 | 功能覆盖（泛称）、任务覆盖（那是 D3 既有语义） |
| 影响范围一致性检查 | 验证能力点——核对影响面三制品（proposal Impact 小节 / design 架构影响小节 / tasks Caller Updates 小节，生成侧见 workflow/auto-workflow Phase 2.0）与 specs/tasks 的对齐；提案侧并入 D2/D3 评估，实现侧为 spec-verify Correctness 的对比检查（越面→WARNING）。 | 影响面检查（泛称）、impact check |
| 提案↔实现一致性检查 | review 技能的条件触发能力点——检测到变更关联时，以 proposal/design/specs/tasks 为基准对实现产出做语义层核对（设计决策遵循 / 场景实现 / 影响面越界）；结构层交由 `iagent spec conformance`，两者分工不重复。 | 实现一致性（conformance CLI 结构层术语）、变更一致性（泛称） |
| 实现后测试调用 | 三技能（workflow / auto-workflow / debug）实现阶段完成后统一存在的**显式强制测试子阶段**——调用 `iagent-test` 技能执行测试补齐与执行；技能不可用时 strict 阻断，配置关闭时显式 degraded 留痕，MUST NOT 静默跳过或表述为「已测试」。 | 隐式测试（易与 apply 内部承载混）、测试后置、自动单测补齐（那是子阶段的动作名，非环节名） |
| 实现后 review 环节 | 实现验证桥（spec_verify 一致性）通过后、归档门之前插入的 `iagent_review` 代码审查步骤，检查功能实现完整度；review 报告落盘并纳入归档就绪检查。 | 提案复查（那是 proposal_review）、实现验证（那是 spec_verify）、深度复查（提案级内联复查） |
| 归档确认门（auto-workflow） | auto-workflow Phase 5 在自动归档执行前的 ⛔ GATE——呈现实现摘要 + 三类证据（compile/test/conformance）+ 测试结果，等待用户确认功能完成后再归档；语义复用 workflow 5.1 归档确认门，拒绝出口为返回实现阶段。 | 归档桥（那是门白名单类别 id 统称）、自动归档（旧无门语义） |
| update 能力（`spec-update`） | 新增的独立 spec 类技能（`iagent_spec_update`，canonical workflowId `spec-update`），承载「变更已提案 → 已实现 → 用户已测试」之后发现问题的修复闭环——探索分析 → 更新提案 → 再实现优化 → 能力测试对比；与既有 7 个 spec 技能并列，非编排型工作流（不入 `WORKFLOW_PROTOCOLS`）。 | 更新技能（口语）、debug（新旧两套修复闭环易混）、spec-fix（不存在） |
| 修复闭环（update 闭环） | `spec-update` 的四环节顺序保证——探索分析 → 更新提案 → 再实现优化 → 能力测试对比；与 `iagent_debug` 的「复现→根因→修复→同步提案→验证」闭环并存但边界不同（见 ADR-0003）。 | 调试闭环（那是 debug 语境）、修复流程（泛称） |
| 提案修订（更新提案） | `spec-update` 对**既有变更**制品的原地改写动作——在变更目录内修订 `proposal.md` / `specs/**` / `design.md` / `tasks.md`，MUST NOT 以新建变更方式承载修订；已归档变更先复制为新变更再修订，原归档目录保持不动。 | 更新提案文档（口语）、变更重开、新建变更（语义相反） |
| 修订记录（`revision.md`） | 提案修订的痕迹载体，落变更目录内，记录「问题 → 根因 → 修订点 → 影响制品 → 来源」；连续多次修订 MUST 追加条目，MUST NOT 覆盖历史修订记录。 | 变更日志（VCS 语义）、修订说明（散文） |
| 能力测试对比（`capability-comparison.md`） | `spec-update` 独占的验证制品——按能力列出「修复前表现 → 修复后表现 → 证据位置」；与 `spec-verify` 的 Completeness/Correctness/Coherence 三维度（实现 vs 制品）互补而非替代。 | 一致性验证（那是 spec-verify）、能力覆盖率、回归对比（口语） |
| 轻量差异定位 | `spec-update` 默认的根因定位路径——三方比对「变更制品 ↔ 实际实现 ↔ 用户测试现象」，成本低于 `iagent_debug` 的 6 维深度分析；无法给出结论时降级。 | 快速排查（口语）、根因分析（那是 debug 的深度路径） |
| 降级根因定位 | 轻量差异定位无结论时，委派 `iagent_debug` 执行深度根因分析的路径；两者皆无结论时输出「根因未定位」报告并不改任何制品。属显式降级，MUST NOT 把本地执行表述为委派完成。 | 自动回退（未说明谁执行）、debug 委派（未说明条件） |
| 主 SKILL 字符预算（SKILL char budget） | 以生成后 `SKILL.md` 正文字符数（`string.length`）为单位的体积上限；与 500 行预算并行、取更严格者；用于补足行数预算对中文长段落的失真。2026-11-15 裁决取 20,000 字符。 | 行数预算（旧口径）、字节预算（未区分编码） |
| Token 异常（token anomaly） | 由技能 / 协议 / 制品设计导致的上下文注入量异常放大——主 SKILL 超预算、重复协议、references 整文件读取、宿主工具名无效重试、跨阶段全文重读。 | token 爆炸（口语） |
| 宿主专属工具词（host-specific tool token） | 只在某一宿主存在的工具名 / 机制名（如 `TodoWrite`、`mcp__codegraph__*`）；跨宿主技能正文 MUST 用宿主中立表述，由生成期或消费期按宿主解析。 | 工具名（过于宽泛） |
| 生成产物漂移（generated artifact drift） | `skills/` / `.opencode/` / `.claude/` 等生成产物与模板源不一致且无新鲜度守卫；`skills/` 由 parity 测试守护，宿主产物由 update / 刷新守护。 | 缓存过期（语义不同） |
| 一次完成度（one-pass completeness） | propose 收束时制品同时满足结构校验、覆盖校验与验证侧锚点要求，使 Phase 3 首轮即可 PASS 的属性；对端是「写完 → 验 → 补 → 再验」的多轮循环。 | 一次通过、生成质量 |
| 就绪门（readiness gate） | 由 `iagent spec validate --ready` 暴露的 CLI 确定性组合校验（结构完整 / 覆盖完整 / 锚点齐备 / 能力对齐），实现单一源为 `src/core/spec/validation/readiness.ts`；propose 终检 MUST 通过，MUST NOT 含 AI 语义判定。新变更缺项记 `error`，存量变更记 WARN + SKIP。 | 预检、自检（指 propose 内的压缩自检清单时用后者的全称） |
| 验证锚点（verify anchor） | 验证侧消费的 Markdown 标题 / 字段锚点（`### Impact Analysis` / `### 架构影响` / `### Caller Updates` / `[N<id>]`），生成侧与验证侧 MUST 同源（`src/core/spec/validation/anchors.ts`），MUST NOT 两侧各写一份字符串。 | 检查点（指具体可见项时用节点 / 维度 id） |
| 压缩自检清单（condensed self-check） | propose 侧从验证清单同一真源渲染的确定性可判子集（Requirement 有任务 / Scenario 有测试 / 三锚点齐备 / 能力对齐 / 节点标注），不构成用户停门；FAIL 走既有三出口。 | 简化验证（易与降级混淆） |
| 动态加载（dynamic loading） | 按阶段 / 范围 / 相关性决定读取哪些规则与技能，而非启动期全量读取。三层为 `always`（常驻基线）/ `phase`（阶段相关）/ `on-demand`（按需点读），由 `iagent rules --json --type <id>` 与 `iagent skills --json --phase/--scope` 确定性计算。 | 懒加载（仅指第三层）、全量读取 |
| 读取层级（read tier） | 三层读取策略中的一层。`always` = `config.yaml` context + `CLAUDE.md` + `AGENTS.md`（恒读，不参与筛选）；`phase` = 与技能 `metadata.type` 匹配的 `.iagent/rules/<type>.md`（走 `RULE_FILE_NAMES` 单一源）；`on-demand` = 其余源，相关才读。 | 优先级（语义不同） |
| 未读声明（unread declaration） | 产物中逐源记录 `\| 源 \| 相关性 \| 存在 \| 读取 \| 理由 \|` 的表格段，使「不需要读」与「漏读」可区分。声明需读却未读 → `rules-not-read` fail；显式声明不需要读 → not-fail。 | 读取完整性（更窄）、覆盖率 |
| 范围筛选（scope filter） | 依据技能 frontmatter 的 `scope`（backend / frontend）过滤技能与规则。仅在变更范围已明确时启用（MAY），未明确时 MUST NOT 传（禁止猜范围）；`scope` 为空的存量技能不排除。 | 阶段筛选（指 `phases`，语义不同） |
| Git 能力层（git capability） | `src/core/git-capability.ts` 提供的 Git 检测与执行内核——检测函数纯只读（`detectGit` / `isGitRepository` / `findParentRepository` / `probeInstallers`），执行函数接受注入的 `CommandRunner`（安装 / 初始化 / 精确暂存提交 / 推送）。外部进程统一走 `child-process.ts` 的 `spawnCommand`。 | git 工具、git 封装 |
| 安装确认门（install-confirmation） | Git 未安装时呈现的动作级确认门——逐条列出可用安装器与**将执行的确切命令**，确认后才执行。归门白名单第 5 类 `destructive-change`（不可豁免）。 | 安装提示 |
| 归档自动提交（archive auto-commit） | `iagent_spec_archive` / `iagent_spec_bulk_archive` 归档收尾由工具自动执行的本地 commit——只暂存固定清单（MUST NOT `git add -A`）、提交信息尾行 `提案:`、失败不阻断归档。批量归档**整批一次提交**。 | 自动提交（泛指） |
| 推送确认门（push-confirmation） | 归档自动提交成功后是否推送远程的显式确认门。归 `destructive-change`，**不可豁免且 MUST NOT 被 `gate-skip` 跳过**；拒绝则保留本地提交。 | 推送提示 |
| 工作分支（work branch） | 为一次变更 / 修复实现而创建的隔离分支，命名 `iagent/<change-name>`（debug 用 `iagent/debug-<keyword>`，update 用 `iagent/update-<change>`，独立 apply 用 `iagent/apply-<timestamp>`）。实现期全部写操作落在该分支，验证通过后合并回基分支；`branchMode` 为其状态标识（`work-branch` / `none`）。 | 功能分支、feature branch（git flow 语义混淆） |
| 基分支（base branch） | 创建工作分支时所在的分支（`git rev-parse --abbrev-ref HEAD`），记录于 handoff 包 `## 分支状态` 段的 `baseBranch`；合并目标。MUST NOT 硬编码 `main`。 | 主分支（实际可能是 master / develop）、target branch |
| 分支隔离实现（branch-isolated implementation） | 实现期所有写操作发生在工作分支、基分支在合并前不被触碰的策略。准入前 MUST 检查 `git status --porcelain`；脏工作区暂停并三出口（提交 / stash / 取消），MUST NOT 自动 stash、MUST NOT 带脏切换。 | 分支开发 |
| 合并门（merge gate） | 工作分支合并回基分支前的确认门，归门白名单 `destructive-change`（不可豁免、MUST NOT 被 `gate-skip` 跳过），与推送确认在**同一步内一次确认**。归档路径必经此门；debug Phase 7 / spec-update Step 8 在验证 PASS 后自动合并，授权以回执 `mergeAuthorized` / `mergeResult` 表达，MUST NOT 写入 `## 已确认门`。 | 合并确认、merge 提示 |
| 分支状态（branch state） | handoff 包并列节 `## 分支状态`（与六节并列、不计入六节），四字段 `branch` / `baseBranch` / `branchMode` / `createdAt`；apply 写、archive / debug / update 只读复用，段缺失按 `branchMode=none` 继续并记 WARN。 | 分支信息、git 状态 |
| 需求发散（divergence analysis） | 探索/提案阶段强制的影响面扩展推理，五维——直接影响 / 间接影响 / 契约影响 / 同类场景 / 非功能影响。落盘为探索产物 `## 需求发散` 段，proposal `## Impact` 下产出 `### 需求发散承接` 表；每条带 `文件:行` 或 `[推断]` / `[新建]`，维度确无内容写固定字面量 `无`。与流程最终确认门合并呈现，**不新增用户停顿**。 | 需求分析（过宽）、影响分析（那是既有 Impact Analysis 的符号级表） |
| 需求发散判定（divergence readiness check） | 就绪门第 5 判定 `divergence`（`src/core/spec/validation/readiness.ts` + `divergence-check.ts`）—— 纯确定性存在性校验（段存在 + 五维小节非空或显式 `无`），MUST NOT 含 AI 语义判定。新变更缺项 fail、存量变更 skipped + WARN；`skip_specs` / `legacyJson` 不豁免。**不改 D1-D10 编号与 90% 阈值公式**。 | 发散评分、语义评审 |
| 规则条目形态（rule entry form） | `.iagent/config.yaml` 的 `rules:` 列表项可写作两种形态——**类型 id**（`impl` / `test` / `spec`，canonical）与**语义名 stem**（`coding-rules` / `testing-rules`，兼容形态，带 `.md` 亦可）。两形态归一化后指向同一类型与同一规则文件；解析 MUST 去重（同类型按首次出现）。 | 裸文件名、别名类型 |
| rules 归一化（rules normalization） | 解析 `rules:` 列表时把条目解析为 `SkillType` 的过程——先剥离行内注释（`#` 前须为空白），再按 `isSkillType`，最后按 `ruleFileTypeFor(<entry>.md)`；解析失败丢弃该条目并 WARN（文件原文保留），同类型按首次出现去重。`iagent generate --type` 仍只接受类型 id。 | 类型过滤（旧行为，静默丢弃）、别名映射 |
| config rules 对齐（rules alignment） | init / update 与 `iagent_project_init` 对已存在 `config.yaml` 的 `rules:` 段执行的非破坏补齐——只追加**未被任一形态覆盖**的管理型三类型（impl / test / spec），保留用户条目顺序、注释、未知条目与其它段；已覆盖时为空操作（幂等）。 | 规则重写、全量重置 |
| 生效 workflow 集（effective workflow set） | `resolveWorkflows(config.workflows)` 的结果——用户配置（或默认集）+ 依赖注入补全；是孤儿判定与产物过滤的唯一判据。工具 id（`claude` / `pi` / `opencode`）与 workflow id 分属两个命名空间，MUST NOT 混用。 | 工具集、已装清单 |
| 孤儿产物（orphan artifact） | 各工具目录下已安装、但其 workflow id 不在生效集内的 iagent 产物（技能目录 / 指令文件 / 宿主 agent 定义）。由 `iagent doctor` 以 info 级报告、`iagent init` / `update` 以提示列表报告，二者口径一致。 | 孤立文件、多余产物 |
| 增量修订通道（incremental revision channel） | `spec-update` 改造后的能力定位 —— 读取既有提案与实现 → 偏差定位 → 章节级回写 → 内联修复与验证 → 追加修订记录。六步顺序固定，全程内联，零技能委派；不新建变更、不复制提案、不生成新提案。 | 四环节闭环（旧形态）、修复闭环（旧称） |
| 章节级回写（section-level write-back） | 只改写回写清单命中的制品章节 / Requirement / 任务组，未命中的制品不打开写入；写前内存快照，任一写入失败整体回滚。 | 全量改写、整体重写、覆盖式更新 |
| 回归证据（regression evidence） | `revision.md` 条目的固定字段 —— 实际执行的编译命令与受影响测试文件及其 PASS/FAIL 结论（形如 `<命令> → PASS`）；替代已移除的 `capability-comparison.md`。 | 能力对比、修复前后对比（口语） |
| 三方偏差定位（three-way divergence localization） | `spec-update` 的定位口径 —— 「既有提案 ↔ 实际实现 ↔ 用户现象」三方比对；无结论时呈现三出口（补充证据 / 用户自行改用 `iagent-debug` / 返回），MUST NOT 委派 debug。 | 轻量差异定位（旧术语）、双轨根因定位（旧术语） |
| 项目类型（projectType） | 由 `src/core/project-type.ts` 的确定性纯函数从扫描基线判定的项目形态，取值集 |  |
| 维度（dimension） | 项目技能的分域单位（8 个，单一源 `src/core/skill-coverage.ts`）—— |  |
| 关注点（focus point） | 维度内部必须逐条回答的具体检查项（如 `frontend` 下的「表格」「分页」「弹窗」「设计令牌」）。维度是文件，关注点是章节。 | 维度清单（旧散文清单） |
| 覆盖矩阵（coverage matrix） | `resolveCoverage(projectType)` 返回的「项目类型 × 维度 → 适用性 / 执行者 / 关注点」确定性映射（适用性 `applicable` / `not-applicable` / `conditional`）。每个维度恰好一个执行者。 | 生成范围、维度清单 |
| 覆盖清单（skill-coverage.json） | 蒸馏落盘的机器可读结果（`.iagent/skill-coverage.json`，字段 |  |
| 技能族（skill family） | 一次蒸馏产出的全部维度技能集合。存量侧别技能（`frontend-design.md` / |  |
| 锁产物（lock artifacts） | `.codegraph/` 下的四类占用文件 —— `codegraph.lock`（裸 PID 文本写锁，CLI 索引 / sync 持有）、`writer.pid`（JSON 写者归属）、`rebuild.pid`（JSON 重建意图）、`daemon.pid`（JSON daemon 归属）。判定单一源 `src/core/codegraph-state.ts`。 | 锁文件（笼统）、仅 writer.pid |
| 三元一致性（triad consistency） | 判定 CodeGraph 写者是否真正活跃的三个条件 —— 锁记录 PID 存活 + `daemon.log` 中存在该 PID 的 `Listening` 记录 + 两处时间戳差 ≤ 60 秒。任一不满足即 `stale-suspect`。 | 存活校验（只覆盖第一项）、PID 校验 |
| stale-suspect | 证据不足以证明「活跃」的占用状态（PID 复用、日志时间戳不符、锁文件解析失败）。处置固定为只读复用 + 查询失败降级，绝不 `unlock`、绝不删文件。 | 死锁、索引不可用、需要清理 |
| 历史残留（stale artifacts） | 进程已退出但锁产物仍在（含 `daemon.log` 中数月前的旧 `Listening` 行，该文件不轮转）。可由 PID 存活与时间戳判定，区别于「项目中确实没有索引」。 | 陈旧数据（含糊）、脏数据 |
| 审查维度（review dimension） | 审查清单的最小可判定单元，含 id（R1-R9）、名称、覆盖范围、检查项与默认分级；九维为 R1 正确性 / R2 前端实现 / R3 后端服务 / R4 数据库 / R5 数据安全 / R6 通用安全 / R7 性能 / R8 可维护性与规范 / R9 兼容性。唯一定义在 `src/core/templates/review-dimensions.ts`，任一技能正文 MUST NOT 另写副本。 | 检查项（粒度更小）、检查点（指流程节点）、五维（旧形态） |
| 审查阶段（review stage） | 审查能力被消费的时点，取 `design` / `implement` / `code` 三值，写入 `review-report.md` 的 `stage` 列；各阶段阻断阈值不同（design/implement 阻断 P0，code 阻断 P0+P1）。 | 评审阶段、review phase、代码审查阶段（易与「实现后 review 环节」混） |
| 维度适用性（review applicability） | 维度对当前项目的适用判定，取 `applicable` / `not-applicable` / `conditional`；由 `resolveReviewApplicability()` 按扫描基线 `projectType` 确定性判定，缺失时回退配置 context 关键词，两者皆无则全 `conditional`。`not-applicable` 维度不计入分母、MUST NOT 判为缺陷。 | 启用状态（歧义）、覆盖状态（那是 skill-coverage 的语义） |
| 分级阻断（graded blocking） | 按审查阶段设定阻断阈值——design/implement 阻断 P0、code 阻断 P0+P1，P2 全程仅记录；与「全阻断」「非阻断」是不同策略。 | 硬阻断（仅指 P0/P1 这类必须修复项）、软告警 |
| 数据安全（R5）与通用安全（R6） | 审查维度中必须分列的两个安全面——R5 关注数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制；R6 关注注入、越权与认证、CSRF/XSS、依赖与反序列化、凭据处理。二者的判定依据与修复责任人不同，MUST NOT 合并为单一「安全性」维度。 | 安全性（旧五维单维度名）、信息安全（过宽） |
| UI 自动操作层（UI automation layer） | `iagent_test` 的第三个测试层级（与 Unit / Functional 并列），在真实浏览器中对 web 应用执行导航、填表、点击与可见结果断言，产出逐条「步骤 / 操作 / 预期 / 实际 / 证据」记录。缺省关闭（`testGate.uiVerification=false`），仅在 `tasks.md` 含 `[UI测试]` 任务或项目显式开启时执行。 | 单元测试（层级不同）、E2E 测试（工具语义不同）、UI 测试（口语） |
| ego lite | 面向 AI Agent 的 Chromium 浏览器产品（`citrolabs/ego-lite`），与用户共享登录态，每个 Agent 一个隔离 Space；仅支持 macOS / Windows，Linux 未支持。 | ego（歧义）、ego 浏览器插件、ego lite 浏览器（冗余） |
| ego-browser | ego lite 提供的 CLI / 运行时。`ego-browser skill` 输出与安装版本匹配的使用指南；`ego-browser nodejs` 执行内联 JS 驱动页面工具（snapshot / fill / click / wait / navigate / capture）。由 ego lite 的 GUI onboarding 注册到 PATH。 | ego CLI（不存在）、ego-lite CLI |
| ego lite 安装确认门（ego lite install gate） | project-init Step 0.5 的前置环境检查中，`ego-browser` 缺失且平台受支持时呈现的 `destructive-change` 类确认门，展示官方下载 / 安装步骤（仅 `lite.ego.app` / `cdn.ego.app`）；拒绝或失败记 WARN 并继续，MUST NOT 静默安装。 | 安装提示（非门）、自动安装（行为相反） |
| worktree 分支隔离（worktree branch isolation） | 以 `git worktree` 为每个变更流程创建独立工作目录（`.worktrees/<name>/`）与独立工作分支，流程内读写与命令 cwd 以 `worktreePath` 为根、数据与主工作区及其他流程完整隔离的机制；流程收束后合并回基分支并移除 worktree。 | 工作目录隔离（未限定 git worktree）、分支隔离（旧主工作区切换语义） |
| 种子化（worktree seeding） | 创建 worktree 时从主工作区复制 `.iagent/` 与 `openspec/`（含未跟踪内容）并为依赖目录（`node_modules` / `.venv` 等）建立目录联接/符号链接的初始化动作；单项失败记 WARN 不阻断。 | 数据拷贝（泛称）、worktree 初始化（与 git init 混） |
| worktree 路径（worktreePath） | `.worktrees/<变更名>`（debug 为 `<keyword>`、spec-update 为 `<change>`、独立 apply 为 `apply-<timestamp>`），受 `.gitignore` 的 `.worktrees/` 条目忽略；写入 handoff 包 `## 分支状态` 并列节的第五字段。 | 工作树目录（口语）、worktree 根（歧义） |
| worktree 合并语义（worktree merge semantics） | 合并回基分支前校验主工作区当前分支 = `baseBranch`（不一致暂停，不强制 checkout），合并从主工作区执行 `git -C <mainRoot> merge --no-ff <branch>`；归档默认自动合并并移除 worktree，用户显式指令优先；冲突/失败暂停列清单，MUST NOT 自动 stash / abort / reset --hard / 丢弃产出。 | 合并门（旧不可豁免门语义，已取消） |

## 架构决策

无 ADR

> 已复核 ADR 三条件（难以逆转 / 脱离上下文令人意外 / 真实权衡）：本决策本质是将既有分支隔离扩展为 worktree 隔离，属可逆的工具能力演进，不构成需 ADR 固化的架构转折；实现须同步更新 `openspec/specs/git-branch-capability/spec.md`、`branch-isolated-workflow/spec.md`、`git-capability-cli/spec.md` 与 `AGENTS.md` 守则 10.5。

## 边界场景

- [x] BS1 无 Git / 非仓库 / detached HEAD → `branchMode=none` + WARN，在主工作区照常执行全流程
- [x] BS2 主工作区有未提交改动 → 不阻断 worktree 创建与流程推进；合并回基分支时若因主工作区脏导致失败 → 暂停报告，MUST NOT 自动 stash / reset --hard
- [x] BS3 worktree / 分支已存在（中断续跑）→ 复用既有 worktree（校验分支一致，不覆盖不重置）；路径异常或分支不一致 → 失败/降级并报告
- [x] BS4 新 worktree 缺少被忽略/未跟踪数据（`.iagent/`、`openspec/specs`、`openspec/explorations`、`CONTEXT.md`、`node_modules` 等）→ 创建时种子化复制 + 依赖目录链接；单项失败记 WARN 不阻断，缺失影响运行时报错并给出手工修复指引
- [x] BS5 合并冲突 → 暂停列冲突文件清单，MUST NOT abort / reset --hard / 丢弃产出，归档结果不回滚，worktree 保留待用户处置
- [x] BS6 worktree 移除失败（文件占用 / 权限不足）→ 记 WARN + 残留路径，不阻断；合并成功与否如实报告
- [x] BS7 旧 `branchMode=work-branch` 的 handoff（升级前存量）→ 按旧语义兼容读取，不猜 worktreePath，记 WARN
- [x] BS8 多个变更流程并行 → 各自独立 worktree 目录与分支，互不干扰；同名冲突按后缀/时间戳唯一化，不覆盖
- [x] BS9 归档自动合并时用户显式指令（拒绝合并 / 指定目标分支 / 保留 worktree）→ 按用户实际指令处理，不删除用户要求保留的分支与目录
- [x] BS10 worktree 创建后流程失败/暂停 → 保留 worktree 与分支并报告路径，resume 时复用同一 worktree
- [x] BS11 合并时主工作区当前分支 ≠ `baseBranch`（用户期间切过分支）→ 校验 `currentBranch(mainRoot) === baseBranch`：一致直接合并；不一致 → 暂停报告并按用户指令处理，MUST NOT 在主工作区强制 checkout 覆盖用户切换

## Decisions

- D1 纳入范围：所有需要修改文件的变更流程（explore / workflow / auto-workflow / debug / spec-update / 独立 spec-propose / spec-apply）纳入 worktree 隔离流程 — 来源：用户提示词门确认①
- D2 创建时机：worktree 在实现入口创建（不提前到探索入口） — 来源：用户提示词门确认②
- D3 存放位置与收束：worktree 存放在仓库内子目录并配套 `.gitignore` 策略；流程完成后合并回基准分支 — 来源：用户提示词门确认③
- D4 主工作区脏状态：主工作区存在未提交改动时 worktree 流程正常处理（不阻断） — 来源：用户提示词门确认④
- D5 合并与移除：归档时自动合并并移除 worktree；用户有明确指令时按用户实际指令处理 — 来源：用户提示词门确认⑤
- D6 各流程 worktree 创建入口：`workflow` / `auto-workflow` 在 Phase 2 propose 首个写文件点创建，Phase 2→5 全程复用（Phase 1 探索在主目录，迁移探索文件入 worktree）；`debug` 在 Phase 4 修复前创建（补齐现缺准入段）；`spec-update` 在第 5 步前创建；独立 `spec-propose` 在制品生成开始时创建；独立 `spec-apply` 在 Step 5.5 门后、Step 6 前创建 — 来源：grill 批量 1 确认
- D7 特殊流程：`spec-explore` 独立调用不创建 worktree（只写探索文件，后续 propose/apply 创建时迁移入内）；`spec-archive` 只读复用已有 worktree；`spec-bulk-archive` 维持不纳入 — 来源：grill 批量 1 确认
- D8 归档合并语义：取消归档合并门，默认自动合并并移除 worktree；用户显式指令优先（拒绝合并 → 保留 worktree 与分支；指定目标分支 → 按指定分支合并；要求保留 → 不移除）；冲突/失败暂停列清单 — 来源：grill 批量 1 确认
- D9 worktree 路径：`.worktrees/<change-name>/`（debug `<keyword>`、update `<change>`、独立 apply `apply-<timestamp>`，与分支名同源）；`.gitignore` 追加 `.worktrees/` — 来源：grill 批量 1 确认
- D10 种子化：创建 worktree 时从主工作区复制 `.iagent/` 与 `openspec/`（含未跟踪内容）；对 `node_modules` / `.venv` 等依赖目录建目录联接/符号链接，失败记 WARN 并提示在 worktree 内安装；种子白名单写入协议单一源 — 来源：grill 批量 1 确认
- D11 CLI：新增 `iagent git worktree --create <name> [--branch <b>] [--base <b>] [--json]` 与 `--remove <name> [--json]`，输出 `{ action, worktreePath, branch, baseBranch, reason? }`；保留 `branch` / `merge` 兼容；技能确定性调用，不手拼 git 命令 — 来源：grill 批量 1 确认
- D12 状态载体与工作根：handoff 包 `## 分支状态` 增 `worktreePath` 字段，`branchMode` 取值扩展为 `worktree` / `none`（旧 `work-branch` 兼容读 + WARN）；首个创建 worktree 的技能写入（不再仅 apply 写）；worktree 建立后流程内全部读写与命令 cwd 以 `worktreePath` 为根；`.openspec-tmp` 证据落在 worktree 内 — 来源：grill 批量 1 确认
- D13 无 Git 降级：无 Git / 非仓库 / detached HEAD → `branchMode=none` + WARN，在主工作区照常执行 — 来源：grill 批量 1 确认
- D14 已存在/失败：worktree 已存在 → 复用（校验分支一致，不覆盖不重置）；创建失败 / 非法名 → 降级 `branchMode=none` + WARN 继续（不阻断） — 来源：grill 批量 1 确认
- D15 脏状态与合并：worktree 模式下不因主工作区未提交改动暂停；合并由主工作区执行 `git -C <mainRoot> merge --no-ff <branch>`；冲突或主工作区脏导致失败 → 暂停列清单，MUST NOT 自动 stash / `merge --abort` / `reset --hard` / 丢弃产出，归档不回滚 — 来源：grill 批量 1 确认
- D16 合并目标分支校验：合并前校验主工作区当前分支 === `baseBranch`；一致才直接合并；不一致（用户期间切换分支）→ 暂停报告并按用户指令处理，MUST NOT 在主工作区强制 checkout 覆盖用户切换 — 来源：设计阶段审查镜头 R1 发现（待流程最终确认门确认）

## 硬约束

- 主工作区存在未提交改动时 MUST NOT 阻断 worktree 流程 — source: D4
- 流程完成后 MUST 合并回基准分支 — source: D3
- worktree 目录 MUST 受 `.gitignore` 策略保护 — source: D3
- 归档时 MUST 自动合并并移除 worktree，存在用户指令时 MUST 按用户实际指令处理 — source: D5
- `## 分支状态` MUST 含 `worktreePath` 字段；`branchMode` 取值域 MUST 为 `worktree` / `none`（旧 `work-branch` 仅兼容读并记 WARN） — source: D12
- worktree 建立后流程内全部读写与命令 cwd MUST 以 `worktreePath` 为根 — source: D12
- 合并冲突/失败 MUST NOT 自动 stash、`merge --abort`、`reset --hard` 或丢弃产出 — source: D15
- 依赖目录种子化失败 MUST 仅记 WARN 并提示，不阻断主流程 — source: D10

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
| :--- | :--- | :--- | :--- |
| 2026-12-29 | expand | 补充 D16（合并前校验主工作区当前分支 = baseBranch）与 BS11 | 设计阶段审查镜头 R1 发现分支漂移风险 |

## Pending

### For Phase 2 Impact Analysis

- `createWorkBranch` (`src/core/git-capability.ts:373`) - Priority: HIGH
- `mergeWorkBranch` (`src/core/git-capability.ts:451`) - Priority: HIGH
- `deleteMergedBranch` (`src/core/git-capability.ts:497`) - Priority: HIGH
- `runGitBranch` / `runGitMerge` / `buildGitCommand` (`src/commands/git.ts:107,142,156`) - Priority: HIGH
- `renderBranchStateSection` / `renderApplyBranchAdmission` / `renderApplyBranchCommit` / `renderArchiveMergeSection` / `renderAutoMergeSection` / `renderBranchNonGoals` (`src/core/templates/branch-isolation.ts:29-79`) - Priority: HIGH
- `spec-apply` / `spec-archive` / `spec-update` / `debug` / `workflow` / `auto-workflow` / `spec-explore` / `spec-propose` 模板接线 - Priority: HIGH
- `openspec/specs/git-branch-capability/spec.md` / `branch-isolated-workflow/spec.md` / `git-capability-cli/spec.md` - Priority: HIGH
- `test/branch-isolated-workflow.test.ts` / `test/git-command.test.ts` / `test/archive-auto-commit.test.ts` / `test/spec-update-skill.test.ts` - Priority: MEDIUM
- `AGENTS.md` 守则 10.5 / `.iagent/rules/coding-rules.md:26` - Priority: MEDIUM

### Security Concerns

- 无（Semgrep MCP 不可用，未执行安全扫描）

### Business Validation

- worktree 内未跟踪 / 被 `.gitignore` 忽略的流程数据（`.iagent/`、`openspec/specs`、`openspec/explorations`、`openspec/CONTEXT.md`、`.openspec-tmp`）如何进入 worktree 是方案关键前置，需在 grill 确认。

### Unresolved Decisions

无
