# spec-update 简化探索（spec-update-simplify-explore-001）

## Background

用户目标（原始输入）：

> 探索分析当前项目 spec-update 能力，对 update 功能进行设计和逻辑调整
> 1）当前 update 功能太重，需要简化 update 整体体量和 skill 内容，让 SKILL 更轻同时能满足对已有功能更新处理
> 2）update 应该是对原有提案的读取和实现优化，理解已有提案及功能实现，不用整体复制已有提案再处理，可以简化 update 实现提案文档流程，最后完成回写，不在生成新的提案

一句话复述理解：把 `iagent-spec-update` 从「四环节 + 复活复制 + 四制品全量改写 + 能力对比制品」的重型闭环，改为「读取既有提案与实现 → 最小修复 → 增量回写既有提案」的轻量修订通道，不新建变更、不生成新提案。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TS 5.9 + Node ≥20.19 + Commander 14；模板层→生成层→命令层三层；单一真源约定；模板改动后须 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 修改守则：技能模板唯一源 + deriveCommandContent 派生；白名单走 tool-whitelist；spec 模板单一源；分支隔离与合并门（rule 10.5）；归档只读 |
| `CLAUDE.md` | always | 否 | — | 不存在（合法终态） |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | Markdown 唯一真源；不引入 JSON 制品；提案实现前过评分门；生成制品须含验证锚点；终检顺序固定 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 技能正文唯一源 + 派生指令；白名单共享常量；配置逐行段替换；新增 CLI 命令同步补全表 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest 3；改模板后须 `pnpm build && pnpm generate:skills` 否则 skills-parity 失败；CLI e2e 跑 dist/ |

## 项目技能基线

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/backend-design.md` | 是 | 已读 | ok | 三层架构与单一真源；派生而非复制（`derive-command.ts`）；委派 fail-safe（默认 inline）；门承载收敛到 `GATE_SKIP_IDS`；MUST NOT 手写 allowedTools / 重新序列化 YAML / 硬编码宿主机制词 / 通配委派 / 把本地执行伪装为委派完成 |
| `.iagent/skills/backend-implement.md` | 是 | 未读 | ok | `phases: implement`，设计阶段不加载（实现阶段再读） |

## 提示词基线

**原始提示词**：见 Background 原文（未经改写）。

**确认后的提示词基线**：目标 / 对象 / 范围清晰（简化 spec-update 技能与提案文档流程，保持对已实现功能的更新能力）；「歧义」维存在的分歧属于**设计级**（执行形态、回写范围、归档变更处置、附属制品取舍），由 grill 批量 1 收敛，不构成提示词级重写。

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## 功能流程图

<!-- 1.5.5 产出：目标形态的业务流程（读取 → 方案门 → 增量回写 → 内联修复 → 验证 → 合并 → 回执） -->
<!-- 流程基准：用户已于 2026-12-09 确认（N1–N11 全链路） -->

```mermaid
flowchart TD
  N1[N1 输入：变更名 + 问题描述] --> N2[N2 前置校验]
  N2 -->|未完成 / 不存在| N2X[N2X 阻断：指向 spec-apply]
  N2 -->|ok| N3[N3 读取既有提案 + 现有实现]
  N3 --> N4[N4 三方偏差定位]
  N4 -->|无结论| N4X[N4X 暂停：三出口，不改制品]
  N4 -->|定位成功| N5[N5 修复方案 + 回写清单]
  N5 --> N5G[[N5G ⛔ 破坏性改动确认门]]
  N5G -->|拒绝| N5GX[N5GX 停在方案阶段]
  N5G -->|确认| N6[N6 增量回写：只改受影响章节]
  N6 --> N6B[N6B 分支准入]
  N6B --> N7[N7 内联实现修复]
  N7 --> N8[N8 编译 + 受影响测试]
  N8 -->|fail| N8X[N8X 保留代码改动，制品快照回滚，暂停报告]
  N8 -->|pass| N9[N9 追加 revision.md 记录]
  N9 --> N10{N10 branchMode=work-branch?}
  N10 -->|是| N10M[N10M 验证 PASS 后自动合并]
  N10 -->|否| N11[N11 结构化回执]
  N10M --> N11
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 收集变更名 + 问题描述 | 技能启动 | `src/core/templates/workflows/spec-update.ts:82`（现行输入段） | 缺项 → 提示补齐，不猜测 |
| N2 | 前置校验 | 输入齐备 | `getChangeStatus`（`src/core/spec/status.ts:245`） | 未完成 → N2X（阻断并指向 spec-apply） |
| N3 | 读既有提案 + 实现 | 校验通过 | 变更目录制品 + CodeGraph 实现符号 | 提案缺失 → 阻断 |
| N4 | 三方偏差定位（制品 ↔ 实现 ↔ 现象） | 已读制品 | 现行 Step 2 `spec-update.ts:107` | 无结论 → N4X（不改任何制品） |
| N5 | 修复方案 + 回写清单 | 定位成功 | 现行 Step 3 `spec-update.ts:114` | — |
| N5G | ⛔ 破坏性改动确认门 | 清单已呈现 | 现行 GATE `spec-update.ts:119`（归 `destructive-change`） | 拒绝 → N5GX（停在方案阶段） |
| N6 | **增量回写**（只改受影响章节） | 门确认 | 现行 Step 4 `spec-update.ts:126`（改为章节级） | 写失败 → 制品快照回滚并暂停 |
| N6B | 分支准入（`iagent/update-<change>`） | 回写成功 | `renderApplyBranchAdmission`（`src/core/templates/branch-isolation.ts:39`） | 脏工作区 → 三出口暂停 |
| N7 | **内联**实现修复（不委派） | 分支就绪 | 现行 Step 6 `spec-update.ts:138`（改为内联） | 修复失败 → 暂停报告 |
| N8 | 编译 + 受影响测试 | 实现完成 | 与 `spec-apply` 同一条编译命令探测口径 | 失败 → N8X（代码不回滚、制品回滚） |
| N9 | 追加 `revision.md` 一条记录 | 验证 PASS | 现行 Step 4 `spec-update.ts:131` | 追加失败 → WARN 不阻断 |
| N10 | 分支合并判定 | 验证 PASS | `renderAutoMergeSection`（`src/core/templates/branch-isolation.ts:70`） | 冲突 → 暂停列清单，不 abort |
| N11 | 结构化回执 | 收束 | 现行 Step 9 `spec-update.ts:161` | — |

