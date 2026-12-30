---
name: iagent-spec-update
description: "修订已实现的变更。当用户在变更已完成提案与实现、测试后发现问题时使用：读取既有提案与实现 → 偏差定位 → 章节级回写既有制品 → 内联修复与验证 → 追加修订记录；触发词\"修订变更 / update / 提案修订 / 修复闭环 / 更新提案\"；NOT for 新建变更提案（改用 iagent-spec-propose）、NOT for 实现未完成的变更（改用 iagent-spec-apply）、NOT for 孤立缺陷的根因排查（改用 iagent-debug）。"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(iagent:*), Bash(npm:*), Bash(pnpm:*), Bash(yarn:*), Bash(node:*), Bash(git:*), Bash(tsc:*), Bash(mvn:*), Bash(ant:*), Bash(gradle:*), Bash(go:*), Bash(cargo:*), Bash(codegraph:*), mcp__codegraph, mcp__codegraph__codegraph_status, mcp__codegraph__codegraph_files, mcp__codegraph__codegraph_search, mcp__codegraph__codegraph_context, mcp__codegraph__codegraph_node, mcp__codegraph__codegraph_callers, mcp__codegraph__codegraph_callees, mcp__codegraph__codegraph_impact, mcp__codegraph__codegraph_explore
license: MIT
compatibility: 依赖 iagent CLI（spec 命令组）。
metadata:
  author: mi-agent-tools
  type: spec
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:564d92c318e82fa0e891b76ce15cb0c490743dc130e77098e2ea642b2a2be920"
---

**修订已实现的变更（既有提案的增量修订通道）。** 读取既有提案与实现 → 偏差定位 → 章节级回写 → 内联修复与验证 → 追写修订记录。**不新建变更、不复制提案、不生成新提案。**

## ⛔ GATE PROTOCOL — ACTIVE

本技能包含以 **⛔ GATE:** 标记的**确认门**。每个门都是硬性停止点：
- 走到 ⛔ GATE 时，**本次响应到此结束** —— 输出门内容后立即停止
- 不得执行、描述或预生成门之后的任何步骤
- 用户的下一则消息即为确认信号 —— 仅在其响应后从门之后继续
- **非门动作 MUST NOT 停止，也 MUST NOT 请求确认**：阶段宣告 / 技能委派（含「是否调用 <技能>」）/ 只读扫描 / CodeGraph 查询 / 状态查询 / 只读校验的「是否运行 <校验>？」询问，均不是确认门
- **只有**门白名单（见「门白名单与 MUST NOT 确认清单」段）声明的 5 类门可以阻断推进；白名单外的动作 MUST NOT 被实现为停止点
- **违规**：未经用户确认而执行门之后的步骤，是破坏工作流的严重错误

## 门白名单与 MUST NOT 确认清单

**必留门（正向枚举 5 类，缺一即流程安全缺陷）**：
- **需求澄清（需求 / 方案歧义）**：prompt-gate / grill-batch-confirmation / diagnostic-confirmation / fix-option-confirmation / design-confirmation（同意门 · 可按条件豁免）
- **功能流程图门（流程基准确认）**：flow-final-confirmation（同意门 · 不可豁免）
- **实现 + 测试桥**：implementation-bridge（同意门 · 不可豁免）
- **归档桥**：archive-confirmation（安全门 · 不可豁免）
- **破坏性改动确认（动作级，不可豁免：删除目录 / 覆盖既有制品 / 改写版本库跟踪 / 不可逆命令）**（安全门 · 不可豁免）

**MUST NOT 请求确认（非门动作，MUST NOT 被实现为停止点）**：
- 阶段宣告（如「进入 Phase N」「本阶段开始」）
- 技能委派（含「是否调用 <技能>」类询问）—— 已授权的 nextAllowed 技能直接委派
- 只读扫描（Glob / Grep / Read 与只读查询）
- CodeGraph 查询与能力探测（含锁阶梯只读复用）
- 状态查询（`iagent spec status` / `getChangeStatus` 等）
- 只读校验的「是否运行 <校验>？」询问（如技术栈专项校验）—— 直接执行并在报告中说明校验项

> 跨变更索引重建类动作已随索引能力退役（DEC-2），不构成任何门或动作。

**输入**：`<变更名>` + `<问题描述>`（必填；缺任一项先提示补齐，MUST NOT 猜测变更名）。

## 六步（顺序固定；全程内联，MUST NOT 委派任何技能）

1. **前置校验**（不写任何制品，不提供跳过出口）—— 目标变更 MUST 位于 `openspec/changes/<名>/`（**不含** `archive/`），且 `iagent spec status --change "<名>" --json` 的 `progress.remaining` MUST 为 `0`（`progress` 为 `null` 视为未完成）。不存在 → 提示 `iagent spec new <名>` 或 `/iagent:spec-propose`；未完成 → 提示先走 `/iagent:spec-apply`；**位于 `archive/` → 报告「已归档，归档目录只读」并提示新建提案**。MUST NOT 复制归档变更（禁止 `cpSync` 与 `update-<原名>-<YYYYMMDD>` 命名），MUST NOT 改写归档目录。

