---
name: iagent-spec-verify-proposal
description: "提案验证门。在变更提案生成后、实现开始前，对制品做量化评分（D1-D5 核心维度 + D6-D10 条件维度，统一 90% 阈值），检测技术栈并按需执行技术特定检查，通过后可做内联只读深度复查。用于确保提案质量后再进入实现。触发词\"提案验证 / verify proposal / 评分门 / D1-D10\"；NOT for 实现完成后的实现验证（改用 iagent-spec-verify）。"
allowed-tools: Read, Glob, Grep, Bash(iagent:*)
license: MIT
compatibility: 依赖 iagent CLI（spec 命令组）。
metadata:
  author: mi-agent-tools
  type: spec
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:e07ba2dfdbf99cd7a18a61fb13d4f5654afe25ab9e1a7489468c910c80a7354a"
---

**验证前先阅读 .iagent/rules/coding-rules.md 中的验证标准。**

实现前，对照探索结果验证制品。

本技能执行增强的 10 维度验证，含量化评分与技术栈检测。

**输入**：待验证评分的变更名称（kebab-case，可选）。

**教训加载**（规则基线后、实质工作前，非阻断）：`iagent lessons list --json --type spec`（必要时加 `--scope`）→ 有证据条目**必读**、无证据仅作**参考**；失败记 WARN 标「教训未读」。细则 `Read references/lessons-protocol.md`。

## 门白名单与 MUST NOT 确认清单

**必留门（正向枚举 5 类，缺一即流程安全缺陷）**：
- **需求澄清（需求 / 方案歧义）**：prompt-gate / grill-batch-confirmation / diagnostic-confirmation / fix-option-confirmation / design-confirmation（可按条件豁免）
- **功能流程图门（流程基准确认）**：flow-final-confirmation（不可豁免）
- **实现 + 测试桥**：implementation-bridge（不可豁免）
- **归档桥**：archive-confirmation（不可豁免）
- **破坏性改动确认（动作级，不可豁免：删除目录 / 覆盖既有制品 / 改写版本库跟踪 / 不可逆命令）**（不可豁免）

**MUST NOT 请求确认（非门动作，MUST NOT 被实现为停止点）**：
- 阶段宣告（如「进入 Phase N」「本阶段开始」）
- 技能委派（含「是否调用 <技能>」类询问）—— 已授权的 nextAllowed 技能直接委派
- 只读扫描（Glob / Grep / Read 与只读查询）
- CodeGraph 查询与能力探测（含锁阶梯只读复用）
- 状态查询（`iagent spec status` / `getChangeStatus` 等）
- 只读校验的「是否运行 <校验>？」询问（如技术栈专项校验）—— 直接执行并在报告中说明校验项

> 跨变更索引重建类动作已随索引能力退役（DEC-2），不构成任何门或动作。

**只读验证步骤无需确认即可执行**：读取制品、扫描文件、CodeGraph 查询与 D1-D10 评分分析直接运行，无需中途确认提示。仅验证报告（以及真正属于用户决策的选择，例如 FAIL 判定后选择修复路径）呈现给用户。

---

## 执行方式与复验（强制）

- 默认由**主 agent 内联**执行，回执声明 executionMode=inline / independence=self（self 记 WARN；可信度由逐项检查清单 + 每条 `文件:行` 证据 + 报告落盘承担，MUST NOT 要求非作者）。**无证据的结论 MUST NOT 计入通过**。
- 兼容窗内旧的 subagent 回执记 deprecation WARN 并允许推进（下个 major 收紧为仅 inline）。
- 回执 SHALL 含 executionMode / independence / readScope / dependsOn；inline 阶段不要求 delegate。
- **增量复验**：FAIL 修复后在同一主上下文按 fixDiff + 上轮 reportPath + 检查清单增量重跑；禁止新开验证代理或全量重读；禁止以 resume 充当复验（contextReplay=true 记 WARN）。

## 前置条件

