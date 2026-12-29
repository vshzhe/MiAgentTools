## Context

iagent 的模板层是技能正文唯一真源（`src/core/templates/workflows/*.ts`），每个技能通过 `SkillTemplate.references` 将明细下沉为 `references/*.md` 按需读取；主 SKILL 受双重预算约束：行数 ≤500 且字符数 ≤24,000（`iagent_spec_explore` ≤250 行），并有 `test/skill-size-budget.test.ts` 的冻结字符基线（`test/skill-size-budget.test.ts:162-217`）。

当前 grill-with-docs 的实现分布：

- `iagent_spec_explore` 的 1.3 grill 协议（`GRILL_PLAYBOOK_FULL`，`src/core/templates/workflows/spec-explore.ts:718`）包含决策树、grilling 原语、领域建模、1.3.4 六维覆盖与 L1-L5 两批确认；1.4 关键词分析与实现深潜（`DEEP_ANALYSIS_FULL`，`spec-explore.ts:809`）；1.5.5 功能流程图与纸迹校验（`spec-explore.ts:531-568`）。
- `iagent_debug` §2.3 排查期 grill 纪律（`GRILL_DISCIPLINE_FULL`，`src/core/templates/workflows/debug.ts:159`；主文件指针 `debug.ts:390`）。
- `iagent_workflow` / `iagent_auto_workflow` 在 Phase 1 委派 `spec-explore`（`mode=delegated`），各自有纸迹衔接口径与 `exploration.md` 唯一过桥载体约束（`workflow.ts:124-130`、`auto-workflow.ts:42-52`）。
- `iagent_spec_update` 六步内联，Step 3 三方偏差定位（`src/core/templates/workflows/spec-update.ts:84`）尚无探索镜头。
- `iagent_spec_propose` 负责迁移 `exploration.md` 并生成 specs/design/tasks（`spec-propose.ts:52`、`:224`、`:309`）。

本变更不新增独立能力，而是在既有单源与门预算约束下，叠加共享的「业务维度 / 逻辑维度 / 功能实现细节」探索镜头。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/grill-impl-detail.ts` `[新建]` | 共享探索镜头单一源（三层维度常量、渲染函数、references 全文） | 新增模块，供多技能模板插值引用 | 与 `divergence.ts` 的职责边界需清晰：后者是影响面五维，本模块是探索深度三层镜头，互不替代 |
| `src/core/templates/workflows/spec-explore.ts` | 探索技能模板与 references 装配 | 在 `GRILL_PLAYBOOK_FULL` / `EXPLORATION_PROTOCOL_FULL` / `DEEP_ANALYSIS_FULL` 引用共享镜头；新增 `## 功能实现细节` 段与完整性核对 | 触碰既有回归锁与字符冻结基线；须保留既有断言原文并同步冻结基线（如主文件增长） |
| `src/core/templates/workflows/debug.ts` | 调试技能模板与 references 装配 | `GRILL_DISCIPLINE_FULL` 引用共享镜头；缺陷链路边界不变 | 与 debug Phase 2 的 6 维根因分析交叉重叠；以「实现细节补充检查」定位避免重复 |
| `src/core/templates/workflows/spec-update.ts` | 修订技能模板与 `references/update-protocol.md` | Step 3 偏差定位引用共享镜头；回写清单与 `revision.md` 承接命中项 | 保持六步内联、零委派、零新制品的红线 |
| `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts` | 编排技能模板与纸迹衔接口径 | 纸迹衔接口径明确 `## 功能实现细节` 透传 | 不新增停点 / 门，保持门预算与既有回执字段 |
| `src/core/templates/workflows/spec-propose.ts` | 提案生成技能模板 | 增加最小只读指针消费 `## 功能实现细节` | 不改主流程与门；缺失时 WARN 降级 |
| `openspec/specs/spec-workflow-skills` / `workflow-suite-skills` / `spec-update` | 能力主规格 | 追加新增 Requirement 与 Scenario | 与既有 Requirement 语义不冲突；同步归档合并 |
| `test/*`、`skills/*` | 回归锁与生成快照 | 新增 / 同步断言与快照 | `skills-parity` 必须通过；防漂移断言不得放宽 |

