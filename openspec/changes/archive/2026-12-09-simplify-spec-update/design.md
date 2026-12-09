## Context

现状（探索阶段结论，证据 `文件:行`）：

- `iagent-spec-update` 模板位于 `src/core/templates/workflows/spec-update.ts`，正文 150 行（`instructions` 段 `:76-187`），`references/update-protocol.md` 承载三套模板（修订清单 / `revision.md` / `capability-comparison.md`，`:14-64`）。
- 委派面由三处共同决定：`allowedTools` 的 `skillDelegation([...])`（`:74`）、`DEPS['spec-update']`（`src/core/profiles.ts:70`）、`CONDITIONAL_DELEGATIONS['spec-update']`（`src/core/host-orchestration/render.ts:170`）。三处都有回归锁（`test/spec-update-skill.test.ts:207-240`、`test/allowed-tools.test.ts:331`、`test/host-orchestration.test.ts:771`）。
- 分支语义由共享渲染器提供：`renderApplyBranchAdmission`（`src/core/templates/branch-isolation.ts:39`）与 `renderAutoMergeSection`（同文件 `:70`）；`test/branch-isolated-workflow.test.ts:138` 锁定 debug 与 update 两个技能的同构断言。
- 门协议与白名单段由 `GATE_PROTOCOL_PREAMBLE` + `renderGateWhitelistSection()`（`src/core/templates/prompt-gate.ts`）内联，出身体一样式。

约束（不可违反）：

