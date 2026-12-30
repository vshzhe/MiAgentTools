/**
 * 内置技能的能力契约。
 *
 * 契约只记录“谁负责什么、阶段由谁拥有、主要产物是什么”，不重复模板正文。
 * 它有两个用途：
 *   1. 生成能力矩阵，暴露阶段无主、重复所有者与职责重叠；
 *   2. 供测试校验注册表与工作流协议一致，避免模板新增后契约悄悄缺失。
 *
 * 流程提示词与工具授权必须从契约派生，而不是另写一份阶段表；正文只保留
 * 本领域的判断与步骤。
 */

/** 技能在流程中的主要角色 */
export type SkillRole =
    /** 驱动一条工作流：决定阶段推进、策略与门，不承担阶段细节 */
    | 'orchestrator'
    /** 承担一个或多个阶段，拥有该阶段的输入、产物与局部规则 */
    | 'stage'
    /** 接受明确范围执行一项工作，不决定流程下一步 */
    | 'tool';

export interface SkillCapability {
    /** canonical 指令 id（与注册表 commandId 一致） */
    id: string;
    role: SkillRole;
    /** 该技能驱动的流程 id（可多于一个；不必都出现在宿主阶段协议中） */
    workflows?: readonly string[];
    /** 该技能作为唯一所有者承担的阶段 id */
    ownsStages?: readonly string[];
    /** 该技能参与但不拥有所有权的阶段（如专项复查） */
    supportsStages?: readonly string[];
    /** 主要产物标识（能力矩阵展示用；不是文件名清单） */
    produces?: readonly string[];
    /** 主要消费的产物标识 */
    consumes?: readonly string[];
}

/**
 * 全部内置技能契约。
 *
 * 新增技能时必须同时在此登记；`test/skill-contract.test.ts` 会与注册表比对。
 * 修改工作流阶段时同步核对 `ownsStages`，不把“辅助参与”写成“拥有”。
 */
export const SKILL_CAPABILITIES: readonly SkillCapability[] = [
    {
        id: 'workflow',
        role: 'orchestrator',
        workflows: ['workflow'],
    },
    {
        id: 'auto-workflow',
        role: 'orchestrator',
        workflows: ['auto-workflow'],
    },
    {
        id: 'debug',
        role: 'orchestrator',
        workflows: ['debug'],
        ownsStages: ['investigate', 'fix', 'verify-close'],
        produces: ['root-cause', 'diagnosis', 'regression-tests', 'debug-verification-report'],
    },
    {
        id: 'migration',
        role: 'orchestrator',
        workflows: ['migration'],
        ownsStages: ['source-scan', 'implement-and-check'],
        produces: ['migration-feature-map', 'migration-report'],
    },
    {
        id: 'spec-explore',
        role: 'stage',
        ownsStages: ['explore'],
        produces: ['exploration'],
    },
    {
        id: 'spec-propose',
        role: 'stage',
        ownsStages: ['propose'],
        consumes: ['exploration'],
        produces: ['proposal', 'design', 'spec-deltas', 'tasks', 'handoff-pack'],
    },
    {
        id: 'spec-verify-proposal',
        role: 'stage',
        ownsStages: ['verify'],
        consumes: ['proposal', 'design', 'spec-deltas', 'tasks'],
        produces: ['proposal-verification-report'],
    },
    {
        id: 'proposal-review',
        role: 'tool',
        supportsStages: ['verify'],
        consumes: ['proposal-verification-report', 'proposal', 'design', 'spec-deltas'],
        produces: ['proposal-review-report'],
    },
    {
        id: 'spec-apply',
        role: 'stage',
        ownsStages: ['apply'],
        consumes: ['proposal', 'design', 'spec-deltas', 'tasks'],
        produces: ['implementation', 'task-progress', 'test-evidence'],
    },
    {
        id: 'spec-archive',
        role: 'stage',
        ownsStages: ['archive'],
        consumes: ['proposal', 'design', 'spec-deltas', 'tasks', 'implementation'],
        produces: ['archive'],
    },
    {
        id: 'spec-bulk-archive',
        role: 'stage',
        ownsStages: [],
        consumes: ['tasks', 'handoff-pack'],
        produces: ['archive'],
    },
    {
        id: 'spec-update',
        role: 'stage',
        consumes: ['proposal', 'design', 'spec-deltas', 'tasks', 'implementation'],
        produces: ['updated-artifacts', 'revision-record'],
    },
    {
        id: 'spec-verify',
        role: 'stage',
        consumes: ['proposal', 'design', 'spec-deltas', 'tasks', 'implementation'],
        produces: ['implementation-verification-report'],
    },
    {
        id: 'project-init',
        role: 'orchestrator',
        workflows: ['project-init'],
        consumes: ['scan-baseline'],
        produces: ['project-config', 'project-docs', 'project-rules', 'project-skills'],
    },
    {
        id: 'project-skill-gen',
        role: 'tool',
        consumes: ['scan-baseline', 'project-docs', 'dimension-plan'],
        produces: ['project-skill', 'frontend-design-templates'],
    },
    {
        id: 'frontend-skill-gen',
        role: 'tool',
        supportsStages: [],
        consumes: ['scan-baseline', 'project-docs', 'dimension-plan'],
        produces: ['project-skill'],
    },
    {
        id: 'backend-skill-gen',
        role: 'tool',
        consumes: ['scan-baseline', 'project-docs', 'dimension-plan'],
        produces: ['project-skill'],
    },
    {
        id: 'test',
        role: 'tool',
        consumes: ['implementation', 'task-scope'],
        produces: ['test-evidence'],
    },
    {
        id: 'review',
        role: 'tool',
        consumes: ['implementation', 'review-scope'],
        produces: ['review-report'],
    },
    {
        id: 'migration-check',
        role: 'tool',
        consumes: ['migration-feature-map', 'implementation'],
        produces: ['migration-check-report'],
    },
    {
        id: 'feature-doc',
        role: 'tool',
        consumes: ['source-project'],
        produces: ['feature-map'],
    },
    {
        id: 'requirement-doc',
        role: 'tool',
        consumes: ['proposal', 'design', 'spec-deltas', 'tasks'],
        produces: ['requirement-document'],
    },
    {
        id: 'commit',
        role: 'tool',
        consumes: ['working-tree-changes'],
        produces: ['commit'],
    },
    {
        id: 'svn-commit',
        role: 'tool',
        consumes: ['working-tree-changes'],
        produces: ['svn-commit'],
    },
];

