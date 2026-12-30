/**
 * 提示词校验门文本唯一源。
 *
 * 5 个工作流技能（iagent_spec_explore / iagent_workflow / iagent_debug /
 * iagent_migration / iagent_spec_update）
 * 在探索动作之前统一执行本门：按维度自检用户输入清晰度，清晰则零打扰直通，
 * 不明确则先做提示词优化并阻塞等待用户确认，确认后的「提示词基线」成为
 * 下游唯一语义来源。
 *
 * 需求版与缺陷版仅维度表与清晰判据不同，Step 2-5 的流程文本完全共享，
 * 故以 buildPromptGateBlock(dimensions) 参数化渲染，避免流程文本重复维护；
 * 手写指令正文使用 buildPromptGateCompact(dimensions) 压缩渲染。
 */

import { GATE_WHITELIST } from '../host-orchestration/protocol.js';

/** 一个清晰度维度 */
export interface PromptDimension {
    /** 维度名（中英并列，如 "目标 Goal"） */
    name: string;
    /** 判定问题（用户视角的追问） */
    question: string;
    /** 该维出现何种情况时升级为硬不明确（阻断探索） */
    escalation: string;
    /** 是否计入硬不明确判据：清晰判定要求该维无 ❌ 与实质 ⚠️ */
    hardBlocking: boolean;
}

/** 需求六维：适用于需求 / 主题描述类输入 */
export const REQUIREMENT_DIMENSIONS: PromptDimension[] = [
    {
        name: '目标 Goal',
        question: '要做什么、为什么做？',
        escalation: '只有笼统动词（如"优化一下"）而无预期结果',
        hardBlocking: true,
    },
    {
        name: '对象 Object',
        question: '落在哪个模块 / 文件 / 页面 / 接口 / 行为？',
        escalation: '无法定位对象，或存在多个可能对象',
        hardBlocking: true,
    },
    {
        name: '范围 Scope',
        question: '改动边界？明确不做什么？',
        escalation: '边界开放且影响面不可控',
        hardBlocking: true,
    },
    {
        name: '约束 Constraints',
        question: '不能破坏什么？兼容性 / 技术栈限制？',
        escalation: '与既有实现存在互斥约束',
        hardBlocking: false,
    },
    {
        name: '验收 Acceptance',
        question: '怎样算完成？',
        escalation: '无任何可验证的完成判据',
        hardBlocking: false,
    },
    {
        name: '歧义 Ambiguity',
        question: '有无多义说法、指代不清、前后矛盾？',
        escalation: '影响范围 / 行为契约 / 验收的实质歧义',
        hardBlocking: true,
    },
];

/** 缺陷五维：适用于 bug 描述类输入（iagent_debug） */
export const BUG_DIMENSIONS: PromptDimension[] = [
    {
        name: '症状 Symptom',
        question: '现象是什么？在哪个功能 / 页面上出现？',
        escalation: '只有笼统断言（如"导出有 bug"）而无现象描述',
        hardBlocking: true,
    },
    {
        name: '复现步骤 Repro',
        question: '怎样触发？前置条件是什么？',
        escalation: '无任何复现线索，无法判断触发场景',
        hardBlocking: true,
    },
    {
        name: '期望 vs 实际 Expected vs Actual',
        question: '以为会发生什么？实际发生了什么？',
        escalation: '两者混淆或只给出其一，无法确立验收判据',
        hardBlocking: true,
    },
    {
        name: '环境 Environment',
        question: '版本 / 部署形态 / 数据条件？',
        escalation: '环境差异导致无法判断是否为缺陷',
        hardBlocking: false,
    },
    {
        name: '歧义 Ambiguity',
        question: '有无"时好时坏"类不确定描述、指代不清、前后矛盾？',
        escalation: '影响复现或验收的实质歧义',
        hardBlocking: true,
    },
];

/** 渲染维度判定表 */
function renderDimensionTable(dimensions: PromptDimension[]): string {
    const rows = dimensions.map((d) => `| ${d.name} | ${d.question} | ${d.escalation} |`);
    return ['| 维度 | 判定问题 | 升级为硬不明确的信号 |', '| :--- | :--- | :--- |', ...rows].join('\n');
}

/** 渲染清晰的判据（由计入硬不明确判据的维度名拼出） */
function renderClearCriterion(dimensions: PromptDimension[]): string {
    const blocking = dimensions.filter((d) => d.hardBlocking).map((d) => d.name);
    return `${blocking.join(' / ')} 均无 \`❌\` 与实质 \`⚠️\``;
}

/** 门控协议导言：告知 AI Agent 在遇到 ⛔ GATE 标记时必须停止响应的行为契约。
 * 所有含确认门的技能模板应在正文开头引入此段，以建立"门控 = 硬停止"的行为基线。 */
