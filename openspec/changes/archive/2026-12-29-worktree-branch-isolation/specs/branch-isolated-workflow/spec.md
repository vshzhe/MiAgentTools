## ADDED Requirements

### Requirement: worktree 分支状态载体

系统 SHALL 在变更级 handoff 包 `.openspec-tmp/pipeline-<change-name>/handoff-pack.md` 中新增并列节 `## 分支状态`（与既有六节并列、**不计入六节**），记录 `branch` / `baseBranch` / `worktreePath` / `branchMode` / `createdAt` 五个字段。

- `branchMode` 取值域 SHALL 为 `worktree` / `none`（旧值 `work-branch` 仅作兼容读）
- 写入方 SHALL 为**首个创建 worktree 的技能**（`workflow` / `auto-workflow` 的 propose 入口、独立 `spec-propose`、`spec-apply`、`spec-update`、`debug`）；读取方为其余阶段技能（只读复用）
- `worktreePath` SHALL 为相对项目根的 `.worktrees/<name>`（正斜杠归一化），`branchMode=worktree` 时必填
- 节缺失、字段缺失或 `branchMode=work-branch` 时，读取方 SHALL 按 `branchMode=none` 继续并记 WARN，MUST NOT 猜测 `worktreePath` 或分支名
- worktree 建立后，流程内全部文件读写与命令 cwd SHALL 以 `worktreePath` 为根；`.openspec-tmp/` 证据同样落在 worktree 内

#### Scenario: 首个创建者写入完整状态

- **WHEN** 流程在实现入口成功创建 `.worktrees/worktree-branch-isolation`
- **THEN** handoff 包 SHALL 含 `## 分支状态` 段，`branchMode=worktree`、`branch`、`baseBranch`、`worktreePath`、`createdAt` 均为实际值

#### Scenario: 节缺失或旧值视为不分枝

- **WHEN** archive / debug / update 读取 handoff 包但无 `## 分支状态` 段，或 `branchMode=work-branch`
- **THEN** 按 `branchMode=none` 继续、跳过合并与移除，并记 WARN，MUST NOT 猜测 worktree 路径

### Requirement: apply worktree 准入

`iagent_spec_apply` SHALL 在 **Step 5.5 设计确认门之后、Step 6 批调度之前**执行 worktree 准入：

1. 运行 `iagent git status --json` 探测 Git 可用性与仓库状态
2. **不可用 / 非仓库 / detached HEAD** → `branchMode=none` + WARN，在主工作区照常进入 Step 6（行为与现状一致）
3. **可用** → 运行 `iagent git worktree --create <change-name> --branch iagent/<change-name> --json`（幂等：`created` / `reused` 均视为就绪；主工作区脏 SHALL NOT 阻断）
   - 成功 → 向 handoff 包 `## 分支状态` 写入 `branch` / `baseBranch` / `worktreePath` / `branchMode=worktree` / `createdAt`
   - 失败 / 非法名 → 降级 `branchMode=none` + WARN 并继续
4. worktree 就绪后，Step 6 及之后全部读写与命令 cwd SHALL 以 `worktreePath` 为根

**MUST NOT 在主工作区 `git checkout` 切换分支**、**MUST NOT 自动 `git stash`**、**MUST NOT 带脏工作区切换分支**、**MUST NOT 覆盖既有同名 worktree / 分支**。

#### Scenario: 主工作区干净创建 worktree

- **WHEN** apply 通过设计确认门且项目为 Git 仓库
- **THEN** 创建 `.worktrees/<change-name>` 与 `iagent/<change-name>` 并写入 `## 分支状态`，随后进入 Step 6

#### Scenario: 主工作区脏仍正常创建

- **WHEN** 主工作区存在未提交改动
- **THEN** 创建 worktree 并继续流程，不暂停、不要求 stash

#### Scenario: 无 Git 降级

- **WHEN** 项目无 Git 或不是仓库
- **THEN** `branchMode=none` + WARN，Step 6 在主工作区照常执行

### Requirement: apply worktree 模式下的实现期提交

`iagent_spec_apply` 的 Step 10.5 语义 SHALL 按 `branchMode` 分叉：

