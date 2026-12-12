## Context

**流程基准引用**：本设计遵循探索确认的功能流程图（`exploration.md` §功能流程图）——N1 勘察 → N2 单一源改造 → N3 就绪门改造 → N4 模板 → N5 四技能正文 → N6 关联技能 → N7 文档规则 → N8 提示词去重 → N9 构建与测试。design 只引用该流程，未另行重画。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/divergence.ts` | 五维定义 / 探索段渲染 / 协议全文单一源 | 从「独立段单一源」改为「影响面推理镜头单一源」：删 `DIVERGENCE_SECTION` / `DIVERGENCE_HANDOFF_ANCHOR` / `renderDivergenceSection`，保留五维定义并新增镜头协议渲染 | 其他模块仍 import 被删常量 → 编译失败；由 TypeScript 直接拦截 |
| `src/core/spec/validation/divergence-check.ts` | 段截取 + 维度非空判定 | 从「解析独立段」改为「判定 Impact 承接内容」：删 `extractDivergenceSection` / `hasDimensionContent`，`findDivergenceGaps` 改名为 `findImpactHandoffGaps` | `test/fence-awareness.test.ts` 直接 import 被删函数 |
| `src/core/spec/validation/readiness.ts` | 五判定组合 | 第 5 判定语义与 `label` 改造，`id='divergence'` 与 `checks` 项数保持不变 | 下游按 `label` 文案匹配的消费方 |
| `src/core/spec/templates/index.ts` | 四类制品模板 | `PROPOSAL_TEMPLATE` 删除 `### 需求发散承接` 小节 | 生成侧仍产出该小节 → 与新判定不一致 |
| `src/core/templates/verify-checklist.ts` | 验证清单单一源 | 自检项「需求发散承接」改为「影响承接」 | 自检项与就绪门判定口径漂移 |
| `src/core/templates/workflows/spec-explore.ts` | 探索技能模板 | 删 1.5.6、删主文件发散段、references 重写 | 主文件超 500 行预算 |
| `src/core/templates/workflows/spec-propose.ts` | 提案技能模板 | 承接规则改写、删五维复述 | 与 `PROPOSAL_TEMPLATE` 不一致 |
| `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts` | 编排技能模板 | Phase 2.0 五维段改为单一源引用 | 三处表述漂移 |
| `src/core/templates/workflows/debug.ts` | 调试技能模板 | 信号 (d) 证据源改写 | 与 verify-proposal 证据源不一致 |
| `src/core/templates/workflows/spec-verify-proposal.ts` | 提案验证技能模板 | 影响面判定证据源改写 | D2/D3 评分口径漂移 |
| `src/core/spec/status.ts` / `project-config.ts` / `src/commands/spec.ts` | 五判定文案生成 | 文案改为「影响承接」 | 生成的项目规则与 CLI 帮助不一致 |

### 关键设计选择

| 编号 | 选择 | 备选 | 理由 |
| :--- | :--- | :--- | :--- |
| DD1 | 保留判定 `id='divergence'`，只改 `label` 与判定内容 | 删除该判定（5→4）；改名 `impact-handoff` | 下游按 `id` 匹配的代码无需改动；改名会断链，删除会失去确定性校验 |
| DD2 | 判定对象改为 proposal `## Impact` 下的承接内容 | 继续读 `exploration.md`；改读 `## Decisions` | Impact 是影响面结论的正式落点，且是 D2/D3 的既有证据源；读探索文件会让判定依赖非制品输入 |
| DD3 | 五维结论归入三个既有容器 | 新建 `## 影响面` 段；不强制落盘 | 既有容器已在全链路被消费（Decisions → 可追溯性、边界场景 → 测试规划、Impact Analysis → D2/D3），新增容器会造成第四处落点 |
| DD4 | 存量旧段与旧表静默忽略 | 记 WARN；提供自动迁移 | 用户明确要求静默；WARN 会在存量变更上制造噪声，迁移逻辑增加维护面无收益 |
| DD5 | 简化只删重复与合并同类门，不降约束强度 | 允许 MUST→SHOULD 降级 | 用户明确「不能放大约束」；降级会实质放松安全门 |

