## Why

「需求发散」自 2026-11-22 引入后以三重独立形态存在：探索产物独立段 `## 需求发散`、探索流程第 1.5.6 号独立检查点、就绪门第 5 判定 `divergence`，另有 proposal 独立承接表 `### 需求发散承接`。三处形态带来三个实际问题：

1. **推理退化为填表**：就绪门只校验「段存在 + 五维非空」，维度写 `无` 即可通过，实质覆盖反而不如不设该段时的人工判断。
2. **同一结论多处落点**：五维结论与探索既有的 `## Decisions`、`## 边界场景`、codegraph 影响分析高度重叠，四份技能正文各自复述五维定义，主文件与 `references/divergence-analysis.md` 双层重复。
3. **提示词体量膨胀**：生成产物中 explore 179 行 / 18.4KB、propose 397 行 / 38.0KB、workflow 401 行 / 39.2KB、auto-workflow 311 行 / 34.5KB；门白名单、纸迹校验、续跑契约、D1-D10 证据契约在多模板间重复表述。

发散本身有价值（共享工具、契约、同类调用点、非功能影响确实是最常见的漏项来源），问题在于把**推理方法**固化成了**独立制品**。本变更把它还原为推理镜头，并同步收敛重复提示词。

## What Changes

- **撤销独立制品形态**：删除探索产物 `## 需求发散` 段与 1.5.6 独立检查点编号；五维降级为探索 grill 与提案影响分析的推理镜头（**BREAKING**：探索产物不再产出该段）
- **结论归入既有容器**：决策型结论 → `## Decisions`；非功能与边界结论 → `## 边界场景`；符号级影响 → proposal `### Impact Analysis`
- **就绪门判定改造**：第 5 判定由「发散段五维存在性」改为「影响承接」（proposal `## Impact` 下存在承接内容）；判定 `id` 保留 `divergence` 以避免下游断链（**BREAKING**：判定 `label` 与判定内容变化）
- **存量静默兼容**：旧 `## 需求发散` 段与旧 `### 需求发散承接` 表不告警、不阻断、不提供自动迁移
- **提示词简化**：跨模板重复的门白名单 / 纸迹校验 / 续跑契约 / 证据契约收敛到单一源；删除主文件与 references 的双层复述；**不降低任何 MUST / MUST NOT 强度**，门白名单 5 类不减，D1-D10 / B1-B7 / 90% 阈值不变

## Capabilities

### New Capabilities

- `skill-prompt-simplification`：技能提示词的去重与合并规则 —— 跨模板重复段的收敛判据、简化不得放松的约束清单、体积验收口径

### Modified Capabilities

