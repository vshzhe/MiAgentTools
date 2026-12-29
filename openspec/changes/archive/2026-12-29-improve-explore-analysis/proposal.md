## Why

`iagent_spec_explore` 的探索分析链路已具备完整检查点，但当前实现存在四处可验证的缺口：

- **关键词规则双源且中文缺口**：1.2.2 的新增/修改判定含中文关键词（`exploration-protocol.md` 对应 `spec-explore.ts:456-457`），而 1.4 的类目 / 子类目 / 修饰词表只有英文（`spec-explore.ts:856`）；中文需求（如「优化」「登录」「业务」）不会触发 1.4 类目分析，且两处规则各自维护容易漂移。
- **术语确认与批量门冲突**：1.3.3 要求每出现含糊术语就「等待用户确认」（`spec-explore.ts:757-760`），与门预算「grill ≤2 批量确认轮次」冲突，多个术语会制造额外微停顿。
- **CodeGraph 查询重复**：1.2.1 基础扫描、1.2.3 深度分析、1.4 分析可能对同一符号反复调用 `codegraph_explore` / `codegraph_context`，增加延迟与 token 成本。
- **缺少探索深度分级与产物自检**：不论主题清晰度 / 改动面大小都执行相同分析强度；1.5.5 前置已有纸迹三项与实现细节完整性核对，但未校验 Decisions `D<n>`、关键结论 `文件:行` 证据锚点与术语同步。

本次在保持门白名单、门预算、grill ≤2 批与既有回归锁不变的前提下做定点优化。

## What Changes

- **新增共享探索分析规则模块**（`[新建]` `src/core/templates/explore-analysis.ts`）：统一维护中英文关键词表（Layer 1 类目 / Layer 2 子类目 / Layer 3 修饰词）、探索深度分级规则（`resolveExploreDepthTier` 纯函数 + 轻量 / 标准 / 深度渲染）、查询复用规则与 1.5.5 产物自检规则渲染。
- **关键词触发统一**：1.2.2 与 1.4 共同引用共享关键词源（D1），补齐中文 Security / Architecture / Business / Impact 与修饰词，保持既有英文命中行为与既有触发强度。
- **术语批量确认**：1.3.3 术语精确化建议并入当前 grill 批量轮次随批确认（D2）；用户确认后仍立即写入 `CONTEXT.md` 与 exploration.md 术语表，不新增独立微停顿。
- **分析结果复用**：1.2.1 广查询结果供 1.2.3 / 1.4 复用，仅对缺口做增量查询；同一符号不重复发起 CodeGraph 查询，复用范围与跳过 / 降级在 exploration.md 留痕（D3）。
- **探索深度分级**：新增轻量 / 标准 / 深度三档判定，依据输入清晰度 + 新增或修改意图 + 符号命中 + 影响面范围；分级结论记录在 `## Analysis > ### Exploration Depth`（D4）。轻量路径跳过重复深潜但保留基线 / 纸迹 / 流程最终确认门；深度路径强化 1.2.3 / 1.3.4.5 / 1.4.5；证据不足取保守侧，存量探索文件无分级声明按「标准」WARN 处理。
- **探索产物自检增强**：1.5.5 前置在纸迹三项校验与实现细节完整性核对基础上，补充结构 / 证据锚点自检（Decisions 带 `D<n>`、关键结论带 `文件:行`、术语已同步，D5），缺项并入既有流程最终确认门呈现，不新增阻塞门。
- **测试与规格同步**：新增 `test/explore-analysis.test.ts`，同步 `test/grill-paper-trail.test.ts` / `test/template-consistency.test.ts` / `test/skill-size-budget.test.ts` 回归锁，更新 `spec-workflow-skills` delta 规格，并刷新 `skills/` 快照。

## Capabilities

### New Capabilities

无新增独立能力（能力增强并入既有 `spec-workflow-skills`）。

### Modified Capabilities

