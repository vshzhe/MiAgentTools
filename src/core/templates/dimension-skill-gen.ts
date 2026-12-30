/**
 * 维度技能蒸馏模板的唯一生成器。
 *
 * frontend-skill-gen 与 backend-skill-gen 是同一协议的维度筛选入口：公共步骤
 * （证据、C1-C6、自检、注册、安全边界、回执）只在这里维护，具体差异由配置传入。
 * 后续新增可独立调用的维度只需增加一份配置，不再复制整套协议。
 */

import type { SkillTemplate, CommandTemplate } from './types.js';
import { CODEGRAPH_MCP } from './tool-whitelist.js';
import { renderCodegraphReleaseProtocol } from './codegraph-protocol.js';
import { deriveCommandContent } from './derive-command.js';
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
} from './skill-distill.js';
import { SKILL_DIMENSION_MAP, type SkillDimensionId } from '../skill-coverage.js';

export interface DimensionSkillGenConfig {
    /** 技能名主干与命令 id 的一部分（frontend / backend） */
    skillSuffix: 'frontend' | 'backend';
    dimensionId: SkillDimensionId;
    displayName: string;
    commandName: string;
    description: string;
    commandDescription: string;
    tags: readonly string[];
    /** 其他维度的归属说明（只写差异部分） */
    otherOwners: string;
    /** 独立调用时注册到 config skills 的角色组 */
    roleGroup: 'frontend' | 'backend';
    /** 维度技能文件名/范围值 */
    scope: 'frontend' | 'backend';
    /** 该维度是否产出前端设计模板 */
    frontendTemplates: boolean;
}

const FRONTEND_TEMPLATE_SECTION = `### 前端设计模板生成

- 依据页面与弹窗相关 **UI 证据**（页面骨架、常用组件用法、弹窗组件用法、主页面与弹窗间数据传递方式）蒸馏设计模板，供后续页面生成 / 弹窗生成 / 主页面与弹窗页面数据交换等技能读取复用
- 落点 \`.iagent/templates/frontend/\`，三类产物：
  | 模板 | 内容 |
  |---|---|
  | 页面骨架 | 页面布局结构骨架（分区 / 导航 / 列表-表单区约定），逐条带证据锚点 |
  | 弹窗骨架 | 弹窗结构骨架（标题 / 内容区 / 操作区 / 关闭方式），逐条带证据锚点 |
  | 数据交换约定 | 主页面 ↔ 弹窗页面数据传递约定（传参方式 / 回写方式 / 刷新语义），逐条带证据锚点 |
- 模板内容同样受 C1-C6 证据约束（无证据不编造，标注置信度）；**无 UI 证据时 MUST NOT 生成设计模板目录**，报告写明「无 UI 证据，设计模板未生成」+ 探测依据`;

