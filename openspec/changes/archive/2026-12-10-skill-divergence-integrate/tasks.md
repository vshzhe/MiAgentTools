# Tasks: skill-divergence-integrate

## 1. 单一源改造：发散能力改为影响面推理镜头

- [x] 1.1 [代码] 改造 `divergence.ts` [N1][N2]：删除 `DIVERGENCE_SECTION` / `DIVERGENCE_HANDOFF_ANCHOR` / `renderDivergenceSection`；保留 `DIVERGENCE_DIMENSIONS` / `DIVERGENCE_LABELS` 并改为「推理维度」语义；新增 `renderImpactLensSection()` 渲染镜头指引；重写 `DIVERGENCE_ANALYSIS_FULL` 为镜头协议（五维嵌入 grill L4/L5、结论落点、证据要求）
  - 文件：`src/core/templates/divergence.ts`
  - 验证：文件内不再出现 `DIVERGENCE_SECTION`；常量与注释反映「镜头」语义
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：五维作为推理镜头

- [x] 1.2 [测试][单元][P0] 断言五维定义与推理镜头渲染：`DIVERGENCE_LABELS` 顺序固定；`renderImpactLensSection()` 含五维与三个落点容器；不再渲染独立段标题
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：测试通过
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：五维作为推理镜头

- [x] 1.3 [测试][单元][P1] 断言「结论无内容时不必留痕」：五维无占位维度时判定仍 pass（即判定不再要求五维齐备）
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：构造仅含直接影响条目的 proposal，判定 pass
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：结论无内容时不必留痕

- [x] 1.3.1 [测试][单元][P1] 断言五维齐备：五维推理各有带证据结论或确认无影响时，结论全部落入既有容器且判定 pass
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：构造五维齐备的 proposal，判定 pass
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：五维齐备

- [x] 1.3.2 [测试][单元][P1] 断言维度留空即视为缺失：某维度推理未完成时不得以占位条目通过，需补齐后继续
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：断言占位条目不被视为有效承接
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：维度留空即视为缺失

- [x] 1.3.3 [测试][单元][P1] 断言无发散内容时显式声明：确无间接 / 契约 / 同类 / 非功能影响时记录「无影响」且判定不 fail
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：构造仅直接影响条目的 proposal，判定 pass
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：无发散内容时显式声明

- [x] 1.4 [测试][单元][P1] 断言存量旧段静默忽略：`exploration.md` 含 `## 需求发散` 段时判定不产生任何诊断
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：`diagnostics` 与 `legacyWarnings` 均无发散相关条目
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：存量独立段静默忽略

- [x] 1.5 [代码] 改造 `divergence-check.ts` [N2]：删除 `extractDivergenceSection` / `hasDimensionContent`；`findDivergenceGaps` 改名为 `findImpactHandoffGaps(proposal)`，判定 `proposal ## Impact` 下 `### Impact Analysis` 有非占位符号条目或 `### 直接影响的文件` 有条目
  - 文件：`src/core/spec/validation/divergence-check.ts`
  - 验证：函数签名接收 `ParsedProposal | undefined`；不读取 `explorationRaw`
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：新变更缺影响承接判 fail

- [x] 1.6 [代码] 改造 `readiness.ts` [N3]：`checkDivergence` 改为调用 `findImpactHandoffGaps`，`label='影响承接'`，`id='divergence'` 不变；诊断 code 改为 `impact-handoff-missing`（存量 `impact-handoff-missing-legacy`）；不再传入 `explorationRaw`
  - 文件：`src/core/spec/validation/readiness.ts`
  - 验证：`checks` 仍为 5 项且 id 顺序不变
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：判定 id 保持稳定

- [x] 1.6.1 [测试][单元][P1] 断言 `ReadinessCheck.id` 联合类型仍含 `'divergence'`，且 `buildReadiness` 输出的 checks id 列表与改造前一致
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：类型与运行时断言均通过
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：判定 id 保持稳定

