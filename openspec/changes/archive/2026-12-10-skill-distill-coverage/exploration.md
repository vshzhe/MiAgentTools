# 探索：project-init 技能蒸馏的全量化与项目类型适配

> 状态：Phase 1 进行中（基线 + CodeGraph 降级 + L1-L3 已确认；待流程最终确认门）
> 创建：2026-12-10

## Background

**用户原始诉求**（逐字保留）：

> 优化project-init过程中自动蒸馏、生成前后端SKILL能力和逻辑；
> 1）当前蒸馏生成SKILL范围太窄，覆盖范围不够，应该不在于给定规则方向，而是根据项目、自定根据项目类型，进行自动、全量，生成全覆盖的技能SKILL
> 2）生成技能应该能够覆盖不同维度、不只是应用文件，应该能够在生成和使用时，更加符合对应项目逻辑
> 3）结合查找其他相关能力的SKILL，对SKILL蒸馏能力补充加强

**初步定位的对象**（只读扫描所得，非实现）：

- `src/core/templates/workflows/project-init.ts:351-374` 第 11 步「项目前后端技能蒸馏（编排）」
- `src/core/templates/workflows/frontend-skill-gen.ts:27-36`（`FRONTEND_DIMENSIONS` 固定 8 条）、`:74-83`（设计模板）
- `src/core/templates/workflows/backend-skill-gen.ts:26-33`（`BACKEND_DIMENSIONS` 固定 6 条）
- `src/core/templates/skill-distill.ts`（C1-C6 / 产物形态 / 证据判定共享真源）
- `src/core/project-skills.ts:26`（`ProjectSkillScope` 仅 frontend|backend|both）、`:29-37`（`REQUIRED_SKILL_SECTIONS`）
- `src/core/project-scan.ts:212-244`（基线 v2：signals 六类 / candidates / limits，无项目类型字段、无语言分布）
- `src/core/project-config.ts:52`（`ProjectSkillRole` 仅 frontend|backend）、`:742`（`readSkillsSection` 只认两角色）
- 消费链：`spec-explore.ts:132,1340`、`spec-propose.ts:217`、`spec-apply.ts:281,295,509`、`spec-verify.ts:176-177`、`debug.ts:198,217,395`

**窄口（经 grill 确认）**：

1. **轴太窄**：只有「前端 / 后端」一维。CLI / 库 / 工具类项目两侧都不成立 —— 本仓 dogfood 物证：`.iagent/skills/` 仅 `backend-design.md` / `backend-implement.md`，前端侧整侧缺失
2. **维度清单是固定散文清单**（前端 8 条 / 后端 6 条），与项目实际类型解耦；跨栈项目漏状态管理、设计令牌、i18n、契约层、构建发布
3. **产物数量被「每侧最多 2 份」锁死**，复杂项目无法按维度分域
4. **项目类型未建模**：基线 v2 无项目类型结论、无语言分布；仓库内唯一类型判定在 `test.ts:37-45`（J1，仅 Java 视角、只服务测试生成）
5. **使用侧只按阶段 + 侧别筛**（`rule-selection.ts:144`、`commands/skills.ts:17-46`），无法按维度按需加载
6. **覆盖度不可判定**：`skills-not-read` / `skillsRead` 只存在于技能正文（`spec-verify.ts:176`），CLI 侧 `spec conformance` 仅校验 `--rules-read`（`src/commands/spec.ts:291`）—— 没有任何确定性机制回答「该生成的维度是否都生成了」

## 项目规则基线

