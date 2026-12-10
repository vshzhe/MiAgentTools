# 变更提案：skill-distill-coverage

## Why

`iagent_project_init` 第 11 步的技能蒸馏当前只沿「前端 / 后端」一维分域，每个分域再用一份固定散文清单（前端 8 条、后端 6 条）约束扫描范围。该形态有三个实证缺陷：

1. **轴太窄**：CLI / 库 / 工具类项目两侧都不成立。本仓 dogfood 产物 `.iagent/skills/` 只有 `backend-design.md` / `backend-implement.md`，前端侧整侧缺失；而 `docs/project/README.md` 明确记录了「数据库 / API 不适用」。同协议在纯 CLI 项目产出 65 行（大量「不适用」），在全栈项目（knowledge-hub）产出 197 行 —— 覆盖度取决于「扫描时恰好想到什么」。
2. **维度与项目类型解耦**：固定清单不含领域模型、集成面（三方库/HTTP/RPC/MQ/缓存/定时任务）、测试策略、构建发布、架构边界这些「不只应用文件」的维度。用户诉求 2（覆盖不同维度、贴合项目逻辑）无法由现有清单满足。
3. **覆盖不可核对**：蒸馏只产出人读报告。`skills-not-read` / `skillsRead` 仅存在于技能正文约定（`spec-verify.ts:176-177`），CLI 侧 `iagent spec conformance` 只校验 `--rules-read`（`src/commands/spec.ts:291`），`src/core/spec/validation/conformance.ts` 全文无 skills 实现 —— 没有任何确定性机制回答「该生成的维度是否都生成了」。「全量覆盖」因此无法验收。

同时，仓库内已有可复用但未被蒸馏消费的能力：`feature-doc` 的分层扫描与字段级契约协议、`test` 的 J1 项目类型判定表（仅 Java 视角、只服务测试）、外部 `codebase-design` 的删除测试与模块深度、`domain-modeling` 的术语表 + ADR 三条件。

## What Changes

- **新增项目类型确定性判定** `src/core/project-type.ts`：纯函数，输入扫描基线（新增 `signals.languages` 语言分布），输出 `{primary, confidence, evidence}`；类型集 `cli-tool` / `library` / `frontend-app` / `backend-service` / `web-fullstack` / `monorepo-multi-app` / `legacy-web` / `unknown`
- **扫描基线升 v3**：`project-scan.ts` 的 `SCAN_BASELINE_VERSION` 2 → 3，新增 `signals.languages`（扩展名 → 文件计数）与 `projectType` 字段；v2 读取路径保留（缺字段 → `projectType=null`）
- **新增覆盖矩阵** `src/core/skill-coverage.ts`：`项目类型 × 8 维度 → {适用性, 执行者, 关注点}` 确定性映射 + 覆盖清单读写与复核
- **维度集扩为 8 个**（`domain` / `architecture` / `data-contracts` / `frontend` / `service` / `integration` / `testing` / `build-release`），替代「前/后两端」分域；`scope`（frontend/backend/both）保留为兼容与筛选字段
- **改写蒸馏协议共享真源** `skill-distill.ts`：产物形态改为「每维度一份 `<dimension>.md`，>150 行分阶段拆分，单文件 ≤300 行」；新增「维度关注点」与「证据采集深度」（吸收 `feature-doc` 的分层扫描/字段级契约/反幻觉 6 条）
- **改写生成侧技能**：`frontend-skill-gen` 只负责 `frontend` 维度、`backend-skill-gen` 只负责 `service` 维度（清单降级为维度内关注点）；其余 6 个跨切维度由 `project-init` 第 11 步内联生成
- **`project-init` 第 11 步改编排**：类型判定 → 覆盖矩阵 → 按执行者分派（两生成侧并发 + 6 跨切维度内联）→ 单点注册 → 写覆盖清单 → 汇总报告
- **配置与枚举扩展**：`skills:` 新增可选角色组 `project`；`ProjectSkillRole` 扩三值、`readSkillsSection` 认第三组；frontmatter 新增可选 `dimension`；`iagent skills` 新增 `--dimension` 与输出 `coverage`
- **消费侧按维度**：`rule-selection.selectSkillEntries` 增 `dimension` 筛选；`iagent skills --json` 输出的技能基线在探索 / 提案 / 实现 / 一致性各处标注维度（`skills-not-read` 口径不变，仅 implement|both）
- **`test.ts` 类型判定改为消费单一源**：J1 表改为引用 `project-type.ts` 的结论，不再保留第二份类型判定表
- **文档与 ADR**：新增 `openspec/docs/adr/0005-dimension-first-skill-distillation.md`；`projectType` 一行写入 `docs/project/README.md` 索引；同步 `README.md` / `docs/skills-manual.md` / `docs/agent-contract.md` / `AGENTS.md`