- [x] 1.7 [测试][单元][P0] 判定语义用例：新变更缺承接 fail（`impact-handoff-missing`）／存量变更 skipped（`-legacy`）／有承接 pass
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：三种分支断言通过
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：新变更缺影响承接判 fail

- [x] 1.8 [测试][单元][P1] 存量缺承接不阻断：`created` 早于生效日期时 `status='skipped'` 且 `valid` 不受影响
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：断言 skipped 与 legacyWarnings
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：存量变更缺承接不阻断

- [x] 1.8.1 [测试][单元][P1] 断言新变更缺承接判 fail：`created` 晚于生效日期且无承接时判定 fail 且诊断 code 为 `impact-handoff-missing`
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：断言 fail 与诊断 code
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：新变更缺发散段判 fail

- [x] 1.8.2 [测试][单元][P1] 断言存量缺承接不阻断（旧场景名保留）：存量变更缺承接时判定 skipped 并记 `impact-handoff-missing-legacy`
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：断言 skipped 与 legacy WARN code
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：存量变更缺发散段不阻断

- [x] 1.8.3 [测试][单元][P1] 断言五维齐备判 pass（旧场景名保留）：proposal Impact 下有非占位承接条目时判定 pass
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：断言 pass
  - Spec Ref：divergence-analysis / 就绪门第 5 判定 divergence
  - Scenario Ref：五维齐备判 pass

- [x] 1.9 [测试][单元][P1] 判定不含语义判定：同一输入重复调用 `buildReadiness` 结果一致（纯函数）；实现不调用模型
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：两次调用 `checks` 深相等
  - Spec Ref：divergence-analysis / 发散段的验证维度边界
  - Scenario Ref：就绪门不含语义判定

- [x] 1.10 [代码] 更新 `PROPOSAL_TEMPLATE` [N4]：删除 `### 需求发散承接` 小节与注释；`### Impact Analysis` 与 `### 直接影响的文件` 保留并补充「影响承接证据源」说明
  - 文件：`src/core/spec/templates/index.ts`
  - 验证：模板字符串不含「需求发散承接」
  - Spec Ref：divergence-analysis / 发散结论的消费承接
  - Scenario Ref：propose 产出影响承接

- [x] 1.11 [测试][单元][P0] 断言模板与技能正文不再产出旧承接表，且 `### Impact Analysis` 存在
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：`PROPOSAL_TEMPLATE` 与 propose 正文均不含「需求发散承接」
  - Spec Ref：divergence-analysis / 发散结论的消费承接
  - Scenario Ref：propose 产出影响承接

- [x] 1.11.1 [测试][单元][P1] 断言承接表位置约束：承接内容位于 `### Impact Analysis` 或 `### 直接影响的文件`，MUST NOT 为 `### 需求发散承接`
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：divergence-analysis / 发散结论的消费承接
  - Scenario Ref：propose 产出承接表

- [x] 1.12 [代码] 更新 `verify-checklist.ts` [N6] 压缩自检项：由「需求发散承接」改为「影响承接」
  - 文件：`src/core/templates/verify-checklist.ts`
  - 验证：`PROPOSE_SELF_CHECK_ITEMS` 含「影响承接」，不含「需求发散承接」
  - Spec Ref：skill-prompt-simplification / 跨模板重复表述的收敛
  - Scenario Ref：重复副本被识别并收敛

- [x] 1.13 [测试][单元][P1] 调整 `fence-awareness.test.ts`：移除 `extractDivergenceSection` 段定位用例，保留围栏状态机其余用例
  - 文件：`test/fence-awareness.test.ts`
  - 验证：文件测试通过且不再 import 已删函数
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：存量独立段静默忽略

## 2. 就绪门与 CLI 契约

- [x] 2.1 [测试][单元][P0] 就绪门五判定组合：全部通过时 5 项均 pass；覆盖不足时逐条定位；能力声明与 specs 目录不一致时报对应诊断
  - 文件：`test/spec-readiness-gate.test.ts`
  - 验证：三个用例断言通过
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：全部判定通过

