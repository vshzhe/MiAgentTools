# Tasks: archive-docs-sync

## 1. 归档技能：4.8 docs 对账

- [x] 1.1 [代码] `spec-archive` 新增 4.8「docs 对账」步骤（4.7 之后、目录移动之前）
  - 文件：`src/core/templates/workflows/spec-archive.ts`
  - 验证：模板正文含 4.8 标题、机械项清单、幂等语义、失败 WARN
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：数字漂移被修正

- [x] 1.2 [代码] 归档写入面白名单由四类扩为八类（逐条列举，禁通配）
  - 文件：`src/core/templates/workflows/spec-archive.ts`
  - 验证：正文含四个新增路径且不含 `docs/project/**`
  - Spec Ref：spec-workflow-skills / 归档写入面白名单
  - Scenario Ref：不使用目录通配

- [x] 1.3 [测试][功能][P0] 模板正文断言：4.8 步骤存在且位于 4.7 之后
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：数字漂移被修正

- [x] 1.4 [测试][功能][P0] 写入面白名单逐条列举且禁用通配
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档写入面白名单
  - Scenario Ref：不使用目录通配

- [x] 1.5 [测试][功能][P1] 幂等与跳过语义正文断言（无差异零改动 / docs 不存在跳过）
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：无差异时零改动

- [x] 1.6 [测试][功能][P1] `docs/project/` 不存在时跳过且不创建
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：spec-workflow-skills / 归档收尾的 docs 对账 / docs/project 不存在

- [x] 1.7 [测试][功能][P1] 对账失败不阻断归档
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：对账失败不阻断归档

- [x] 1.8 [测试][功能][P1] 人工域逐字保留
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：人工域逐字保留

- [x] 1.9 [测试][功能][P1] `AGENTS.md` 只补模块清单、不改既有守则措辞
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：AGENTS.md 只补不改

- [x] 1.10 [测试][功能][P1] 新增能力条目带 `文件:行` 证据锚点
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：新增能力条目被补录

- [x] 1.11 [测试][功能][P1] 白名单外路径不被写入
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-workflow-skills / 归档写入面白名单
  - Scenario Ref：白名单外路径不被写入

## 2. 批量归档：批后单点

- [x] 2.1 [代码] `spec-bulk-archive` 新增批后单点 docs 对账步骤
  - 文件：`src/core/templates/workflows/spec-bulk-archive.ts`
  - 验证：正文含批后单点要求与「并行单元不写 docs」
  - Spec Ref：spec-bulk-archive-skill / 批量归档的批后单点 docs 对账
  - Scenario Ref：批后单点在主代理执行

- [x] 2.2 [测试][功能][P0] 批后单点要求正文断言
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-bulk-archive-skill / 批量归档的批后单点 docs 对账
  - Scenario Ref：批后单点在主代理执行

- [x] 2.3 [测试][功能][P1] 并行单元不写 docs
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-bulk-archive-skill / 批量归档的批后单点 docs 对账
  - Scenario Ref：并行单元不写文档

- [x] 2.4 [测试][功能][P1] 批后对账失败不阻断整批
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-bulk-archive-skill / 批量归档的批后单点 docs 对账
  - Scenario Ref：对账失败不阻断整批

- [x] 2.5 [测试][功能][P1] 批量归档写入面与单变更归档一致
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-bulk-archive-skill / 批量归档的批后单点 docs 对账
  - Scenario Ref：写入面与单变更归档一致

- [x] 2.6 [测试][功能][P0] 多个变更归档后统一对账一次（新增命令被补录）
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：spec-bulk-archive-skill / 批量归档的批后单点 docs 对账
  - Scenario Ref：多个变更归档后统一对账

## 3. 规格与边界

- [x] 3.1 [代码] `doctor-health-check` 规格补充体检口径 vs 归档口径边界
  - 文件：`openspec/specs/doctor-health-check/spec.md`
  - 验证：`iagent spec sync --dry-run` 可写入
  - Spec Ref：doctor-health-check / 体检口径与归档对齐口径的边界
  - Scenario Ref：doctor 只报不改

- [x] 3.2 [测试][单元][P1] 归档主动对齐与 doctor 只读互不冲突
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：doctor-health-check / 体检口径与归档对齐口径的边界
  - Scenario Ref：归档主动对齐

- [x] 3.3 [测试][单元][P1] doctor 检出文档漂移只报 finding、不改文件
  - 文件：`test/archive-docs-sync.test.ts`
  - 验证：`pnpm test -- test/archive-docs-sync.test.ts`
  - Spec Ref：doctor-health-check / 体检口径与归档对齐口径的边界
  - Scenario Ref：doctor 只报不改

## 4. 快照与文档

- [x] 4.1 [代码] `pnpm build && pnpm generate:skills` 重生成快照
  - 文件：`skills/**`
  - 验证：`test/skills-parity.test.ts`、`test/skill-size-budget.test.ts` 通过
  - Spec Ref：spec-workflow-skills / 归档收尾的 docs 对账
  - Scenario Ref：数字漂移被修正

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/workflows/spec-archive.ts` | 1.1、1.2 |
| `src/core/templates/workflows/spec-bulk-archive.ts` | 2.1 |
| `openspec/specs/doctor-health-check/spec.md` | 3.1 |
| `test/archive-docs-sync.test.ts` | 1.3-1.11、2.2-2.5、3.2 |
| `skills/**` | 4.1 |