## Goals / Non-Goals

**Goals**:
- 撤销「需求发散」独立制品形态，五维回归推理镜头，结论落入既有容器
- 就绪门第 5 判定改为「影响承接」，`id` 与项数保持稳定
- 四份核心技能提示词去重，主文件行数与字符数均下降且不破预算
- 存量制品零诊断兼容

**Non-Goals**:
- 不改变 D1-D10 维度编号、B1-B7 边界项与 90% 阈值
- 不减少门白名单 5 类，不放松任何 MUST / MUST NOT
- 不扩大任何技能的 `allowedTools`
- 不提供旧制品自动迁移工具
- 不重命名 `ReadinessCheck.id` 字面量

## Decisions

### DD1: 判定 id 保持 `divergence`，语义改为影响承接

- **选择**: `ReadinessCheck.id` 保持 `'divergence'` 字面量，`label` 由「需求发散」改为「影响承接」，判定内容改为检查 proposal `## Impact` 下的承接条目
- **理由**: `id` 是机器匹配键，`label` 是人类可读文案。只改 `label` 与内容，下游按 `id` 消费的代码（含 `spec-cli-p2` 等测试）无需改动；改名或删除会造成断链并丢失确定性校验
- **备选**: 删除判定（失去提前发现能力）；改名 `impact-handoff`（下游断链）

### DD2: 判定对象为 proposal Impact 承接内容

- **选择**: 判定读取已解析的 `proposal`，检查 `### Impact Analysis` 是否存在非占位符号级条目、或 `### 直接影响的文件` 是否存在条目
- **理由**: 判定 MUST 只依赖已解析制品（`readiness.ts` 的既有契约是「纯函数、无 I/O、证据由调用方注入」）；`exploration.md` 不是就绪门的输入制品，把它作为判定来源会让 CLOS 依赖非正式输入
- **备选**: 继续读 `exploration.md`（与就绪门输入契约冲突）

### DD3: 五维结论归入三个既有容器

- **选择**: 决策型 → `## Decisions`；非功能与边界 → `## 边界场景`；符号级影响 → `## Pending > For Phase 2 Impact Analysis`（探索侧）与 proposal `### Impact Analysis`（提案侧）
- **理由**: 三个容器已在全链路被消费（可追溯性 D<n>、测试规划、D2/D3），新增第四处落点会造成同一结论多处不一致
- **备选**: 新建 `## 影响面` 段（仍是独立制品，问题未解决）

### DD4: 存量制品静默忽略

- **选择**: 旧 `## 需求发散` 段与旧 `### 需求发散承接` 表不产生任何诊断
- **理由**: 未识别的 Markdown 段落与小节天然被解析器忽略，无需额外逻辑；加诊断会在存量变更上制造噪声
- **备选**: 记 WARN（噪声）；自动迁移（维护面无收益）

### DD5: 简化边界

- **选择**: 只删跨模板重复表述与主文件/references 双层复述，合并同类门；不降低任何约束强度
- **理由**: 用户明确「减少限制但不能放大约束」；实测重复集中在门白名单、纸迹校验、续跑契约、D1-D10 证据契约四处，均为单一源已有或可建
- **备选**: 允许 MUST → SHOULD 降级（实质放松）

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 判定语义变化使既有测试断言失败 | 测试属实现必需项（D6）；按语义同步更新断言，不删除测试 |
| 外部脚本按 `label` 匹配「需求发散」 | `label` 是展示文案；文档 `docs/agent-contract.md` 同步说明变更 |
| 去掉独立段后发散退化为无人执行 | 五维嵌入 grill L4/L5 两个既有批次（每次探索必到）；结论必须落入被下游消费的三个容器，而非独立段 |
| 删除函数导致 `test/fence-awareness.test.ts` 失败 | 该测试的段定位用例随函数删除一并移除；围栏状态机本身的测试保留 |
| 提示词简化误删唯一约束 | 每条 `MUST`/`MUST NOT` 在简化后必须有同等强度承载或有单一源；由新增规格「简化不得放松的约束清单」守护 |
| 主文件删改后仍超预算 | `test/skill-size-budget.test.ts` 直接拦截 |