**必需文件**：
- `openspec/changes/<change-name>/proposal.md` / `design.md` / `specs/**/*.md` —— OpenSpec Markdown 主真源
- `openspec/changes/<change-name>/tasks.md` —— 结构化任务清单（specRef / 节点标注）
- `openspec/changes/<change-name>/exploration.md` —— 探索结果
- `.iagent/config.yaml` 与 `.iagent/scan-baseline.json` —— 项目配置与扫描基线（技术栈检测的唯一来源）

**存量 JSON（WARN，非阻断，仅存量 / 已归档变更）** —— 仅当 Markdown 制品缺失时：历史 `change.json` / `tasks.json` JSON 文件。

**若无 exploration.md**：报告 "未找到探索文件，无法验证" 并退出。

---

## 证据读取（Markdown-first）

以下所有维度检查均从 OpenSpec Markdown 制品读取评分证据：

- `proposal.md`（变更目录）—— 真源：Why / What Changes / Capabilities
- `design.md`：Context / Goals / Non-Goals / Decisions / Risks
- `specs/**/*.md`：Requirement（`### Requirement:`）+ Scenario（`#### Scenario:` / WHEN / THEN）
- `tasks.md`（变更目录根）—— 带 `specRef` 与流程图节点标注的任务条目

**存量 JSON 降级（WARN，仅存量 / 已归档变更）**：若 Markdown 制品缺失且仅有历史 `change.json` / `tasks.json`，记录 WARN（"Markdown 制品缺失 —— 降级为历史 JSON 解析"）并只读读取。对新变更而言，Markdown 是唯一真源。降级非阻断，但 MUST 在验证报告中注明。

---

## 技术栈检测

**唯一来源（强制）**：读取 `.iagent/scan-baseline.json` 的 `projectType`、`signals.languages` 与 `signals.build[].facts`（`dep:<name>`）；基线缺失时读取 `.iagent/config.yaml` 的 `context` 文本作关键词回退并记 WARN。MUST NOT 再以 `openspec/config.yaml` 作为当前配置路径；`candidates` MUST NOT 参与判定。

**画像口径**：与 `resolveReviewStacks()` 同一映射（确定性信号 → 技术栈档案），逐栈检查项见 `references/review-dimensions.md` 的「技术栈审查档案」。

**执行**：若检测到技术栈 → 直接按适用的技术栈检查项执行技术特定校验（MUST NOT 就只读校验向用户提问），并在报告中说明校验项（例：「技术栈专项校验：已执行（Java / MyBatis）」）；未知技术栈回退通用检查并记 WARN。

---

## 变更类型自动检测

执行 D6-D10 前，通过扫描 design.md 与 specs/**/*.md 检测变更类型：

**检测规则**（扫描 design.md 与 specs/**/*.md 的关键词）：

| 触发维度 | 关键词 | 命中后 |
|-------------------|----------|-------------|
| D6: 交互细节 | page, component, UI, Vue, React, JSP, template, field, component, 表单, 页面 | 执行 D6 |
| D7: API 契约 | endpoint, route, handler, controller, POST, GET, PUT, DELETE, API, request, response | 执行 D7 |
| D8: 数据库映射 | table, column, schema, DDL, migration, 表, 字段, 数据库, database, SQL | 执行 D8 |
| D9: 业务步骤 | 流程, 状态机, 多步骤, 条件分支, 事务, transaction, workflow, state machine, conditional | 执行 D9 |
| D10: 流程图节点覆盖度 | 探索产物含 `## 功能流程图` 段 | 执行 D10 |

**检测输出**：
```
Detected Change Type: [Full-Stack / Backend-Only / Frontend-Only / DB-Schema]
Enabled Dimensions: D6 [✓/✗], D7 [✓/✗], D8 [✓/✗], D9 [✓/✗], D10 [✓/✗]
```

未触发的维度标记为 "不适用" 并在评分中跳过。

---

## 确定性判定（下沉 CLI，强制）

**确定性可判项 MUST 由 CLI 承担，本技能 MUST NOT 重新实现**：