> 规则源枚举以**本 worktree** 为准；`.iagent/` 与 `.claude/` 为不入库的本机产物。同时读取主检出 `/d/ai_workspace/MiAgentTools/.iagent/` 作为 dogfood 真机样本（标注「主检出」）。

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `AGENTS.md`（worktree） | always | 是 | 已读 | 改模板须 `pnpm build && pnpm generate:skills`；白名单走 `tool-whitelist.ts`；`skills:` 段走 `project-config.ts`；`skills-not-read` 仅统计 implement\|both；基线与项目技能均不入库 |
| `.iagent/config.yaml`（worktree） | always | 否 | 不存在 | worktree 无 `.iagent/`（`.gitignore` 排除），合法终态 |
| `CLAUDE.md`（worktree） | always | 否 | 不存在 | — |
| `.iagent/rules/spec.md`（worktree） | phase（`--type spec`） | 否 | 不存在 | `iagent rules --json --type spec` 返回 `fallback=true`，回退常驻基线（实测：only AGENTS.md），不阻断 |
| `.iagent/config.yaml`（主检出） | 参考（dogfood） | 是 | 已读 | TypeScript 5.9 + Node ≥20.19 ESM + Commander 14；「本地 CLI，无服务端 / 数据库 / HTTP API」；`skills:` 仅 backend 两项 |
| `.iagent/rules/coding-rules.md`（主检出） | on-demand | 是 | 已读 | 单一真源、模板正文唯一源、指令版派生、YAML 逐行段替换、白名单共享常量、改模板后 build+generate:skills |
| `.iagent/rules/testing-rules.md`（主检出） | on-demand | 是 | 已读 | Vitest 3.2.6 + `test/**/*.test.ts`；改模板后须重新生成快照否则 skills-parity 失败 |
| `.iagent/rules/spec.md`（主检出） | phase | 是 | 已读 | 制品 Markdown 唯一真源；就绪门五判定；验证锚点 |

## 项目技能基线

`iagent skills --json --phase design`（本 worktree，构建后实测）→ `{"groups": []}` → **无技能配置**（合法终态，不阻断）。

**参考样本**（非本 worktree 配置，仅作现状产物质量物证）：

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 / 观察 |
| :--- | :--- | :--- | :--- | :--- |
| 主检出 `.iagent/skills/backend-design.md` | 是 | 已读 | 待复核 | 65 行 / 6 节；纯 CLI 项目无前端侧；含「冲突项：rules 要求 ErrorCode 但代码无此抽象」 |
| 主检出 `.iagent/skills/backend-implement.md` | 是 | 已读 | 待复核 | 66 行；无「构建发布」「测试策略」独立维度 |
| `knowledge-hub/.iagent/skills/frontend-design.md` | 是 | 已读 | 较好 | 197 行；Next.js 15 + React 19；覆盖页面骨架/令牌/控件/表格/分页/弹窗/API 层/i18n，仍为「单文件 both」 |
| `knowledge-hub/.iagent/skills/backend-design.md` / `backend-implement.md` | 是 | 未读 | — | 174-189 行；仅作体量对照 |

**结论**：同一协议在 CLI 项目产出 65 行（大量「不适用」）、在全栈项目产出 197 行 —— 覆盖度取决于「扫描时恰好想到什么」，而非项目类型 + 维度矩阵保证。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 见 Background 逐字引用。

**确认后的提示词基线**（2026-12-10 经提示词门确认，用户回复「确认，按建议方案 A 继续」）：

- **目标**：把技能蒸馏从「前端 / 后端两侧 × 固定散文清单」升级为**项目类型驱动的全量覆盖** —— 确定性判定项目类型 → 取覆盖矩阵 → 逐维度采集证据 → 生成按维度分域的项目技能族 → 使用侧按维度消费、按覆盖清单复核。
- **对象**：`skill-distill.ts`、`frontend-skill-gen.ts`、`backend-skill-gen.ts`、`project-init.ts` 第 11 步；`project-scan.ts` + 新建 `project-type.ts` / `skill-coverage.ts`；`project-skills.ts` / `project-config.ts` / `commands/skills.ts` / `rule-selection.ts`；消费链 spec-explore / propose / apply / verify / debug。
- **范围**：含 —— 蒸馏协议扩维、项目类型判定、覆盖矩阵、产物形态与注册、维度消费筛选、覆盖复核、模板与 `skills/` 快照重生成、测试与文档同步；不含 —— 改业务代码、把蒸馏变成实现步骤、恢复跨变更索引。
- **约束**：非阻断；证据驱动零猜测；C1-C6 全通过才写入；人工域逐字保留；YAML 逐行段替换；单一真源；改模板后 `pnpm build && pnpm generate:skills`；**存量 `frontend`/`backend` 配置与既有技能文件继续可读**。
- **验收**：① 对 CLI / 全栈 / 传统 Web 三类样本，覆盖矩阵「适用维度」全部有产物且逐条带证据锚点；② `iagent skills --json` 可按维度筛选并输出覆盖复核；③ 升级不改写、不移除存量技能文件；④ 全量测试通过（快照一致）。

