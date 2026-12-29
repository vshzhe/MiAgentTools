# 探索：review 能力完整性与跨项目类型适配（含 explore / proposal 阶段）

> 创建时间：2026-12-29 | 模式：delegated（auto-workflow Phase 1）
> 状态：等待流程最终确认门（`flow-final-confirmation`）

## Background

用户原始描述（原文）：

> 检查当前项目功能设计实现、review流程中，接入的review能力，如功能设计、数据库、安全等问题是否完整，规则是否满足对不同类型项目的需要；如Java项目等，针对不同项目，对代码设计、前后端、数据库、项目MVC等技术、漏洞以及其他不同维度，对review能力和在explore、proposal等阶段，进行功能完善

目标方向：审计并完善 MiAgentTools 内置审查能力（R1-R9 维度、适用性判定、各阶段接入点、规则基线）与探索 / 提案阶段的项目类型 / 技术栈适配，使其能覆盖不同类型项目（Java 等）在代码设计、前后端、数据库、MVC 分层、安全漏洞等维度上的审查需求。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TS 5.9 / Node ≥20.19 / Commander 14 / Vitest 3；本地 CLI（16 命令，无服务端/数据库/HTTP API）；projectType=`cli-tool`；单一真源清单（含 `review-dimensions.ts`）；改模板后 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 审查维度 R1-R9 单一源 `src/core/templates/review-dimensions.ts`，技能 MUST 插值引用（守则 13）；模板改后 build + generate:skills；白名单走共享常量；**「`feature-doc` 的框架档案与 `proposal-review` 的语言/框架专项检查改为运行时按项目实际信息探测，不内置任何框架预设」（第 349-351 行）——与新增技术栈检查项存在张力，需用户裁决**；`project-type.ts` 确定性判定 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | Markdown 唯一真源；handoff 包；验证锚点单一源；就绪门 5 判定；终检顺序 partial→ready→strict→handoff |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 审查维度/分级/阈值只在 `review-dimensions.ts` 维护，技能不得手写副本；模板正文唯一源 + `derive-command` 派生；白名单共享常量 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest 3.2.6；改模板后 build + generate:skills；纯函数内核优先单测；文档锚点机械校验 |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读（摘要） | ok（score 82） | 项目领域术语与命令边界 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读（摘要） | ok（score 100） | 分层与单一真源架构约定 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读（摘要） | ok（score 100） | 制品/回执/配置数据契约 |
| `.iagent/skills/integration.md` | integration | 是 | 已读（摘要） | ok（score 75） | 外部工具（CodeGraph / Git）集成边界 |
| `.iagent/skills/testing.md` | testing | 是 | 已读（摘要） | ok（score 71） | 测试与文档锚点约定 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读（摘要） | ok（score 80） | 构建、快照生成与版本发布 |

> 覆盖缺口：`iagent skills --json --phase design` 输出未含 `coverage` 字段，无法确认 `missing` / `legacy`（WARN，不阻断）；本项目 `cli-tool`，frontend / service 维度按覆盖矩阵不适用。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 见 Background 原文。

**确认后的提示词基线**: 同原始提示词（目标 / 对象 / 范围 / 歧义无实质不明确；约束与验收为细节级缺失，按 [假设] 处理：本次为「审计 + 能力完善」型变更，落点限于本仓库模板层 / 确定性内核 / 测试 / 文档，不改运行期用户业务代码）。

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## 功能流程图

