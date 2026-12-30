/**
 * impl 类型技能模板：全自动工作流（探索→提案→验证→自动实现→归档确认门→自动归档）。
 * 编排层技能 —— 一站式全自动工作流，L1-L5 与归档确认门后自动执行。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { CODEGRAPH_MCP, skillDelegation } from '../tool-whitelist.js';
import { renderChangePipeline } from '../change-pipeline.js';

export function getAutoWorkflowSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_auto_workflow',
        description: '一站式自动工作流：探索与流程确认后自动提案、验证与实现，归档前仍必须由用户确认功能完成；触发词"全自动工作流 / auto workflow / fully automated pipeline"。当用户需要减少中间确认、但保留安全确认的端到端管道时使用；NOT for 逐步引导（改用 iagent_workflow）。',
        instructions: renderChangePipeline('auto'),
        allowedTools: `Read, Write, Edit, Glob, Grep, Bash(iagent:*), Bash(npm:*), Bash(pnpm:*), Bash(node:*), Bash(mvn:*), Bash(gradle:*), Bash(ant:*), Bash(go:*), Bash(cargo:*), Bash(git:*), Bash(ls:*), Bash(mv:*), ${CODEGRAPH_MCP}, ${skillDelegation(['spec_explore', 'spec_propose', 'spec_verify_proposal', 'proposal_review', 'spec_apply', 'spec_verify', 'review', 'test', 'spec_archive'])}`,
        type: 'impl',
        license: 'MIT',
        compatibility: '依赖 iagent CLI（spec 命令组）与 spec 系列技能（iagent_spec_apply / iagent_spec_archive）；CLI 缺失时降级为 AI 内联生成。',
        metadata: { author: 'mi-agent-tools' },
    };
}

export function getAutoWorkflowCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 全自动工作流',
        description: '一站式自动工作流：流程确认后自动提案、验证与实现，归档前确认功能完成',
        category: 'iAgent / 实现',
        tags: ['iagent', 'impl', 'auto-workflow', 'automation'],
        content: deriveCommandContent(getAutoWorkflowSkillTemplate().instructions),
    };
}
