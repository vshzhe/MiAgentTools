## 强制检查点体系（delegated 模式）

用**宿主待办工具（可用时）**初始化跟踪；宿主不提供待办工具时以文字清单跟踪：`[{"content": "Phase 1: Exploration", "status": "in_progress"}, {"content": "Phase 2: Proposal", "status": "pending"}, {"content": "Phase 3: Verification", "status": "pending"}, {"content": "Phase 4: Implementation", "status": "pending"}, {"content": "Phase 5: Archive", "status": "pending"}]`

### 1.1 创建探索文件（强制检查点）

**⚠️ 强制：Phase 1 开始时执行文件创建检查点**

用户调用本命令时，系统 MUST 先创建探索文件再继续：

```bash
# Determine keyword from user's topic
# Pattern: <keyword>-explore-<sequence>.md
# Example: "add user authentication" -> user-auth-explore-001.md
```

**文件创建过程**：

1. 从用户主题中**提取关键词**
   - 转为 kebab-case（最多 50 字符）
   - 提取失败时默认用 "explore"

2. **确定序号**
   - 在 `openspec/explorations/` 中查找该关键词的最大序号
   - 序号递增（001、002 等）

3. **处理文件名冲突**
   - 文件已存在时序号递增
   - 重试 3 次后仍冲突时追加时间戳后缀
   - 记录冲突解决过程以便追溯

4. **创建文件于**：`openspec/explorations/<keyword>-explore-<sequence>.md`

5. **校验文件创建结果**
   - 检查文件存在且可写
   - 校验失败时中止并报告错误
   - 向用户记录创建状态

**强制检查点**：
- 没有有效探索文件时，系统 MUST NOT 进入追问环节
- 文件创建失败时，系统 MUST 停止并报告错误
- 系统 MUST 告知用户文件创建状态

使用 `path.join()` 保证跨平台兼容。

**任务跟踪**：用 Phase 1 的条目初始化宿主待办工具（可用时）；无待办工具时以文字清单跟踪：
```
- [ ] Phase 1: 创建探索文件
- [ ] Phase 1: 项目规则基线
- [ ] Phase 1: 项目技能基线
- [ ] Phase 1: 提示词校验门
- [ ] Phase 1: CONTEXT.md 检查
- [ ] Phase 1: 关键词检测与分析
- [ ] Phase 1: Grill-with-docs 追问
- [ ] Phase 1: 完成检测与确认
```

### 1.1.1 / 1.1.1.5 / 1.1.1.6 项目规则基线、项目技能基线与项目现实基线（强制检查点）

> 完整步骤见 `references/exploration-baseline.md`（执行本步前 MUST 先 Read）；三层读取细则见 `references/dynamic-rule-loading.md`；项目知识源路由、代码事实核对与复用护栏见 `references/project-grounding.md`（1.1.1.6 执行前 MUST 先 Read）。

### 1.1.2 提示词校验门（强制检查点）

**⚠️ 强制：本门在任何探索动作之前执行，不得跳过。**

**门的校验对象是用户最终提供的需求描述**：调用未携带主题时，先交互收集主题描述，再以收集后的描述执行本门，MUST NOT 对空输入执行校验。

> 门细则单一源：`src/core/templates/prompt-gate.ts`（`PROMPT_GATE_FULL`，与 `references/prompt-gate.md` 同源）；**执行本门时 MUST 先 Read `references/prompt-gate.md`**，本协议不再内联全文。

**本技能内的执行要求**：

- 门的位置固定在此处：探索文件已创建（1.1），而 CONTEXT.md 检查（1.1.5）、代码库扫描（1.2.1）与 grill 追问（1.3）均在其后
- 不明确分支的确认门是**澄清门（确认 WHAT）**：用户确认或修改前 MUST NOT 推进到 1.1.5 及之后的任何步骤
- 校验结论（原始提示词 + 确认后的提示词基线）写入探索文件 1.2 结构中的 `## 提示词基线` 段

### 1.1.5 CONTEXT.md 启动检查（强制检查点）

