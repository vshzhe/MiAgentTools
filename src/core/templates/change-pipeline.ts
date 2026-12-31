/**
 * 变更流水线的共享编排正文。
 *
 * 引导与自动是同一阶段图上的两种策略：差异只有“同意门是否停顿/预授权”，
 * 质量门、安全门、阶段所有者与产物都不变。阶段细节留在各自技能中，这里只
 * 负责选择阶段、等待门与校验移交。
 */

import { renderGateWhitelistSection, GATE_PROTOCOL_PREAMBLE } from './prompt-gate.js';
import { renderRunProtocol } from './run-record-protocol.js';
import { VERIFY_THRESHOLD } from './verify-checklist.js';

export type ChangePipelineProfile = 'guided' | 'auto';

export function renderChangePipeline(profile: ChangePipelineProfile): string {
    const workflowId = profile === 'guided' ? 'workflow' : 'auto-workflow';
    const policy =
        profile === 'guided'
            ? '**引导策略**：阶段之间在需要用户同意的门处停顿；质量门失败就修复或停止，不能用同意替代。'
            : '**自动策略**：除不可预授权的同意门与安全门外自动推进；质量门、需求歧义与归档确认不被“自动”豁免。';

    return `**适用项目护栏（impl 域蒸馏，见 .iagent/rules/coding-rules.md）。** 未定义项标 **[待确认]**，禁止猜测。

从探索到归档的同一阶段图；本入口使用 \`${profile}\` 策略。${policy}

**Input**: \`/iagent:${workflowId}\` 后可跟主题描述；缺失时由入口交互收集。已明确变更名时直接传入。

## 运行约束

- **执行方式与增量复验**：分级执行，Phase 2 提案 / Phase 3 验证 / Phase 4 实现 / Phase 5 归档均由主 agent 内联（\`executionMode=inline\`、\`independence=self\` 记 WARN），只有 \`spec-bulk-archive\` 内部并行单元保留子代理。禁止新开验证代理，禁止 resume 充当复验（\`contextReplay=true\` 记 WARN）；FAIL 在同上下文按 \`fixDiff\` 只重跑受影响清单项（≤3），复验传 \`fixDiff\` 与上轮 \`reportPath\`，禁止以 resume 充当复验。其余阶段 MUST NOT 派发子代理；仅在条件满足时按单元派发，回执是中间状态。
- **worktree 约定**：Phase 2 提案开始时由 \`iagent_spec_propose\` 运行 \`iagent git worktree --create <change> --branch iagent/<change> --json\` 创建 \`.worktrees/<change>\` 并把 \`worktreePath\` 写入分支状态，同时用 \`iagent spec run attach-branch --run <id> --branch <b> --base <base> --worktree <path> --mode worktree\` 登记到运行记录；Phase 4 实现与 Phase 5 归档执行 worktree 复用同一路径，不得重建，后续读写都在其中。无 Git / 创建失败降级 \`branchMode=none\` + WARN，在主工作区照常。归档按协议合并或移除。
- **上下文**：阶段只传路径与结构化字段（Stage Envelope），不内联制品正文或 SKILL 全文；handoff 包 \`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\` 沿用六节 +「## 制品清单」+「## 硬约束」结构，按清单增量读取，MUST NOT 另立包格式。run 记录是状态源，handoff 包是阅读视图；「## 阶段结论」5 列由有 Write 权限的 apply / archive 只追加（phase / status / artifact / nextAllowed / tokens，tokens 不可得填 —，MUST NOT 编造）。
- **探索到提案**：\`exploration.md\` 是唯一过桥载体，Envelope 携带 \`explorationFile\` 并传 \`exploration-file\`；\`flowBaselineConfirmed\` 与 \`paperTrailStatus\` 原样透传，缺失时 MUST NOT 静默补默认值。父级复核纸迹自证，MUST NOT 静默采信子级自证；纸迹校验在流程最终确认门之内，不新增唯一停点之外的用户停顿。探索回执的项目技能基线与覆盖缺口（missing / legacy）继续可见，并在后续阶段回执核对；\`exploration.md\` 的 \`## 功能实现细节\` 段原样透传，缺失时记 WARN 按「无」处理。
- **影响分析（Phase 2.0）**：提案开始时用一次广查询（\`codegraph_explore\`，不可用时降级 Grep）按五维归集，MUST NOT 为每个维度单独发起查询；结论写入 proposal 的 \`### Impact Analysis\`，不另建发散段；任务后按 CodeGraph 任务后状态归还协议运行 \`iagent codegraph cleanup --json\`。
- **就绪门**：提案后必须运行 \`iagent spec validate --change "<name>" --ready\`，读取 \`readiness\` 的 \`readiness.status\`，为 pass 才进验证；缺字段时 MUST NOT 默认视为通过。失败就地修复（≤3）。项目侧协议 \`.iagent/rules/spec.md\` 由阶段按需加载。
- **验证与证据**：提案验证与实现验证各执行**一次**验证（检测到技术栈时直接执行技术栈专项校验，不再询问），合并 D1-D10 与 B1-B7 清单（统一阈值 ${VERIFY_THRESHOLD}%，由技能单一源提供），不派生两个验证子代理；每条结论带 \`文件:行\` 或章节锚点，报告落盘 \`verify-report.md\`。无证据的结论 MUST NOT 计入通过；FAIL 同上下文按 fixDiff 只重跑受影响清单项（≤3），禁止新开验证代理，禁止 resume 充当复验。
- **测试与审查**：编译 / 测试 / 一致性证据落盘相应 report（父流程 MUST NOT 自行执行编译或测试，也不扩权限）；实现后调用 \`iagent_review\`（stage=code，\`independence=self\` 记 WARN；不可用时 strict 阻断并报告，不得静默跳过），report 写 \`review-report.md\`，汇总行 \`**summary**: status=pass|not-applicable|fail\`（status 为首值）；无代码改动记 not-applicable，P0/P1 阻断归档，P2 记录。测试需要生成时调用 \`iagent_test\`。
- **归档证据**：读取 \`.openspec-tmp/pipeline-<change-name>/compile-report.md\`、\`.openspec-tmp/pipeline-<change-name>/test-report.md\`、\`.openspec-tmp/pipeline-<change-name>/conformance-report.md\`、\`.openspec-tmp/pipeline-<change-name>/review-report.md\` 的 \`**summary**:\` 行；编译与测试 \`pass|not-applicable|disabled\` 放行（后两者记 WARN，必须说明未执行编译检查，MUST NOT 表述为「编译检查通过」），一致性 \`pass\`、review \`pass|not-applicable\` 放行；任一 fail、缺失或无法解析都阻断归档，不得因文件存在就放行。

${GATE_PROTOCOL_PREAMBLE}

${renderGateWhitelistSection()}

${renderRunProtocol()}

**策略语义（阶段调用不再携带跳过门参数）**
- 质量门（就绪检查、验证清单、编译 / 测试 / 一致性）始终执行，失败后修复，或由用户显式豁免并记录理由；策略不能自动通过。
- 同意门在引导策略下逐次确认；自动策略只预授权明确的例行同意项（当前为设计确认）。用户仍可在自动运行前撤回。
- 安全门（归档确认、推送、删除 / 覆盖 / 合并到主分支）始终逐次确认，自动策略不能预授权。
- 需求仍有阻塞歧义时自动流程同样停下，这不是可以预授权的同意项。

## 阶段图

阶段所有者：探索 \`iagent_spec_explore\` → 提案 \`iagent_spec_propose\` → 验证（提案）\`iagent_spec_verify_proposal\` / \`iagent_proposal_review\` → 实现 \`iagent_spec_apply\` → 归档 \`iagent_spec_archive\`。每个阶段只执行自己的协议，编排器不重述其步骤或检查清单。变更制品为 Markdown-first：proposal / design / specs / tasks 是唯一可编辑真源，不生成 JSON 镜像。

1. **建立运行**：变更名已明确时运行 \`iagent spec run start --workflow ${workflowId} --change <name> --profile ${profile}\`；尚未确定时用 \`--run <id>\` 建立，探索产出变更名后执行 \`iagent spec run set-change --run <id> --name <change>\`。同一变更只保留一条活跃运行。
2. **探索**：\`run enter --stage explore\` 后调用探索技能（\`mode=delegated\`、\`run=<id>\`）。探索负责把阻塞疑问变成决定、未知项与已确认范围；退出前执行 \`run complete --stage explore --status passed\`。流程基准确认门按运行记录处理：先 \`run show\`，用户确认后 \`run approve --stage explore --gate flow-final-confirmation\`。
3. **提案**：\`run enter --stage propose\` 后调用提案技能（\`exploration-file=<path>\`、\`run=<id>\`），由该技能及其 CLI 校验产物与就绪门；就绪门失败退回本阶段修复，不进入验证。handoff 包产出后用 \`iagent spec run attach-handoff --run <id> --path <path>\` 登记路径与指纹；通过后 \`run complete --stage propose --status passed\`。
4. **验证（提案）**：\`run enter --stage verify\` 后在同一主上下文调用提案验证与完整性复查，合并成一份报告；固定清单（D1-D10 + B1-B7）由技能单一源提供，编排器不重写。任一未通过按 fixDiff 修复后重跑（≤3）；仍失败停止并报告证据缺口，FAIL 不进入实现。通过后 \`run complete --stage verify --status passed\`。
5. **实现**：${profile === 'guided'
        ? '先呈现实现桥确认（方案摘要、验证结论、测试与一致性门预告），取得明确同意后运行 \`iagent spec run approve --run <id> --stage apply --gate implementation-bridge\` 与 \`iagent spec run approve --run <id> --stage apply --gate design-confirmation\`，再 \`iagent spec run enter --run <id> --stage apply\`。'
        : '\`run enter --stage apply\` 后自动进入；设计确认由自动策略在阶段内 \`gate-check\` 时留下审批，不再要求第二次同意。'}调用实现技能（\`run=<id>\`）。实现期间负责改动与测试证据；完成后先经实现验证（\`iagent_spec_verify\`）与实现后审查（\`iagent_review\`），失败按既有预算回到实现，不通过则 \`run complete --stage apply --status failed\` 并停止。全部通过后 \`run complete --stage apply --status passed\`。
6. **归档**：归档确认门是安全门（⛔ GATE，门白名单类别 archive-confirmation）。先展示实现摘要、三类证据（编译 / 测试 / 一致性）、测试结果与 review 结论；确认功能完成后进行审批，不再追加其它停点；拒绝则返回实现阶段（不归档）；含糊回复按拒绝处理，中断保持暂停、resume 时重新呈现本门。MUST NOT 提供「跳过归档」选项。取得用户明确确认后运行 \`iagent spec run approve --run <id> --stage archive --gate archive-confirmation\` 与 \`iagent spec run enter --run <id> --stage archive\`，再调用归档技能（\`run=<id>\`）。归档失败停止并报告；成功后 \`run complete --stage archive --status passed\`，运行自动结束。

**阶段间移交**：只传路径、运行 id 与结构化字段（Stage Envelope）。handoff 包是从运行记录与制品渲染的阅读视图；门、审批、阶段状态以 \`run show\` 为准。探索文件是探索到提案的唯一载体；不要用对话摘要替换制品。

**失败与停顿**：非门阶段直接推进，不停顿、不宣告、不向用户提问；阶段之间不追加“是否调用技能”的确认。任何阶段返回 \`failed\` / \`blocked\` 时停止推进并展示原因；不要自行跳过阶段、改写门或把断言说成已核对的事实。需要用户决定时一次只呈现当前阻塞项与选项，不重复确认已经记录的决定。

**收尾**：归档完成后展示变更完成摘要与归档路径；清理临时工作区时不要删除运行记录本身。`;
}