## Goals / Non-Goals

**Goals**:

- 在 grill-with-docs 探索分析中建立业务维度、逻辑维度、功能实现细节三层共享镜头单一源（D1 / D2）。
- `spec-explore` 在既有两批确认内捕获功能实现细节并落盘 `## 功能实现细节`，由 1.5.5 完整性核对兜底（D2 / D3）。
- `debug` 排查期与 `spec-update` 偏差定位接入同一镜头；`workflow` / `auto-workflow` 透传实现细节段；`spec-propose` 最小只读消费（D4 / D5）。
- 保持门白名单、门预算、批量确认轮次、阶段编号、现有回归锁与主文件预算不退化（D3 / D4）。

**Non-Goals**:

- 不引入上游 `GLOSSARY-MAP` / 独立 `grilling` 与 `domain-modeling` 拆分；不改变 `CONTEXT.md` 术语格式与 ADR 三条件。
- 不新增阻塞确认门、不新增 grill 确认轮次、不新增独立制品类型（`## 功能实现细节` 为探索文件附加段）。
- 不修改 `spec-apply` / `spec-archive` 等其它技能；不引入 CLI 参数或 `--json` 字段变更。
- 不重构 1.3 既有 L1-L5 语义与 1.5.5 纸迹三项校验。

## Decisions

### DD1: 共享探索镜头落点与 API（对应探索 D1 / D2）

- **选择**: 新增 `src/core/templates/grill-impl-detail.ts`，导出三层维度常量（`IMPL_DETAIL_BUSINESS_DIMENSIONS` / `IMPL_DETAIL_LOGIC_DIMENSIONS` / `IMPL_DETAIL_ELEMENTS`）、主文件紧凑指针渲染函数（`renderImplDetailLensSection()`）与 references 全文常量（`IMPL_DETAIL_LENS_FULL`）。`spec-explore` / `debug` / `spec-update` 模板插值引用，MUST NOT 手写副本。
- **理由**: 与 `divergence.ts` / `prompt-gate.ts` / `flowchart-gate.ts` 同构的单一源 + 渲染器范式，符合仓库单一真源与 references 下沉约定，便于单测。
- **备选**: 把维度清单直接写进 `spec-explore.ts` 的 `GRILL_PLAYBOOK_FULL`（否决：debug / update 会产生第二份副本）；新增独立技能或 CLI 命令（否决：改变技能总数与安装面，与需求不符）。

### DD2: 探索产物 `## 功能实现细节` 附加段与完整性核对（对应探索 D2 / D3）

- **选择**: 在 `EXPLORATION_PROTOCOL_FULL` 的 1.2 结构化格式中新增 `## 功能实现细节` 段模板（按功能点列：功能点 / 触发入口 / 输入输出 / 前置校验 / 核心处理 / 数据读写 / 状态变更 / 失败处理 / 边界与并发 / 依赖与调用方 / 可观测性 / 测试要点 / 证据位置）；1.5.5 前置新增实现细节完整性核对，缺项并入既有流程最终确认门呈现（补写 / 显式声明无），不新增阻塞门。不可改写片段由作者写入 `## 硬约束` 并带 `source: D<n>`。
- **理由**: 沿用探索文件既有容器，完全向后兼容；完整性核对复用既有唯一流程级阻塞门，符合门预算。
- **备选**: 新增独立 `## 需求发散` 式独立制品（否决：与既有镜头化方向相反）；增加独立实现细节确认门（否决：门预算与门白名单约束）。

### DD3: debug / spec-update 接入方式（对应探索 D4）