## 功能流程图

> 流程基准候选（2026-12-10）。确认后成为 propose / verify 的流程锚点；节点证据位置见下表。

```mermaid
flowchart TD
    subgraph A["A project-init Step 11（编排 + 蒸馏）"]
        N1["N1 读扫描基线 v3"] --> N2{"N2 判定项目类型"}
        N2 -->|高/中置信| N3["N3 取覆盖矩阵"]
        N2 -->|低置信/未知| N2W["N2W 通用维度集 + WARN"] --> N3
        N3 --> N4["N4 逐维度证据采集"]
        N4 -->|采集失败| N4F["N4F WARN 降级继续"] --> N5
        N4 --> N5{"N5 该维度证据足够?"}
        N5 -->|否| N5S["N5S 标不适用 + 探测依据"] --> N11
        N5 -->|是| N6["N6 生成维度技能候选"]
        N6 --> N7{"N7 C1-C6 自检"}
        N7 -->|不通过且无法补齐| N7S["N7S 该维度不写入"] --> N11
        N7 -->|通过| N8{"N8 目标已存在?"}
        N8 -->|是| N8C["N8C 逐份确认 + 人工域保留"] --> N9
        N8 -->|否| N9["N9 写 .iagent/skills/"]
        N9 --> N10["N10 注册 skills 角色组"]
        N10 --> N11["N11 写 .iagent/skill-coverage.json"]
    end
    subgraph B["B 覆盖复核（确定性）"]
        N11 --> N12["N12 iagent skills --json 读 coverage"]
        N12 --> N13{"N13 expected 与 presence 一致?"}
        N13 -->|否| N13W["N13W WARN 列出缺口"]
        N13 -->|是| N14["N14 覆盖通过"]
    end
    subgraph C["C 使用侧（按维度消费）"]
        N14 --> N15["N15 探索：design 阶段技能基线"]
        N15 --> N16["N16 提案：技能要点按维度"]
        N16 --> N17["N17 实现：implement|both 技能"]
        N17 --> N18["N18 一致性：skills-not-read"]
    end
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 读 `.iagent/scan-baseline.json` | init 完成 | `project-init.ts:209-216`；`project-scan.ts:212` | 缺失/不可解析 → WARN 降级机械探测（`project-init.ts:216`）→ N2 |
| N2 | 确定性判定项目类型（primary + confidence + evidence） | 基线含 v3 字段 | **[新建]** `src/core/project-type.ts`；输入 `ProjectScanReport` | 低置信/未知 → N2W |
| N3 | 按项目类型取覆盖矩阵（维度 + 执行者 + 关注点） | N2 产出 | **[新建]** `src/core/skill-coverage.ts` | 类型未知 → 通用维度集 |
| N4 | 逐维度证据采集（调用链 / 字段级契约 / 目录与配置） | 适用维度非空 | `frontend-skill-gen.ts:52-58`、`backend-skill-gen.ts:52-55`；深度参照 `feature-doc.ts:85-123` | 采集失败 → N4F WARN 继续；CodeGraph busy → `skipped-busy` |
| N5 | 维度证据是否足够 | N4 产出 | `skill-distill.ts:13` | 否 → N5S |
| N5S | 标「不适用 + 探测依据」 | 证据不足 | `skill-distill.ts:13`（MUST NOT 造占位空壳） | → N11 |
| N6 | 生成维度技能候选（frontmatter 含 `dimension`） | N5 通过 | `skill-distill.ts:16`（产物形态） | — |
| N7 | 写入前 C1-C6 自检 | N6 产出 | `skill-distill.ts:19-26`；`project-skills.ts:220` | 不通过且无法补齐 → N7S |
| N8 | 目标已存在？逐份确认 + 人工域 | N7 通过 | `skill-distill.ts:29`；`project-init.ts:266-287` | 跳过 → 该维度保持原样（记 legacy） |
| N9 | 写 `.iagent/skills/<dimension>[-design\|-implement].md` | 用户确认/目标不存在 | `project-config.ts:52`（目录常量） | 写失败 WARN 继续 |
| N10 | 幂等注册到 `skills:` 角色组（单点串行） | N9 成功 | `project-config.ts:1313`、`:1335`；`project-init.ts:372` | 注册失败 WARN，不回滚文件 |
| N11 | 写覆盖清单 `.iagent/skill-coverage.json` | 各维度收束 | **[新建]** `skill-coverage.ts` 写入函数 | 写失败 WARN（覆盖复核降级为 present-only） |
| N12 | `iagent skills --json` 输出 `coverage` | N11 完成 | `project-skills.ts:319`；`commands/skills.ts:23` | 清单缺失 → coverage 降级 + WARN |
| N13 | expected 与 present 一致性判定 | coverage 可得 | **[新建]** `skill-coverage.ts` 校验函数 | 不一致 → N13W |
| N14 | 覆盖通过（报告摘要） | N13 一致 | `project-init.ts:374`（汇总报告） | — |
| N15 | 探索建立设计阶段技能基线（含维度标注） | 进入探索 | `spec-explore.ts:132`、`:1340` | 无配置 → 「无技能配置」继续 |
| N16 | 提案 handoff 技能要点按维度列 | 基线存在 | `spec-propose.ts:217` | 基线缺失 → WARN + 枚举一次 |
| N17 | 实现前读取 implement\|both 技能 | 进入实现 | `spec-apply.ts:281`、`:295` | 未读 → `skills-not-read` |
| N18 | 一致性门按 implement\|both 复核 | 实现完成 | `spec-verify.ts:176-177` | 缺口 → CRITICAL（design-only 不要求） |

## 需求发散

### 直接影响

- `src/core/templates/skill-distill.ts:16-26`（产物形态 + C1-C6 需承载维度矩阵与关注点）
- `src/core/templates/workflows/frontend-skill-gen.ts:27-36`、`backend-skill-gen.ts:26-33`（侧别清单降级为「维度下的关注点」）
- `src/core/templates/workflows/project-init.ts:351-374`（第 11 步改编排 + 6 个跨切维度内联）
- `src/core/project-scan.ts:212`（基线 v3：新增 `projectType` 与 `signals.languages`）

### 间接影响

- `src/core/project-skills.ts:26,29,220`（`dimension` frontmatter、覆盖校验、`--dimension` 筛选）
- `src/core/project-config.ts:52,742`（第三角色组 `project`）
- `src/core/rule-selection.ts:144`（`selectSkillEntries` 增维度筛选）
- `src/commands/skills.ts:17-46`（`--dimension` 选项 + coverage 输出）
- 消费链模板：`spec-explore.ts:132`、`spec-propose.ts:217`、`spec-apply.ts:281`、`spec-verify.ts:176`、`debug.ts:198`
- 文档：`README.md:405-437`、`docs/skills-manual.md:29`、`docs/agent-contract.md:69`、`AGENTS.md:384-391`
- 测试：`test/project-skill-templates.test.ts`、`test/skill-gen-templates.test.ts`、`test/project-scan.test.ts`、`test/commands.test.ts`、`test/allowed-tools.test.ts`

### 契约影响

- `scan-baseline.json` v2 → **v3 纯增量**（新增字段；v2 读取路径保留，缺失即 `projectType=null`）
- `iagent skills --json` **新增** `dimension` 字段 / `--dimension` 选项 / `coverage` 对象；既有输出形状不改
- 项目技能 frontmatter **新增可选** `dimension`；无该字段的存量技能照常解析（记 `dimension: null`）
- `skills:` 段**新增可选**角色组 `project`；`frontend` / `backend` 语义不变
- 无破坏性变更；不新增 CLI 命令

### 同类场景

- Monorepo 多 app（`/d/ai_workspace/knowledge-hub`：3 个 Python 包 + Next.js）：维度技能内按 app 分节，证据锚点带 app 前缀 —— 见「边界场景」
- 纯库项目（无 bin、无 routes）：`service` / `frontend` 不适用，`data-contracts` 退化为「公共 API 契约」
- 传统 Web（JSP + Struts + web.xml）：`frontend` 与 `service` 均适用，`build-release` 为 Ant
- 存量已蒸馏项目（主检出 + knowledge-hub）：新维度技能与旧 `frontend-design` / `backend-design` 重叠 → 报告 legacy-overlap，不删除旧文件

### 非功能影响

- **耗时**：8 维度 × 证据采集显著重于现有 2 侧；缓解 —— 复用扫描基线、维度合并为一次批量读取、CodeGraph 单次广查询、非阻断
- **Token**：维度技能文件数由 2 升至 3-6，探索 / 实现阶段读取面变大；缓解 —— `phases` + `dimension` 筛选、单文件 ≤300 行（C6）、按需 `Read`
- **可审计性**：新增 `.iagent/skill-coverage.json` 使「全覆盖」成为确定性可核对项（当前完全不可核对）
- **失败面**：维度增多带来更多「不适用」判定；必须逐条给探测依据，否则产生噪音

## Analysis

### Deep Analysis Trigger

- Triggered: **Yes**
- Reason: 输入含「优化」修改意图；已定位既有符号并读取实现
- Scope: 蒸馏链（模板三件 + 共享协议）、扫描基线、枚举 / 校验 / 配置、消费链

### CodeGraph 探测结论

- MCP `codegraph_explore` 返回「该 worktree 未建立 `.codegraph/` 索引，请改用内置工具」；未重复调用其他通道。
- 结论：**`skipped-unavailable`**，降级 Glob / Grep / Read；MUST NOT 表述为「已完成 CodeGraph 检查」。

## Codebase Findings

### Discovered Files

（见 Background 的定位清单；补充：`src/core/spec/validation/conformance.ts` 全文 311 行**不含任何 skills 相关实现** —— 证实 `skills-not-read` 目前只有正文约定）

### Identified Symbols

- `getProjectInitSkillTemplate`（`project-init.ts:160`）
- `getFrontendSkillGenSkillTemplate`（`frontend-skill-gen.ts:38`）/ `getBackendSkillGenSkillTemplate`（`backend-skill-gen.ts:35`）
- `SKILL_DISTILL_PRODUCT_SHAPE`（`skill-distill.ts:16`）/ `SKILL_DISTILL_CHECKLIST_C1_C6`（`:19`）/ `SKILL_DISTILL_EVIDENCE_RULE`（`:13`）
- `REQUIRED_SKILL_SECTIONS`（`project-skills.ts:29`）/ `requiredSectionsForPhases`（`:209`）/ `validateProjectSkill`（`:220`）
- `readSkillsSection`（`project-config.ts:742`）/ `writeSkillsToConfig`（`:1313`）/ `registerSkillInConfig`（`:1335`）
- `collectProjectSkills`（`project-skills.ts:319`）/ `selectSkillEntries`（`rule-selection.ts:144`）
- `scanProject`（`project-scan.ts:848`）/ `ProjectScanReport`（`:212`）/ `SCAN_BASELINE_VERSION`（`:31`）
- `WORKFLOW_PAIRS`（`registry.ts:109`）/ `DEFAULT_WORKFLOWS`（`profiles.ts:17`）/ `DEPS`（`:58`）/ `collectFileSignals`（`version-bump.ts:312`）

### Pattern Matches

- **「单一真源 + 模板插值」**：`skill-distill.ts` / `verify-checklist.ts` / `branch-isolation.ts` / `divergence.ts` —— 覆盖矩阵 MUST 走同型
- **「确定性内核 + AI 消费」**：`rule-selection.ts` / `readiness.ts` / `divergence-check.ts` —— 项目类型判定与覆盖复核须为纯函数
- **「非破坏段替换」**：`project-config.ts` 全段写回

### Other Project Findings

- `/d/ai_workspace/mattpocock-skills`（外部）：`codebase-design`（module/interface/depth/seam/adapter/leverage/locality + 删除测试）、`domain-modeling`（术语表现场落盘 + ADR 三条件）、`improve-codebase-architecture`（删除测试筛选 + 高频变更路径优先）
- `/d/ai_workspace/knowledge-hub`（真实全栈样本）：3 份技能 = 当前蒸馏在复杂项目的产出上限

## 外部与仓库内能力吸收清单（诉求 3）

| 来源 | 吸收内容 | 落到哪 |
| :--- | :--- | :--- |
| `feature-doc`（仓库内） | Step 4 分层扫描（Controller/Service/DAO/Entity、页面/交互通道）、字段级契约（原则 B）、反幻觉 6 条、原则 A/C/F/G 的「全覆盖 + 无概括」 | `skill-distill.ts` 新增「证据采集深度」共享常量；各维度关注点引用 |
| `test`（仓库内） | J1 项目类型判定表、J6 模板选择（按类型选范式） | 泛化上移为 `project-type.ts`（单一源），`test.ts` 改为引用同一判定结论 |
| `requirement-doc`（仓库内） | 八章节「契约 / 数据 / 接口」分章方式 | 映射为 `data-contracts` 维度的关注点 |
| `codebase-design`（外部） | 删除测试 + 模块深度/接缝 | `architecture` 维度：只写「删除后复杂度回升」的模块，禁止目录树罗列 |
| `domain-modeling`（外部） | 术语表 + ADR 三条件 | `domain` 维度：术语逐条落 `## 术语`，不可逆决策提议 ADR |
| `improve-codebase-architecture`（外部） | 高频变更路径优先 | `architecture` 维度取舍准则：优先写近期变更频繁的模块 |

