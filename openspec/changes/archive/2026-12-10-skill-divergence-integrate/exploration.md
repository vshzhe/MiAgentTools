## Background

用户诉求（原文）：

> 分析项目 explore / proposal / workflow / auto-workflow / debug / update 以及其他相关功能进行优化调整：
> 1）思维发散功能调整，把思维发散能力调整集成到探索的不同逻辑和业务维度中，思维发散能力不应该单独存在，而是在探索和提案设计时自动去处理；
> 2）检查探索、提案、工作流等 SKILL 技能功能提示词完整、严谨度，尝试对复杂提示和规则进行简化、优化处理；减少技能本身限制，但又不能放大约束的前提下，进行可用性、实用性调整。

现状要点（勘察证据见 Codebase Findings）：

- 「需求发散」当前以**三重独立形态**存在：探索产物独立段 `## 需求发散`、探索第 1.5.6 号独立检查点、就绪门第 5 判定 `divergence`；另有 proposal 独立承接表 `### 需求发散承接`。四份技能正文各自复述五维，主文件与 references 双层重复。
- 技能主文件体量偏大（生成产物）：explore 179 行 / 18.4KB，propose 397 行 / 38.0KB，workflow 401 行 / 39.2KB，auto-workflow 311 行 / 34.5KB，debug 405 行。
- 同类规则在多模板间重复表述：门白名单（4 份）、纸迹校验、续跑契约、D1-D10 证据契约、影响面五维（4 份）。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TS 5.9 + Node 20 + Commander 14 + Vitest 3；分层：模板层 → 生成层 → 命令层；改模板后须 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 模板单一源 / 指令派生 / allowedTools 三层白名单 / 版本递增判定 / 9 类技能类型 / 500 行预算；10.6 条锁定「就绪门第 5 判定 divergence」 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | Markdown-first 真源；定稿前必过就绪门（列举五判定）；终检顺序 partial → ready → strict → handoff |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测 / 设计先行 / 单一源 / 改模板后 build+generate |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest 3.2.6；主目录沙箱；改模板会影响 skills-parity 测试 |

## 项目技能基线

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/backend-design.md` | 是 | 已读 | ok | 设计阶段约束（Commander.js 命令/模板分层） |
| `.iagent/skills/backend-implement.md` | 是 | 已读 | ok | 实现阶段约束（同一分层与单一源） |

配置为空不适用；两项均 `validation.status=ok`。

## 提示词基线 (Prompt Baseline)

**原始提示词**：见 Background 原文（未经改写）。

**确认后的提示词基线**：

1. 撤销「需求发散」作为独立制品的存在形态：不再有 `## 需求发散` 探索段、不再有 1.5.6 独立检查点编号；五维降级为探索 grill 与提案影响分析的**推理镜头**。
2. 五维结论不新建容器，归入三个既有容器：`## Decisions`（决策型结论）、`## 边界场景`（非功能 / 边界结论）、proposal `### Impact Analysis`（符号级影响表）。
3. 就绪门第 5 判定改造为「影响承接」判定：不再检查独立段的五维存在性，而检查 proposal `## Impact` 下存在承接内容。
4. 存量变更的旧 `## 需求发散` 段与旧 `### 需求发散承接` 表静默忽略，不告警、不阻断、不迁移。
5. 提示词简化力度：删除跨模板重复表述、合并同类门与重复清单，**不降低任何 MUST / MUST NOT 约束强度**，门白名单 5 类不减。
6. 验收口径：`pnpm test` 全绿 + skills-parity 通过 + 四份核心技能主文件行数与字符数下降。

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到提示词校验门重新确认。

## 功能流程图