export const GATE_PROTOCOL_PREAMBLE = `## ⛔ GATE PROTOCOL — ACTIVE

本技能包含以 **⛔ GATE:** 标记的**确认门**。每个门都是硬性停止点：
- 走到 ⛔ GATE 时，**本次响应到此结束** —— 输出门内容后立即停止
- 不得执行、描述或预生成门之后的任何步骤
- 用户的下一则消息即为确认信号 —— 仅在其响应后从门之后继续
- **非门动作 MUST NOT 停止，也 MUST NOT 请求确认**：阶段宣告 / 技能委派（含「是否调用 <技能>」）/ 只读扫描 / CodeGraph 查询 / 状态查询 / 只读校验的「是否运行 <校验>？」询问，均不是确认门
- **只有**门白名单（见「门白名单与 MUST NOT 确认清单」段）声明的 5 类门可以阻断推进；白名单外的动作 MUST NOT 被实现为停止点
- **违规**：未经用户确认而执行门之后的步骤，是破坏工作流的严重错误`;

/**
 * 负向清单：**不是确认门**的动作（MUST NOT 被实现为停止点）。
 *
 * 单一源：各模板 MUST 通过 `renderGateWhitelistSection()` 引用本清单，
 * MUST NOT 手写第二份（避免各技能负向边界漂移）。
 */
export const GATE_MUST_NOT_CONFIRM_ITEMS: readonly string[] = [
    '阶段宣告（如「进入 Phase N」「本阶段开始」）',
    '技能委派（含「是否调用 <技能>」类询问）—— 已授权的 nextAllowed 技能直接委派',
    '只读扫描（Glob / Grep / Read 与只读查询）',
    'CodeGraph 查询与能力探测（含锁阶梯只读复用）',
    '状态查询（`iagent spec status` / `getChangeStatus` 等）',
    '只读校验的「是否运行 <校验>？」询问（如技术栈专项校验）—— 直接执行并在报告中说明校验项',
];

/**
 * 门策略块变体。
 *
 * - `full`：本技能承载阻塞门（默认，保持既有输出）
 * - `no-gate`：本技能不承载阶段门（仍消费负向清单）
 * - `readonly`：只读验证技能（不承载阶段门与破坏性动作）
 * - `standalone-archive`：独立归档技能（豁免归档确认门，父流程仍承载）
 */
export type GatePolicyVariant = 'full' | 'no-gate' | 'readonly' | 'standalone-archive';

/** 门策略块渲染选项 */
export interface GatePolicyOptions {
    variant?: GatePolicyVariant;
}

/**
 * 渲染「门白名单 + MUST NOT 确认清单」段（模板正文唯一来源）。
 *
 * 必留门清单由协议层 `GATE_WHITELIST` 渲染（模板层依赖协议层），
 * 负向清单来自 `GATE_MUST_NOT_CONFIRM_ITEMS`；二者 MUST NOT 在各模板中手写副本。
 */
export function renderGateWhitelistSection(options: GatePolicyOptions = {}): string {
    const variant = options.variant ?? 'full';
    const visibleGates =
        variant === 'standalone-archive'
            ? GATE_WHITELIST.filter((entry) => entry.id !== 'archive-confirmation')
            : GATE_WHITELIST;
    const gateLines = visibleGates.map((entry) => {
        const anchors = entry.anchors.length > 0 ? `：${entry.anchors.join(' / ')}` : '';
        const kindLabel = entry.kind === 'safety' ? '安全门' : entry.kind === 'consent' ? '同意门' : '质量门';
        const exemption = `（${kindLabel} · ${entry.conditional ? '可按条件豁免' : '不可豁免'}）`;
        return `- **${entry.label}**${anchors}${exemption}`;
    });
    const negativeLines = GATE_MUST_NOT_CONFIRM_ITEMS.map((item) => `- ${item}`);
    const intro =
        variant === 'no-gate'
            ? '**本技能不承载阻塞阶段门；以下为父流程门白名单，仅负向清单对本技能停点生效**：'
            : variant === 'readonly'
              ? '**本技能为只读验证，不承载阶段门与破坏性动作；以下为父流程门白名单（供识别）**：'
              : variant === 'standalone-archive'
                ? '**独立调用豁免 `archive-confirmation`；父工作流仍承载该门。以下为其余门白名单**：'
                : '**必留门（正向枚举 5 类，缺一即流程安全缺陷）**：';
    const notes =
        variant === 'standalone-archive'
            ? [
                  '',
                  '> 独立调用 `spec-archive` / `spec-bulk-archive` 时，用户直接调用即视为归档意图；该门只在父工作流中阻塞。',
              ]
            : [];
    return [
        '## 门白名单与 MUST NOT 确认清单',
        '',
        intro,
        ...gateLines,
        '',
        '**MUST NOT 请求确认（非门动作，MUST NOT 被实现为停止点）**：',
        ...negativeLines,
        ...notes,
        '',
        '> 跨变更索引重建类动作已随索引能力退役（DEC-2），不构成任何门或动作。',
    ].join('\n');
}