**⚠️ 强制：Phase 1 开始时、追问开始之前执行 CONTEXT.md 检查**

1. 用 Glob 或 Read 工具**检查 `openspec/CONTEXT.md` 是否存在**
2. **若存在**：读取全部既有术语并注入 exploration.md 术语表 段
   - 所有提问沿用既有术语（不重新定义）
3. **若不存在**：在 exploration.md 术语表 段记录"无既有术语表 — 将在探索中创建"
   - 标记任务跟踪项：`- [ ] Phase 1: 创建 CONTEXT.md`

**强制检查点**：
- 进入 1.3 追问之前，系统 MUST 检查 CONTEXT.md 是否存在
- CONTEXT.md 存在时，MUST 在首次提问前把术语载入 exploration.md

### 1.2 初始化结构化格式

> 完整结构化模板（含 `## 功能实现细节` 段）见 `references/exploration-structure.md`（执行本步前 MUST 先 Read）。

### 1.2.0.5 能力级探索记忆注入（强制检查点）

**⚠️ 强制：追问开始之前注入能力级探索记忆**

结构化格式初始化之后：

1. 从用户主题与变更涉及文件**推断涉及能力**（允许多个命中）
   - 用 Glob 工具扫描 `openspec/specs/` 获取模块名，主题关键词与模块名匹配
   - 若已知变更涉及文件路径，同时匹配其所属能力目录（`openspec/specs/<capability>/`）
   - 无匹配能力时记录「未匹配到能力记忆索引 — 全新探索」并继续

2. **检测能力记忆文件**
   - 对每个涉及的能力 `<capability>`，检查 `openspec/specs/<capability>/explorations.md` 是否存在（用 `path.join()`）

3. **注入记忆（文件存在时）**
   - 读取命中能力的 `explorations.md`，**只提取**相关 Decisions / 术语 / 边界场景 / Codebase Findings 要点（MUST NOT 整文件粘贴或注入过程性内容）
   - 标有 `已过时（由 <change-name> 取代）` 的段落仅作历史参考 — 取代它的变更的决策才是当前有效决策
   - 历史结论与当前代码事实冲突时，MUST 写入 `## Pending > ### Unresolved Decisions` 待用户裁决，MUST NOT 静默采信
   - 把摘要写入 exploration.md 的 `## Codebase Findings` 段下 `### Capability Exploration Memory (injected)` 子段，逐条注明能力名与来源路径 `openspec/specs/<capability>/explorations.md`

4. **无记忆文件时**
   - 记录："无能力级探索记忆 — 全新探索"
   - 按常规探索继续

**强制检查点**：
- 进入追问之前，系统 MUST 执行能力记忆检测
- 首次提问前，注入的记忆 MUST 反映到 exploration.md

### 1.2.1 ~ 1.2.4 CodeGraph 扫描与深度分析（含 1.2.2.5 探索深度分级）

> 完整步骤见 `references/exploration-codegraph.md`；多项目扫描细则见 `references/multi-project-scan.md`（执行本步前 MUST 先 Read）。

### 1.3 Grill-With-Docs 追问

> 完整 grill 问题库与 L1-L5 细则（含批量确认规则）见 `references/grill-playbook.md`；执行 1.3 前 MUST 先 `Read` 该文件。

### 1.4 关键词检测与分析

> 完整关键词分析与实现深潜细则见 `references/deep-analysis.md`；执行 1.4 前 MUST 先 `Read` 该文件。

### 1.5 更新探索文件

**每轮交流之后，按顺序执行以下步骤**：

**Step 1 — 写入 CONTEXT.md（术语已定则强制）**：
- 本轮若敲定某术语，MUST 立即写入 `openspec/CONTEXT.md`
- 使用格式：`**<Term>**: <definition>\\n_Avoid_: <synonyms>`
- CONTEXT.md 不存在时，此时惰性创建

**Step 2 — 更新 exploration.md 各段**：