- **选择**: 在 `debug.ts` 的 `GRILL_DISCIPLINE_FULL`（references/grill-discipline.md）追加共享镜头引用与实现细节落盘要求；`spec-update.ts` 在 Step 3 正文增加一句镜头指针，并在 `UPDATE_PROTOCOL_FULL`（references/update-protocol.md）的回写清单 / `revision.md` 模板补充实现细节来源字段。两技能均不新增步骤编号、不新增门、不改变缺陷链路 / 六步内联边界。
- **理由**: 把影响控制在 references 与既有步骤内，避免主文件字符大幅增长与流程结构漂移。
- **备选**: 在两个技能中内置独立 grill 子流程（否决：与「共享单一源」和六步内联零委派冲突）。

### DD4: workflow / auto-workflow 透传口径（对应探索 D1 / D4 / D5）

- **选择**: `workflow.ts` 更新 `PAPER_TRAIL_HANDOFF_FULL`（references/paper-trail-handoff.md）明确 `## 功能实现细节` 随 `exploration.md` 透传；`auto-workflow.ts` 在其 Phase 1 纸迹衔接口径段追加一小句同义说明（主文件少量增长，登记并更新字符冻结基线）。两者不新增 references 文件或停点。
- **理由**: workflow/auto-workflow 是 `spec-explore` 的委派方，只需保证过桥载体与透传口径可见。
- **备选**: 在编排技能重复三层镜头细则（否决：重复单一源且超预算）；不作任何文案更新（否决：不满足「优化集成」且下游可能不知新段存在）。

### DD5: spec-propose 最小只读指针（对应探索 D5）

- **选择**: 在 `spec-propose.ts` 生成制品的相关段落（Step 4 第 0.7 步与流程基准消费附近）增加一句最小只读指针：当 `exploration.md` 含 `## 功能实现细节` 时以其为 specs / design / tasks 证据来源；缺失时 WARN 按「无」处理；MUST NOT 改写该段或新增门。主文件增长按需登记并同步冻结基线。
- **理由**: 确保探索捕获的实现细节真正流向实现；改动极小，不影响 propose 主流程。
- **备选**: 不改 propose（否决：细节可能停在探索文件）；让 propose 强制要求该段（否决：破坏存量兼容）。

### DD6: 测试、规格与快照同步（对应探索 D3 / D4）

- **选择**: 新增 `test/grill-impl-detail.test.ts`（维度常量 / 渲染函数 / 单一源引用断言）；同步 `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/spec-update-skill.test.ts`、`test/skill-size-budget.test.ts`（如主文件字符增长，在 tasks 中登记并更新冻结基线）；更新三份主规格后执行 `pnpm build && pnpm generate:skills` 刷新 `skills/` 快照。
- **理由**: 既有回归锁是防止口径漂移的防线，不能删除或放宽；冻结基线允许带规格依据的功能新增。
- **备选**: 放宽回归锁断言（否决：违反 AGENTS.md 与 testing 规则）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 主文件字符预算被触发（`workflow` / `auto-workflow` / `spec-update` / `spec-propose` / `debug`） | 新增细则全部下沉 `references/` 或共享模块；主文件只保留最小指针；在 `tasks.md` 登记任何主文件增长并同步冻结基线 |
| 共享镜头与 `divergence.ts` / `deep-analysis.md` 职责重叠导致重复 | 镜头定位为「业务/逻辑/实现细节探索深度」，divergence 仅作影响面五维；共享模块集中定义，模板只引用不复述 |
| 既有回归锁（grill 批量口径 / 纸迹三项 / 门白名单 / 大小预算）被误伤 | 保留既有断言原文与门结构；全量运行 `pnpm test`，重点验证 `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`、`test/skills-parity.test.ts` |
| 存量探索文件无 `## 功能实现细节` 段导致下游报错 | 消费方一律 WARN 按「无」处理，不阻断、不回溯迁移 |
| 技能正文引入宿主专属工具词或违反中英文语言边界 | 共享模块与 references 遵循既有宿主中立与中文规范，`test/skill-size-budget.test.ts` / `test/template-language.test.ts` 守护 |
| 用户提前结束或信息不足导致细节不完整 | 显式列出未覆盖维度并记 `user-shortened`；信息不足标 `[待确认]` / `[推断]` 入 `## Pending`，不阻断流程 |

