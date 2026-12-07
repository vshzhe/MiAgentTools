# doctor-orphans-and-docs-alignment — 探索

## Background

用户诉求（原文）：

> 用 iagent 重新初始化一下本项目
> C 两个都做

上下文：`iagent update` + `iagent init` 已执行完毕。执行后的两处不一致：

1. **`iagent doctor` 孤儿误报**：本仓 172 个产物被判为「不在生效 workflow 集」。根因在
   `src/core/doctor.ts:204` —— 把**工具 id 列表**（`claude` / `pi` / `opencode`）当作
   `effectiveWorkflows` 传给 `scanReconcileOrphans`，而该函数期望 workflow id 列表
   （`src/core/reconcile.ts:79-82`）。`init` / `update` 用 `resolved.workflows`（23 个 id），
   因此正确报出 12 个真实遗留（migration / svn-commit）。doctor 报 172，方向性错误。
2. **`docs/project/` 知识文档陈旧**：生成于 2026-11-09~11-13，此后约 20 个提交未对齐。
   已实证过期的事实：
   - 「13 个命令」→ 实际 `iagent --help` 顶层命令 15 个（命令实现文件 16 个，`onboarding.ts` 非命令）
   - 「74 个 `*.test.ts`」→ 实际 96 个
   - `spec` 子命令清单缺 `sync` / `retire` / `sidecar` 之外的新增项（实测 12 个）
   - `git` 子命令（status / init / branch / merge）未进文档
   - `doctor` 命令与 `src/core/doctor.ts` 未被文档收录（模块覆盖率检查：0 处提及）
   - `retire.ts` / `specs-apply.ts` / `divergence-check.ts` 同样未收录
   - `README.md:493` 的「1669 个用例 / 75 个测试文件」同样过期

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | 技术栈 TS 5.9 + Node ≥20.19 + Commander 14；分层 模板层→生成层→命令层；单一真源清单 |
| `AGENTS.md` | always | 是 | 已读 | 改模板后须 `pnpm build && pnpm generate:skills`；新增 CLI 命令须同步 `IAGENT_COMMANDS`；配置回写禁止重新序列化；测试沙箱主目录 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 Markdown；定稿前过就绪门；终检顺序 partial → ready → strict → handoff |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 技能模板/单一真源约定、配置写入非破坏、版本判定单一源 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest 3.2.6、`test/**/*.test.ts`、主目录沙箱 |

## 项目技能基线

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/backend-design.md` | 是 | 已读 | ok | 三层架构；单一真源优先；失败非阻断；新增公共能力面同步版本判定信号 |

> `iagent skills --json --phase design` 仅返回 `backend-design`（`backend-implement` 为 implement-only，设计阶段不加载）。

## 提示词基线 (Prompt Baseline)

**原始提示词**: C 两个都做（承接上一轮：A 修 doctor 孤儿误报 / B 做 docs/project 增量对齐）

**确认后的提示词基线**: 在既有变更流程内完成两件事 —— ① 修复 `iagent doctor` 的孤儿误报（用生效 workflow 集而非工具集判定）；② 对 `docs/project/` 五类文档与 `AGENTS.md` / `README.md` 的过期事实做**增量对齐**（只更新已实证过期的数字、清单与新增模块，不整体重写、保留人工域与既有结构）。

## 功能流程图

```mermaid
flowchart TD
    N1[N1 doctor 读取 config] --> N2[N2 resolveWorkflows 得到生效集]
    N2 --> N3[N3 scanReconcileOrphans 比对]
    N3 -->|不在生效集| N4[N4 报告孤儿 + 修复提示]
    N3 -->|在生效集| N5[N5 无孤儿]
    N1 --> N6[N6 docs 增量对齐]
    N6 --> N7[N7 核对数字事实 vs 实测]
    N7 --> N8[N8 更新五类文档 / AGENTS.md / README]
    N4 --> N9[N9 doctor 输出]
    N8 --> N9
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 读取 `.iagent/config.yaml` 的 workflows | 运行 `iagent doctor` | `src/core/doctor.ts:96`（readProjectConfig） | config 缺失 → 按默认集（`resolveWorkflows(undefined)`） |
| N2 | 解析生效 workflow 集（含依赖注入） | N1 完成 | `src/core/profiles.ts:91`（resolveWorkflows） | — |
| N3 | 与已装产物比对 | N2 完成 | `src/core/reconcile.ts:79`（scanReconcileOrphans） | 扫描异常 → catch 忽略（只读提示） |
| N4 | 输出 `orphan-artifacts` info 与修复提示 | 有孤儿 | `src/core/doctor.ts:209` | — |
| N5 | 无孤儿则不输出 | 无孤儿 | 同上（total===0 分支） | — |
| N6 | 文档增量对齐 | 本次变更实施 | `docs/project/**`、`AGENTS.md`、`README.md` | 文档缺失 → 跳过该份并记 WARN |
| N7 | 逐项核对过期事实 | N6 前 | 实测：`iagent --help`（15 顶层命令）、`ls test/*.test.ts`（96）、`iagent spec --help`（12 子命令）、`iagent git --help`（4 子命令） | 无法确证 → 保留原文并标「未确认」 |
| N8 | 更新文档 | N7 核对完成 | 各文档文件 | 写失败 → WARN 非阻断 |
| N9 | 汇总输出 | — | — | — |