- **`branchMode=worktree`** → 按固定清单（`proposal.md` / `design.md` / `tasks.md` / `exploration.md` / `.openspec.yaml` / `specs/**/*.md`）+ 本次变更相关代码改动，**精确提交到 worktree 内工作分支**（`git add -- <具体路径>` + `git commit`，cwd=`worktreePath`），提交信息沿用 `iagent_commit` 规范并尾行 `提案: <change-name>`；提交前 SHALL 展示拟暂存清单
- **`branchMode=none`** → 保持现状（在主工作区只精确暂存、不提交）

提交失败 SHALL 记 WARN 并继续（MUST NOT 阻断收尾）；**MUST NOT** 使用 `git add -A` / `git add .` / 目录通配。该提交属**实现期隔离动作**，MUST NOT 被表述为归档自动提交。

#### Scenario: worktree 模式精确提交

- **WHEN** `branchMode=worktree` 且全部任务完成
- **THEN** 技能 SHALL 在 worktree 内精确提交并尾行 `提案: <change-name>`

#### Scenario: 非 worktree 模式保持只暂存

- **WHEN** `branchMode=none`
- **THEN** 技能 SHALL 只精确暂存、MUST NOT 执行 `git commit`

#### Scenario: 提交失败不阻断

- **WHEN** 精确提交被钩子拒绝或身份未配置
- **THEN** 记 WARN 并继续收尾，MUST NOT 阻断

### Requirement: 归档自动合并与移除

`iagent_spec_archive` SHALL 在 **Step 7.5（归档自动提交）之后、Step 8（摘要）之前**执行合并与移除步骤：

1. 读取 `## 分支状态`；`branchMode≠worktree` → 跳过合并与移除并记日志（旧 `work-branch` 记 WARN 并跳过）
2. **默认自动合并**（不再呈现合并确认门）：调用 `iagent git worktree --merge <name> --into <baseBranch> --json`（内部先校验主工作区当前分支 === `baseBranch`）
3. **用户显式指令优先**：用户拒绝合并 → 保留 worktree 与分支，正常结束归档；用户指定目标分支 → 按指定目标分支合并；用户要求保留 → 不执行移除
4. **主工作区当前分支 ≠ baseBranch**（分支漂移）→ 暂停报告并按用户指令处理，MUST NOT 在主工作区强制 `git checkout` 覆盖切换
5. **冲突 / 主工作区脏导致合并失败** → 暂停 + 冲突/失败清单，MUST NOT 自动 `git stash` / `git merge --abort` / `git reset --hard` / 丢弃产出；MUST NOT 回滚归档
6. **成功** → `iagent git worktree --remove <name> --json`（`git worktree remove` + 已合并分支 `git branch -d`，失败仅 WARN + 残留路径）；推送确认门照常（拒绝则保留本地合并）
7. 合并失败 MUST NOT 阻断或回滚归档、MUST NOT 改写 `openspec/changes/archive/**`

#### Scenario: 归档默认自动合并并移除

- **WHEN** 归档完成且 `branchMode=worktree`、主工作区当前分支 = baseBranch、无冲突、用户无相反指令
- **THEN** 技能 SHALL 自动合并回 `baseBranch`、移除 worktree 并删除已合并分支，摘要记录合并与移除结果

#### Scenario: 用户指令优先

- **WHEN** 用户在归档时明确拒绝合并或要求保留 worktree
- **THEN** 保留 worktree 与分支，归档正常完成，MUST NOT 删除用户要求保留的内容

#### Scenario: 分支漂移暂停

- **WHEN** 主工作区当前分支不等于 `baseBranch`
- **THEN** 暂停并报告，MUST NOT 强制 checkout 或合并

#### Scenario: 合并冲突暂停

- **WHEN** 合并产生冲突
- **THEN** 暂停并列出冲突文件，MUST NOT abort / reset --hard / stash、MUST NOT 回滚归档

### Requirement: debug 与 spec-update 的 worktree 自动合并

`iagent_debug` 与 `iagent_spec_update` SHALL 在验证 PASS 后自动合并并移除 worktree：