| 内容类型 | 段落 |
|--------------|---------|
| 用户原始输入 | Background |
| 分析结果（若已运行） | Analysis |
| 已定术语（来自 CONTEXT.md） | 术语表 |
| AI 提问 + 用户回答 | Questions |
| 新建的 ADR | 架构决策 |
| 构造的边界场景 | 边界场景 |
| 已确认的选择 | Decisions |
| 未决项 | Pending |

使用 Markdown 格式，语法规范。

### 1.5.5 功能流程图与流程最终确认门（强制检查点）

**⚠️ 强制：探索分析完成后必须强制产出功能流程图，并经流程最终确认门确认后才进入 1.6。**

触发点：1.3 grill L1-L5 与 1.4 关键词分析均已执行、1.5 探索文件已更新之后。本制品是**强制产出**——不因"本次判定无流程"而跳过，也 MUST NOT 留空。

**纸迹三项校验（1.5.5 前置，强制）**：在呈现流程图与执行流程最终确认门**之前**校验三项纸迹产物：

1. `## Decisions` 非空，或段内写有固定字面量 `无决策`
2. `## 术语表` 非空，或段内写有固定字面量 `无新术语`
3. `## 架构决策` 有 ADR 记录，或段内写有固定字面量 `无 ADR` 并已复核 ADR 三条件

**实现细节完整性核对（1.5.5 前置，强制）**：同步核对探索产物 `## 功能实现细节` 段：按功能点清单逐项确认实现要素与证据位置（`文件:行` 或 `[新建]`/`[推断]`/`[待确认]`）齐备；维度不适用时须有显式「无」。缺项 MUST 并入本节流程最终确认门呈现（给出「补写 / 显式声明无」两种处置），MUST NOT 新增阻塞确认门或单独用户停顿；存量探索文件无该段时记 WARN 并按「无」处理，MUST NOT 阻断或回溯迁移。

**探索产物自检（1.5.5 前置，强制；与纸迹三项校验、实现细节完整性核对同轮）**：

1. **结构**：`## Decisions` 每条非空决策带稳定编号 `D<n>` 且附证据链（`文件:行` 或 类.方法；推断项标 `[推断]` / `[待确认]`），无证据且未标注者计缺项（存量无 id 时记 WARN 并提示补写 / 显式声明无）；
2. **证据锚点**：关键结论带 `文件:行`（或 类.方法）证据，或标 `[新建]` / `[推断]` / `[待确认]`；无法追溯证据且未标注者计缺项；
3. **术语同步**：`## 术语表` 中的术语已同步到 `openspec/CONTEXT.md`（同名定义不一致须已显式裁决）；
4. **硬约束来源**：`## 硬约束` 每行带 `source: D<n>` 且对应 `D<n>` 存在于 `## Decisions`；段内写有固定字面量 `无硬约束` 为合法终态（MUST NOT 判缺项）；
5. **Pending 呈现**：`## Pending` 中未决项（`### Unresolved Decisions` 非空、`### Business Validation` 存在未回答问题、或正文含未消解的 `[待确认]`）MUST 在流程最终确认门中逐条列出并等待用户处置，MUST NOT 静默忽略；`### For Phase 2 Impact Analysis` 符号清单是 Phase 2 交接输入，不要求回答、不列入未决项、不阻断完成判定；
6. **流程图-实现细节一致性**：`## 功能流程图` 每个节点的证据位置 MUST 非空，并与 `## 功能实现细节` 按功能点的证据一致（缺对应行须显式声明「无」）。
7. **项目现实基线**：`## 项目现实基线` 每条 C 约束有文档来源与代码证据（或 `待建立`），已存在的知识源均有已读 / 未读理由；`## 功能实现细节 > ### 复用与约定` 每个功能点有复用结论（无既有封装时写「无」并说明理由）。

缺项 MUST **并入既有流程最终确认门呈现**（逐条列出并给出「补写 / 显式声明无」处置），MUST NOT 新增阻塞确认门或单独用户停顿；自检通过时 `paperTrailStatus` 记 `complete`，缺项记 `incomplete`（既有纸迹三项校验与实现细节完整性核对语义保持不变）。

