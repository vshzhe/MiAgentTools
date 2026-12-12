## ADDED Requirements

### Requirement: 探索阶段影响面推理镜头嵌入

`iagent_spec_explore` SHALL 把影响面发散作为**推理镜头**嵌入既有流程节点，MUST NOT 产出独立 `## 需求发散` 段、MUST NOT 新增独立检查点编号：

- 五维（直接 / 间接 / 契约 / 同类 / 非功能）SHALL 在 grill L4（跨决策一致性）与 L5（边界场景）两个既有追问批次中作为追问角度使用
- 推理结论 SHALL 归入既有容器：决策型 → `## Decisions`；非功能与边界 → `## 边界场景`；符号级影响 → `## Pending > For Phase 2 Impact Analysis`
- 结论条目 MUST 带证据位置（`文件:行` 或 类.方法）；新建项标 `[新建]`，推断项标 `[推断]`
- 影响面结论 SHALL 与功能流程图**同一轮呈现**，MUST NOT 新增用户停顿；用户修改流程图时 SHALL 重新评估受影响维度并写回容器
- 推理方法细则 SHALL 下沉 `references/` 文件，主 SKILL.md 只保留指针与硬约束

#### Scenario: 影响面推理不产独立段

- **WHEN** 探索完成 grill L4-L5 与 CodeGraph 扫描
- **THEN** 影响面结论 SHALL 写在 `## Decisions` / `## 边界场景` / `## Pending > For Phase 2 Impact Analysis` 之一
- **AND** 探索产物 MUST NOT 含 `## 需求发散` 段，技能正文 MUST NOT 出现独立的「需求发散」检查点编号

#### Scenario: 合并呈现不新增停点

- **WHEN** 探索走到流程最终确认门
- **THEN** 流程图、节点清单与影响面结论 SHALL 在一次呈现中给出，用户一次确认

#### Scenario: 存量独立段静默忽略

- **WHEN** 存量变更的 `exploration.md` 仍含 `## 需求发散` 段
- **THEN** 技能 SHALL 视为普通未知段落忽略，MUST NOT 报错、告警或要求迁移

### Requirement: 提案阶段影响承接产出

`iagent_spec_propose` SHALL 在 proposal `## Impact` 下产出影响承接（`### Impact Analysis` 符号级表与 `### 直接影响的文件`），作为就绪门第 5 判定与验证阶段 D2/D3 的证据源：

- 承接 SHALL 覆盖影响面推理中有影响的维度，MUST NOT 留空或写「见上文」
- MUST NOT 产出 `### 需求发散承接` 表（该小节已撤销）
- 探索产物含旧 `## 需求发散` 段时 SHALL 视为普通段落忽略，MUST NOT 据此另产承接表，MUST NOT 报错或告警
- 委托模式（`mode=delegated`）下回执的 `readiness` SHALL 来自含「影响承接」判定的就绪门

#### Scenario: 影响承接写入 Impact

- **WHEN** 探索产出了影响面结论
- **THEN** proposal `## Impact` 下 SHALL 含 `### Impact Analysis` 条目或 `### 直接影响的文件` 条目
- **AND** MUST NOT 出现 `### 需求发散承接` 小节

#### Scenario: 旧承接小节不阻断

- **WHEN** 存量变更的 proposal 仍含 `### 需求发散承接` 表
- **THEN** 技能与就绪门 SHALL 视为普通小节忽略，MUST NOT 产生诊断