- **debug Phase 4 修复前**：执行 worktree 准入（`iagent git worktree --create <keyword> --branch iagent/debug-<keyword>`），写入 `## 分支状态`；后续修复与验证以 `worktreePath` 为根
- **spec-update 第 5 步前**：执行 worktree 准入（`iagent git worktree --create update-<change> --branch iagent/update-<change>`），写入 `## 分支状态`
- **授权来源**：验证 PASS 结论；回执 SHALL 携带 `mergeAuthorized: true` 与 `mergeResult`
- **门账本**：合并授权 MUST NOT 写入 `## 已确认门` 段；SHALL 以回执字段表达
- **合并与移除**：`iagent git worktree --merge` → 成功后 `iagent git worktree --remove`（失败仅 WARN）；冲突 → 暂停列清单，MUST NOT abort、MUST NOT 声明验证失败
- **无 worktree**（`branchMode=none`）→ 跳过合并与移除并记日志

#### Scenario: debug Phase 4 创建 worktree 并于 Phase 7 自动合并

- **WHEN** debug 进入 Phase 4 修复
- **THEN** 创建 worktree 并写入 `## 分支状态`；Phase 7 验证 PASS 后自动合并、移除 worktree，回执含 `mergeAuthorized: true` 与 `mergeResult`

#### Scenario: update 验证通过后自动合并移除

- **WHEN** spec-update 第 5 步创建 worktree 且第 6 步验证 PASS
- **THEN** 自动合并并移除 worktree，语义与 debug 一致

#### Scenario: 自动合并冲突

- **WHEN** 自动合并产生冲突
- **THEN** 暂停并列出冲突，MUST NOT 声称验证失败、MUST NOT abort

### Requirement: worktree 分支隔离非目标

分支隔离能力的技能正文 SHALL 显式声明：

- **不覆盖 SVN 项目**（由 `iagent_svn_commit` 承担，分支语义不适用）
- **不实现自动冲突解决**（冲突一律暂停由用户处置）
- **`spec-bulk-archive` 不纳入**（沿用整批一次提交）
- **MUST NOT 自动 `git stash` / `git merge --abort` / `git reset --hard` / 丢弃产出**
- **MUST NOT 在主工作区强制 `git checkout` 覆盖用户的分支切换**

#### Scenario: 正文声明非目标

- **WHEN** 审阅 `iagent_spec_apply` / `iagent_spec_archive` / `iagent_debug` / `iagent_spec_update` 的分支段落
- **THEN** SHALL 可检索到 SVN 非目标、不自动解决冲突与不 abort/reset/stash 声明

### Requirement: 各流程 worktree 创建入口

worktree SHALL 在各流程的**实现入口**创建并在同一流程内跨阶段复用（不提前到探索阶段，不重复创建）：

| 流程 | 创建入口 | 复用范围 |
| :--- | :--- | :--- |
| `workflow` / `auto-workflow` | Phase 2 `iagent_spec_propose` 首个写文件点 | Phase 2 → Phase 5 全程同一 worktree |
| `debug` | Phase 4 修复前（补齐既有缺失准入段） | Phase 4 → Phase 7 |
| `spec-update` | 第 5 步内联修复前 | 第 5 → 第 6 步 |
| 独立 `spec-propose` | 制品生成开始时 | propose 全程 |
| 独立 `spec-apply` | Step 5.5 设计确认门后、Step 6 前 | apply 全程 |
| `spec-explore`（独立） | 不创建（仅写探索文件） | 后续 propose / apply 创建时迁移探索文件入 worktree |
| `spec-archive` | 只读复用已有 worktree | 归档全程 |
| `spec-bulk-archive` | 不纳入（维持既有非目标） | — |

- `workflow` / `auto-workflow` 的 Phase 1 探索在主工作区进行，Phase 2 创建 worktree 后 SHALL 把探索文件迁移到 worktree 内 `openspec/changes/<change-name>/exploration.md`
- 创建入口 MUST 经 `iagent git worktree --create <name> [--branch <branch>] --json` 确定性执行，MUST NOT 由模型手拼 `git worktree`
- 已存在 worktree（中断续跑）SHALL 复用同一 worktree，不重建、不覆盖

