# Tasks: simplify-spec-update

<!-- 流程基准节点 id（N1–N11）与 exploration.md §功能流程图 一一对应；MUST NOT 静默补节点 -->
<!-- 任务类型标签：[代码] / [测试][单元|功能][P0|P1|P2] / [DB脚本] / [使用说明] -->
<!-- 追溯：实现/文档任务只标 Spec Ref；测试任务每个 Requirement 一条，逐条列该 Requirement 的全部 Scenario 叶子名 -->

## 0. 版本递增（随本次功能提交）

- [x] 0.1 [代码] 执行 `node bin/iagent.js version bump --level major`，把 `[Unreleased]` 归档为 `[5.0.0]` 并补 BREAKING 段（移除归档复活复制、移除能力对比制品、随装依赖 4→0） [N11]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`（版本示例）
  - 验证：`node bin/iagent.js version` 显示 5.0.0 且 CHANGELOG 顶部为 `[5.0.0] - 2026-12-09` 含 `### BREAKING`
  - Spec Ref：spec-update / spec-update 技能注册与形态

## 1. 技能模板重写（src/core/templates/workflows/spec-update.ts）

- [x] 1.1 [代码] 重写 `getSpecUpdateSkillTemplate()` 正文为六步内联编排，主 SKILL 行数 ≤80；description 保留三向 `NOT for` 并反映「既有提案的增量修订通道」定位 [N1]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：`pnpm build && pnpm generate:skills` 后 `wc -l skills/iagent-spec-update/SKILL.md` ≤ 84（含 frontmatter）
  - Spec Ref：spec-update / spec-update 技能注册与形态

- [x] 1.2 [代码] 重写前置校验段：变更必须存在于活动区、`progress.remaining === 0`；已归档变更阻断并提示新建提案（移除 `cpSync` 复活复制与 `update-<原名>-<YYYYMMDD>` 命名） [N2][N2X]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：正文不再出现 `cpSync` / `update-<原名>`；含「已归档变更阻断」段
  - Spec Ref：spec-update / update 前置校验与实现未完成阻断

- [x] 1.3 [代码] 新增「读取既有提案与实现」段（proposal / specs / design / tasks / exploration + CodeGraph 实现定位），偏差定位改为内联三方比对，无结论走三出口（补充证据 / 改用 debug / 返回），不委派 debug [N3][N4][N4X]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：正文含三出口清单与「读取结论带 `文件:行` 证据」，不含「委派 `iagent_debug`」动作
  - Spec Ref：spec-update / 读取既有提案与实现作为修订基线
  - Spec Ref：spec-update / 偏差定位与三出口

- [x] 1.4 [代码] 回写段改为章节级：只改写回写清单命中的章节，顺序 proposal → specs → design → tasks 中命中者；写前内存快照，失败整体回滚；移除全量四制品改写口径与 `capability-comparison.md` [N5][N5G][N5GX][N6]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：正文含「只改写清单命中的章节」，不含 `capability-comparison.md`
  - Spec Ref：spec-update / 破坏性改动确认门
  - Spec Ref：spec-update / 原地改写与修订记录追加

- [x] 1.5 [代码] 修复段改为内联：复用 `renderApplyBranchAdmission()` 做分支准入、内联改码、内联编译（与 spec-apply 同一探测口径）+ 受影响测试；失败处置为「代码保留 + 制品快照回滚」；补回归测试规则（有行为变更则必补） [N6B][N7][N8][N8X]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：正文含 `git status --porcelain` 三出口、编译探测三条顺序、`MUST NOT 自动 git checkout`，不含 `Skill(iagent-spec-apply)` 委派动作
  - Spec Ref：spec-update / 改写失败回滚
  - Spec Ref：spec-update / 内联修复、验证与回归测试补齐
  - Spec Ref：spec-update / 分支隔离与验证后自动合并

