## ADDED Requirements

### Requirement: worktree 路径派生与名校验

系统 SHALL 在 `src/core/git-capability.ts` 提供 worktree 名称与路径的确定性派生函数，名称校验与既有 `validateBranchName` 同口径（拒绝空名、首尾空白、空白字符、`..`、首尾 `/`、前导 `-`、`~ ^ : ? * [ \` 任一字符）。

- worktree 目录 SHALL 为仓库内子目录 `.worktrees/<name>`，路径用 `path.join()` 构造
- `<name>` 规则：变更流程取 `change-name`；`debug` 取调试关键词 `<keyword>`；`spec-update` 取 `update-<change>`；独立 `spec-apply` 取 `apply-<timestamp>`
- 输出路径在 JSON 中 SHALL 以正斜杠归一化（Windows 兼容）
- 非法名称 SHALL 返回失败状态且 MUST NOT 执行任何 git 写命令

#### Scenario: 合法名称派生路径

- **WHEN** 调用 worktree 路径派生传入合法 `<name>`=`worktree-branch-isolation`
- **THEN** 返回 `.worktrees/worktree-branch-isolation`（正斜杠归一化），无前导分隔符

#### Scenario: 非法名称拒绝

- **WHEN** 传入名称 `../evil` 或 `bad name`
- **THEN** 返回失败状态与原因，且 MUST NOT 执行 `git worktree` 写命令

### Requirement: worktree 创建、复用与种子化

系统 SHALL 提供 `createWorktree(options)`，参数为 `{ name: string; branch?: string; baseBranch?: string; cwd: string; runner?: GitCommandRunner; seed?: boolean }`，返回 `{ action: 'created' | 'reused' | 'skipped' | 'failed'; worktreePath: string; branch: string; baseBranch?: string; reason?: string; warnings?: string[] }`。

- Git 不可用 / 非仓库 / detached HEAD → 返回 `failed` + reason（调用方按 `branchMode=none` + WARN 降级）
- 目标 worktree 路径已存在且其分支与期望分支一致 → 返回 `reused`（MUST NOT 覆盖、MUST NOT 重置、MUST NOT 删除既有目录）；不一致 → `failed` + reason
- 新建 SHALL 执行 `git worktree add <worktreePath> -b <branch> <baseBranch>`（`baseBranch` 缺省取当前分支）
- **种子化（强制）**：创建成功后从主工作区复制 `.iagent/` 与 `openspec/`（存在时，含未跟踪/被忽略内容；排除 `.git`、`.worktrees`、`node_modules`），并为主工作区存在的依赖目录（`node_modules`、`.venv`）建立目录联接/符号链接；种子白名单 MUST 为单一源常量
- 种子化单项失败（复制失败 / 链接失败）SHALL 记入 `warnings[]` 并继续，MUST NOT 使创建失败；`warnings` 非空时调用方记 WARN 并提示手工修复
- 任一步骤失败 SHALL 返回状态而不抛错；MUST NOT 执行 `git stash`、`git reset --hard`

#### Scenario: 首次创建成功并记录字段

- **WHEN** 当前分支为 `main`、`iagent/x` 与 `.worktrees/x` 均不存在
- **THEN** 执行 `git worktree add .worktrees/x -b iagent/x main`，返回 `{ action: 'created', worktreePath: '.worktrees/x', branch: 'iagent/x', baseBranch: 'main' }`

#### Scenario: 已存在 worktree 复用

- **WHEN** `.worktrees/x` 已存在且其分支为 `iagent/x`
- **THEN** 返回 `action: 'reused'`，MUST NOT 重置、删除或覆盖既有目录与分支

#### Scenario: 种子化复制被忽略数据

- **WHEN** 主工作区存在 `.iagent/config.yaml` 与被 `.gitignore` 忽略的 `openspec/specs/a/spec.md`
- **THEN** 新 worktree 内 SHALL 存在对应文件，且依赖目录（存在时）以目录联接或符号链接可达

#### Scenario: 依赖链接失败仅 WARN

- **WHEN** `node_modules` 目录联接创建失败
- **THEN** 返回 `action: 'created'` 且 `warnings` 含失败说明，调用方记 WARN 并继续

### Requirement: 合并前基分支校验与 worktree 分支合并

系统 SHALL 提供 `mergeWorktreeBranch(options)`，参数为 `{ name: string; branch?: string; into?: string; cwd: string; runner?: GitCommandRunner }`，返回 `{ ok: boolean; merged: boolean; conflicts: string[]; detail?: string }`。

- 合并前 MUST 校验主工作区当前分支（`git rev-parse --abbrev-ref HEAD`）等于 `into`（缺省取 `## 分支状态` 的 `baseBranch`）
- **不一致** → SHALL 返回 `{ ok: false, merged: false, conflicts: [], detail: <分支不一致说明> }`，MUST NOT 在主工作区强制 `git checkout` 覆盖用户切换
- 一致 → SHALL 从主工作区执行 `git merge --no-ff --no-edit <branch>`
- 冲突 → SHALL 返回冲突文件清单（`git diff --name-only --diff-filter=U`），MUST NOT 执行 `git merge --abort`、MUST NOT `git reset --hard`、MUST NOT 自动 `git stash`、MUST NOT 丢弃产出
- 非冲突失败 → 返回 `ok: false, merged: false, conflicts: [], detail`
- 成功 → `{ ok: true, merged: true, conflicts: [] }`