#### Scenario: 自动工作流 Phase 2 创建并全程复用

- **WHEN** `auto-workflow` 进入 Phase 2 propose 制品生成
- **THEN** propose 入口创建 worktree，后续 verify / apply / archive 均使用同一 `worktreePath`

#### Scenario: 独立 spec-explore 不创建 worktree

- **WHEN** 用户独立调用 `iagent_spec_explore`
- **THEN** 不创建 `.worktrees/` 与工作分支，仅写探索文件

#### Scenario: 续跑复用既有 worktree

- **WHEN** 流程在 worktree 创建后暂停，resume 再次进入入口
- **THEN** 返回 `reused` 并复用既有 worktreePath 与分支，不重置

### Requirement: worktree 内工作根与种子化数据

worktree 创建后，流程内全部制品 / 证据 / 临时文件 SHALL 以 `worktreePath` 为工作根：

- 命令执行 cwd 与文件路径 SHALL 指向 worktree 根；`.openspec-tmp/pipeline-<change-name>/`（handoff 包、compile-report、test-report、conformance-report、review-report）落在 worktree 内
- 创建时 SHALL 执行**种子化**：从主工作区复制 `.iagent/` 与 `openspec/`（含未跟踪 / 被忽略内容），并为依赖目录（`node_modules` / `.venv`）建立目录联接或符号链接；白名单为单一源常量
- 种子化单项失败 SHALL 记 WARN 并提示手工修复，MUST NOT 阻断流程；MUST NOT 把种子化失败表述为已完成
- 主工作区存在未提交改动 SHALL NOT 阻断 worktree 创建与流程推进

#### Scenario: 制品与证据落在 worktree 内

- **WHEN** worktree 建立后执行 compose / apply / verify
- **THEN** handoff 包与 compile/test/conformance/review 证据均写在 `<worktreePath>/.openspec-tmp/pipeline-<change-name>/`

#### Scenario: 被忽略数据种子化

- **WHEN** 主工作区 `.iagent/`、`openspec/specs`、`openspec/explorations`、`openspec/CONTEXT.md` 存在且被 `.gitignore` 忽略
- **THEN** 新 worktree 内 SHALL 具备这些数据（复制），使技能在 worktree 内可读规则与规格

#### Scenario: 主工作区脏不阻断

- **WHEN** 主工作区存在未提交改动且流程进入 worktree 实现入口
- **THEN** SHALL 正常创建或复用 worktree 并继续流程，MUST NOT 因主工作区脏暂停

### Requirement: 旧版兼容与降级

旧装机与中断流程 SHALL 兼容，失败不阻断主流程：

- **旧 `branchMode=work-branch`**：读取方按 `branchMode=none` 处理并记 WARN，不执行合并/移除、不猜 `worktreePath`
- **无 Git / 非仓库 / detached HEAD**：`branchMode=none` + WARN，在主工作区照常执行全流程
- **创建失败 / 非法名**：降级 `branchMode=none` + WARN 继续
- **worktree 移除 / 临时工作区清理失败**：记 WARN + 残留路径，不阻断，不否认已完成的合并与归档
- **流程失败 / 暂停**：保留 worktree 与分支并报告路径，resume 复用同一 worktree
- **并行流程**：不同 `<name>` 对应独立 worktree 目录与分支，互不干扰；同名冲突按唯一化后缀 / 时间戳避免覆盖

#### Scenario: 旧 work-branch 兼容读

- **WHEN** handoff 包 `## 分支状态` 的 `branchMode=work-branch`
- **THEN** 按 `branchMode=none` 继续并记 WARN，MUST NOT 猜测 worktreePath

#### Scenario: 移除失败仅 WARN

- **WHEN** `git worktree remove` 因目录占用失败
- **THEN** 记 WARN 并输出残留路径，MUST NOT 阻断归档摘要

#### Scenario: 并行流程互不干扰

- **WHEN** 两个变更流程同时进入实现入口
- **THEN** 各自使用 `.worktrees/<各自 name>` 与对应分支，互不覆盖