- `divergence-analysis`：由「独立制品 + 独立落盘 + 五维存在性判定」改为「影响面五维推理镜头 + 结论归入既有容器」
- `spec-readiness-gate`：第 5 判定由发散段存在性改为影响承接（`id` 保留 `divergence`）
- `spec-workflow-skills`：spec-explore / spec-propose 的发散产出、承接表与检查点表述随之调整
- `workflow-suite-skills`：workflow / auto-workflow / debug 的 Phase 2.0 五维扩面与「需求面扩展」信号表述随之调整

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `DIVERGENCE_SECTION` | `src/core/templates/divergence.ts:15` | `divergence-check.ts`、`test/divergence-analysis.test.ts` | `divergence-analysis.test.ts` | 删除（段名不再产出） |
| `DIVERGENCE_HANDOFF_ANCHOR` | `src/core/templates/divergence.ts:18` | `readiness.ts`、`templates/index.ts` | `divergence-analysis.test.ts` | 删除（承接表撤销） |
| `DIVERGENCE_DIMENSIONS` / `DIVERGENCE_LABELS` | `src/core/templates/divergence.ts:21,50` | `divergence-check.ts`、探索正文渲染 | `divergence-analysis.test.ts` | 保留为推理镜头定义，语义改为「推理维度」 |
| `renderDivergenceSection` | `src/core/templates/divergence.ts:65` | `spec-explore.ts:566` | `divergence-analysis.test.ts:180,196` | 改为渲染「影响面推理镜头」段落指引，不再要求独立段 |
| `DIVERGENCE_ANALYSIS_FULL` | `src/core/templates/divergence.ts:74` | `spec-explore.ts:1452`（references） | `divergence-analysis.test.ts:193` | 重写为镜头协议：五维如何嵌入 grill 追问与影响分析 |
| `extractDivergenceSection` / `hasDimensionContent` | `src/core/spec/validation/divergence-check.ts:28,55` | `findDivergenceGaps`、`test/fence-awareness.test.ts` | `fence-awareness.test.ts:133`、`divergence-analysis.test.ts` | 删除（不再解析独立段） |
| `findDivergenceGaps` | `src/core/spec/validation/divergence-check.ts:93` | `readiness.ts:24,365` | `divergence-analysis.test.ts:57-115` | 改为 `findImpactHandoffGaps`：校验 proposal Impact 承接内容 |
| `ReadinessCheck.id` 联合类型 | `src/core/spec/validation/readiness.ts:32` | `checkDivergence`、CLI 输出、测试 | `spec-readiness-gate.test.ts:217`、`markdown-spec-cli.test.ts:398` | `'divergence'` 字面量保留；注释与 `label` 更新 |
| `checkDivergence` | `src/core/spec/validation/readiness.ts:359` | `buildReadiness` | `divergence-analysis.test.ts:128-175` | 改为「影响承接」判定；`label='影响承接'`；`skip_specs`/`legacyJson` 豁免口径保持 |
| `PROPOSAL_TEMPLATE` | `src/core/spec/templates/index.ts:52-64` | propose 正文、就绪门判定、D2/D3 | `divergence-analysis.test.ts:205` | 删除 `### 需求发散承接` 小节；`### Impact Analysis` 成为唯一承接锚点 |
| `PROPOSE_SELF_CHECK_ITEMS` | `src/core/templates/verify-checklist.ts:62` | propose 压缩自检 | `divergence-analysis.test.ts:206`、`verify-checklist-single-source.test.ts` | 自检项由「需求发散承接」改为「影响承接」 |
| `getSpecExploreSkillTemplate` | `src/core/templates/workflows/spec-explore.ts:1307` | 生成产物、parity 快照 | `skills-parity.test.ts`、`skill-size-budget.test.ts`、`divergence-analysis.test.ts:178-200` | 删 1.5.6、删主文件「## 需求发散」段、references 重写 |
| `getSpecProposeSkillTemplate` | `src/core/templates/workflows/spec-propose.ts:296-299` | 生成产物 | `skills-parity.test.ts`、`skill-size-budget.test.ts` | 承接规则改为「影响承接」；删五维复述 |
| `getWorkflowSkillTemplate` | `src/core/templates/workflows/workflow.ts:260-266` | 生成产物 | `divergence-analysis.test.ts:208-215` | Phase 2.0 五维改为推理镜头引用单一源 |
| `getAutoWorkflowSkillTemplate` | `src/core/templates/workflows/auto-workflow.ts:58-68` | 生成产物 | `divergence-analysis.test.ts:208-215` | 同上 |
| `getDebugSkillTemplate` | `src/core/templates/workflows/debug.ts:78` | 生成产物 | `divergence-analysis.test.ts:218-221` | 信号 (d) 证据源改为 Impact Analysis 承接 |
| `spec-verify-proposal` 影响面判定 | `src/core/templates/workflows/spec-verify-proposal.ts:331-344` | D2/D3 评分 | `spec-verify-proposal` 相关测试 | 证据源表述更新（承接表 → Impact Analysis） |
| `iagent spec validate --ready` 输出 | `src/commands/spec.ts:874-895` | 技能正文、契约文档 | `spec-cli-p2.test.ts`、`markdown-spec-cli.test.ts` | `checks` 仍为 5 项；第 5 项语义变化 |
| 五判定文案 | `src/core/spec/status.ts:216`、`src/core/project-config.ts:505`、`src/commands/spec.ts:787` | 生成配置、状态提示 | `project-config-rules.test.ts` 等 | 文案改为「影响承接」 |
| 项目规则与契约文档 | `.iagent/rules/spec.md:10`、`AGENTS.md` 10.6、`docs/agent-contract.md:105,142` | 技能规则注入、人类读者 | `doc-anchors.test.ts` | 同步改写判定名称与说明 |