```mermaid
flowchart TD
  N1[N1 勘察三类独立形态] --> N2[N2 改造单一源 divergence.ts]
  N2 --> N3[N3 就绪门改影响承接判定]
  N3 --> N4[N4 更新 PROPOSAL_TEMPLATE]
  N4 --> N5[N5 更新核心链路四技能正文]
  N5 --> N6[N6 同步关联技能与自检项]
  N6 --> N7[N7 同步文档与项目规则 + delta spec]
  N5 --> N8[N8 提示词去重与合并同类门]
  N7 --> N9[N9 build + generate:skills + 全量测试]
  N8 --> N9
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 勘察发散能力的三类独立形态与全部消费点 | 探索阶段 | `src/core/templates/divergence.ts:15,65,74`；`src/core/spec/validation/readiness.ts:109-112,359-384`；`src/core/spec/templates/index.ts:52` | 漏消费点 → N9 测试失败 |
| N2 | 改造 `divergence.ts`：五维保留为推理镜头定义，删除段渲染与段名常量 | N1 完成 | `src/core/templates/divergence.ts` | 其他模块仍 import → 编译失败 |
| N3 | 就绪门第 5 判定改为「影响承接」检查（proposal Impact 下有承接内容） | N2 完成 | `src/core/spec/validation/readiness.ts:109-112`；`divergence-check.ts` | 判定恒 fail → 回 N3 |
| N4 | 更新 `PROPOSAL_TEMPLATE` 的承接锚点与注释 | N3 完成 | `src/core/spec/templates/index.ts:52-64` | 模板缺锚点 → 就绪门 fail |
| N5 | 更新核心链路四技能正文：删 1.5.6、删五维复述、改为推理镜头 | N4 完成 | `spec-explore.ts:564`、`spec-propose.ts:296-299`、`workflow.ts:260-266`、`auto-workflow.ts:58-68` | 主文件超 500 行 → 测试失败 |
| N6 | 同步关联技能：debug 信号 (d)、verify-proposal 影响面判定、verify-checklist 自检项、spec-update | N5 完成 | `debug.ts:78`、`spec-verify-proposal.ts:331-344`、`verify-checklist.ts:62` | 自检项与判定不一致 |
| N7 | 同步文档与规则：AGENTS.md 10.6、`.iagent/rules/spec.md`、`docs/agent-contract.md`；delta spec 写入 changes 目录 | N6 完成 | `AGENTS.md:10.6`、`.iagent/rules/spec.md:10`、`docs/agent-contract.md:105,142` | 手工改 `openspec/specs/` → 违反 rule 10.7 |
| N8 | 提示词去重：门白名单 / 纸迹 / 续跑契约 / 证据契约的重复表述收敛到单一源 | N5 完成 | 四技能主文件全文 | 删掉唯一受保护的约束 → 违反硬约束 |
| N9 | `pnpm build && pnpm generate:skills && pnpm test` | N7、N8 完成 | `test/skill-size-budget.test.ts`、`test/skills-parity.test.ts` | 测试失败 → 回对应节点 |

> 确认后的流程图 = **流程基准**；未经用户确认的流程图 MUST NOT 作为提案的生成锚点。

## Analysis

### Deep Analysis Trigger

- Triggered: Yes
- Reason: 关键词「调整 / 优化 / 简化」属修改既有代码；`divergence.ts` 与 `readiness.ts` 被 4 个模板与 5 个测试文件引用
- Scope: `divergence.ts`、`divergence-check.ts`、`readiness.ts`、`templates/index.ts`、四份核心技能模板、四份关联模板、文档与测试

## Codebase Findings

### Discovered Files

- `src/core/templates/divergence.ts` — 五维定义 / 段渲染 / 协议全文单一源
- `src/core/spec/validation/divergence-check.ts` — 段截取与维度非空判定（纯函数）
- `src/core/spec/validation/readiness.ts` — 五判定组合；`ReadinessCheck.id` 联合类型含 `divergence`
- `src/core/spec/templates/index.ts` — `PROPOSAL_TEMPLATE` 内固定 `### 需求发散承接` 小节
- `src/core/templates/verify-checklist.ts:62` — 压缩自检项「需求发散承接」
- `src/core/templates/workflows/spec-explore.ts` — 1.5.6 检查点、主文件「## 需求发散」段、references 全文
- `src/core/templates/workflows/spec-propose.ts:296-299` — 承接表生成规则
- `src/core/templates/workflows/workflow.ts:260-266` — Phase 2.0 五维扩面
- `src/core/templates/workflows/auto-workflow.ts:58-68` — Phase 2.0 五维扩面
- `src/core/templates/workflows/debug.ts:78` — 分级信号 (d)「需求面扩展」
- `src/core/templates/workflows/spec-verify-proposal.ts:331-344` — 影响面三制品存在性判定
- `src/core/spec/status.ts:216`、`src/core/project-config.ts:505`、`src/commands/spec.ts:787` — 五判定文案
- `docs/agent-contract.md:105,142`、`.iagent/rules/spec.md:10`、`AGENTS.md` 10.6 — 契约文档与项目规则
- `test/divergence-analysis.test.ts`、`test/spec-readiness-gate.test.ts:169-217`、`test/markdown-spec-cli.test.ts:398`、`test/fence-awareness.test.ts:133` — 回归锁

### Identified Symbols

