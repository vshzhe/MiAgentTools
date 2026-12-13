## Background

用户诉求（原文）：检查项目生成 SKILL 文件的 20000 字符限制规则，是否可以进行放宽，放宽到多少更合适。

已知背景：`test/skill-size-budget.test.ts` 对主 `SKILL.md` 施加**双重预算** —— 行数 ≤ 500 且字符数 ≤ 20000；本项目刚在上一变更（`project-init-skill-consistency`）中因 20027 > 20000 被迫压缩正文 49 字符才通过。用户因此质疑该阈值是否过紧。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TS + Node CLI；单一真源清单；维度覆盖 |
| `AGENTS.md` | always | 是 | 已读 | 技能主 SKILL.md 渐进披露：行数 ≤ 500（`test/skill-size-budget.test.ts` 守护）；模板改动须 `pnpm build && pnpm generate:skills` |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 Markdown；就绪门五判定；终检顺序 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测；设计先行；单一真源 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest；防漂移测试改产物不改测试 |
| `CLAUDE.md` | always | 否 | — | 不存在（合法终态） |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读 | ok | 单一真源、状态机 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读 | ok | 命令层薄内核层厚 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok | 契约增量字段 |
| `.iagent/skills/integration.md` | integration | 是 | 已读 | ok | 子进程唯一落点 |
| `.iagent/skills/testing.md` | testing | 是 | 已读 | ok | 防漂移测试改产物不改测试 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读 | ok | 快照生成 |

覆盖：`projectType=cli-tool`｜expected 6｜missing 0｜notApplicable 1（frontend）｜legacy 0。

## 提示词基线 (Prompt Baseline)

**原始提示词**：检查项目生成 SKILL 文件 20000 字限制规则，是否可以进行放宽，放宽到多少更合适。

**提示词校验结论**：Goal（评估 + 给出建议值）✅、Object（20000 字符预算）✅、Scope（本项目技能生成链）⚠️（未说明是否同时动 500 行预算）、Ambiguity ⚠️（"放宽到多少"是要建议还是要落地实施）。判定为**软不明确**：两项歧义均可由 grill 批量 1 收敛，不单独设停点。

**确认后的提示词基线**：把主 `SKILL.md` 的字符预算由 20,000 放宽至 24,000（+20%），500 行预算保持不变；同步规格、`AGENTS.md`、测试常量，并补「不得以新增内容填满预算」的约束；本次落地实施。

### L4 一致性检查（自动直通）

- D1（24,000）与 D3（病态密度门槛 48 字符/行）自洽：24,000 ÷ 500 = 48，两个数字是同一决策的两面。
- D1 与 D5 无冲突：放宽的是上限，D5 约束的是动机。
- D2（不动行预算）与既有 `iagent-spec-explore ≤250 行` 逐技能预算无冲突（后者更紧，本就独立于 500）。
- 与既有规格「字符预算测量口径固定」无冲突：本次只改数值，不改口径。
- 与 `docs/openspec-2.3-optimization-plan.md` 的历史实测记录（「23 个技能主文件全部在双预算内」）无冲突：放宽后仍全部在内，结论依然成立。

## 功能流程图

