## Context

技能蒸馏现状（CodeGraph 不可用于本 worktree，结论来自源码直读）：

- 蒸馏协议单一真源 `src/core/templates/skill-distill.ts` 的 `SKILL_DISTILL_PRODUCT_SHAPE`（:16）把产物形态固定为「每侧一份 `<side>-design.md`，复杂时拆 `<side>-implement.md`」—— 文件粒度绑定「侧别」，无法按领域/契约/测试/构建等维度分域。
- 两个生成侧模板各自持一份固定散文清单：`frontend-skill-gen.ts:27-36`（8 条）、`backend-skill-gen.ts:26-33`（6 条）。清单与项目类型无关，无「适用性判定」，只有「无证据 → 不适用」。
- 扫描基线 `project-scan.ts:212-244` 是 v2，signals 为 build / skeleton / config / routes / docs / tests 六类，**没有语言分布、没有项目类型结论**；`scanProject`（:848）与读取归一（:941-981）按 `version` 分支。
- 配置侧只认两个角色：`ProjectSkillRole = 'frontend' | 'backend'`（`project-config.ts:52`），`readSkillsSection`（:742）对未知角色静默忽略；`ProjectSkillScope`（`project-skills.ts:26`）三值。
- 消费侧按阶段 + 侧别筛选：`selectSkillEntries`（`rule-selection.ts:144`）、`iagent skills --phase/--scope`（`commands/skills.ts:17-46`）。
- **覆盖不可核对**：`skills-not-read` / `skillsRead` 只写在技能正文（`spec-verify.ts:176-177`、`spec-apply.ts:295`）；`src/core/spec/validation/conformance.ts`（311 行）只有 `rules-not-read`，无任何 skills 实现；`spec conformance` 命令只接受 `--rules-read` / `--rules-skip`（`src/commands/spec.ts:291-292`）。
- 可复用但未被吸收的能力：`feature-doc.ts:85-123`（Controller/Service/DAO/Entity 分层扫描、页面与交互通道）、`feature-doc.ts:292-331`（原则 A/C/F/G 全覆盖、字段级契约）、`feature-doc.ts:237-279`（反幻觉 6 条）；`test.ts:37-45`（J1 项目类型判定表，仅 Java 视角）。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/project-scan.ts` | 确定性预扫描 + 基线写出/读取 | 版本升 3；新增语言分布与项目类型字段；读取保留 v2 分支 | 中 —— 旧装机基线（v2）必须继续可读否则 `iagent doctor` 与 project-init 第 1 步降级；缓解：按 `version` 分支 + 缺字段默认值 |
| `src/core/project-type.ts`（新） | 项目类型判定 | 纯函数，输入基线、输出类型与置信度 | 低 —— 无 I/O、无既有调用方 |
| `src/core/skill-coverage.ts`（新） | 覆盖矩阵 + 覆盖清单读写/复核 | 单一真源，被 project-init、`iagent skills`、测试共同引用 | 低 —— 新增模块；风险在「矩阵内容与真实项目类型错配」，缓解：矩阵表逐行带关注点与依据 |
| `src/core/templates/skill-distill.ts` | 蒸馏协议共享真源 | 产物形态由侧别改为维度；C1-C6 增 `dimension` 约束；新增证据采集深度与关注点常量 | **高** —— 三模板同时插值，任何文本断裂会让生成侧与编排侧不一致；缓解：常量插值 + `test/skill-gen-templates.test.ts` 双向断言 |
| `frontend-skill-gen.ts` / `backend-skill-gen.ts` | 单侧生成 | 职责收窄为 `frontend` / `service` 维度 | 中 —— 存量调用方（project-init DEPS、独立调用）语义变化；缓解：双态注册与 `integration-mode` 契约不动 |
| `project-init.ts` 第 11 步 | 蒸馏编排 | 新增类型判定、矩阵取用、6 跨切维度内联、覆盖清单落盘 | **高** —— 第 11 步是固定顺序链的末段，正文变长可能超 SKILL.md 500 行预算；缓解：明细下沉 references |
| `project-config.ts` / `project-skills.ts` / `rule-selection.ts` / `commands/skills.ts` | 配置解析、校验、筛选、枚举 | 角色扩 `project`、frontmatter 增 `dimension`、新增筛选与 `coverage` 输出 | 中 —— 配置段解析对手写缩进敏感；缓解：沿用逐行段替换 + 既有解析测试 |
| 消费链（explore/propose/apply/verify/debug） | 技能基线/回执/一致性 | 基线按维度标注；`skills-not-read` 口径不变 | 中 —— 若口径误扩到 design-only 会误判 fail；缓解：明确「仅 implement\|both」，并由 `selectSkillEntries` 单一实现承担 |

## Goals / Non-Goals

**Goals**:

- 由**项目类型**而非「前/后两端」决定该生成哪些技能，并交给确定性矩阵而非临场判断
- 覆盖 8 个维度（含领域模型、集成面、测试、构建发布、架构边界），使技能贴合项目逻辑而非只描述应用文件
- 让「全覆盖」成为**可核对**项：覆盖清单 + `iagent skills --json` 的 `coverage` 输出
- 吸收仓库内 `feature-doc` 的扫描深度与 `test` 的类型判定、外部 `codebase-design` / `domain-modeling` 的取舍准则
- 全部保持非阻断、证据驱动、人工域保护与向后兼容

**Non-Goals**:

- 不实现「AI 语义判定项目类型」—— 类型判定必须是确定性纯函数
- 不新增 CLI 命令、不新增技能类型、不改 `skills-not-read` 口径
- 不删除或改写存量项目技能文件
- 不把蒸馏扩展为「读全仓每个文件」—— 仍受扫描基线与软超时约束
- 不恢复跨变更索引能力

## Decisions

### DD1: 维度作为分域单位，侧别降为角色标签

- **选择**：技能文件按 8 维度分域；`scope`（frontend/backend/both）保留在 frontmatter 作为筛选与角色组归属，不再决定文件粒度。
- **理由**：用户的真实痛点是「覆盖哪些方面」而非「覆盖哪一侧」；侧别无法表达领域模型、集成面、测试、构建发布。保留 `scope` 使存量消费链（`--scope`、`skills-not-read`）零改动。
- **备选**：保留侧别、仅扩清单 —— 被否决：清单继续膨胀且仍然不可核对；纯维度、删除 `scope` —— 被否决：破坏存量配置与消费语义。

### DD2: 项目类型由纯函数判定，置信度驱动降级

- **选择**：`project-type.ts` 输入 `ProjectScanReport`，输出 `{primary, confidence, evidence}`；`confidence` 低于阈值或证据缺失 → `unknown`，覆盖矩阵回退「通用维度集」并记 WARN。
- **理由**：与 `rule-selection.ts` / `readiness.ts` / `divergence-check.ts` 同构（确定性内核 + AI 消费），可单测、可复现、可解释；避免 AI 自行编造项目类型导致覆盖矩阵漂移。
- **备选**：由 AI 在蒸馏时语义判定 —— 被否决：不可复现、不可核对，且违反「证据驱动零猜测」。

### DD3: 跨切维度由 project-init 内联，每维度恰好一个执行者

- **选择**：`frontend` → `frontend-skill-gen`；`service` → `backend-skill-gen`；其余 6 维度 → `project-init` 第 11 步内联。同一维度 MUST NOT 由两个执行者写。
- **理由**：两生成侧已能独立调用且承担并发；跨切维度（domain/architecture/data-contracts/integration/testing/build-release）需要全局视角，放内联可复用同一证据采集；「恰好一个执行者」消除写冲突与双重注册。
- **备选**：新增 6 个生成侧技能 —— 被否决：技能模板与 DEPS 膨胀、且跨切维度难以独立调用；全部内联 —— 被否决：放弃既有并发与独立调用能力。

### DD4: 覆盖清单取代「靠报告自证」

- **选择**：蒸馏落盘 `.iagent/skill-coverage.json`（`{version, projectType, confidence, dimensions:[{id,status,path?,reason?}], generatedAt}`）；`iagent skills --json` 读它输出 `coverage {projectType, expected[], missing[], notApplicable[], legacy[]}`。不一致记 WARN，不阻断。
- **理由**：这是「全量覆盖」唯一可验收口径；与 `scan-baseline.json` 同为「确定性产物 + 人读报告」的双轨模式（既有先例）。
- **备选**：只在报告里写结论 —— 被否决：不可核对；升级 `skills-not-read` 为覆盖判定 —— 被否决：混淆「读没读」与「生没生成」。

### DD5: 维度技能默认单文件 `both`，按行数而非侧别拆分

- **选择**：默认 `.iagent/skills/<dimension>.md`（`phases: both`）；某阶段内容 >150 行或需分阶段差异 → `<dimension>-design.md` + `<dimension>-implement.md`；单文件 ≤300 行。
- **理由**：维度内设计/实现往往强耦合（如 `data-contracts` 的表结构与迁移约定）；按行数拆分保留可读性又不强制双份文件。
- **备选**：一律拆两份 —— 被否决：8 维度 → 16 文件，探索/实现阶段读取面过大。

### DD6: 单一源与兼容边界

- **选择**：维度定义、项目类型集、覆盖矩阵只在 `skill-coverage.ts` / `project-type.ts` 各一处；`test.ts` 的 J1 表改为消费 `project-type.ts` 结论；三模板只插值 `skill-distill.ts` 常量。
- **理由**：仓库已有强单一真源约定（`tool-whitelist.ts` / `anchors.ts` / `verify-checklist.ts`），类型判定出现第二份即刻漂移。
- **备选**：允许 `test.ts` 保留自己的表 —— 被否决：与 DD2 冲突。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 8 维度显著增加蒸馏耗时与 token | 复用扫描基线 + 每维度一次批量读取 + CodeGraph 单次广查询；维度 `not-applicable` 时不做后续步骤；非阻断 |
| 维度技能内容质量不均（跨切维度易空泛） | C1-C6 强制证据锚点 + 关注点清单逐条回答 + 吸收 `codebase-design` 删除测试与 `feature-doc` 反幻觉 6 条 |
| 项目类型判定误判导致维度错配 | 置信度阈值 + 证据逐条列出；`unknown` 回退通用维度集；矩阵可单测覆盖各类型 |
| 基线 v3 与旧装机 v2 并存 | 读取按 `version` 分支；v3 字段全部可选默认；新增单测覆盖 v2 读取 |
| `project-init` 第 11 步正文超 SKILL.md 预算（500 行 / 20k 字符） | 维度关注点与证据采集深度下沉 `references/`；主文件只留编排骨架与委派清单 |
| 存量 `frontend-design.md` / `backend-design.md` 与新维度技能重叠 | 报告 `legacy` 项 + 逐份确认；MUST NOT 自动删除或改写 |
| `skills --json` 输出扩容影响既有消费方 | 新字段只做增量；既有字段与 `--phase` / `--scope` 语义不变；测试锁定既有形状 |