- 三项「显式『无』」MUST 使用上述固定字面量写在对应段落内；散文式免责表述 MUST NOT 被视为显式声明
- 同时把已确认决策中的不可改写片段（顺序保证 / 否定式需求 / 数值型默认值）逐条写入 `## 硬约束` 段：每行一条，带 `source: D<n>`；确无此类片段时写入固定字面量 `无硬约束`；该段 MUST NOT 留空，MUST NOT 由 propose 从散文反向猜测
- 校验结论 MUST **并入既有的流程最终确认门呈现**（缺失项逐条列出并给出「补写 / 显式声明无」两种处置）；MUST NOT 新增阻塞确认门，MUST NOT 改变门白名单与门预算，MUST NOT 单独形成一次用户停顿
- 校验结果记入探索回执 `paperTrailStatus`：三项齐备或显式「无」→ `complete`；任一项缺失 → `incomplete`；无探索文件 → `skipped`（记 WARN，MUST NOT 凭猜测补写）
- 存量探索文件不含 `D<n>` / `## 硬约束` 字段契约时（边界 B3）：记 WARN 并视作「无硬约束」，只对本次及之后新产出的探索文件强制，MUST NOT 阻塞存量变更
- 用户提前结束（边界 B1）：未覆盖的 L4-L5 层级 MUST 在本门内显式列出，并记 `user-shortened` 合法终态，MUST NOT 判定为失败或纸迹缺失

> 功能流程图规则单一源：`src/core/templates/flowchart-gate.ts`（`FLOWCHART_FULL`，与 `references/flowchart-gate.md` 同源）；**执行本步前 MUST 先 Read `references/flowchart-gate.md`**，本协议不再内联全文。

**影响面推理镜头（嵌入既有步骤，非独立制品、非独立停点；细则见 `references/divergence-analysis.md`）**：在 grill L4（跨决策一致性）与 L5（边界场景）中按五维追问 —— 直接影响 / 间接影响 / 契约影响 / 同类场景 / 非功能影响；结论**不新建独立段落**，分别写入 `## Decisions`（决策型）/ `## 边界场景`（非功能与边界）/ `### Impact Analysis`（proposal 符号级影响）与探索侧 `## Pending > For Phase 2 Impact Analysis`。每条 MUST 带 `文件:行` 或 `[推断]` / `[新建]`；确认无影响的维度**不必留痕占位**。与功能流程图**同一轮呈现**、不新增用户停顿，改图时 MUST 重新评估受影响维度并写回容器；存量旧发散段与旧承接小节静默忽略，MUST NOT 报错或要求迁移。

**设计阶段审查镜头（与流程最终确认门同轮呈现，不新增用户停点）**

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

> 设计阶段审查前 MUST 读取 `.iagent/scan-baseline.json` 的 `projectType`、`signals.languages` 与 `build[].facts`（缺失时读 `.iagent/config.yaml` 的 `context` 文本），按 `resolveReviewPlan()` 同一规则解析「审查适用性计划」（维度适用性 + 技术栈审查档案），并按 `references/review-dimensions.md` 的逐栈附加检查项检查适用维度的设计面（数据库表 / 事务 / 索引设计、API 契约、MVC 分层、鉴权与安全设计、依赖选型）；技术栈无法判定时回退通用 R1-R9 并记 WARN，MUST NOT 误判维度 `not-applicable`。
>
> 设计阶段审查结论并入既有容器（`## Decisions` / `## 边界场景` / `## Pending`），与流程图、影响面推理镜头**同一轮呈现**，不新增停点 / 不新增确认门；MUST NOT 新增第二次用户停顿（门预算保持一个流程级阻塞门）。审查维度定义只在 `src/core/templates/review-dimensions.ts` 维护，技术栈附加检查项只在 `src/core/templates/review-stacks.ts` 与 `references/review-dimensions.md` 维护，MUST NOT 在本正文另写副本。

> **完整流程图细则**见 references/flowchart-gate.md。**仅在流程浮现时**读取全文细则。