## Questions

**批量 1（L1-L3，2026-12-10 已确认）**

- L1 意图：两侧 + 固定清单 → 项目类型 × 维度矩阵，产物为按维度分域的技能族 —— **确认**
- L2 方案：**A —— 维度优先的技能族，`scope` 保留为兼容字段** —— **确认**
- L3 异常：类型判定不出 → 通用维度集 + WARN；无证据 → 不适用 + 依据；已存在 → 逐份确认 + 人工域；`skills-not-read` 口径随维度技能同步 —— **确认**（并明确「存量技能不删除、只增量生成」）

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 项目类型（projectType） | 由确定性扫描得出的项目形态分类（`cli-tool` / `library` / `frontend-app` / `backend-service` / `web-fullstack` / `monorepo-multi-app` / `legacy-web` / `unknown`） | 技术栈（框架与版本是另一维度） |
| 维度（dimension） | 技能文件的**分域单位**，共 8 个：`domain` / `architecture` / `data-contracts` / `frontend` / `service` / `integration` / `testing` / `build-release` | 侧别（frontend/backend 是角色组，不是分域单位） |
| 关注点（focus point） | 维度内部必须逐条回答的具体检查项（如 `frontend` 下的「表格」「分页」「弹窗」「设计令牌」） | 维度（维度是文件，关注点是章节） |
| 覆盖矩阵（coverage matrix） | 项目类型 × 维度 → {是否适用, 执行者, 关注点} 的确定性映射 | 维度清单 |
| 覆盖清单（skill-coverage.json） | 蒸馏落盘的机器可读结果（projectType / 每维度 status / 证据理由），供 `iagent skills --json` 复核 | 蒸馏报告（那是人读摘要） |
| 技能族（skill family） | 一次蒸馏产出的全部维度技能集合 | 单侧技能 |