```mermaid
flowchart TD
    N1[N1 读取扫描基线与配置 context] --> N2[N2 项目类型适用性判定]
    N1 --> N3[N3 派生技术栈审查档案]
    N2 --> N4[N4 合并审查适用性计划]
    N3 --> N4
    N11[N11 加载 review 规则基线] -.-> S{阶段}
    N4 --> S
    S -->|design · explore| N5[N5 设计阶段审查镜头]
    S -->|design · propose| N6[N6 提案设计审查自检]
    S -->|proposal-review| N7[N7 提案复查条件化清单]
    S -->|verify-proposal| N8[N8 技术栈检测]
    S -->|implement · apply| N9[N9 批后增量审查]
    S -->|code · verify/review| N10[N10 代码终审 R1-R9 + 栈检查]
    N5 --> N12[N12 分级判定与报告落盘]
    N6 --> N12
    N7 --> N12
    N8 --> N12
    N9 --> N12
    N10 --> N12
    N12 --> N13[N13 归档就绪检查只读 summary]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 读取 `.iagent/scan-baseline.json` 与 `.iagent/config.yaml` context | 任一审查 / 设计阶段开始 | `src/core/project-scan.ts:421-486`（`signals.languages` / `build[].facts`）；`.iagent/config.yaml` | 基线缺失 → context 关键词回退 → 均无 → 全 `conditional` + WARN → N2 |
| N2 | 项目类型适用性判定（每维 applicable / conditional / not-applicable） | N1 得到 `projectType` | `src/core/project-type.ts:144`；`src/core/templates/review-dimensions.ts:421` | `unknown` → 回退 plan / 全 conditional + WARN → N4 |
| N3 | 派生技术栈审查档案（语言 / 框架画像 + 栈附加检查项） | N1 得到 languages / build facts（或 context） | `[新建]` `src/core/templates/review-stacks.ts`（`resolveReviewStacks` 等纯函数） | 栈无法判定 → 仅通用 R1-R9 + WARN → N4 |
| N4 | 合并「审查适用性计划」（projectType 矩阵 + 技术栈档案） | N2 与 N3 完成 | `[新建]` `review-stacks.ts` / `review-dimensions.ts` 扩展选项 | monorepo 多栈 → 取并集 + 冲突 WARN → 阶段分支 |
| N11 | 加载 review 规则基线（三层；`review.md` 默认 + 按栈蒸馏） | 各审查阶段入口（N5-N10） | `src/core/templates/workflows/review.ts:37`；`src/core/project-config.ts:603,630`；`[新建]` `defaultRuleFileContent('review')` 与 project-init 蒸馏步骤 | `review.md` 缺失 / 未在 rules 列表 → 记「不存在」不阻断 |
| N5 | 设计阶段审查镜头（explore 1.5.5 同轮，不新增停点） | 阶段=design（explore） | `src/core/templates/workflows/spec-explore.ts:560-564`（改造：读基线 + 适用性 + 栈 + 设计检查项） | P0 → 进入实现前 MUST 修复 |
| N6 | 提案设计审查自检（propose 5.1.a.1，不新增门） | 阶段=design（propose） | `src/core/templates/workflows/spec-propose.ts:198`（改造：全适用维度 + 栈检查项） | P0 就地修正后重跑 ≤3 |
| N7 | 提案复查（按项目类型条件化 8 组清单 + 修正过期路径） | 提案复查调用 | `src/core/templates/workflows/proposal-review.ts:477-621`（改造） | P0 补制品 / P1 建议 / P2 可选 |
| N8 | 提案验证门技术栈检测（`.iagent/config.yaml` + 基线） | 提案验证门执行 | `src/core/templates/workflows/spec-verify-proposal.ts:273-307`（改造；旧路径 `:252,277`） | 基线 / CLI 不可用 → 内联判定 + WARN |
| N9 | 实现阶段批后增量审查（仅本批改动文件） | 每批编译检查通过后 | `src/core/templates/workflows/spec-apply.ts:76` | P0 → 阻断本批、不勾选任务、修复 ≤3 |
| N10 | 代码阶段终审（R1-R9 + 栈检查 + 提案一致性） | 实现验证桥后 / 独立 review | `src/core/templates/workflows/review.ts:59-135` | P0/P1 → 阻断归档、修复 ≤3 |
| N12 | 分级判定（design/implement 阻断 P0；code 阻断 P0+P1）与报告落盘 | 任一阶段审查结论产生 | `src/core/templates/review-dimensions.ts:213-217,581-600`；`review.ts:105-127` | 工作区不可写 → 降级临时目录 + WARN |
| N13 | 归档就绪检查只读 `review-report.md` `**summary**:` 行 | 归档确认门之前 | `src/core/templates/workflows/auto-workflow.ts:166-179`；`workflow.ts:383` | `fail` / 缺失 / 不可解析 → 阻断归档门 |

> 确认后的流程图 = **流程基准**；未经用户确认的流程图 MUST NOT 作为提案的生成锚点。
> 提案 / 验证阶段发现遗漏节点 MUST 回到 1.5.5 更新并重新确认，MUST NOT 在 tasks.md 中静默补节点。

## Analysis

### Deep Analysis Trigger
- Triggered: Yes
- Reason: 主题含「检查 / 完善 / 改进」修改意图，命中既有审查能力（`review-dimensions.ts`、`review.ts`、`proposal-review.ts`、`spec-explore.ts`、`spec-propose.ts`、`spec-verify-proposal.ts`）
- Scope: 审查维度单一源、适用性判定、三阶段接入模板、项目类型 / 扫描基线、规则文件体系

### Capability Exploration Memory (injected)
- `openspec/specs/review/explorations.md`：`improve-verify-review`（D1 改动对象 = 三技能模板；D2 一致性检查点条件挂接、五维保持不变；D5 结构层证据分工）。
- `openspec/specs/spec-verify-proposal/explorations.md`：`improve-verify-review`（D2 能力点并入既有维度、不改 D1-D10/90%）、`improve-proposal-generation-completeness`（D4 门预算/90%/维度编号/公式不改；D10 压缩自检不新增门）。
- 归档变更 `2026-12-12-upgrade-review-multistage-dimensions`（前序 review 升级）：已读 exploration / proposal 摘要，确认现有 R1-R9、三阶段、适用性判定（仅按 projectType）设计意图；该变更规格 `review-dimensions` / `review-multistage` 未同步进 `openspec/specs/`（本机主规格缺失，仅归档目录存在）。

### Architecture Flow
- 单一源：`src/core/templates/review-dimensions.ts`（R1-R9 定义 / 分级 / 阈值 / 适用性 / 渲染）
- 消费方：`review.ts`（全量）、`spec-explore.ts`（`renderReviewSection('design')`）、`spec-propose.ts`（5.1.a.1 自检）、`spec-apply.ts`（6.6 批后增量）、`proposal-review.ts`（引用 + 自有 8 组清单）、编排技能（workflow / auto-workflow / debug）
- 数据来源：`.iagent/scan-baseline.json`（projectType v3、`signals.languages`、`signals.build[].facts` 含 `dep:<name>`）与 `.iagent/config.yaml` context
- 规则：`iagent rules --json --type review`（`review.md` 为 phase 层，但 init/项目初始化不生成 `review.md`）

### Identified Symbols
- `REVIEW_DIMENSIONS` (`src/core/templates/review-dimensions.ts:60`)：R1-R9 维度定义（通用检查项）
- `resolveReviewApplicability` (`src/core/templates/review-dimensions.ts:421`)：仅按 `projectType` + context 关键词判定适用性
- `renderReviewSection` (`src/core/templates/review-dimensions.ts:581`)：三阶段静态渲染
- `detectProjectType` (`src/core/project-type.ts:144`)：项目形态判定（7 类 + unknown），不含语言 / 框架
- `describeBuildFacts` (`src/core/project-scan.ts:422`)：构建依赖事实 `dep:<name>`（Maven/Gradle/npm/python 均抽取）
- `RULE_FILE_NAMES` / `MANAGED_RULE_TYPES` (`src/core/project-config.ts:603,630`)：仅 impl/test/spec 为受管规则文件，无 `review.md`

## Codebase Findings

### Discovered Files
- `src/core/templates/review-dimensions.ts`：R1-R9 单一源（600 行）
- `src/core/templates/workflows/review.ts`：review 技能（读 scan-baseline projectType + resolveReviewApplicability 规则）
- `src/core/templates/workflows/spec-explore.ts`：1.5.5 设计阶段审查镜头（静态 `renderReviewSection('design')`）
- `src/core/templates/workflows/spec-propose.ts`：5.1.a.1 设计阶段审查自检（仅 R5 + R9）
- `src/core/templates/workflows/spec-apply.ts`：6.6 批后增量审查
- `src/core/templates/workflows/proposal-review.ts`：提案复查（自有 8 组检查清单 + 语言/框架专项检查 A-G）
- `src/core/templates/workflows/spec-verify-proposal.ts`：技术栈检测 + 技术栈专项检查（TypeScript / Java/JSP / Python / Go / Rust）
- `src/core/templates/workflows/test.ts:33-52`：Java 栈框架子类型判定先例（spring-boot / spring-mvc / traditional-web）
- `src/core/project-type.ts`、`src/core/project-scan.ts`、`src/core/project-config.ts`、`src/core/skill-coverage.ts`
- `test/review-dimensions.test.ts`、`test/review-multistage.test.ts`、`test/review-dimensions-contract.test.ts`、`test/verify-review-checkpoints.test.ts`

### Pattern Matches / 现状缺口（证据）

1. **审查维度检查项为通用清单，无技术栈差异**：`review-dimensions.ts:60-183` R1-R9 的 `checks` 全部语言无关（如 R4 仅「SQL 是否参数化」、R6 仅「反序列化与不安全依赖版本」一条）；无 Java/Spring MVC/MyBatis/JPA/JSP、Node、Python 等栈的具体检查项。
2. **适用性只按项目形态，不按技术栈**：`review-dimensions.ts:289-367` `APPLICABILITY` 键仅为 `projectType`（cli-tool / library / frontend-app / backend-service / web-fullstack / monorepo-multi-app / legacy-web）；Java Spring 后端与 Node Express 后端得到完全相同的检查集。`review.ts:67-71` 步骤 2 只读 `projectType` 与 context 回退。
3. **探索 / 提案阶段接入浅且不适配**：
   - `spec-explore.ts:560-564` 设计阶段审查镜头仅静态渲染 R1-R9 骨架，未读 `projectType` / 适用性 / 技术栈（全文 grep 无 `scan-baseline` / `projectType` / `适用性`）。
   - `spec-propose.ts:198` 5.1.a.1 自检只核对 R5 敏感字段 + R9 破坏性变更，未覆盖 R2/R3/R4/R6 等设计面，未解析适用性。
   - `proposal-review.ts:481-566` 8 组检查清单含大量传统 Web/JSP 预设措辞（分页标签、hidden 字段、EL 表达式、refreshList submit、DAO 异常），未按项目类型条件化；`proposal-review.ts:629` 仍写 `openspec/config.yaml`（应为 `.iagent/config.yaml`）；`proposal-review.ts:664` 对照 `CLAUDE.md`；`proposal-review.ts:621` 声明「不内置任何特定框架预设」。
   - `spec-verify-proposal.ts:252,277` 技术栈检测读 `openspec/config.yaml`（旧路径）；`:279-285` 关键词表仅 5 种语言；`:294-307` 技术栈专项检查仅 3-7 条浅检查（Java/JSP 仅列名大小写 / 分页标签 / 浏览器兼容）。
4. **规则基线缺 review 类型默认规则**：`project-config.ts:603-607` RULE_FILE_NAMES 仅 impl/test/spec，`MANAGED_RULE_TYPES`（`:630`）同；`review.ts:37` 声明 `phase` 层 `review.md` 存在时必读，但 init / project-init 不生成、不蒸馏 `review.md`，不同项目类型无默认审查规则基线。
5. **确定性能力已具备但未被审查消费**：`project-scan.ts:421-486` 已从 Maven/Gradle/npm/python 抽取 `dep:<name>` facts、`signals.languages` 扩展名计数；`test.ts:33-52` 已有 Java 栈框架子分类先例；审查侧未消费。
6. **约束与尺寸现状**：
   - `AGENTS.md:349-351`「不内置任何框架预设」约束（需裁决是否更新措辞）。
   - 技能快照 JS 字符 / 行数：`spec-propose` 20,398 字符 / 366 行（余量 ~3.6k 字符）；`spec-apply` 20,345 / 339；`spec-verify-proposal` 14,342 字符 / **496 行（仅 4 行余量，仅能改写等量行或下沉 references）**；`review` 8,027 / 197；`spec-explore` 9,357 / 178；`proposal-review` 12,021 / 448（余 52 行）。
   - 契约测试锁定：技能总数 23、review allowedTools 不变、D1-D10 / 90% / 公式不变、R5/R6 分列、三阶段阈值不变（`test/review-dimensions-contract.test.ts`、`test/review-dimensions.test.ts`、`test/review-multistage.test.ts`）。

## Questions

### 批量 1（L1-L3，用户已确认「确认」）
- L1 意图：在既有 R1-R9 九维 + 三阶段框架上补齐「技术栈感知」与「设计阶段深化」，不新增技能（保持 23），不改 R1-R9 / P0-P2 / 三阶段阈值 / D1-D10 / 90%。
- L2 方案：① 新增技术栈审查档案单一源；② explore 1.5.5 + propose 5.1.a.1 按适用性 + 技术栈做设计阶段检查；③ proposal-review 8 组清单按项目类型条件化 + 修过期路径 + 接入单一源；④ spec-verify-proposal 技术栈检测改读 `.iagent/config.yaml` + 扫描基线；⑤ `review` 纳入受管规则文件 + project-init 按栈蒸馏 review 规则；⑥ 不加新 CLI。
- L3 异常：基线缺失 → context 回退 → 全 conditional + WARN；未知栈 → 通用 R1-R9、不误判 not-applicable；存量 / 旧调用方向后兼容。
- 裁决项：D1=A（新增技术栈审查档案单一源）；D2=A（修订 AGENTS 措辞）；D3=A（纳入 review 受管规则层）；D4=B（不新增 CLI，纯函数 + 模板确定性表格）。

### 批量 2（L4-L5，用户已确认「确认」）
- L4 一致性：D1-D10 无硬冲突（自动直通）。
- L5 边界场景 BS-1 ~ BS-10 全部确认（见「边界场景」段）。

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 技术栈审查档案（review stack profile） | 由扫描基线 `signals.languages` 与 `build[].facts`（`dep:<name>`）确定性派生、以 `.iagent/config.yaml` context 关键词为回退的语言/框架画像（如 Java + Spring MVC + MyBatis），决定附加到 R1-R9 各维度的检查项组；R1-R9 编号不变，检查项下沉 references | 框架预设、技术栈模板 |
| 审查适用性计划（review plan） | `projectType` 适用性矩阵与技术栈审查档案合并后的确定性判定结果（每维 applicable/conditional/not-applicable + 命中的技术栈检查项组） | 审查配置、维度开关 |

## 架构决策

- ADR-0008: 审查技术栈适配采用确定性信号驱动的「技术栈审查档案」而非内置框架预设 — 由扫描基线 `signals.languages` + `build[].facts` 派生语言/框架画像（context 回退），按维度附加检查项；同步将「不内置任何框架预设」修订为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」
  File: `openspec/docs/adr/0008-review-stack-profile.md`（流程最终确认后创建）

> ADR 三条件复核：① 难以逆转（跨模板 / 内核 / 规则 / 测试的检查项模型一旦被消费方依赖，回退成本高）；② 脱离上下文会令人意外（表面与既有「不内置框架预设」约定相反）；③ 真实权衡（确定性档案 vs 纯运行时探测）。三项满足，提议该 ADR。

## 边界场景

- [x] BS-1：无 `scan-baseline.json`（旧项目 / 未 init）→ 回退 `.iagent/config.yaml` context 关键词；均无 → 全 `conditional` + WARN，不阻断。
- [x] BS-2：Java `legacy-web`（JSP + web.xml）与 `backend-service`（Spring Boot REST）共享语言栈但检查侧重点不同 → 档案需同时支持形态 + 栈组合。
- [x] BS-3：`monorepo-multi-app`（Java 后端 + 前端）→ 适用性与技术栈检查项取并集，冲突记 WARN。
- [x] BS-4：`spec-verify-proposal` 行数仅余 4 行 → 新增内容 MUST 下沉 references 或等量替换。
- [x] BS-5：扫描基线 `candidates`（jar 候选）不得作为技术栈结论（沿用 project-type-detection 纪律：候选不等同实际使用）。
- [x] BS-6：存量变更 / 旧技能调用方无项目类型信号 → 退回通用 R1-R9 行为不变（向后兼容）。
- [x] BS-7：未知技术栈（如 Go / Rust）→ 通用 R1-R9 + 基础语言检查，不误判 `not-applicable`，记 WARN。
- [x] BS-8：已有 `.iagent/rules/review.md` 含人工域 → 规则对齐只改人工域外内容，人工域逐字保留，MUST NOT 重新序列化 YAML。
- [x] BS-9：`review.md` 被用户删除 / 未在 `rules:` 列表 → 规则基线记「不存在」，不阻断（三层加载 fail-open）。
- [x] BS-10：context 声明与基线事实矛盾（如 context 写 Java 但无 Java 源码信号）→ 基线/代码事实优先，矛盾呈现在门或报告（代码事实优先）。

## Decision Process

### 决策树（1.3.1）
1. **D1 变更落点与边界**（只改模板 / 加确定性内核 / 加规则默认 / 加 CLI 命令）
   - 1.1 技术栈适配实现方式（新增单一源档案 vs 仅强化通用维度）
   - 1.2 是否新增确定性 CLI 判定出口
2. **D2 规则层**：`review.md` 默认 / 蒸馏规则是否纳入本次
3. **D3 阶段接入**：explore / propose / proposal-review / spec-verify-proposal 的改造范围
4. **D4 约束裁决**：AGENTS「不内置任何框架预设」措辞如何对齐
5. **D5 兼容与预算**：R1-R9 / P0-P2 / 三阶段阈值 / D1-D10 / 90% / 技能总数 / 白名单 / 尺寸预算

→ 决策树已由批量 1 全部裁决（见 Decisions）。

## Decisions

- **D1（意图与边界）**：在既有 R1-R9 九维 + 三阶段审查框架上补齐「技术栈感知」与「设计阶段深化」；不新增技能（保持 23）；不改 R1-R9 编号、P0/P1/P2 分级、三阶段阻断阈值、D1-D10、90% 阈值与总分公式；不扩大 allowedTools。
- **D2（技术栈适配方式 = 新增确定性技术栈审查档案单一源）**：从 `.iagent/scan-baseline.json` 的 `signals.languages` + `build[].facts`（`dep:<name>`）确定性派生语言/框架画像（`.iagent/config.yaml` context 关键词回退），覆盖 Java（Spring Boot/MVC、MyBatis/MyBatis-Plus、JPA/Hibernate、JSP/Struts 传统 Web、JDK/依赖漏洞/反序列化）、Node/TS（Express/Nest、Vue/React）、Python（Django/Flask）等；按维度附加检查项、下沉 references，R1-R9 编号不变；采用 D1=A。
- **D3（设计阶段深化，不新增停点）**：`spec-explore` 1.5.5 与 `spec-propose` 5.1.a.1 读取扫描基线解析适用性 + 技术栈，按适用维度做设计阶段检查（DB 表/事务/索引设计、API 契约、MVC 分层、鉴权与安全设计、依赖选型），结论并入既有容器 / 自检，MUST NOT 新增用户停点或门。
- **D4（proposal-review 条件化）**：现有 8 组清单按项目类型条件化（legacy-web 组仅传统 Web 触发），修正 `openspec/config.yaml` → `.iagent/config.yaml` 过期路径，接入 R1-R9 单一源 + 技术栈档案引用。
- **D5（spec-verify-proposal 技术栈检测）**：改读 `.iagent/config.yaml` + 扫描基线（取代旧关键词表），与档案共用同一技术栈画像。
- **D6（review 受管规则层）**：`review` 纳入受管规则文件：`.iagent/rules/review.md` 默认通用 review 规则 + project-init 按探测到的技术栈蒸馏 review 规则行（人工域保护、逐行段替换、MUST NOT 重新序列化 YAML 沿用既有约束）。
- **D7（不新增 CLI 命令）**：确定性内核以纯函数模块 + 模板内确定性映射表 / 步骤承载，技能读 `.iagent/scan-baseline.json` 执行；不新增 CLI 命令。
- **D8（AGENTS 措辞修订）**：把「不内置任何框架预设」修订为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」，同步更新 AGENTS.md 与 `proposal-review.ts:621`。
- **D9（异常与兼容）**：基线缺失回退 context 关键词；均无 → 全 `conditional` + WARN 不阻断；技术栈无法判定 → 仅通用 R1-R9，不误判 `not-applicable`；存量变更 / 旧调用方行为不变。
- **D10（尺寸预算）**：`spec-verify-proposal` 主文件仅余 4 行，新内容下沉 references 或等量替换；其余模板遵循 ≤500 行 / ≤24,000 字符预算。

## 硬约束

- 技能总数保持 23，不新增技能 — source: D1
- R1-R9 编号 / P0-P1-P2 分级 / 三阶段阻断阈值（design、implement 阻断 P0；code 阻断 P0+P1）不变 — source: D1
- D1-D10 编号 / 90% 阈值 / 总分公式不变 — source: D1
- allowedTools 不扩大为 `Bash(*)`，新条目走 `tool-whitelist.ts` 共享常量 — source: D1
- 不新增用户停点 / 不新增确认门 — source: D3
- 不新增 CLI 命令 — source: D7
- 不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动 — source: D8
- 基线 / 代码事实优先于 context 声明 — source: D9
- 安全边界：不写入凭据值或可复现攻击载荷 — source: D1


## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|

## Pending

### For Phase 2 Impact Analysis
- `review-dimensions.ts`（604 行）：新增技术栈档案 / 适用性扩展（HIGH）
- `review.ts` / `spec-explore.ts` / `spec-propose.ts` / `spec-apply.ts` / `proposal-review.ts` / `spec-verify-proposal.ts`（HIGH）
- `project-scan.ts` / `project-type.ts`（若需扩展栈派生）（MEDIUM）
- `project-config.ts`（若加 review 规则默认）（MEDIUM）
- `test/review-*.test.ts`、`test/skills-parity.test.ts`、`test/skill-size-budget.test.ts`、`test/template-language.test.ts`、`test/allowed-tools.test.ts`（HIGH）
- `AGENTS.md` / `docs/` / `skills/` 快照（MEDIUM）

### Security Concerns
- 技术栈检查项若写入具体攻击载荷样例会违反安全边界 → 只写类别与修复方向（`review-dimensions.ts:252`）。

### Business Validation
- 「不内置任何框架预设」约束与 Java 技术栈检查项的需求如何同时满足（见批量 1 L1/L2）。

### Unresolved Decisions
- 无（批量 1 已裁决 D1-D4；待批量 2 确认边界场景）
