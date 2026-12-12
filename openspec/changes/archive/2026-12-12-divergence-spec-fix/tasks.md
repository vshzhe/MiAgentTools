# Tasks: divergence-spec-fix

## 1. 规格修正

- [x] 1.1 [代码] 修正 `divergence-analysis` 主规格「就绪门第 5 判定 divergence」的 `skip_specs / legacyJson` 描述：改为「不影响本判定 —— proposal 缺失时按 `fail` 处理（fail-safe）；声明 `skip_specs` 不使本判定降级为 `skipped`」，并新增 Scenario「skip_specs 声明不使判定降级」
  - 文件：`openspec/specs/divergence-analysis/spec.md`
  - 验证：该行文本与新增 Scenario 存在；`iagent spec validate --change divergence-spec-fix` 通过
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：skip_specs 声明不使判定降级

- [x] 1.2 [代码] 同步修正 `spec-readiness-gate` 主规格第 5 判定的同一条描述
  - 文件：`openspec/specs/spec-readiness-gate/spec.md`
  - 验证：该行文本与 `divergence-analysis` 口径一致
  - Spec Ref：spec-readiness-gate / 就绪门第五判定（影响承接）
  - Scenario Ref：checks 数组含五项

## 2. 既有场景的回归锚定（MODIFIED 整块带入，行为不变）

- [x] 2.1 [测试][单元][P0] 断言 `skip_specs` 不使判定降级：proposal 缺失 + `skipSpecs:true` 时 `divergence` 判 `fail`
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：既有用例 `skip_specs / legacyJson 不影响本判定` 通过
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：skip_specs 声明不使判定降级

- [x] 2.2 [测试][单元][P0] 断言新变更缺承接判 fail
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：`impact-handoff-missing` 诊断存在且 `valid=false`
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：新变更缺影响承接判 fail

- [x] 2.3 [测试][单元][P1] 断言存量变更缺承接不阻断
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：`status='skipped'` 且记 `impact-handoff-missing-legacy`
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：存量变更缺承接不阻断

- [x] 2.4 [测试][单元][P1] 断言判定 id 保持稳定
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：`checks.map(id)` 恒为五元序列
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：判定 id 保持稳定

- [x] 2.5 [测试][单元][P1] 断言新变更缺发散段判 fail（旧场景名保留）
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：proposal 缺失时判 `fail` 且诊断码为 `impact-handoff-missing`
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：新变更缺发散段判 fail

- [x] 2.6 [测试][单元][P1] 断言存量变更缺发散段不阻断（旧场景名保留）
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：存量缺承接时 `skipped` + legacy WARN
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：存量变更缺发散段不阻断

- [x] 2.7 [测试][单元][P1] 断言五维齐备判 pass（旧场景名保留）
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：proposal Impact 下有非占位承接时判 `pass`
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：五维齐备判 pass

- [x] 2.8 [测试][功能][P0] 断言 CLI `--ready` 输出含第 5 判定
  - 文件：`test/spec-cli-p2.test.ts`
  - 验证：输出列出「影响承接」判定的状态
  - Spec Ref：spec-readiness-gate / 就绪门第五判定（影响承接）
  - Scenario Ref：CLI --ready 输出含新判定

- [x] 2.9 [测试][单元][P0] 断言 `checks` 数组含五项
  - 文件：`test/spec-readiness-gate.test.ts`
  - 验证：`checks` id 列表为五项且第 5 项 label 为「影响承接」
  - Spec Ref：spec-readiness-gate / 就绪门第五判定（影响承接）
  - Scenario Ref：checks 数组含五项

## 3. 合并与留痕

- [x] 3.1 [代码] `iagent spec sync --change divergence-spec-fix --dry-run` 预检无冲突，执行后主规格为修正文本
  - 文件：`openspec/specs/divergence-analysis/spec.md`
  - 验证：sync 无 error；主规格该行仍为修正后文本
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：skip_specs 声明不使判定降级

- [x] 3.2 [使用说明] 记录归档 delta `2026-12-10-skill-divergence-integrate` 保留旧文本、按只读约定不回写
  - 文件：`openspec/changes/divergence-spec-fix/proposal.md`
  - 产出：proposal 的「影响承接」段条目
  - 验证：该条目存在
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：skip_specs 声明不使判定降级

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `openspec/specs/divergence-analysis/spec.md` | 1.1、3.1 |
| `openspec/specs/spec-readiness-gate/spec.md` | 1.2 |
| `test/divergence-analysis.test.ts` | 2.1–2.7 |
| `test/spec-cli-p2.test.ts` | 2.8 |
| `test/spec-readiness-gate.test.ts` | 2.9 |
