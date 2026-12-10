## ADDED Requirements

### Requirement: 维度集合定义

系统 SHALL 在 `src/core/skill-coverage.ts` 定义项目技能的 8 个维度，作为分域单位的单一真源：

| 维度 id | 名称 | 覆盖内容 |
| :--- | :--- | :--- |
| `domain` | 领域模型与业务规则 | 术语、核心实体、业务规则与不变量、关键状态机 |
| `architecture` | 架构与模块边界 | 分层、模块职责、依赖方向、接口深度与接缝 |
| `data-contracts` | 数据与接口契约 | 存储结构（表/集合/文件）、API/RPC/CLI 的请求响应契约、迁移约定 |
| `frontend` | 前端实现 | 页面骨架、组件、交互、设计令牌、文案与 i18n、表格分页弹窗 |
| `service` | 服务端实现 | 请求处理、事务、校验、鉴权落点、错误处理 |
| `integration` | 外部集成 | 三方库、HTTP/RPC/MQ/缓存/定时任务、重试与超时 |
| `testing` | 测试策略 | 框架、层级、fixture、mock、断言与命名约定 |
| `build-release` | 构建与发布 | 构建命令、环境变量类别、打包、版本与发布流程 |

每个维度 SHALL 声明 `label`、`owner`（执行者）、`focusPoints`（关注点清单，逐条为该维度内必须回答的检查项）。

#### Scenario: 维度集合恰为 8 个且 id 唯一

- **WHEN** 读取 `skill-coverage.ts` 的维度定义
- **THEN** 维度数量 SHALL 为 8，id SHALL 恰为上述集合
- **AND** MUST NOT 存在重复 id 或未在上表登记的自定义维度

#### Scenario: 每个维度带关注点

- **WHEN** 读取任一维度定义
- **THEN** 该维度 SHALL 含非空 `focusPoints`（≥2 条）
- **AND** 每条关注点 SHALL 描述可核对的检查项而非泛化表述

### Requirement: 覆盖矩阵（项目类型到维度适用性）

覆盖矩阵 SHALL 为「项目类型 × 维度 → {status, owner, focusPoints}」的确定性映射，由纯函数 `resolveCoverage(projectType)` 返回：

- `applicable`：该维度对本项目类型适用，须逐关注点采集证据并生成技能
- `not-applicable`：该维度不适用，须写出探测依据
- `conditional`：依证据决定（如 `frontend` 对 `web-fullstack` 适用，对 `backend-service` 视是否有静态资源判定）

矩阵 MUST 覆盖 `project-type-detection` 的 8 个类型；`unknown` SHALL 返回通用维度集（全部维度为 `conditional`）。

#### Scenario: 纯 CLI 项目不适用前端维度

- **WHEN** `projectType=cli-tool`
- **THEN** `frontend` SHALL 为 `not-applicable` 并给出依据（无页面/路由/UI 依赖信号）
- **AND** `service` SHALL 为 `conditional` 或 `not-applicable`（视是否有长驻服务进程）

#### Scenario: 全栈项目维度全部适用

- **WHEN** `projectType=web-fullstack`
- **THEN** `frontend` / `service` / `data-contracts` / `architecture` / `testing` / `build-release` SHALL 为 `applicable`
- **AND** `domain` 与 `integration` SHALL 按证据为 `applicable` 或 `conditional`

#### Scenario: monorepo 取各 app 判定并集

- **WHEN** `projectType=monorepo-multi-app`
- **THEN** 覆盖矩阵 SHALL 取各 app 判定结果的并集（任一 app 判为适用即适用）
- **AND** 判定冲突时 SHALL 取证据更强的判定并记 WARN

#### Scenario: 未知类型回退通用维度集

- **WHEN** `projectType=unknown`
- **THEN** `resolveCoverage` SHALL 返回全部 8 维度为 `conditional`
- **AND** SHALL 标注回退原因

#### Scenario: 矩阵为纯函数

- **WHEN** 对同一项目类型连续调用 `resolveCoverage` 两次
- **THEN** 两次返回 SHALL 深度相等

### Requirement: 覆盖清单落盘与读取