## 需求发散

| 维度 | 内容 |
| :--- | :--- |
| 直接影响 | `src/core/templates/workflows/spec-update.ts` 正文与 references（`:14-64` 三套模板、`:76-187` 正文）；`DEPS['spec-update']`（`src/core/profiles.ts:70`）；`CONDITIONAL_DELEGATIONS['spec-update']`（`src/core/host-orchestration/render.ts:170`）；`allowedTools` 的 `skillDelegation([...])`（`spec-update.ts:74`） |
| 间接影响 | 四个回归锁：`test/spec-update-skill.test.ts`、`test/branch-isolated-workflow.test.ts:138`、`test/allowed-tools.test.ts:331`、`test/host-orchestration.test.ts:771`；三处用户文档：`README.md:191-221`、`docs/skills-manual.md:115`、`docs/getting-started.md:115`；`test/doc-anchors.test.ts` 的 README 锚点校验 |
| 契约影响 | workflowId `/iagent:spec-update`、宿主技能 ID、门类别、`DEFAULT_WORKFLOWS` 归属不变（向后兼容）；移除「已归档变更复活复制」与 `capability-comparison.md` 两项已发布行为 → **BREAKING**；`DEPS` 4 → 0 使随装注入面收缩 |
| 同类场景 | `iagent_debug` Phase 6「同步提案」（`src/core/templates/workflows/debug.ts:452`）已是「最小回写既有制品」口径；update 改造后与之同源，不再另立第二套回写语义。`iagent_spec_apply` 的编译探测口径被复用（`src/core/templates/workflows/spec-apply.ts:279` 的白名单与 Step 8 探测顺序），不新写第二套 |
| 非功能影响 | 主 SKILL.md 150 → ≤80 行；随装依赖 4 → 0；会话级权限 `Skill(...)` 条目归零；`references/update-protocol.md` 从三套模板降为两套 |

## Analysis

### Deep Analysis Trigger

