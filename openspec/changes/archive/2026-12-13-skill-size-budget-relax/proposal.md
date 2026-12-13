## Why

主 `SKILL.md` 当前受**双重预算**约束（`openspec/specs/template-generation/spec.md:73`「SKILL.md 渐进披露与尺寸预算」）：

1. 行数 ≤ 500
2. 全文字符数（`fileContent.length`，含 frontmatter）≤ 20,000

实测 23 个技能快照，**行预算从未触发**（最大 498/500），而**字符预算才是绑定约束**：

| 技能 | 行数 | 字符数 | 占 20,000 |
| :--- | ---: | ---: | ---: |
| `iagent-debug` | 372 | 19999 | 100.0% |
| `iagent-spec-apply` | 343 | 19993 | 100.0% |
| `iagent-project-init` | 369 | 19978 | 99.9% |
| `iagent-spec-propose` | 365 | 19669 | 98.3% |
| `iagent-workflow` | 352 | 19169 | 95.8% |
| `iagent-spec-bulk-archive` | 441 | 18706 | 93.5% |
| `iagent-spec-archive` | 429 | 18328 | 91.6% |

根因是**量纲错配**：全量平均 43.6 字符/行，按此比例 500 行 ≈ 21,782 字符 —— 字符预算比行预算**提前约 9%** 生效；对中文密集技能（69.1 / 66.1 / 64.9 字符/行）提前约 40%。

20,000 的原始意图（`c3c4bff` 的 `DD1: 双重体积预算`）是「中文长段落使行数与 token 脱钩，字符预算作 token 的稳定代理」。但它被定成了低于行预算等效值的数字，实际退化为**第二道行预算**——上一变更 `project-init-skill-consistency` 因 20027 > 20000 被迫删减 49 字符措辞（而非下沉内容）即为证据。

同时 `AGENTS.md:320` 只写「行数 ≤ 500」，**未提字符预算**，与规格不一致。

## What Changes

- **字符预算由 20,000 放宽至 24,000（+20%）**：恢复其「中文密度护栏」的原始定位。24,000 ÷ 500 = 48 字符/行 —— 仅当某技能密度超过 48 字符/行时字符预算才先于行预算触发，正是该护栏要拦的对象。
- **500 行预算保持不变**（行预算控制内容量，与字符密度正交，本次问题不在行预算）。
- **规格更新**：`template-generation / SKILL.md 渐进披露与尺寸预算` 的数值 20,000 → 24,000；新增「放宽后 MUST NOT 以新增内容填满预算」约束；保留「字符预算测量口径固定」（`fileContent.length`）。
- **`AGENTS.md` 补齐**：技能尺寸条目同时写出行预算 500 与字符预算 24,000，消除与规格的表述不一致。
- **测试常量更新**：`test/skill-size-budget.test.ts:16` 的 `BUDGET_CHARS` 20,000 → 24,000（阈值唯一可执行落点）。
- **保持既有逐技能更紧预算**：`iagent-spec-explore ≤ 250 行` 等不受影响。

破坏性变更：**无**。放宽阈值不会让任何既有技能变不合格（当前最大 19,999），也不改测量口径、不改 `SkillTemplate` / `generateSkillContent` 契约。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `template-generation`: 「SKILL.md 渐进披露与尺寸预算」的字符预算由 20,000 调整为 24,000，并补充「放宽后不得填充预算」的约束；行预算与测量口径不变。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `BUDGET_CHARS` | `test/skill-size-budget.test.ts:16` | 该测试文件的字符预算断言（`:32`） | `test/skill-size-budget.test.ts` | 20000 → 24000 |
| `BUDGET`（行预算） | `test/skill-size-budget.test.ts:15` | 行预算断言（`:18`） | 同上 | **不变**（D2） |
| `SKILL.md 渐进披露与尺寸预算` | `openspec/specs/template-generation/spec.md:73` | 规格真源；无代码依赖 | 无直接测试 | 数值 20,000 → 24,000 + 新增约束 Scenario |
| `generateSkillContent` | `src/core/command-generation/generator.ts:79` | 尺寸度量口径的产生处 | `test/generation.test.ts`、`test/skills-parity.test.ts` | **不改**（仅阈值变化，产物字节不变） |
| `AGENTS.md` 技能尺寸条目 | `AGENTS.md:320` | 面向 AI 代理的守则 | `test/doc-anchors.test.ts`（锚点校验） | 补字符预算表述 |

### 直接影响的文件

- `test/skill-size-budget.test.ts`: `BUDGET_CHARS` 20,000 → 24,000
- `openspec/specs/template-generation/spec.md`: 字符预算数值与新增约束
- `AGENTS.md`: 技能尺寸条目补齐双预算表述
- `docs/openspec-2.3-optimization-plan.md`: 历史实测结论「23 个技能全部在双预算内」仍成立，不需改（可选加注当前值）

### 向后兼容

无破坏性变更。放宽阈值是单向放松：既有产物全部继续通过；测量口径（`fileContent.length`，含 frontmatter）不变；`SkillTemplate` / `GeneratedSkill` 契约不变；CLI 行为不变（尺寸检查只存在于测试侧）。