- [x] 1.6 [代码] `revision.md` 条目字段扩充「回归证据」；自动合并段复用 `renderAutoMergeSection()`；回执段保留四字段并去掉 `capability-comparison.md` artifact [N9][N10][N10M][N11]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：正文 `artifact:` 行不再含 `capability-comparison.md`；含「回归证据」
  - Spec Ref：spec-update / 六步内联编排与结构化回执
  - Spec Ref：spec-update / 新增变更级制品的归档边界

- [x] 1.7 [代码] `UPDATE_PROTOCOL_FULL` 精简为「回写清单模板 + `revision.md` 条目模板（含回归证据）」；删除 `capability-comparison.md` 模板段；`references` 保留 `update-protocol.md` 与 `branch-isolation.md` [N5]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：`references/update-protocol.md` 生成物无「能力测试对比」段
  - Spec Ref：spec-update / 原地改写与修订记录追加

- [x] 1.8 [代码] `allowedTools` 去掉 `skillDelegation([...])`，补入内联执行所需的编译/测试命令条目（`Bash(pnpm:*)` / `Bash(npm:*)` / `Bash(tsc:*)` / `Bash(git:*)` 等，与 spec-apply 同集），保留 CodeGraph MCP/CLI 双写 [N7]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：白名单不含任何 `Skill(...)`；含 `Bash(git:*)` 与编译命令
  - Spec Ref：spec-update / spec-update 技能注册与形态

## 2. 依赖表与委派面清理

- [x] 2.1 [代码] 删除 `DEPS['spec-update']` 条目及相关注释 [N7]
  - 文件：`src/core/profiles.ts`
  - 验证：`resolveWorkflows(['spec-update']).injected` 为空
  - Spec Ref：spec-update / 零依赖与零委派面

- [x] 2.2 [代码] 删除 `CONDITIONAL_DELEGATIONS['spec-update']` 条目及相关注释 [N7]
  - 文件：`src/core/host-orchestration/render.ts`
  - 验证：`deriveOrchestrationDelegations` 结果不含 `spec-update`
  - Spec Ref：spec-update / 零依赖与零委派面