- [x] 2.2 [测试][单元][P0] 覆盖不足逐条定位：缺失 `[测试]` 任务时诊断给出 `<capability> / <Requirement> / <Scenario>` 与 `filePath:line`
  - 文件：`test/spec-readiness-gate.test.ts`
  - 验证：断言诊断 code 与定位字段
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：覆盖不足时逐条定位

- [x] 2.3 [测试][单元][P1] 能力声明与目录不一致：`capability-without-spec` 与 `spec-without-capability` 双向诊断
  - 文件：`test/spec-readiness-gate.test.ts`
  - 验证：断言两条诊断
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：能力声明与 specs 目录不一致

- [x] 2.4 [测试][功能][P0] CLI 冒烟：临时变更 `validate --ready` 输出第 5 判定 `label='影响承接'`、`id='divergence'`；缺承接时 fail 且诊断 code 为 `impact-handoff-missing`
  - 文件：`test/spec-cli-p2.test.ts`
  - 验证：断言 checks 项与诊断 code
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：缺少影响承接判 fail

- [x] 2.4.1 [测试][单元][P1] 断言 `--ready` 与 `--partial` 互斥：同时传入时报参数冲突诊断并返回非零
  - 文件：`test/spec-readiness-gate.test.ts`
  - 验证：断言 `conflicting-validate-modes` 与退出码
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：与 partial 模式互斥

- [x] 2.4.2 [测试][单元][P0] 断言第五判定「影响承接」需求：`checks` 含 5 项且第 5 项 `id='divergence'` / `label='影响承接'`
  - 文件：`test/spec-readiness-gate.test.ts`
  - 验证：断言 id 与 label
  - Spec Ref：spec-readiness-gate / 就绪门第五判定（影响承接）
  - Scenario Ref：checks 数组含五项

- [x] 2.4.3 [测试][功能][P0] 断言 CLI `--ready` 输出列出「影响承接」的 pass / fail / skipped 状态
  - 文件：`test/spec-cli-p2.test.ts`
  - 验证：断言输出文案含「影响承接」
  - Spec Ref：spec-readiness-gate / 就绪门第五判定（影响承接）
  - Scenario Ref：CLI --ready 输出含新判定

- [x] 2.5 [测试][单元][P1] 判定 id 与项数稳定：`checks.map(id)` 恒为 `structure / coverage / anchors / capabilities / divergence`
  - 文件：`test/markdown-spec-cli.test.ts`
  - 验证：断言 id 列表
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：判定 id 与项数保持稳定

- [x] 2.6 [代码] 五判定文案同步：`status.ts`、`project-config.ts`、`commands/spec.ts` 中「需求发散」改为「影响承接」
  - 文件：`src/core/spec/status.ts`、`src/core/project-config.ts`、`src/commands/spec.ts`
  - 验证：生产代码不含「需求发散」
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：缺少影响承接判 fail

## 3. 核心链路技能正文改造

- [x] 3.1 [代码] `spec-explore.ts` [N5]：删除 1.5.6 节；主文件「## 需求发散」段替换为「## 影响面推理镜头」指针段；references 中 `divergence-analysis.md` 内容随 `DIVERGENCE_ANALYSIS_FULL` 更新；`allowedTools` 不变
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：正文不含「1.5.6」与「## 需求发散」段标题；主文件行数下降
  - Spec Ref：spec-workflow-skills / 探索阶段影响面推理镜头嵌入
  - Scenario Ref：影响面推理不产独立段

- [x] 3.2 [测试][单元][P0] 断言探索正文：不含 1.5.6 与独立发散段；含五维推理镜头指针与三个落点容器
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：spec-workflow-skills / 探索阶段影响面推理镜头嵌入
  - Scenario Ref：影响面推理不产独立段

- [x] 3.3 [测试][单元][P1] 断言探索「合并呈现不新增停点」：正文含与流程门同轮呈现的表述，且门预算仍为探索阶段 1 个流程级门
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：断言「不新增用户停顿」与门预算句
  - Spec Ref：spec-workflow-skills / 探索阶段影响面推理镜头嵌入
  - Scenario Ref：合并呈现不新增停点

