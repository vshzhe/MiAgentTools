## ADDED Requirements

### Requirement: spec-explore 设计阶段审查技术栈深化

`iagent_spec_explore` 1.5.5 设计阶段审查镜头 SHALL 在原有 R1-R9 维度骨架基础上，读取 `.iagent/scan-baseline.json` 的 `projectType`、`signals.languages` 与 `build[].facts`（缺失时读 `.iagent/config.yaml` 的 `context`），按适用性 + 技术栈审查档案执行设计阶段检查（数据库表 / 事务 / 索引设计、API 契约、MVC 分层、鉴权与安全设计、依赖选型），结论并入既有 `## Decisions` / `## 边界场景` / `## Pending` 容器；MUST NOT 新增用户停点或 GATE 标记；`references/review-dimensions.md` 附带技术栈检查项。

#### Scenario: 探索正文含设计阶段技术栈适配指令
- **WHEN** 生成 `iagent-spec-explore` 技能正文
- **THEN** 1.5.5 段包含读取扫描基线、解析适用性与技术栈审查档案、按适用维度检查设计面的指令

#### Scenario: 探索阶段不新增停点或门
- **WHEN** 检查 `iagent-spec-explore` 正文
- **THEN** GATE 标记数量不因本次变更增加，且设计阶段审查仍写明「不新增停点」

### Requirement: spec-propose 设计阶段自检覆盖全适用维度

`iagent_spec_propose` 5.1.a.1 设计阶段审查自检 SHALL 从仅 R5 + R9 扩展为按适用性 + 技术栈检查全部适用维度的设计面（含 R1 正确性、R2 前端、R3 后端 / MVC 分层、R4 数据库、R5 数据安全、R6 通用安全、R7 性能、R8 规范、R9 兼容），`not-applicable` 维度跳过；P0 就地修正后重跑 ≤3，MUST NOT 新增用户确认门；主 SKILL 正文保持 ≤500 行且 ≤24,000 字符。

#### Scenario: 提案自检覆盖全适用维度与技术栈
- **WHEN** 生成 `iagent-spec-propose` 技能正文
- **THEN** 5.1.a.1 写明按适用性解析与技术栈审查档案检查全部适用维度，`not-applicable` 跳过且不新增用户确认门

#### Scenario: 提案主文件符合尺寸预算
- **WHEN** 生成 `iagent-spec-propose` 技能文件
- **THEN** 行数 ≤500 且字符数 ≤24,000

### Requirement: spec-verify-proposal 技术栈检测统一基线

`iagent_spec_verify_proposal` SHALL 将技术栈检测改读 `.iagent/config.yaml` 与 `.iagent/scan-baseline.json`（`projectType` / `signals.languages` / `build[].facts`），MUST NOT 再以 `openspec/config.yaml` 作为当前配置路径；技术栈画像 MUST 与 `review-stacks` 的确定性映射一致（缺失基线回退 context 关键词并记 WARN）；详细检测细则下沉 references，主 SKILL 正文保持 ≤500 行且 ≤24,000 字符。

#### Scenario: 验证门技术栈检测改读统一基线
- **WHEN** 生成 `iagent-spec-verify-proposal` 技能正文
- **THEN** 技术栈检测段引用 `.iagent/config.yaml` 与 `.iagent/scan-baseline.json`，不再把 `openspec/config.yaml` 作为当前配置路径

#### Scenario: 验证门主文件符合尺寸预算
- **WHEN** 生成 `iagent-spec-verify-proposal` 技能文件
- **THEN** 行数 ≤500 且字符数 ≤24,000
