## RENAMED Requirements

- FROM: `### Requirement: 就绪门第五判定（需求发散）`
- TO: `### Requirement: 就绪门第五判定（影响承接）`

## MODIFIED Requirements

### Requirement: 确定性就绪门

系统 SHALL 提供 `iagent spec validate --ready`，由 `src/core/spec/validation/readiness.ts` 的纯函数实现**五类确定性判定**：结构完整、覆盖完整、锚点齐备、能力对齐、影响承接。该判定 MUST NOT 含 AI 语义判断。

判定复用既有纯函数，MUST NOT 另立第二套解析或覆盖算法：

| 判定 | 内容 | 复用 |
| :--- | :--- | :--- |
| 结构完整 | 四类制品存在且无 `error` 级诊断 | `validateParsedChange` |
| 覆盖完整 | 每个 Requirement 有承接任务、每个 Scenario 有 `[测试]` 任务 | `buildConformance` |
| 锚点齐备 | 影响面三锚点存在且非空 | `anchors.ts` |
| 能力对齐 | `proposal.md` 声明的能力与 `specs/<capability>/` 目录逐一对应 | `parseProposal` |
| 影响承接 | `proposal.md` 的 `## Impact` 下存在非占位承接内容 | `parseProposal`（不再读 `exploration.md`） |

诊断 MUST 沿用 `ArtifactDiagnostic`（`filePath` + `line` + `code`）；FAIL 输出 MUST 逐条可定位，MUST NOT 仅给出计数或百分比。

第 5 判定的 `id` SHALL 保持 `'divergence'`（历史字面量，避免下游断链），`label` 为 `'影响承接'`。判定 MUST NOT 读取或校验探索产物的 `## 需求发散` 段。

#### Scenario: 全部判定通过

- **WHEN** 四类制品齐备、覆盖完整、锚点齐备、能力目录对齐且 proposal 含影响承接内容
- **THEN** `validate --ready` SHALL 返回 `valid=true` 且退出码为 0
- **AND** 输出 SHALL 含五类判定的逐项结论

#### Scenario: 覆盖不足时逐条定位

- **WHEN** 某 Scenario 无 `[测试]` 任务覆盖
- **THEN** `validate --ready` SHALL 返回 `valid=false`、退出码非 0
- **AND** 诊断 SHALL 逐条列出 `<capability> / <Requirement> / <Scenario>` 与所在 `filePath:line`

#### Scenario: 能力声明与 specs 目录不一致

- **WHEN** `proposal.md` 声明能力 `a`、`b`，但 `specs/` 下只有 `a/spec.md`
- **THEN** 就绪门 SHALL 报 `capability-without-spec` 诊断并指明缺失能力名
- **AND** 反之 `specs/` 下有未在 Capabilities 声明的目录 SHALL 报 `spec-without-capability`

#### Scenario: 与 partial 模式互斥

- **WHEN** 同时传 `--ready` 与 `--partial`
- **THEN** 命令 SHALL 报参数冲突诊断并返回非零退出码
- **AND** MUST NOT 静默选择其中一种语义

#### Scenario: 缺少影响承接判 fail

- **WHEN** `## Impact` 下既无 `### Impact Analysis` 条目也无 `### 直接影响的文件` 条目
- **THEN** 第 5 判定 SHALL 报 `impact-handoff-missing` 诊断并使 `valid=false`

#### Scenario: 判定 id 与项数保持稳定

- **WHEN** 读取 `validate --ready` 的 JSON 输出
- **THEN** `checks` SHALL 含 `structure` / `coverage` / `anchors` / `capabilities` / `divergence` 五项且 `id` 字面量不变

### Requirement: 就绪门第五判定（影响承接）

`buildReadiness` SHALL 在既有四判定（`structure` / `coverage` / `anchors` / `capabilities`）之后保留第 5 判定 `divergence`，语义为**影响承接**：

- `ReadinessCheck.id` SHALL 保持 `'divergence'`（历史字面量，不得更名），`label` SHALL 为 `'影响承接'`
- 判定输入 SHALL 为已解析的 `proposal`（由调用方注入，MUST NOT 在判定内做 I/O），MUST NOT 读取 `exploration.md` 或 `## 需求发散` 段
- 严格度沿用 `isNewChange`：新变更缺承接 → `status='fail'` + `error` 诊断（code `impact-handoff-missing`）；存量变更 → `status='skipped'` + `legacyWarnings`（code `impact-handoff-missing-legacy`）
- `skip_specs` / `legacyJson` 维持既有豁免口径（proposal 或 specs 缺失时 `skipped`）
- `ReadinessResult.checks` SHALL 保持 5 项；消费方 MUST 按 `id` 查找或 `every()` 迭代，MUST NOT 依赖数组长度
- **MUST NOT** 改变 D1-D10 维度编号、90% 阈值或总分公式

细则见能力 `divergence-analysis`。

#### Scenario: checks 数组含五项

- **WHEN** 对任一变更加载就绪门结果
- **THEN** `checks` SHALL 含 `structure` / `coverage` / `anchors` / `capabilities` / `divergence` 五项

#### Scenario: CLI --ready 输出含新判定

- **WHEN** 执行 `iagent spec validate --change <name> --ready`
- **THEN** 输出 SHALL 列出 `影响承接` 判定的 pass / fail / skipped 状态