- `DIVERGENCE_SECTION` / `DIVERGENCE_HANDOFF_ANCHOR` / `DIVERGENCE_DIMENSIONS` / `DIVERGENCE_LABELS` / `renderDivergenceSection` / `DIVERGENCE_ANALYSIS_FULL`（`divergence.ts`）
- `extractDivergenceSection` / `hasDimensionContent` / `findDivergenceGaps`（`divergence-check.ts`）
- `buildReadiness` / `checkDivergence`（`readiness.ts`）

### Pattern Matches

- 单一源 + 插值渲染：`verify-checklist.ts` / `branch-isolation.ts` / `divergence.ts` / `rule-loading-protocol.ts`
- 存量兼容降级：`readiness.ts` 的 `isNewChange` + `legacyWarnings`

## Questions

| 轮次 | 问题 | 用户回答 |
| :--- | :--- | :--- |
| 批量 1 · L1 意图 | 拆解力度 | 完全并入推理过程 |
| 批量 1 · L2 范围 | 改动覆盖哪些技能 | 核心链路 + 关联技能同步 + 文档与规则同步 |
| 批量 1 · L2' 简化力度 | 提示词简化到什么程度 | 删重复 + 合并同类门，不降低约束强度 |
| 批量 1 · L3 验收 | 验收标准 | 测试全绿 + 技能体积下降 |
| 批量 2 · L4 一致性 | 就绪门处理 | 改造为「影响承接」判定（不删除判定位） |
| 批量 2 · L3' 落点 | 五维结论落到哪里 | 归入三个既有容器（Decisions / 边界场景 / Impact Analysis） |
| 批量 2 · L5 边界 | 存量旧制品 | 静默忽略，不告警不迁移 |

## 需求发散

> 本段是本变更**最后一个**按旧形态产出的发散记录（旧形态由本变更自己撤销）。新变更不再产此段；此处保留只为让当前就绪门可读，用于证明五维推理确实执行过。

| 维度 | 条目 |
| :--- | :--- |
| 直接影响 | `divergence.ts`（删段渲染与段名常量）、`divergence-check.ts`（改判 Impact 承接）、`readiness.ts`（第 5 判定语义）、`templates/index.ts`（删承接小节） |
| 间接影响 | 四份核心技能模板与四份关联模板正文；`status.ts` / `project-config.ts` / `commands/spec.ts` 五判定文案；`verify-checklist.ts` 自检项 |
| 契约影响 | `<code>iagent spec validate --ready</code>` 第 5 判定 `label` 与判定内容变化（`id` 与项数不变）；探索产物 `## 需求发散` 段落契约撤销；`PROPOSAL_TEMPLATE` 删除 `### 需求发散承接` |
| 同类场景 | 门白名单 / 纸迹校验 / 续跑契约 / D1-D10 证据契约在多模板重复；各自存在单一源可收敛 |
| 非功能影响 | 四份主技能文件须在 500 行 / 20000 字符双预算内且统计值下降；`skills/` 快照须与生成一致 |

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 影响面发散 | 探索与提案阶段对变更影响范围的五维推理镜头（直接/间接/契约/同类/非功能），是推理方法而非独立制品 | 需求发散段、五维段、divergence 制品 |
| 影响承接 | proposal `## Impact` 下对影响面推理结论的落地（符号级影响表 + 直接影响的文件），是就绪门的确定性检查对象 | 发散承接表、五维承接 |

## 架构决策

ADR-0004: 撤销「需求发散」独立制品形态，改为影响面推理镜头
File: `openspec/docs/adr/0004-retire-standalone-divergence-artifact.md`
三条件：① 难以逆转（就绪门判定语义与段落契约被多份技能与测试锁定，回退需同步改回 5 处以上）；② 脱离上下文会意外（该形态 2026-11-22 刚引入，读者会预期它仍在）；③ 真实权衡（独立制品带来可机检性，但造成四份技能正文复述与独立停点/检查点开销）。

## 边界场景

- [x] 存量变更 exploration.md 仍含 `## 需求发散` 段：静默忽略，不产生诊断（D4）
- [x] proposal 仍含 `### 需求发散承接` 表：作为普通小节保留，不校验、不报错（D4）
- [x] 外部消费 `readiness.checks` 中 `id='divergence'`：判定 id 保留不变，仅 `label` 与判定内容改变，避免下游断链
- [x] `skip_specs=true` 的变更：影响承接判定维持既有豁免口径（proposal 或 specs 缺失时 skipped）
- [x] 历史 JSON-only 变更：判定按既有 `legacyJson` 降级路径跳过
- [x] 技能主文件删改后超出 500 行 / 20000 字符预算：测试直接拦截
- [x] 归档时主规格修订：只写 delta spec 到 changes 目录，`openspec/specs/` 由 `iagent spec sync` 合并（rule 10.7）