- [x] 3.4 [代码] `spec-propose.ts` [N5]：删除五维复述与「需求发散承接」段，改为影响承接规则（写入 `### Impact Analysis` / `### 直接影响的文件`）
  - 文件：`src/core/templates/workflows/spec-propose.ts`
  - 验证：正文不含「需求发散承接」
  - Spec Ref：spec-workflow-skills / 提案阶段影响承接产出
  - Scenario Ref：影响承接写入 Impact

- [x] 3.5 [测试][单元][P0] 断言提案正文：含影响承接规则、不含旧承接表；旧承接小节存在时视为普通小节
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：spec-workflow-skills / 提案阶段影响承接产出
  - Scenario Ref：影响承接写入 Impact

- [x] 3.6 [测试][单元][P1] 断言旧承接小节不阻断：存量 proposal 含 `### 需求发散承接` 时判定不产生诊断
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：判定 pass 且无诊断
  - Spec Ref：spec-workflow-skills / 提案阶段影响承接产出
  - Scenario Ref：旧承接小节不阻断

- [x] 3.7 [代码] `workflow.ts` [N5]：Phase 2.0「影响分析执行（五维扩面）」改为引用单一源镜头定义，删除五维内联枚举；保留一次广查询约束
  - 文件：`src/core/templates/workflows/workflow.ts`
  - 验证：正文仍含「一次广查询」与「MUST NOT 为每个维度单独发起查询」
  - Spec Ref：workflow-suite-skills / 编排阶段影响面推理与承接
  - Scenario Ref：Phase 2.0 一次广查询分维归集

- [x] 3.8 [代码] `auto-workflow.ts` [N5]：同步 Phase 2.0 表述与 `### 需求发散承接` 引用
  - 文件：`src/core/templates/workflows/auto-workflow.ts`
  - 验证：正文不含「需求发散承接」；一次广查询约束保留
  - Spec Ref：workflow-suite-skills / 编排阶段影响面推理与承接
  - Scenario Ref：Phase 2.0 一次广查询分维归集

- [x] 3.9 [测试][单元][P0] 断言 workflow / auto-workflow 正文：含一次广查询约束、不含旧承接表与独立发散段
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：两技能字符串断言通过
  - Spec Ref：workflow-suite-skills / 编排阶段影响面推理与承接
  - Scenario Ref：Phase 2.0 一次广查询分维归集

- [x] 3.9.1 [测试][单元][P1] 断言消费承接中的一次广查询约束：`iagent_workflow` / `iagent_auto_workflow` 正文含「MUST NOT 为每个维度单独发起查询」与 Grep 降级 WARN 口径
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：divergence-analysis / 发散结论的消费承接
  - Scenario Ref：Phase 2.0 一次广查询

- [x] 3.10 [代码] `debug.ts` [N6]：分级信号 (d) 证据源改为 proposal `### Impact Analysis` 与 `### 直接影响的文件`
  - 文件：`src/core/templates/workflows/debug.ts`
  - 验证：正文不含「### 需求发散承接」与「## 需求发散」段引用
  - Spec Ref：workflow-suite-skills / 编排阶段影响面推理与承接
  - Scenario Ref：debug 需求面扩展信号证据源

- [x] 3.11 [测试][单元][P1] 断言 debug 信号 (d) 保留「需求面扩展」且证据源指向 Impact Analysis
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：workflow-suite-skills / 编排阶段影响面推理与承接
  - Scenario Ref：debug 需求面扩展信号证据源

- [x] 3.11.1 [测试][单元][P1] 断言 debug 消费承接：正文含「需求面扩展」且对照证据为 `### Impact Analysis`，不含旧承接表或旧发散段引用
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：divergence-analysis / 发散结论的消费承接
  - Scenario Ref：debug 需求面扩展信号

- [x] 3.12 [代码] `spec-verify-proposal.ts` [N6]：影响面判定证据源由「发散承接表」改为 `### Impact Analysis`
  - 文件：`src/core/templates/workflows/spec-verify-proposal.ts`
  - 验证：正文不含「需求发散承接」；影响面三制品判定表述保留
  - Spec Ref：divergence-analysis / 发散结论的消费承接
  - Scenario Ref：propose 产出影响承接

