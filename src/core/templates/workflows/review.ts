/**
 * review 类型技能模板：审查。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import {
    LESSONS_PROTOCOL_FULL,
    LESSONS_PROTOCOL_REFERENCE,
    renderLessonLoadingPointer,
    renderLessonProtocolPointer,
} from '../lessons-protocol.js';

export function getReviewSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_review',
        description: '审查代码。当用户要检查代码质量、核对编码规范、审查变更或合并请求时使用；触发词"代码审查 / review / code review / 检查代码 / 规范核对"；NOT for 提案完整性复查（改用 iagent_proposal_review）或迁移一致性检查（改用 iagent_migration_check）。',
        allowedTools: 'Bash(iagent:*), Bash(git diff:*), Bash(git log:*), Bash(git status:*), Read, Glob, Grep',
        type: 'review',
        instructions: `审查代码 —— 按维度检查，只报告经过验证的问题，严重程度分级呈现。

**输入**：\`/iagent:review\` 后跟审查范围（文件路径、分支名或 PR 标识；可省略，默认审查未提交变更）。

**规则基线（强制，三层）**：开始审查前运行 \`iagent rules --json --type review\` → \`always\` 层（config context / \`CLAUDE.md\` / \`AGENTS.md\`）恒读、\`phase\` 层（\`review.md\`，存在时）MUST 读、\`onDemand\` 层与本次审查范围相关时读；MUST NOT 全量读取全部规则源。源缺失记「不存在」，MUST NOT 只对照 \`CLAUDE.md\`。

${renderLessonLoadingPointer('review')}

## 审查维度

按以下维度逐一检查（顺序即优先级）：

1. **正确性**：逻辑错误、边界条件遗漏、空指针风险、异常分支缺失
2. **安全性**：SQL 注入（\${} 拼接）、未校验输入入库、敏感信息泄露、越权访问
3. **性能**：循环内数据库/Redis 请求、重复计算、集合未指定初始容量、不必要的对象创建
4. **可维护性**：命名见名知意、方法职责单一、重复代码、魔法数字
5. **规范符合度**：分层是否越界（Controller 直接调 DAO）、对象是否混用（Entity 直接返回前端）、过期 API 使用

## 执行步骤

1. **确定审查范围**

   - 用户指定了文件/分支/PR：按指定范围
   - 未指定：运行 \`git diff\` / \`git diff --cached\` 审查未提交变更；工作区干净时提示用户指定范围

2. **变更关联检测（条件步骤，流程节点 N17）**

   - 枚举活跃变更：\`openspec/changes/\` 下非 \`archive\` 的变更目录（\`iagent spec status --json\` 可辅助获取变更列表）
   - 对每个活跃变更读取 \`proposal.md\` 声明影响面（\`## Impact\` 下影响面分析小节 / \`### 直接影响的文件\` 小节）与 \`tasks.md\` 涉及文件（任务正文出现的文件路径），与本次审查范围求交
   - **相交**（声明影响面或 tasks 涉及文件与审查范围有交集）→ 触发步骤 5 的「提案与实现一致性检查」，并在报告中标注关联的变更名
   - **不相交 / 无活跃变更** → 一致性检查点不触发，按既有五维度审查输出报告，五维度行为保持不变（BS-3）
   - 检测本身只读（Glob / Read / \`iagent spec status\`），MUST NOT 为此修改任何文件

3. **通读代码**

   - 先理解意图再挑毛病：读关联的调用方与被调方
   - 对照项目规则基线（\`.iagent/rules/*.md\`、\`CLAUDE.md\`、已有代码风格）而非个人偏好

4. **验证每个发现**

   - **只报告能指出具体行号、并说明触发场景的问题**（什么输入/状态 → 什么错误结果）
   - 拿不准的问题标注"待验证"并说明验证方法，不当作确定结论

5. **提案与实现一致性检查（条件步骤，流程节点 N19，仅步骤 2 检出变更关联时执行）**

   以关联变更的 \`proposal.md\` / \`design.md\` / \`specs/**/*.md\` / \`tasks.md\` 为基准，对实现产出做**语义层**核对，三类核对：

   - **设计决策遵循**：对照 \`design.md\` 的 Decisions（决策 / 选择 / 理由）——决策在实现中被违背（选型 / 分层与决策相反）→ 报 WARNING 或 CRITICAL（按影响），逐条列出决策条目与实现证据（\`文件:行\`）及触发场景
   - **场景实现情况**：对照 \`specs/**/*.md\` 的 \`#### Scenario:\` 标记——场景在实现 / 测试中无对应处理 → 报 WARNING："场景未实现：<场景名>"，附场景锚点与检索证据
   - **影响面越界**：对照 \`proposal.md\` 声明影响面——实现改动越出声明影响面 → 报 WARNING 并逐条列出越面文件（BS-4 口径）；结构层拦截由 \`iagent spec conformance\` 承担，本检查点不重复执行

   分级沿用输出报告的 CRITICAL / WARNING / SUGGESTION；每条发现 MUST 给出制品锚点（哪个制品哪个小节）与实现证据（\`文件:行\`）。

   **结构层证据分工（D5）**：\`.openspec-tmp/pipeline-<change-name>/conformance-report.md\` 存在时，只读其 \`**summary**:\` 行作为结构层证据输入，语义层结论与结构层结论并列呈现，MUST NOT 重跑结构校验命令；证据缺失（文件缺失或非编排上下文）→ 标注「结构层证据缺失（非阻断）」并继续语义层检查，MUST NOT 伪装已引用、MUST NOT 为此扩权执行写操作。

6. **输出审查报告**

   按严重程度分组：

   | 级别 | 含义 |
   | :--- | :--- |
   | CRITICAL | 必须修复：正确性缺陷、安全漏洞 |
   | WARNING | 应当修复：性能问题、规范违反 |
   | SUGGESTION | 建议改进：可读性、简化机会 |

   每条包含：文件:行号、问题描述、触发场景、修复建议。

   检出变更关联时：报告标注关联变更名与「提案与实现一致性检查」结论（语义层结论与结构层结论并列呈现）。

## 阶段收尾自评（教训沉淀）

${renderLessonProtocolPointer('报告中存在 CRITICAL 或 WARNING 级发现（SUGGESTION 不写教训）')}

## 约束

- 只审查不改码：发现问题列出报告，修复需用户确认后衔接 \`iagent_workflow\`
- 不报告纯风格偏好（引号、空行数量）除非项目规范明确要求
- 发现优点也可以简短肯定，但重点是问题`,
        license: 'MIT',
        references: [
            { path: LESSONS_PROTOCOL_REFERENCE, content: LESSONS_PROTOCOL_FULL },
        ],
        compatibility: '无特殊依赖，通用环境可用。',
        metadata: { author: 'mi-agent-tools' },
    };
}

export function getReviewCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 审查代码',
        description: '审查代码 —— 按维度检查质量、核对规范、输出分级审查报告',
        category: 'iAgent / 审查',
        tags: ['iagent', 'review', 'code-review', 'quality'],
        content: deriveCommandContent(getReviewSkillTemplate().instructions),
    };
}
