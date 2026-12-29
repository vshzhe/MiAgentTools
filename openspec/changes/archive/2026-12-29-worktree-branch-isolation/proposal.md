## Why

当前 Git 分支隔离仅在 `apply` / `archive` / `debug` / `spec-update` 的实现期用 `git checkout -b` 切换**主工作区**分支：

- 探索、提案、验证阶段仍在主工作区直接写文件，`openspec/` 制品、探索文件与 `.openspec-tmp/` 证据与主工作区共享，流程间并发或中断时数据互相污染；
- 脏主工作区必须暂停（三出口）才能创建分支，打断实现流程；
- `debug` 正文缺少分支准入段，`branchMode` 依赖上游写入；`workflow` / `auto-workflow` 的 propose 产物落在主工作区，后续跨阶段衔接脆弱。

改用 **git worktree** 隔离：每个变更流程在实现入口创建独立工作目录（`.worktrees/<name>/`）与工作分支，流程内全部读写与命令 cwd 以 `worktreePath` 为根，数据与主工作区及其他流程完整隔离；收束后合并回基准分支并移除 worktree。

## What Changes

- **新增 worktree 能力内核**（`src/core/git-capability.ts`）：`createWorktree`（创建/复用 + 分支校验 + 种子化 `.iagent/`、`openspec/` 与依赖目录链接）、`mergeWorktreeBranch`（合并前校验主工作区当前分支 = `baseBranch`、从主工作区 `git -C <mainRoot> merge --no-ff <branch>`、冲突不 abort）、`removeWorktree`（`git worktree remove` + 已合并分支删除）与 worktree 路径派生/名校验，全部接受注入 `GitCommandRunner`。
- **新增 CLI 子命令**：`iagent git worktree --create <name> [--branch <b>] [--base <b>] [--json]` / `--remove <name> [--json]`；保留既有 `branch` / `merge` 子命令兼容；同步 `completion.ts` 补全表。
- **改造分支隔离协议单一源**（`src/core/templates/branch-isolation.ts`）：协议正文改为 worktree 语义；handoff `## 分支状态` 新增 `worktreePath`，`branchMode` 取值域改为 `worktree` / `none`（旧 `work-branch` 兼容读 + WARN）；渲染器覆盖全部接入技能。
- **四技能与编排器接线**：`spec-apply`、`spec-archive`、`spec-update`、`debug` 改写为 worktree 生命周期；`spec-propose`、`spec-explore`、`workflow`、`auto-workflow` 补齐创建入口 / 只读复用 / 迁移约定。worktree 建立后流程内所有读写与 cwd 以 `worktreePath` 为根，`.openspec-tmp/` 证据落在 worktree 内。
- **BREAKING 合并语义调整**：归档合并门取消，归档默认自动合并并移除 worktree；用户显式指令优先（拒绝合并 / 指定目标分支 / 保留 worktree）；debug / spec-update 验证 PASS 后自动合并并移除；冲突或主工作区脏导致失败 → 暂停列清单，**MUST NOT** 自动 stash / `merge --abort` / `reset --hard` / 丢弃产出，归档不回滚。
- **文档与规则同步**：更新 `AGENTS.md` 守则 10.5、`.iagent/rules/coding-rules.md` 对应规则行、`openspec/specs/` 相关规格与测试。

## Capabilities

### New Capabilities

- `worktree-branch-capability`: Git worktree 隔离内核——创建/复用（含种子化安全边界）、合并前基分支校验与合并、移除与分支清理、路径与名校验、失败降级与不 abort 约束。

### Modified Capabilities

