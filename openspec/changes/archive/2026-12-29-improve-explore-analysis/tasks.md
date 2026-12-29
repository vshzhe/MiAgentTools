# Tasks: improve-explore-analysis

## 1. 共享探索分析规则模块

- [x] 1.1 [代码] 新增 `src/core/templates/explore-analysis.ts`：中英文关键词表（Layer 1/2/3）、`resolveExploreDepthTier` 深度分级纯函数、关键词 / 深度分级 / 查询复用 / 产物自检渲染函数 [N3] [N4]
  - 文件：`src/core/templates/explore-analysis.ts`
  - 验证：`pnpm build` 通过；导出常量与函数供 `spec-explore.ts` 引用
  - Spec Ref：spec-workflow-skills / 探索分析关键词单一源与中英文覆盖

- [x] 1.2 [测试][单元][P0] 关键词表来自共享单一源且模板不另写第二份清单副本 [N3]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索分析关键词单一源与中英文覆盖
  - Scenario Ref：关键词规则单一源

- [x] 1.3 [测试][单元][P0] 中文关键词命中 1.4 类目 / 修饰词并与英文结果一致 [N3]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索分析关键词单一源与中英文覆盖
  - Scenario Ref：中文需求触发 1.4 类目分析

- [x] 1.4 [测试][单元][P0] 既有英文关键词命中行为保持不变 [N3]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索分析关键词单一源与中英文覆盖
  - Scenario Ref：既有英文命中行为保留

- [x] 1.5 [测试][单元][P0] `resolveExploreDepthTier` 分级判定与依据输出正确 [N4]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：深度分级判定与记录

- [x] 1.6 [测试][单元][P0] 分级证据不足取保守侧；存量无分级声明 WARN 按标准处理 [N4]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：分级证据不足与存量兼容

## 2. spec-explore 模板集成

- [x] 2.1 [代码] 更新 `EXPLORATION_PROTOCOL_FULL`：1.2.2 改用共享关键词规则；新增 1.2.2.5 深度分级；1.2.4 结构补充 `### Exploration Depth`；1.5.5 前置加入产物自检；1.8 回执加入 `depthTier` [N3] [N4] [N11] [N12] [N15]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/exploration-protocol.md` 含共享规则与 depthTier
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用

- [x] 2.2 [代码] 在 1.2.1 / 1.2.3 / `DEEP_ANALYSIS_FULL` 接入共享关键词规则与查询复用纪律（同一符号不重复查询、缺口增量、跳过/降级留痕） [N5] [N6] [N7] [N10]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/deep-analysis.md` 不再含硬编码英文关键词表
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用