蒸馏 SHALL 落盘 `.iagent/skill-coverage.json`，结构为 `{ version, projectType, confidence, generatedAt, dimensions: [{ id, status, path?, reason? }] }`，其中 `status` ∈ `generated` / `not-applicable` / `skipped` / `failed` / `legacy`。

写入 MUST 为确定性（同一维度结论顺序稳定）；写失败记 WARN，MUST NOT 阻断蒸馏。文件为**本机产物**（随 `.iagent/` 不入库）。

#### Scenario: 蒸馏结束落盘覆盖清单

- **WHEN** 第 11 步全部维度处理完毕
- **THEN** SHALL 写出 `.iagent/skill-coverage.json`
- **AND** 每个适用维度的 `status` SHALL 为 `generated`，并给出 `path`
- **AND** 不适用维度的 `reason` SHALL 为探测依据

#### Scenario: 覆盖清单写失败不阻断

- **WHEN** 写 `.iagent/skill-coverage.json` 失败（如权限）
- **THEN** SHALL 记 WARN 并继续汇总报告
- **AND** MUST NOT 回滚已生成技能文件

### Requirement: 覆盖复核（确定性）

系统 SHALL 提供覆盖复核纯函数，输入覆盖清单与技能枚举结果，输出 `{ projectType, expected[], missing[], notApplicable[], legacy[] }`：

- `expected`：矩阵判定为 `applicable` 或 `conditional` 且实际已生成的维度
- `missing`：矩阵判定适用但既无产物也无 `not-applicable` 依据的维度
- `notApplicable`：矩阵判定不适用且有依据的维度
- `legacy`：不在 8 维度集合内、但存在于配置或目录的存量技能

`missing` 非空时 SHALL 记 WARN；MUST NOT 判定为流程失败（非阻断）。

#### Scenario: 适用维度缺少产物报缺口

- **WHEN** 覆盖清单中 `data-contracts` 判为 `applicable` 但无对应技能条目且无依据
- **THEN** 复核结果 `missing` SHALL 含 `data-contracts`
- **AND** 输出 SHALL 记 WARN 并给出期望路径

#### Scenario: 存量侧别技能归入 legacy

- **WHEN** 配置中存在 `frontend-design` / `backend-design` 等非维度技能
- **THEN** 复核结果 `legacy` SHALL 列出其名称与路径
- **AND** MUST NOT 将其计入 `missing` 或 `expected`

#### Scenario: 覆盖清单缺失时降级

- **WHEN** `.iagent/skill-coverage.json` 不存在或不可解析
- **THEN** 复核 SHALL 退化为「按配置条目存在性 + WARN」
- **AND** MUST NOT 阻断调用方

### Requirement: 维度关注点与证据采集深度

`skill-coverage.ts` SHALL 为每个维度提供关注点清单；`skill-distill.ts` SHALL 提供共享的「证据采集深度」协议，吸收仓库内 `iagent_feature_doc` 的分层扫描与字段级契约要求：

- 分层扫描：入口（路由/命令/页面）→ 业务处理 → 数据访问 → 存储，逐层给 `文件:行`
- 字段级契约：请求/响应或参数/返回的字段、类型、必填、默认值
- 覆盖完整性：方法级（含非公开）与分支级覆盖要求，禁止「等 / 大致 / 相关」类概括
- 反幻觉：每条结论须有代码证据，未确认标 `[待确认]`

关注点与采集深度 MUST 只在单一源维护，两个生成侧与编排侧 SHALL 插值引用。

#### Scenario: 关注点逐条回答

- **WHEN** 生成维度技能
- **THEN** 该维度 `focusPoints` 的每一条 SHALL 在技能中对应一个可核对的小节或规则行
- **AND** 无证据的关注点 SHALL 写入 `## 不适用项` 并附探测依据

#### Scenario: 证据采集复用 feature-doc 深度

- **WHEN** 采集 `data-contracts` 或 `service` 维度证据
- **THEN** SHALL 按分层扫描逐层给出 `文件:行`
- **AND** 契约字段 SHALL 逐字段列出类型与必填性
- **AND** MUST NOT 使用概括性表述替代逐条列举