**BREAKING**：无。项目类型与维度均为**增量**：存量 `frontend` / `backend` 配置、技能文件与 `--phase` / `--scope` 筛选语义不变；扫描基线 v2 仍可读；`iagent skills --json` 既有字段不变（只增 `dimension` 与 `coverage`）。

## Capabilities

### New Capabilities

- `project-type-detection`: 项目类型确定性判定（`project-type.ts` 纯函数、类型集、置信度与证据、扫描基线 v3 语言分布、v2 兼容降级为 `unknown` / 通用维度集）
- `skill-coverage-matrix`: 覆盖矩阵单一源（8 维度定义、项目类型 → 适用性/执行者/关注点映射、覆盖清单 `.iagent/skill-coverage.json` 的读写与复核语义）

### Modified Capabilities

- `project-skill-config`: `skills:` 段新增 `project` 角色组、项目技能 frontmatter 新增可选 `dimension`、`iagent skills` 新增 `--dimension` 与输出 `coverage`（既有字段与筛选语义保持）
- `project-skill-distillation`: 产物形态由「每侧 1-2 份」改为「每维度一份（可拆分）」、新增维度关注点与证据采集深度、跨切维度由 project-init 内联生成、写入覆盖清单；C1-C6 / 证据判定 / 人工域 / 安全边界 / 非阻断语义保持不变
- `project-init-skill-dispatch`: 第 11 步编排新增类型判定与覆盖矩阵驱动、执行者由「两侧」扩为「两生成侧 + 跨切维度内联」、新增覆盖清单落盘与汇总报告字段
- `project-skill-consumption`: 技能基线、handoff 技能要点、实现回执与一致性诊断按维度标注与筛选；`skills-not-read` 口径不变

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `SCAN_BASELINE_VERSION` / `ProjectScanReport` | `src/core/project-scan.ts:31` / `:212` | `scanProject`（:848）、`iagent init` 基线写出、`project-init` 技能第 1 步读取、`doctor` 体检 | `test/project-scan.test.ts`、`test/project-init-scan.test.ts` | 版本升 3；新增 `signals.languages` 与 `projectType`；保留 v2 读取分支 |
| `scanProject` | `src/core/project-scan.ts:848` | `src/commands/init.ts`、测试注入时钟 | 同上 | 扩展名计数累加（不读内容）；不新增上限 |
| `readScanBaseline`（读取归一） | `src/core/project-scan.ts:941-981` | `project-init` 正文消费 | `test/project-scan.test.ts` | 按 `version` 分支；v2 → `projectType=null`、`languages=[]` |
| `SKILL_DISTILL_PRODUCT_SHAPE` / `SKILL_DISTILL_CHECKLIST_C1_C6` | `src/core/templates/skill-distill.ts:16` / `:19` | 三模板插值（frontend/backend/project-init） | `test/skill-gen-templates.test.ts`、`test/project-skill-templates.test.ts` | 产物形态改为维度；C1-C6 增 `dimension` 与维度关注点约束 |
| `FRONTEND_DIMENSIONS` / `BACKEND_DIMENSIONS` | `src/core/templates/workflows/frontend-skill-gen.ts:27` / `backend-skill-gen.ts:26` | 两生成侧正文 | `test/skill-gen-templates.test.ts` | 降级为 `frontend` / `service` 维度内的关注点集合 |
| `getProjectInitSkillTemplate` 第 11 步 | `src/core/templates/workflows/project-init.ts:351-374` | 编排正文与白名单 | `test/skill-gen-templates.test.ts`、`test/allowed-tools.test.ts`、`test/command-reference-refs.test.ts` | 新增类型判定/覆盖矩阵/覆盖清单；白名单不变（不新增工具） |
| `ProjectSkillScope` / `REQUIRED_SKILL_SECTIONS` / `validateProjectSkill` | `src/core/project-skills.ts:26` / `:29` / `:220` | `collectProjectSkills`、探索/实现消费、一致性门 | `test/project-skill-templates.test.ts`、`test/project-config-skills.test.ts` | 新增 `dimension` 解析与校验；必需章节不变 |
| `ProjectSkillRole` / `readSkillsSection` / `writeSkillsToConfig` / `registerSkillInConfig` | `src/core/project-config.ts:52` / `:742` / `:1313` / `:1335` | `collectProjectSkills`、注册链 | `test/project-config-skills.test.ts` | 角色扩 `project`；未知角色仍忽略；段替换语义不变 |
| `selectSkillEntries` | `src/core/rule-selection.ts:144` | `applySkillFilter`、`iagent skills` | `test/project-skill-templates.test.ts` | 新增可选 `dimension` 过滤；`dimension=null` 不排除 |
| `commands/skills.ts` | `src/commands/skills.ts:17-46` | CLI 契约与补全 | `test/commands.test.ts` | 新增 `--dimension`；输出增 `coverage` |
| J1 类型判定表 | `src/core/templates/workflows/test.ts:37-45` | 测试生成正文 | `test/test-skill-templates.test.ts`（如存在） | 改为引用 `project-type.ts` 结论 |
| `collectFileSignals` | `src/core/version-bump.ts:312` | 版本判定 | `test/version-bump.test.ts` | 本次为 `feat:` + 新增公共能力面 → minor（5.1.0） |

