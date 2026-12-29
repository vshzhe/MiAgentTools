## ADDED Requirements

### Requirement: CodeGraph 消费技能的任务后状态归还

spec 工作流与其它消费 CodeGraph 的技能 SHALL 在任务操作完成后按统一协议归还状态；协议正文由 `src/core/templates/codegraph-protocol.ts` 渲染并在各技能模板插值，MUST NOT 在各技能正文另写副本。各技能对第六态 `stale-cleanable` 的锁阶梯处置 SHALL 与 `codegraph-lock-state` 规格一致；需执行 `iagent codegraph status/cleanup` 的技能 SHALL 在锁阶梯前以该命令获取确定性判定结论（无 CLI 权限的技能保持只读判定与降级）。

#### Scenario: spec-explore 任务后归还状态

- **WHEN** `iagent_spec_explore` 完成 CodeGraph 基础扫描 / 深度分析
- **THEN** 技能 SHALL 在任务收尾执行一次 `iagent codegraph cleanup --json` 并记录摘要
- **AND** MUST NOT 新增用户确认停点

#### Scenario: spec-archive 任务后归还状态

- **WHEN** `iagent_spec_archive` 完成 6.5 归档后 CodeGraph 同步与验证
- **THEN** 技能 SHALL 在收尾执行一次 `iagent codegraph cleanup --json` 并记录清理状态
- **AND** 清理失败仅 WARN 不阻断归档收尾

#### Scenario: spec-bulk-archive 主代理单点归还状态

- **WHEN** `iagent_spec_bulk_archive` 完成 Step 11 批量同步与验证
- **THEN** 仅主代理 SHALL 执行一次 `iagent codegraph cleanup --json`
- **AND** 并行归档子代理 MUST NOT 执行清理

#### Scenario: debug、project-init 与 migration 消费锁阶梯新状态

- **WHEN** 这些技能执行 CodeGraph 调用并捕获 `codegraph-status` / `cleanup` 结论
- **THEN** `stale-cleanable` SHALL 走 `iagent codegraph cleanup` 恰一次 + 重试判定
- **AND** 无 CLI 权限的 migration 只读形态 SHALL NOT 出现 cleanup 指令

#### Scenario: 任务后清理不阻断技能主流程

- **WHEN** 状态归还清理失败或返回 warnings
- **THEN** 技能 SHALL 记 WARN 并继续主流程，MUST NOT 将其表述为已完成清理

### Requirement: workflow / auto-workflow 影响分析后的状态归还

`iagent_workflow` 与 `iagent_auto_workflow` 在 Phase 2.0 影响分析（一次广查询 `codegraph_explore`）结束后 SHALL 执行任务后状态归还，清理陈旧锁产物后再进入后续阶段。

#### Scenario: 影响分析完成后执行清理

- **WHEN** `iagent_auto_workflow` 完成 Phase 2.0 的 `codegraph_explore` 广查询
- **THEN** 流程 SHALL 执行一次 `iagent codegraph cleanup --json` 并记录摘要
- **AND** 清理失败 MUST NOT 阻塞提案阶段

#### Scenario: 只读 MCP 技能不扩白名单

- **WHEN** feature-doc / frontend-skill-gen / backend-skill-gen 使用 CodeGraph MCP
- **THEN** 其 `allowedTools` MUST NOT 新增 `Bash(iagent:*)`
- **AND** 技能正文 SHALL 声明无清理通道时按只读降级处理
