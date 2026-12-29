## Context

MiAgentTools 的 Git 分支隔离当前由 `src/core/git-capability.ts`（内核，注入 `GitCommandRunner`）+ `src/commands/git.ts`（`iagent git` CLI）+ `src/core/templates/branch-isolation.ts`（四技能共享协议单一源）三层构成：实现入口在主工作区执行 `git checkout -b iagent/<change-name>` 切换分支，归档/验证后合并回基分支。该方式要求主工作区干净、所有阶段共享主工作区数据、`debug` 缺独立准入段，且 `workflow` / `auto-workflow` 的 propose 阶段产物落在主工作区，无法实现流程级数据隔离。

本变更按探索裁决（`exploration.md` D1-D16）改用 git worktree：把「切分支」改为「独立工作树 + 独立工作分支」，并把流程工作根迁移到 `worktreePath`。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/git-capability.ts` | Git 能力内核（注入 runner） | 新增 worktree 路径派生 / 创建复用+种子化 / 合并基分支校验 / 移除；保留旧 branch/merge 函数兼容 | 种子化复制与依赖链接在 Windows 上需统一 `path.join` / 正斜杠归一化；大目录复制耗时需只复制白名单 |
| `src/commands/git.ts` | `iagent git` 命令层 | 新增 `worktree` 子命令与 JSON 输出；既有子命令保持兼容 | 参数互斥与退出码需与规格一致；补全表同步遗漏会破坏补全测试 |
| `src/commands/completion.ts` | 补全表 | `git` 条目新增 `worktree` 与相关 flags | 漏同步触发 `test/completion.test.ts` 失败 |
| `src/core/templates/branch-isolation.ts` | 分支隔离协议单一源 | 渲染器改为 worktree 协议：`worktreePath` 字段、`branchMode=worktree`、自动合并移除、旧值兼容 | 四技能模板尺寸预算（≤500 行 / ≤24,000 字符）→ 协议正文继续下沉 references |
| `src/core/templates/workflows/{spec-apply,spec-archive,spec-update,debug}.ts` | 实现/归档/修订/调试技能文本 | 准入、提交、合并、移除段落改 worktree 语义；debug 补 Phase 4 准入 | 旧断言测试（`test/branch-isolated-workflow.test.ts` 等）需同步更新 |
| `src/core/templates/workflows/{spec-propose,spec-explore,workflow,auto-workflow}.ts` | 编排与提案/探索技能文本 | 补齐 worktree 创建入口 / 不创建说明 / 跨阶段复用与 worktreePath 传递 | 编排器路径解析（handoff 包、制品清单）需以 worktreePath 为根 |
| `AGENTS.md` / `.iagent/rules/coding-rules.md` | 项目规则基线 | 守则 10.5 与规则行改 worktree 语义 | 文档锚点测试 `test/doc-anchors.test.ts` 可能受影响 |

## Goals / Non-Goals

**Goals**:
- 每个变更流程（workflow / auto-workflow / debug / spec-update / 独立 spec-propose / spec-apply）在实现入口创建独立 worktree，同一流程全程复用，数据与主工作区及其他流程隔离。
- 主工作区脏不阻断 worktree 流程；收束默认自动合并并移除 worktree，冲突/漂移暂停且不 abort/reset/stash。
- 无 Git / 非仓库 / detached HEAD 降级 `branchMode=none` + WARN 不阻断；旧 `work-branch` 兼容读。

**Non-Goals**:
- 不覆盖 SVN 项目；不实现自动冲突解决；`spec-bulk-archive` 不纳入；不修改 `.gitignore` 的业务纳管策略（仅提示/追加 `.worktrees/` 条目）；不引入新依赖。

## 流程基准（源自 exploration.md 经用户确认的功能流程图）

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
| N2 | 创建/复用 worktree 与工作分支 `.worktrees/<name>`，种子化 `.iagent/`+`openspec/`、链接依赖目录 | N1 探测通过 | [新建] `src/core/git-capability.ts` worktree 能力 + `src/commands/git.ts` `worktree` 子命令；`.gitignore` 追加 `.worktrees/` | 已存在（校验分支一致）→ N3；创建失败/非法名 → N7；种子化失败 → WARN 继续 |
| N3 | 在 worktree 内执行实现/修复/验证，证据落 worktree 内 `.openspec-tmp/` | worktree 就绪；读写与 cwd 以 worktreePath 为根 | `spec-apply.ts:436`、`spec-update.ts:88`、`debug.ts:402`；`branch-isolation.ts:56` | 编译/测试/一致性失败 → 暂停或修复循环，不回滚 worktree |
| N4 | 写 handoff `## 分支状态`（含 `worktreePath`，`branchMode=worktree`）并跨阶段只读复用 | N2/N3 完成 | `branch-isolation.ts:29`、`spec-apply.ts:438`、`openspec/specs/branch-isolated-workflow/spec.md` | 段缺失或旧 `work-branch` → `branchMode=none` + WARN（BS7） |
| N5 | 合并回基分支（归档默认自动 / debug、update 验证 PASS 自动 / 用户指令优先） | 流程收束；主工作区当前分支 = baseBranch | `spec-archive.ts:433`、`branch-isolation.ts:63,70`；改造为 `git -C <mainRoot> merge --no-ff <branch>` | 冲突 / 主工作区脏 / 当前分支≠baseBranch → N8 |
| N6 | 移除 worktree、删除已合并分支、清理 `.openspec-tmp/` | N5 合并成功或降级 none 跳过 | `spec-archive.ts` Step 9 清理区；[新建] worktree remove | 移除/清理失败 → N9 |
| N7 | 降级在主工作区照常执行（`branchMode=none`） | 无 Git 或创建失败 | `branch-isolation.ts:42-45`；`test/branch-isolated-workflow.test.ts:68` | — |
| N8 | 合并受阻暂停：列冲突/失败清单，保留 worktree 与分支 | N5 冲突 / 主工作区脏 / 分支漂移 | `branch-isolation.ts:64` | 用户处置后重试 N5；MUST NOT abort/reset/stash |
| N9 | 清理失败只记 WARN + 残留路径 | N6 移除失败 | `spec-archive.ts:449` | 不阻断流程 |

