## MODIFIED Requirements

### Requirement: SKILL.md 渐进披露与尺寸预算

技能主 `SKILL.md` SHALL 遵循渐进披露，并同时满足**双重体积预算**：

1. 行数 MUST ≤ **500 行**；
2. 生成后 `SKILL.md` 全文字符数（含 frontmatter，按 `fileContent.length` 计）MUST ≤ **24,000 字符**。

两个预算并行生效，以更严格者为准。字符预算的可执行落点 SHALL 唯一为 `test/skill-size-budget.test.ts` 的 `BUDGET_CHARS`；规格中的数值为语义约定，MUST NOT 在其它位置另立第二份可执行阈值。

字符预算的定位是**中文密度护栏**：当前技能平均约 43.6 字符/行，500 行等效约 21,800 字符；24,000 对应 48 字符/行，仅当某技能密度超过该值时才先于行预算触发。广义而言，常规密度下字符预算 MUST NOT 成为绑定约束。

超出任一预算的技能 MUST 将参考性内容下沉至 `references/*.md`（经 `SkillTemplate.references`），或删除与子技能协议重复的正文，直至同时满足双预算；主文件以一行 `Read references/<topic>.md` 引导按需加载。

主文件 MUST 保留「看到即需执行」的**控制流内容**：触发条件、阶段骨架、确认门、阶段顺序、委派清单、Guardrails 与 CLI 契约要点。参考性内容 MUST 下沉：评分维度细则与检查矩阵、评分示例、L1-L5 问句库、长代码/模板示例、字段级表格、检查点日志示例。子技能协议的正文（如 apply 的测试门 / 编译门 / 冲突处理）MUST 留在子技能，编排技能 MUST NOT 复述。

下沉 MUST 复用既有 `references` 机制（`writeSkillReferences` / `syncReferences`），MUST NOT 引入新语法或改 `SkillReference` 契约。本要求 MUST NOT 改变任何技能的行为语义（确认门、阶段、委派面、`allowedTools` 白名单）。

**放宽不得被用作填充理由**：字符预算由 20,000 放宽至 24,000 后，MUST NOT 以此为据向技能正文新增内容以填满余量；逐技能更紧预算（如 `iagent-spec-explore` 主文件 ≤ 250 行）MUST 保留，MUST NOT 因本次放宽而移除或上调。

#### Scenario: 主文件双重预算

- **WHEN** 生成或检查任一技能的主 `SKILL.md`
- **THEN** 其行数 MUST ≤ 500，且全文字符数 MUST ≤ 24,000
- **AND** 超出任一预算的技能 MUST 通过下沉 references 或删除重复正文收敛至双预算内

#### Scenario: 字符预算测量口径固定

- **WHEN** 测试计算主 `SKILL.md` 的体积
- **THEN** 字符数 SHALL 取生成后全文（含 frontmatter）的 `string.length`
- **AND** MUST NOT 以字节数、UTF-8 编码长度或仅正文长度替代该口径

#### Scenario: 控制流内容保留主文件

- **WHEN** 拆分某超预算技能
- **THEN** 其触发条件、阶段骨架、确认门、阶段顺序、委派清单与 Guardrails MUST 仍在主文件
- **AND** 被下沉的 MUST 仅为参考性内容（评分细则/矩阵/示例/问句库/长样例/检查点日志）

#### Scenario: references 引用存在

- **WHEN** 主 `SKILL.md` 正文引用 `Read references/<topic>.md`
- **THEN** 该 `<topic>.md` MUST 存在于 `SkillTemplate.references`（并经生成写入技能目录）
- **AND** 测试 MUST 断言引用与文件一一对应

#### Scenario: 语义零变化

- **WHEN** 审阅内容分层后的技能
- **THEN** 其 `allowedTools`、确认门关键词、阶段编号与委派面 MUST 与分层前一致
- **AND** 仅文本位置与工具词表述发生变化（主文件缩短 + `references/` 新增）

#### Scenario: references 随 update 同步无残留

- **WHEN** `iagent update` 刷新含 references 的技能
- **THEN** `syncReferences` 先删除旧 `references/` 再写入新文件，无旧文件残留（既有行为回归）

#### Scenario: 尺寸预算对最终形态生效

- **WHEN** 对 `workflow` / `auto-workflow` / `spec-explore` 等编排技能执行内容下沉
- **THEN** 下沉 SHALL 以当前最终正文为基线，尺寸预算测试对最终形态生效
- **AND** MUST NOT 对将被重写的旧正文先行下沉再返工

## ADDED Requirements

### Requirement: 字符预算的密度护栏定位与填充禁止

字符预算（`test/skill-size-budget.test.ts` 的 `BUDGET_CHARS`）SHALL 仅作为**中文密度护栏**存在，不得退化为行预算的等价复制。

推导关系 SHALL 为：`BUDGET_CHARS ÷ 行预算` = 触发密度阈值（当前 24,000 ÷ 500 = 48 字符/行）。当技能字符/行比低于该阈值时，行预算是绑定约束；高于该阈值时字符预算先触发。

放宽阈值 MUST NOT 被用作向技能正文填充内容的理由。

#### Scenario: 字符预算为密度护栏而非第二道行预算

- **WHEN** 某技能字符/行比低于 48（常规密度）
- **THEN** 其字符预算 SHALL 晚于行预算触发（行预算是绑定约束）
- **AND** 仅当字符/行比高于 48 时字符预算才先于行预算触发

#### Scenario: 放宽不得填充

- **WHEN** 某技能因字符预算放宽而获得余量
- **THEN** MUST NOT 向其主文件新增内容以填满余量
- **AND** 新增内容的正当性 MUST 按其自身需求判断，MUST NOT 以「还有空间」为由

#### Scenario: 阈值单一可执行落点

- **WHEN** 修改或核对字符预算数值
- **THEN** 可执行阈值 SHALL 只在 `test/skill-size-budget.test.ts` 的 `BUDGET_CHARS` 定义一次
- **AND** 规格与 `AGENTS.md` 中的数值只作语义陈述，MUST NOT 被当作第二份可执行真源
