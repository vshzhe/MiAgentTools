## ADDED Requirements

### Requirement: 查询复用与深度分级口径统一

`iagent_spec_explore` 的 1.2.1 任务级上下文、1.2.2 判定与 1.2.3 触发 SHALL 与 1.2.2.5 探索深度分级及查询复用纪律一致（D1）：1.2.1 广查询结果默认供后续复用（仅缺口增量，同一符号不重复查询）；1.2.2 / 1.2.3 由 1.2.2.5 决定（深度/标准路径执行，轻量路径跳过重复深潜并记录跳过原因），保留 Depth.Deep / 跨模块影响升级说明。

#### Scenario: 任务级上下文复用已有广查询

- **WHEN** 探索进入 1.2.1 任务级上下文阶段（1.4 追问后）
- **THEN** 技能 SHALL 默认复用 1.2.1 已有查询结果，仅对未覆盖缺口做增量查询
- **AND** MUST NOT 再声明「届时再用一次 `codegraph_explore` 获取」或对同一符号重复查询

#### Scenario: 深度分级决定 1.2.3 执行

- **WHEN** 1.2.2 判定为修改既有代码
- **THEN** 是否执行 1.2.3 深度分析 SHALL 由 1.2.2.5 深度分级决定（深度/标准执行，轻量跳过并记录原因）
- **AND** MUST NOT 在轻量路径无条件触发深度分析

### Requirement: 多项目扫描主通道探测

`iagent_spec_explore` 的多项目 CodeGraph 扫描 SHALL 对每个其他项目以 `projectPath` 切换并调用 `codegraph_explore` 主通道（D2）；MUST NOT 使用 `ls <path>/.codegraph/` 等目录存在性判定 CodeGraph 可用性。宿主暴露的 `codegraph_files` / `codegraph_search` / `codegraph_context` 仅在需要时追加；查询失败 / busy / 锁冲突 / 超时仅对该项目降级 Glob/Grep 并记 WARN，不影响其他项目。

#### Scenario: 多项目扫描不再用目录存在性判可用性

- **WHEN** 探索上下文含其他项目路径
- **THEN** 技能 SHALL 直接以 `projectPath` 为主通道尝试 `codegraph_explore`
- **AND** MUST NOT 使用 `.codegraph/` 目录存在性作为可用性判据

#### Scenario: 单项目失败仅该项目降级

- **WHEN** 某个其他项目 CodeGraph 查询失败、busy、锁冲突或超出 120s 预算
- **THEN** 只有该项目 SHALL 降级到 Glob/Grep 并记 WARN
- **AND** 其他项目照常扫描，MUST NOT 影响主流程

### Requirement: 探索决策证据链自检

`iagent_spec_explore` 的 1.5.5 前置自检 SHALL 要求 `## Decisions` 每条 `D<n>` 带证据位置（`文件:行` 或 类.方法）或 `[推断]` / `[待确认]` 标记（D3）；无证据且未标注的决策 SHALL 计缺项并并入既有流程最终确认门呈现（补写 / 显式声明无），MUST NOT 新增阻塞确认门。

#### Scenario: 决策缺少证据链计缺项

- **WHEN** 某条 `D<n>` 决策既无 `文件:行` / 类.方法 证据，也无 `[推断]` / `[待确认]` 标记
- **THEN** 自检 SHALL 将其列为缺项并入既有流程最终确认门呈现
- **AND** MUST NOT 新增阻塞确认门

#### Scenario: 决策带证据或推断标记通过自检

- **WHEN** 每条 `D<n>` 决策均带 `文件:行`（或类.方法）证据或 `[推断]` / `[待确认]` 标记
- **THEN** 决策证据链自检 SHALL 通过
- **AND** 既有结构 / 术语同步 / 硬约束 / Pending / 流程图-实现细节自检语义保持不变

### Requirement: 探索协议渐进披露拆分

`iagent_spec_explore` 的 `references/exploration-protocol.md` SHALL 拆分为核心流程协议 + 按步骤按需读取的子 references（D4）：`references/exploration-baseline.md`（规则/技能基线）、`references/exploration-structure.md`（结构化模板）、`references/exploration-codegraph.md`（1.2.1-1.2.4 含 1.2.2.5）；核心协议保留 1.1-1.8 骨架与 `Read references/...` 指针，旧路径与引用兼容。

#### Scenario: 核心协议保留骨架与子引用指针

- **WHEN** 生成 `references/exploration-protocol.md`
- **THEN** 1.1-1.8 骨架与既有门/纸迹语义 SHALL 保留
- **AND** 核心协议 SHALL 包含指向 `exploration-baseline.md`、`exploration-structure.md`、`exploration-codegraph.md` 的按需读取指针

#### Scenario: 子 references 装配与按需内容

- **WHEN** 生成 `spec-explore` 技能 references
- **THEN** 三份子 references SHALL 存在且分别包含基线段 / 结构化模板 / 1.2.1-1.2.4 内容（含 1.2.2.5 深度分级）
- **AND** 既有 `references/exploration-protocol.md` 路径保持存在，主 SKILL 尺寸不增长
