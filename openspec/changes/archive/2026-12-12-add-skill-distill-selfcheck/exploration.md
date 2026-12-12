# 探索：技能蒸馏的生成后自校验

## Background

用户诉求（原文）：再次检查蒸馏技能逻辑，补充生成后自校验能力，验证生成结果与项目实际是否符合，并对验证存在问题情况修复，校验增加阈值，如果验证低于阈值，自动进行下一轮修复。

**动因（实测证据）**：上一轮在 knowledge-hub 实跑维度蒸馏，8 份产物结构全绿（8/8 `ok`），但人工逐条比对出 12+ 处事实错误，现有校验器一个都没抓到：

| 产物声称 | 代码实际 | 当时判定 |
|---|---|---|
| services「17 个文件」 | 20 个 | ok |
| `retrieval.py:45-700` | 文件仅 689 行 | ok（后已修） |
| `kind` 由「DB CHECK + Literal 双重限制」 | 无任何约束，仅 `text default 'note'` | ok |
| 中间件执行序 `Auth→CORS→Audit` | `add_middleware` 是前插，实际 `Audit→CORS→Auth` | ok |
| 「本副本无 `.git`，无法给出提交热点」 | 原项目有 git，热点数据可得 | ok |

结论：当前「完整」只证明**结构齐全**，不证明**内容对**。C3「每条规则必须带证据锚点」在代码里只有「有没有写 `文件:行`」的正则，没有核验该锚点指向的内容是否支持该结论。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | **否** | — | 本仓库无 `.iagent/` 目录（不经 `iagent init` 管理自身） |
| `CLAUDE.md` | always | 否 | — | — |
| `AGENTS.md` | always | 是（412 行） | 已读 | 修改守则 1：改模板后必须 `pnpm build && pnpm generate:skills`；守则 2：改命令需同步 `allowedTools`；`test/skills-parity.test.ts` 守护快照一致 |
| `.iagent/rules/spec.md` | phase | 否（`fallback=true`） | — | 无 spec 类型规则文件，回退常驻基线（MUST NOT 回退为全量） |

## 项目技能基线

`iagent skills --json --phase design` 返回 `{"groups": []}` —— **无技能配置**，无设计约束来源。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 再次检查蒸馏技能逻辑，补充生成后自校验能力，验证生成结果与项目实际是否符合，并对验证存在问题情况修复，校验增加阈值，如果验证低于阈值，自动进行下一轮修复

**确认后的提示词基线**:（经 1.1.2 提示词校验门，用户已确认）

为维度技能蒸馏补充**生成后确定性自校验**：把「产物与项目实际是否吻合」拆成可确定性核验的检查项，给每份维度技能算分；统一阈值 **90%**（对齐 `verify-checklist.ts` 的 `VERIFY_THRESHOLD`）；低于阈值时自动进入下一轮修复（重蒸馏失败维度并回传具体缺陷），最多 **3 轮**；每轮结论落盘。

**用户已确认的四个决策**（AskUserQuestion）：

| 维度 | 结论 |
|---|---|
| 核验范围 | 四项全要：① 计数声明核对 ② 锚点内容（非仅行号）③ 覆盖矩阵一致性 ④ 负向断言反向核实 |
| 阈值 | **90%**（对齐既有 `VERIFY_THRESHOLD`，全项目统一口径） |
| 归属 | **代码算分 + 模板驱动修复**：评分/阈值/缺陷清单在 `src/core`，模板只读分数与缺陷单并驱动重蒸馏 |

## 功能流程图