## 架构决策

- ADR-0005（**拟提议，待流程门确认是否落盘**）：技能蒸馏以「维度」而非「侧别」为分域单位 —— 真实权衡（经典前后端分离项目侧别更直观），一旦项目落地维度技能再回退成本高，且脱离上下文会让后来者疑惑「为何不是 frontend/backend」。

## 边界场景

1. **纯 CLI / 库项目**：`frontend` / `service` 不适用；`data-contracts` 退化为 CLI 参数 / 退出码 / 公共 API 契约 —— 必须写出「不适用」依据，不得留空
2. **全栈多 app 仓库**：单维度文件内按 app 分节（`## apps/web`），证据锚点带 app 前缀；超过 300 行按 C6 拆分（按 app 或按阶段）
3. **Monorepo 多语言**：`projectType=monorepo-multi-app`，覆盖矩阵取**各 app 判定结果的并集**，冲突时取证据更强的判定并记 WARN
4. **存量已蒸馏项目**：新维度技能与旧 `frontend-design.md` / `backend-design.md` 并存 → 报告 legacy-overlap，不删除、不改写旧文件
5. **证据不足区域**（无测试代码）：`testing` 维度写「不适用 + 探测依据」，MUST NOT 造占位空壳
6. **基线 v2（旧装机）**：`projectType=null` → 通用维度集 + WARN，仍可按维度生成（依据来自五类文档与源码）
7. **用户手改过维度技能**：逐份确认 + 人工域逐字保留