## 4. 提示词简化（去重与合并同类门）

- [x] 4.1 [代码] 收敛重复表述 [N8]：核对四份核心技能正文的门白名单 / 纸迹校验 / 续跑契约 / D1-D10 证据契约，确保主文件以指针或插值引用单一源，不重复成段
  - 文件：`src/core/templates/workflows/spec-explore.ts`、`spec-propose.ts`、`workflow.ts`、`auto-workflow.ts`
  - 验证：同一硬约束不在主文件与 references 中重复成段
  - Spec Ref：skill-prompt-simplification / 跨模板重复表述的收敛
  - Scenario Ref：重复副本被识别并收敛

- [x] 4.1.1 [测试][单元][P1] 断言重复副本已收敛：四份主文件不含被 references 覆盖的成段副本（门白名单正文、纸迹三项、D1-D10 清单全文），且各自保留单一源引用
  - 文件：`test/template-consistency.test.ts`
  - 验证：按禁用片段断言通过
  - Spec Ref：skill-prompt-simplification / 跨模板重复表述的收敛
  - Scenario Ref：重复副本被识别并收敛

- [x] 4.2 [测试][单元][P0] 断言单一源引用：门白名单 / 验证清单 / 五维镜头均由插值或指针承载，MUST NOT 逐模板复制正文
  - 文件：`test/template-consistency.test.ts`
  - 验证：断言各模板含单一源引用标记
  - Spec Ref：skill-prompt-simplification / 跨模板重复表述的收敛
  - Scenario Ref：新增同类规则时只改一处

- [x] 4.3 [测试][单元][P0] 断言简化未放松约束：四份技能正文门白名单 5 类仍齐备、`destructive-change` 不可跳过、D1-D10 / B1-B7 / 90% 阈值表述仍在
  - 文件：`test/verify-review-checkpoints.test.ts`
  - 验证：断言门类别 id 全部出现
  - Spec Ref：skill-prompt-simplification / 简化不得放松的约束清单
  - Scenario Ref：简化后约束等价

- [x] 4.4 [测试][单元][P1] 断言门结构不变：四份技能的门数量、出口与停点语义与简化前一致
  - 文件：`test/workflow-suite-skills` 相关测试（`test/stage-continuation.test.ts`）
  - 验证：断言门 id 集合与出口数
  - Spec Ref：skill-prompt-simplification / 简化不得放松的约束清单
  - Scenario Ref：门结构不变

- [x] 4.5 [测试][单元][P0] 体积验收：四份核心技能主文件行数与字符数均低于基线（基线：explore 179 行 / 18428 字符；propose 397 / 38012；workflow 401 / 39209；auto-workflow 311 / 34518）
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：新增基线对比断言通过
  - Spec Ref：skill-prompt-simplification / 技能体积验收口径
  - Scenario Ref：体积下降且预算不破

## 5. 文档与项目规则同步

- [x] 5.1 [使用说明] `AGENTS.md` [N7] 10.6 条改写：判定名称、落点形态与「推理镜头」定位；保持单一源引用
  - 文件：`AGENTS.md`
  - 产出：`AGENTS.md` 10.6 段更新
  - Spec Ref：divergence-analysis / 需求发散五维
  - Scenario Ref：五维作为推理镜头

- [x] 5.2 [使用说明] `.iagent/rules/spec.md` [N7] 第 10 行就绪门五判定文案改为「影响承接」
  - 文件：`.iagent/rules/spec.md`
  - 产出：规则行更新
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：缺少影响承接判 fail

- [x] 5.3 [使用说明] `docs/agent-contract.md` [N7] 第 105 / 142 行诊断与判定说明同步
  - 文件：`docs/agent-contract.md`
  - 产出：契约文档更新
  - Spec Ref：spec-readiness-gate / 确定性就绪门
  - Scenario Ref：判定 id 与项数保持稳定