```mermaid
flowchart TD
    N1[N1 读取技能产物与项目根] --> N2[N2 结构层校验<br/>现有 9 项布尔判定]
    N2 --> N3[N3 计数声明核对<br/>抽取 N 个/张/条 + 作用域 → 实际计数]
    N3 --> N4[N4 锚点内容核对<br/>取锚点行列内容 → 关键词重叠判定]
    N4 --> N5[N5 覆盖矩阵一致性<br/>expected vs 磁盘 dimension]
    N5 --> N6[N6 负向断言反向核实<br/>MUST NOT 假定 X → 依赖/grep 核实]
    N6 --> N7{ N7 汇总评分<br/>得分 ≥ 90% ? }
    N7 -->|是| N8[N8 标记 pass 并报告]
    N7 -->|否| N9{ N9 轮次 < 3 ? }
    N9 -->|是| N10[N10 产出缺陷清单<br/>逐维度 + 逐项证据]
    N10 --> N11[N11 重蒸馏失败维度<br/>仅失败维度，非全量]
    N11 --> N2
    N9 -->|否| N12[N12 停止并报告<br/>保留最佳一轮产物]
    N8 --> N13[N13 落盘评分报告]
    N12 --> N13
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 读取技能产物与项目根 | 恒触发 | `src/core/project-skills.ts:collectProjectSkills`；`describeSkill` | 产物不存在 → 跳过该维度并记 missing |
| N2 | 结构层校验（现有 9 项） | 恒触发 | `src/core/project-skills.ts:validateProjectSkill`（`status` / `missingSections` / `placeholders` / `ruleLinesWithoutEvidence` / `uncoveredFocusPoints` / `lines` / `nameMismatch` / `unresolvableAnchors` / `outOfRangeAnchors`） | 无 → 恒有结果 |
| N3 | 计数声明核对 | 正文含「N 个/张/条/处 + 名词」且能定位作用域 | `[新建]` `src/core/skill-score.ts:checkCountClaims` | 无法定位作用域 → 该条记 `skipped`（不扣分，记 skipped 计数） |
| N4 | 锚点内容核对 | 规则行含 `` `文件:行` `` | `[新建]` `src/core/skill-score.ts:checkAnchorContent`；复用 `auditAnchors` | 锚点无法解析 → 已由 N2 判 FAIL |
| N5 | 覆盖矩阵一致性 | 有 `dimension` 技能的产物集合 | `src/core/project-skills.ts:collectProjectSkills`（`coverage` 字段） | projectType unknown → 跳过并记 WARN |
| N6 | 负向断言反向核实 | 正文含「MUST NOT 假定 X」 | `[新建]` `src/core/skill-score.ts:checkNegativeAssertions` | X 无确定性判据 → 记 `skipped` |
| N7 | 汇总评分 + 阈值判定 | 恒触发 | `[新建]` `src/core/skill-score.ts:scoreSkill` | — |
| N8 | 标记 pass | 得分 ≥ 90 | 同上 | — |
| N9 | 轮次判定 | 得分 < 90 | `[新建]` 模板协议（`SKILL_DISTILL_SELFCHECK_LOOP`） | 达上限 → N12 |
| N10 | 产出缺陷清单 | 得分 < 90 | `[新建]` `scoreSkill` 返回的 `defects[]` | — |
| N11 | 重蒸馏失败维度 | 有 defects | 模板协议（复用 `SKILL_DISTILL_CHECKLIST_C1_C6` 的修复语义） | 重蒸馏失败 → 记 `failed` 并保留原产物 |
| N12 | 停止并报告 | 轮次达上限 | 模板协议 | — |
| N13 | 落盘评分报告 | 恒触发（末步） | `[新建]` `writeScoreReport` | 写失败 → WARN 不阻断 |

## 需求发散

| 维度 | 内容 |
| :--- | :--- |
| 直接影响 | `src/core/project-skills.ts`（`SkillValidation` 扩展 score/defects）；`src/commands/skills.ts`（新增 `--score` 选项）；`src/core/templates/skill-distill.ts`（新增自校验 + 修复循环协议常量） |
| 间接影响 | `src/core/templates/workflows/project-init.ts` / `frontend-skill-gen.ts` / `backend-skill-gen.ts` 三个消费方须插值新常量；`skills/` 静态快照须经 `pnpm generate:skills` 重生成（`test/skills-parity.test.ts` 守护） |
| 契约影响 | `iagent skills --json` 输出新增 `score` 字段（增量，不破坏既有消费方）；`SkillValidation` 接口扩展（存量字段不动）。**无向后兼容破坏** |
| 同类场景 | 与 `verify-checklist.ts` 的 D1-D10 评分同型（阈值 90、证据锚点、缺陷修复循环），MUST 复用同一阈值常量语义而非另立数值；`[推断]` 可考虑后续抽公共评分内核，本次不合并（范围控制） |
| 非功能影响 | 评分需遍历项目文件计数与 grep（大库有耗时），MUST 复用 `BUILTIN_IGNORED_DIR_NAMES` 排除依赖目录；实测 `.venv` 内含 tenacity/backoff 会造成负向断言误判（见下） |

## Questions

**Q1（已答）**：四项核验都要吗？→ 全要。

**Q2（已答）**：阈值？→ 90%，对齐 `VERIFY_THRESHOLD`。

**Q3（已答）**：算分归属？→ 代码算分，模板驱动修复。

**Q4（本轮实测发现，需在设计阶段定口径）**：负向断言的确定性判据边界。
实测：`grep -rn "tenacity" apps` 在 knowledge-hub 命中 `apps/codegraph/.venv/Lib/site-packages/filelock/_api.py`，但排除 `.venv` / `site-packages` / `__pycache__` 后为空 —— 断言「无重试框架」成立。
→ 口径：负向核实 MUST 排除依赖目录（复用 `BUILTIN_IGNORED_DIR_NAMES` 的同一清单 + `.venv` / `site-packages`），否则每条负向断言都会误判为 FAIL。

**Q5（本轮实测发现）**：锚点内容核对的匹配策略。
实测 `page.tsx:15` 规则写 `UNCATEGORIZED = "__none__"` 但实际第 15 行是 `const PAGE_SIZE = 50;`（真实值在第 14 行）→ 关键词 `UNCATEGORIZED` 与实际行内容不重叠，能正确抓出。
反面：`retrieval.py:588` 的 `weights` 关键词与实际行 `weights: dict[str, float] = {...}` 重叠 → 通过。
→ 口径：取规则行内的**标识符类 token**（`` ` `` 包裹的、英文标识符、`SCREAMING_CASE`、`snake_case`）与锚点行列内容做包含判定；中文描述不参与（中文摘要与代码天然不重叠）。至少 1 个标识符命中即通过。