## Decisions

- **D1 分域单位改为维度**：技能以「维度」分域而非「前端 / 后端」；`scope`（frontend/backend/both）保留为兼容与筛选字段，不再决定文件粒度。产物为维度技能族。
- **D2 维度集合 = 8 个**：`domain`（领域模型与业务规则）、`architecture`（分层/模块边界/依赖方向）、`data-contracts`（存储 + API/RPC/CLI 契约）、`frontend`（页面/组件/交互/令牌/i18n）、`service`（服务端实现：MVC/事务/校验/鉴权落点）、`integration`（三方库/HTTP/RPC/MQ/缓存/定时任务）、`testing`（框架/层级/fixture/mock/断言）、`build-release`（构建/环境/打包/版本/发布）。每维度下设「关注点」清单（两级模型）。
- **D3 项目类型确定性判定**：新增纯函数 `src/core/project-type.ts`，输入扫描基线（v3 新增 `signals.languages` 语言分布 + 既有六类信号），输出 `{primary, confidence, evidence}`；基线版本升 v3（v2 读取兼容，缺字段 → `projectType=null` → 通用维度集 + WARN）。AI 不得自行编造项目类型。
- **D4 执行者划分**：`frontend` → `frontend-skill-gen`；`service` → `backend-skill-gen`；其余 6 个跨切维度 → `project-init` 第 11 步内联。每个维度**恰好一个执行者**，禁止两个执行者写同一维度文件。
- **D5 注册与角色组**：`skills:` 新增可选角色组 `project`（跨切维度），`frontend` / `backend` 组语义与格式不变（`frontend` 维度写 frontend 组、`service` 维度写 backend 组、其余写 project 组）；`ProjectSkillRole` 扩为三值，`readSkillsSection` 认得第三组，未知角色仍忽略。
- **D6 产物形态**：默认每维度一份 `.iagent/skills/<dimension>.md`（`phases: both`）；某阶段内容 >150 行或需分阶段差异 → 拆 `<dimension>-design.md` + `<dimension>-implement.md`；单文件 ≤300 行（C6）。frontmatter 新增可选 `dimension`。
- **D7 覆盖可核对**：蒸馏落盘 `.iagent/skill-coverage.json`（`{version, projectType, confidence, dimensions:[{id,status,path?,reason?}], generatedAt}`）；`iagent skills --json` 读它并输出 `coverage {projectType, expected[], missing[], notApplicable[], legacy[]}`；`--dimension <id>` 新增筛选。不一致记 WARN（不阻断）。
- **D8 能力吸收范围**：见「外部与仓库内能力吸收清单」六行；`test.ts` 的项目类型判定改为消费 `project-type.ts` 的单一源（不保留第二份表）。
- **D9 兼容**：存量技能文件不删除、不改写；与旧侧别技能重叠时报告 legacy-overlap 交用户处置；`skills-not-read` 口径不变（仅 implement|both），新维度技能自动纳入。
- **D10 非阻断与证据纪律沿用**：证据判定（候选 ≠ 使用）、C1-C6、人工域、安全边界、失败 WARN 继续 —— 全部沿用 `skill-distill.ts`，MUST NOT 在维度模板另立副本。