- [x] 5.4 [代码] `pnpm build && pnpm generate:skills` [N9] 重新生成 `skills/` 快照
  - 文件：`skills/**`
  - 验证：`test/skills-parity.test.ts` 通过
  - Spec Ref：skill-prompt-simplification / 技能体积验收口径
  - Scenario Ref：快照与生成一致

- [x] 5.5 [测试][功能][P0] 快照与生成一致：`generate:skills` 后 `skills/` 与模板生成结果逐文件一致
  - 文件：`test/skills-parity.test.ts`
  - 验证：测试通过
  - Spec Ref：skill-prompt-simplification / 技能体积验收口径
  - Scenario Ref：快照与生成一致

- [x] 5.6 [测试][功能][P0] 存量旧段不阻断编排：含旧 `## 需求发散` 段的探索文件驱动 workflow Phase 2.0 时不产生 WARN 或阻塞
  - 文件：`test/workflow-implementation-chain.test.ts`
  - 验证：断言无发散相关 WARN
  - Spec Ref：workflow-suite-skills / 编排阶段影响面推理与承接
  - Scenario Ref：旧发散段不阻断编排

- [x] 5.7 [测试][单元][P1] 修改流程图后重新评估：探索正文含「重新评估受影响维度」表述且落点仍为既有容器
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：divergence-analysis / 发散产出的时机与呈现
  - Scenario Ref：修改流程图后重新评估

- [x] 5.8 [测试][单元][P1] 合并呈现不新增停点（发散侧）：正文含「与流程门同轮呈现 / 不新增用户停顿」
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：divergence-analysis / 发散产出的时机与呈现
  - Scenario Ref：合并呈现不新增停点

- [x] 5.9 [测试][单元][P1] 存量独立段静默忽略（探索侧）：存量探索文件含旧段时探索技能正文声明忽略且不报错
  - 文件：`test/divergence-analysis.test.ts`
  - 验证：字符串断言通过
  - Spec Ref：spec-workflow-skills / 探索阶段影响面推理镜头嵌入
  - Scenario Ref：存量独立段静默忽略

## 6. 收尾验证

- [x] 6.1 [测试][功能][P0] 全量 `pnpm test` [N9] 通过，`pnpm lint` 通过
  - 文件：`test/**`
  - 验证：命令退出码 0
  - Spec Ref：skill-prompt-simplification / 技能体积验收口径
  - Scenario Ref：体积下降且预算不破

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/divergence.ts` | 1.1、1.2、1.3 |
| `src/core/spec/validation/divergence-check.ts` | 1.5、1.7、1.9 |
| `src/core/spec/validation/readiness.ts` | 1.6、1.7、1.8 |
| `src/core/spec/templates/index.ts` | 1.10、1.11 |
| `src/core/templates/verify-checklist.ts` | 1.12 |
| `src/core/spec/status.ts` / `project-config.ts` / `commands/spec.ts` | 2.6 |
| `src/core/templates/workflows/spec-explore.ts` | 3.1、3.2、3.3、5.7、5.8、5.9 |
| `src/core/templates/workflows/spec-propose.ts` | 3.4、3.5、3.6 |
| `src/core/templates/workflows/workflow.ts` | 3.7、3.9 |
| `src/core/templates/workflows/auto-workflow.ts` | 3.8、3.9 |
| `src/core/templates/workflows/debug.ts` | 3.10、3.11 |
| `src/core/templates/workflows/spec-verify-proposal.ts` | 3.12 |
| `test/divergence-analysis.test.ts` | 1.2–1.4、1.7–1.9、1.11、3.2、3.3、3.5、3.6、3.9、3.11、5.7–5.9 |
| `test/spec-readiness-gate.test.ts` / `test/markdown-spec-cli.test.ts` / `test/spec-cli-p2.test.ts` | 2.1–2.5 |
| `AGENTS.md` / `.iagent/rules/spec.md` / `docs/agent-contract.md` | 5.1–5.3 |
| `skills/` 快照 | 5.4、5.5 |