## Decisions

D1: 撤销「需求发散」的独立制品形态 —— 删除探索产物 `## 需求发散` 段与 1.5.6 独立检查点编号；五维降级为探索 grill 与提案影响分析的推理镜头（依据：用户确认「完全并入推理过程」）

D2: 五维结论不新建容器，分别归入既有容器 —— 决策型结论进 `## Decisions`，非功能与边界结论进 `## 边界场景`，符号级影响进 proposal `### Impact Analysis`

D3: 就绪门第 5 判定由「发散段五维存在性」改造为「影响承接」判定 —— 判定 id 保留 `divergence` 以避免下游断链，`label` 改为「影响承接」，判定内容为 proposal `## Impact` 下存在承接内容；不再要求探索独立段

D4: 存量制品静默忽略 —— 旧 `## 需求发散` 段与旧 `### 需求发散承接` 表不告警、不阻断、不提供自动迁移

D5: 提示词简化只删重复与合并同类门 —— 跨模板重复的门白名单 / 纸迹 / 续跑 / 证据契约收敛到单一源；不降低任何 MUST / MUST NOT 强度，门白名单 5 类不减

D6: 改动范围 = 核心链路（explore / propose / workflow / auto-workflow）+ 关联技能（debug / spec-verify-proposal / verify-checklist / spec-update）+ 文档与项目规则；测试与回归锁的更新属实现必需项（判定与段落契约变化必然使既有断言失败，不更新无法满足 D7 验收）

D7: 验收口径 = `pnpm test` 全绿 + skills-parity 通过 + 四份核心技能主文件行数与字符数均下降

## 硬约束 (NEW)

- 技能主文件 MUST 保持 ≤ 500 行且 ≤ 20000 字符（`test/skill-size-budget.test.ts`）— source: D7
- MUST NOT 手工改写 `openspec/specs/**`；主规格修订只写 changes 目录 delta，归档时经 `iagent spec sync` 合并 — source: D6
- 门白名单 5 类 MUST NOT 减少（需求澄清 / 流程基准 / 实现测试桥 / 归档桥 / 破坏性改动）— source: D5
- 破坏性改动确认门（`destructive-change`）MUST NOT 被跳过或豁免 — source: D5
- D1-D10 维度编号、B1-B7 边界项与 90% 阈值 MUST NOT 改变 — source: D5
- 技能 `allowedTools` MUST NOT 扩大 — source: D5
- 就绪门判定 id `divergence` MUST NOT 更名（下游断链风险）— source: D3

## Scope Changes (NEW)

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|
| 2026-12-10 | expand | 由「删除发散段」扩展为「发散融入 + 提示词简化 + 文档同步」 | 用户原始诉求含两项 |
| 2026-12-10 | shrink | 「独立判定删除」收敛为「判定改造保留 id」 | L4 一致性检查发现下游消费断链风险 |

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `buildReadiness` (`src/core/spec/validation/readiness.ts:82`) - Priority: HIGH
- `checkDivergence` (`src/core/spec/validation/readiness.ts:359`) - Priority: HIGH
- `findDivergenceGaps` (`src/core/spec/validation/divergence-check.ts:93`) - Priority: HIGH
- `renderDivergenceSection` (`src/core/templates/divergence.ts:65`) - Priority: HIGH
- `getSpecExploreSkillTemplate` (`src/core/templates/workflows/spec-explore.ts:1307`) - Priority: HIGH
- `getSpecProposeSkillTemplate` (`src/core/templates/workflows/spec-propose.ts`) - Priority: HIGH
- `getWorkflowSkillTemplate` (`src/core/templates/workflows/workflow.ts`) - Priority: MEDIUM
- `getAutoWorkflowSkillTemplate` (`src/core/templates/workflows/auto-workflow.ts`) - Priority: MEDIUM
- `getDebugSkillTemplate` (`src/core/templates/workflows/debug.ts`) - Priority: MEDIUM
- `PROPOSAL_TEMPLATE` (`src/core/spec/templates/index.ts:22`) - Priority: HIGH

### Security Concerns
无。

### Business Validation
- 简化后是否仍有明确的「何时必须发散」判定，避免退化为无人执行的散文

### Unresolved Decisions
无（全部歧义已在 L1-L5 与流程门内收敛）。
