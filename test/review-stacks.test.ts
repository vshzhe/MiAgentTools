/**
 * 技术栈审查档案单测（变更 enhance-review-stack-adaptation）。
 *
 * 覆盖：确定性派生（languages / build facts / context 回退 / 未知栈 / candidates 忽略）、
 * 审查适用性计划合并（cli-tool 裁剪 / monorepo 并集冲突 / 未知栈不误判）、
 * references 渲染与安全边界。
 */

import { describe, it, expect } from 'vitest';
import {
    REVIEW_STACK_PROFILES,
    renderReviewStackChecks,
    renderReviewStackMapping,
    renderReviewStacksReference,
    resolveReviewStacks,
} from '../src/core/templates/review-stacks.js';
import {
    REVIEW_DIMENSIONS_REFERENCE_FULL,
    resolveReviewPlan,
} from '../src/core/templates/review-dimensions.js';

const javaBaseline = {
    signals: {
        languages: [{ extension: '.java', count: 10 }],
        build: [{ file: 'pom.xml', facts: ['dep:spring-boot-starter-web', 'dep:mybatis'] }],
    },
};

describe('resolveReviewStacks 技术栈派生', () => {
    it('Java 项目派生 Java / Spring Boot / MyBatis 技术栈档案', () => {
        const result = resolveReviewStacks(javaBaseline);
        const ids = result.stacks.map((stack) => stack.id);
        expect(ids).toEqual(expect.arrayContaining(['java', 'spring-boot', 'mybatis']));
        expect(result.checks.R3?.some((check) => check.includes('MVC'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('#{}'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('反序列化'))).toBe(true);
    });

    it('同输入两次调用结果完全一致（纯函数确定性）', () => {
        const first = resolveReviewStacks(javaBaseline);
        const second = resolveReviewStacks(javaBaseline);
        expect(second).toEqual(first);
    });

    it('基线缺失时回退 context 关键词并记 WARN', () => {
        const result = resolveReviewStacks({ contextText: 'Java Spring MySQL 项目' });
        expect(result.stacks.map((stack) => stack.id)).toContain('java');
        expect(result.warnings.some((warning) => warning.includes('context'))).toBe(true);
    });

    it('未知技术栈返回空档案且 warnings 非空', () => {
        const result = resolveReviewStacks({});
        expect(result.stacks).toEqual([]);
        expect(result.checks).toEqual({});
        expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('candidates（jar 候选）不参与技术栈派生', () => {
        const result = resolveReviewStacks({
            candidates: [{ kind: 'jar', name: 'spring-core.jar', note: '候选' }],
        });
        expect(result.stacks).toEqual([]);
    });
});

describe('resolveReviewPlan 审查适用性计划', () => {
    const statusOf = (plan: ReturnType<typeof resolveReviewPlan>, id: string) =>
        plan.applicability.dimensions.find((dimension) => dimension.id === id)?.status;

    it('cli-tool 项目过滤 not-applicable 维度的栈检查项', () => {
        const plan = resolveReviewPlan('cli-tool', {
            stackInput: {
                signals: {
                    languages: [{ extension: '.ts', count: 5 }],
                    build: [{ file: 'package.json', facts: ['has-bin'] }],
                },
            },
        });
        expect(statusOf(plan, 'R2')).toBe('not-applicable');
        expect(statusOf(plan, 'R3')).toBe('not-applicable');
        expect(statusOf(plan, 'R4')).toBe('not-applicable');
        expect(plan.stackChecks.R2).toBeUndefined();
        expect(plan.stackChecks.R3).toBeUndefined();
        expect(plan.stackChecks.R6?.length).toBeGreaterThan(0);
    });

    it('monorepo 多栈取并集并记录适用性冲突 WARN', () => {
        const plan = resolveReviewPlan('monorepo-multi-app', {
            apps: ['backend-service', 'frontend-app'],
            stackInput: {
                signals: {
                    languages: [
                        { extension: '.java', count: 3 },
                        { extension: '.vue', count: 2 },
                    ],
                },
            },
        });
        expect(statusOf(plan, 'R2')).toBe('applicable');
        expect(plan.stacks.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['java', 'vue']),
        );
        expect(plan.warnings.some((warning) => warning.includes('冲突'))).toBe(true);
        expect(plan.stackChecks.R2?.some((check) => check.includes('v-html'))).toBe(true);
    });

    it('未知栈不误判维度 not-applicable 并记 WARN', () => {
        const plan = resolveReviewPlan('backend-service', { stackInput: {} });
        expect(statusOf(plan, 'R3')).toBe('applicable');
        expect(statusOf(plan, 'R4')).toBe('applicable');
        expect(plan.stacks.stacks).toEqual([]);
        expect(plan.warnings.some((warning) => warning.includes('技术栈'))).toBe(true);
    });
});

describe('技术栈检查项渲染与安全边界', () => {
    it('references 含映射表与技术栈检查项', () => {
        const ref = REVIEW_DIMENSIONS_REFERENCE_FULL;
        expect(ref).toContain('技术栈审查档案');
        expect(ref).toContain('| 栈 id | 名称 | 命中信号 | 覆盖内容 |');
        expect(ref).toContain('java');
        expect(ref).toContain('node-typescript');
        expect(ref).toContain('python');
        expect(ref).toContain('MyBatis');
        expect(ref).toContain('R6');
        expect(renderReviewStackMapping()).toContain('`mybatis`');
        expect(renderReviewStackChecks()).toContain('### java Java 通用');
        expect(renderReviewStacksReference()).toContain('安全边界');
        expect(REVIEW_STACK_PROFILES.length).toBeGreaterThan(0);
    });

    it('渲染结果不含凭据值或可直接复现的攻击载荷样例', () => {
        const ref = REVIEW_DIMENSIONS_REFERENCE_FULL;
        expect(ref).not.toMatch(/password\s*=\s*['"][^'"]+['"]/i);
        expect(ref).not.toMatch(/token\s*=\s*['"][^'"]{8,}['"]/i);
        expect(ref).not.toContain('<script>');
        expect(ref).not.toContain('Runtime.getRuntime().exec(');
        expect(ref).toContain('MUST NOT 写入凭据值或可直接复现的攻击载荷');
    });
});

describe('Java 技术栈派生漏判回归（starter / BOM / 同族构件）', () => {
    const javaOnly = { extension: '.java', count: 9 };
    const baselineWith = (facts: string[]) => ({
        signals: { languages: [javaOnly], build: [{ file: 'pom.xml', facts }] },
    });

    it('仅 spring-boot-starter-data-jpa：同时命中 java / spring-boot / jpa', () => {
        const result = resolveReviewStacks(baselineWith(['dep:spring-boot-starter-data-jpa']));
        const ids = result.stacks.map((stack) => stack.id);
        expect(ids).toEqual(expect.arrayContaining(['java', 'spring-boot', 'jpa']));
        expect(result.checks.R3?.some((check) => check.includes('@RestController'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('@Entity'))).toBe(true);
    });

    it('仅 spring-boot-dependencies（BOM）：命中 spring-boot', () => {
        const result = resolveReviewStacks(baselineWith(['dep:spring-boot-dependencies']));
        expect(result.stacks.map((stack) => stack.id)).toContain('spring-boot');
    });

    it('仅 spring-boot-starter-webflux：命中 spring-boot', () => {
        const result = resolveReviewStacks(baselineWith(['dep:spring-boot-starter-webflux']));
        expect(result.stacks.map((stack) => stack.id)).toContain('spring-boot');
    });

    it('spring-boot-starter-security：命中 spring-boot（Spring Security 过滤器链检查可用）', () => {
        const result = resolveReviewStacks(baselineWith(['dep:spring-boot-starter-security']));
        expect(result.stacks.map((stack) => stack.id)).toContain('spring-boot');
        expect(result.checks.R3?.some((check) => check.includes('Spring Security'))).toBe(true);
    });

    it('mybatis 同族 starter（mybatis-spring-boot-starter / mybatis-plus-boot-starter）命中 mybatis', () => {
        for (const fact of ['dep:mybatis-spring-boot-starter', 'dep:mybatis-plus-boot-starter']) {
            const result = resolveReviewStacks(baselineWith([fact]));
            expect(result.stacks.map((stack) => stack.id), fact).toEqual(
                expect.arrayContaining(['java', 'spring-boot', 'mybatis']),
            );
        }
    });

    it('hibernate-validator 不误判为 jpa，spring-webmvc 项目不误判为 spring-boot', () => {
        const result = resolveReviewStacks(
            baselineWith(['dep:spring-webmvc', 'dep:hibernate-validator']),
        );
        const ids = result.stacks.map((stack) => stack.id);
        expect(ids).toContain('spring-mvc');
        expect(ids).not.toContain('spring-boot');
        expect(ids).not.toContain('jpa');
    });
});

describe('Java 专项检查项补全（模板转义 / 异步 / 执行计划 / 表达式注入等）', () => {
    const javaBaseline = {
        signals: {
            languages: [{ extension: '.java', count: 9 }],
            build: [{ file: 'pom.xml', facts: ['dep:spring-boot-starter-web'] }],
        },
    };

    it('Java 栈 R2 覆盖 Thymeleaf 与 FreeMarker / Velocity 模板转义', () => {
        const result = resolveReviewStacks(javaBaseline);
        expect(result.checks.R2?.some((check) => check.includes('Thymeleaf') && check.includes('th:utext'))).toBe(true);
        expect(result.checks.R2?.some((check) => check.includes('FreeMarker') && check.includes('<#escape>'))).toBe(true);
    });

    it('Java 栈 R3 覆盖 @Async / @Scheduled、Spring Bean 循环依赖与统一响应体', () => {
        const result = resolveReviewStacks(javaBaseline);
        expect(result.checks.R3?.some((check) => check.includes('@Async') && check.includes('@Scheduled'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('Spring Bean') && check.includes('@Lazy'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('@RestControllerAdvice'))).toBe(true);
    });

    it('Java 栈 R4 覆盖批量 DML、执行计划与缓存 / 乐观锁', () => {
        const result = resolveReviewStacks(javaBaseline);
        expect(result.checks.R4?.some((check) => check.includes('JDBC batch'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('EXPLAIN'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('flushCache') && check.includes('@Version'))).toBe(true);
    });

    it('Java 栈 R6 覆盖 SpEL / OGNL 表达式注入、CSRF / 会话固定与模板路径', () => {
        const result = resolveReviewStacks(javaBaseline);
        expect(result.checks.R6?.some((check) => check.includes('SpEL') && check.includes('OGNL'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('CSRF') && check.includes('sessionFixation'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('模板路径'))).toBe(true);
    });

    it('Java 栈 R7 覆盖连接池与并行流；Spring Boot R6 覆盖错误页信息泄露', () => {
        const result = resolveReviewStacks(javaBaseline);
        expect(result.checks.R7?.some((check) => check.includes('HikariCP'))).toBe(true);
        expect(result.checks.R7?.some((check) => check.includes('Stream.parallel'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('include-stacktrace'))).toBe(true);
        expect(REVIEW_DIMENSIONS_REFERENCE_FULL).toContain('th:utext');
    });
});