2. **读取既有提案与实现** —— 读 `proposal.md` / `specs/**/spec.md` / `design.md`（存在时）/ `tasks.md` / `exploration.md`（存在时），用 CodeGraph 与 `Read` / `Grep` 定位变更涉及的符号。MUST NOT 复制变更目录、MUST NOT 新建变更。每条结论带 `文件:行` 或章节锚点；无证据的条目 MUST NOT 计入结论。

3. **偏差定位（三方比对）** —— 「既有提案 ↔ 实际实现 ↔ 用户现象」。按 `references/update-protocol.md` 的共享实现细节探索镜头（业务 / 逻辑 / 功能实现细节，单一源 `src/core/templates/grill-impl-detail.ts`）补充检查；命中项写入回写清单与 `revision.md`，不适用维度显式记「无」。得出高置信偏差 → 进入第 4 步。**无结论 → 暂停并给三出口**：① 补充证据后继续 ② 改用 `/iagent:debug` ③ 返回。MUST NOT 委派 debug、MUST NOT 改写任何制品、MUST NOT 生成回写清单，MUST NOT 表述为「已委派 debug」。

4. **回写清单 → ⛔ 门 → 章节级回写** —— 先产出**回写清单**（模板见 `references/update-protocol.md`）并完整呈现；**⛔ GATE: 破坏性改动确认门**（归 `destructive-change`，不可豁免，MUST NOT 自造第 6 类门）。确认后**只改写清单命中的章节**，顺序 `proposal.md` → `specs/**` → `design.md` → `tasks.md`（只写命中者，未命中者 MUST NOT 打开写入）；MUST NOT 引入 `change.json` / `tasks.json`。拒绝 → 停在方案阶段，不改制品，无跳过出口。写前逐个读入内存快照；任一写入失败 → 用快照还原全部已改写制品、报 WARN、停在回写阶段。

5. **worktree 准入 → 内联修复 → 编译与受影响测试** —— 准入见 `references/branch-isolation.md`：运行 `iagent git worktree --create update-<change> --branch iagent/update-<change> --json`（幂等；主工作区未提交改动不阻断）；成功后写 handoff `## 分支状态`（含 `worktreePath`，`branchMode=worktree`），后续读写与命令 cwd 以 `worktreePath` 为根；无 Git / 非仓库 / detached HEAD 或创建失败 → `branchMode=none` + WARN 在主工作区照常。**内联改码**（MUST NOT 委派 `iagent-spec-apply`）。验证 = 项目编译命令（`compileCheck.command` 优先，否则按构建描述符探测，与 `iagent-spec-apply` 同一口径）+ 受影响测试（`[测试]` 任务产出 + 变更涉及文件的既有测试）。**修复涉及行为变更时 MUST 补回归测试**（`tasks.md` `[测试]` 任务 + 测试代码）；纯文档 / 注释类免补并在 `revision.md` 说明理由。编译 / 测试失败 → **代码改动保留**、**制品按写前快照回滚**、暂停并报告失败命令与位置；MUST NOT 自动 `git checkout` / `reset --hard` / `stash`。

6. **修订记录 → 自动合并并移除 worktree → 回执** —— 验证 PASS 后向变更目录**追加** `revision.md` 一条（问题现象 / 根因 / 修订点 / 影响制品 / 回归证据 / 来源；模板见 `references/update-protocol.md`）；MUST NOT 覆盖历史条目。`branchMode=worktree` 时验证 PASS 后自动合并并移除 worktree（`iagent git worktree --merge <name> --into <baseBranch> --json` → `iagent git worktree --remove <name> --json`；见 `references/branch-isolation.md`；回执带 `mergeAuthorized` / `mergeResult`，MUST NOT 手改运行记录或审批；冲突暂停列清单、MUST NOT abort、不构成验证失败）。收束时输出四字段回执 `phase: spec-update` / `status: ok|blocked|failed|incomplete` / `artifact: <变更目录>/<revision.md>` / `nextAllowed: <下一步允许动作>`，MUST NOT 以会话小结替代。

## 参考资料

- 回写清单模板、`revision.md` 条目模板（含回归证据） → `Read references/update-protocol.md`
- worktree 准入与验证后自动合并移除全文 → `Read references/branch-isolation.md`

## Guardrails

- 六步顺序 MUST NOT 重排、跳过或颠倒；不提供「跳过」一类出口。
- 全程内联：MUST NOT 委派 `spec-apply` / `spec-verify` / `test` / `debug`。
- 归档目录只读：MUST NOT 复制归档变更，MUST NOT 生成 `update-<原名>-<日期>`。
- 破坏性改动确认门 MUST NOT 可豁免，也 MUST NOT 归入既有 5 类之外的新类别。
- 偏差无结论 / 门拒绝 / 回写失败时 MUST NOT 改制品；`revision.md` MUST 追加写入。
- MUST NOT 产出 `capability-comparison.md`；本技能**不执行归档**（归档由 `iagent-spec-archive` 承接）。