### 直接影响的文件

- `src/core/project-type.ts`: **[新建]** 项目类型判定纯函数 + 类型集 + 证据结构
- `src/core/skill-coverage.ts`: **[新建]** 8 维度定义、覆盖矩阵、覆盖清单读写与复核
- `src/core/project-scan.ts`: 基线 v3（`signals.languages`、`projectType`）、读取兼容
- `src/core/templates/skill-distill.ts`: 产物形态 / C1-C6 / 维度关注点 / 证据采集深度
- `src/core/templates/workflows/frontend-skill-gen.ts` / `backend-skill-gen.ts`: 维度收敛为 `frontend` / `service`
- `src/core/templates/workflows/project-init.ts`: 第 11 步编排（类型 → 矩阵 → 分派 → 注册 → 覆盖清单 → 报告）
- `src/core/templates/workflows/test.ts`: J1 改单一源
- `src/core/project-skills.ts` / `src/core/project-config.ts` / `src/core/rule-selection.ts` / `src/commands/skills.ts`: 维度字段与筛选
- `src/core/templates/workflows/spec-explore.ts` / `spec-propose.ts` / `spec-apply.ts` / `spec-verify.ts` / `debug.ts`: 维度标注与按维度消费
- `openspec/docs/adr/0005-dimension-first-skill-distillation.md`: **[新建]** 决策记录
- `skills/**`: `pnpm build && pnpm generate:skills` 重新生成快照
- `README.md` / `docs/skills-manual.md` / `docs/agent-contract.md` / `AGENTS.md`: 文档同步
- `test/**`: 新增 `test/project-type.test.ts` / `test/skill-coverage.test.ts`，扩展既有相关断言

### 向后兼容

- 存量 `skills: frontend: / backend:` 配置与技能文件**继续可读**，MUST NOT 删除或改写；与维度技能重叠时报告 `legacy` 交用户处置
- 扫描基线 v2 读取路径保留：缺 `projectType` → `unknown` → 通用维度集 + WARN
- `iagent skills --json` 既有字段 / `--phase` / `--scope` 语义不变；新增字段为增量
- 无破坏性变更，无需迁移脚本

### 需求发散承接

| 能力 / 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | 基线 v3 / 蒸馏协议 / 两生成侧 / 第 11 步编排 | `project-type-detection` / `skill-coverage-matrix` 全部需求；任务 1.x / 2.x |
| 间接影响 | 枚举、校验、配置角色组、筛选、消费链、文档、测试 | `project-skill-config` / `project-skill-consumption` 修改需求；任务 3.x / 4.x / 5.x |
| 契约影响 | `skills --json` 增 `dimension` / `coverage`；`skills:` 增 `project` 组；基线 v3 增量 | `project-skill-config` / 向后兼容需求；任务 3.x |
| 同类场景 | monorepo 多 app、纯库、传统 Web、存量已蒸馏项目 | `skill-coverage-matrix` 的适用性与 legacy 需求；任务 2.x / 5.x |
| 非功能影响 | 耗时 / token / 可审计性 / 失败面 | 覆盖清单（可审计）与按维度筛选（token）；任务 2.5 / 3.4 |