## 流程基准

来源：`exploration.md` 的 `## 功能流程图` 段（已确认 `flowBaselineConfirmed=true`）。本设计引用同一流程，不重新发明。

```mermaid
flowchart TD
    N1[入口识别：explore / workflow / auto-workflow / debug / spec-update] --> N2[前序检查点：基线 / 提示词门 / CONTEXT.md / CodeGraph 扫描]
    N2 --> N3[构建决策树与功能点清单]
    N3 --> N4[批量 1：L1-L3 + 业务/逻辑维度镜头]
    N4 --> N5[功能实现细节逐功能点捕获]
    N5 --> N6{批量 1 用户确认}
    N6 -- 修改 --> N4
    N6 -- 确认 --> N7[写入术语 / Decisions / 硬约束 / 边界场景]
    N7 --> N8[批量 2：L4 一致性 + L5 边界 + 影响面五维镜头]
    N8 -- 硬冲突 --> N8a[暂停呈现冲突并裁决]
    N8a --> N8
    N8 -- 无冲突/通过 --> N9[实现细节完整性核对 + 纸迹三项校验]
    N9 --> N10[产出功能流程图 + 设计阶段审查镜头]
    N10 -- 修改 --> N4
    N10 -- 确认/拒绝/授权 --> N11[流程最终确认门]
    N11 --> N12[探索回执]
    N12 --> N13[下游承接：spec-propose 最小指针读取功能实现细节段]
    N1 -. debug 分支 .-> N14[debug 2.3 grill 纪律复用镜头 → 2.4 诊断包 → Phase 4 修复]
    N1 -. spec-update 分支 .-> N15[spec-update Step 3 偏差定位复用镜头 → Step 4 回写清单门 → 内联修复 + revision.md]
```

| 节点 | 操作 | 对应设计决策 | 承接任务 |
| :--- | :--- | :--- | :--- |
| N1 | 入口识别（五技能之一） | DD3 / DD4 | tasks 2.x / 3.x / 4.x |
| N2 | 前序检查点（基线 / 提示词门 / CONTEXT.md / CodeGraph 扫描） | 既有流程（不变） | tasks 2.1 |
| N3 | 构建决策树与功能点清单 | DD1 | tasks 1.x / 2.1 |
| N4 | 批量 1：L1-L3 + 业务/逻辑维度镜头 | DD1 | tasks 1.x / 2.1 |
| N5 | 功能实现细节逐功能点捕获 | DD1 / DD2 | tasks 1.x / 2.2 |
| N6 | 批量 1 用户确认门 | 既有流程（不变） | tasks 2.1 |
| N7 | 写入术语 / Decisions / 硬约束 / 边界场景 | DD2 | tasks 2.2 |
| N8 / N8a | 批量 2：L4 一致性 + L5 边界 + 影响面五维镜头 | DD1 / 既有 divergence | tasks 1.x / 2.1 |
| N9 | 实现细节完整性核对 + 纸迹三项校验 | DD2 | tasks 2.3 |
| N10 | 产出功能流程图 + 设计阶段审查镜头 | 既有流程（不变） | tasks 2.3 |
| N11 | 流程最终确认门 | 既有流程（门预算不变） | tasks 2.3 |
| N12 | 探索回执 | 既有流程（不变） | tasks 2.3 |
| N13 | 下游承接：spec-propose 最小指针读取功能实现细节段 | DD5 | tasks 5.x |
| N14 | debug 分支：2.3 纪律复用镜头 → 2.4 诊断包 → Phase 4 修复 | DD3 | tasks 3.x |
| N15 | spec-update 分支：Step 3 偏差定位复用镜头 → Step 4 回写门 → 修复 + `revision.md` | DD3 | tasks 4.x |