#### Scenario: 基分支一致且无冲突合并成功

- **WHEN** 主工作区当前分支为 `main`、`baseBranch=main` 且 `iagent/x` 可无冲突合并
- **THEN** 执行 `git merge --no-ff --no-edit iagent/x`，返回 `{ ok: true, merged: true, conflicts: [] }`

#### Scenario: 主工作区分支漂移暂停

- **WHEN** 主工作区当前分支为 `feature/other` 而 `baseBranch=main`
- **THEN** 返回 `ok: false` 与分支不一致说明，MUST NOT 执行 `git checkout` 或 `git merge`

#### Scenario: 冲突返回清单且不 abort

- **WHEN** 合并产生两个冲突文件
- **THEN** 返回 `{ ok: false, merged: false, conflicts: [<两个文件>] }`，且 MUST NOT 执行 `git merge --abort` / `git reset --hard` / `git stash`

### Requirement: worktree 移除与已合并分支清理

系统 SHALL 提供 `removeWorktree(options)`，参数为 `{ name: string; branch?: string; cwd: string; runner?: GitCommandRunner }`，返回 `{ action: 'removed' | 'skipped' | 'failed'; branchDeleted?: boolean; reason?: string }`。

- SHALL 执行 `git worktree remove <worktreePath>`（MUST NOT 传 `--force`；有未提交改动时由 git 拒绝）
- 移除成功且 `branch` 非空时 SHALL 调用已合并分支删除语义（`git branch -d <branch>`，**非** `-D`）：未合并分支返回 `branchDeleted: false` + 原因
- 移除失败（目录占用 / 权限 / 不存在）SHALL 返回 `skipped` 或 `failed` + reason，MUST NOT 抛错
- 调用方对失败只记 WARN + 残留路径，MUST NOT 阻断流程

#### Scenario: 移除成功并删除已合并分支

- **WHEN** `.worktrees/x` 干净且 `iagent/x` 已合并
- **THEN** 返回 `{ action: 'removed', branchDeleted: true }`

#### Scenario: 未合并分支保留

- **WHEN** `iagent/x` 尚有未合并提交
- **THEN** 返回 `action: 'removed'` 且 `branchDeleted: false`，MUST NOT 使用 `git branch -D`

#### Scenario: 移除失败不抛错

- **WHEN** worktree 目录被占用导致 `git worktree remove` 失败
- **THEN** 返回 `failed` + reason，MUST NOT 抛出异常

### Requirement: 失败降级与不破坏约束

worktree 能力全部函数 SHALL 接受注入 `GitCommandRunner`，MUST NOT 在缺省库调用路径产生真实进程副作用之外的写入；任一失败返回状态而不抛错。

- 无 Git / 非仓库 / detached HEAD → `failed` / `skipped` + reason（调用方降级 `branchMode=none` + WARN）
- 任何函数 MUST NOT 执行 `git stash`、`git merge --abort`、`git reset --hard`
- MUST NOT 覆盖既有 worktree 目录、既有分支或用户未提交改动

#### Scenario: 无 Git 返回失败状态

- **WHEN** runner 执行 `git --version` 失败
- **THEN** `createWorktree` 返回 `failed` + reason，MUST NOT 抛出异常

#### Scenario: 禁止破坏性命令

- **WHEN** 审查 worktree 能力实现
- **THEN** 源码中 MUST NOT 出现 `stash` / `merge --abort` / `reset --hard` 写命令调用

### Requirement: 分支能力白名单

需要执行 worktree / 分支操作的技能 SHALL 在 `allowedTools` 中经 `tool-whitelist.ts` 的 `GIT_CLI` 常量获得 `Bash(git:*)`，MUST NOT 逐模板手写字面量。

#### Scenario: 白名单放行 worktree 命令

- **WHEN** 技能执行 `iagent git worktree --create ...` 或底层 `git worktree add`
- **THEN** 宿主 SHALL 按白名单放行，MUST NOT 出现权限拦截