```mermaid
flowchart TD
  N1[N1 生成 SKILL.md] --> N2[N2 度量 lines 与 chars]
  N2 --> N3{lines > 500}
  N3 -->|是| N4[N4 失败：下沉 references 或删重复正文]
  N3 -->|否| N5{chars > 24000}
  N5 -->|是| N4
  N5 -->|否| N6[N6 通过]
  N4 --> N7[改模板或 references]
  N7 --> N1
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 由模板生成主 `SKILL.md` 全文（含 frontmatter） | `pnpm generate:skills` / `iagent init` / `iagent update` | `src/core/command-generation/generator.ts:79` | 生成失败 → 保留旧快照 |
| N2 | 度量行数（`split('\n').length`）与字符数（`fileContent.length`） | `pnpm test` | `test/skill-size-budget.test.ts:21`、`test/skill-size-budget.test.ts:32` | — |
| N3 | 判定行数是否超 500 | 每次跑尺寸预算测试 | `test/skill-size-budget.test.ts:15` | 超限 → N4 |
| N5 | 判定字符数是否超 24,000（本次由 20,000 调整） | 每次跑尺寸预算测试 | `test/skill-size-budget.test.ts:16` | 超限 → N4 |
| N4 | 收敛：参考性内容下沉 `references/`，或删除与子技能重复的正文 | N3 或 N5 为真 | `openspec/specs/template-generation/spec.md:73`（Requirement: SKILL.md 渐进披露与尺寸预算） | 无法收敛 → 保留失败状态并报告 |
| N6 | 通过：主文件在双预算内 | 两个判定均否 | 同上 | — |
| N7 | 改模板正文或 references 声明 | 执行收敛时 | `src/core/templates/workflows/*.ts` | 改后须 `pnpm build && pnpm generate:skills` |

> 本次变更只改 N5 的阈值常量（20,000 → 24,000）与其规格/文档表述；N1–N4、N6–N7 行为不变。

## Analysis

### 事实取证（只读）

**1. 该 20000 是本项目自设的软预算，不是 Anthropic 硬限制**

- 引入提交：`c3c4bff`（`refactor(skills): 收敛技能体积并中立化宿主工具词`，提案 `improve-skill-token-and-host-parity`）
- 决策记录（该变更 design.md 的 `DD1: 双重体积预算（500 行 + 20,000 字符）`）：
  > 选择：在既有 500 行预算之外新增 20,000 字符预算（`fileContent.length`，含 frontmatter），两者并行、取更严格者。
  > 理由：中文长段落使行数与 token 脱钩；字符预算是 token 的稳定代理，能覆盖当前 5 个超限技能；实现只在测试侧增加断言，成本低。
  > 备选：仅保留 500 行（无法阻止 token 回归）；按字节预算（UTF-8 中文 3 字节，跨语言不稳定）；按实际 tokenizer（引入依赖且随模型变化）。
- 更早的 500 行预算来自 `improve-skill-progressive-disclosure`（2026-10-16）的 `D1: 预算量纲与阈值——500 行`，理由「贴近 Agent Skills 实践（~500 行上限）」。
- 结论：500 行 = 对齐生态惯例；20000 字符 = 本项目为中文内容补的二级护栏，**无外部标准背书**。

**2. 20000 已成为实际绑定约束**

实测（23 个技能快照，`skills/*/SKILL.md`，`string.length` 含 frontmatter）：

| 技能 | 行数 | 字符数 | 占 20000 |
| :--- | ---: | ---: | ---: |
| `iagent-debug` | 372 | 19999 | **100.0%** |
| `iagent-spec-apply` | 343 | 19993 | **100.0%** |
| `iagent-project-init` | 369 | 19978 | **99.9%** |
| `iagent-spec-propose` | 365 | 19669 | 98.3% |
| `iagent-workflow` | 352 | 19169 | 95.8% |
| `iagent-spec-bulk-archive` | 441 | 18706 | 93.5% |
| `iagent-spec-archive` | 429 | 18328 | 91.6% |
| 其余 16 个 | ≤264 | ≤17124 | ≤85.6% |

- 行数侧：全部 ≤498（最大 `iagent-spec-verify-proposal` 498/500），**行预算从未被真正触发**。
- 字符侧：7 个技能 ≥91%，3 个恰好卡在 100%。**字符预算才是绑定约束**。

**3. 两个预算的量纲关系**

全量统计：平均 **43.6 字符/行**（中位区间 26.7–69.1）。按此比例，500 行 ≈ 21,782 字符。

即：**字符预算比行预算提前约 9% 生效**。对中文字符密度高的技能（`iagent-spec-update` 69.1、`iagent-migration` 66.1、`iagent-auto-workflow` 64.9 字符/行），字符预算会提前约 40% 触顶。

**4. 触顶后的实际行为是"压缩"而非"下沉"**

上一变更实证：`iagent-project-init` 从 20027 压到 19978（删减 49 字符），压缩的是措辞（"逐条，非整段替换"→"逐条"），不是把内容移入 `references/`。这说明当前阈值下，**边际新增内容更倾向于被挤掉，而不是被正确下沉**。

**5. 触顶的 token 成本量级**

按 CJK 占比粗估（CJK 1 token/字、ASCII 4 字符/token）：
- `iagent-debug` 39% CJK → ≈11.7k tokens
- `iagent-spec-apply` 31% CJK → ≈10.4k tokens
- `iagent-project-init` 36% CJK → ≈11.4k tokens

对照：现代上下文窗口 200k。单个技能触发占 5–6% 上下文，属可接受量级；但 7 个技能都接近该量级，若同时加载（编排链）会显著叠加。

**6. 20000 在规格中的形态**

`openspec/specs/template-generation/spec.md` 的 `SKILL.md 渐进披露与尺寸预算` 要求：
> 1. 行数 MUST ≤ 500 行；2. 生成后 `SKILL.md` 全文字符数 MUST ≤ 20,000 字符。两个预算并行生效，以更严格者为准。

并有「字符预算测量口径固定」场景锁定 `string.length`（禁止换成字节数）。

**7. 无运行时强制**

`iagent validate` 不检查尺寸；只有 `test/skill-size-budget.test.ts` 一个断言点。放行与否完全由 CI/测试决定，误报成本低。

## Codebase Findings

### Discovered Files
- `test/skill-size-budget.test.ts`: `BUDGET = 500` / `BUDGET_CHARS = 20000` 两个常量 + 断言
- `openspec/specs/template-generation/spec.md`: 「SKILL.md 渐进披露与尺寸预算」要求 + 3 个 Scenario
- `src/core/command-generation/generator.ts:79`: `generateSkillContent` —— 尺寸度量口径的实际来源
- `openspec/changes/archive/2026-11-15-improve-skill-token-and-host-parity/design.md`: DD1 决策原文
- `openspec/changes/archive/2026-10-16-improve-skill-progressive-disclosure/design.md`: D1（500 行）
- `AGENTS.md`: 「技能主 `SKILL.md` 渐进披露：行数 ≤ 500」—— 只提行数，**未提字符预算**

### Identified Symbols
- `BUDGET_CHARS` (`test/skill-size-budget.test.ts:16`): 唯一常量落点
- `generateSkillContent` (`src/core/command-generation/generator.ts:79`): `fileContent.length` 的产生处

### Pattern Matches
- 「预算 + 回归锁」模式：`p1(progressive-disclosure)` 定 500 行 → `c3c4bff` 加 20000 字符，均以测试为唯一执行点。

## Questions

（grill 答复累积于此）

## 术语表 (NEW)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 行预算 | 主 `SKILL.md` 行数 ≤ 500，对齐 Agent Skills 生态惯例 | 500 行限制（口语） |
| 字符预算 | 生成后全文 `string.length` ≤ N，本项目为中文密度补的 token 代理 | 字数限制（"字"与 `string.length` 不等价） |
| 绑定约束 | 两个预算中**先**被触发的那个；当前为字符预算 | 主约束（易与"主预算"混淆） |

## 架构决策 (NEW)

无 ADR（尚未确认是否触及不可逆决策）。

## 边界场景 (NEW)

- B-1：中文字符密集技能（69 字符/行）在 500 行内即触 20000
- B-2：ASCII 密集技能（26.7 字符/行）500 行仅 13,350 字符，字符预算形同虚设
- B-3：某技能因新增一段控制流而必须超预算 —— 是压缩还是下沉？
- B-4：放宽后既有 7 个高占用技能是否立即膨胀（惯性填充）
- B-5：`AGENTS.md` 只写 500 行、规格写双预算 —— 文档与规格不一致

## Decisions

- **D1 字符预算取值：24,000 字符（+20%）**。理由：当前 20,000 与 500 行在中位密度下等效值（约 21.4k）几乎重合，已退化为第二道行预算（上一变更被迫压缩 49 字符为证）；24,000 使其恢复「中文密度护栏」的原始定位，同时清掉 3 个卡 100% 的技能并留约 4k 余量。否决 28,000/30,000（等价于关闭该预算，失去密度控制意图）；否决「取消改按 token 计」（须引入分词器依赖且随模型变化，与既有 DD1 备选否决理由一致）。
- **D2 500 行预算保持不变**。行预算是渐进披露的内容量控制，与字符密度控制正交；本次问题不在行预算。
- **D3 不放宽「500 行等效密度」上限之外的病态密度**：24,000 下，仅当某技能字符/行 > 48 时字符预算先于行预算触发 —— 这正是中文密度护栏要拦的对象。
- **D4 文档一致性补齐**：`AGENTS.md` 的技能尺寸条目当前只写「行数 ≤ 500」，须补「且字符数 ≤ 24,000（`test/skill-size-budget.test.ts` 守护）」，与规格双预算口径一致。
- **D5 防惯性膨胀**：放宽 MUST NOT 被用作填充新内容的理由；规格补一条「放宽后 MUST NOT 以新增内容填满预算」，并保留逐技能更紧预算（如 `iagent-spec-explore ≤250 行`）。
- **D6 单一常量落点**：阈值只在 `test/skill-size-budget.test.ts` 的 `BUDGET_CHARS` 定义一次；规格只写数值语义，不另立第二份可执行真源。

## 硬约束 (NEW)

- 字符预算 SHALL 为 24,000，且只在 `test/skill-size-budget.test.ts` 的 `BUDGET_CHARS` 定义一次 — source: D1 / D6
- 行预算 SHALL 保持 500 不变 — source: D2
- 字符预算测量口径 SHALL 保持 `fileContent.length`（含 frontmatter），MUST NOT 改为字节数或仅正文长度 — source: 既有规格「字符预算测量口径固定」
- 放宽后 MUST NOT 以新增内容填满预算 — source: D5
- `AGENTS.md` 技能尺寸条目 SHALL 同时写出行预算与字符预算两个数值 — source: D4
- 逐技能更紧预算（如 `iagent-spec-explore ≤250 行`）MUST NOT 因本次放宽而移除 — source: D5

## Scope Changes (NEW)

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---|---|---|---|
| 2026-12-13 | — | — | — |

## Pending (enhanced)

### For Phase 2 Impact Analysis
- `BUDGET_CHARS` (`test/skill-size-budget.test.ts:16`) - Priority: HIGH
- `template-generation / SKILL.md 渐进披露与尺寸预算` (`openspec/specs/template-generation/spec.md`) - Priority: HIGH
- `AGENTS.md` 技能尺寸条目 - Priority: MEDIUM

### Unresolved Decisions

无（D1-D6 已全部确认）。