## Decisions

### DD1: worktree 目录与命名（探索 D9）
- **选择**: `.worktrees/<name>` 作为仓库内子目录，`<name>` 按流程取 `change-name` / debug `<keyword>` / update `<change>` / apply `apply-<timestamp>`；`.gitignore` 追加 `.worktrees/`。
- **理由**: 路径可预测、便于相对化与清理；与分支名同源；满足「仓库内子目录 + .gitignore 策略」约束。
- **备选**: `.iagent/worktrees/<name>`（复用既有忽略但与本机配置目录耦合）、仓库外同级目录（不在仓库内、Windows 路径差异管理成本高）。

### DD2: 内核与 CLI 形态（探索 D11）
- **选择**: `src/core/git-capability.ts` 新增 `deriveWorktreePath` / `createWorktree` / `mergeWorktreeBranch` / `removeWorktree`（全注入 runner，纯返回状态不抛错）；`src/commands/git.ts` 新增 `iagent git worktree --create|--remove|--merge`；保留旧 `branch` / `merge` 兼容。
- **理由**: 沿用既有注入 runner 测试范式与「CLI 确定性调用、技能不手拼 git 命令」约定。
- **备选**: 技能正文直接调用 `git worktree`（不可测试、易漂移）；改造旧 `branch` 子命令语义（破坏既有 CLI 契约）。

### DD3: 种子化策略（探索 D10）
- **选择**: 创建 worktree 时复制 `.iagent/` 与 `openspec/`（含未跟踪/被忽略内容；排除 `.git`、`.worktrees`、`node_modules`），并为 `node_modules` / `.venv` 建立目录联接或符号链接；白名单单一源常量；单项失败进 `warnings[]` 不阻断。
- **理由**: 新 worktree 检出不含被 `.gitignore` 忽略的流程数据与依赖；种子化使流程可在 worktree 内自洽运行。
- **备选**: 让流程回读主工作区（破坏隔离）；在 worktree 内重新 install 依赖（慢且可能无网）。

### DD4: 合并前基分支校验与不破坏约束（探索 D15/D16）
- **选择**: `mergeWorktreeBranch` 合并前校验主工作区当前分支 === `baseBranch`；不一致返回 `ok:false` 不 checkout；一致才 `git merge --no-ff`；冲突返回清单，绝不 abort/reset/stash。
- **理由**: 避免覆盖用户期间的分支切换；冲突态保留供用户处置（既有硬约束）。
- **备选**: 强制 checkout 后合并（破坏用户工作现场）；自动 abort（丢产出，违反规则）。

### DD5: 归档自动合并与用户指令优先（探索 D5/D8）
- **选择**: 归档 Step 7.6 默认自动合并并移除 worktree（不设合并门）；用户显式指令（拒绝/指定分支/保留）优先；合并失败不回滚归档。
- **理由**: 用户裁决「归档时自动合并移除，有用户指令按用户指令」。
- **备选**: 保留不可豁免合并门（与用户裁决冲突）。

### DD6: 状态载体与协议单一源（探索 D12）
- **选择**: 仅在 `src/core/templates/branch-isolation.ts` 维护 worktree 协议渲染函数，四技能 + propose/explore/workflow/auto-workflow 插值引用；`## 分支状态` 增 `worktreePath`，`branchMode` ∈ `worktree|none`（旧 `work-branch` 兼容读 + WARN）。
- **理由**: 遵循单一源守则与模板尺寸预算；兼容存量 handoff。
- **备选**: 各模板各写副本（漂移风险，已有测试拦截）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 种子化复制大目录（`openspec/` 历史归档较大）耗时或权限失败 | 白名单只复制必要数据；单项失败记 WARN 不阻断；提示手工修复路径 |
| Windows 目录联接/符号链接权限受限 | 尝试 junction（`fs.symlinkSync(..., 'junction')`）或回退普通符号链接；失败记 WARN 并提示在 worktree 内安装依赖 |
| 模板尺寸超预算（500 行 / 24,000 字符） | 协议正文保持在 `references/branch-isolation.md`，主文件仅插值关键段落 |
| 既有测试断言旧措辞（`git branch --create`、脏工作区三出口、合并门）失败 | 同步更新 `test/branch-isolated-workflow.test.ts`、`test/git-command.test.ts`、`test/spec-update-skill.test.ts`、`test/archive-auto-commit.test.ts` 并补新场景断言 |
| 旧 handoff 残留 `branchMode=work-branch` 被误解 | 读取方显式兼容读为 `none` + WARN，MUST NOT 猜 worktreePath |
| 主工作区脏导致合并失败 | 按失败暂停列清单，不自动 stash/reset；用户处置后重试 |