- Triggered: Yes
- Reason: 输入含「调整 / 简化 / 优化」类 Modify 意图，且直接改写既有技能能力契约
- Scope: `src/core/templates/workflows/spec-update.ts`、`src/core/profiles.ts`、`src/core/host-orchestration/render.ts`、`src/core/templates/prompt-gate.ts`（注释）、`openspec/specs/spec-update/**`、`test/spec-update-skill.test.ts` 等

### Architecture Flow

```
用户（/iagent:spec-update）
  └─ Skill: iagent_spec_update（模板 src/core/templates/workflows/spec-update.ts）
       ├─ Step 0 前置校验（iagent spec status --json → progress.remaining）
       ├─ Step 1 归档态判定 → [已归档] 复制为 update-<原名>-<YYYYMMDD>
       ├─ Step 2 双轨根因定位 → [无结论] 降级委派 iagent_debug
       ├─ Step 3 修订清单 → ⛔ 破坏性改动确认门
       ├─ Step 4 原地改写 proposal/specs/design/tasks + 追加 revision.md
       ├─ Step 5 回滚（内存副本）
       ├─ Step 6 委派 iagent_spec_apply（完整实现管线：handoff 包 / 分支隔离 / 批调度 / 编译门 / 测试门）
       ├─ Step 7 产出 capability-comparison.md + 委派 iagent_test
       ├─ Step 8 委派 iagent_spec_verify + 验证 PASS 后自动合并
       └─ Step 9 结构化回执
```

### Identified Symbols

- `getSpecUpdateSkillTemplate`（`src/core/templates/workflows/spec-update.ts:69`）：技能正文唯一源，150 行 SKILL.md 的来源
- `UPDATE_PROTOCOL_FULL`（`src/core/templates/workflows/spec-update.ts:14`）：references/update-protocol.md 的三套模板（修订清单 / revision.md / capability-comparison.md）
- `DEPS['spec-update']`（`src/core/profiles.ts:70`）：`['spec-apply','spec-verify','test','debug']` 四项随装补全
- `CONDITIONAL_DELEGATIONS['spec-update']`（`src/core/host-orchestration/render.ts:170`）：`['debug']` 为条件委派
- `getChangeStatus`（`src/core/spec/status.ts:245`）：前置校验的判据来源（`progress.remaining`）
- `executeArchive`（`src/core/spec/archive.ts:66`）：归档整目录移动语义（`revision.md` / `capability-comparison.md` 随之入归档）

## Codebase Findings

### Discovered Files

- `src/core/templates/workflows/spec-update.ts`：技能模板（206 行；正文 150 行）：本次改造主战场
- `src/core/templates/branch-isolation.ts`：分支隔离单一源（`renderAutoMergeSection` 被 Step 8 引用）
- `src/core/templates/prompt-gate.ts`：门协议前言与白名单段的单一源（被内联进正文）
- `src/core/profiles.ts`：`DEPS` 依赖注入表（4 项依赖决定随装体量）
- `src/core/host-orchestration/render.ts`：`CONDITIONAL_DELEGATIONS` 声明
- `test/spec-update-skill.test.ts`：241 行契约测试（11 个 Step 段序、门、回滚、委派面、DEPS 一致性全部被锁定）
- `test/branch-isolated-workflow.test.ts:138`：debug / spec-update 验证后自动合并契约
- `test/allowed-tools.test.ts:331`：委派技能集合回归锁（当前 8 项含 spec-update）
- `test/host-orchestration.test.ts:771`：编排委派派生集合（含 spec-update）
- `openspec/specs/spec-update/spec.md`：能力主规格（8 条 Requirement + 场景）
- `openspec/specs/spec-update/explorations.md`：能力探索记忆
- `openspec/docs/adr/0003-spec-update-boundary-with-debug.md`：与 debug 的边界决策
- `README.md:201-221` / `docs/skills-manual.md:115` / `docs/getting-started.md:115`：用户文档
- `test/doc-anchors.test.ts`：README / AGENTS.md 的行号锚点校验（改 README 需同步锚点）

### Pattern Matches

- 渐进披露：`references/*.md` 按需加载（`UPDATE_PROTOCOL_FULL` / `BRANCH_ISOLATION_FULL`）
- 门协议单一源：`GATE_PROTOCOL_PREAMBLE` + `renderGateWhitelistSection()` 内联
- 委派白名单单一源：`skillDelegation([...])` → `Skill(iagent-<id>)`
- 派生指令：`deriveCommandContent(instructions)`（`CMD:SKIP` 裁剪）

