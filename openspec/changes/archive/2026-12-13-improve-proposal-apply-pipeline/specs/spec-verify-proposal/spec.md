## ADDED Requirements

### Requirement: 提案验证门收敛为语义评分层

`iagent_spec_verify_proposal` SHALL 只承担**语义评分**职责：D1-D5 核心维度、D6-D10 条件维度的语义判定，以及总分计算与 PASS/FAIL 处置。

**确定性判定 MUST 下沉 CLI**：结构完整、覆盖完整（Requirement → 任务、Scenario → `[测试]` 任务）、锚点齐备、能力对齐、影响承接、三层一致性 SHALL 由 `iagent spec validate --ready` 与 `iagent spec conformance` 承担；本技能 MUST NOT 重复实现这些检查，MUST 消费其结论作为评分证据输入（如 CLI 结论与语义判定冲突，SHALL 以确定性结论为准并留痕）。

**D1-D10 维度编号与总分公式 MUST NOT 改变**（`verify-checklist.ts` 单一源）；阈值 SHALL 经插值渲染，MUST NOT 在技能正文写着字面量 `90%` 作为唯一权威（可引用插值结果或写「统一阈值」并指向单一源）。

**结构判定细则不得复制**：技能正文 MUST NOT 重写 CLI 已覆盖的结构校验规则（如字段级缺失诊断清单）；可保留维度语义描述与评分细则，但 MUST 标注其确定性部分由 CLI 判定。

#### Scenario: 消费 CLI 确定性结论

- **WHEN** 运行本技能评分且 `.iagent` 环境可运行 `iagent spec validate --ready --json`
- **THEN** 结构 / 覆盖 / 锚点 / 能力 / 影响承接结论 SHALL 取自 CLI 输出
- **AND** MUST NOT 在技能内重跑一套等价的确定性判定

#### Scenario: 确定性结论优先于语义

- **WHEN** CLI 判 `fail` 而语义判定认为通过
- **THEN** 评分 SHALL 采用 CLI 结论并记 WARN
- **AND** 报告 SHALL 列出冲突项与证据

#### Scenario: 阈值来自单一源

- **WHEN** 生成该技能的正文
- **THEN** 90% 阈值与维度编号 SHALL 由 `verify-checklist.ts` 插值渲染
- **AND** MUST NOT 在技能正文中另写第二份可执行阈值

### Requirement: proposal-review 深度复查不重复量化评分

`iagent_proposal_review` SHALL 为提案验证的**深度复查层**：只做深度代码库探索、多维完整性 / 合规复查与遗漏场景补充，MUST NOT 重复 D1-DN 量化评分。

- 技能 SHALL 优先读取 `iagent_spec_verify_proposal` 的回执 `reportPath` 作为输入，标注 `dependsOn: [reportPath]`；
- 对报告已覆盖的维度 SHALL 只做增量核对，MUST NOT 重跑 D1-D10 评分；
- 技能正文 MUST NOT 含独立的「量化评分」阶段或总分公式副本；
- 报告缺失 / 不可读时 SHALL 退化为独立全量语义复查并记 WARN，MUST NOT 伪造评分。

#### Scenario: 消费 verify-proposal 报告

- **WHEN** 存在 `iagent_spec_verify_proposal` 的报告且可读
- **THEN** 本技能 SHALL 以该报告为输入做增量复查
- **AND** MUST NOT 重跑 D1-D10 量化评分

#### Scenario: 无独立评分阶段

- **WHEN** 审阅本技能正文
- **THEN** MUST NOT 存在独立的量化评分阶段或总分公式副本
- **AND** 评分职责 SHALL 指向 `iagent_spec_verify_proposal`

#### Scenario: 报告缺失时降级

- **WHEN** verify-proposal 报告缺失或不可读
- **THEN** 技能 SHALL 退化为独立全量语义复查并记 WARN
- **AND** MUST NOT 伪造量化评分结论
