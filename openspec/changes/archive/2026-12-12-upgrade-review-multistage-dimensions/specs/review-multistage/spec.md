## ADDED Requirements

### Requirement: 三阶段接入点

审查能力 SHALL 在设计、实现、代码三个阶段被消费（D4），且各阶段接入强度固定（设计阶段不新增停点见 D7）：

- **设计阶段**：探索 1.5.5 流程最终确认门同一轮呈现设计审查镜头（需求面 / 契约面 / 数据安全面），提案 5.1.a 压缩自检并入制品级审查项；结论并入既有容器，MUST NOT 新增用户确认停点。
- **实现阶段**：apply 批调度「批后收束」执行本批增量审查（只覆盖本批改动文件）。
- **代码阶段**：实现验证桥之后执行 9 维全量终审，并保留既有「变更关联检测」与「提案↔实现一致性检查」条件步骤。

#### Scenario: 设计阶段不新增停点

- **WHEN** 探索进入 1.5.5 流程最终确认门
- **THEN** 设计审查镜头与功能流程图、需求发散在同一轮呈现
- **AND** MUST NOT 追加第二次用户停顿，门预算保持一个流程级阻塞门

#### Scenario: 实现阶段增量审查

- **WHEN** apply 完成一个批次
- **THEN** 仅对本批改动文件执行审查
- **AND** MUST NOT 重扫全量代码，MUST NOT 重跑已通过批次的审查

#### Scenario: 代码阶段终审

- **WHEN** 实现验证桥通过后执行终审
- **THEN** 按 R1-R9 全量检查，仅排除 `not-applicable` 维度
- **AND** 保留变更关联检测与提案↔实现一致性检查

#### Scenario: 无代码改动

- **WHEN** 变更范围内无代码改动（纯制品 / 文档变更）
- **THEN** 代码阶段结论为 `not-applicable` 并留痕
- **AND** MUST NOT 阻断归档

### Requirement: 分级阻断阈值

各阶段的阻断阈值 SHALL 固定为（D4）：设计阶段阻断 P0（P1/P2 记录）；实现阶段阻断本批的 P0（P1/P2 记录）；代码阶段阻断 P0 与 P1（P2 记录）。

阻断 MUST 在**同一主上下文**内按 `fixDiff` 修复并重跑受影响检查项，循环上限 3 次；耗尽后暂停并报告，MUST NOT 静默放行。设计阶段与实现阶段的 P0 阻断 MUST NOT 新增用户确认门，仅复用既有失败处置出口。

#### Scenario: 设计阶段 P0 阻断

- **WHEN** 设计阶段审查发现 P0 项
- **THEN** 该 P0 在进入实现前必须修复
- **AND** P1/P2 记录到报告但不阻断

#### Scenario: 实现阶段本批阻断

- **WHEN** 某批次的增量审查发现 P0 项且修复 3 次后仍未通过
- **THEN** 暂停本批并报告 `文件:行`
- **AND** 该批任务 MUST NOT 被勾选为完成，MUST NOT 进入后续批次

#### Scenario: 编译门优先于审查

- **WHEN** 某批次的批后编译检查失败
- **THEN** 先执行编译修复循环，增量审查延后到编译通过后
- **AND** MUST NOT 叠加双重阻断，MUST NOT 因编译失败而跳过审查

#### Scenario: 代码阶段阻断 P0 与 P1 归档

- **WHEN** 代码阶段终审存在未修复的 P0 或 P1
- **THEN** 汇总行 `status=fail`
- **AND** MUST NOT 进入归档确认门

#### Scenario: 修复循环上限

- **WHEN** 同一发现修复 3 次后仍失败
- **THEN** 暂停并报告剩余错误与已尝试修复
- **AND** MUST NOT 新开验证代理或全量重读

### Requirement: 证据落盘与消费口径

审查结论 SHALL 统一落盘 `.openspec-tmp/pipeline-<change-name>/review-report.md`（D5），含 `stage` 列（`design` / `implement` / `code`）与固定汇总行：

```
**summary**: status=pass|not-applicable|fail, stage=<design|implement|code>, p0=<n>, p1=<n>, p2=<n>
```

`status` MUST 为汇总行首值，既有消费侧按首值解析的口径 MUST 保持不变。汇总状态 SHALL 取各阶段并集的最差值（任一阶段 `fail` → `fail`；全部 `not-applicable` → `not-applicable`；否则 `pass`）。

存量报告缺 `stage` 列时 SHALL 按 `code` 阶段处理；汇总行缺失或不可解析时归档就绪检查 MUST 视为未通过。工作区不可写时 MAY 降级到系统临时目录并记 WARN，MUST NOT 因此阻断审查本身。

报告状态 SHALL 以汇总行首值为唯一判定依据；正文与汇总行不一致时 MUST 以汇总行为准，MUST NOT 引入第二份解析真源。

#### Scenario: 多阶段追加

- **WHEN** 同一变更依次经过设计、实现、代码三阶段审查
- **THEN** 报告按阶段各追加行，`stage` 列标明来源
- **AND** 汇总行取最差值

#### Scenario: 既有消费侧口径不变

- **WHEN** 归档就绪检查读取 `review-report.md` 的 `**summary**:` 行
- **THEN** 按首值 `status=pass|not-applicable|fail` 判定，无需解析新增字段
- **AND** `fail` 或不可解析 MUST 阻断归档

#### Scenario: 旧报告缺 stage 列

- **WHEN** 读取到的报告没有 `stage` 列
- **THEN** 视为 `code` 阶段
- **AND** MUST NOT 判定不可解析

#### Scenario: 报告正文与汇总行不一致

- **WHEN** 报告正文记录存在 P0，但汇总行写 `status=pass`
- **THEN** 以汇总行首值为唯一判定依据（与既有口径一致）
- **AND** MUST NOT 引入第二份解析真源，MUST NOT 因正文内容改变判定

#### Scenario: 工作区不可写

- **WHEN** `.openspec-tmp/pipeline-<change-name>/` 不可写
- **THEN** 降级到系统临时目录并记 WARN
- **AND** MUST NOT 因写入失败而跳过审查

### Requirement: 既有审查步骤与验证体系保持不变

本能力 SHALL NOT 改变以下既有契约（D8）：

- `review` 技能的「变更关联检测」与「提案↔实现一致性检查」两个条件步骤保持原语义
- D1-D10 验证维度编号、90% 阈值与总分公式保持原值（`src/core/templates/verify-checklist.ts`）
- 项目技能蒸馏维度（`src/core/skill-coverage.ts` 的 8 维）与审查维度 MUST NOT 合并
- 技能总数保持 23，不新增技能；`.iagent/config.yaml` MUST NOT 新增审查配置段
- 编排技能 MUST NOT 复制子技能协议正文，只保留阶段顺序、门承载与回执字段

#### Scenario: 一致性检查保留

- **WHEN** 审查范围与活跃变更相交
- **THEN** 仍触发提案↔实现一致性检查并标注关联变更名
- **AND** 无关联时五维时代的行为语义不变（按新维度呈现但检查项不减少）

#### Scenario: 验证清单不变

- **WHEN** 执行提案验证门或实现验证
- **THEN** D1-D10 编号、90% 阈值与总分公式与变更前逐字一致
- **AND** `verify-checklist.ts` 的既有变体内容不变

#### Scenario: 不新增技能与配置

- **WHEN** 执行 `iagent list` 或读取 `.iagent/config.yaml`
- **THEN** 技能总数为 23，审查相关技能仍为单个 `iagent-review`
- **AND** 配置文件中不存在审查专用配置段