- 技能正文唯一源 + 指令由 `deriveCommandContent()` 派生。
- 白名单条目走 `tool-whitelist.ts` 共享常量；不手写 `Skill(...)`。
- 归档目录只读；`revision.md` 不进 `SPEC_DRIVEN_SCHEMA`。
- 模板改动后 MUST `pnpm build && pnpm generate:skills`。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/workflows/spec-update.ts` | update 技能正文唯一源 | 正文重写为六步内联；`references` 精简 | 正文重写易漏「破坏性改动门」「分支准入」等硬约束 → 由契约测试逐条锁定 |
| `src/core/profiles.ts` | 依赖注入表 | 删除 `DEPS['spec-update']`（4 → 0） | 漏删会让随装注入继续拉入 4 项（用户安装集体积回退）→ `test/profiles.test.ts` + 新断言 |
| `src/core/host-orchestration/render.ts` | 委派条件表与派生 | 删除 `CONDITIONAL_DELEGATIONS['spec-update']` | 漏删会让 `spec-update` 仍被派生为编排技能 → 两处委派集合回归锁 |
| `src/core/templates/branch-isolation.ts` | 分支协议共享渲染器 | **零改动**（复用两个渲染函数） | 若正文不再引用渲染器输出，`test/branch-isolated-workflow.test.ts` 的 update 断言会红 |
| `src/core/host-orchestration/protocol.ts` | 门白名单 | **零改动**（仍 5 类） | 若误加第 6 类门，`test/spec-update-skill.test.ts:117` 拦截 |
| `src/core/spec/schema.ts` | 制品依赖图 | **零改动**（`revision.md` 仍不登记） | 误登记会让 `revision.md` 进入主 spec 合并范围 |

## Goals / Non-Goals

**Goals**:

- 把 update 主 SKILL.md 从 150 行压到 ≤80 行，且不丢失任何硬约束（门 / 归档只读 / 回滚 / 分支隔离）。
- 去掉「读取 → 复制 → 改写」中的复制环节：已归档变更一律阻断。
- 去掉「四制品全量改写」：回写单位收敛到**命中章节**。
- 委派面清零：`Skill(...)` 条目 0，`DEPS` 0，`CONDITIONAL_DELEGATIONS` 0。
- 验证口径统一为「编译 + 受影响测试」，证据写入 `revision.md`。

**Non-Goals**:

- 不改技能 id / 指令 id / 门类别 / `DEFAULT_WORKFLOWS` 归属。
- 不改 `iagent_debug` 的边界语义（ADR-0003 结论保持；仅去掉「降级委派 debug」这一动作）。
- 不改编辑掉的既有 `update-<原名>-<YYYYMMDD>` 目录（它们继续作为普通活动变更）。
- 不改具体项目编译命令探测实现（复用 `iagent_spec_apply` 的探测口径，不新写第二套）。
- 不新增 CLI 命令、不新增门类别、不改 `SPEC_DRIVEN_SCHEMA`。

## Decisions

### DD1: 六步内联编排取代四环节

- **选择**: 六个固定步骤 —— 前置校验 → 读取既有提案与实现 → 偏差定位（三出口）→ 回写清单 + 破坏性改动确认门 + 增量回写 → 分支准入 + 内联修复 + 编译与受影响测试 → `revision.md` + 自动合并 + 回执。
- **理由**: 与探索产物 D1 / D2 一致；步骤数与运行时的线性化匹配，无跨技能上下文切换。
- **备选**: 保留四环节但把「再实现」改为内联（否决：环节名已绑定 spec-apply 委派语义，改名更清晰）；保留委派 `spec-apply`（否决：用户明确要全内联）。

### DD2: 复用 branch-isolation 渲染器，不新写分支正文

- **选择**: `renderApplyBranchAdmission()` 与 `renderAutoMergeSection()` 原样内联；只替换阶段标签（`Step 8` → 验证步）。
- **理由**: `branch-isolated-workflow` 主规格与回归锁已锁定这两个函数的输出文案；重写会让两处同时漂移。
- **备选**: 为 update 写一份精简分支段（否决：形成第二份分支真源，违反单一源约定）。

### DD3: 验证口径复用 apply 的编译命令探测，不另立命令

- **选择**: 技能正文只写「与 `iagent_spec_apply` 同一探测口径（`compileCheck.command` 优先，否则按构建描述符）」，不复制探测算法。
- **理由**: 编译命令真源在 `spec-apply` 正文与 `src/core/spec` 配置读取；复制即双真源。
- **备选**: 正文内嵌完整探测表（否决：与 `spec-apply` 漂移风险，且撑大正文）。

### DD4: `revision.md` 字段扩充「回归证据」

- **选择**: 条目字段为 问题现象 / 根因 / 修订点 / 影响制品 / 回归证据 / 来源。
- **理由**: 承接原 `capability-comparison.md` 的「修复后表现」信息位，且不新增制品。
- **备选**: 保留 `capability-comparison.md` 仅改字段（否决：与 spec-verify 口径重复未消除）。

### DD5: 测试契约整体重写而非增量补丁

- **选择**: `test/spec-update-skill.test.ts` 按新契约重写（六步段序、零委派、章节级回写、失败处置、`revision.md` 字段）。
- **理由**: 现行 241 行测试的 11 段序 / 五项委派 / 复活复制断言全部失效；逐条删除留残骸不如重写。
- **备选**: 保留旧文件 + 新文件（否决：同一能力两份契约测试，长期无人维护旧的那份）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 内联修复缺少 apply 的批调度 / handoff 包，长修复可能丢上下文 | 修复范围由回写清单界定（最小变更）；正文要求先读 handoff 包（存在时）复用蒸馏结论 |
| 去掉 `spec-verify` 后一致性验证弱化 | 验证改为「编译 + 受影响测试 + `revision.md` 回归证据」；需要严格一致性时用户可手工跑 `/iagent:spec-verify` |
| 去掉自动注入后，用户既有安装集缩小 | `CHANGELOG` 的 BREAKING 段显式说明；`iagent init` / `update` 提示随 `injected` 变化自然反映 |
| 复用 apply 的编译探测口径但正文不复制算法 → 读者需跳读 apply | 正文给出一句「见 `iagent-spec-apply` 的编译检查段」并说明三条探测顺序（显式命令 / 描述符 / 不支持） |
| 已归档变更阻断可能让既有用户流程中断 | BREAKING 段给出迁移路径（`spec-propose` 新建 / 手工移回），且既有 `update-*` 目录不受影响 |
| 主文件压到 80 行可能挤掉 Guardrails | 用「六步 + 每步 3–4 条短句 + Gradrails 10 条内」结构；`references` 承载模板与全文分支协议 |
