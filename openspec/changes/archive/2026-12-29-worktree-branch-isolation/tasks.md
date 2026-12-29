# Tasks: worktree-branch-isolation

## 1. 内核 worktree 能力（worktree-branch-capability）

- [x] 1.1 [代码] 在 `src/core/git-capability.ts` 新增 worktree 路径派生 / 名称校验 / 创建复用 / 种子化 / 合并 / 移除内核函数（注入 `GitCommandRunner`，不抛错） [N2]
  - 文件：`src/core/git-capability.ts`
  - 验证：`pnpm build` 通过；导出类型与函数供 CLI 与测试引用
  - Spec Ref：worktree-branch-capability / worktree 创建、复用与种子化

- [x] 1.2 [测试][单元][P0] 路径派生合法名称与非法名称校验 [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 路径派生与名校验
  - Scenario Ref：合法名称派生路径

- [x] 1.3 [测试][单元][P0] 非法名称拒绝且不执行写命令 [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 路径派生与名校验
  - Scenario Ref：非法名称拒绝

- [x] 1.4 [测试][单元][P0] 首次创建成功、记录 worktreePath/branch/baseBranch [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 创建、复用与种子化
  - Scenario Ref：首次创建成功并记录字段

- [x] 1.5 [测试][单元][P0] 已存在 worktree 复用不覆盖不重置 [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 创建、复用与种子化
  - Scenario Ref：已存在 worktree 复用

- [x] 1.6 [测试][单元][P0] 种子化复制被忽略数据（.iagent/ 与 openspec/） [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 创建、复用与种子化
  - Scenario Ref：种子化复制被忽略数据

- [x] 1.7 [测试][单元][P1] 依赖目录链接失败仅 WARN 并继续 [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 创建、复用与种子化
  - Scenario Ref：依赖链接失败仅 WARN

- [x] 1.8 [测试][单元][P0] 基分支一致无冲突合并成功（--no-ff） [N5]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / 合并前基分支校验与 worktree 分支合并
  - Scenario Ref：基分支一致且无冲突合并成功

- [x] 1.9 [测试][单元][P0] 主工作区分支漂移暂停且不 checkout [N5]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / 合并前基分支校验与 worktree 分支合并
  - Scenario Ref：主工作区分支漂移暂停

- [x] 1.10 [测试][单元][P0] 合并冲突返回清单且不 abort/reset/stash [N8]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / 合并前基分支校验与 worktree 分支合并
  - Scenario Ref：冲突返回清单且不 abort

- [x] 1.11 [测试][单元][P0] 移除 worktree 并删除已合并分支 [N6]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 移除与已合并分支清理
  - Scenario Ref：移除成功并删除已合并分支

- [x] 1.12 [测试][单元][P1] 未合并分支保留（git branch -d 拒绝，不用 -D） [N6]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 移除与已合并分支清理
  - Scenario Ref：未合并分支保留

- [x] 1.13 [测试][单元][P1] 移除失败不抛错并返回 failed/skipped [N9]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / worktree 移除与已合并分支清理
  - Scenario Ref：移除失败不抛错

- [x] 1.14 [测试][单元][P0] 无 Git 返回失败状态不抛错 [N7]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / 失败降级与不破坏约束
  - Scenario Ref：无 Git 返回失败状态

- [x] 1.15 [测试][单元][P1] 源码不含 stash / merge --abort / reset --hard 写命令 [N8]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：worktree-branch-capability / 失败降级与不破坏约束
  - Scenario Ref：禁止破坏性命令

- [x] 1.16 [测试][单元][P1] 技能白名单经 GIT_CLI 放行 worktree 命令 [N1]
  - 文件：`test/allowed-tools.test.ts`
  - 验证：`pnpm test -- test/allowed-tools.test.ts`
  - Spec Ref：worktree-branch-capability / 分支能力白名单
  - Scenario Ref：白名单放行 worktree 命令

## 2. CLI 与补全（git-capability-cli）

- [x] 2.1 [代码] `src/commands/git.ts` 新增 `worktree` 子命令（--create/--remove/--merge/--branch/--base/--into/--json），并同步 `src/commands/completion.ts` 的 `IAGENT_COMMANDS` [N2]
  - 文件：`src/commands/git.ts`、`src/commands/completion.ts`
  - 验证：`node bin/iagent.js git worktree --help` 与 `pnpm build` 通过
  - Spec Ref：git-capability-cli / git worktree 子命令

- [x] 2.2 [测试][功能][P0] `worktree --create` 输出契约 [N2]
  - 文件：`test/git-command.test.ts`
  - 验证：`pnpm test -- test/git-command.test.ts`
  - Spec Ref：git-capability-cli / git worktree 子命令
  - Scenario Ref：worktree --create 输出契约

- [x] 2.3 [测试][功能][P0] `worktree --merge` 冲突输出契约（exit 1，不 abort） [N8]
  - 文件：`test/git-command.test.ts`
  - 验证：`pnpm test -- test/git-command.test.ts`
  - Spec Ref：git-capability-cli / git worktree 子命令
  - Scenario Ref：worktree --merge 冲突输出契约

- [x] 2.4 [测试][功能][P0] `worktree --remove` 输出契约 [N6]
  - 文件：`test/git-command.test.ts`
  - 验证：`pnpm test -- test/git-command.test.ts`
  - Spec Ref：git-capability-cli / git worktree 子命令
  - Scenario Ref：worktree --remove 输出契约

- [x] 2.5 [测试][单元][P1] 补全表同步 worktree 子命令与参数 [N1]
  - 文件：`test/completion.test.ts`
  - 验证：`pnpm test -- test/completion.test.ts`
  - Spec Ref：git-capability-cli / 补全表同步（worktree）
  - Scenario Ref：补全覆盖 worktree 子命令

## 3. 协议单一源与模板接线（branch-isolated-workflow）

- [x] 3.1 [代码] 改写 `src/core/templates/branch-isolation.ts` 为 worktree 协议（worktreePath/branchMode=worktree/自动合并移除/旧值兼容/种子化/工作根/非目标） [N2]
  - 文件：`src/core/templates/branch-isolation.ts`
  - 验证：`pnpm build` 通过；渲染输出含 worktree 关键字段
  - Spec Ref：branch-isolated-workflow / worktree 分支状态载体

- [x] 3.2 [代码] `spec-apply` 模板接入 worktree 准入、worktreePath 根路径与实现期 worktree 提交 [N2]
  - 文件：`src/core/templates/workflows/spec-apply.ts`
  - 验证：`pnpm build && pnpm generate:skills`
  - Spec Ref：branch-isolated-workflow / apply worktree 准入

- [x] 3.3 [代码] `spec-archive` 模板改为默认自动合并 + 移除 worktree + 用户指令优先 [N5]
  - 文件：`src/core/templates/workflows/spec-archive.ts`
  - 验证：`pnpm build && pnpm generate:skills`
  - Spec Ref：branch-isolated-workflow / 归档自动合并与移除

- [x] 3.4 [代码] `spec-update` 与 `debug` 模板接入 worktree 准入（debug Phase 4 补齐）与验证后自动合并移除 [N2]
  - 文件：`src/core/templates/workflows/spec-update.ts`、`src/core/templates/workflows/debug.ts`
  - 验证：`pnpm build && pnpm generate:skills`
  - Spec Ref：branch-isolated-workflow / debug 与 spec-update 的 worktree 自动合并

- [x] 3.5 [代码] `spec-propose` / `spec-explore` / `workflow` / `auto-workflow` 模板补齐 worktree 创建入口、不创建说明、跨阶段复用与 worktreePath 传递 [N1]
  - 文件：`src/core/templates/workflows/spec-propose.ts`、`src/core/templates/workflows/spec-explore.ts`、`src/core/templates/workflows/workflow.ts`、`src/core/templates/workflows/auto-workflow.ts`
  - 验证：`pnpm build && pnpm generate:skills`
  - Spec Ref：branch-isolated-workflow / 各流程 worktree 创建入口

- [x] 3.6 [使用说明] 同步 `AGENTS.md` 守则 10.5 与 `.iagent/rules/coding-rules.md` 的 worktree 规则行
  - 产出：`AGENTS.md`、`.iagent/rules/coding-rules.md`
  - 验证：`pnpm test -- test/doc-anchors.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 分支隔离非目标

- [x] 3.7 [代码] 重新生成技能快照并确认模板尺寸预算
  - 文件：`skills/**`
  - 验证：`pnpm build && pnpm generate:skills`；`pnpm test -- test/skills-parity.test.ts test/skill-size-budget.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 分支隔离非目标

## 4. 流程协议测试（branch-isolated-workflow）

- [x] 4.1 [测试][单元][P0] 首个创建者写入完整分支状态（五字段） [N4]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 分支状态载体
  - Scenario Ref：首个创建者写入完整状态

- [x] 4.2 [测试][单元][P0] 节缺失或旧 work-branch 视为不分枝 [N4]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 分支状态载体
  - Scenario Ref：节缺失或旧值视为不分枝

- [x] 4.3 [测试][单元][P0] 主工作区干净创建 worktree（apply 准入） [N2]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / apply worktree 准入
  - Scenario Ref：主工作区干净创建 worktree

- [x] 4.4 [测试][单元][P0] 主工作区脏仍正常创建 worktree [N2]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / apply worktree 准入
  - Scenario Ref：主工作区脏仍正常创建

- [x] 4.5 [测试][单元][P0] 无 Git 降级 branchMode=none + WARN [N7]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / apply worktree 准入
  - Scenario Ref：无 Git 降级

- [x] 4.6 [测试][单元][P0] worktree 模式精确提交（尾行 提案 / 禁 git add -A） [N3]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / apply worktree 模式下的实现期提交
  - Scenario Ref：worktree 模式精确提交

- [x] 4.7 [测试][单元][P0] 非 worktree 模式保持只暂存 [N3]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / apply worktree 模式下的实现期提交
  - Scenario Ref：非 worktree 模式保持只暂存

- [x] 4.8 [测试][单元][P1] 提交失败记 WARN 不阻断 [N3]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / apply worktree 模式下的实现期提交
  - Scenario Ref：提交失败不阻断

- [x] 4.9 [测试][单元][P0] 归档默认自动合并并移除 worktree [N5]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 归档自动合并与移除
  - Scenario Ref：归档默认自动合并并移除

- [x] 4.10 [测试][单元][P0] 用户指令优先（拒绝/指定/保留） [N5]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 归档自动合并与移除
  - Scenario Ref：用户指令优先

- [x] 4.11 [测试][单元][P0] 归档合并分支漂移暂停 [N5]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 归档自动合并与移除
  - Scenario Ref：分支漂移暂停

- [x] 4.12 [测试][单元][P0] 归档合并冲突暂停且不 abort [N8]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 归档自动合并与移除
  - Scenario Ref：合并冲突暂停

- [x] 4.13 [测试][单元][P0] debug Phase 4 创建 worktree 并于 Phase 7 自动合并 [N2]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / debug 与 spec-update 的 worktree 自动合并
  - Scenario Ref：debug Phase 4 创建 worktree 并于 Phase 7 自动合并

- [x] 4.14 [测试][单元][P0] update 验证通过后自动合并移除 [N5]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- test/spec-update-skill.test.ts`
  - Spec Ref：branch-isolated-workflow / debug 与 spec-update 的 worktree 自动合并
  - Scenario Ref：update 验证通过后自动合并移除

- [x] 4.15 [测试][单元][P0] 自动合并冲突不称验证失败 [N8]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / debug 与 spec-update 的 worktree 自动合并
  - Scenario Ref：自动合并冲突

- [x] 4.16 [测试][单元][P1] 四技能正文声明非目标与不 abort/reset/stash [N8]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 分支隔离非目标
  - Scenario Ref：正文声明非目标

- [x] 4.17 [测试][单元][P0] 自动工作流 Phase 2 创建 worktree 并全程复用 [N1]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 各流程 worktree 创建入口
  - Scenario Ref：自动工作流 Phase 2 创建并全程复用

- [x] 4.18 [测试][单元][P0] 独立 spec-explore 不创建 worktree [N1]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 各流程 worktree 创建入口
  - Scenario Ref：独立 spec-explore 不创建 worktree

- [x] 4.19 [测试][单元][P1] 续跑复用既有 worktree [N2]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 各流程 worktree 创建入口
  - Scenario Ref：续跑复用既有 worktree

- [x] 4.20 [测试][单元][P0] 制品与证据落在 worktree 内 [N3]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 内工作根与种子化数据
  - Scenario Ref：制品与证据落在 worktree 内

- [x] 4.21 [测试][单元][P0] 被忽略数据种子化到 worktree [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 内工作根与种子化数据
  - Scenario Ref：被忽略数据种子化

- [x] 4.22 [测试][单元][P0] 主工作区脏不阻断流程 [N2]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / worktree 内工作根与种子化数据
  - Scenario Ref：主工作区脏不阻断

- [x] 4.23 [测试][单元][P0] 旧 work-branch 兼容读 + WARN [N4]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 旧版兼容与降级
  - Scenario Ref：旧 work-branch 兼容读

- [x] 4.24 [测试][单元][P1] worktree 移除失败仅 WARN 不阻断 [N9]
  - 文件：`test/branch-isolated-workflow.test.ts`
  - 验证：`pnpm test -- test/branch-isolated-workflow.test.ts`
  - Spec Ref：branch-isolated-workflow / 旧版兼容与降级
  - Scenario Ref：移除失败仅 WARN

- [x] 4.25 [测试][单元][P1] 并行流程 worktree 路径与分支互不覆盖 [N2]
  - 文件：`test/git-capability-worktree.test.ts`
  - 验证：`pnpm test -- test/git-capability-worktree.test.ts`
  - Spec Ref：branch-isolated-workflow / 旧版兼容与降级
  - Scenario Ref：并行流程互不干扰

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/git-capability.ts` | 1.1 |
| `src/commands/git.ts`、`src/commands/completion.ts` | 2.1 |
| `src/core/templates/branch-isolation.ts` | 3.1 |
| `src/core/templates/workflows/spec-apply.ts` | 3.2 |
| `src/core/templates/workflows/spec-archive.ts` | 3.3 |
| `src/core/templates/workflows/spec-update.ts`、`src/core/templates/workflows/debug.ts` | 3.4 |
| `src/core/templates/workflows/spec-propose.ts`、`spec-explore.ts`、`workflow.ts`、`auto-workflow.ts` | 3.5 |
| `AGENTS.md`、`.iagent/rules/coding-rules.md` | 3.6 |
| `skills/**` 静态快照 | 3.7 |

## 不测清单

无（全部 Scenario 均可测）
