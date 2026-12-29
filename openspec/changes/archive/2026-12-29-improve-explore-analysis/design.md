## Context

`iagent_spec_explore` 采用「主文件门控 + 10 个 references 按需读取」结构：主文件 164 行 / 8482 字符（预算 ≤250 行、全量 ≤24,000 字符），核心探索协议集中在 `EXPLORATION_PROTOCOL_FULL`（生成 `references/exploration-protocol.md`，703 行 / 26886 字符）、`GRILL_PLAYBOOK_FULL`（`references/grill-playbook.md`，153 行）与 `DEEP_ANALYSIS_FULL`（`references/deep-analysis.md`，213 行）。

现状关键位置：

- 1.2.2 的新增/修改判定含中英文关键词（`spec-explore.ts:450-457`），但 1.4 的关键词表只有英文（`spec-explore.ts:856`）；两处规则各自维护。
- 1.3.3 术语精确化要求每个术语「等待用户确认」（`spec-explore.ts:757-760`），与门预算「grill ≤2 批量轮次」存在微停顿冲突。
- 1.2.3 深度分析（`spec-explore.ts:480-492`）与 1.4 分析分别发起 CodeGraph 查询，未显式复用 1.2.1 结果。
- 1.2.2 仅区分新增/修改与深度触发，缺少统一的探索深度分级；1.5.5 前置已有纸迹三项校验与实现细节完整性核对（`spec-explore.ts:538-548`），缺少结构 / 证据锚点 / 术语同步自检。