- `spec-workflow-skills`: `spec-explore` 的探索分析统一中英文关键词源、新增探索深度分级与 CodeGraph 查询复用、术语批量确认、1.5.5 产物自检增强，并扩展探索回执 `depthTier` 字段。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `explore-analysis.ts`（新建共享分析规则模块） | `src/core/templates/explore-analysis.ts` `[新建]` | `spec-explore` 模板的 protocol / deep-analysis / grill 引用 | 新增 `test/explore-analysis.test.ts`；`test/template-consistency.test.ts` | 导出中英文关键词表、`resolveExploreDepthTier`、深度分级 / 复用 / 自检渲染函数 |
| `EXPLORATION_PROTOCOL_FULL` | `src/core/templates/workflows/spec-explore.ts:44` | 生成 `references/exploration-protocol.md`；1.2.2 / 1.2.3 / 1.2.4 / 1.5.5 / 1.8 消费 | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts` | 注入共享关键词规则 + 1.2.2.5 深度分级 + 1.2.1/1.2.3 复用规则 + Analysis 容器 `Exploration Depth` + 1.5.5 自检 + 回执 `depthTier` |
| `GRILL_PLAYBOOK_FULL` | `src/core/templates/workflows/spec-explore.ts:729` | 生成 `references/grill-playbook.md`；1.3.3 术语精确化 | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts` | 1.3.3 改为并入当前批量轮次随批确认、确认后立即写 CONTEXT.md；不新增用户停顿 |
| `DEEP_ANALYSIS_FULL` | `src/core/templates/workflows/spec-explore.ts:822` | 生成 `references/deep-analysis.md`；1.4 关键词检测与 1.4.5 深潜 | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts` | 用共享中英文关键词规则替换硬编码英文表；注入复用 1.2.1/1.2.3 结果与深度分级触发说明 |
| `getSpecExploreSkillTemplate` | `src/core/templates/workflows/spec-explore.ts:1324` | 技能与指令模板装配；references 装配 | `test/skill-size-budget.test.ts`、`test/template-consistency.test.ts` | 引用共享渲染函数；保持主文件不增长、尺寸预算不变 |
| `spec-workflow-skills` 主规格 | `openspec/specs/spec-workflow-skills/spec.md` | 归档合并主规格与验证 | `test/grill-paper-trail.test.ts`、`test/explore-analysis.test.ts` | 追加 4 条 Requirement 与对应 Scenario |
| 生成快照 | `skills/` | `test/skills-parity.test.ts` | 快照一致性 | 改动后执行 `pnpm build && pnpm generate:skills` |

### 直接影响的文件

- `src/core/templates/explore-analysis.ts` `[新建]`: 共享关键词表、探索深度分级、查询复用与产物自检渲染单一源。
- `src/core/templates/workflows/spec-explore.ts`: 注入共享关键词 / 深度分级 / 复用 / 自检规则与回执字段。
- `test/explore-analysis.test.ts` `[新建]`: 关键词中英文覆盖、深度分级判定与渲染断言。
- `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`: 口径、预算与既有断言语义同步。
- `skills/`: 模板变更后的静态快照（`pnpm generate:skills` 生成）。
- `openspec/specs/spec-workflow-skills/spec.md`: 归档同步时更新（delta 规格在变更目录）。
- `package.json`、`CHANGELOG.md`、`README.md`: 版本号（5.19.0）与变更日志 / 版本示例更新（随功能提交）。

### 向后兼容

- `exploration.md` 仅新增 `## Analysis > ### Exploration Depth` 子节与可选回执 `depthTier` 字段，不改变既有段落与下游 `spec-propose` 消费契约；缺失时下游 WARN 按「无」处理。
- 存量探索文件无深度分级声明时记 WARN 并按「标准」处理，不回溯迁移；既有 1.2.2 判定与英文关键词命中行为保持不退。
- 不新增阻塞确认门、不改 `GATE_WHITELIST`（仍 5 类）、不新增 grill 第三轮、不突破主文件尺寸预算（主文件不增长）。