/**
 * 渲染完整提示词校验门文本（Step 1-5 + 入口形态适配）。
 *
 * @param dimensions - 场景维度集（需求六维或缺陷五维）
 * @returns 可直接内联进技能正文的 Markdown 门文本
 */
export function buildPromptGateBlock(dimensions: PromptDimension[]): string {
    return `### 提示词校验门

**Step 1 — 清晰度自检**: 逐维判定用户输入，标记 \`✅ 清晰\` / \`⚠️ 歧义\` / \`❌ 缺失\`

${renderDimensionTable(dimensions)}

**Step 2 — 分级判定**

- **清晰**（${renderClearCriterion(dimensions)}）→ 用一句话复述你的理解，然后**直接进入探索**；不输出校验表格、不要求用户确认
- **不明确**（任一维 \`❌\` 或存在实质 \`⚠️\`）→ 执行 Step 3，并在 Step 4 **强制停止等待确认**
- **软不明确**（仅细节级歧义，不涉及范围 / 行为契约 / 验收标准）→ 记为 \`[假设]\` 并继续，不进入 Step 3

**Step 3 — 提示词优化**（仅不明确分支）

- **不篡改用户原始意图**：只做结构化与约束补全，绝不擅自增加用户未提出的需求
- 推断补齐的内容标 \`[推断]\`，无法推断的内容标 \`[待确认]\`；禁止把猜测写成既定事实
- 输出两部分：\`【优化后提示词】\`（目标 / 对象 / 范围 / 约束 / 验收 / 已知歧义）+ \`【优化说明】\`（改了哪里、为什么）
- 列出仍需用户补充的信息项

**Step 4 — ⛔ GATE: 确认门（强制停止）**

> **这是一个确认门。本次响应 MUST 到此结束，不得继续任何后续步骤。**

- 呈现 \`【优化后提示词】\` 与 \`【优化说明】\` 后**立即结束本次响应**
- 用户确认前 MUST NOT 进入探索、创建探索文件、扫描代码库或发起追问
- 出口有四条，不得只认一条：① 用户确认 → 以优化版为基线；② 用户修改 → 以修改版为基线；③ 用户拒绝优化 → 记录原始提示词，按其原有理解继续；④ 用户显式授权按推断继续（如"你按你的判断来"）→ 将推断项标 \`[推断]\` 记入基线后继续。**MUST NOT 反复要求确认而陷入等待死循环。**

**Step 5 — 落盘提示词基线**

- 将「原始提示词」与「确认后的提示词基线」一并写入探索产物的 \`## 提示词基线\` 段（保留原始提示词供审计）
- 下游（提案 / 设计 / 规格 / 任务）以**提示词基线**为唯一语义来源；基线变更 MUST 回到本门重新确认

**入口形态适配**

- 校验对象 = 用户**最终提供**的需求描述：调用未携带描述时，先交互收集，再以收集后的描述执行本门；**MUST NOT 对空输入执行校验**
- 输入为**变更名**时，以该变更的既有制品为校验与探讨对象，MUST NOT 把变更名本身当作需求提示词评估清晰度
- 已存在经用户确认的提示词基线时（尤其上游已完成本门），**直接通过，不重复校验或再次要求确认**`;
}

/**
 * 渲染压缩版提示词校验门文本（供手写斜杠指令正文复用）。
 *
 * @param dimensions - 场景维度集（需求六维或缺陷五维）
 * @returns 压缩后的 Markdown 门文本
 */
export function buildPromptGateCompact(dimensions: PromptDimension[]): string {
    const dimensionNames = dimensions.map((d) => d.name).join(' / ');
    return `**提示词校验门**：探索前强制自检用户输入，维度为 ${dimensionNames}。
- **清晰**（${renderClearCriterion(dimensions)}）→ 一句话复述理解后直通，不输出校验表、不要求确认
- **不明确**（任一维 \`❌\` 或实质 \`⚠️\`）→ 先做提示词优化，输出 \`【优化后提示词】\`（推断项标 \`[推断]\`、未知项标 \`[待确认]\`）与 \`【优化说明】\`，**⛔ GATE: 立即结束本次响应并等待用户确认或修改**（本次响应到此结束，收到用户响应后继续；出口：确认 / 修改 / 拒绝 / 显式授权按推断），**不得陷入等待死循环**
- **软不明确**（仅细节级歧义）→ 记 \`[假设]\` 继续
- 优化**不篡改原始意图**、不增加用户未提出的需求
- 校验结论与基线写入探索产物 \`## 提示词基线\` 段，作为下游唯一语义来源
- 空输入不校验；输入为变更名时以该变更既有制品为校验对象；上游已产出基线时直接通过`;
}