本变更继续遵循共享渲染器 + references 下沉的单一源模式（如 `grill-impl-detail.ts` / `divergence.ts` / `review-dimensions.ts`），不改变主文件、门白名单、门预算与既有回归锁。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/explore-analysis.ts` `[新建]` | 探索分析规则单一源（中英文关键词、深度分级、查询复用、自检渲染） | 新增共享模块，供 `spec-explore.ts` 插值引用 | 需与 `grill-impl-detail.ts` / `divergence.ts` / `review-dimensions.ts` 职责清晰分离；导出纯函数便于测试 |
| `src/core/templates/workflows/spec-explore.ts` | 探索技能模板与 references 装配 | `EXPLORATION_PROTOCOL_FULL` / `GRILL_PLAYBOOK_FULL` / `DEEP_ANALYSIS_FULL` 引用共享规则；仅 references 内容变化，主文件不变 | 既有回归锁（`grill-paper-trail` / `template-consistency` / `skill-size-budget`）必须保持通过 |
| `openspec/specs/spec-workflow-skills` | 探索能力主规格 | 追加 4 条 ADDED Requirement（关键词 / 深度分级与复用 / 术语批量确认 / 产物自检） | 现有 Requirement 语义不变，新增内容需有 Scenario 与测试承接 |
| `test/explore-analysis.test.ts` `[新建]`、既有测试 | 回归锁 | 新增共享模块测试并同步既有断言 | 防漂移断言不得放宽；`skills-parity` 需刷新快照 |
| `skills/` 快照 | 生成产物 | `pnpm generate:skills` 刷新 `references/*.md` 快照（主 SKILL 不变） | 忘记生成会导致 `test/skills-parity.test.ts` 失败 |

## Goals / Non-Goals

**Goals**:

- 统一 1.2.2 / 1.4 的中英文关键词单一源，中文需求可触发类目与修饰词分析（D1）。
- 术语精确化并入 grill 批量轮次随批确认，确认后立即写入 `CONTEXT.md`（D2）。
- 1.2.1 广查询结果供 1.2.3 / 1.4 复用，同一符号不重复查询（D3）。
- 引入探索深度分级（轻量 / 标准 / 深度）并记录在 `## Analysis > ### Exploration Depth`（D4）。
- 1.5.5 前置补充产物结构 / 证据锚点 / 术语同步自检，并入既有门呈现（D5）。
- 保持主文件尺寸不变、门白名单 5 类不变、grill ≤2 批不变、既有回归锁不失效。

**Non-Goals**:

- 不修改 `spec-propose` / `debug` / `workflow` / `auto-workflow` 等下游技能（新增内容仅放既有容器，保持向后兼容）。
- 不新增阻塞确认门、不新增 grill 确认轮次、不改变 1.3.4.5 共享镜头维度定义。
- 不重写 1.3/1.4/1.5.5 既有流程编号与段落结构（仅在既有位置叠加 / 替换共享规则）。
- 不新增 CLI 命令或 `--json` 契约变更；不改变 CodeGraph 锁阶梯 / busy 阶梯。

## Decisions

### DD1: 共享探索分析规则模块（对应探索 D1 / D3 / D4 / D5）

- **选择**: 新增 `src/core/templates/explore-analysis.ts`，导出：
  - 关键词表 `EXPLORE_KEYWORD_CATEGORIES` / `EXPLORE_KEYWORD_SUB_CATEGORIES` / `EXPLORE_KEYWORD_MODIFIERS` 与 `renderExploreKeywordRules()`（Markdown 表格）；
  - 深度分级 `EXPLORE_DEPTH_TIERS`、`resolveExploreDepthTier(input)`（纯函数）与 `renderExploreDepthTierSection()`；
  - 查询复用规则 `renderAnalysisReuseRules()`；
  - 产物自检规则 `renderExploreSelfCheckRules()`。
  由 `spec-explore.ts` 的三个 reference 常量插值引用。不修改 `grill-impl-detail.ts`（其职责为三层实现细节镜头）。
- **理由**: 与既有共享渲染器范式一致，保证单一源并可纯函数单测；只影响 references，主文件尺寸零变化。
- **备选**: 直接改写 `spec-explore.ts` 内硬编码表格（两处仍易漂移，且 `deep-analysis` 英文表已存在）；新建独立技能（改变技能总数与安装面，否决）。

### DD2: 深度分级判定规则（对应探索 D4）

- **选择**: `resolveExploreDepthTier` 输入 `{ clarity: 'clear' | 'ambiguous'; intent: 'add' | 'modify' | 'unknown'; symbolHits: number; deepKeyword?: boolean; impactScope?: 'local' | 'cross-module'; noKeywordMatch?: boolean }`，判定顺序：
  1. `deepKeyword === true` 或 `impactScope === 'cross-module'` → `deep`
  2. `noKeywordMatch === true && symbolHits === 0`（纯文档 / 纯配置 / 概念探讨）→ `light`
  3. `intent === 'modify' && symbolHits > 0` → `deep`
  4. `intent === 'unknown'` 或 `clarity === 'ambiguous'` 或 `symbolHits > 0` → `standard`
  5. `intent === 'add' && symbolHits === 0` → `light`
  6. 其他（证据不足）→ `standard`（保守侧；若 `intent === 'unknown'` 已落入第 3 条标准）
  分级结论与依据写入 `## Analysis > ### Exploration Depth`（`tier` / `reason` / `evidence`）。探索回执增加 `depthTier` 字段；存量探索文件缺失时 WARN 按 `standard` 处理。
- **理由**: 确定性、可单测、证据不足默认标准/深度保守侧；轻量路径仍保留基线、纸迹校验与流程最终确认门。
- **备选**: 完全由 AI 自由判断（不可复现，违反单一源与可验证原则）；引入独立深度确认门（违反门预算，否决）。

### DD3: 查询复用与降级口径（对应探索 D3）

- **选择**: 1.2.1 基础扫描完成后把广查询结果记入 `## Codebase Findings`；1.2.3 / 1.4 默认复用已有结果，仅当所需符号未覆盖时发起增量查询；在 1.2.1 / 1.2.3 / 1.4 的正文各加一句「复用与同一符号不重复查询」纪律。CodeGraph 不可用 / busy / 锁冲突沿用既有 `skipped-*` / WARN 降级出口，不改变探测顺序与锁阶梯。
- **理由**: 直接降低延迟与 token 成本，且不改变 CodeGraph 统一出口。
- **备选**: 1.2.3 / 1.4 各自独立查询（现状，重复成本高）；缓存文件落盘（超出范围且引入新制品，否决）。

### DD4: 术语批量确认（对应探索 D2）

- **选择**: 修改 `GRILL_PLAYBOOK_FULL` 的 1.3.3：术语规范建议随当前 grill 批量轮次列出（每行一个术语 + 建议定义 + `_Avoid_`），用户确认后立即写入 `CONTEXT.md` 并同步 exploration.md 术语表；保留同名冲突显式裁决与先读后写要求；明确「术语确认 MUST NOT 新增独立停顿 / 不使总确认轮次超过 2 批」。
- **理由**: 消除「每术语等确认」与 ≤2 批量轮次的冲突，不弱化术语沉淀即时性（确认后立即写）。
- **备选**: 术语延后到流程结束统一写（违反「确认后即时写入 CONTEXT.md」既有约束，否决）；保留逐术语停顿（与门预算冲突，否决）。

### DD5: 1.5.5 产物自检增强（对应探索 D5）

- **选择**: 在 `EXPLORATION_PROTOCOL_FULL` 的 1.5.5 前置校验段，与既有「纸迹三项校验」「实现细节完整性核对」并列增加 `renderExploreSelfCheckRules()` 产物自检项（Decisions 带 `D<n>`、关键结论带 `文件:行` 或 `[新建]`/`[推断]`/`[待确认]`、术语表已同步 `CONTEXT.md`）；缺项并入既有流程最终确认门呈现（补写 / 显式声明无），`paperTrailStatus` 语义不变（通过为 `complete`，缺项为 `incomplete`）；不新增阻塞门。
- **理由**: 补足产物结构与证据锚点可核对性，且完全复用既有唯一流程级阻塞门。
- **备选**: 新增独立自检门（违反门预算）；独立制品文件（与镜头化 / 单一源方向冲突，否决）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 中英文合表改变既有英文命中（如 `add` 同时命中范围与子类） | 保留原有英文关键词集合与匹配逻辑；新增中文词条只做并集；用回归测试锁定既有英文场景 |
| 深度分级被误用为跳过纸迹 / 基线 | 分级仅决定分析深度；协议明文「不跳过基线 / 纸迹 / 流程最终确认门」；轻量路径测试覆盖 |
| 复用查询导致遗漏必要增量分析 | 协议要求「仅缺口增量」并在 exploration.md 留痕；CodeGraph 不可用仍走既有降级出口 |
| 1.5.5 自检增加负担或误报 | 缺项并入既有门呈现（补写 / 显式声明无），不新增门；存量文件缺失按 WARN 兼容 |
| 主文件尺寸预算与 `skills/` 快照一致性 | 所有改动只落 references 常量；改后执行 `pnpm build && pnpm generate:skills` 并运行 `test/skill-size-budget.test.ts` / `test/skills-parity.test.ts` |

## 流程基准

来源：`exploration.md` 的 `## 功能流程图` 段（已确认 `flowBaselineConfirmed=true`）。本设计引用同一流程，不重新发明。

```mermaid
flowchart TD
    N1[进入探索：建探索文件 + 规则/技能基线 + 提示词门] --> N2[CONTEXT.md 术语注入与能力记忆注入]
    N2 --> N3[统一关键词检测：新增/修改判定 + 类目/修饰词]
    N3 --> N4{探索深度分级：轻量 / 标准 / 深度}
    N4 -- 轻量 --> N5[复用既有结论，跳过重复深潜]
    N4 -- 标准/深度 --> N6[CodeGraph 基础扫描（一次广查询）]
    N6 -- 不可用/busy/锁 --> N6a[Glob/Grep 降级 + WARN 留痕]
    N6a --> N8[N8]
    N6 --> N7[深度分析：复用 1.2.1 结果 + 缺口增量查询]
    N7 --> N8[grill 批量 1：L1-L3 + 三层镜头 + 术语随批确认]
    N5 --> N8
    N8 --> N9[grill 批量 2：L4 一致性 + L5 边界 + 影响面五维]
    N9 --> N10[1.4 分析复用已有查询结果 + 缺口增量]
    N10 --> N11[写入 Decisions / 术语 / ADR / 边界 / 硬约束 / 功能实现细节 / 深度分级]
    N11 --> N12[1.5.5 前置：产物自检（结构/证据锚点/术语）+ 纸迹校验 + 实现细节完整性]
    N12 --> N13[产出功能流程图 + 设计阶段审查镜头]
    N13 --> N14[流程最终确认门（唯一流程级阻塞门）]
    N14 --> N15[探索回执（flowBaselineConfirmed / paperTrailStatus / depthTier）]
    N8 -- 用户修改 --> N8
    N14 -- 修改 --> N8
    N12 -- 缺项 --> N13
```

| 节点 | 对应设计决策 | 承接任务 |
| :--- | :--- | :--- |
| N1 / N2 | 既有流程（不变） | tasks 2.x |
| N3 | DD1 | tasks 1.x / 2.x |
| N4 / N5 | DD2 | tasks 1.x / 2.x |
| N6 / N6a / N7 | DD3 | tasks 1.x / 2.x |
| N8 / N9 | DD4 | tasks 2.x |
| N10 | DD3 | tasks 2.x |
| N11 | DD1 / DD2 / DD4 | tasks 2.x |
| N12 / N13 | DD5 | tasks 2.x |
| N14 | 既有流程（门预算不变） | tasks 2.x |
| N15 | DD2 | tasks 2.x |
