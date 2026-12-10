/**
 * 覆盖矩阵与覆盖清单（`skill-coverage-matrix`）。
 *
 * 断言源：`resolveCoverage`（纯函数）、`writeCoverage` / `readCoverage`（文件）、
 * `reviewCoverage`（纯函数）、维度定义与关注点。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    COVERAGE_RELATIVE_PATH,
    COVERAGE_VERSION,
    SKILL_DIMENSION_DEFS,
    SKILL_DIMENSIONS,
    dimensionOfSkillName,
    readCoverage,
    resolveCoverage,
    reviewCoverage,
    writeCoverage,
    type SkillCoverage,
} from '../src/core/skill-coverage.js';
import { PROJECT_TYPES } from '../src/core/project-type.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-coverage-'));
}

describe('维度集合定义', () => {
    it('维度恰为 8 个且 id 唯一', () => {
        expect(SKILL_DIMENSIONS).toHaveLength(8);
        expect(new Set(SKILL_DIMENSIONS).size).toBe(8);
        expect([...SKILL_DIMENSIONS]).toEqual([
            'domain',
            'architecture',
            'data-contracts',
            'frontend',
            'service',
            'integration',
            'testing',
            'build-release',
        ]);
        expect(SKILL_DIMENSION_DEFS.map((dim) => dim.id)).toEqual([...SKILL_DIMENSIONS]);
    });

    it('每个维度带 ≥2 条关注点且关注点非空', () => {
        for (const dim of SKILL_DIMENSION_DEFS) {
            expect(dim.focusPoints.length, dim.id).toBeGreaterThanOrEqual(2);
            for (const point of dim.focusPoints) {
                expect(point.trim().length, `${dim.id}: ${point}`).toBeGreaterThan(4);
            }
        }
    });

    it('执行者划分固定：frontend / service 归生成侧，其余归 project-init', () => {
        const owners = Object.fromEntries(SKILL_DIMENSION_DEFS.map((dim) => [dim.id, dim.owner]));
        expect(owners.frontend).toBe('frontend-skill-gen');
        expect(owners.service).toBe('backend-skill-gen');
        for (const id of ['domain', 'architecture', 'data-contracts', 'integration', 'testing', 'build-release']) {
            expect(owners[id], id).toBe('project-init');
        }
    });

    it('文件名主干部位映射：<dimension> / -design / -implement', () => {
        expect(dimensionOfSkillName('testing')).toBe('testing');
        expect(dimensionOfSkillName('testing-design')).toBe('testing');
        expect(dimensionOfSkillName('testing-implement')).toBe('testing');
        expect(dimensionOfSkillName('frontend-design')).toBe('frontend');
        expect(dimensionOfSkillName('backend-design')).toBeNull();
    });
});

describe('覆盖矩阵（项目类型到维度适用性）', () => {
    it('纯 CLI 项目：frontend 不适用且有依据', () => {
        const plan = resolveCoverage('cli-tool');
        const frontend = plan.dimensions.find((dim) => dim.id === 'frontend');
        expect(frontend?.status).toBe('not-applicable');
        expect(frontend?.reason?.length).toBeGreaterThan(4);
        expect(plan.fallback).toBe(false);
    });

    it('全栈项目：核心维度全部适用', () => {
        const plan = resolveCoverage('web-fullstack');
        const byId = Object.fromEntries(plan.dimensions.map((dim) => [dim.id, dim]));
        for (const id of ['frontend', 'service', 'data-contracts', 'architecture', 'testing', 'build-release']) {
            expect(byId[id].status, id).toBe('applicable');
        }
    });

    it('库项目：frontend 与 service 均不适用', () => {
        const plan = resolveCoverage('library');
        const byId = Object.fromEntries(plan.dimensions.map((dim) => [dim.id, dim]));
        expect(byId.frontend.status).toBe('not-applicable');
        expect(byId.service.status).toBe('not-applicable');
    });

    it('monorepo：条件适用（按 app 判定）', () => {
        const plan = resolveCoverage('monorepo-multi-app');
        expect(plan.dimensions.some((dim) => dim.status === 'conditional')).toBe(true);
    });

    it('未知类型 / null：回退通用维度集（全部 conditional + fallback）', () => {
        for (const value of ['unknown', null, undefined] as const) {
            const plan = resolveCoverage(value as never);
            expect(plan.fallback).toBe(true);
            expect(plan.dimensions).toHaveLength(8);
            expect(plan.dimensions.every((dim) => dim.status === 'conditional')).toBe(true);
        }
    });

    it('矩阵为纯函数：同类型两次结果深度相等', () => {
        for (const type of PROJECT_TYPES) {
            expect(resolveCoverage(type)).toEqual(resolveCoverage(type));
        }
    });

    it('矩阵覆盖全部项目类型且每维度都有结论', () => {
        for (const type of PROJECT_TYPES) {
            const plan = resolveCoverage(type);
            expect(plan.dimensions, type).toHaveLength(8);
            for (const dim of plan.dimensions) {
                expect(['applicable', 'not-applicable', 'conditional']).toContain(dim.status);
                expect(dim.focusPoints.length, `${type}/${dim.id}`).toBeGreaterThanOrEqual(2);
            }
        }
    });
});

describe('覆盖清单：落盘与读取', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    const sample = (): SkillCoverage => ({
        version: COVERAGE_VERSION,
        projectType: 'web-fullstack',
        confidence: 'high',
        generatedAt: '2026-12-10T00:00:00.000Z',
        dimensions: [
            { id: 'service', status: 'generated', path: '.iagent/skills/service.md' },
            { id: 'frontend', status: 'generated', path: '.iagent/skills/frontend.md' },
            { id: 'domain', status: 'not-applicable', reason: '无领域实体证据' },
        ],
    });

    it('落盘结构稳定：维度按固定顺序输出', () => {
        expect(writeCoverage(projectRoot, sample())).toBeNull();
        const raw = fs.readFileSync(path.join(projectRoot, COVERAGE_RELATIVE_PATH), 'utf8');
        const parsed = JSON.parse(raw) as SkillCoverage;
        expect(parsed.version).toBe(COVERAGE_VERSION);
        expect(parsed.projectType).toBe('web-fullstack');
        // 固定顺序：domain 在 frontend / service 之前；frontend 在 service 之前
        expect(parsed.dimensions.map((dim) => dim.id)).toEqual(['domain', 'frontend', 'service']);
        expect(raw.endsWith('\n')).toBe(true);
    });

    it('读取：缺失返回 null（不抛错）', () => {
        expect(readCoverage(projectRoot)).toBeNull();
    });

    it('读取：不可解析返回 null（不抛错）', () => {
        fs.mkdirSync(path.join(projectRoot, '.iagent'), { recursive: true });
        fs.writeFileSync(path.join(projectRoot, COVERAGE_RELATIVE_PATH), '{ not json', 'utf8');
        expect(readCoverage(projectRoot)).toBeNull();
    });

    it('读取：过滤非法维度与非法状态', () => {
        fs.mkdirSync(path.join(projectRoot, '.iagent'), { recursive: true });
        fs.writeFileSync(
            path.join(projectRoot, COVERAGE_RELATIVE_PATH),
            JSON.stringify({
                version: 1,
                projectType: 'cli-tool',
                confidence: 'medium',
                generatedAt: 'x',
                dimensions: [
                    { id: 'ui', status: 'generated' },
                    { id: 'testing', status: 'bogus' },
                    { id: 'testing', status: 'generated', path: 'a.md' },
                ],
            }),
            'utf8',
        );
        const coverage = readCoverage(projectRoot);
        expect(coverage?.dimensions).toEqual([{ id: 'testing', status: 'generated', path: 'a.md' }]);
    });

    it('读取：非法 projectType 降级 unknown（矩阵不越界）', () => {
        fs.mkdirSync(path.join(projectRoot, '.iagent'), { recursive: true });
        fs.writeFileSync(
            path.join(projectRoot, COVERAGE_RELATIVE_PATH),
            JSON.stringify({ version: 1, projectType: 'not-a-type', confidence: 'bogus', generatedAt: 'x', dimensions: [] }),
            'utf8',
        );
        const coverage = readCoverage(projectRoot);
        expect(coverage?.projectType).toBe('unknown');
        expect(coverage?.confidence).toBe('low');
        const review = reviewCoverage(coverage, []);
        expect(review.projectType).toBe('unknown');
    });

    it('写失败不抛错且返回 WARN 文本', () => {
        // 用文件占位 .iagent 目录，使 mkdir 失败
        fs.writeFileSync(path.join(projectRoot, '.iagent'), 'x', 'utf8');
        const warn = writeCoverage(projectRoot, sample());
        expect(warn).not.toBeNull();
        expect(warn).toMatch(/覆盖清单写入失败/);
    });
});

describe('覆盖复核（确定性）', () => {
    it('适用维度缺少产物 → missing', () => {
        const coverage: SkillCoverage = {
            version: 1,
            projectType: 'web-fullstack',
            confidence: 'high',
            generatedAt: 'x',
            dimensions: [{ id: 'frontend', status: 'generated', path: '.iagent/skills/frontend.md' }],
        };
        const review = reviewCoverage(coverage, [
            { name: 'frontend', path: '.iagent/skills/frontend.md', exists: true, dimension: 'frontend' },
        ]);
        expect(review.expected).toContain('frontend');
        expect(review.missing).toContain('data-contracts');
        expect(review.missing).toContain('service');
    });

    it('不适用维度有依据 → notApplicable，不计 missing', () => {
        const coverage: SkillCoverage = {
            version: 1,
            projectType: 'cli-tool',
            confidence: 'high',
            generatedAt: 'x',
            dimensions: [{ id: 'frontend', status: 'not-applicable', reason: '无 UI 信号' }],
        };
        const review = reviewCoverage(coverage, []);
        expect(review.notApplicable).toContain('frontend');
        expect(review.missing).not.toContain('frontend');
    });

    it('存量侧别技能归入 legacy，不计 expected / missing', () => {
        const coverage: SkillCoverage = {
            version: 1,
            projectType: 'cli-tool',
            confidence: 'high',
            generatedAt: 'x',
            dimensions: [],
        };
        const review = reviewCoverage(coverage, [
            { name: 'backend-design', path: '.iagent/skills/backend-design.md', exists: true, dimension: null },
            { name: 'backend-implement', path: '.iagent/skills/backend-implement.md', exists: true, dimension: null },
        ]);
        expect(review.legacy).toEqual(['backend-design', 'backend-implement']);
        expect(review.expected).toEqual([]);
        expect(review.missing).not.toContain('backend-design' as never);
    });

    it('覆盖清单缺失 → 降级为按存在性复核并给出 notice', () => {
        const review = reviewCoverage(null, [
            { name: 'testing', path: 'a.md', exists: true, dimension: 'testing' },
        ]);
        expect(review.notices.length).toBeGreaterThan(0);
        expect(review.missing).toEqual([]);
        expect(review.expected).toContain('testing');
    });

    it('条件维度未生成 → 记 notice，不报 missing', () => {
        const coverage: SkillCoverage = {
            version: 1,
            projectType: 'cli-tool',
            confidence: 'high',
            generatedAt: 'x',
            dimensions: [],
        };
        const review = reviewCoverage(coverage, []);
        expect(review.missing).not.toContain('service' as never);
        expect(review.notices.some((notice) => notice.includes('service'))).toBe(true);
    });
});
