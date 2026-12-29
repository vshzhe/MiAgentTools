# Tasks: improve-explore-analysis-refine2

## 1. 共享规则与自检

- [x] 1.1 [代码] 在 `explore-analysis.ts` 的 `renderExploreSelfCheckRules()` 增加决策 `D<n>` 证据链要求（`文件:行` / 类.方法 或 `[推断]` / `[待确认]`），缺项并入既有门 [N4] [N5]
  - 文件：`src/core/templates/explore-analysis.ts`
  - 验证：`pnpm build` 通过；自检文本被 protocol 引用
  - Spec Ref：spec-workflow-skills / 探索决策证据链自检

- [x] 1.2 [测试][单元][P0] 自检要求每条决策带证据位置或推断标记且不新增阻塞门 [N5]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索决策证据链自检
  - Scenario Ref：决策缺少证据链计缺项

- [x] 1.3 [测试][单元][P0] 每条决策带证据 / 推断标记通过自检且既有自检语义不变 [N5]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索决策证据链自检
  - Scenario Ref：决策带证据或推断标记通过自检

## 2. spec-explore 协议与模板

- [x] 2.1 [代码] 统一 1.2.1 任务级上下文复用口径与 1.2.2 / 1.2.3 深度分级触发（删除「届时再用一次 codegraph_explore」，轻量跳过留痕） [N2]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；生成 references 口径一致
  - Spec Ref：spec-workflow-skills / 查询复用与深度分级口径统一

- [x] 2.2 [代码] 多项目扫描改 `codegraph_explore`（`projectPath`）主通道探测，删除目录存在性判定；单项目失败仅该项目降级 [N2]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/multi-project-scan.md` 无 `ls <path>/.codegraph/` 判可用性
  - Spec Ref：spec-workflow-skills / 多项目扫描主通道探测

- [x] 2.3 [代码] 拆分协议：新增 `EXPLORATION_BASELINE_FULL` / `EXPLORATION_STRUCTURE_FULL` / `EXPLORATION_CODEGRAPH_FULL` 三份子 references；核心协议保留 1.1-1.8 骨架与指针并更新 references 装配 [N1] [N2] [N5] [N6]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；三份新 references 生成且 `exploration-protocol.md` 保留骨架与 `Read references/...` 指针
  - Spec Ref：spec-workflow-skills / 探索协议渐进披露拆分

- [x] 2.4 [测试][单元][P0] 1.2.1 复用 / 1.2.2 / 1.2.3 深度分级口径一致 [N2]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 查询复用与深度分级口径统一
  - Scenario Ref：任务级上下文复用已有广查询

- [x] 2.5 [测试][单元][P0] 深度分级决定 1.2.3 执行且轻量路径不无条件触发 [N2]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 查询复用与深度分级口径统一
  - Scenario Ref：深度分级决定 1.2.3 执行

- [x] 2.6 [测试][单元][P0] 多项目扫描不使用目录存在性判可用性且改主通道 projectPath [N2]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 多项目扫描主通道探测
  - Scenario Ref：多项目扫描不再用目录存在性判可用性

- [x] 2.7 [测试][单元][P0] 单项目失败仅该项目降级且不影响其他项目 [N2]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 多项目扫描主通道探测
  - Scenario Ref：单项目失败仅该项目降级

- [x] 2.8 [测试][单元][P0] 核心协议保留 1.1-1.8 骨架与三份子 references 指针 [N1]
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：spec-workflow-skills / 探索协议渐进披露拆分
  - Scenario Ref：核心协议保留骨架与子引用指针

- [x] 2.9 [测试][单元][P0] 三份子 references 装配且内容正确（含 1.2.2.5），旧路径兼容、主文件不增长 [N5]
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：spec-workflow-skills / 探索协议渐进披露拆分
  - Scenario Ref：子 references 装配与按需内容

- [x] 2.10 [代码] 保持 1.4 类目分析清单与分析驱动跟进规则既有行为不变（拆分后 references 仍正确引用） [N3]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/deep-analysis.md` 含类目清单
  - Spec Ref：spec-workflow-skills / 探索协议渐进披露拆分

## 3. 回归锁、快照与交付

- [x] 3.1 [代码] 同步既有回归锁（引用路径 / 模板语言 / 尺寸预算 / 解析器）并确保既有断言不放宽 [N1]
  - 文件：`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`、`test/template-language.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts test/template-consistency.test.ts test/skill-size-budget.test.ts test/template-language.test.ts`
  - Spec Ref：spec-workflow-skills / 探索协议渐进披露拆分

- [x] 3.2 [代码] 执行 `pnpm build && pnpm generate:skills` 刷新 `skills/` 快照并使全量测试通过 [N1]
  - 文件：`skills/**`
  - 验证：`pnpm test` 全绿；`test/skills-parity.test.ts` 通过
  - Spec Ref：spec-workflow-skills / 探索协议渐进披露拆分

- [x] 3.3 [代码] 按实际实现影响面递增版本号并更新 CHANGELOG / README 版本示例 [N1]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version --json` 与写回结果一致
  - Spec Ref：spec-workflow-skills / 探索协议渐进披露拆分

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/explore-analysis.ts` | 1.1 |
| `src/core/templates/workflows/spec-explore.ts` | 2.1 / 2.2 / 2.3 |
| `test/explore-analysis.test.ts` / `grill-paper-trail.test.ts` / `template-consistency.test.ts` | 1.2-1.3 / 2.4-2.7 / 3.1 |
| `test/skill-size-budget.test.ts` / `template-language.test.ts` | 2.8-2.9 / 3.1 |
| `skills/**` | 3.2 |
| `package.json`、`CHANGELOG.md`、`README.md` | 3.3 |

## 不测清单

无（全部 Scenario 均可测）
