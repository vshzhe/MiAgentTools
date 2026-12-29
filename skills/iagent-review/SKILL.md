---
name: iagent-review
description: "审查代码。当用户要检查代码质量、核对编码规范、审查变更或合并请求时使用；触发词\"代码审查 / review / code review / 检查代码 / 规范核对\"；覆盖前后端、数据库、数据安全与通用安全等 9 个维度，可用于设计 / 实现 / 代码三阶段；NOT for 提案完整性复查（改用 iagent-proposal-review）或迁移一致性检查（改用 iagent-migration-check）。"
allowed-tools: Bash(iagent:*), Bash(git diff:*), Bash(git log:*), Bash(git status:*), Read, Glob, Grep
license: MIT
compatibility: 无特殊依赖，通用环境可用。
metadata:
  author: mi-agent-tools
  type: review
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:49f6c49594177f2bb30658f88247ea1d42e9318ba95513c93b897a8f553d7f8f"
---

审查代码 —— 按 9 个维度检查，只报告经过验证的问题，严重程度分级呈现。

**输入**：`/iagent:review` 后跟审查范围（文件路径、分支名或 PR 标识；可省略，默认审查未提交变更），可选后跟阶段（`design` / `implement` / `code`；省略时按上下文推断，见「阶段判定」）。

**规则基线（强制，三层）**：开始审查前运行 `iagent rules --json --type review` → `always` 层（config context / `CLAUDE.md` / `AGENTS.md`）恒读、`phase` 层（`review.md`，存在时）MUST 读、`onDemand` 层与本次审查范围相关时读；MUST NOT 全量读取全部规则源。源缺失记「不存在」，MUST NOT 只对照 `CLAUDE.md`。

**教训加载**（规则基线后、实质工作前，非阻断）：`iagent lessons list --json --type review`（必要时加 `--scope`）→ 有证据条目**必读**、无证据仅作**参考**；失败记 WARN 标「教训未读」。细则 `Read references/lessons-protocol.md`。

## 审查维度（单一源）

维度定义、检查项与分级规则**只在** `src/core/templates/review-dimensions.ts` 维护；本技能按该源渲染，MUST NOT 另写维度清单副本。逐维检查项细则见 `references/review-dimensions.md`（按需 `Read`）。

| 维度 | 名称 | 覆盖内容 | 默认分级 |
| :--- | :--- | :--- | :--- |
| R1 | 正确性 | 逻辑错误、边界条件、空值与异常分支、状态机完整性 | P0 |
| R2 | 前端实现 | 页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n | P1 |
| R3 | 后端服务 | 请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖 | P1 |
| R4 | 数据库 | SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容 | P1 |
| R5 | 数据安全 | 数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制 | P0 |
| R6 | 通用安全 | 注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理 | P0 |
| R7 | 性能 | 循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略 | P1 |
| R8 | 可维护性与规范 | 命名、职责单一、重复代码、魔法值、规范符合度与文档一致性 | P2 |
| R9 | 兼容性 | 运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容 | P1 |

### 分级

| 分级 | 含义 | 判定范围 | 阻断 |
| :--- | :--- | :--- | :--- |
| P0 | 必须修复 | 正确性缺陷、可被利用的安全漏洞、数据安全违规 | design / implement / code 三阶段均阻断 |
| P1 | 应当修复 | 性能退化、规范违反、契约与兼容性风险 | 仅 code 阶段阻断归档；design / implement 记录 |
| P2 | 建议改进 | 可读性、简化机会 | 全程仅记录，不阻断 |

## 阶段判定（三阶段接入）

审查能力在三阶段被消费，同一维度源、不同接入位置与阻断阈值：

**设计阶段审查（维度单一源 `src/core/templates/review-dimensions.ts`，细则见 `references/review-dimensions.md`）**

- **接入位置**：探索 1.5.5 流程最终确认门同轮呈现 + 提案 5.1.a 压缩自检：读取 `.iagent/scan-baseline.json` 的 `projectType` / `signals.languages` / `build[].facts`（缺失回退 `.iagent/config.yaml` 的 `context`），按 `resolveReviewPlan()` 解析适用性 + 技术栈审查档案，按栈附加检查项检查设计面（数据库表 / 事务 / 索引、API 契约、MVC 分层、鉴权与安全设计、依赖选型）；结论并入既有容器，MUST NOT 新增用户停点
- **阻断阈值**：P0（必须修复） 阻断；其余分级仅记录
- **证据要求**：每条发现 MUST 带 `文件:行`（或制品章节锚点）与触发场景；无证据的发现不计级
- **适用性**：`not-applicable` 维度不计入分母、不判缺陷；判定由 `resolveReviewApplicability()` 给出

审查维度（R1-R9，逐维检查项见 references）：

- **R1 正确性** — 逻辑错误、边界条件、空值与异常分支、状态机完整性
- **R2 前端实现** — 页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n
- **R3 后端服务** — 请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖
- **R4 数据库** — SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容
- **R5 数据安全** — 数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制
- **R6 通用安全** — 注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理
- **R7 性能** — 循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略
- **R8 可维护性与规范** — 命名、职责单一、重复代码、魔法值、规范符合度与文档一致性
- **R9 兼容性** — 运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容