/** 构造维度技能模板及其配对指令模板 */
export function buildDimensionSkillGen(config: DimensionSkillGenConfig): {
    skill: SkillTemplate;
    command: CommandTemplate;
} {
    const dim = SKILL_DIMENSION_MAP.get(config.dimensionId);
    if (dim === undefined) {
        throw new Error(`未知维度：${config.dimensionId}`);
    }
    const focus = dim.focusPoints.map((point) => `- ${point}`).join('\n');
    const isFrontend = config.frontendTemplates;
    const generateStep = 4;
    const selfcheckStep = isFrontend ? generateStep + 2 : generateStep + 1;
    const registerStep = selfcheckStep + 1;
    const receiptStep = registerStep + 1;
    const existingStep = receiptStep + 1;
    const securityStep = existingStep + 1;
    const reportStep = securityStep + 1;

    const instructions = `生成${config.displayName}维度技能（dimension: ${config.dimensionId}）—— 读取证据 → 维度关注点逐条采集 → 生成维度技能${isFrontend ? '与设计模板' : ''} → C1-C6 自检 → 双态注册。

**维度归属**：本技能只负责 \`${config.dimensionId}\` 维度（${dim.label}；${dim.scope}）。其余 7 个维度不属于本技能：${config.otherOwners}。**每个维度恰好一个执行者**，MUST NOT 越界写其他维度文件。

**调用形态双态**：本技能可被**独立调用**（用户直接发起），也可被 \`iagent_project_init\` **委派**。两种形态共用同一蒸馏协议；差异仅在注册归属（见第 ${registerStep} 步）。

**输入**：\`/iagent:${config.skillSuffix}-skill-gen\`（独立调用，目标项目为当前项目根）；被委派时委派输入含 \`integration-mode: project-init\` 标记与 Stage Envelope 式最小输入（扫描基线路径 / 五类文档路径 / config 路径 / 输出路径 / 生成计划中的该维度条目），MUST NOT 依赖内联制品正文。优先消费 \`iagent skills --plan --json\` 的维度条目，自行重算仅作降级。

> 全程**非阻断**：任一步失败记 WARN 并继续，MUST NOT 使流程以失败收场。

## 执行步骤

### 1. 读取证据

- 优先读 \`.iagent/scan-baseline.json\` 的 \`signals\` / \`candidates\` / \`signals.languages\` / \`projectType\`（\`skipped\` / \`failures\` 计数 MUST 呈现，跳过所致 ≠ 项目无该内容）；缺失或无法解析时记 WARN 降级为机械探测（Glob / Grep / Read），MUST NOT 终止
- 复用五类 \`docs/project/\` 文档、\`AGENTS.md\` 与 \`.iagent/config.yaml\` 的 \`context\` 段；CodeGraph 索引可用时用 \`codegraph_explore\` 获取组件与调用链结构，不可用时改用 Glob / Grep / Read，MUST NOT 阻断

${renderCodegraphReleaseProtocol({ withCli: false })}

### 2. 证据判定

${SKILL_DISTILL_EVIDENCE_RULE}

${SKILL_DISTILL_EVIDENCE_DEPTH}

### 3. \`${config.dimensionId}\` 维度关注点（逐条采集，全部回答）

清单是**采集维度**而非内容模板：生成内容 MUST 受 C1-C6 证据约束，无证据关注点标「不适用 + 探测依据」，MUST NOT 编造：

${focus}

### ${generateStep}. 生成维度技能

${SKILL_DISTILL_PRODUCT_SHAPE}

产物落点：\`.iagent/skills/${config.dimensionId}.md\`（或 \`${config.dimensionId}-design.md\` + \`${config.dimensionId}-implement.md\`），frontmatter \`dimension: ${config.dimensionId}\`、\`scope: ${config.scope}\`。

${isFrontend ? FRONTEND_TEMPLATE_SECTION : '本维度**无设计模板产出**（设计模板仅 `frontend` 维度承担）。'}

### ${selfcheckStep}. 写入前完整性自检 C1-C6

${SKILL_DISTILL_CHECKLIST_C1_C6}

### ${registerStep}. 注册双态

- **独立调用**：写入成功后把条目幂等追加到 \`.iagent/config.yaml\` 的 \`skills:\` ${config.roleGroup} 角色组（逐行段替换、保留注释与未知段，MUST NOT 重新序列化整个 YAML）；注册失败记 WARN，不回滚已生成文件
- **被 project-init 委派**（委派输入含 \`integration-mode: project-init\`）：MUST NOT 写 \`.iagent/config.yaml\` —— 注册由父级在全部维度完成后单点串行承担，只产出技能文件${isFrontend ? '与设计模板' : ''}并返回回执

### ${receiptStep}. 委派回执

${SKILL_DISTILL_RECEIPT_RULE}

### ${existingStep}. 已存在处理

${SKILL_DISTILL_EXISTING_HANDLING}

### ${securityStep}. 安全边界

${SKILL_DISTILL_SECURITY_BAN}

### ${reportStep}. 单维度报告

${SKILL_DISTILL_SELFCHECK_RULE}

${SKILL_DISTILL_SELFCHECK_LOOP}

${SKILL_DISTILL_SCORE_REPORT}

${SKILL_DISTILL_REPORT_RULE}

## 约束

- 只生成 \`${config.dimensionId}\` 维度：MUST NOT 越界生成其他 7 个维度或注册到 ${config.roleGroup === 'frontend' ? 'backend / project' : 'frontend / project'} 组
- 不引入用户未要求的功能与依赖（最小可用原则）
- 关注点 ≠ 内容模板：关注点约束采集范围，证据约束写入内容，二者正交`;

    const skill: SkillTemplate = {
        name: `iagent_${config.skillSuffix}_skill_gen`,
        description: config.description,
        allowedTools: 'Read, Write, Glob, Grep, ' + CODEGRAPH_MCP,
        type: 'init',
        instructions,
        license: 'MIT',
        compatibility: '无特殊依赖，通用环境可用。CodeGraph 索引为可选增强，缺失时自动降级为 Glob / Grep / Read。',
        metadata: { author: 'mi-agent-tools' },
    };

    return {
        skill,
        command: {
            name: config.commandName,
            description: config.commandDescription,
            category: 'iAgent / 初始化',
            tags: [...config.tags],
            content: deriveCommandContent(instructions),
        },
    };
}
