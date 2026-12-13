# Tasks: doctor-docs-drift

## 1. 机械事实内核

- [x] 1.1 [代码] 新增 `src/core/docs-drift.ts`：`collectDocsFacts` / `extractDocsClaims` / `findDocsDrift`
  - 文件：`src/core/docs-drift.ts`
  - 验证：`pnpm build` 通过；导出三个函数与 `DOCS_FACT_TARGETS`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：检出测试文件数漂移

- [x] 1.2 [代码] 命令数由入参注入，core 不依赖 cli / commands
  - 文件：`src/core/docs-drift.ts`
  - 验证：`collectDocsFacts(root, { commandCount })` 签名为必填注入
  - Spec Ref：doctor-health-check / 命令数清单单一来源
  - Scenario Ref：不硬编码命令数

- [x] 1.3 [代码] 声明模式负向排除「命令实现文件」
  - 文件：`src/core/docs-drift.ts`
  - 验证：`/(\d+)\s*个命令(?!实现)/g`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：检出测试文件数漂移

## 2. doctor 集成

- [x] 2.1 [代码] `runDoctor` 新增 `docs` 检查面与 `commandCount` 选项
  - 文件：`src/core/doctor.ts`
  - 验证：`docs-fact-drift`（warning）/ `docs-check-skipped` / `no-docs-claims` / `docs-unreadable`（info）
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：检出测试文件数漂移

- [x] 2.2 [代码] `buildDoctorCommand` 注入命令数
  - 文件：`src/commands/doctor.ts`
  - 验证：`node bin/iagent.js doctor` 输出含 docs 面
  - Spec Ref：doctor-health-check / 命令数清单单一来源
  - Scenario Ref：命令清单与 CLI 注册一致

- [x] 2.3 [代码] `completion.ts` 新增 `listIagentCommandNames` 导出
  - 文件：`src/commands/completion.ts`
  - 验证：导出函数返回 `IAGENT_COMMANDS` 的名称数组
  - Spec Ref：doctor-health-check / 命令数清单单一来源
  - Scenario Ref：不硬编码命令数

## 3. 测试

- [x] 3.1 [测试][单元][P0] `collectDocsFacts`：递归统计 / 非 .test.ts 排除 / 目录缺失
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：检出测试文件数漂移

- [x] 3.2 [测试][单元][P0] `extractDocsClaims`：识别三种测试文件数变体、排除「命令实现文件」、文件缺失跳过
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：数值一致时不报

- [x] 3.3 [测试][单元][P0] `findDocsDrift`：相等不报 / 不等报 / 多事实混合
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：数值一致时不报

- [x] 3.4 [测试][功能][P0] doctor 集成：检出漂移带 warning + fix + path
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：检出测试文件数漂移

- [x] 3.5 [测试][功能][P0] 只报不修：体检前后文档内容不变
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：只报不改

- [x] 3.6 [测试][功能][P1] 未注入命令数时记 info 跳过
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：未注入命令数时跳过

- [x] 3.7 [测试][功能][P1] 文档缺失时记 info 且不判缺陷
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：文档缺失时降级

- [x] 3.8 [测试][功能][P1] warning 不阻断 ok 与退出码
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：warning 不阻断体检

- [x] 3.9 [测试][单元][P0] 命令数与 CLI 注册同源
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / 命令数清单单一来源
  - Scenario Ref：命令清单与 CLI 注册一致

- [x] 3.10 [测试][单元][P1] 命令数由清单长度派生，无硬编码数字
  - 文件：`test/docs-drift.test.ts`
  - 验证：`pnpm test -- test/docs-drift.test.ts`
  - Spec Ref：doctor-health-check / 命令数清单单一来源
  - Scenario Ref：不硬编码命令数

## 4. 文档与收尾

- [x] 4.1 [使用说明] 修正本次检出的漂移（测试文件数 113 → 114、用例数 2428 → 2447）
  - 文件：`docs/project/README.md`、`docs/project/architecture/技术框架.md`、`AGENTS.md`
  - 产出：同上
  - 验证：`node bin/iagent.js doctor` 0 warning
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：数值一致时不报

- [x] 4.2 [使用说明] `docs/project/modules/模块与功能点.md` 补充 docs 面与 doctor 锚点
  - 文件：`docs/project/modules/模块与功能点.md`
  - 产出：上列文件
  - 验证：`pnpm test -- test/doc-anchors.test.ts`
  - Spec Ref：doctor-health-check / doctor 的 docs 机械事实漂移检查
  - Scenario Ref：只报不改

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/docs-drift.ts` | 1.1、1.2、1.3 |
| `src/core/doctor.ts` | 2.1 |
| `src/commands/doctor.ts` | 2.2 |
| `src/commands/completion.ts` | 2.3 |
| `test/docs-drift.test.ts` | 3.1-3.9 |
| `docs/project/**`、`AGENTS.md` | 4.1、4.2 |
