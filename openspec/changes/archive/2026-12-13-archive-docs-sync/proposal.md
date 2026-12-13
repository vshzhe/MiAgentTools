## Why

`project-init` 生成 `docs/project/` 五类知识文档 + `docs/project/README.md` 索引 + `AGENTS.md`，但**只有 `project-init` 自己会更新它们**。`archive` / `bulk-archive` 的写入面明确排除这些路径（`src/core/templates/workflows/spec-archive.ts:296`「归档写入面（强制）」只允许写 `openspec/specs/**`、`openspec/CONTEXT.md`、归档索引两类）。

结果是文档随每次归档静默变旧，只能靠人工再跑一次 `project-init` 才对齐。**漂移已经发生**（实测）：

| 项 | 文档声明 | 实测 |
| :--- | ---: | ---: |
| 测试文件数 | 109（`docs/project/README.md:45`、`docs/project/architecture/技术框架.md:63`、`:111`） | **112** |
| 最近一次全量对齐 | HEAD `35b8169`（`docs/project/README.md:3`） | 之后已有 4 个提交 |
| `--prune` / `declarationAudit` | `docs/project/modules/模块与功能点.md` 未记录 | 代码已实现（`src/core/project-skills.ts:374` / `src/commands/skills.ts`） |

而 `project-init` 的第 7 步是五类语义扫描 + `iagent-feature-doc` 委派 + 逐份确认，归档内重跑会引入用户停点，违反自动归档语义。

归档已有三个成熟的「归档前检查 → 增量同步 → 失败 WARN 不阻断」检查点（4.5 CONTEXT.md / 4.6 CodeGraph / 4.7 探索记忆），docs 对账应复用同一模式。

## What Changes

- **`spec-archive` 新增步骤 4.8「docs 对账（轻量、幂等）」**，位于 4.7 之后、目录移动之前：
  - 实测机械项：`iagent --help` 顶层命令数、`test/*.test.ts` 文件数、vitest 用例数
  - 比对三份文档 + `AGENTS.md`：`docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md`、`AGENTS.md`
  - 只核可机械验证项（数字 / 清单条目 / 本次新增能力条目），MUST NOT 全量语义重扫
  - **无差异时零改动**（幂等，不改时间戳/格式）
  - 失败记 WARN 不阻断归档
  - `docs/project/` 不存在时跳过并记 WARN，MUST NOT 创建
- **`spec-archive` 写入面白名单扩展**：在既有四类之外，逐条加入上列三份 docs 文件与 `AGENTS.md`；MUST NOT 使用 `docs/project/**` 通配。
- **`spec-bulk-archive` 新增批后单点对账**：多变更并行单元 MUST NOT 各自写 docs；全部变更归档完成后由主代理统一执行一次对账（与既有 a.5 CONTEXT 同步串行化同构）。
- **规格**：`spec-workflow-skills` 新增「归档收尾的 docs 对账」要求；`spec-bulk-archive-skill` 新增批后单点要求；显式说明与 `doctor-health-check`「文档事实与实测一致」的边界（体检口径 vs 归档口径，互补不重复）。

破坏性变更：**无**。新增步骤是幂等的增量核对；写入面是**扩展**而非收窄；既有 4.5/4.6/4.7 行为不变。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `spec-workflow-skills`: `iagent_spec_archive` 新增 4.8「docs 对账」检查点；写入面白名单扩展至三份 docs 与 `AGENTS.md`。
- `spec-bulk-archive-skill`: 批量归档新增「批后单点 docs 对账」，并行单元不得各自写 docs。
- `doctor-health-check`: 明确「文档事实与实测一致」是**体检口径**（只报），与归档的**主动对齐口径**互补；两者共用同一机械项定义。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `getSpecArchiveChangeSkillTemplate` | `src/core/templates/workflows/spec-archive.ts:69` | `skills/` 快照、`test/skills-parity.test.ts` | `test/skill-size-budget.test.ts`、`test/template-language.test.ts` | 新增 4.8 步骤正文；扩展写入面白名单 |
| 归档写入面约束 | `src/core/templates/workflows/spec-archive.ts:296` | 同上 | 同上 | 四类 → 八类逐条列举（MUST NOT 通配） |
| `getSpecBulkArchiveSkillTemplate` | `src/core/templates/workflows/spec-bulk-archive.ts:17` | `skills/` 快照 | `test/skill-size-budget.test.ts` | 新增批后单点对账步骤 |
| 既有 4.5/4.6/4.7 | `spec-archive.ts:159/185/209` | — | 既有测试 | **不改** |
| `SKILL.md` 字符预算 | `test/skill-size-budget.test.ts:16` | — | 该测试 | 新增正文须在 24,000 内（当前 `spec-archive` 18,328，余量约 5.6k） |

### 直接影响的文件

- `src/core/templates/workflows/spec-archive.ts`: 新增 4.8 步骤 + 写入面白名单扩展
- `src/core/templates/workflows/spec-bulk-archive.ts`: 新增批后单点对账
- `openspec/specs/spec-workflow-skills/spec.md`: 归档 docs 对账要求
- `openspec/specs/spec-bulk-archive-skill/spec.md`: 批后单点要求
- `openspec/specs/doctor-health-check/spec.md`: 边界澄清（体检口径 vs 归档口径）
- `test/project-skill-templates.test.ts` 或新建测试：模板正文断言
- `skills/**`: `pnpm build && pnpm generate:skills` 重生成

### 向后兼容

无破坏性变更。新增 4.8 是幂等的增量核对（无差异零改动）；写入面为**扩展**（既有允许的四类不变，新增允许的四类）；批量归档的批后单点与既有 a.5 串行化同构；既有 4.5/4.6/4.7 行为与措辞不变。