- `branch-isolated-workflow`: 分支隔离生命周期由「主工作区切分支」改为「独立 worktree 全流程隔离」——创建入口、状态载体（`worktreePath`）、工作根、合并与移除时机、旧 `work-branch` 兼容读。
- `git-capability-cli`: `iagent git` 命令组新增 `worktree` 子命令与补全表同步；既有 `status` / `init` / `branch` / `merge` 契约不变。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `createWorkBranch` | `src/core/git-capability.ts:373` | `runGitBranch`、branch-isolation 协议 | `test/git-command.test.ts`、`test/branch-isolated-workflow.test.ts` | 保留兼容；新增 worktree 创建函数并承载种子化/复用校验 |
| `mergeWorkBranch` | `src/core/git-capability.ts:451` | `runGitMerge`、archive/debug/update 合并步骤 | `test/git-command.test.ts`、`test/branch-isolated-workflow.test.ts` | 新增 `mergeWorktreeBranch`：基分支校验 + `git -C <mainRoot> merge --no-ff`，冲突不 abort |
| `deleteMergedBranch` | `src/core/git-capability.ts:497` | archive/debug/update 清理步骤 | `test/git-command.test.ts` | worktree 移除后调用；失败仅 WARN |
| `runGitBranch` / `runGitMerge` / `buildGitCommand` | `src/commands/git.ts:107,142,156` | 技能正文 `iagent git ...` 确定性调用 | `test/git-command.test.ts`、`test/completion.test.ts` | 保留既有子命令；新增 `worktree` 子命令与 JSON 输出 |
| `renderBranchStateSection` / `renderApplyBranchAdmission` / `renderApplyBranchCommit` / `renderArchiveMergeSection` / `renderAutoMergeSection` / `renderBranchNonGoals` | `src/core/templates/branch-isolation.ts:29-79` | `spec-apply` / `spec-archive` / `spec-update` / `debug` 四模板插值 | `test/branch-isolated-workflow.test.ts` | 改为 worktree 协议；`worktreePath` 字段、`branchMode=worktree`、自动合并移除、旧值兼容 |
| `getSpecApplyChangeSkillTemplate` / `getSpecArchiveChangeSkillTemplate` / `getSpecUpdateSkillTemplate` / `getDebugSkillTemplate` | `src/core/templates/workflows/spec-apply.ts:280`、`spec-archive.ts:69`、`spec-update.ts:67`、`debug.ts` | 编排器 Phase 4 / Phase 5 委派正文 | `test/branch-isolated-workflow.test.ts`、`test/spec-update-skill.test.ts`、`test/archive-auto-commit.test.ts` | 接入 worktree 入口与 worktreePath 根路径约定 |
| `getSpecProposeSkillTemplate` / `getSpecExploreSkillTemplate` / `getWorkflowSkillTemplate` / `getAutoWorkflowSkillTemplate` | `src/core/templates/workflows/spec-propose.ts:19`、`spec-explore.ts`、`workflow.ts:144`、`auto-workflow.ts:17` | 流程编排入口与阶段衔接 | `test/stage-continuation.test.ts`、`test/proposal-readiness-chain.test.ts`、`test/review-multistage.test.ts` | 补齐 worktree 创建入口 / 迁移 / 只读复用约定 |
| `AGENTS.md` 守则 10.5 / `.iagent/rules/coding-rules.md:26` | 仓库根 | 全部技能的规则基线 | `test/doc-anchors.test.ts` | 同步 worktree 语义与不 abort 约束 |
| `openspec/specs/branch-isolated-workflow/spec.md` / `git-capability-cli/spec.md` | `openspec/specs/` | 规格驱动实现与验证 | — | 同步需求变更；新增 `worktree-branch-capability/spec.md` |

### 直接影响的文件

- `src/core/git-capability.ts`: 新增 worktree 创建/合并/移除与种子化能力
- `src/commands/git.ts`: 新增 `worktree` 子命令
- `src/commands/completion.ts`: 同步 `IAGENT_COMMANDS` 的 `git` 条目
- `src/core/templates/branch-isolation.ts`: worktree 协议单一源改写
- `src/core/templates/workflows/spec-apply.ts`: 分支准入改 worktree、worktreePath 根路径
- `src/core/templates/workflows/spec-archive.ts`: 自动合并 + 移除 worktree
- `src/core/templates/workflows/spec-update.ts`: worktree 准入与验证后自动合并移除
- `src/core/templates/workflows/debug.ts`: 补齐 Phase 4 worktree 准入，Phase 7 自动合并移除
- `src/core/templates/workflows/spec-propose.ts`: 制品生成起点创建 worktree 约定
- `src/core/templates/workflows/spec-explore.ts`: 独立探索不创建 worktree 的说明
- `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts`: Phase 2→5 worktree 复用与 worktreePath 传递
- `AGENTS.md`: 守则 10.5 更新
- `.iagent/rules/coding-rules.md`: 规则行更新
- `skills/` 静态快照: `pnpm generate:skills` 重建
- `test/branch-isolated-workflow.test.ts`、`test/git-command.test.ts`: 新增/调整断言

### 向后兼容

- 旧 handoff `## 分支状态` 中 `branchMode=work-branch` 仅兼容读：按无 worktree 处理并记 WARN，不猜测 `worktreePath`。
- 既有 `iagent git status|init|branch|merge` 子命令契约不变；`worktree` 为增量新增。
- 非 Git / 非仓库 / detached HEAD 仍降级 `branchMode=none` + WARN，行为与现状一致。
- 归档合并门取消属行为变更（**BREAKING**）：默认自动合并并移除 worktree，用户显式指令优先。