| 项 | CLI 命令 | 本技能动作 |
| :--- | :--- | :--- |
| 结构完整 / 覆盖完整 / 锚点齐备 / 能力对齐 / 影响承接 / 项目约束承接 | `iagent spec validate --ready --json` | 只读消费结论 |
| Requirement → 任务、Scenario → `[测试]` 任务的三层一致性 | `iagent spec conformance --change <name> --json` | 只读消费矩阵与 findings |
| 影响面三锚点存在性 | 同上 `--ready` 的 `anchors` 判定 | 只读消费，MUST NOT 自写锚点匹配 |

处置：

- CLI 不可用（旧版 / 环境缺失）→ 降级为内联判定并记 WARN，MUST NOT 静默跳过。
- CLI 结论与本技能语义判定冲突 → **以 CLI 确定性结论为准**，并在报告记 WARN 列出冲突项与证据。
- 本技能只保留**语义评分**职责（D1-D5 语义、D6-D10 条件维度、总分与 PASS/FAIL 处置）。

## 影响范围一致性检查（语义层，并入 D2/D3，流程节点 N5）

三制品均存在时，对以下对齐关系做**语义层**核查（结构层的存在性判定已由 CLI `--ready` 承担，此处不重复；细则见 `references/impact-consistency.md`，评分前 MUST 先 `Read` 该文件）：

1. **proposal Impact ↔ design 架构影响**：Impact 声明的影响模块在架构影响小节有对应描述；模块缺失或描述矛盾 → 不一致
2. **proposal Impact ↔ tasks 承接**：Impact 声明的每个影响模块在 tasks.md 有对应任务（Caller Updates 条目或直接改动该模块的任务）；无任何承接 → 不一致
3. **design 架构影响 ↔ specs 范围**：架构影响声明与 specs 能力范围一致；越出 specs 覆盖范围 → 不一致

**处置**：

- 全部对齐 → 影响范围一致性 **PASS**，D2/D3 评分计入该结论，报告标注各制品对齐状态
- 任一不一致（脱节）→ 计入评分 **FAIL**，逐条列出偏差模块（模块名 + 断裂点：tasks 缺承接 / design 矛盾 / specs 越界），MUST NOT 仅给出百分比
- 语义等价判定：模块措辞不同但指向同一目标时 MAY 计为对齐，MUST 能指出具体对应之处，MUST NOT 笼统放行

---

## 带评分的维度验证（D1-D10）

**清单单一源**：维度编号 D1-D10 与 B1-B7 边界清单由 `verify-checklist.ts` 单一源维护（`VERIFY_DIMENSIONS` / `VERIFY_BOUNDARY_RULES`），本技能 MUST NOT 另写清单副本；以下 Dimension 段落为各维度的评分细则。

### Dimension 1: 需求覆盖

**Check**：`proposal.md`（Why / What Changes / Capabilities）中每个声明的变更项 → `specs/**/*.md` 中对应的需求。

**PASS 条件**：
- 每个决策有匹配的 spec 需求
- 决策特性在 specs 中被完整覆盖

**覆盖率计算**：
```
D1 Score = (matched decisions / total decisions) * 100%
```

**FAIL 示例**：
- "缺失：'使用邮箱验证' 决策无对应 spec 需求"
- "部分覆盖：'OAuth + email' 决策在 specs 中仅覆盖 email"

### Dimension 2: 技术一致性

**Check**：技术选型 → 在 `design.md`（Context / Goals / Decisions）中体现。

**PASS 条件**：
- 所有技术决策都出现在 design 中
- 探索与 design 之间无冲突
- **项目约束承接完整**（就绪门第 6 判定的语义复核）：proposal `## 项目约束` 的每条 C<n> 已映射到 design `## 项目约束落实` 的 DD<n> 与 tasks.md 中存在的任务；代码证据与当前代码一致（漂移以代码为准）；需设计承接的约束未跳过。缺失 / 绕过既有封装 → D2 扣分并在报告中列出（细则 `references/project-grounding.md`）

**覆盖率计算**：
```
D2 Score = (matched tech choices / total tech choices) * 100%
```

**FAIL 示例**：
- "冲突：探索决定使用 'SQLite'，design 指定 'Redis caching'"
- "缺失：探索选择 'email/password auth'，design 未提及认证"

