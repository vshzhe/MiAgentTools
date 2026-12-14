## MODIFIED Requirements

### Requirement: 测试证据文件契约

apply 与 debug SHALL 在测试执行后写入 `.openspec-tmp/pipeline-<change-name>/test-report.md`。证据文件 MUST 含固定列 `change` / `command` / `exitCode` / `passCount` / `failCount` / `status` / `scope` / `timestamp` / `reason`，并以 `**summary**: status=<pass|fail|not-applicable|disabled>, commands=<n>, totalPass=<n>, totalFail=<n>` 行汇总。

当变更启用了 UI 自动操作层（`testGate.uiVerification=true` 或 `tasks.md` 含 `[UI测试]` 任务）时，证据文件 SHALL 追加独立小节「UI 自动操作层」，逐行给出「步骤 / 操作 / 预期 / 实际 / 证据」；该小节的结论 MUST NOT 改变 `**summary**:` 行的字段与取值域，也 MUST NOT 计入单元测试的 `totalPass` / `totalFail`。

非执行终态（`not-applicable` / `disabled` / `blocked`）MUST 使用 `-` 占位并写明固定原因；UI 层的 `blocked`（运行时缺失 / 应用不可访问）MUST 在 UI 小节内写明具体原因与排查指向，MUST NOT 表述为「测试通过」。证据文件 MUST 保留至归档收尾。

#### Scenario: 测试证据产出

- **WHEN** apply 或 debug 完成测试执行
- **THEN** `test-report.md` 存在且含固定列与 `**summary**:` 行，handoff 包 `## 阶段结论` 追加 `test` 行

#### Scenario: 无框架记不适用

- **WHEN** 项目未配置测试框架
- **THEN** 证据记录 `status=not-applicable` 与固定原因，MUST NOT 表述为「测试通过」

#### Scenario: UI 层证据追加且汇总行不变

- **WHEN** 变更启用 UI 层并执行了页面操作
- **THEN** `test-report.md` SHALL 含「UI 自动操作层」小节与逐条步骤证据，`**summary**:` 行格式与取值域保持不变，UI 结果不计入单元测试计数

#### Scenario: UI 层被阻断时如实记录

- **WHEN** UI 层因运行时缺失或应用不可访问而未执行
- **THEN** UI 小节 MUST 记录 `blocked` 与具体原因，且 MUST NOT 影响 `**summary**:` 的判定口径

#### Scenario: UI 层断言失败阻断

- **WHEN** UI 层已执行且页面操作或可见结果断言失败
- **THEN** 测试门 MUST 判为范围内失败并阻断归档，修复重试预算与既有测试门一致（≤3）
