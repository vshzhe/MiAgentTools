# 变更提案：upgrade-review-multistage-dimensions

## Why

现有审查能力覆盖不足且分散在三处互不引用的实现里，无法支撑「交付功能既满足设计、又不含漏洞与安全隐患」这一验收目标：

1. **审查维度只有五维且前后端 / 数据库无独立落点**：`iagent_review` 的正文仅列正确性 / 安全性 / 性能 / 可维护性 / 规范符合度五维（`src/core/templates/workflows/review.ts:27-35`），前端交互、服务端分层、数据库操作各自只能散落进「规范符合度」，数据安全也没有独立判定与分级（`review.ts:32` 仅一句「敏感信息泄露、越权访问」）。
2. **维度存在三套并行真源**：`review.ts` 五维；`proposal-review.ts` 八维（`proposal-review.ts:494-577`，含参数配置 / 输入输出 / 数据库操作 / 前端交互 / 错误处理 / 日志 / 安全性 / 兼容性）；`skill-coverage.ts` 八维（面向项目技能蒸馏，非审查）。同类检查项在两侧各写一份，任何一侧改动都不会传导到另一侧 —— 违反 AGENTS.md 的单一源守则，也让「审查覆盖了哪些面」无法被确定性核对。
3. **审查只在实现收尾后发生一次**：编排侧仅在实现验证桥之后内联调用 `iagent_review`（`workflow.ts:383-385`、`auto-workflow.ts:166-170`、`debug.ts:501`）。**设计阶段**（探索 1.5.5 与提案 5.1）没有任何安全 / 数据安全审查落点，实现阶段的批调度也不看已写代码的安全面 —— 缺陷只能等到终审才暴露，返工成本最高。
4. **审查结论的形态不支持多阶段**：`review-report.md` 的汇总行只有 `pass|not-applicable|fail`，无法区分结论来自哪个阶段，也就无法按阶段设定不同阻断阈值。

本变更把这些缺口收敛为一次改造：**升级既有 `iagent_review`（不新增技能，总数保持 23）、把 9 个审查维度收敛到单一源、并在设计 / 实现 / 代码三阶段以分级阻断方式接入**。

## What Changes

- **新增维度单一源 `src/core/templates/review-dimensions.ts`**：定义 R1-R9 九维（正确性 / 前端 / 后端服务 / 数据库 / 数据安全 / 通用安全 / 性能 / 可维护性与规范 / 兼容性）、每维检查项与分级提示、`resolveReviewApplicability()` 适用性判定（`applicable` / `not-applicable` / `conditional`）、按阶段的渲染函数（`renderReviewDimensions()` / `renderReviewSection(stage)`），以及 P0/P1/P2 分级规则单一源
- **升级 `review.ts`**：正文五维改为引用 R1-R9 单一源；新增三阶段语义（`design` / `implement` / `code`）；保留既有「变更关联检测」与「提案↔实现一致性检查」两个条件步骤；`allowedTools` 不扩大
- **探索接入（`spec-explore.ts`）**：在 1.5.5 流程最终确认门同一轮呈现设计阶段审查镜头（需求面 / 契约面 / 数据安全面），结论并入既有 `## 边界场景` / `## Decisions`，**不新增用户停点**
- **提案接入（`spec-propose.ts`）**：5.1.a 压缩自检并入设计阶段审查项（数据安全与契约面为确定性可判项），FAIL 仍走既有三出口、不新增门
- **实现接入（`spec-apply.ts`）**：批调度「批后收束」增加本批增量审查（只看本批改动文件），P0 阻断本批、P1/P2 记录
- **代码终审（`review.ts` + 编排）**：`workflow.ts` / `auto-workflow.ts` / `debug.ts` 的调用措辞对齐 `stage=code` 与新汇总行；归档就绪检查口径不变
- **证据形态扩展**：`review-report.md` 增加 `stage` 列，汇总行扩展为 `**summary**: status=pass|not-applicable|fail, stage=<...>, p0=<n>, p1=<n>, p2=<n>`；**status 仍为首值**，既有消费侧（`auto-workflow.ts:179`、`workflow.ts:392`）解析口径不变
- **`proposal-review.ts` 收敛引用**：八维标题段改为「引用 `review-dimensions.ts` + 保留其专有的合规检查项（包结构 / 语言版本 / 日志框架 / 数据访问 / 异常体系 / 前端页面 / 数据库方言等框架专项）」，不删除既有检查能力
- **不新增技能 / 不新增配置段**：技能总数保持 23；`.iagent/config.yaml` MUST NOT 新增审查配置段；CLI（`src/commands/**`、`src/core/spec/**`）零改动

## Capabilities

### New Capabilities
- `review-dimensions`: 审查维度单一源 —— R1-R9 九维定义、适用性判定、分级规则与按阶段渲染；任一技能正文 MUST NOT 另写维度清单副本
- `review-multistage`: 三阶段审查接入 —— `design`（探索 + 提案）/ `implement`（apply 批后）/ `code`（终审）的接入点、分级阻断阈值与证据落盘形态