- [x] 2.3 [代码] 核对 `src/core/templates/prompt-gate.ts` 首注释中的技能名单与实际内联点一致 [N5G]
  - 文件：`src/core/templates/prompt-gate.ts`
  - 验证：注释名单含 `iagent_spec_update` 且与实际使用 `GATE_PROTOCOL_PREAMBLE` 的模板一致
  - Spec Ref：spec-update / 破坏性改动确认门

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/workflows/spec-update.ts` | 1.1 – 1.8 |
| `src/core/profiles.ts` | 2.1 |
| `src/core/host-orchestration/render.ts` | 2.2 |
| `src/core/templates/prompt-gate.ts` | 2.3 |
| `test/spec-update-skill.test.ts` | 3.1 – 3.12 |
| `test/allowed-tools.test.ts` / `test/host-orchestration.test.ts` / `test/branch-isolated-workflow.test.ts` / `test/skill-size-budget.test.ts` | 3.1 – 3.12 |
| `openspec/specs/**` / `README.md` / `docs/**` | 4.1 – 4.6 |

## 3. 测试契约重写（每个 Requirement 一条测试任务）

- [x] 3.1 [测试][单元][P0] 技能注册与形态：注册派生 / 三向排歧 description / 白名单零委派 / 主文件行数收紧 [N11]
  - 文件：`test/spec-update-skill.test.ts`、`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- spec-update-skill skill-size-budget`
  - Spec Ref：spec-update / spec-update 技能注册与形态
  - Scenario Ref：技能 ID 与指令保持向后兼容
  - Scenario Ref：白名单不再含委派条目
  - Scenario Ref：主文件行数收窄
  - Scenario Ref：新技能同步旧标识映射表
  - Scenario Ref：指令 id 派生为 spec-update
  - Scenario Ref：技能与指令成对注册
  - Scenario Ref：不进入默认集与阶段协议表
  - Scenario Ref：description 排歧区分相邻技能

- [x] 3.2 [测试][单元][P0] 前置校验与阻断出口：未完成阻断 / 不存在阻断 / 已归档阻断而非复制 / 全勾选放行 [N2][N2X]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / update 前置校验与实现未完成阻断
  - Scenario Ref：实现未完成时阻断
  - Scenario Ref：目标变更不存在时阻断
  - Scenario Ref：已归档变更阻断而非复制
  - Scenario Ref：任务全部勾选时放行

- [x] 3.3 [测试][单元][P0] 读取基线：读取而非复制 / 结论带证据 [N3]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 读取既有提案与实现作为修订基线
  - Scenario Ref：读取既有制品而非复制
  - Scenario Ref：读取结论带证据

- [x] 3.4 [测试][单元][P0] 偏差定位与三出口：定位成功直入方案 / 无结论三出口且不改制品 [N4][N4X]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 偏差定位与三出口
  - Scenario Ref：定位成功直接进入方案
  - Scenario Ref：无结论时三出口且不改制品

- [x] 3.5 [测试][单元][P0] 破坏性改动确认门：确认后按清单回写 / 拒绝不改制品 / 门类别仍 5 类 [N5G]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 破坏性改动确认门
  - Scenario Ref：呈现修订清单并确认后改写
  - Scenario Ref：用户拒绝时不改任何制品
  - Scenario Ref：确认门不新增门类别

- [x] 3.6 [测试][单元][P0] 增量回写与修订记录：只改命中章节 / 连续追加 / 回归证据行 [N6][N9]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`；模板正文含「| 回归证据 |」
  - Spec Ref：spec-update / 原地改写与修订记录追加
  - Scenario Ref：只改命中章节
  - Scenario Ref：连续多次 update 追加而非覆盖
  - Scenario Ref：原地改写既有制品并追加修订记录
  - Scenario Ref：不引入 JSON 制品

- [x] 3.7 [测试][单元][P0] 回写失败与修复失败处置：制品整体回滚 / 编译测试失败制品回滚代码保留 / 不自动回滚代码 [N8X]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 改写失败回滚
  - Scenario Ref：改写部分失败时回滚
  - Scenario Ref：回滚后停在更新提案阶段
  - Scenario Ref：编译或测试失败时制品回滚、代码保留
  - Scenario Ref：不自动回滚代码

- [x] 3.8 [测试][单元][P0] 内联修复与验证：内联修复与验证 / 行为变更补回归测试 / 不产出能力对比制品 [N7][N8]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 内联修复、验证与回归测试补齐
  - Scenario Ref：内联修复与验证
  - Scenario Ref：行为变更补回归测试
  - Scenario Ref：不产出能力对比制品

- [x] 3.9 [测试][单元][P1] 分支隔离：脏工作区不切换 / 验证 PASS 自动合并 / 合并冲突不 abort [N6B][N10][N10M]
  - 文件：`test/branch-isolated-workflow.test.ts`、`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- branch-isolated-workflow spec-update-skill`
  - Spec Ref：spec-update / 分支隔离与验证后自动合并
  - Scenario Ref：脏工作区不切换
  - Scenario Ref：验证 PASS 后自动合并
  - Scenario Ref：合并冲突不 abort

- [x] 3.10 [测试][单元][P0] 六步内联编排与回执：段序固定 / 全程无委派 / 回执四字段 [N11]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 六步内联编排与结构化回执
  - Scenario Ref：六步顺序固定
  - Scenario Ref：全程无技能委派
  - Scenario Ref：输出结构化回执

- [x] 3.11 [测试][单元][P1] 修订记录归档边界：不进 `SPEC_DRIVEN_SCHEMA` / 归档随目录移动 [N11]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 新增变更级制品的归档边界
  - Scenario Ref：新增制品不进入主 spec 合并范围
  - Scenario Ref：归档时随变更目录整体移动

- [x] 3.12 [测试][单元][P0] 依赖与委派面为空：`resolveWorkflows` 零注入 / 三表无键 / 派生委派集合不含 `spec-update` [N7]
  - 文件：`test/spec-update-skill.test.ts`、`test/allowed-tools.test.ts`、`test/host-orchestration.test.ts`
  - 验证：`pnpm test -- spec-update-skill allowed-tools host-orchestration`
  - Spec Ref：spec-update / 零依赖与零委派面
  - Scenario Ref：spec-update 不触发任何注入
  - Scenario Ref：委派面与依赖面同时为空

- [x] 3.13 [测试][单元][P0] 已移除 Requirement 的落地：归档阻断路径存在、`update-*` 既有目录按活动变更处理 [N2X]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 已归档变更的复活复制
  - Scenario Ref：spec-update / 已归档变更的复活复制 / 原复活复制路径不再存在
  - Scenario Ref：spec-update / 已归档变更的复活复制 / 既有 update-* 目录不受影响
  - Spec Ref：spec-update / 双轨根因定位与降级委派
  - Scenario Ref：spec-update / 双轨根因定位与降级委派 / 不再降级委派 debug
  - Spec Ref：spec-update / 四环节编排形态与结构化回执
  - Scenario Ref：spec-update / 四环节编排形态与结构化回执 / 四环节形态不再存在

- [x] 3.14 [测试][单元][P0] 已移除能力对比与委派：不产出 `capability-comparison.md`、不委派实现与验证技能 [N7]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- spec-update-skill`
  - Spec Ref：spec-update / 再实现优化与能力测试对比
  - Scenario Ref：spec-update / 再实现优化与能力测试对比 / 不再产出能力对比制品
  - Scenario Ref：spec-update / 再实现优化与能力测试对比 / 不再委派实现与验证技能
  - Spec Ref：spec-update / 依赖注入与随装补全
  - Scenario Ref：spec-update / 依赖注入与随装补全 / spec-update 不再注入任何技能

## 4. 主规格与用户文档

- [x] 4.1 [代码] 归档阶段执行 delta spec 合并：`iagent spec sync` 把本变更的 delta 合入 `openspec/specs/spec-update/spec.md` [N11]
  - 文件：`openspec/specs/spec-update/spec.md`
  - 验证：`iagent spec sync --change simplify-spec-update --dry-run` 预检通过
  - Spec Ref：spec-update / spec-update 技能注册与形态

- [x] 4.2 [使用说明] 改写 README 的 spec-update 章节（去掉能力对比与复活复制，补 BREAKING 说明） [N11]
  - 文件：`README.md`
  - 产出：`README.md`（就地改写，非 attachments）
  - 验证：`pnpm test -- doc-anchors` 锚点校验通过
  - Spec Ref：spec-update / 六步内联编排与结构化回执

- [x] 4.3 [使用说明] 改写 `docs/skills-manual.md` 的技能表两行（类型计数与 update 行） [N11]
  - 文件：`docs/skills-manual.md`
  - 产出：`docs/skills-manual.md`
  - 验证：文中不再出现 `capability-comparison.md`
  - Spec Ref：spec-update / 六步内联编排与结构化回执

- [x] 4.4 [使用说明] 改写 `docs/getting-started.md` 的类型表说明行 [N11]
  - 文件：`docs/getting-started.md`
  - 产出：`docs/getting-started.md`
  - 验证：说明行不再描述能力对比
  - Spec Ref：spec-update / 六步内联编排与结构化回执

- [x] 4.5 [使用说明] 追加 `openspec/specs/spec-update/explorations.md` 变更历史行，并调整 `openspec/specs/branch-isolated-workflow/spec.md` 的 update 步骤措辞 [N11]
  - 文件：`openspec/specs/spec-update/explorations.md`、`openspec/specs/branch-isolated-workflow/spec.md`
  - 产出：上述两文件（就地改写）
  - 验证：历史行追加不复写旧行；分支规格的 update 场景仍成立
  - Spec Ref：spec-update / 六步内联编排与结构化回执

- [x] 4.6 [代码] 版本递增：`node bin/iagent.js version bump --level major`，CHANGELOG 归档 `[Unreleased]` 为 `[5.0.0]` 并补 BREAKING 段 [N11]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version`
  - Spec Ref：spec-update / spec-update 技能注册与形态
