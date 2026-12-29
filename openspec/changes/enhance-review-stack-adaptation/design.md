## Context

审查能力当前由单一源 `src/core/templates/review-dimensions.ts` 承载 R1-R9 维度、分级、三阶段阈值与适用性判定；消费方为 `review.ts`、`spec-explore.ts`（1.5.5 设计镜头）、`spec-propose.ts`（5.1.a.1 自检）、`spec-apply.ts`（6.6 批后增量）、`proposal-review.ts`（提案复查）与编排技能。项目信号来源为 `.iagent/scan-baseline.json`：`projectType` 由 `src/core/project-type.ts` 确定性判定，`signals.languages` 为扩展名计数，`signals.build[].facts` 为 `dep:<name>` 依赖事实（Maven / Gradle / npm / Python）。规则层由 `src/core/project-config.ts` 受管 `impl` / `test` / `spec` 三类规则文件，`review.md` 可被 `iagent rules --type review` 识别但不受管。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/review-stacks.ts`（新建） | 技术栈审查档案纯函数与渲染 | 新增派生前置、计划合并、映射表与检查项渲染 | 信号命名与既有 baseline facts 不一致 → 以 `project-scan.ts` 现有 `dep:<name>` 与扩展名事实为准 |
| `src/core/templates/review-dimensions.ts` | 审查维度单一源 | 引用技术栈档案渲染到 references；扩展适用性计划（不改维度编号与阈值） | 破坏 `resolveReviewApplicability` 原签名 → 保留原签名，新增扩展选项 / 新函数 |
| `src/core/project-config.ts` | 规则文件受管 | `review` 纳入 `MANAGED_RULE_TYPES` 与默认规则内容 | 影响既有测试对 3 个受管文件的断言 → 同步更新断言 |
| `src/core/templates/workflows/*.ts` | 技能模板 | review / proposal-review / spec-explore / spec-propose / spec-verify-proposal / project-init 正文改造 | 触及尺寸预算与既有契约测试 → 新内容下沉 references，保持关键短语与门数量 |
| `AGENTS.md` | 仓库约定 | 「不内置任何框架预设」措辞修订 | 文档锚点测试 → 同步修订并跑 `doc-anchors` |

> 符号级影响面与受影响文件清单见 proposal.md 的 `### Impact Analysis` 与 `### 直接影响的文件`，本处不复制。

**流程基准（引用自 exploration.md `## 功能流程图`，不重建流程）**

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

关键操作节点清单（节点 / 操作 / 触发条件 / 证据位置 / 异常路径）见 `exploration.md` 的 `## 功能流程图`。

## Goals / Non-Goals

**Goals**:
- 让 R1-R9 审查检查项随项目技术栈（Java / Node / Python 等）确定性适配，覆盖 MVC 分层、数据库 / ORM、安全漏洞与依赖漏洞、前端安全等专项（D2）。
- 让探索 / 提案阶段的设计审查（`spec-explore` 1.5.5、`spec-propose` 5.1.a.1）按适用性与技术栈执行，且不新增用户停点（D3）。
- `proposal-review` 清单按项目类型条件化，`spec-verify-proposal` 技术栈检测统一到 `.iagent/config.yaml` + 扫描基线（D4、D5）。
- `review` 纳入受管规则层（`.iagent/rules/review.md`），`project-init` 按技术栈蒸馏审查规则（D6）。

**Non-Goals**:
- 不新增技能（技能总数保持 23）、不新增 CLI 命令（D1、D7）。
- 不改变 R1-R9 维度编号、P0/P1/P2 分级、三阶段阻断阈值、D1-D10、90% 阈值与总分公式（D1）。
- 不扩大任何技能的 `allowedTools`（D1）。
- 不改变 `resolveReviewApplicability` 既有必选参数语义与返回值结构。
- 不在本次引入 Go / Rust / C# 的完整检查项档案（仅保留语言识别与回退通用检查，后续可扩展）。

## Decisions

### DD1: 技术栈审查档案以独立纯函数模块承载，由 `review-dimensions.ts` 引用渲染（探索 D2、D7）
- **选择**: 新建 `src/core/templates/review-stacks.ts`，导出 `resolveReviewStacks`、`resolveReviewPlan`、`renderReviewStackChecks` / `renderReviewStackMapping` 等纯函数；`review-dimensions.ts` 的 `REVIEW_DIMENSIONS_REFERENCE_FULL` 拼接其渲染结果。
- **理由**: 维度定义单一源不扩容语义；技术栈档案独立成模块便于单测与后续扩展；不新增 CLI，映射表随 references 渲染，技能对基线做确定性查表。
- **备选**: 直接内联进 `review-dimensions.ts`（单文件过大、职责混杂）；新增 `iagent review-plan` CLI 命令（扩大命令面与同步成本，已否决）。

### DD2: 技术栈信号只消费确定性事实（探索 D2、BS-5）
- **选择**: 只读 `signals.languages` 扩展名计数与 `signals.build[].facts` 的 `dep:<name>`（以及 context 关键词回退）；不读 `candidates`。
- **理由**: 延续 `project-type-detection` 纪律：依赖候选 ≠ 实际使用。
- **备选**: 读取 `candidates` 中的 jar 名（易误判，已否决）。

### DD3: 适用性计划合并保持 `resolveReviewApplicability` 原签名（探索 D2、D9）
- **选择**: 新增 `resolveReviewPlan(projectType, options)` 作为合并入口（内部调用 `resolveReviewApplicability` 与 `resolveReviewStacks`）；`ReviewApplicabilityOptions` 追加可选 `stack` 字段。`not-applicable` 维度过滤其栈检查项；monorepo 并集沿用既有 `unionApplicability` 语义并合并栈。
- **理由**: 既有测试与调用方零破坏；向后兼容。
- **备选**: 修改 `resolveReviewApplicability` 返回结构加入 stack（破坏既有调用与断言，已否决）。

### DD4: 设计阶段审查接入不新增停点，内容下沉 references（探索 D3、D10）
- **选择**: `spec-explore` 1.5.5 与 `spec-propose` 5.1.a.1 只改写既有段落指向「技术栈审查档案 + 适用性解析 + 适用维度设计检查」；`spec-verify-proposal` 技术栈检测细则下沉 `references/` 以守住 496/500 行；`spec-propose` 保持 ≤24,000 字符。
- **理由**: 门预算（每阶段至多 1 个流程级阻塞门）与尺寸预算是硬约束。
- **备选**: 在 explore 新增独立设计审查门（违反门预算，已否决）。

### DD5: review 规则纳入受管规则文件，蒸馏写入人工域（探索 D6）
- **选择**: `MANAGED_RULE_TYPES` 扩为 `['impl', 'test', 'spec', 'review']`；`RULE_FILE_NAMES` 不加映射（回退 `review.md`）；`defaultRuleFileContent('review')` 补全通用审查常量行；`project-init` 第 10 步追加 review 规则蒸馏（人工域区间内、非阻断）。
- **理由**: 复用既有规则重建 / 人工域保护基础设施，不改 YAML 序列化路径。
- **备选**: 不改受管类型，仅模板正文要求（`init` 不生成，规则基线始终缺失，已否决）。

### DD6: 修订「不内置任何框架预设」措辞（探索 D8）
- **选择**: AGENTS.md 与 `proposal-review.ts:621` 改为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」；ADR-0008 记录该权衡。
- **理由**: 技术栈档案来自确定性信号而非产品预设，断言仍成立；消除字面冲突。
- **备选**: 保留原文并仅以检查项类别表述（无法承载 Java / MyBatis 等专项，已否决）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 技术栈推断误判（如依赖存在但未使用） | 只消费客观 facts 且输出 warnings；未知栈回退通用 R1-R9，不误判 `not-applicable` |
| 受管规则新增 `review` 影响既有 init / update 测试与用户项目既有 `review.md` | 人工域逐字保留；同步更新受影响测试断言；`iagent update` 对齐常量域而非覆盖人工域 |
| 模板改动触及尺寸预算（`spec-verify-proposal` 496/500 行） | 新内容下沉 references / 等量替换；`pnpm test` 的 `skill-size-budget` 守护 |
| 契约测试对维度 / 阈值 / 技能数 / 白名单的锁定 | 保持 23 技能、R1-R9、阈值、allowedTools 不变，仅新增附加检查项 |
| 语言一致性测试拦截英文短语 | 模板正文以中文书写，标识符一律用反引号包裹 |