> `[新建]` 标记：无（全部为既有代码修复与既有文档对齐）。流程基准已确认。

## 需求发散

| 维度 | 内容 | 证据 / 标注 |
| :--- | :--- | :--- |
| 直接影响 | `doctor.ts` 的 orphans 分支改判据（工具集 → 生效 workflow 集）；五类文档与两个根文档的过期事实更新 | `src/core/doctor.ts:204`；`docs/project/architecture/技术框架.md:63/96/105`、`docs/project/modules/模块与功能点.md:15/20`、`docs/project/README.md:23`、`AGENTS.md:15/112`、`README.md:493` |
| 间接影响 | `iagent doctor` 输出条数由 172 → 12（仅剩真实遗留）；`init` / `update` 的孤儿提示与 doctor 口径一致 | `src/commands/init.ts:416`、`src/commands/update.ts`（resolved.workflows） |
| 契约影响 | doctor 的 `orphan-artifacts` 语义收窄为「与生效 workflow 集不符」；无 API/字段变更 | `src/core/doctor.ts:209` |
| 同类场景 | `init` / `update` 已用正确判据，无需改动；`reconcile` 函数签名不变（仅调用方修正） | `src/core/reconcile.ts:79`、`src/commands/init.ts:416` |
| 非功能影响 | 无性能变化（同一只读扫描，判据集合由 3 项变 23 项）；文档变更不影响运行时 | — |

## Analysis

### Deep Analysis Trigger
- Triggered: Yes
- Reason: 输入为「修复既有缺陷 + 文档对齐」
- Scope: `src/core/doctor.ts`、`test/doctor.test.ts`、`docs/project/**`、`AGENTS.md`、`README.md`

## Codebase Findings

### Discovered Files
- `src/core/doctor.ts`: 只读体检内核；orphans 分支在 `:202-218`，误用 `resolveActiveTools(...).map(t => t.value)`
- `src/core/reconcile.ts`: `scanReconcileOrphans(projectRoot, effectiveWorkflows)` —— 第二参语义为 workflow id
- `src/core/profiles.ts`: `resolveWorkflows(workflows?)` 返回 `{ workflows, injected }`（含依赖注入）
- `src/commands/init.ts:416` / `update.ts`: 均用 `scanReconcileOrphans(projectRoot, resolved.workflows)`（正确）
- `test/doctor.test.ts`: 165 行，9 个用例，**无** orphans 判据用例（缺口）
- `docs/project/README.md` / `architecture/技术框架.md` / `modules/模块与功能点.md` / `security/安全规范.md`
- `AGENTS.md:15`（13 个命令）、`:112`（74 个测试文件）、`README.md:493`（1669 用例 / 75 文件）

### Identified Symbols
- `runDoctor` (`src/core/doctor.ts:87`): 体检入口
- `scanReconcileOrphans` (`src/core/reconcile.ts:79`): 孤儿扫描
- `resolveWorkflows` (`src/core/profiles.ts:91`): 生效集解析
- `resolveActiveTools` (`src/core/project-config.ts`): 工具集解析（**不应**用于孤儿判定）

### Pattern Matches
- 既有正确用法：`init` / `update` 的 `scanReconcileOrphans(projectRoot, resolved.workflows)`
- 测试注入点：`DoctorOptions` 已支持 `detectGit` / `checkCli` 注入

### Capability Exploration Memory (injected)
- `openspec/specs/` 下**无** doctor 能力规格（`grep -rln "doctor" openspec/specs/` 仅命中规则配置与 project-init 蒸馏两份无关文档）
- `openspec/specs/align-config-rules`（刚归档）记录：`ensureProjectConfig` 契约与 rules 对齐 —— 与本变更无交集

### CodeGraph 扫描记录
- 2026-12-07：主通道 `codegraph_explore` 已完成（doctor / reconcile / profiles 调用链），索引可用（daemon 存活）
- `codegraph_impact` 未在宿主暴露：影响面以 Grep 引用计数估算（`scanReconcileOrphans` 2 处调用）

## Questions

### 批量 1（L1-L3，附 AI 建议）

- **L1 意图**：让 `iagent doctor` 的孤儿判定与 `init` / `update` 同口径（比对**生效 workflow 集**而非工具集）；并把 `docs/project/` 与根文档中已实证过期的事实对齐到当前实现。
- **L2 方案**：`doctor.ts` 改为 `resolveWorkflows(config?.workflows).workflows` 后传给 `scanReconcileOrphans`；补 1 条回归用例（技能目录名 = 已装 workflow 时应无孤儿 / 非 workflow 名时判孤儿）。文档走增量对齐：只改已实证过期的数字与缺失条目，保留既有结构与人工域标记。
- **L3 异常**：config 缺失 → 用默认集（`resolveWorkflows(undefined)`）而非空集，避免把全部产物判为孤儿；文档某份缺失 → 跳过并 WARN；文档写入失败 → WARN 非阻断。
- **L4 一致性**：已扫描 —— 与既有 `init` / `update` 判据一致，无技术选型冲突。
- **L5 边界**：见下。

