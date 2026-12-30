import { describe, expect, it } from 'vitest';
import { getSkillTemplates } from '../src/core/templates/registry.js';
import { WORKFLOW_PROTOCOLS } from '../src/core/host-orchestration/workflows.js';
import {
    SKILL_CAPABILITIES,
    deriveStageOwners,
    getSkillCapability,
    validateSkillCapabilities,
} from '../src/core/skill-contract.js';

const registeredIds = getSkillTemplates().map((entry) => entry.commandId);

describe('技能能力契约', () => {
    it('每个已注册技能都有且只有一份契约', () => {
        expect(validateSkillCapabilities(registeredIds)).toEqual([]);
    });

    it('工作流中的每个阶段都有且只有一个所有者', () => {
        const owners = deriveStageOwners();
        for (const [workflowId, protocol] of Object.entries(WORKFLOW_PROTOCOLS)) {
            for (const phase of protocol.phases) {
                const stageOwners = owners.get(phase.id) ?? [];
                expect(
                    stageOwners,
                    `${workflowId}/${phase.id} 缺少或有多个所有者`
                ).toHaveLength(1);
            }
        }
    });

    it('驱动流程的技能都登记了对应 workflow', () => {
        for (const workflowId of Object.keys(WORKFLOW_PROTOCOLS)) {
            const owners = SKILL_CAPABILITIES.filter((skill) =>
                (skill.workflows ?? []).includes(workflowId)
            );
            expect(owners, `${workflowId} 没有编排技能`).toHaveLength(1);
        }
    });

    it('辅助参与不冒领阶段所有权', () => {
        const review = getSkillCapability('proposal-review');
        expect(review?.role).toBe('tool');
        expect(review?.ownsStages ?? []).toEqual([]);
        expect(review?.supportsStages).toContain('verify');
    });
});
