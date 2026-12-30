/**
 * init 类型技能模板：项目维度技能蒸馏通用入口。
 *
 * 所有 8 个维度共享同一协议；维度差异来自 `iagent skills --plan --json` 的
 * 计划条目（关注点 / 产物路径 / 额外产物），不在这里按维度复制流程。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { CODEGRAPH_MCP } from '../tool-whitelist.js';
import { renderCodegraphReleaseProtocol } from '../codegraph-protocol.js';
import { deriveCommandContent } from '../derive-command.js';
import {
    SKILL_DISTILL_EVIDENCE_RULE,
    SKILL_DISTILL_EVIDENCE_DEPTH,
    SKILL_DISTILL_PRODUCT_SHAPE,
    SKILL_DISTILL_CHECKLIST_C1_C6,
    SKILL_DISTILL_EXISTING_HANDLING,
    SKILL_DISTILL_SECURITY_BAN,
    SKILL_DISTILL_REPORT_RULE,
    SKILL_DISTILL_SELFCHECK_RULE,
    SKILL_DISTILL_SELFCHECK_LOOP,
    SKILL_DISTILL_SCORE_REPORT,
    SKILL_DISTILL_RECEIPT_RULE,
} from '../skill-distill.js';

const INSTRUCTIONS = `生成项目维度技能（任意维度）—— 读取生成计划 → 逐维度采集证据 → 生成技能（frontend 含设计模板）→ C1-C6 自检 → 自校验 → 注册或回执。

**唯一入口**：本技能承担全部 8 个维度（domain / architecture / data-contracts / frontend / service / integration / testing / build-release）。维度差异只来自 \`iagent skills --plan --json\` 的计划条目与维度关注点，不得按维度另写一套流程。

**输入**：
- \`dimension=<id>\`：只处理该维度；计划中 action 不是 \`generate\` / \`needs-evidence\` 时只报告不生成。
- 无 \`dimension\`：读取计划后按计划顺序处理所有 \`generate\` / \`needs-evidence\` 且证据判定适用的维度。
- 被 \`iagent_project_init\` 委派时携带 \`integration-mode: project-init\` 与计划路径；不写 \`.iagent/config.yaml\`（父级单点注册）。

> 全程**非阻断**：单维度失败记 WARN 并继续其余维度，MUST NOT 使整个流程失败。

## 执行步骤

### 1. 读取生成计划

运行 \`iagent skills --plan --json\`（被委派且父级已给计划路径时直接读取该文件）。计划提供 \`projectType\`、逐维度的 \`action\` / \`applicability\` / \`focusPoints\` / \`targetPath\` / \`owner\`。MUST NOT 自行推导覆盖矩阵；计划缺失或不可解析时记 WARN 并停止（不猜测维度）。

### 2. 读取证据

- 优先读 \`.iagent/scan-baseline.json\` 的 \`signals\` / \`candidates\` / \`signals.languages\` / \`projectType\`（\`skipped\` / \`failures\` 计数 MUST 呈现；跳过所致 ≠ 项目无该内容）；缺失或不可解析时记 WARN 降级为机械探测（Glob / Grep / Read）
- 复用五类 \`docs/project/\` 文档、\`AGENTS.md\` 与 \`.iagent/config.yaml\` 的 \`context\` 段；CodeGraph 可用时取组件与调用链结构，不可用时降级 Glob / Grep / Read

${renderCodegraphReleaseProtocol({ withCli: false })}

### 3. 证据判定与关注点

${SKILL_DISTILL_EVIDENCE_RULE}

${SKILL_DISTILL_EVIDENCE_DEPTH}

对每个待处理维度，把计划中的 \`focusPoints\` 逐条回答：无证据关注点标「不适用 + 探测依据」，MUST NOT 编造。关注点是采集范围，不是内容模板。

### 4. 生成维度技能

${SKILL_DISTILL_PRODUCT_SHAPE}

先写候选文件 \`.openspec-tmp/skill-gen/<dimension>.md\`（不直接改最终产物）；候选 frontmatter 必须带 \`dimension: <id>\`、\`scope\`，需要拆分时同目录写 \`<id>-design.md\` + \`<id>-implement.md\`。最终落点使用计划给出的 \`targetPath\`（默认 \`.iagent/skills/<dimension>.md\`），只有在候选校验通过后才发布到该路径。

**frontend 额外产物**（仅 \`dimension=frontend\` 且存在 UI 证据时）：
- 从页面骨架 / 组件 / 弹窗 / 数据传递证据蒸馏 \`.iagent/templates/frontend/\` 三类模板：页面骨架、弹窗骨架、数据交换约定，逐条带证据锚点
- 无 UI 证据时 MUST NOT 生成设计模板目录，报告写明「无 UI 证据，设计模板未生成」+ 探测依据
- 其余维度不生成设计模板

### 5. 写入前完整性自检 C1-C6

${SKILL_DISTILL_CHECKLIST_C1_C6}

### 6. 候选校验、发布与注册双态

1. 对每个候选运行 \`iagent skills --validate-file <candidate> --json\`；低于阈值或存在缺陷时只修候选，不上线、不改配置。
2. 校验通过后把候选发布到计划 \`targetPath\`。发布失败保留候选并报告，不写登记。
3. **独立调用**：发布成功后运行幂等的 \`iagent skills --register <names> --json\` 登记（frontend → frontend、service → backend、其余 → project）；CLI 负责保序逐行写入并保留注释与未知段，MUST NOT 手改 YAML。注册失败记 WARN，不回滚已发布文件。
4. **被 project-init 委派**：MUST NOT 写 \`.iagent/config.yaml\`，由父级在全部维度完成后单点串行登记；只返回技能文件与报告。
5. 已存在文件按下方「已存在处理」逐份确认；存量侧别技能只报告，MUST NOT 删除或改写。

### 7. 自校验与修复

- 独立调用：注册完成后运行 \`iagent skills --score\`，让评分覆盖刚登记的新维度。
- 被 project-init 委派：本步骤不评分（新文件尚未登记，评分看不到它们）；由父级在登记完成后统一运行评分，并在汇总报告中呈现。

${SKILL_DISTILL_SELFCHECK_RULE}

${SKILL_DISTILL_SELFCHECK_LOOP}

${SKILL_DISTILL_SCORE_REPORT}

### 8. 委派回执

${SKILL_DISTILL_RECEIPT_RULE}

### 9. 已存在处理

${SKILL_DISTILL_EXISTING_HANDLING}

### 10. 安全边界

${SKILL_DISTILL_SECURITY_BAN}

### 11. 维度报告

汇总报告须逐维度状态（generated / not-applicable / skipped / failed / legacy）与产出文件、C1-C6 与自校验结论、设计模板清单（frontend）、不适用依据与覆盖复核摘要。

${SKILL_DISTILL_REPORT_RULE}

## 约束

- 每个维度只有本入口一个写入者；MUST NOT 同时运行 frontend-skill-gen / backend-skill-gen 写同一维度
- 不引入用户未要求的功能与依赖（最小可用原则）
- 关注点约束采集范围，证据约束写入内容`;

export function getProjectSkillGenSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_project_skill_gen',
        description:
            '生成项目维度技能（全部 8 个维度）。当 project-init 需要蒸馏项目技能，或用户要按维度批量/单独生成项目技能时使用；触发词"项目技能蒸馏 / project skill gen / 维度技能生成"；NOT for 整库初始化与配置生成（改用 iagent_project_init）。',
        allowedTools: 'Read, Write, Glob, Grep, ' + CODEGRAPH_MCP,
        type: 'init',
        instructions: INSTRUCTIONS,
        license: 'MIT',
        compatibility: '无特殊依赖，通用环境可用。CodeGraph 索引为可选增强，缺失时自动降级为 Glob / Grep / Read。',
        metadata: { author: 'mi-agent-tools' },
    };
}

export function getProjectSkillGenCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 生成项目维度技能',
        description: '项目维度技能蒸馏（全部 8 个维度；frontend 含设计模板）',
        category: 'iAgent / 初始化',
        tags: ['iagent', 'init', 'skill-gen', 'dimensions'],
        content: deriveCommandContent(INSTRUCTIONS),
    };
}