## 术语表

| 术语 | 定义 | 避免使用 |
|---|---|---|
| 生成后自校验 | 技能产物写入磁盘后，对其内容与项目实际吻合度做确定性核验（区别于写入前的 C1-C6 结构自检） | 事后验证、二次校验 |
| 评分阈值 | 维度技能自校验的通过分数线（90%，与提案验证同一口径） | 及格线 |
| 修复轮次 | 评分低于阈值后重蒸馏失败维度的循环次数上限（3） | 重试次数 |
| 计数声明 | 产物正文中「N 个/张/条/处 + 名词」形式的数量断言 | 数量描述 |

## 架构决策

无 ADR（本次在既有 `project-skill-distillation` 能力内扩展，不引入新的架构方向性决策；阈值沿用既有先例）。

## 边界场景

- [ ] 产物无 `dimension`（存量侧别技能）→ 不施加维度评分，归 `legacy`
- [ ] 项目类型 `unknown` → 覆盖矩阵一致性项跳过并记 WARN，其余项照常
- [ ] 计数声明无法定位作用域 → 记 `skipped`，不进分母（避免惩罚无法确定性核验的项）
- [ ] 负向断言找不到确定性判据 → 记 `skipped`，不进分母
- [ ] 全部检查项都 `skipped` → 评分为「无法评估」，MUST NOT 报 100%
- [ ] 第 3 轮仍低于阈值 → 停止循环，保留得分最高的一轮产物并报告
- [ ] `.venv` / `node_modules` 内有同名符号 → 必须排除，否则负向断言全部误判

## Decision Process

### Decision: 评分粒度

**Options Considered**:
- Option A: 每份维度技能单独评分（0-100），逐份判定是否进修复轮
- Option B: 全部产物汇总一个总分

**Pros/Cons**:
- Option A: 精准定位失败维度，修复面最小（只重蒸馏失败的那几份）；缺点是需要逐份报告
- Option B: 简单；缺点是 1 份坏会让 8 份全部重蒸馏，浪费且引入新错误

**Chosen**: Option A
**Rationale**: 与「单维度失败隔离」（project-init 第 11 步既有语义）一致；重蒸馏全量会破坏已正确的产物。

### Decision: 检查项的计分权重

**Options Considered**:
- Option A: 所有检查项等权，分数 = 通过项 / 参与项
- Option B: 结构项与内容项分别加权