### Capability Exploration Memory (injected)

来自 `openspec/specs/spec-update/explorations.md`：

- 2026-11-15 `add-spec-update-capability`：修订载体 = 同一变更身份内原地改写 + `revision.md`（MUST NOT 分叉平行变更）；双轨边界固化于 ADR-0003；破坏性改动门归 `destructive-change`；`revision.md` / `capability-comparison.md` 不进 `SPEC_DRIVEN_SCHEMA`；不入 `DEFAULT_WORKFLOWS`。
- 复用前提：`progress.remaining === 0`；已归档先复制；根因未定位不改制品；改写失败整体回滚。

> 现行设计（ADR-0003）与本轮「不复制 / 不生成新提案」的诉求存在张力 —— 需在本次决策中显式裁决，旧决策将被新变更取代（不删历史）。

## Questions

### Grill 批量 1（L1-L3）

| # | 层级 | 问题 | 用户裁决 |
| :--- | :--- | :--- | :--- |
| Q0 | 流程基准 | 功能流程图可否作为实现基准 | 确认，作为流程基准 |
| Q1 | L2 方案 | 执行形态 | **完全内联，不委派** |
| Q2 | L2 方案 | 回写范围与留痕 | **最小章节 + 追加 revision.md**；移除 `capability-comparison.md` |
| Q3 | L3 异常 | 已归档变更 | **拒绝并提示**（去掉复活复制） |
| Q4 | — | 版本等级 | **major**（移除两项已发布行为） |
| Q5 | — | 验证口径 | **编译 + 受影响测试** |
| Q6 | — | 回归测试补齐 | **有行为变更则必补** |

### Grill 批量 2（L4-L5）

| # | 层级 | 问题 | 用户裁决 |
| :--- | :--- | :--- | :--- |
| Q7 | L4 一致性 | 内联后分支隔离与既有规格冲突 | **保留分支隔离**（复用 apply 准入 + 验证后自动合并渲染器） |
| Q8 | L5 边界 | 编译/测试失败时的处置 | **代码不回滚、制品快照回滚**（MUST NOT 自动 git checkout / reset） |

## 术语表

| 术语 | 定义 | 避免使用 |
| :--- | :--- | :--- |
| 增量回写（incremental write-back） | update 在**既有变更**内只改写受影响章节并追加修订记录，不整体重写四份制品 | 全量重写、覆盖式更新 |
| 原地修订（in-place revision） | 修订发生在同一变更目录 / 同一提案身份上，不新建变更、不复制为新提案 | 复活复制、分叉变更、update-<原名>-<日期> |
| 受影响章节（affected section） | 偏差定位命中的制品章节 / Requirement / 任务组；回写清单以它为最小单位 | 全量制品、整个文件 |

## 架构决策

无 ADR（本轮为既有技能的形态调整，未达「难以逆转 + 脱离上下文令人意外 + 真实权衡」三条件同时成立；ADR-0003 的边界结论如需变更，在提案中显式修订）

## 边界场景

- [x] 目标变更已归档 → 阻断并提示新建变更提案（Q3）；归档目录保持只读
- [x] 目标变更仍有未勾选任务 → 阻断并指向 `spec-apply`（沿用 Step 0）
- [x] 根因无法从「既有提案 + 实现 + 现象」得出 → 暂停并给出三出口（人工提供证据 / 改用 `iagent-debug` / 返回），不委派 debug、不改任何制品
- [x] 回写只涉及 tasks.md（纯实现偏差）→ 回写清单只列 tasks.md，revision.md 记一条
- [x] 连续多次 update → `revision.md` 追加（MUST NOT 覆盖历史条目）
- [x] 回写后编译 / 测试失败 → 代码改动保留、制品按写前快照回滚、暂停报告（MUST NOT 自动 git checkout / reset）
- [x] 白名单 / DEPS / CONDITIONAL_DELEGATIONS / 回归锁同步面 → 全部委派移除后四者都要改，否则 4 个测试文件红

## Decision Process

### Decision: update 的执行形态与委派面

**Options Considered**:

