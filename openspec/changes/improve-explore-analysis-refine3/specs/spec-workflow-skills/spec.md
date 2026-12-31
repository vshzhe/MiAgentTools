## ADDED Requirements

### Requirement: 探索指引与当前协议对齐

`iagent_spec_explore` 的 `references/exploration-guidance.md` SHALL 与当前 iagent 探索协议一致（D1）：保留立场式探索（好奇、自适应、可提议保存发现、不自动落地），并覆盖当前流程要点（规则/技能基线、提示词门、深度分级、CodeGraph 主通道与复用、grill ≤2 批与术语批量确认、探索产物自检、功能流程图门、聚合一致性门）；MUST NOT 保留旧 OpenSpec 探测描述或与协议冲突的旧工具要求。

#### Scenario: 指引覆盖当前协议要点

- **WHEN** 生成 `references/exploration-guidance.md`
- **THEN** 内容 SHALL 包含立场 / 可做的事 / 当前协议要点（深度分级、批量确认、产物自检、最终确认门）/ 入口形态 / 结束探索
- **AND** MUST NOT 包含旧 `codegraph_files + codegraph_search` 强制探测或「OpenSpec 感知」旧描述

#### Scenario: 指引保持立场式定位

- **WHEN** 读取 `references/exploration-guidance.md`
- **THEN** 内容 SHALL 保留无固定步骤 / 自由探索立场与「提议保存发现、用户决定」纪律
- **AND** MUST NOT 把 interactive 探索改造为固定流程

### Requirement: 协议门规则按需引用共享源

`iagent_spec_explore` 的 `references/exploration-protocol.md` 1.1.2 与 1.5.5 SHALL 以按需指针引用共享门源（D2）：`references/prompt-gate.md`（源自 `prompt-gate.ts`）与 `references/flowchart-gate.md`（源自 `flowchart-gate.ts`）；MUST NOT 在协议正文内联第二份完整规则副本；保留本地执行要求与四条出口、纸迹校验、自检与设计审查语义；清理「需求发散」旧词为「影响面推理镜头」。

#### Scenario: protocol 提示词门只保留指针与本地要求

- **WHEN** 生成 `references/exploration-protocol.md`
- **THEN** 1.1.2 SHALL 指向 `references/prompt-gate.md` 并保留门的执行位置 / 校验对象 / 本地执行要求
- **AND** 协议正文 MUST NOT 内联 `PROMPT_GATE_FULL` 完整规则副本

#### Scenario: protocol 功能流程图门只保留指针与本地要求

- **WHEN** 生成 `references/exploration-protocol.md`
- **THEN** 1.5.5 SHALL 指向 `references/flowchart-gate.md` 并保留纸迹校验 / 自检 / 设计审查段
- **AND** 协议正文 MUST NOT 内联 `FLOWCHART_FULL` 完整规则副本，旧词「需求发散」不再出现于流程门表述

### Requirement: 能力级探索记忆注入增强

`iagent_spec_explore` 的 1.2.0.5 SHALL 按用户主题关键词与变更涉及文件匹配多个能力，并读取命中能力的 `openspec/specs/<capability>/explorations.md`（D3）：只注入相关 Decisions / 术语 / 边界场景 / Codebase Findings 要点（MUST NOT 整文件粘贴）；`已过时（由 <change-name> 取代）` 段落仅作历史参考；与当前代码事实冲突的历史结论 SHALL 记入 `## Pending > ### Unresolved Decisions` 待裁决，MUST NOT 静默采信；摘要写入 `## Codebase Findings > ### Capability Exploration Memory (injected)` 并注明能力名与来源路径；无匹配 / 无文件时记「全新探索」并继续。

#### Scenario: 多能力匹配与要点注入

- **WHEN** 用户主题或变更涉及文件命中多个能力，且存在对应 `explorations.md`
- **THEN** 技能 SHALL 按能力分组读取并只注入 Decisions / 术语 / 边界场景 / 要点摘要
- **AND** 摘要 SHALL 写入 `### Capability Exploration Memory (injected)` 并注明能力名与来源路径

#### Scenario: 过时与冲突记忆处理

- **WHEN** 历史记忆中某段落标注 `已过时（由 <change-name> 取代）` 或与当前代码事实冲突
- **THEN** 过时段落仅作历史参考；冲突结论 SHALL 记入 `## Pending > ### Unresolved Decisions` 待裁决
- **AND** MUST NOT 静默采信冲突记忆或整文件粘贴记忆

### Requirement: 聚合一致性门硬约束冲突检查

`iagent_spec_explore` 的 1.6.6 聚合一致性门 SHALL 在 `## Decisions` 三类硬冲突检查之外，读取 `## 硬约束` 段并校验（D4）：每行 `source: D<n>` 指向存在的决策；硬约束之间不存在互斥（顺序保证 / 否定式需求 / 数值型默认值冲突）；硬约束与来源决策语义一致。发现硬冲突 SHALL 暂停呈现并等待用户裁决；默认直通语义与三类硬冲突口径不变，MUST NOT 新增阻塞确认门。

#### Scenario: 硬约束来源与互斥检查

- **WHEN** 1.6.6 执行聚合一致性扫描
- **THEN** 技能 SHALL 同时核对 `## 硬约束` 的 `source: D<n>` 存在性、硬约束互斥与和决策的矛盾
- **AND** 硬冲突 SHALL 暂停呈现；无硬冲突 SHALL 默认直通

#### Scenario: 默认直通与门预算不变

- **WHEN** 硬约束与 Decisions 无可检出的硬冲突
- **THEN** 聚合一致性门 SHALL 记录「0 个硬冲突」并默认直通
- **AND** MUST NOT 新增阻塞确认门或改变门预算