**节点证据与回改（补充）**：每节点 MUST 填证据位置——既有代码标 `文件:行` 或 类.方法，**新建功能**节点标 `[新建]` 并写明预期产物；探索或提案阶段发现**遗漏节点**时 MUST 回到 1.5.5 更新并**重新经用户确认**，MUST NOT 在 tasks.md 中静默补节点。**确认前不得推进**：用户确认前 MUST NOT 进入 1.6，MUST NOT 向提案阶段传递流程基准。确认后的流程图 = **流程基准**，随探索文件迁移（Phase 2.3）进入变更目录，由 1.6.6 聚合一致性门与下游 propose / verify 共同消费。

### 1.6 探索完成检测

所有歧义都消解时：
- `## Pending` 中未决项（`### Unresolved Decisions` 非空、`### Business Validation` 存在未回答问题、或正文含未消解的 `[待确认]`）均已回答或为空；
- `### For Phase 2 Impact Analysis` 是 Phase 2 交接输入（受影响符号清单），不要求回答，也不阻断完成判定；
- 用户确认已清晰（或表示 "that's enough"）

**一致性直通（取代过渡确认提示）**：

1. 执行 1.6.5 的 CONTEXT.md 检查点与 1.6.6 的聚合一致性门
2. **两者均通过（决策之间无硬冲突）**：宣告 "校验通过 — 直接生成提案" 并立即进入 Phase 2 —— 不得问 "准备好进入提案了吗？"
3. **检测到硬冲突**：呈现冲突的决策（列出冲突决策对）并询问用户按哪个方向走；冲突解决后才继续
4. grill L1-L5 需求澄清门（1.3.4）仍需等待用户确认；1.7 放弃处理（用户主动停止）保留

### 1.6.5 CONTEXT.md 检查点 — Phase 1 收尾（强制检查点）

**⚠️ 强制：Phase 1 结束前校验 CONTEXT.md**

用户确认探索完成后，系统 MUST 校验 CONTEXT.md：

1. 用 Glob 或 Read 工具**检查 `openspec/CONTEXT.md` 是否存在**

2. **若存在**：校验 exploration.md 术语表 段的全部术语均已写入 CONTEXT.md
   - 写入前 MUST 先读 CONTEXT.md 内容（MUST NOT 在不读取现有文件的情况下直接追加）
   - 与 exploration.md 术语表 段比对
   - 同名术语定义不一致时 MUST 显式裁决（更新定义，或保留旧定义并标注「已过时（由 <change-name> 取代）」）；MUST NOT 静默追加第二条同义条目
   - 有术语缺失于 CONTEXT.md 时自动同步（补写缺失术语）
   - 记录："CONTEXT.md 已校验 — 同步 <N> 个术语"

3. **若不存在**：从 exploration.md 术语表 段自动生成 CONTEXT.md
   - 用全部已定术语创建 `openspec/CONTEXT.md`
   - 格式：`**<Term>**: <definition>\\n_Avoid_: <synonyms>`
   - 记录："CONTEXT.md 已创建 — 来自探索的 <N> 个术语"

4. **兼容性检查**（Task 12.1，已收窄）：无探索文件时（如在既有变更上运行 `iagent:spec-apply`）：
   - 在宣告"无探索文件"之前，至少重试一次路径解析（处理可能被误判为缺失的瞬时路径解析失败）
   - 确认确实无探索文件时：该跳过**仅适用于 CONTEXT.md 检查** —— 记录 WARN（不得静默按 info）："WARN: 跳过 CONTEXT.md 检查：无探索文件"
   - 该跳过**不**扩展到 1.6.6 聚合一致性门（不可豁免的处理见 1.6.6）
   - 不得因该检查点阻塞工作流

**强制检查点**：
- 允许 Phase 1→Phase 2 转换之前，系统 MUST 执行 CONTEXT.md 检查
- CONTEXT.md 缺失且无探索文件时，CONTEXT.md 检查可跳过并记 WARN 日志（非阻塞）；1.6.6 聚合一致性门不可豁免
- 记录全部动作（含跳过）以便追溯

### 1.6.6 聚合一致性门 — Phase 1 收尾（强制检查点）