**实现阶段审查（维度单一源 `src/core/templates/review-dimensions.ts`，细则见 `references/review-dimensions.md`）**

- **接入位置**：apply 批调度「批后收束」：批后编译检查通过后，仅审查本批改动文件（增量，禁止全量重扫），并应用命中的技术栈附加检查项
- **阻断阈值**：P0（必须修复） 阻断；其余分级仅记录
- **证据要求**：每条发现 MUST 带 `文件:行`（或制品章节锚点）与触发场景；无证据的发现不计级
- **适用性**：`not-applicable` 维度不计入分母、不判缺陷；判定由 `resolveReviewApplicability()` 给出

审查维度（R1-R9，逐维检查项见 references）：

- **R1 正确性** — 逻辑错误、边界条件、空值与异常分支、状态机完整性
- **R2 前端实现** — 页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n
- **R3 后端服务** — 请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖
- **R4 数据库** — SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容
- **R5 数据安全** — 数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制
- **R6 通用安全** — 注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理
- **R7 性能** — 循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略
- **R8 可维护性与规范** — 命名、职责单一、重复代码、魔法值、规范符合度与文档一致性
- **R9 兼容性** — 运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容

**代码阶段审查（维度单一源 `src/core/templates/review-dimensions.ts`，细则见 `references/review-dimensions.md`）**

- **接入位置**：实现验证桥之后执行 R1-R9 全量终审 + 命中的技术栈附加检查项，保留既有变更关联检测与提案↔实现一致性检查
- **阻断阈值**：P0（必须修复） + P1（应当修复） 阻断；其余分级仅记录
- **证据要求**：每条发现 MUST 带 `文件:行`（或制品章节锚点）与触发场景；无证据的发现不计级
- **适用性**：`not-applicable` 维度不计入分母、不判缺陷；判定由 `resolveReviewApplicability()` 给出

审查维度（R1-R9，逐维检查项见 references）：

- **R1 正确性** — 逻辑错误、边界条件、空值与异常分支、状态机完整性
- **R2 前端实现** — 页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n
- **R3 后端服务** — 请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖
- **R4 数据库** — SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容
- **R5 数据安全** — 数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制
- **R6 通用安全** — 注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理
- **R7 性能** — 循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略
- **R8 可维护性与规范** — 命名、职责单一、重复代码、魔法值、规范符合度与文档一致性
- **R9 兼容性** — 运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容

**阶段判定规则**：显式传入阶段时直接使用；未传入时按上下文判定 —— 由编排器在某阶段内联调用时取该阶段；独立调用且审查未提交变更时取 `code`；审查制品而非代码时取 `design`。

## 执行步骤

1. **确定审查范围与阶段**

   - 用户指定了文件/分支/PR：按指定范围
   - 未指定：运行 `git diff` / `git diff --cached` 审查未提交变更；工作区干净时提示用户指定范围
   - 阶段按「阶段判定规则」确定；`implement` 阶段只审查本批改动文件

2. **解析适用性与技术栈（确定性，强制）**

   - 读取 `.iagent/scan-baseline.json` 的 `projectType`（v3）、`signals.languages` 与 `signals.build[].facts`（`dep:<name>`）；基线缺失时读 `.iagent/config.yaml` 的 `context` 文本作为回退
   - 按 `resolveReviewPlan()` 的同一规则产出「审查适用性计划」：每维 `applicable` / `not-applicable` / `conditional` + 技术栈审查档案（语言 / 框架画像与栈附加检查项）；`candidates` MUST NOT 参与技术栈派生
   - 按 `references/review-dimensions.md` 的「技术栈审查档案」映射表与逐栈附加检查项执行适用维度检查；未知技术栈回退通用 R1-R9 并记 WARN，MUST NOT 误判维度 `not-applicable`
   - `not-applicable` 维度跳过检查、不计入分母、MUST NOT 判为缺陷；项目类型与 context 均不可得时全部 `conditional` 并记 WARN

3. **变更关联检测（条件步骤，流程节点 N17）**

   - 枚举活跃变更：`openspec/changes/` 下非 `archive` 的变更目录（`iagent spec status --json` 可辅助获取变更列表）
   - 对每个活跃变更读取 `proposal.md` 声明影响面（`## Impact` 下影响面分析小节 / `### 直接影响的文件` 小节）与 `tasks.md` 涉及文件（任务正文出现的文件路径），与本次审查范围求交
   - **相交**（声明影响面或 tasks 涉及文件与审查范围有交集）→ 触发步骤 6 的「提案与实现一致性检查」，并在报告中标注关联的变更名
   - **不相交 / 无活跃变更** → 一致性检查点不触发，按 R1-R9 维度审查输出报告，维度行为保持不变（BS-3）
   - 检测本身只读（Glob / Read / `iagent spec status`），MUST NOT 为此修改任何文件

