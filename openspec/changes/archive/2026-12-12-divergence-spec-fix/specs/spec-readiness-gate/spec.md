## MODIFIED Requirements

### Requirement: 就绪门第五判定（影响承接）

`buildReadiness` SHALL 在既有四判定（`structure` / `coverage` / `anchors` / `capabilities`）之后保留第 5 判定 `divergence`，语义为**影响承接**：

- `ReadinessCheck.id` SHALL 保持 `'divergence'`（历史字面量，不得更名），`label` SHALL 为 `'影响承接'`
- 判定输入 SHALL 为已解析的 `proposal`（由调用方注入，MUST NOT 在判定内做 I/O），MUST NOT 读取 `exploration.md` 或 `## 需求发散` 段
- 严格度沿用 `isNewChange`：新变更缺承接 → `status='fail'` + `error` 诊断（code `impact-handoff-missing`）；存量变更 → `status='skipped'` + `legacyWarnings`（code `impact-handoff-missing-legacy`）
- `skip_specs` / `legacyJson` 不影响本判定 —— proposal 缺失时按 `fail` 处理（fail-safe）；声明 `skip_specs` 不使本判定降级为 `skipped`
- `ReadinessResult.checks` SHALL 保持 5 项；消费方 MUST 按 `id` 查找或 `every()` 迭代，MUST NOT 依赖数组长度
- **MUST NOT** 改变 D1-D10 维度编号、90% 阈值或总分公式

细则见能力 `divergence-analysis`。

#### Scenario: checks 数组含五项

- **WHEN** 对任一变更加载就绪门结果
- **THEN** `checks` SHALL 含 `structure` / `coverage` / `anchors` / `capabilities` / `divergence` 五项

#### Scenario: CLI --ready 输出含新判定

- **WHEN** 执行 `iagent spec validate --change <name> --ready`
- **THEN** 输出 SHALL 列出 `影响承接` 判定的 pass / fail / skipped 状态