- Option A：保留委派 `spec-apply` 做实现，其余委派（`spec-verify` / `test` / `debug`）全部移除
- Option B：完全不委派，update 内联改码 + 内联跑项目编译 / 测试
- Option C：维持现状（四项委派）

**Pros/Cons**:

- A：实现质量门（编译 / 测试 / 分支隔离）仍由 apply 单点承担；但运行时仍需一次完整 apply 管线，且 DEPS 仍牵连 test
- B：运行时与体量最轻（DEPS 归零），技能自给自足；代价是编译 / 测试 / 分支职责在 update 内另有一份（由复审裁决用「复用共享渲染器 + 同一编译探测口径」约束，不另立第二套命令真源）
- C：体量与运行时都最重

**Chosen**: Option B（用户裁决 Q1）

**Rationale**: 「让 SKILL 更轻 + 全内联」是用户明确诉求；通过复用 `branch-isolation.ts` 的准入 / 自动合并渲染器与 apply 同一编译探测口径，避免形成第二份命令真源。

### Decision: 回写范围

**Chosen**: 最小章节改写 + 追加 `revision.md`；移除 `capability-comparison.md`（Q2）

**Rationale**: `capability-comparison.md` 与 `spec-verify` 三维度口径长期并行是重复验证面；修复前后证据由 revision.md 的「回归证据」行承载。

### Decision: 已归档变更

**Chosen**: 阻断并提示新建提案（Q3）

**Rationale**: 归档只读是项目硬约束；「整体复制已有提案」正是用户要求去掉的重路径。

### Decision: 分支隔离

**Chosen**: 保留（Q7）—— 内联实现前自查分支准入，验证 PASS 后自动合并

**Rationale**: `branch-isolated-workflow` 主规格与 `test/branch-isolated-workflow.test.ts` 已锁定该行为；复用共享渲染器使正文增量最小。

## Decisions

- **D1**（执行形态）：update 完全内联，不委派任何技能（原 `spec-apply` / `spec-verify` / `test` / `debug` 四项委派全部移除）；`DEPS['spec-update']` 与 `CONDITIONAL_DELEGATIONS['spec-update']` 随之清空/删除。
- **D2**（读写分离的提案处理）：update **读取既有提案与实现**作为基线，不整体复制、不新建变更、不生成新提案；回写对象恒为既有变更目录。
- **D3**（回写粒度）：只改写**受影响章节**；改写顺序 `proposal.md` → `specs/**` → `design.md` → `tasks.md` 中**命中者**；写前内存快照，写失败整体回滚（沿用现行）。
- **D4**（留痕）：`revision.md` 追加一条（问题现象 / 根因 / 修订点 / 影响制品 / 回归证据 / 来源）；移除 `capability-comparison.md` 整套制品与模板。
- **D5**（归档变更）：目标已归档 → 阻断并提示新建提案；移除 `cpSync` 复活复制与 `update-<原名>-<YYYYMMDD>` 命名。
- **D6**（验证）：内联执行后跑项目编译命令 + 受影响测试；`revision.md` 追加「回归证据」行；不再产出独立验证报告文件。
- **D7**（回归测试）：修复涉及行为变更时 MUST 补回归测试（通过 tasks.md `[测试]` 任务 + 代码）；纯文档 / 注释类改动免补并在 revision.md 说明理由。
- **D8**（分支隔离）：内联实现前自查分支准入（脏工作区三出口 → 创建 `iagent/update-<change>`）；验证 PASS 后自动合并，授权以回执 `mergeAuthorized` 表达，MUST NOT 写 `## 已确认门`。
- **D9**（失败处置）：编译 / 测试失败 → **代码改动不回滚**（保留供裁决），**制品按写前快照回滚**，暂停报告；MUST NOT 自动 `git checkout` / `reset --hard`。
- **D10**（根因无结论出口）：暂停并给出三出口（补充证据 / 改用 `iagent-debug` / 返回），不委派 debug、不改任何制品。
- **D11**（门）：保留 `⛔ 破坏性改动确认门`（`destructive-change`，不可豁免），触发点改为「回写清单呈现后」。

## 硬约束

