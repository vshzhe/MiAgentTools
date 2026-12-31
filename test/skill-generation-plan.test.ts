import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildSkillGenerationPlan } from '../src/core/skill-generation-plan.js';

const roots: string[] = [];
function tempProject(): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-skill-plan-'));
    roots.push(root);
    return root;
}

afterEach(() => {
    for (const root of roots.splice(0)) {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

describe('项目维度技能生成计划', () => {
    it('无基线时按 unknown 逐维度收集证据，不擅自判定不适用', () => {
        const plan = buildSkillGenerationPlan(tempProject());
        expect(plan.projectType).toBe('unknown');
        expect(plan.dimensions).toHaveLength(8);
        expect(plan.dimensions.every((dim) => dim.action === 'needs-evidence')).toBe(true);
        expect(plan.warnings.some((warning) => warning.includes('扫描基线'))).toBe(true);
    });

    it('按基线项目类型给出生成 / 证据 / 不适用动作与关注点', () => {
        const root = tempProject();
        fs.mkdirSync(path.join(root, '.iagent'), { recursive: true });
        fs.writeFileSync(
            path.join(root, '.iagent', 'scan-baseline.json'),
            JSON.stringify({
                version: 3,
                projectType: { primary: 'cli-tool', confidence: 'high' },
            }),
            'utf8'
        );
        const plan = buildSkillGenerationPlan(root);
        expect(plan.projectType).toBe('cli-tool');
        expect(plan.source).toBe('scan-baseline');
        const frontend = plan.dimensions.find((dim) => dim.id === 'frontend')!;
        expect(frontend.action).toBe('not-applicable');
        const service = plan.dimensions.find((dim) => dim.id === 'service')!;
        expect(service.action).toBe('needs-evidence');
        const domain = plan.dimensions.find((dim) => dim.id === 'domain')!;
        expect(domain.action).toBe('generate');
        expect(domain.focusPoints.length).toBeGreaterThan(0);
    });

    it('宿主回退目录中已存在的维度技能不会被报告为待生成', () => {
        const root = tempProject();
        const hostDir = path.join(root, '.claude', 'skills', 'domain');
        fs.mkdirSync(hostDir, { recursive: true });
        fs.writeFileSync(
            path.join(hostDir, 'SKILL.md'),
            '---\nname: domain\ndimension: domain\nphases: both\nscope: backend\n---\n# Domain\n',
            'utf8'
        );
        const plan = buildSkillGenerationPlan(root);
        const domain = plan.dimensions.find((dim) => dim.id === 'domain')!;
        expect(domain.action).toBe('generated');
        expect(domain.existing[0]?.path).toContain('.claude/skills/domain/SKILL.md');
    });

    it('已有维度技能时不再要求重复生成，存量技能只报告不删除', () => {
        const root = tempProject();
        fs.mkdirSync(path.join(root, '.iagent', 'skills'), { recursive: true });
        fs.writeFileSync(
            path.join(root, '.iagent', 'skills', 'domain.md'),
            '---\nname: domain\ndimension: domain\nphases: both\nscope: backend\n---\n# Domain\n',
            'utf8'
        );
        fs.writeFileSync(
            path.join(root, '.iagent', 'skills', 'backend-design.md'),
            '---\nname: backend-design\nphases: both\nscope: backend\n---\n# Legacy\n',
            'utf8'
        );
        fs.mkdirSync(path.join(root, '.iagent'), { recursive: true });
        fs.writeFileSync(
            path.join(root, '.iagent', 'skill-coverage.json'),
            JSON.stringify({
                version: 1,
                projectType: 'cli-tool',
                confidence: 'high',
                generatedAt: new Date().toISOString(),
                dimensions: [
                    { id: 'domain', status: 'generated' },
                    { id: 'frontend', status: 'not-applicable' },
                ],
            }),
            'utf8'
        );
        const plan = buildSkillGenerationPlan(root);
        const domain = plan.dimensions.find((dim) => dim.id === 'domain')!;
        expect(domain.action).toBe('generated');
        expect(domain.existing.map((file) => file.name)).toContain('domain');
        expect(plan.legacySkills).toContain('backend-design');
    });
});