**`design.md` 缺失分支（SKIP 语义）**：design 为可选依赖，缺失时从 `specs` / `proposal` 取替代证据；双无则本维度 SKIP 并排除分母（MUST NOT 按 0 分拉低）。完整判定细则见 `references/conditional-dimensions.md`。

### Dimension 3: 任务完整性

**Check**：`specs/**/*.md` 中每条需求 → `tasks.md` 中至少有一个**规范形态** `Spec Ref` 与其匹配的任务。

**规范引用形态**（与 `artifact-markdown-source` 的 Spec-to-task 追溯契约同一口径，本维度为提案验证侧的唯一真源）：
- `Spec Ref = <capability> / <Requirement>`
- `Scenario Ref = <Scenario>`（场景叶子名：只写 `#### Scenario:` 的名称，由同一任务的 Spec Ref 补全 `capability / Requirement / Scenario` 全路径后匹配）

**上下文缺失与歧义（fail-safe）**：任务无 `Spec Ref` 却写叶子名 `Scenario Ref` → 报「缺少上下文」（`scenario-ref-missing-context`）；任务有 ≥2 条 `Spec Ref` 且场景为叶子名 → 报「歧义」（`ambiguous-scenario-ref`）；两者 MUST 要求写全路径 `<capability> / <Requirement> / <Scenario>`，MUST NOT 猜测归属。

等价写法（**与两行写法等价计分**，覆盖率 MUST NOT 因书写形态下降）：叶子名（经同一任务 Spec Ref 补全）、HTML 注释式 `<!-- Spec Ref: <capability> → Requirement: "<R>" → Scenario: "<S>" -->`、一行同时给出 Spec + Scenario、历史全路径场景名与裸 Requirement / Scenario 名。

**capability-only 不计覆盖**：只写 capability（如 `- Spec Ref：checkout-flow`）的引用 MUST NOT 匹配到任一 Requirement，也不计入覆盖；应报告「缺少 Requirement」诊断，示例：

```
D3 FAIL：'checkout-flow' 缺少 Requirement（期望形态 checkout-flow / <Requirement>），不计入覆盖
```

**PASS 条件**：
- 每条 spec 需求都有规范形态引用它的任务
- 所有场景都被任务覆盖

**覆盖率计算**：
```
D3 Score = (requirements with tasks / total requirements) * 100%
```

**FAIL 示例**：
- "缺失任务：'用户可导出数据' 需求没有实现任务"
- "缺 Requirement：`- Spec Ref：checkout-flow` 只到 capability，无法计入覆盖"

**待实现功能覆盖检查点（并入本维度，不新增维度编号）**：

**确定性优先（BS6）**：链路核查 SHALL 优先消费 Markdown 结构化解析得到的确定性数据 —— `ParsedProposal.whatChanges`（`## What Changes` 列表项）与 `ParsedProposal.capabilities`（能力声明）；仅在解析缺项时退回语义判定。两部分结论冲突时 SHALL 以确定性结论为准并记 WARN 留痕，MUST NOT 由语义判定覆盖确定性结论。

在既有「需求 → 任务」覆盖核查之上，对 `proposal.md` What Changes 的每个声明项执行**链路核查**（What Changes 变更项 → `specs/**/*.md` 对应 Requirement → `tasks.md` 承接任务）：

- **链路完整**：声明项在 specs 有对应 Requirement 且 tasks 有带规范形态 `Spec Ref` 的承接任务 → 报告标注「待实现功能覆盖：链路完整（What Changes → <capability>/<Requirement> → <task id>）」，该声明项计入 D3 已覆盖
- **缺口可定位**：声明项断链（specs 缺 Requirement，或 tasks 无承接任务）→ 在 D3 报告中逐条列出缺口链路，指明断在 specs 级还是 tasks 级，覆盖率下降并计入 FAIL 输出，MUST NOT 仅给出百分比

检查点为 D3 内部的增量核查步骤（报告仍按 D3 口径输出覆盖率），MUST NOT 触碰总分公式与维度编号。

### Dimension 4: 边界覆盖

**Check**：边界问题 / 边缘场景 → 由 `specs/**/*.md` 中的 `#### Scenario:` 块处理。

**PASS 条件**：
- 每个问题都有 spec 场景覆盖
- 探索中的错误条件在 specs 中被覆盖