- 技能名与 workflowId `iagent_spec_update` / `spec-update` MUST 保持不变（向后兼容）
- 归档目录 `openspec/changes/archive/**` MUST 保持只读；update MUST NOT 复制归档变更为新变更
- 技能正文唯一源为 `src/core/templates/workflows/spec-update.ts`；command 版 MUST 由 `deriveCommandContent()` 派生 — source: D1
- `revision.md` MUST 追加写入，MUST NOT 覆盖历史修订记录 — source: D4
- `revision.md` MUST NOT 登记进 `SPEC_DRIVEN_SCHEMA.artifacts` — source: D4
- `MUST NOT 自动 git checkout / reset --hard / git stash` — source: D8 / D9

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|
| 2026-12-09 | shrink | 去掉「已归档变更整体复制为新提案」路径（改为阻断） | 用户要求不整体复制、不生成新提案 |
| 2026-12-09 | shrink | 移除四项技能委派，改全内联（DEPS 4→0） | 用户要求技能更轻 |
| 2026-12-09 | shrink | 移除 `capability-comparison.md` 制品与模板 | 与 spec-verify 口径重复 |
| 2026-12-09 | keep | 保留分支隔离（准入 + 验证后自动合并） | L4 一致性裁决：既有主规格与回归锁已锁定 |

## Pending

### For Phase 2 Impact Analysis

- `getSpecUpdateSkillTemplate`（`src/core/templates/workflows/spec-update.ts:69`）— Priority: HIGH
- `DEPS['spec-update']`（`src/core/profiles.ts:70`）— Priority: HIGH
- `CONDITIONAL_DELEGATIONS['spec-update']`（`src/core/host-orchestration/render.ts:170`）— Priority: HIGH
- `test/spec-update-skill.test.ts` 契约锁 — Priority: HIGH
- `openspec/specs/spec-update/spec.md` 8 条 Requirement — Priority: HIGH
- `test/allowed-tools.test.ts` / `test/host-orchestration.test.ts` 委派集合 — Priority: MEDIUM
- `README.md` / `docs/skills-manual.md` / `docs/getting-started.md` — Priority: MEDIUM
- ADR-0003 边界结论是否修订 — Priority: MEDIUM

### Unresolved Decisions

- 无（Q1–Q8 均已在 grill 批量 1 / 批量 2 裁决，见 §Questions 与 §Decisions）

## Implementation Deep-Dive

### Design Rationale

- 现行四环节 + 复活复制 + 能力对比的设计理由（ADR-0003）：划清与 debug 的边界、保证「能力前后对比」这一独占能力、让归档历史保持不可变（复制而非改写归档目录）。置信度 HIGH（ADR 明载）。
- 前置校验用 `progress.remaining === 0` 的理由：update 的语义是「已实现变更的修订」，未实现完的变更应走 apply。置信度 HIGH（spec 明载）。

### Constraints

- 归档只读是项目硬约束（AGENTS.md / CONTEXT.md「归档只读」）：MUST NOT 改写 `openspec/changes/archive/**` 既有内容。
- 技能模板唯一源 + 指令派生：任何正文改动只改 `spec-update.ts`，随后 `pnpm build && pnpm generate:skills`。
- 白名单走共享常量；委派条目须 canonical 且与 `DEPS` / `CONDITIONAL_DELEGATIONS` 逐条一致（三处回归锁）。
- `revision.md` / `capability-comparison.md` 不登记 `SPEC_DRIVEN_SCHEMA`（不改主 spec 合并范围）。

### Trade-offs

- 「轻技能」与「保留质量门」的张力：把实现与验证全部内联可让技能自身更短，但会把编译 / 测试 / 分支职责搬进 update，形成第二真源。
- 「不复制归档变更」与「归档不可变」的张力：唯一同时满足两者的形态是「移回活动区（mv 而非 cp）」或「拒绝并提示走别的路径」。

### Historical Context

- 2026-11-15 `add-spec-update-capability` 引入该技能（feat(spec): 新增 spec-update 技能）；2026-11-23 `git-branch-isolation` 追加 Step 8 验证后自动合并。技能自引入后只有一次追加，未做过缩体。

### Implicit Assumptions

- 假设用户所说的「update」指 `/iagent:spec-update` 技能，而非 `iagent update` CLI 命令（后者是技能刷新命令，与提案无直接关系）。置信度 HIGH（输入原文明确「spec-update 能力」）。
