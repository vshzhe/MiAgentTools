## ADDED Requirements

### Requirement: 蒸馏写入后自校验阶段

维度技能写入 `.iagent/skills/` 之后，蒸馏流程 SHALL 追加**写入后自校验**阶段（D1）（区别于 C1-C6 的写入前结构自检），对产物内容与项目实际做四项确定性核验并按阈值判定，详见 `skill-self-check` 能力。

该阶段 SHALL 位于「逐维度写入」之后、「落盘覆盖清单与汇总报告」之前，MUST NOT 与 C1-C6 合并为同一步。（D3）

#### Scenario: 写入后执行自校验

- **WHEN** 某维度技能写入成功
- **THEN** 流程 SHALL 在全部维度写入完成后执行一次自校验
- **AND** 自校验结论 SHALL 进入最终报告

#### Scenario: C1-C6 通过但内容有缺陷

- **WHEN** 某维度技能 C1-C6 全部通过，但计数声明与实际不符
- **THEN** 自校验 SHALL 判该维度低于阈值
- **AND** 流程 SHALL 进入修复循环，MUST NOT 因 C1-C6 通过就视为完成

### Requirement: 阈值与修复循环

自校验通过阈值 SHALL 为 **90%**，与 `verify-checklist.ts` 的 `VERIFY_THRESHOLD` 同值（MUST NOT 另立第二个数字）。（D2）

低于阈值时 SHALL 进入修复循环：产出逐维度缺陷清单、只重蒸馏失败维度、重跑自校验；循环上限 **3 轮**。（D4 / D8）

#### Scenario: 全部维度达标

- **WHEN** 全部维度技能评分均 ≥ 90
- **THEN** 流程 SHALL 直接进入落盘覆盖清单与汇总报告，MUST NOT 进入修复循环

#### Scenario: 部分维度未达标

- **WHEN** 8 份维度技能中 2 份评分 < 90
- **THEN** 流程 SHALL 只重蒸馏那 2 份并重跑自校验
- **AND** MUST NOT 重蒸馏已达标的 6 份

#### Scenario: 达轮次上限

- **WHEN** 同一维度连续 3 轮仍 < 90
- **THEN** 流程 SHALL 停止循环、保留得分最高的一轮产物
- **AND** 报告 SHALL 明确标注该维度未达标及其残留缺陷

### Requirement: 蒸馏报告含评分结论

蒸馏汇总报告 SHALL 逐维度追加：自校验评分、是否达标、未达标项的具体缺陷（D5）（检查类型 / 声称值 / 实际值 / 证据位置）。MUST NOT 只报「C1-C6 通过」而不报自校验结论。

#### Scenario: 报告含评分

- **WHEN** 自校验完成
- **THEN** 报告 SHALL 逐维度给出评分与达标状态
- **AND** 未达标维度 SHALL 列出具体缺陷项

#### Scenario: 多轮修复后收敛

- **WHEN** 某维度经 2 轮修复后达标
- **THEN** 报告 SHALL 记录该维度的轮次与最终评分