**Pros/Cons**:
- Option A: 简单可解释，与 `verify-checklist` 的等权公式同型
- Option B: 更贴合重要性；但权重取值无客观依据，会变成新的猜测点

**Chosen**: Option A
**Rationale**: 沿用 `VERIFY_SCORE_FORMULA` 的等权口径，不引入无依据的权重。

## Decisions

- **D1 核验范围**：四项全要 —— 计数声明核对、锚点内容核对、覆盖矩阵一致性、负向断言反向核实。source: 用户确认（Q1）
- **D2 阈值**：90%，复用 `VERIFY_THRESHOLD` 的数值语义（MUST NOT 另立第二个数字）。source: 用户确认（Q2）
- **D3 归属**：评分、阈值判定、缺陷清单生成全部在 `src/core` 的确定性代码；模板只消费分数与缺陷单驱动重蒸馏。source: 用户确认（Q3）
- **D4 评分粒度**：每份维度技能单独评分，只重蒸馏低于阈值的那些（单维度失败隔离）。source: 决策表
- **D5 计分公式**：等权，`score = 通过项数 / 参与项数 × 100`；`skipped` 项不进分母。source: 决策表
- **D6 依赖目录排除**：计数与负向断言核实 MUST 排除 `.venv` / `site-packages` / `__pycache__` / `node_modules` 等（复用 `BUILTIN_IGNORED_DIR_NAMES`）。实测依据见 Q4。source: Q4
- **D7 锚点内容匹配**：用规则行内的标识符 token 与锚点行列内容做包含判定，中文不参与；至少 1 个命中即通过。依据见 Q5。source: Q5
- **D8 循环上限**：3 轮（与 `iagent-spec-verify` 的 FAIL 修复循环同口径）。source: 提示词基线
- **D9 无法确定性核验的项**：记 `skipped` 不进分母，MUST NOT 因无法核验就判 FAIL（避免误伤）。source: 边界场景

## 硬约束

- 阈值 MUST 为 90，且与 `verify-checklist.ts` 的 `VERIFY_THRESHOLD` 保持同一数值 — source: D2
- 修复循环 MUST NOT 重蒸馏得分已达标（≥90）的维度 — source: D4
- 负向断言核实 MUST 排除依赖目录，否则断言恒被判 FAIL — source: D6
- 全部检查项 `skipped` 时 MUST NOT 报 100%，须报「无法评估」 — source: D9
- 评分 MUST 在代码中确定性实现，MUST NOT 由 AI 判分 — source: D3

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---|---|---|---|
| 2026-12-12 | expand | 从「补一道自校验」扩为四项确定性核验 + 评分 + 修复循环 | 用户确认四项全要（Q1） |

## Pending

### For Phase 2 Impact Analysis
- `src/core/project-skills.ts`（`validateProjectSkill` / `SkillValidation` / `collectProjectSkills`）- Priority: HIGH
- `src/commands/skills.ts`（`buildSkillsCommand` 新增 `--score`）- Priority: HIGH
- `src/core/templates/skill-distill.ts`（新增自校验与修复循环协议常量）- Priority: HIGH
- `src/core/templates/workflows/project-init.ts` / `frontend-skill-gen.ts` / `backend-skill-gen.ts`（插值新常量）- Priority: HIGH
- `src/core/templates/verify-checklist.ts`（`VERIFY_THRESHOLD` 复用来源）- Priority: MEDIUM
- `src/core/scan-ignore.ts`（`BUILTIN_IGNORED_DIR_NAMES` 复用来源）- Priority: MEDIUM
- `src/core/skill-coverage.ts`（`reviewCoverage` 的 expected/legacy 供覆盖矩阵一致性消费）- Priority: MEDIUM
- `test/project-skills.test.ts` / `test/skills-command.test.ts` / `test/skills-parity.test.ts` - Priority: HIGH

### Security Concerns
- 计数/负向核实要 grep 项目文件，MUST NOT 读取或输出任何凭据取值（沿用现有安全边界 `SKILL_DISTILL_SECURITY_BAN`）

### Business Validation
- 评分能否真实抓出上一轮那 12+ 处错误？设计阶段须用 knowledge-hub 的真实产物做验收基准。

### Unresolved Decisions
- 无