**覆盖率计算**：
```
D4 Score = (addressed questions / total questions) * 100%
```

**FAIL 示例**：
- "未处理：'email 验证失败时会怎样？' 没有对应 spec 场景"

### Dimension 5: 待办消解

**Check**：探索 Pending 段中的条目 → 在提案前消解。

**PASS 条件**：
- Pending 段为空，或全部条目都有已确认的答案
- 答案体现在 Decisions 段

**覆盖率计算**：
```
D5 Score = (resolved items / total pending items) * 100%
If pending section empty: D5 Score = 100%
```

> **D6-D10 条件维度下沉**：完整细则见 `references/conditional-dimensions.md`；评分前 MUST 先 `Read` 该文件。

## 总分计算

```
Core D1-D5 Score = (D1 + D2 + D3 + D4 + D5) / 5
Interaction D6-D10 Score = average of triggered dimensions only
Non-triggered dimensions excluded from calculation

Overall Score = (D1 + D2 + D3 + D4 + D5 + sum(triggered D6-D10)) / (5 + triggered_count)

Threshold interpretation (unified 90% — the previous 70%/90% dual-band is removed):
- ≥90%: High quality, ready for implementation (PASS — auto-trigger inline deep review per "Pass Handling")
- <90%: Needs revision before implementation (FAIL — auto-fix and re-run; no skip-to-apply path)
```

**WARNING 与 FAIL 的区别**：
- **WARNING**：存量变更缺少交互细节分节 → 不计入评分、不阻断 apply
- **FAIL**：新变更的交互细节分节不完整 → 计入评分并阻断 apply

---

<!-- CMD:SKIP -->
## 评分报告输出

```
## Verification Report

**Change**: <change-name>
**Change Type**: Full-Stack (auto-detected)
**Tech Stack**: TypeScript (detected)

| Dimension | Coverage | Status | Issues |
|-----------|----------|--------|--------|
| D1: Requirements | 85% | PASS | 0 |
| D2: Technical | 90% | PASS | 0 |
| D3: Tasks | 100% | PASS | 0 |
| D4: Boundaries | 70% | FAIL | 2 |
| D5: Pending | 100% | PASS | 0 |

**Core Score (D1-D5)**: 89% (Good quality)

### Interaction Detail Verification (Auto-triggered)

| Dimension | Coverage | Status | Issues |
|-----------|----------|--------|--------|
| D6: Interaction Detail | 75% | PASS | 0 |
| D7: API Contract | 80% | PASS | 0 |
| D8: Database Mapping | N/A | SKIP | — |
| D9: Business Steps | 100% | PASS | 0 |

**Overall Score (with triggered D6-D10)**: 87% (Good quality)

### D4 Details (FAIL)
- Missing: "Email verification timeout" scenario
- Missing: "Network failure handling" scenario

### Legacy Warnings (not blocking)
- (none)
```

### 带存量告警的报告

```
## Verification Report

**Change**: legacy-change
**Change Type**: Full-Stack (auto-detected)

| Dimension | Coverage | Status |
|-----------|----------|--------|
| D1-D5 (Core) | ... | ... |
| D6: Interaction Detail | — | WARNING |
| D7: API Contract | — | WARNING |

### Legacy Warnings (not blocking apply)
- ⚠ D6 WARNING: 交互细节矩阵缺失。建议补充以提升实现质量。
- ⚠ D7 WARNING: API 交互契约缺失。建议补充端点定义。
```
<!-- /CMD:SKIP -->

---

## PASS 处理：内联只读深度复查

当所有维度 PASS（≥统一阈值 90%）时：

> "验证通过！总分：XX%"
> "自动运行内联只读深度复查……"

评分 PASS 后，对提案执行一次内联只读深度复查（不依赖专门的技能名）。深度复查自动运行（无 [Yes/No] 提示）。用户 MAY 中断以跳过；否则照常运行。

### 内联深度复查步骤

