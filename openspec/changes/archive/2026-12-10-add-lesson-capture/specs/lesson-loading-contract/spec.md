## ADDED Requirements

### Requirement: 阶段收尾自评协议

系统 SHALL 在指定技能的收尾段执行**阶段收尾自评**（D2 / D7）：回顾本阶段是否出现过失败、重试或修复，并在存在可复用教训时自动写入教训条目。自评协议正文 MUST 由单一源 `src/core/templates/lessons-protocol.ts` 渲染，接入技能 MUST 以插值引用，MUST NOT 各自手写副本。

首批接入技能与触发点（D7；MUST 逐字落在对应收尾段）：

| 技能 | 收尾段 | 触发信号 |
| :--- | :--- | :--- |
| `iagent_debug` | Phase 7 验证收尾之后、工作区清理之前 | 根因定位成功且有「症状 → 根因」对 |
| `iagent_spec_apply` | Step 10 统一临时工作区清理之前 | 编译或测试失败后修复成功（含重试） |
| `iagent_spec_verify_proposal` | 评分 PASS 收束段 | 曾 FAIL 的维度修复后 PASS |
| `iagent_review` | 输出审查报告之后 | 存在 CRITICAL / WARNING 级发现（SUGGESTION 不写） |

自评判定为「无教训」时 MUST 直通收尾，MUST NOT 写入空条目、MUST NOT 请求用户确认。

#### Scenario: apply 编译失败后修复成功触发自评

- **WHEN** `iagent_spec_apply` 的编译检查首轮失败、自动修复后 PASS
- **THEN** 在 Step 10 清理前执行自评并写入一条教训，`发现于` 含变更名与阶段标识

#### Scenario: review 仅有 SUGGESTION 不写教训

- **WHEN** `iagent_review` 报告只含 SUGGESTION 级发现
- **THEN** 自评判定为无教训，MUST NOT 写入任何条目

#### Scenario: debug 根因定位成功写入教训

- **WHEN** `iagent_debug` 完成根因定位并修复验证通过
- **THEN** 收尾前写入含「症状 → 根因 → 正确做法」三字段的教训

#### Scenario: 无教训时直通

- **WHEN** 阶段全程无失败、无重试、无修复
- **THEN** 自评后直接进入既有收尾逻辑，不新增文件、不停顿

### Requirement: 教训自动加载协议

系统 SHALL 在技能建立规则基线之后、进入实质工作之前加载相关教训（D6）：调用 `iagent lessons list --json --type <本技能类型> [--scope <glob>]` 获取条目，并按证据强度分级：

| 分级 | 判定 | 使用要求 |
| :--- | :--- | :--- |
| 必读 | `状态` 为 `active` 且 `证据` 非空 | MUST 读取并在执行中遵守 |
| 参考 | `状态` 为 `active` 但 `证据` 为空 | MAY 读取，MUST NOT 作为硬约束（D11） |
| 排除 | `状态` 为 `待合并` / `superseded` | MUST NOT 进入加载集合（除非显式 `--include-inactive`） |

加载 MUST NOT 在技能启动期全量读取整个教训库（D6）；MUST NOT 把教训并入 `iagent rules` 的 `always` / `phase` / `onDemand` 三层。`list` 单次返回 MUST NOT 超过 50 条，超出时 MUST 给出 `truncated: true`（D14）。

#### Scenario: 按技能类型拉取相关教训

- **WHEN** `iagent_spec_apply` 在规则基线后执行 `iagent lessons list --json --type impl`
- **THEN** 只返回 `适用范围` 含 `impl` 或 `*` 的 `active` 条目

#### Scenario: 无证据条目不进必读集合

- **WHEN** 返回条目中某条 `证据` 为空
- **THEN** 该条被标为「参考」，执行中 MUST NOT 作为硬性约束引用

#### Scenario: 非活跃条目默认排除

- **WHEN** 库中存在 `待合并` 与 `superseded` 条目
- **THEN** 默认 `list` 结果不含它们，除非显式传 `--include-inactive`

#### Scenario: 结果截断

- **WHEN** 命中条目超过 50 条
- **THEN** 返回前 50 条并置 `truncated: true`，MUST NOT 一次性全量返回

#### Scenario: 不改变规则三层语义

