## ADDED Requirements

### Requirement: apply 批调度配置契约

系统 SHALL 在 `.iagent/config.yaml` 提供 `apply:` 配置段作为批调度的**唯一权威配置载体**：

- `apply.concurrency`：每批单元数软上限，正整数，缺省 **3**；
- `apply.mergeAdjacent`：相邻简单任务是否合并为一个派发单元，布尔，缺省 **true**；
- `apply.maxParallelSubagents`：单批允许派发的子代理数上限，非负整数，缺省 **1**（1 表示不派发、纯内联；0 显式关闭派发）。

解析 SHALL 复用 `src/core/project-config.ts` 的段解析模式（与 `compileCheck` 同构）：段或字段缺失取默认值，非法值（非整数 / 非正数 / 非布尔）回退默认值并记告警，MUST NOT 因非法配置阻断实现。

`openspec/config.yaml` 的同名字段（`apply.concurrency` / `apply.mergeAdjacent` / `apply.incrementalCheck`）**不再生效**：只读一次并输出 WARN 指明迁移目标 `.iagent/config.yaml`，MUST NOT 采用其取值、MUST NOT 在两文件间合并或回退。系统 MUST NOT 新增第二份可执行配置源。

#### Scenario: 配置段缺失取默认值

- **WHEN** `.iagent/config.yaml` 不含 `apply:` 段
- **THEN** 批调度 SHALL 使用 `concurrency=3` / `mergeAdjacent=true` / `maxParallelSubagents=1`
- **AND** MUST NOT 阻断实现流程

#### Scenario: 非法配置值回退并告警

- **WHEN** `apply.concurrency` 为 `0` / 负数 / 非整数，或 `apply.mergeAdjacent` 非布尔
- **THEN** 该项 SHALL 回退默认值并输出 WARN（含原值与回退值）
- **AND** 其余合法字段 SHALL 照常生效

#### Scenario: 旧配置位置只读告警

- **WHEN** `openspec/config.yaml` 存在 `apply.concurrency` / `apply.mergeAdjacent` / `apply.incrementalCheck`
- **THEN** 系统 SHALL 只读一次并输出 WARN「已迁移至 `.iagent/config.yaml` 的 `apply:` 段」
- **AND** MUST NOT 使用旧位置的取值

### Requirement: 确定性 batchPlan 派生

`iagent spec instructions apply --json` SHALL 返回**可选** `batchPlan` 字段，由 CLI 确定性派生（纯函数，无 AI 语义判定）：

- 输入 SHALL 为 `parseTasks` 已解析的 `ParsedTask` 集合，MUST NOT 另立第二套 tasks 解析器；
- 单元聚合 SHALL 按任务的 `group` 字段；`apply.mergeAdjacent=true` 时相邻简单任务可合并为同一单元；
- 批次划分 SHALL 依据任务 `依赖:` 字段（显式依赖边）与**文件集合冲突**（两单元 `files` 交集非空 → 不得同批）；
- 输出 SHALL 至少含：单元标识、任务 id 列表、所属批次序号、批内串行约束（`serial: true` 表示该单元与其他单元存在文件交集）、派生依据（`group` / `dependencies` / `fileConflict`）；
- 依赖信息缺失（任务无 `依赖:` 且文件集合不可判定）时 SHALL 回退为「按 group 串行」，MUST NOT 猜测并行。
- `batchPlan` 为**可选增强**：缺失或派生失败时技能 SHALL 回退既有按 group 串行行为，MUST NOT 阻断实现。

#### Scenario: 按依赖与文件冲突划分批次

- **WHEN** tasks.md 含任务 A（文件 `x.ts`）与任务 B（`依赖: A`，文件 `y.ts`）
- **THEN** `batchPlan` SHALL 将 A 与 B 置于不同批次且 B 批次序号大于 A
- **AND** 若 A、B 文件集合相交，SHALL 至少把两者标为串行约束

#### Scenario: 无依赖信息时回退串行

- **WHEN** 全部任务既无 `依赖:` 字段且文件集合不可判定
- **THEN** `batchPlan` SHALL 每单元单独成批并标 `serial`
- **AND** MUST NOT 推断并行

#### Scenario: batchPlan 缺失不阻断

- **WHEN** CLI 不可用或 `batchPlan` 派生失败
- **THEN** 技能 SHALL 回退按 group 串行并在报告中记 WARN
- **AND** MUST NOT 中止实现

### Requirement: 条件多 agent 派发与 fail-safe 降级

`iagent_spec_apply` SHALL 默认以**主 agent 内联**执行；仅当**同时满足**以下三个条件时，才 MAY 按单元派发子代理：

1. 宿主能力协商声明 `delegate` 可用；
2. 本批单元数 ≥ 3；
3. 各单元目标文件集合两两不相交（无文件冲突）。

任一条件不满足、任一子代理失败、或宿主能力降级 → SHALL **立即回退内联**，MUST NOT 重试派发。派发 SHALL 使用 Stage Envelope（路径 + 结构化字段）与四列回执（`<task id> | <status> | <output file> | <public signature>`）；主 agent SHALL 串行合并回执、集中更新 tasks.md 与进度表。

任一派发路径 MUST NOT 把内联执行表述为委派完成，MUST NOT 把委派执行表述为独立上下文的并行代码生成。`apply.maxParallelSubagents`（缺省 1）为 1 时 SHALL 完全不派发。

#### Scenario: 三条件满足时按单元派发

- **WHEN** 宿主声明 `delegate`、本批单元数 ≥ 3、且各单元文件集合两两不相交
- **THEN** 技能 MAY 按单元派发子代理，各子代理只处理自身单元
- **AND** 主 agent SHALL 串行合并回执并集中勾选 tasks.md

#### Scenario: 条件不满足回退内联

- **WHEN** 宿主无 `delegate`、或单元数 < 3、或存在文件交集
- **THEN** 技能 SHALL 以单 agent 内联执行该批
- **AND** MUST NOT 部分派发

#### Scenario: 派发失败回退内联

- **WHEN** 某个子代理返回失败、超时或回执不合契约
- **THEN** 技能 SHALL 立即内联重做该单元，MUST NOT 重试派发同一单元
- **AND** 向进度表记录降级原因

#### Scenario: 派发关闭时纯内联

- **WHEN** `apply.maxParallelSubagents` 为 1（缺省）
- **THEN** 技能 SHALL 完全不派发子代理
- **AND** 行为与既有内联批调度一致

### Requirement: 批内并行写入的安全边界

同一批内，写**不同文件**的任务 MAY 在同一回合发起写入；写**同一文件**的任务 MUST 串行。批前 SHALL 执行跨单元目标文件重叠检查，重叠单元 MUST 标为串行。技能 MUST NOT 声称批内并行是独立上下文的并行实现（无子代理时仅为同回合多文件写入）。

#### Scenario: 不同文件同回合写

- **WHEN** 批内两个单元写不同文件且无依赖边
- **THEN** 主 agent MAY 在同一回合发起这两处写入
- **AND** MUST NOT 声称这是独立上下文的并行实现

#### Scenario: 同文件强制串行

- **WHEN** 批内两个单元修改同一文件
- **THEN** 这两个单元的写入 SHALL 串行执行
- **AND** `batchPlan` SHALL 把该冲突标为串行约束