**⚠️ 强制：Phase 1 结束前做跨决策聚合一致性扫描**

**默认直通语义（非阻断）**: 本门是兜底门——**无硬冲突时自动直通**（记录日志后继续，**不计入用户停顿**），仅在检测到硬冲突时暂停呈现。该门 MUST NOT 被删除（它是 1.3.4 增量 L4 检查的兜底）。

本门是逐决策 L4 检查（1.3.4）的兜底。L4 检查随每个新决策增量执行，并静默标记"无冲突"—— 后期出现的 Scope Changes 可能引入 L4 从未重扫的跨决策矛盾。本门把全部已记录 Decisions 一并读取，捕获这类残留矛盾。**本门不豁免**于 Task 12.1 的"无探索文件"跳过。

1.6.5 的 CONTEXT.md 检查点之后，系统 MUST 执行聚合扫描：

1. 从 exploration.md 的 `## Decisions` 段**读取全部 Decisions**

2. **exploration.md 缺失或 Decisions 段为空时**：
   - 记录 WARN："聚合一致性门：exploration.md/Decisions 为空 — 无可扫描，按空集通过"
   - 不得静默跳过（与 CONTEXT.md 的跳过不同）—— 显式记录"空集通过"
   - 进入 Phase 2

3. **Decisions 非空时**：逐对扫描全部决策，检查三类硬冲突：
   - **技术选型冲突**：如 Decision A 选 SQLite，Decision B 依赖 Postgres 专有特性
   - **依赖方向冲突**：如 Decision A 依赖 B 的产出，而 Decision B 又依赖 A 的产出（循环）
   - **约束互斥**：如 Decision A 要求兼容 IE（不用 ES6+），Decision B 要求 ES6+ 语法

4. **硬约束一致性检查（扩展）**：同时读取 `## 硬约束` 段：
   - 每条 `source: D<n>` MUST 指向存在且语义一致的 `## Decisions` 条目
   - 检查硬约束之间是否互斥（顺序保证 / 否定式需求 / 数值型默认值冲突），以及硬约束与来源决策是否矛盾
   - 发现硬冲突按第 5 条处理（暂停呈现）；软不一致仅记录

5. **发现硬冲突时**：
   - 暂停并向用户呈现冲突："Decision A <X> 与 Decision B <Y> 冲突 — 按哪个方向走？"
   - MUST NOT 自动裁决或静默继续
   - 把裁决结果记入 exploration.md 的 `## Scope Changes` / `## Decisions`

6. **无硬冲突时**：记录"聚合一致性门通过 — 扫描 <N> 个决策，0 个硬冲突"，并进入 Phase 2

**强制检查点**：
- 系统 MUST 在 1.6.5 之后、1.7 / Phase 2 之前执行本门
- 本门 MUST NOT 借 Task 12.1 的"无探索文件"豁免跳过（该豁免仅限 CONTEXT.md）
- 软不一致（风格、命名）不阻塞；仅上述三类硬冲突阻塞

### 1.7 放弃探索处理

用户说 "abandon"、"stop"、"cancel" 时：
> "删除探索文件还是保留？"
> [删除] [保留]

- **删除**：从 `openspec/explorations/` 移除文件
- **保留**：文件保留以备后用

### 1.8 结构化回执与续跑（delegated 模式）

探索收束后 SHALL 输出结构化回执（`phase` / `status` / 产物位置 / `nextAllowed` / `failure` / `flowBaselineConfirmed` / `paperTrailStatus` / `depthTier`）。其中 `depthTier` 取值 `light` / `standard` / `deep`；`paperTrailStatus` 取值 `complete` / `incomplete` / `skipped`；无探索文件时为 `skipped` 并记 WARN，MUST NOT 凭猜测补写。回执是**中间状态**：当编排器与探索在同一 agent 上下文执行时，收束后 MUST 在同一用户回合内继续编排器的下一阶段，MUST NOT 以回执结束回合；若编排器为独立子代理上下文，则回执返回父级后由父级继续。MUST NOT 自行进入提案或实现。

---

