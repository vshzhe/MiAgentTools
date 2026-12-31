import { describe, it, expect } from 'vitest';
import { getSkillTemplates } from '../src/core/templates/index.js';
import { DESIGN_TEMPLATE, PROPOSAL_TEMPLATE, TASKS_TEMPLATE } from '../src/core/spec/templates/index.js';
import {
    PROJECT_CONSTRAINTS_HEADING,
    PROJECT_GROUNDING_DESIGN_HEADING,
    PROJECT_REVIEWED_SUBHEADING,
} from '../src/core/spec/validation/project-grounding.js';
import { listIagentCommandNames } from '../src/commands/completion.js';

function template(name: string) {
    const entry = getSkillTemplates().find((item) => item.template.name === name);
    if (entry === undefined) throw new Error(`missing template ${name}`);
    return entry.template;
}

describe('项目现实承接模板回归锁', () => {
    it('探索 / 提案 / 实现 / 验证均引用同一份 project-grounding 协议', () => {
        for (const name of ['iagent_spec_explore', 'iagent_spec_propose', 'iagent_spec_apply', 'iagent_spec_verify']) {
            const skill = template(name);
            const refs = new Map((skill.references ?? []).map((ref) => [ref.path, ref.content]));
            expect(refs.get('references/project-grounding.md'), name).toContain('项目现实承接');
            expect(refs.get('references/project-grounding.md'), name).toContain('复用优先');
        }
    });

    it('探索含项目现实基线检查点与 implement-only 约定预读', () => {
        const skill = template('iagent_spec_explore');
        const refs = new Map((skill.references ?? []).map((ref) => [ref.path, ref.content]));
        const baseline = refs.get('references/exploration-baseline.md') ?? '';
        expect(baseline).toContain('### 1.1.1.6 项目现实基线');
        expect(baseline).toContain('phases` 含 `implement` 或 `both` 的项目技能');
        expect(baseline).toContain('iagent knowledge --json');
        expect(refs.get('references/exploration-structure.md')).toContain('## 项目现实基线');
        expect(refs.get('references/grill-playbook.md')).toContain('### 复用与约定');
    });

    it('提案要求约束表、设计细节与 handoff 传播', () => {
        const skill = template('iagent_spec_propose');
        expect(skill.instructions).toContain('项目现实承接');
        expect(skill.instructions).toContain('## 项目约束');
        expect(skill.instructions).toContain('## 项目约束落实');
        expect(skill.instructions).toContain('项目知识要点');
        expect(PROPOSAL_TEMPLATE).toContain(PROJECT_CONSTRAINTS_HEADING);
        expect(PROPOSAL_TEMPLATE).toContain(PROJECT_REVIEWED_SUBHEADING);
        expect(DESIGN_TEMPLATE).toContain(PROJECT_GROUNDING_DESIGN_HEADING);
        expect(DESIGN_TEMPLATE).toContain('### DD<N>');
        expect(DESIGN_TEMPLATE).toContain('## 实现设计细节');
        expect(TASKS_TEMPLATE).toContain('约定：C1');
    });

    it('实现阶段每批核对项目约束并禁止绕过既有封装', () => {
        const skill = template('iagent_spec_apply');
        const refs = new Map((skill.references ?? []).map((ref) => [ref.path, ref.content]));
        const batch = refs.get('references/batch-scheduling.md') ?? '';
        expect(batch).toContain('## 项目约束');
        expect(batch).toContain('批前项目约束核对');
        expect(batch).toContain('SQL 必须走既有查询封装');
        expect(batch).toContain('禁止直接拼接 SQL');
        expect(batch).toContain('复制为并列节 `## 项目约束`');
    });

    it('验证阶段要求输出项目约束落实核对', () => {
        const verify = template('iagent_spec_verify');
        expect(verify.instructions).toContain('## 项目约束落实核对');
        const proposalVerify = template('iagent_spec_verify_proposal');
        expect(proposalVerify.instructions).toContain('项目约束承接完整');
    });

    it('knowledge 命令已注册到命令面', () => {
        expect(listIagentCommandNames()).toContain('knowledge');
    });
});