## 硬约束

- 非阻断：任一步失败记 WARN 并继续，MUST NOT 使流程以失败收场 — source: D10
- 证据驱动、零猜测：候选依赖 ≠ 使用；无证据不写入；维度证据不足标「不适用 + 探测依据」 — source: D10
- C1-C6 全通过才可写入，无法补齐则 MUST NOT 写入该维度 — source: D10
- 每个维度**恰好一个执行者**，禁止两个执行者写同一维度文件 — source: D4
- 人工域标记区间 `<!-- 人工域:开始 -->` / `<!-- 人工域:结束 -->` 逐字保留 — source: D10
- `skills:` 段回写 MUST 逐行段替换，MUST NOT 重新序列化 YAML — source: D5
- 存量 `frontend` / `backend` 配置与技能文件 MUST 继续可读，MUST NOT 删除或改写 — source: D9
- 项目类型 MUST 由 `project-type.ts` 确定性产出，AI MUST NOT 自行编造 — source: D3
- `iagent skills --json` 既有输出形状 MUST NOT 破坏（新字段与新选项只做增量） — source: D7
- 修改模板后 MUST `pnpm build && pnpm generate:skills` — source: D10

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|
| 2026-12-10 | expand | 由「优化两侧清单」扩展为「维度技能族 + 项目类型判定 + 覆盖复核」 | 用户确认方案 A；扫描发现 `skills-not-read` 无 CLI 实现、基线无项目类型建模 |

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `SKILL_DISTILL_PRODUCT_SHAPE`（`skill-distill.ts:16`）- HIGH
- `FRONTEND_DIMENSIONS` / `BACKEND_DIMENSIONS`（`frontend-skill-gen.ts:27` / `backend-skill-gen.ts:26`）- HIGH
- `ProjectScanReport`（`project-scan.ts:212`）- HIGH（v3 字段 + 读取兼容）
- `ProjectSkillScope` / `ProjectSkillRole` / `readSkillsSection`（`project-skills.ts:26` / `project-config.ts:52,742`）- HIGH
- `REQUIRED_SKILL_SECTIONS` / `validateProjectSkill`（`project-skills.ts:29,220`）- HIGH
- `selectSkillEntries` / `commands/skills.ts`（`rule-selection.ts:144` / `skills.ts:17`）- MEDIUM
- `DEPS` / `DEFAULT_WORKFLOWS`（`profiles.ts:17,58`）- LOW（不新增技能模板，仅注册资本扩第三组）
- `collectFileSignals`（`version-bump.ts:312`）- MEDIUM（新增 `project-type.ts` 不触发模板信号，需按 `feat:` 判 minor）
- 测试：`project-skill-templates.test.ts` / `skill-gen-templates.test.ts` / `project-scan.test.ts` / `commands.test.ts` / `allowed-tools.test.ts` - HIGH

### Resolved Decisions（流程最终确认门内裁决，2026-12-10）

- U1 落盘 ADR-0005 → 已落盘 `openspec/docs/adr/0005-dimension-first-skill-distillation.md`（任务 6.1）
- U2 `projectType` 写入 `docs/project/README.md` 索引 → 采纳（任务 6.2）
- U3 `test.ts` J1 表本次一并改为消费 `project-type.ts` → 采纳（任务 1.4、1.7）

无未决项。