### Modified Capabilities
- `review`: 审查维度由五维扩展为 R1-R9 并改引用单一源；新增 `stage` 列与汇总行扩展；既有变更关联检测与提案↔实现一致性检查保持不变

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `getReviewSkillTemplate` | `src/core/templates/workflows/review.ts:13` | `registry.ts` WORKFLOW_PAIRS 注册；`workflow` / `auto-workflow` / `debug` 内联调用 | `test/templates.test.ts`、`test/template-consistency.test.ts`、`test/skills-parity.test.ts`、`test/allowed-tools.test.ts`、`test/skill-size-budget.test.ts`、`test/lessons-protocol.test.ts`、`test/rule-loading-contract.test.ts`、`test/verify-review-checkpoints.test.ts` | 五维改引用单一源；新增三阶段语义与 `stage` 列；白名单不变 |
| `getProposalReviewSkillTemplate` | `src/core/templates/workflows/proposal-review.ts:415` | `registry.ts` WORKFLOW_PAIRS 注册 | `test/skills-parity.test.ts`、`test/skill-size-budget.test.ts` | 八维标题段改为引用单一源 + 保留框架专项检查；不删检查能力 |
| `getSpecExploreSkillTemplate` | `src/core/templates/workflows/spec-explore.ts` | `registry.ts`；`workflow` / `auto-workflow` Phase 1 委派 | `test/skills-parity.test.ts`、`test/rule-loading-contract.test.ts`、`test/codegraph-protocol.test.ts` | 1.5.5 同轮并入设计阶段审查镜头（不新增门） |
| `getSpecProposeSkillTemplate` | `src/core/templates/workflows/spec-propose.ts:16` | `registry.ts`；探索回执后续跑 | `test/skills-parity.test.ts` | 5.1.a 自检并入设计阶段审查项 |
| `getSpecApplyChangeSkillTemplate` | `src/core/templates/workflows/spec-apply.ts:280` | `registry.ts`；编排 Phase 4 | `test/skills-parity.test.ts`、`test/compile-check-*` | 批后收束增加增量审查；P0 阻断本批 |
| `getWorkflowSkillTemplate` / `getAutoWorkflowSkillTemplate` / `getDebugSkillTemplate` | `workflow.ts` / `auto-workflow.ts` / `debug.ts` | `registry.ts` | `test/workflow-*`、`test/stage-continuation.test.ts` | 调用措辞对齐 `stage=code`；不复制子技能协议正文 |
| `renderVerifyChecklist` | `src/core/templates/verify-checklist.ts:71` | `spec-verify.ts` / `workflow.ts` / `auto-workflow.ts` / `debug.ts` / `spec-propose.ts` | `test/verify-checklist-single-source.test.ts` | **不改**（D1-D10 与 90% 阈值保持；仅新增审查维度属另一体系） |
| `resolveCoverage` / `SKILL_DIMENSION_DEFS` | `src/core/skill-coverage.ts:350/57` | `project-init` 第 11 步、`iagent skills` | `test/skill-coverage-*.test.ts` | **不改**（项目技能蒸馏维度与审查维度语义不同，不合并） |

### 直接影响的文件

- `src/core/templates/review-dimensions.ts`: 新建 —— 9 维定义 / 适用性判定 / 分级规则 / 三阶段渲染函数（唯一真源）
- `src/core/templates/workflows/review.ts`: 五维改引用单一源；新增三阶段语义与 `stage` 列；新增 `references/review-dimensions.md` 下沉细则
- `src/core/templates/workflows/spec-explore.ts`: 1.5.5 设计阶段审查镜头（与流程门同轮，不新增停点）
- `src/core/templates/workflows/spec-propose.ts`: 5.1.a 自检并入设计阶段审查项
- `src/core/templates/workflows/spec-apply.ts`: 批后收束增加本批增量审查
- `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts` / `debug.ts`: 调用措辞与汇总行对齐
- `src/core/templates/workflows/proposal-review.ts`: 八维段改引用单一源
- `skills/`: 静态快照由 `pnpm generate:skills` 再生成（非手工编辑）
- `test/`: 新增维度单一源与三阶段接入的回归用例；既有模板 / 白名单 / 预算 / 快照用例同步
- `README.md`: `/iagent:review` 与 review 类型描述同步新能力
- `CHANGELOG.md` / `package.json`: 版本递增（minor：新增能力面）

### 需求发散承接

| 能力 / 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | 6 个模板正文改动 + 新建 `review-dimensions.ts` | `review-dimensions` R1（维度单一源）、`review-multistage` R1-R3；任务 1.x / 2.x |
| 间接影响 | `proposal-review.ts` 八维改引用；`skills/` 快照重生成；README 与 CHANGELOG 同步 | `review-dimensions` R2（引用约束）；任务 3.1 / 4.x |
| 契约影响 | `review-report.md` 汇总行扩展但 status 首值不变；`.iagent/config.yaml` 不新增段 | `review-multistage` R4（证据形态与消费口径）；任务 2.4 |
| 同类场景 | `debug.ts:501` 自动获益；`spec-verify.ts` 复用「读 summary 行」范式 | `review-multistage` R3（代码终审）；任务 2.3 |
| 非功能影响 | 主 SKILL ≤500 行 / ≤20000 字符须下沉 references；白名单不扩大；报告不得写可利用载荷；实现期须增量审查 | `review-multistage` R5（预算与安全边界）；任务 3.2 / 5.x |

### 向后兼容

**无破坏性变更。**

- `review-report.md` 的 `**summary**:` 行 **status 仍为首值**（`pass|not-applicable|fail`），既有消费侧（`auto-workflow.ts:179`、`workflow.ts:392`）按首值解析的口径不变；新增 `stage` / `p0` / `p1` / `p2` 为增量字段
- 存量报告缺 `stage` 列时按 `code` 阶段处理，MUST NOT 判定不可解析
- 技能总数保持 23；`iagent_review` 的技能名、workflow id `review`、斜杠指令 `/iagent:review` 与宿主技能 ID `iagent-review` 全部不变
- `allowedTools` 只增不减地维持现状（本变更零新增）
- D1-D10 验证维度编号、90% 阈值与总分公式全部不变
- `.iagent/config.yaml` 不新增配置段（旧装机无需迁移）
