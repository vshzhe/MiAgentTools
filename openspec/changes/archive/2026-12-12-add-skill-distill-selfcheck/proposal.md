## Why

维度技能蒸馏目前只有**写入前的结构自检**（C1-C6：章节齐全 / 有 `文件:行` / 无占位符 / 长度），不核验内容与项目实际是否吻合。knowledge-hub 实跑 8 份产物时，结构 8/8 全绿，但人工逐条比对出 12+ 处事实错误，校验器一个都没抓到：

| 产物声称 | 代码实际 |
| :--- | :--- |
| services「17 个文件」 | 20 个 |
| `retrieval.py:45-700` | 文件仅 689 行 |
| `kind` 由「DB CHECK + Literal 双重限制」 | 无任何约束，仅 `text default 'note'` |
| 中间件执行序 `Auth→CORS→Audit` | `add_middleware` 前插，实际 `Audit→CORS→Auth` |
| 「本副本无 `.git`，无法给出提交热点」 | 原项目有 git，热点数据可得 |

C3「每条规则必须带证据锚点」在代码里只有「有没有写 `文件:行`」的正则判断，没有核验该锚点**指向的内容**是否支持该结论。结果是「完整」只证明结构齐全，不证明内容正确 —— 这类错误一旦落盘，会成为下游设计与实现阶段的错误前提。

## What Changes

新增**生成后确定性自校验**（区别于写入前的 C1-C6 结构自检），四项内容核验：

1. **计数声明核对**：抽取正文「N 个/张/条 + 名词」，按同行反引号内的路径/glob 定位作用域，实际枚举后比对。定位不到作用域的记 `skipped`（不进分母，避免误判）。
2. **锚点内容核对**：取规则行内的标识符 token（英文标识符 / `snake_case` / `SCREAMING_CASE`），与锚点所指行的实际内容做包含判定。中文摘要不参与（与代码天然不重叠）。
3. **覆盖矩阵一致性**：维度技能集合与 `reviewCoverage` 的 `expected` 集比对，检出「某维度 applicable 但文件缺失」。
4. **负向断言反向核实**：正文「MUST NOT 假定 X」类断言，核验 X 在**排除依赖目录**后的源码里确实不存在。

四项与既有 9 项结构判定**等权**汇总评分，阈值 **90%**（复用 `verify-checklist.ts` 的 `VERIFY_THRESHOLD` 数值语义，不另立第二个数字）。低于阈值产出逐维度缺陷清单，模板侧据此**只重蒸馏失败维度**，最多 3 轮。

**BREAKING**：无。`SkillValidation` 只增字段，`iagent skills --json` 输出为增量扩展。

## Capabilities

### New Capabilities

- `skill-self-check`: 维度技能蒸馏的生成后确定性自校验 —— 四项内容核验、评分与阈值判定、缺陷清单与修复循环协议。

### Modified Capabilities

- `project-skill-distillation`: 在既有 C1-C6 写入前自检之后追加「写入后自校验 + 阈值 + 修复循环」阶段，产物报告须含评分与缺陷结论。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `validateProjectSkill` | `src/core/project-skills.ts:481` | `describeSkill` → `collectProjectSkills` → `iagent skills` | `test/project-skills.test.ts`、`test/skills-command.test.ts` | 返回 `SkillValidation` 增 `score` / `defects` 字段 |
| `SkillValidation` | `src/core/project-skills.ts:264` | 同上 | 同上 | 接口扩展（增量字段） |
| `buildSkillsCommand` | `src/commands/skills.ts:26` | CLI 入口 | `test/skills-command.test.ts` | 新增 `--score` 选项；`--json` 输出带评分 |
| `SKILL_DISTILL_*` 常量组 | `src/core/templates/skill-distill.ts` | 三个消费模板 | `test/skills-parity.test.ts`、`test/skill-size-budget.test.ts` | 新增自校验与修复循环协议常量 |
| `projectInitWorkflow` | `src/core/templates/workflows/project-init.ts:358` | init 第 11 步 | `test/skills-snapshot.test.ts`、`test/skills-parity.test.ts` | 插值新常量 |
| `frontendSkillGenWorkflow` | `src/core/templates/workflows/frontend-skill-gen.ts:63` | 生成侧技能 | `test/skills-parity.test.ts` | 插值新常量 |
| `backendSkillGenWorkflow` | `src/core/templates/workflows/backend-skill-gen.ts:61` | 生成侧技能 | `test/skills-parity.test.ts` | 插值新常量 |
| `VERIFY_THRESHOLD` | `src/core/templates/verify-checklist.ts:49` | 本次评分阈值来源 | — | 只读复用，MUST NOT 改数值 |
| `BUILTIN_IGNORED_DIR_NAMES` | `src/core/scan-ignore.ts:38` | 计数与负向核实的目录排除 | — | 只读复用（另需 `.venv` / `site-packages`，见 design） |

### 直接影响的文件

- `src/core/skill-score.ts`: **新增** —— 四项核验、评分、缺陷清单、报告落盘的单一实现
- `src/core/project-skills.ts`: `SkillValidation` 扩展；`validateProjectSkill` 接入评分
- `src/commands/skills.ts`: 新增 `--score` 选项
- `src/core/templates/skill-distill.ts`: 新增自校验协议与修复循环常量
- `src/core/templates/workflows/project-init.ts` / `frontend-skill-gen.ts` / `backend-skill-gen.ts`: 插值新常量
- `skills/` 静态快照: 经 `pnpm generate:skills` 重生成

### 需求发散承接

| 能力 / 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | `validateProjectSkill` / `SkillValidation` / `buildSkillsCommand` | `skill-self-check` R1（评分接口）、R5（CLI 输出）→ 任务 1.x / 3.x |
| 间接影响 | 三个消费模板插值新常量 + `skills/` 快照重生成 | `project-skill-distillation` R6（模板协议）→ 任务 4.x |
| 契约影响 | `iagent skills --json` 增量 `score` 字段；`SkillValidation` 接口扩展（无破坏） | `skill-self-check` R5 → 任务 3.1 |
| 同类场景 | 与 `verify-checklist.ts` 的 D1-D10 评分同型（阈值 90 / 证据锚点 / 修复循环） | `skill-self-check` R2（复用同一阈值常量）→ 任务 2.1 |
| 非功能影响 | 计数与负向核实需遍历 + grep，MUST 排除依赖目录（实测 `.venv` 内 tenacity 会造成误判） | `skill-self-check` R3 / R4（目录排除）→ 任务 1.4 / 5.2 |

### 向后兼容

无破坏性变更：

- `SkillValidation` 仅新增 `score` / `defects` 字段，存量字段与语义不变
- `iagent skills --json` 为增量扩展，既有消费方只读 `groups` / `validation` 不受影响
- 存量侧别技能（无 `dimension`）不施加内容核验，归 `legacy`，行为与现状一致
- 阈值 90 复用既有 `VERIFY_THRESHOLD`，不改变既有提案验证口径