- [x] 2.3 [代码] 更新 `GRILL_PLAYBOOK_FULL` 1.3.3：术语建议并入当前 grill 批量轮次随批确认，确认后立即写 `CONTEXT.md` 与 exploration 术语表，不新增独立停顿 [N8] [N9]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/grill-playbook.md` 1.3.3 口径更新
  - Spec Ref：spec-workflow-skills / 术语批量确认与即时写入

- [x] 2.4 [代码] 保持 1.1 / 1.1.1 / 1.1.2 / 1.1.5 前序检查点与 1.5.5 功能流程图 / 设计审查镜头 / 流程最终确认门既有结构不变 [N1] [N2] [N13] [N14]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；主文件行数与字符数不变
  - Spec Ref：spec-workflow-skills / 探索产物自检增强

- [x] 2.5 [测试][单元][P0] 探索协议包含「### Exploration Depth」与深度分级判定口径 [N4]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：深度分级判定与记录

- [x] 2.6 [测试][单元][P0] 分级证据不足 / 存量文件无声明时取保守侧与 WARN 兼容 [N4]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：分级证据不足与存量兼容

- [x] 2.7 [测试][单元][P0] 1.2.3 / 1.4 复用 1.2.1 结果且同一符号不重复查询 [N7]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：查询复用不重复调用

- [x] 2.8 [测试][单元][P0] CodeGraph 不可用 / busy / 锁冲突时既有降级出口保留并被复用规则放行 [N6]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：查询复用下的 CodeGraph 降级

- [x] 2.9 [测试][单元][P0] 探索回执包含 `depthTier` 且既有回执字段保留 [N15]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：探索回执携带深度分级

- [x] 2.10 [测试][单元][P0] 术语建议随批确认且确认后立即写入 CONTEXT.md 与 exploration 术语表 [N8]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 术语批量确认与即时写入
  - Scenario Ref：术语随批确认并即时写入

- [x] 2.11 [测试][单元][P0] 术语确认不新增独立停点，总确认轮次不超过 2 批 [N8]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 术语批量确认与即时写入
  - Scenario Ref：不新增术语停点

- [x] 2.12 [测试][单元][P0] 1.5.5 产物自检缺项并入既有流程最终确认门且不新增阻塞门 [N12]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强
  - Scenario Ref：产物自检缺项并入既有门

- [x] 2.13 [测试][单元][P0] 产物自检通过时 `paperTrailStatus=complete` 且既有纸迹 / 实现细节校验语义不变 [N12]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强
  - Scenario Ref：产物自检通过

- [x] 2.14 [测试][单元][P1] 纯文档与概念探讨降级为轻量且显式记录「无」，保留门与基线 [N5]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：纯文档与概念探讨降级为轻量

- [x] 2.15 [测试][单元][P1] 新建功能无既有代码不强制深度路径且不编造 `文件:行` [N4]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：新建功能无既有代码不强制深度

- [x] 2.16 [测试][单元][P1] 用户提前结束或拒绝确认时记录状态且不阻断、不死锁 [N14]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索深度分级与 CodeGraph 查询复用
  - Scenario Ref：用户提前结束或拒绝不阻断

- [x] 2.17 [测试][单元][P1] 主 SKILL.md 尺寸不增长且新增细则全部下沉 references [N1]
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强
  - Scenario Ref：主文件尺寸预算不变

- [x] 2.18 [测试][单元][P1] 门白名单 5 类与 grill ≤2 批不变，既有回归锁断言语义保留 [N14]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强
  - Scenario Ref：门预算与既有回归锁不变

- [x] 2.19 [测试][单元][P1] 下游承接兼容：新增内容仅位于既有 `## Analysis` 容器且缺失 WARN 按「无」处理 [N11]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强
  - Scenario Ref：下游承接兼容

## 3. 回归锁、快照与交付

- [x] 3.1 [代码] 同步既有回归锁与预算/引用断言，确保既有断言语义不放宽 [N1]
  - 文件：`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts test/template-consistency.test.ts test/skill-size-budget.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强

- [x] 3.2 [代码] 执行 `pnpm build && pnpm generate:skills` 刷新 `skills/` 静态快照并使全量测试通过 [N1]
  - 文件：`skills/**`
  - 验证：`pnpm test` 全绿；`test/skills-parity.test.ts` 通过
  - Spec Ref：spec-workflow-skills / 探索分析关键词单一源与中英文覆盖

- [x] 3.3 [代码] 按实际实现影响面递增版本号并更新 CHANGELOG / README 版本示例（随功能提交） [N1]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version --json` 与写回结果一致
  - Spec Ref：spec-workflow-skills / 探索分析关键词单一源与中英文覆盖

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/explore-analysis.ts` | 1.1 |
| `src/core/templates/workflows/spec-explore.ts` | 2.1 / 2.2 / 2.3 / 2.4 |
| `test/explore-analysis.test.ts` | 1.2-1.6 |
| `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts` | 2.5-2.19 / 3.1 |
| `skills/**` | 3.2 |
| `package.json`、`CHANGELOG.md`、`README.md` | 3.3 |

## 不测清单

无（全部 Scenario 均可测）
