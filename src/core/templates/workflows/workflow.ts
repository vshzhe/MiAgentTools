/**
 * impl 类型技能模板：一站式引导工作流（探索→提案→验证→实现→归档）。
 * 引导式工作流 —— 结构化探索（grill 追问 L1-L5）→ 提案委派生成 → 主 agent 单轮内联验证与证据
 * → 实现（委派 spec_apply）→ 归档（主 agent 内联 skill 调用 spec_archive）。合并自原 iagent_full_workflow。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { CODEGRAPH_MCP, skillDelegation } from '../tool-whitelist.js';
import { renderChangePipeline } from '../change-pipeline.js';

export function getWorkflowSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_workflow',
        description: '一站式引导工作流：探索→提案→验证→实现→归档，按运行记录在需要同意的门处停顿。适用于需要逐步确认的端到端变更；触发词"一站式引导工作流 / guided workflow / workflow from exploration / 引导式全流程"；NOT for 自动推进（改用 iagent_auto_workflow）、单一阶段探索（改用 iagent_spec_explore）或调试（改用 iagent_debug）。',
        instructions: renderChangePipeline('guided'),
        allowedTools: `Read, Write, Edit, Glob, Grep, Bash(iagent:*), Bash(git:*), Bash(ls:*), ${CODEGRAPH_MCP}, ${skillDelegation(['spec_explore', 'spec_propose', 'spec_verify_proposal', 'proposal_review', 'spec_apply', 'spec_verify', 'review', 'test', 'spec_archive'])}`,
        type: 'impl',
        license: 'MIT',
        compatibility: '依赖 iagent CLI（spec 命令组）与阶段技能（iagent_spec_apply / iagent_spec_archive，条件 iagent_test）；CLI 缺失时探索/提案降级为 AI 内联生成（CLI-degraded generation）。',
        metadata: { author: 'mi-agent-tools' },
    };
}

export function getWorkflowCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 引导工作流',
        description: '一站式引导工作流：探索→提案→验证→实现→归档，在确认门处由用户决定',
        category: 'iAgent / 实现',
        tags: ['iagent', 'impl', 'workflow', 'exploration', 'verification', 'orchestrator'],
        content: deriveCommandContent(getWorkflowSkillTemplate().instructions),
    };
}
