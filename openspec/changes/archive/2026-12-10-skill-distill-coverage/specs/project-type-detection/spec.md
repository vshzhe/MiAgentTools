## ADDED Requirements

### Requirement: 项目类型确定性判定

系统 SHALL 提供 `src/core/project-type.ts` 的纯函数判定项目类型，输入为扫描基线（`ProjectScanReport`），输出 `{ primary, confidence, evidence }`。判定 MUST 为确定性（同一输入必得同一输出）、MUST NOT 含 AI 语义判断、MUST NOT 读文件或发起进程（I/O 由调用方注入）。

类型集 MUST 恰为：`cli-tool` / `library` / `frontend-app` / `backend-service` / `web-fullstack` / `monorepo-multi-app` / `legacy-web` / `unknown`。

`evidence` MUST 逐条给出命中的基线信号（信号类别 + 条目 + 判定理由），使「为什么是这个类型」可核对。

#### Scenario: 判定产出类型与证据

- **WHEN** 对含 `package.json` 且 `bin` 字段存在、无 routes、无测试目录的扫描基线调用判定
- **THEN** `primary` SHALL 为 `cli-tool`
- **AND** `evidence` SHALL 至少含一条指向 `signals.build` 中 `package.json` 的条目

#### Scenario: 判定为纯函数且无副作用

- **WHEN** 以同一基线连续调用判定两次
- **THEN** 两次输出的 `primary` / `confidence` / `evidence` SHALL 完全一致
- **AND** 判定过程 MUST NOT 读取文件系统或执行外部命令

### Requirement: 类型判定的输入信号

判定 MUST 只消费扫描基线已有与 v3 新增的确定性信号：`signals.build`（构建标志文件）、`signals.skeleton`（源码骨架）、`signals.routes`（路由声明）、`signals.config`（配置键名）、`signals.docs`（既有文档）、`signals.tests`（测试探针）、`signals.languages`（v3 扩展名文件计数）。

依赖候选（`candidates`）MUST NOT 参与类型判定 —— 候选不等同于实际使用，与既有证据判定纪律一致。

#### Scenario: 依赖候选不参与判定

- **WHEN** 基线 `candidates` 含 `jar` 条目但 `signals.build` 无构建标志文件
- **THEN** 判定 MUST NOT 据此得出 `backend-service` 或任一非 `unknown` 的确定类型
- **AND** 结果 SHALL 为 `unknown` 或命中其他真实信号所得的类型，`evidence` MUST NOT 引用 `candidates`

#### Scenario: 语言分布参与判定

- **WHEN** 基线 `signals.languages` 中 `.java` 与 `.jsp` 计数均大于 0，且 `signals.routes` 含 `web.xml`
- **THEN** 判定 SHALL 将 `legacy-web` 纳入候选并给出对应证据条目
- **AND** `confidence` SHALL 随命中信号数量提升（命中越多置信度不低于命中越少）

### Requirement: 置信度与 unknown 降级

判定 SHALL 输出 `confidence`（`high` / `medium` / `low`），并按以下规则降级：无任何决定性信号、或仅有单一弱信号（如只有 `package.json` 而无 `bin` / 无框架依赖 / 无源码骨架）→ `primary=unknown`。

`unknown` MUST 触发覆盖矩阵的「通用维度集」回退并记 WARN，MUST NOT 阻断蒸馏流程。

#### Scenario: 弱信号降级为 unknown

- **WHEN** 基线只有 `signals.docs` 一条且无构建文件、无骨架、无语言分布
- **THEN** `primary` SHALL 为 `unknown`、`confidence` SHALL 为 `low`
- **AND** 覆盖矩阵 SHALL 返回通用维度集并在报告中记 WARN

#### Scenario: 降级不阻断蒸馏

- **WHEN** 项目类型判定为 `unknown`
- **THEN** 蒸馏 SHALL 继续按通用维度集逐维度采集证据与生成
- **AND** 流程 MUST NOT 因类型未知而失败或提前终止

### Requirement: 扫描基线 v3 与 v2 兼容

`src/core/project-scan.ts` 的 `SCAN_BASELINE_VERSION` SHALL 升为 `3`，`ProjectScanReport` SHALL 新增 `signals.languages`（扩展名 → 文件计数）与 `projectType`（判定结果或 `null`）。写入恒为 v3。

读取 MUST 按 `version` 分支：v2 或缺失字段时 `projectType=null`、`languages=[]`，MUST NOT 报错；`iagent doctor` 与 project-init 第 1 步 MUST 继续可读 v2 基线。

扫描 MUST NOT 因新增语言计数引入目录深度或文件数上限，MUST NOT 读取文件内容（仅按扩展名计数），MUST NOT 破坏既有「配置取值零外泄」不变量。

#### Scenario: v3 基线写入含新增字段

- **WHEN** 执行 `iagent init` 的项目预扫描
- **THEN** 写出的 `scan-baseline.json` SHALL `version=3`
- **AND** SHALL 含 `signals.languages` 与 `projectType` 字段
- **AND** MUST NOT 含任何配置取值

#### Scenario: 旧装机 v2 基线仍可读

- **WHEN** 读取 `version=2`（或无 `projectType` / `languages`）的历史基线
- **THEN** 读取结果 SHALL 置 `projectType=null`、`languages=[]`
- **AND** MUST NOT 抛出错误或令流程失败

#### Scenario: 语言计数不读文件内容

- **WHEN** 扫描遇到超大的源码文件
- **THEN** 语言分布 SHALL 仅按扩展名累加计数
- **AND** MUST NOT 读取该文件内容

### Requirement: 类型判定单一源

项目类型判定的类型集、规则与结论 MUST 只在 `src/core/project-type.ts` 维护。仓库内其他位置（含 `src/core/templates/workflows/test.ts` 的 J1 判定表）MUST NOT 另立第二份项目类型判定规则，SHALL 消费 `project-type.ts` 的结论。

#### Scenario: test 技能消费同一判定

- **WHEN** `iagent_test` 需要判定项目类型以选择测试范式
- **THEN** 其正文 SHALL 引用 `iagent` 侧 `project-type.ts` 的判定结论（经基线或 CLI 输出获得）
- **AND** MUST NOT 保留独立的 Java 类型判定表作为第二真源