/** 按指令 id 索引契约 */
export function getSkillCapability(id: string): SkillCapability | undefined {
    return SKILL_CAPABILITIES.find((item) => item.id === id);
}

/** 阶段 id → 唯一所有者（仅统计 ownsStages，不含辅助参与） */
export function deriveStageOwners(): Map<string, string[]> {
    const owners = new Map<string, string[]>();
    for (const skill of SKILL_CAPABILITIES) {
        for (const stage of skill.ownsStages ?? []) {
            const list = owners.get(stage) ?? [];
            list.push(skill.id);
            owners.set(stage, list);
        }
    }
    return owners;
}

/** 能力矩阵的结构性问题（空数组表示通过） */
export function validateSkillCapabilities(registeredIds: readonly string[]): string[] {
    const violations: string[] = [];
    const registered = new Set(registeredIds);
    const declared = new Set<string>();

    for (const skill of SKILL_CAPABILITIES) {
        if (declared.has(skill.id)) {
            violations.push(`技能契约重复：${skill.id}`);
        }
        declared.add(skill.id);
        if (!registered.has(skill.id)) {
            violations.push(`契约声明了未注册的技能：${skill.id}`);
        }
        if (skill.role === 'orchestrator' && (skill.ownsStages ?? []).length > 0) {
            // 允许编排器同时拥有阶段（debug / migration），但必须在契约中显式声明；
            // 这里只提示角色边界，不判错。保留扩展位。
        }
        if (skill.role !== 'orchestrator' && (skill.workflows ?? []).length > 0) {
            violations.push(`只有编排器能驱动流程：${skill.id}`);
        }
    }
    for (const id of registeredIds) {
        if (!declared.has(id)) {
            violations.push(`已注册技能缺少契约：${id}`);
        }
    }
    for (const [stage, owners] of deriveStageOwners()) {
        if (owners.length > 1) {
            violations.push(`阶段 ${stage} 有多个所有者：${owners.join(', ')}`);
        }
    }
    return violations;
}
