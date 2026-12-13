# Tasks: skill-size-budget-relax

## 1. 阈值与守护

- [x] 1.1 [代码] `BUDGET_CHARS` 由 20000 调整为 24000
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts` 通过；`BUDGET`（500）不变
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：主文件双重预算

- [x] 1.2 [测试][单元][P0] 字符预算阈值断言为 24000 且行预算仍为 500
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：主文件双重预算

- [x] 1.3 [测试][单元][P1] 密度护栏推导：`BUDGET_CHARS / BUDGET` 等于 48，且常规密度技能由行预算绑定
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / 字符预算的密度护栏定位与填充禁止
  - Scenario Ref：字符预算为密度护栏而非第二道行预算

- [x] 1.4 [测试][单元][P1] 阈值单一可执行落点：测试常量与规格数值一致，且无第二份可执行阈值
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / 字符预算的密度护栏定位与填充禁止
  - Scenario Ref：阈值单一可执行落点

## 2. 规格正文

- [x] 2.1 [代码] 规格字符预算数值 20,000 → 24,000，并补「放宽不得填充」「单点可执行阈值」表述
  - 文件：`openspec/specs/template-generation/spec.md`
  - 验证：`iagent spec sync --change skill-size-budget-relax --dry-run` 通过（归档前执行）
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：主文件双重预算

- [x] 2.2 [测试][功能][P1] 主规格包含 24,000 数值且仍含「字符预算测量口径固定」场景
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：字符预算测量口径固定

## 2.5 既有场景回归（本次阈值调整不得使以下守护失效）

- [x] 2.5.1 [测试][功能][P1] 回归：控制流内容保留主文件（既有引用存在性断言不因阈值调整而放宽）
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：控制流内容保留主文件

- [x] 2.5.2 [测试][功能][P1] 回归：主文件引用的 references 均存在
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：references 引用存在

- [x] 2.5.3 [测试][功能][P2] 回归：语义零变化（allowedTools / 门关键词 / 阶段编号不变）
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：语义零变化

- [x] 2.5.4 [测试][功能][P2] 回归：references 随 update 同步无残留
  - 文件：`test/skills-parity.test.ts`
  - 验证：`pnpm test -- test/skills-parity.test.ts`
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：references 随 update 同步无残留

- [x] 2.5.5 [测试][功能][P2] 回归：尺寸预算对最终形态生效（逐技能更紧预算仍生效）
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / SKILL.md 渐进披露与尺寸预算
  - Scenario Ref：尺寸预算对最终形态生效

- [x] 2.5.6 [测试][功能][P1] 回归：放宽不得填充 —— 既有技能字符数不得因本次变更而增长
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：template-generation / 字符预算的密度护栏定位与填充禁止
  - Scenario Ref：放宽不得填充

## 3. 文档一致性

- [x] 3.1 [使用说明] `AGENTS.md` 技能尺寸条目补齐字符预算表述
  - 文件：`AGENTS.md`
  - 产出：`AGENTS.md`
  - 验证：`pnpm test -- test/doc-anchors.test.ts` 通过
  - Spec Ref：template-generation / 字符预算的密度护栏定位与填充禁止
  - Scenario Ref：阈值单一可执行落点

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `test/skill-size-budget.test.ts` | 1.1、1.2、1.3 |
| `openspec/specs/template-generation/spec.md` | 2.1、2.2 |
| `AGENTS.md` | 3.1 |
