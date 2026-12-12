/**
 * 审查维度单一源测试（变更 upgrade-review-multistage-dimensions）。
 *
 * 覆盖：九维完整性、R5/R6 分列、分级规则、三阶段渲染、适用性判定纯函数。
 */

import { describe, it, expect } from 'vitest';
import {
    REVIEW_APPLICABILITIES,
    REVIEW_DIMENSION_IDS,
    REVIEW_DIMENSIONS,
    REVIEW_DIMENSION_MAP,
    REVIEW_SEVERITIES,
    REVIEW_SEVERITY_IDS,
    REVIEW_STAGES,
    REVIEW_STAGE_THRESHOLDS,
    REVIEW_DIMENSIONS_REFERENCE,
    REVIEW_DIMENSIONS_REFERENCE_FULL,
    renderReviewDimensions,
    renderReviewSection,
    renderReviewSeverities,
    resolveReviewApplicability,
} from '../src/core/templates/review-dimensions.js';

describe('review-dimensions 维度定义', () => {
    it('定义 R1-R9 九个维度且 id 唯一', () => {
        expect(REVIEW_DIMENSIONS).toHaveLength(9);
        expect(REVIEW_DIMENSION_IDS).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9']);
        expect(new Set(REVIEW_DIMENSIONS.map((d) => d.id)).size).toBe(9);
    });

    it('每个维度至少 3 个检查项且带默认分级', () => {
        for (const dimension of REVIEW_DIMENSIONS) {
            expect(dimension.label.length, dimension.id).toBeGreaterThan(0);
            expect(dimension.scope.length, dimension.id).toBeGreaterThan(0);
            expect(dimension.checks.length, dimension.id).toBeGreaterThanOrEqual(3);
            expect(REVIEW_SEVERITY_IDS).toContain(dimension.severityHint);
        }
    });

    it('数据安全（R5）与通用安全（R6）分列且覆盖不同关注点', () => {
        expect(REVIEW_DIMENSION_MAP.get('R5')?.label).toBe('数据安全');
        expect(REVIEW_DIMENSION_MAP.get('R6')?.label).toBe('通用安全');
        expect(REVIEW_DIMENSION_MAP.get('R5')?.scope).toContain('脱敏');
        expect(REVIEW_DIMENSION_MAP.get('R6')?.scope).toContain('注入');
    });

    it('前后端与数据库维度各自独立', () => {
        expect(REVIEW_DIMENSION_MAP.get('R2')?.label).toBe('前端实现');
        expect(REVIEW_DIMENSION_MAP.get('R3')?.label).toBe('后端服务');
        expect(REVIEW_DIMENSION_MAP.get('R4')?.label).toBe('数据库');
    });

    it('安全类维度默认 P0', () => {
        expect(REVIEW_DIMENSION_MAP.get('R5')?.severityHint).toBe('P0');
        expect(REVIEW_DIMENSION_MAP.get('R6')?.severityHint).toBe('P0');
    });

    it('渲染骨架含全部维度 id 与名称', () => {
        const skeleton = renderReviewDimensions();
        for (const dimension of REVIEW_DIMENSIONS) {
            expect(skeleton).toContain(dimension.id);
            expect(skeleton).toContain(dimension.label);
        }
    });
});

describe('review-dimensions 分级规则', () => {
    it('定义 P0/P1/P2 三级且语义齐备', () => {
        expect(REVIEW_SEVERITIES.map((s) => s.id)).toEqual(['P0', 'P1', 'P2']);
        for (const severity of REVIEW_SEVERITIES) {
            expect(severity.label.length).toBeGreaterThan(0);
            expect(severity.meaning.length).toBeGreaterThan(0);
            expect(severity.blocking.length).toBeGreaterThan(0);
        }
    });

    it('阶段阈值：design/implement 为 P0，code 为 P0+P1', () => {
        expect(REVIEW_STAGE_THRESHOLDS.design).toEqual(['P0']);
        expect(REVIEW_STAGE_THRESHOLDS.implement).toEqual(['P0']);
        expect(REVIEW_STAGE_THRESHOLDS.code).toEqual(['P0', 'P1']);
    });

    it('渲染分级表含三级与阻断说明', () => {
        const table = renderReviewSeverities();
        for (const id of REVIEW_SEVERITY_IDS) {
            expect(table).toContain(id);
        }
        expect(table).toContain('阻断');
    });
});

describe('review-dimensions 三阶段渲染', () => {
    it('三阶段均渲染且引用同一维度骨架', () => {
        for (const stage of REVIEW_STAGES) {
            const section = renderReviewSection(stage);
            for (const dimension of REVIEW_DIMENSIONS) {
                expect(section, `${stage}/${dimension.id}`).toContain(dimension.id);
            }
            expect(section).toContain('not-applicable');
        }
    });

    it('三阶段呈现不同的阻断阈值', () => {
        expect(renderReviewSection('design')).toContain('P0');
        expect(renderReviewSection('design')).not.toContain('P0（必须修复） + P1');
        expect(renderReviewSection('code')).toContain('P1（应当修复）');
    });

    it('三阶段呈现不同的接入位置', () => {
        expect(renderReviewSection('design')).toContain('新增用户停点');
        expect(renderReviewSection('implement')).toContain('增量');
        expect(renderReviewSection('code')).toContain('终审');
    });

    it('细则 references 路径与正文非空', () => {
        expect(REVIEW_DIMENSIONS_REFERENCE).toBe('references/review-dimensions.md');
        expect(REVIEW_DIMENSIONS_REFERENCE_FULL.trim().length).toBeGreaterThan(0);
        expect(REVIEW_DIMENSIONS_REFERENCE_FULL).toContain('R1');
        expect(REVIEW_DIMENSIONS_REFERENCE_FULL).toContain('证据与计级');
    });
});