## 术语表 (NEW)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 生效 workflow 集（effective workflow set） | `resolveWorkflows(config.workflows)` 的结果：用户配置（或默认集）+ 依赖注入补全；孤儿判定与产物过滤的唯一判据 | 工具集、已装清单 |
| 孤儿产物（orphan artifact） | 各工具目录下已安装、但其 workflow id 不在生效集内的 iagent 产物（技能 / 指令 / 宿主 agent 定义） | 孤立文件、多余产物 |

## 架构决策 (NEW)

无 ADR

## 边界场景 (NEW)

- [ ] B1：config 缺失 → `resolveWorkflows(undefined)` 取默认集；默认集内的产物不得被判孤儿
- [ ] B2：config 显式列 23 个 workflow → 已装 23 个技能全部不算孤儿；`migration` / `svn-commit` 等未列者仍判孤儿（12 项）
- [ ] B3：遗留 `iagent_` 下划线目录名 → 经 `skillIdToWorkflowId` 归一后比对（既有行为不变）
- [ ] B4：文档某份不存在 → 跳过并 WARN，不创建空壳
- [ ] B5：无法实证的事实（如未来新增但未核对）→ 保留原文并标「未确认」，MUST NOT 臆测数字

## Decision Process (NEW)

### Decision: doctor 孤儿判据

**Options Considered**:
- Option A: 改用 `resolveWorkflows(config?.workflows).workflows`
- Option B: 在 `scanReconcileOrphans` 内部自行解析 config
- Option C: 改 `doctor` 忽略孤儿检查

**Pros/Cons**:
- A: 与 init/update 同口径；调用点单行改动 vs 无
- B: 单一入口 vs 把 I/O 塞进纯扫描函数，破坏其可测试性
- C: 最小改动 vs 丢失真实诊断能力（12 个真实遗留将不可见）

**Chosen**: Option A
**Rationale**: 与既有正确实现一致，改动面最小且不改函数签名。

### Decision: 文档对齐方式

**Options Considered**:
- Option A: 增量对齐（只改实证过期项 + 补缺失模块）
- Option B: 全量重跑 project-init 语义扫描并整体重写
- Option C: 不改文档

**Pros/Cons**:
- A: 保留既有结构与人工域；风险低 vs 需逐项核对
- B: 覆盖最全 vs 会覆盖刚在 align-config-rules 中定向补写的说明，且耗时高
- C: 零风险 vs 文档继续漂移

**Chosen**: Option A
**Rationale**: 用户选择「增量对齐」；全量重写会与刚完成的定向更新冲突。

## Decisions

- **D1** `doctor` 的孤儿判定 MUST 使用 `resolveWorkflows(config?.workflows).workflows`（含依赖注入的生效集），MUST NOT 使用 `resolveActiveTools(...)` 的工具 id 列表。
- **D2** config 缺失时 MUST 回退默认集（`resolveWorkflows(undefined)`），MUST NOT 回退空集。
- **D3** `docs/project/` 与 `AGENTS.md` / `README.md` 采用**增量对齐**：只更新已实证过期的数字与清单、补录缺失模块；保留既有章节结构、证据锚点风格与人工域说明；无法实证的项标「未确认」，MUST NOT 臆测。
- **D4** 文档中的事实 MUST 来自本轮实测（`iagent --help` / `ls test/*.test.ts` / `iagent spec --help` / `iagent git --help` / vitest 输出），并在文档顶部记录本次对齐的提交范围或日期。

## 硬约束 (NEW)

- 孤儿判定 MUST 传 workflow id 集合（含依赖注入），MUST NOT 传工具 id — source: D1
- config 缺失时 MUST 回退默认集，MUST NOT 回退空集（否则全部产物误判为孤儿） — source: D2
- 文档对齐 MUST NOT 整体重写，MUST 保留既有章节结构与已存在的证据锚点 — source: D3
- 文档中的数字 MUST 来自本轮实测，MUST NOT 沿用旧值或臆测 — source: D4

## Scope Changes (NEW)

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|

## Pending (enhanced)

### For Phase 2 Impact Analysis
- `src/core/doctor.ts:204` orphans 判据 — Priority: HIGH
- `test/doctor.test.ts` 缺 orphans 用例 — Priority: MEDIUM
- `docs/project/**` 过期事实 — Priority: MEDIUM
- `AGENTS.md:15/112`、`README.md:493` — Priority: LOW

### Security Concerns
- 无（只读体检 + 文档）

### Business Validation
- 修复后 doctor 应报 12 个真实遗留而非 172 个

### Unresolved Decisions
- 无