- **WHEN** 执行 `iagent rules --json --type impl`
- **THEN** 输出的 `sources` 与 `classification` 不含任何 lesson 源，字段结构与改动前一致

### Requirement: 回执字段与读取声明

接入技能的结构化回执 SHALL 支持两个**可选**字段（D6 / D11）：`lessonsRead`（本次加载的教训 id 列表）与 `lessonsWritten`（本次写入的教训 id 列表）。字段缺失 MUST 视为空集合，MUST NOT 导致回执校验失败。

技能 MUST 在读取声明中列出教训加载结果；读取失败时 MUST 记 `warning` 并标注「未读」，MUST NOT 伪装为已读。

#### Scenario: 回执携带写入结果

- **WHEN** `iagent_spec_apply` 写入 1 条教训
- **THEN** 回执含 `lessonsWritten: ["L-4"]`

#### Scenario: 缺字段的回执仍通过校验

- **WHEN** 委派方返回的回执不含 `lessonsRead` / `lessonsWritten`
- **THEN** 回执校验通过，字段按空集合处理并记 `warning`

#### Scenario: 读取失败标未读

- **WHEN** `iagent lessons list` 因权限失败
- **THEN** 技能记 `warning` 并声明「教训未读」，MUST NOT 声称已加载

### Requirement: 接入技能的授权面

接入本协议的 4 个技能（D7）SHALL 在其 `allowedTools` 中具备执行 `iagent lessons` 所需条目。教训写入经 **CLI 通道** `Bash(iagent:*)` 完成（`iagent lessons add` 由 CLI 自身写盘），因此任何技能都 MUST NOT 为教训沉淀而新增 `Write` / `Edit`：

| 技能 | 需具备 | MUST NOT |
| :--- | :--- | :--- |
| `iagent_debug` / `iagent_spec_apply` | `Bash(iagent:*)`（既有） | 为教训沉淀扩权 `Write`（二者本就持有 `Write`，但不得因此改为直接编辑教训文件） |
| `iagent_spec_verify_proposal` / `iagent_review` | `Bash(iagent:*)`（既有） | 新增 `Write` / `Edit` —— 只读语义 MUST 不变 |

条目 MUST 复用既有 `Bash(iagent:*)`，MUST NOT 逐模板手写新字面量。教训写入属**旁路动作**：MUST NOT 触碰变更制品（`proposal.md` / `design.md` / `specs/**` / `tasks.md`），与本技能的只读约束不冲突。

#### Scenario: review 不获得 Write 权限

- **WHEN** 检查 `iagent_review` 的 `allowedTools`
- **THEN** 其中不含 `Write`，只读审查语义不变

#### Scenario: 只读技能经 CLI 写教训

- **WHEN** `iagent_spec_verify_proposal` 在 PASS 收束段判定有教训
- **THEN** 经 `Bash(iagent:*)` 执行 `iagent lessons add` 写入，变更制品字节内容不变

#### Scenario: 空白名单条目复用

- **WHEN** 检查 4 个技能的 `allowedTools`
- **THEN** 执行 lessons 命令所需的 `Bash(iagent:*)` 条目已存在或经共享常量注入，源码中无新增手写字面量

### Requirement: 协议与既有加载契约的边界

本协议的加载动作 SHALL 发生在**规则基线之后**（D6），并 MUST NOT 改变 `rule-loading-protocol.ts` 既有的三层定义、读取顺序与 fallback 语义。`src/core/rule-selection.ts` 的 `classifyRuleSources` 行为、`iagent rules --json` 的输出形状 MUST NOT 因本协议改变。

#### Scenario: 三层归类结果不变

- **WHEN** 对任意类型执行 `classifyRuleSources`
- **THEN** `always` / `phase` / `onDemand` 的判定与 fallback 结果与改动前完全一致

#### Scenario: 加载顺序固定

- **WHEN** 技能执行规则基线与教训加载
- **THEN** 教训加载发生在规则基线建立之后，MUST NOT 提前到启动期

#### Scenario: fallback 语义不变

- **WHEN** 技能类型无对应规则文件，`classification.fallback` 为 `true`
- **THEN** 按常驻基线继续，教训加载照常进行且不影响该 fallback 判定