### 直接影响的文件

- `src/core/templates/divergence.ts`: 从「独立段单一源」改为「影响面推理镜头单一源」
- `src/core/spec/validation/divergence-check.ts`: 从「段解析 + 维度非空」改为「Impact 承接内容判定」
- `src/core/spec/validation/readiness.ts`: 第 5 判定语义与文案改造（`id` 不变）
- `src/core/spec/templates/index.ts`: `PROPOSAL_TEMPLATE` 删除承接表小节
- `src/core/templates/verify-checklist.ts`: 自检项名称与口径
- `src/core/templates/workflows/spec-explore.ts`: 删 1.5.6、删主文件发散段、references 重写
- `src/core/templates/workflows/spec-propose.ts`: 承接规则改写
- `src/core/templates/workflows/workflow.ts`: Phase 2.0 五维段收敛
- `src/core/templates/workflows/auto-workflow.ts`: Phase 2.0 五维段收敛
- `src/core/templates/workflows/debug.ts`: 信号 (d) 证据源
- `src/core/templates/workflows/spec-verify-proposal.ts`: 影响面判定证据源
- `src/core/spec/status.ts`、`src/core/project-config.ts`、`src/commands/spec.ts`: 五判定文案
- `.iagent/rules/spec.md`、`AGENTS.md`、`docs/agent-contract.md`: 契约同步
- `test/divergence-analysis.test.ts`、`test/spec-readiness-gate.test.ts`、`test/markdown-spec-cli.test.ts`、`test/fence-awareness.test.ts`: 断言随语义更新
- `skills/`: `pnpm generate:skills` 重新生成（不手编）

### 向后兼容

**破坏性**：`iagent spec validate --ready` 第 5 判定的 `label` 由「需求发散」改为「影响承接」，判定内容由「探索段五维存在性」改为「proposal Impact 承接内容」。`ReadinessCheck.id` 仍为 `'divergence'`，`checks` 仍为 5 项，调用方按 `id` 匹配的代码无需改动。

**存量兼容**：已归档或进行中的变更即使探索文件仍含 `## 需求发散` 段、proposal 仍含 `### 需求发散承接` 表，也**不产生任何诊断**（未识别的段与小节自然忽略），不阻断就绪门。不提供自动迁移。

**迁移策略**：无数据迁移。新变更按新形态产出；存量变更在下次修订时自然过渡（`iagent spec-update` 不强制回写旧段）。

### 影响承接

| 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | `divergence.ts` / `divergence-check.ts` / `readiness.ts` / `templates/index.ts` 四份单一源改造 | `divergence-analysis` 改造需求；任务 1.x |
| 间接影响 | 四份核心技能模板 + 四份关联模板正文引用；`status.ts` / `project-config.ts` / `spec.ts` 文案 | `spec-workflow-skills` / `workflow-suite-skills` 改造需求；任务 2.x、3.x |
| 契约影响 | `validate --ready` 第 5 判定语义变化（`id` 不变）；探索产物段落契约消失；`PROPOSAL_TEMPLATE` 小节删除 | `spec-readiness-gate` 改造需求；「向后兼容」段；任务 4.x |
| 同类场景 | 门白名单 / 纸迹校验 / 续跑契约 / D1-D10 证据契约在多模板重复；`verify-checklist` 自检项同类表述 | `skill-prompt-simplification` 新增需求；任务 5.x |
| 非功能影响 | 四份主技能文件行数与字符数须下降且不超 500 行 / 20000 字符预算；`skills-parity` 与 `generate:skills` 快照须一致 | `skill-prompt-simplification` 体积验收需求；任务 6.x |