4. **通读代码并逐维检查**

   - 先理解意图再挑毛病：读关联的调用方与被调方
   - 对照项目规则基线（`.iagent/rules/*.md`、`CLAUDE.md`、已有代码风格）而非个人偏好
   - 按 R1-R9 逐维检查，并对命中的技术栈应用 `references/review-dimensions.md` 的栈附加检查项（不得在正文另写副本）；`not-applicable` 维度跳过并记录跳过理由

5. **验证每个发现**

   - **只报告能指出具体行号、并说明触发场景的问题**（什么输入/状态 → 什么错误结果）
   - 拿不准的问题标注"待验证"并说明验证方法，不当作确定结论
   - 无 `文件:行` 或章节锚点的发现 MUST NOT 计入 P0/P1/P2 评级

6. **提案与实现一致性检查（条件步骤，流程节点 N19，仅步骤 3 检出变更关联时执行）**

   以关联变更的 `proposal.md` / `design.md` / `specs/**/*.md` / `tasks.md` 为基准，对实现产出做**语义层**核对，三类核对：

   - **设计决策遵循**：对照 `design.md` 的 Decisions（决策 / 选择 / 理由）——决策在实现中被违背（选型 / 分层与决策相反）→ 报 P1 或 P0（按影响），逐条列出决策条目与实现证据（`文件:行`）及触发场景
   - **场景实现情况**：对照 `specs/**/*.md` 的 `#### Scenario:` 标记——场景在实现 / 测试中无对应处理 → 报 P1："场景未实现：<场景名>"，附场景锚点与检索证据
   - **影响面越界**：对照 `proposal.md` 声明影响面——实现改动越出声明影响面 → 报 P1 并逐条列出越面文件（BS-4 口径）；结构层拦截由 `iagent spec conformance` 承担，本检查点不重复执行

   每条发现 MUST 给出制品锚点（哪个制品哪个小节）与实现证据（`文件:行`）。

   **结构层证据分工（D5）**：`.openspec-tmp/pipeline-<change-name>/conformance-report.md` 存在时，只读其 `**summary**:` 行作为结构层证据输入，语义层结论与结构层结论并列呈现，MUST NOT 重跑结构校验命令；证据缺失（文件缺失或非编排上下文）→ 标注「结构层证据缺失（非阻断）」并继续语义层检查，MUST NOT 伪装已引用、MUST NOT 为此扩权执行写操作。

7. **输出审查报告**

   报告 MUST 落盘 `.openspec-tmp/pipeline-<change-name>/review-report.md`（编排上下文存在时）；独立调用无 pipeline 工作区时，报告直接呈现给用户并在头部注明读取范围。

   报告行格式（九列，逐条发现一行）：

   ```markdown
   | stage | dimension | severity | finding | evidence | status |
   | --- | --- | --- | --- | --- | --- |
   | code | R6 | P0 | <问题描述与触发场景> | <file:line 或章节锚点> | open |
   ```

   汇总行（固定形态，**status 必须为首值**）：

   ```markdown
   **summary**: status=pass|not-applicable|fail, stage=<design|implement|code>, p0=<n>, p1=<n>, p2=<n>
   ```

   - 汇总状态取最差：任一阶段 `fail` → `fail`；全部 `not-applicable` → `not-applicable`；否则 `pass`
   - 同一变更多阶段审查时，按阶段**各追加行**，汇总行取最差值并覆盖写
   - 存量报告缺 `stage` 列 → 视为 `code` 阶段，MUST NOT 判定不可解析
   - 正文与汇总行不一致时以汇总行为唯一判定依据，MUST NOT 引入第二份解析真源
   - 工作区不可写 → 降级到系统临时目录并记 WARN，MUST NOT 因写入失败跳过审查

8. **阻断判定（按阶段阈值）**

   - 达到该阶段阻断阈值的发现（design/implement 为 P0；code 为 P0+P1）→ 在**同一主上下文**按 `fixDiff` 修复并只重跑受影响检查项，循环 ≤3
   - 3 次耗尽仍未通过 → 暂停并报告剩余发现（含 `文件:行`），MUST NOT 静默放行、MUST NOT 新开验证代理或全量重读
   - 未达阈值的发现记录即可，不阻断推进
   - 本技能只审查不改码原则保持不变：修复动作由调用方（编排器或用户）发起，本技能输出待修复项与建议；若调用方要求就地修复，仅修改与其阈值的发现对应的文件

## 阶段收尾自评（教训沉淀）

**教训**（细则 `Read references/lessons-protocol.md`）：触发信号 报告中存在 P0 或 P1 级发现（P2 不写教训）；有教训则一次 `iagent lessons add`，无则直通。失败只 WARN，不阻断。

## 约束

- 只审查不改码：发现问题列出报告，修复需用户确认后衔接 `iagent-workflow`
- 不报告纯风格偏好（引号、空行数量）除非项目规范明确要求
- 维度定义 MUST NOT 在本正文重复书写：调整维度只改 `src/core/templates/review-dimensions.ts`
- MUST NOT 写入凭据值（口令、密钥、令牌、连接串口令段），MUST NOT 写入可直接复现的攻击载荷；安全发现只写 `文件:行`、漏洞类别、触发条件类别与修复方向
- 发现优点也可以简短肯定，但重点是问题