describe('resolveReviewApplicability 适用性判定', () => {
    const statusOf = (plan: ReturnType<typeof resolveReviewApplicability>, id: string) =>
        plan.dimensions.find((d) => d.id === id)?.status;

    it('cli-tool：前端 / 后端 / 数据库判 not-applicable', () => {
        const plan = resolveReviewApplicability('cli-tool');
        expect(statusOf(plan, 'R2')).toBe('not-applicable');
        expect(statusOf(plan, 'R3')).toBe('not-applicable');
        expect(statusOf(plan, 'R4')).toBe('not-applicable');
        expect(statusOf(plan, 'R1')).toBe('applicable');
        expect(statusOf(plan, 'R5')).toBe('applicable');
        expect(plan.fallback).toBe(false);
    });

    it('frontend-app：前端 applicable，后端 not-applicable', () => {
        const plan = resolveReviewApplicability('frontend-app');
        expect(statusOf(plan, 'R2')).toBe('applicable');
        expect(statusOf(plan, 'R3')).toBe('not-applicable');
    });

    it('backend-service：后端与数据库 applicable', () => {
        const plan = resolveReviewApplicability('backend-service');
        expect(statusOf(plan, 'R3')).toBe('applicable');
        expect(statusOf(plan, 'R4')).toBe('applicable');
    });

    it('web-fullstack：全部形态维度 applicable', () => {
        const plan = resolveReviewApplicability('web-fullstack');
        expect(statusOf(plan, 'R2')).toBe('applicable');
        expect(statusOf(plan, 'R3')).toBe('applicable');
        expect(statusOf(plan, 'R4')).toBe('applicable');
        expect(statusOf(plan, 'R5')).toBe('applicable');
    });

    it('unknown 且无 context：全部 conditional + WARN', () => {
        const plan = resolveReviewApplicability('unknown');
        expect(plan.fallback).toBe(true);
        expect(plan.dimensions.every((d) => d.status === 'conditional')).toBe(true);
        expect(plan.warnings.length).toBeGreaterThan(0);
    });

    it('unknown + context：按关键词回退判定', () => {
        const plan = resolveReviewApplicability(null, {
            contextText: '前端 React 页面 + 服务端 Java + MySQL 数据库',
        });
        expect(statusOf(plan, 'R2')).toBe('applicable');
        expect(statusOf(plan, 'R3')).toBe('applicable');
        expect(statusOf(plan, 'R4')).toBe('applicable');
        expect(plan.fallback).toBe(true);
    });

    it('unknown + context 未命中某形态：该维 conditional + WARN', () => {
        const plan = resolveReviewApplicability('unknown', { contextText: '本地命令行工具' });
        expect(statusOf(plan, 'R2')).toBe('conditional');
        expect(plan.warnings.some((w) => w.includes('前端'))).toBe(true);
    });

    it('monorepo 传入 apps：取并集（任一适用即适用）', () => {
        const plan = resolveReviewApplicability('monorepo-multi-app', {
            apps: ['backend-service', 'frontend-app'],
        });
        expect(statusOf(plan, 'R2')).toBe('applicable');
        expect(statusOf(plan, 'R3')).toBe('applicable');
        expect(statusOf(plan, 'R4')).toBe('applicable');
    });

    it('monorepo 并集冲突与 app 顺序无关（applicable 先 / not-applicable 先均记 WARN）', () => {
        for (const apps of [
            ['frontend-app', 'backend-service'] as const,
            ['backend-service', 'frontend-app'] as const,
        ]) {
            const plan = resolveReviewApplicability('monorepo-multi-app', { apps });
            // R3：frontend-app 判 not-applicable、backend-service 判 applicable → 并集取 applicable 且记冲突
            expect(statusOf(plan, 'R3')).toBe('applicable');
            expect(plan.warnings.some((w) => w.includes('R3') && w.includes('冲突'))).toBe(true);
            // R2：frontend-app 判 applicable、backend-service 判 conditional → 无 applicable/not-applicable 冲突
            expect(statusOf(plan, 'R2')).toBe('applicable');
            expect(plan.warnings.some((w) => w.includes('R2') && w.includes('冲突'))).toBe(false);
        }
    });

    it('monorepo 未传 apps：退化静态矩阵 + WARN', () => {
        const plan = resolveReviewApplicability('monorepo-multi-app');
        expect(plan.warnings.some((w) => w.includes('monorepo'))).toBe(true);
        expect(plan.dimensions.every((d) => d.status === 'conditional')).toBe(true);
    });

    it('纯函数：同一输入恒得同一输出', () => {
        const a = resolveReviewApplicability('web-fullstack');
        const b = resolveReviewApplicability('web-fullstack');
        expect(a).toEqual(b);
    });

    it('所有判定结果只含合法取值', () => {
        for (const type of ['cli-tool', 'library', 'frontend-app', 'backend-service', 'web-fullstack', 'legacy-web', 'monorepo-multi-app', 'unknown'] as const) {
            const plan = resolveReviewApplicability(type);
            for (const dimension of plan.dimensions) {
                expect(REVIEW_APPLICABILITIES).toContain(dimension.status);
            }
        }
    });
});