内联运行额外的只读检查（不调用技能）：
- 代码库探索（调用链、数据流）
- 多维完整性（8 个维度）
- 实现合规性（技术栈、架构、命名）
- 特殊功能场景（导出/导入、并发）
- 页面设计细节（JSP 结构、表单元素）
- 逻辑实现（业务规则、数据一致性）
- 项目约束落实复核（C 表 → DD → 任务 → 代码锚点；既有封装是否被遵循）
- 带 P0/P1/P2 建议的量化评分

---

## FAIL 处理：带选项的自动修复循环

当任一维度 FAIL 时：

### Step 1: 自动修复并重新评分

AI 自动生成具体修复建议、应用，然后重新运行验证：

```
## Suggested Fixes for D4

1. Add scenario to specs/auth/spec.md:
   #### Scenario: Email verification timeout
   - WHEN verification takes longer than 30 seconds
   - THEN system shows retry option

2. Add scenario to specs/auth/spec.md:
   #### Scenario: Network failure handling
   - WHEN network connection lost during auth
   - THEN system queues request for retry
```

修复应用后重新运行验证。若仍 FAIL，进入 Step 2。

### Step 2: 选项（自动修复后仍 FAIL 时）

```
## Verification Failed (after auto-fix)

**Overall Score**: XX% (still below threshold)

### Options (no skip-to-apply path):
[1] 手动编辑 - Fix artifacts yourself
[2] 返回探索 - Return to exploration, add missing decisions
[3] 查看差异 - View diff between artifacts and exploration
```

---

<!-- CMD:SKIP -->
## 验证输出

```
## Verification Report

**Change**: <change-name>

### Scores

| Dimension | Coverage | Status |
|-----------|----------|--------|
| D1: Requirement Coverage | XX% | PASS/FAIL |
| D2: Technical Consistency | XX% | PASS/FAIL |
| D3: Task Completeness | XX% | PASS/FAIL |
| D4: Boundary Coverage | XX% | PASS/FAIL |
| D5: Pending Resolution | XX% | PASS/FAIL |

**Overall Score**: XX%

### Threshold (unified 90%)
- ≥90%: High quality ✓ (PASS — auto-run inline deep review)
- <90%: Needs revision ✗ (FAIL — auto-fix and re-run)

---

**Result**: ALL PASS ✓ / FAILED [X]

[If passed]: Auto-run inline read-only deep review
[If failed]: Auto-fix → re-score → if still FAIL, present options [1-3]
```

---

## 调用

```bash
# Resolve change name
iagent spec status --json

# Read config for tech stack detection (use Read tool on .iagent/config.yaml + .iagent/scan-baseline.json)

# If user specified change:
iagent spec status --change "<name>" --json
```

使用 status 的 `changeRoot` / `artifactPaths`（`artifactPaths.<id>.existingOutputPaths`）在变更目录中定位 `exploration.md` 与各制品，MUST NOT 自行拼接或猜测路径。
先读取结构化证据：`<change-dir>/proposal.md`、`design.md`、`specs/**/*.md` 与 `tasks.md`；缺失时降级为存量 JSON 并记 WARN。
<!-- /CMD:SKIP -->

## 阶段收尾自评（教训沉淀）

**教训**（细则 `Read references/lessons-protocol.md`）：触发信号 评分曾 FAIL 的维度经修复后转为 PASS（记录「判据不一致 / 证据缺失」类反复失分原因）；有教训则一次 `iagent lessons add`，无则直通。失败只 WARN，不阻断。

---

## Guardrails

- **量化评分**：每个维度都有覆盖率百分比
- **技术栈检测**：读取 `.iagent/scan-baseline.json` + `.iagent/config.yaml`（与 `resolveReviewStacks()` 同一映射）
- **内联深度复查**：通过后内联运行只读深度检查（不使用专门技能）
- **自动修复循环**：FAIL 时自动生成并应用修复、重新评分；若仍 FAIL，提供 [手动编辑]/[返回探索]/[查看差异]
- **Markdown-first 证据**：读取 proposal.md / design.md / specs/**/*.md / tasks.md；Markdown 缺失时降级为存量 JSON 只读读取并记 WARN（非阻断）
- **无探索文件**：无法验证，报告并退出
- **跨平台**：文件路径使用 `path.join()`
