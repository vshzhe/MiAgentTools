## MODIFIED Requirements

### Requirement: 验证清单单一源

系统 SHALL 在 `src/core/templates/verify-checklist.ts` 提供验证清单的唯一正文源，导出 `renderVerifyChecklist(options)`，覆盖 D1-D10 核心与条件维度的清单表头、B1-B7 边界清单。以下五处 MUST 以插值引用该模块，MUST NOT 各自手写清单正文：

- `src/core/templates/workflows/spec-verify-proposal.ts`
- `src/core/templates/workflows/spec-verify.ts`
- `src/core/templates/workflows/workflow.ts`
- `src/core/templates/workflows/auto-workflow.ts`
- `src/core/templates/workflows/debug.ts`

维度编号（D1-D10）、90% 统一阈值与总分公式 MUST NOT 因本抽取而改变。

**阈值与编号的插值约束（新增）**：90% 统一阈值 SHALL 由 `VERIFY_THRESHOLD` 经插值渲染，MUST NOT 在任一技能正文以字面量 `90%` 作为唯一权威表述。技能正文 MAY 出现由插值产生的数值文本，但 MUST NOT 手工维护一份与 `VERIFY_THRESHOLD` 无关的数值副本；文本中为举例 / 历史说明而出现的百分比 MUST NOT 被解释为可执行阈值。该约束 SHALL 由测试守护（扫描五处生成正文，确保阈值文本源自插值）。

#### Scenario: 五个技能引用同一清单源

- **WHEN** 任一上述技能模板生成正文
- **THEN** 其 D1-D10 / B1-B7 清单 SHALL 由 `renderVerifyChecklist()` 插值产生
- **AND** MUST NOT 在技能正文中内联手写清单条目

#### Scenario: 清单内容改动只改一处

- **WHEN** 需要调整 B1-B7 边界清单的任一条描述
- **THEN** 改动 SHALL 只需修改 `verify-checklist.ts`
- **AND** 五个技能的生成正文 SHALL 同步反映，无需逐个模板编辑

#### Scenario: 阈值与编号保持不变

- **WHEN** 抽取后运行验证
- **THEN** 维度编号 SHALL 仍为 D1-D10、阈值 SHALL 仍为 90%、总分公式 SHALL 保持不变
- **AND** 该不变性 SHALL 由测试断言守护

#### Scenario: 阈值文本源自插值

- **WHEN** 检查任一上述技能的生成正文
- **THEN** 其阈值数值 SHALL 与 `VERIFY_THRESHOLD` 一致
- **AND** MUST NOT 存在与该常量冲突的手工数值副本

#### Scenario: 阈值为单一可执行源

- **WHEN** 修改 `VERIFY_THRESHOLD` 的取值
- **THEN** 五处技能正文的阈值文本 SHALL 随插值同步变化
- **AND** MUST NOT 需要逐模板手工改数值
