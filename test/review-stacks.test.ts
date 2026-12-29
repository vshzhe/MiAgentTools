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

describe('Node 技术栈档案与专项检查项补全', () => {
    const sig = (languages: string[], facts: string[]) => ({
        signals: {
            languages: languages.map((extension) => ({ extension, count: 6 })),
            build: [{ file: 'package.json', facts }],
        },
    });

    it('Angular 项目命中 angular 档案并覆盖模板安全 / 守卫 / DI 检查', () => {
        const result = resolveReviewStacks(sig(['.ts'], ['dep:@angular/core', 'dep:rxjs']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['node-typescript', 'angular']),
        );
        expect(result.checks.R2?.some((check) => check.includes('bypassSecurityTrustHtml'))).toBe(true);
        expect(result.checks.R2?.some((check) => check.includes('[innerHTML]'))).toBe(true);
        expect(result.checks.R2?.some((check) => check.includes('CanActivate'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('providedIn'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('bypassSecurityTrust*'))).toBe(true);
    });

    it('Next.js 项目命中 nextjs（并关联 react / node-typescript）', () => {
        const result = resolveReviewStacks(sig(['.tsx'], ['dep:next']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['node-typescript', 'react', 'nextjs']),
        );
        expect(result.checks.R3?.some((check) => check.includes('Server Actions'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('NEXT_PUBLIC_'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('middleware.ts'))).toBe(true);
    });

    it('Nuxt 项目命中 nuxt（并关联 vue / node-typescript）与 runtimeConfig 检查', () => {
        const result = resolveReviewStacks(sig(['.vue'], ['dep:nuxt']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['node-typescript', 'vue', 'nuxt']),
        );
        expect(result.checks.R3?.some((check) => check.includes('runtimeConfig'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('runtimeConfig.public'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('$fetch'))).toBe(true);
    });

    it('仅 .svelte 文件也关联 node-typescript 并命中 svelte 档案', () => {
        const result = resolveReviewStacks(sig(['.svelte'], ['dep:svelte']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['node-typescript', 'svelte']),
        );
        expect(result.checks.R2?.some((check) => check.includes('{@html}'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('{@html}'))).toBe(true);
    });

    it('仅 .vue 文件（无 .ts/.js）也关联 node-typescript', () => {
        const result = resolveReviewStacks(sig(['.vue'], ['dep:vue']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['node-typescript', 'vue']),
        );
    });

    it('ORM 档案派生：Prisma / TypeORM / Sequelize / Mongoose', () => {
        const prisma = resolveReviewStacks(sig(['.ts'], ['dep:@prisma/client', 'dep:prisma']));
        expect(prisma.stacks.map((stack) => stack.id)).toContain('prisma');
        expect(prisma.checks.R4?.some((check) => check.includes('$queryRawUnsafe'))).toBe(true);
        expect(prisma.checks.R6?.some((check) => check.includes('$queryRawUnsafe'))).toBe(true);

        const typeorm = resolveReviewStacks(
            sig(['.ts'], ['dep:@nestjs/core', 'dep:@nestjs/typeorm', 'dep:typeorm']),
        );
        expect(typeorm.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['nestjs', 'typeorm']),
        );
        expect(typeorm.checks.R4?.some((check) => check.includes('QueryBuilder'))).toBe(true);

        const sequelize = resolveReviewStacks(sig(['.js'], ['dep:sequelize']));
        expect(sequelize.stacks.map((stack) => stack.id)).toContain('sequelize');
        expect(sequelize.checks.R4?.some((check) => check.includes('Sequelize.literal'))).toBe(true);

        const mongoose = resolveReviewStacks(sig(['.ts'], ['dep:mongoose']));
        expect(mongoose.stacks.map((stack) => stack.id)).toContain('mongoose');
        expect(mongoose.checks.R4?.some((check) => check.includes('populate'))).toBe(true);
        expect(mongoose.checks.R6?.some((check) => check.includes('$where'))).toBe(true);
    });

    it('node-typescript 专项检查项覆盖 R1/R3/R5/R6/R7/R8/R9 补全', () => {
        const result = resolveReviewStacks(sig(['.ts'], ['dep:express']));
        expect(result.checks.R1?.some((check) => check.includes('Object.is'))).toBe(true);
        expect(result.checks.R1?.some((check) => check.includes('JSON.parse'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('helmet'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('httpOnly'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('pino'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('NoSQL 注入'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('node-serialize'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('multer'))).toBe(true);
        expect(result.checks.R7?.some((check) => check.includes('内存泄漏'))).toBe(true);
        expect(result.checks.R7?.some((check) => check.includes('worker_threads'))).toBe(true);
        expect(result.checks.R8?.some((check) => check.includes('tsconfig'))).toBe(true);
        expect(result.checks.R8?.some((check) => check.includes('barrel'))).toBe(true);
        expect(result.checks.R9?.some((check) => check.includes('exports'))).toBe(true);
        expect(result.checks.R9?.some((check) => check.includes('peerDependencies'))).toBe(true);
    });

    it('context 回退识别 Angular / Next / Prisma 等关键词', () => {
        const result = resolveReviewStacks({ contextText: 'Angular 前端 + Next.js 门户 + Prisma 数据层' });
        const ids = result.stacks.map((stack) => stack.id);
        expect(ids).toEqual(expect.arrayContaining(['node-typescript', 'angular', 'nextjs', 'prisma']));
        expect(result.warnings.some((warning) => warning.includes('context'))).toBe(true);
    });
});

describe('Python 技术栈档案与专项检查项补全', () => {
    const sig = (facts: string[]) => ({
        signals: {
            languages: [{ extension: '.py', count: 12 }],
            build: [{ file: 'pyproject.toml', facts }],
        },
    });

    it('Django + DRF 项目命中 django / drf 档案并覆盖安全配置与权限检查', () => {
        const result = resolveReviewStacks(sig(['dep:django', 'dep:djangorestframework']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['python', 'django', 'drf']),
        );
        expect(result.checks.R5?.some((check) => check.includes('SESSION_COOKIE_SECURE'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('raw()'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('DEFAULT_PERMISSION_CLASSES'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('AllowAny'))).toBe(true);
    });

    it('FastAPI + Pydantic 项目命中 fastapi / pydantic 档案并覆盖依赖注入与脱敏', () => {
        const result = resolveReviewStacks(sig(['dep:fastapi', 'dep:uvicorn', 'dep:pydantic']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['python', 'fastapi', 'pydantic']),
        );
        expect(result.checks.R3?.some((check) => check.includes('APIRouter'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('Depends'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('response_model'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('UploadFile'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('Field(exclude=True)'))).toBe(true);
    });

    it('Flask + SQLAlchemy / Alembic 项目命中对应档案', () => {
        const result = resolveReviewStacks(sig(['dep:flask', 'dep:flask-sqlalchemy', 'dep:alembic']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['python', 'flask', 'sqlalchemy']),
        );
        expect(result.checks.R3?.some((check) => check.includes('before_request'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('Werkzeug'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('bindparams'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('joinedload'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('Alembic'))).toBe(true);
    });

    it('Celery 项目命中 celery 档案并覆盖序列化 / 重试 / worker 并发', () => {
        const result = resolveReviewStacks(sig(['dep:celery']));
        expect(result.stacks.map((stack) => stack.id)).toContain('celery');
        expect(result.checks.R3?.some((check) => check.includes('transaction.on_commit'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('序列化器固定为 `json`'))).toBe(true);
        expect(result.checks.R7?.some((check) => check.includes('worker_prefetch_multiplier'))).toBe(true);
    });

    it('Python 通用检查项扩展覆盖 R1-R9', () => {
        const result = resolveReviewStacks(sig(['dep:sqlalchemy']));
        expect(result.checks.R1?.some((check) => check.includes('`is` vs `==`'))).toBe(true);
        expect(result.checks.R1?.some((check) => check.includes('`Decimal`'))).toBe(true);
        expect(result.checks.R2?.some((check) => check.includes('Jinja2'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('async def'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('pymongo'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('python-dotenv'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('subprocess'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('defusedxml'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('passlib'))).toBe(true);
        expect(result.checks.R7?.some((check) => check.includes('pandas'))).toBe(true);
        expect(result.checks.R8?.some((check) => check.includes('ruff'))).toBe(true);
        expect(result.checks.R9?.some((check) => check.includes('poetry.lock'))).toBe(true);
        expect(result.checks.R9?.some((check) => check.includes('ASGI'))).toBe(true);
    });

    it('context 回退识别 FastAPI / SQLAlchemy / Celery / Pydantic / DRF 关键词', () => {
        const result = resolveReviewStacks({
            contextText: 'Python FastAPI + SQLAlchemy + Celery + Pydantic + DRF',
        });
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['python', 'fastapi', 'sqlalchemy', 'celery', 'pydantic', 'drf']),
        );
    });
});

describe('Go 技术栈档案与专项检查项补全', () => {
    const sig = (facts: string[]) => ({
        signals: {
            languages: [{ extension: '.go', count: 15 }],
            build: [{ file: 'go.mod', facts }],
        },
    });

    it('Go 项目命中 go 档案并覆盖 R1-R9 专项（错误处理 / 并发 / HTTP / SQL / 安全 / 兼容）', () => {
        const result = resolveReviewStacks(sig(['dep:github.com/gin-gonic/gin', 'dep:gorm.io/gorm', 'dep:github.com/jmoiron/sqlx']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['go', 'gin', 'gorm', 'sqlx']),
        );
        expect(result.checks.R1?.some((check) => check.includes('errors.Is'))).toBe(true);
        expect(result.checks.R1?.some((check) => check.includes('goroutine 泄漏'))).toBe(true);
        expect(result.checks.R2?.some((check) => check.includes('html/template'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('ReadTimeout'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('database/sql'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('json:"-"'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('os/exec'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('govulncheck'))).toBe(true);
        expect(result.checks.R7?.some((check) => check.includes('pprof'))).toBe(true);
        expect(result.checks.R8?.some((check) => check.includes('golangci-lint'))).toBe(true);
        expect(result.checks.R9?.some((check) => check.includes('go.sum'))).toBe(true);
    });

    it('Gin 项目命中 gin 档案并覆盖绑定校验 / 上传 / 信任代理', () => {
        const result = resolveReviewStacks(sig(['dep:github.com/gin-gonic/gin']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(expect.arrayContaining(['go', 'gin']));
        expect(result.checks.R3?.some((check) => check.includes('ShouldBindJSON'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('c.FormFile'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('TrustProxies'))).toBe(true);
    });

    it('Echo / Fiber 项目命中对应档案（版本后缀路径可识别）', () => {
        const echo = resolveReviewStacks(sig(['dep:github.com/labstack/echo/v4']));
        expect(echo.stacks.map((stack) => stack.id)).toContain('echo');
        expect(echo.checks.R3?.some((check) => check.includes('HTTPErrorHandler'))).toBe(true);
        expect(echo.checks.R6?.some((check) => check.includes('echo.Debug'))).toBe(true);

        const fiber = resolveReviewStacks(sig(['dep:github.com/gofiber/fiber/v2']));
        expect(fiber.stacks.map((stack) => stack.id)).toContain('fiber');
        expect(fiber.checks.R3?.some((check) => check.includes('BodyParser'))).toBe(true);
        expect(fiber.checks.R7?.some((check) => check.includes('fasthttp'))).toBe(true);
    });

    it('GORM 项目命中 gorm 档案并覆盖 Raw 参数化 / 事务 / AutoMigrate', () => {
        const result = resolveReviewStacks(sig(['dep:gorm.io/gorm', 'dep:gorm.io/driver/mysql']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(expect.arrayContaining(['go', 'gorm']));
        expect(result.checks.R4?.some((check) => check.includes('Raw'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('Transaction'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('AutoMigrate'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('SQL 注入'))).toBe(true);
    });

    it('sqlx 项目命中 sqlx 档案并覆盖 NamedExec / StructScan / Beginx', () => {
        const result = resolveReviewStacks(sig(['dep:github.com/jmoiron/sqlx']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(expect.arrayContaining(['go', 'sqlx']));
        expect(result.checks.R4?.some((check) => check.includes('NamedExec'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('StructScan'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('Beginx'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('sqlx.In'))).toBe(true);
    });

    it('context 回退识别 Go / Golang 与框架关键词', () => {
        const result = resolveReviewStacks({ contextText: 'Golang + Gin + GORM 后端服务' });
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['go', 'gin', 'gorm']),
        );
        expect(result.warnings.some((warning) => warning.includes('context'))).toBe(true);
    });
});

describe('Rust 技术栈档案与专项检查项补全', () => {
    const sig = (facts: string[]) => ({
        signals: {
            languages: [{ extension: '.rs', count: 15 }],
            build: [{ file: 'Cargo.toml', facts }],
        },
    });

    it('Rust 项目命中 rust 档案并覆盖 R1-R9 专项', () => {
        const result = resolveReviewStacks(sig(['dep:axum', 'dep:sqlx', 'dep:sea-orm']));
        expect(result.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['rust', 'axum', 'rust-sqlx', 'sea-orm']),
        );
        expect(result.checks.R1?.some((check) => check.includes('unwrap()'))).toBe(true);
        expect(result.checks.R1?.some((check) => check.includes('transmute'))).toBe(true);
        expect(result.checks.R2?.some((check) => check.includes('askama'))).toBe(true);
        expect(result.checks.R3?.some((check) => check.includes('tower'))).toBe(true);
        expect(result.checks.R4?.some((check) => check.includes('query!'))).toBe(true);
        expect(result.checks.R5?.some((check) => check.includes('skip_serializing'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('cargo audit'))).toBe(true);
        expect(result.checks.R6?.some((check) => check.includes('zip slip'))).toBe(true);
        expect(result.checks.R7?.some((check) => check.includes('tokio::select!'))).toBe(true);
        expect(result.checks.R8?.some((check) => check.includes('clippy'))).toBe(true);
        expect(result.checks.R9?.some((check) => check.includes('rust-version'))).toBe(true);
    });

    it('Axum / Actix Web / Diesel / SeaORM 项目命中对应档案', () => {
        const axum = resolveReviewStacks(sig(['dep:axum']));
        expect(axum.stacks.map((stack) => stack.id)).toEqual(expect.arrayContaining(['rust', 'axum']));
        expect(axum.checks.R3?.some((check) => check.includes('route_layer'))).toBe(true);
        expect(axum.checks.R6?.some((check) => check.includes('serve_dir'))).toBe(true);

        const actix = resolveReviewStacks(sig(['dep:actix-web']));
        expect(actix.stacks.map((stack) => stack.id)).toContain('actix-web');
        expect(actix.checks.R3?.some((check) => check.includes('ResponseError'))).toBe(true);
        expect(actix.checks.R6?.some((check) => check.includes('NamedFile'))).toBe(true);

        const diesel = resolveReviewStacks(sig(['dep:diesel']));
        expect(diesel.stacks.map((stack) => stack.id)).toEqual(expect.arrayContaining(['rust', 'diesel']));
        expect(diesel.checks.R4?.some((check) => check.includes('sql_query'))).toBe(true);

        const seaOrm = resolveReviewStacks(sig(['dep:sea-orm']));
        expect(seaOrm.stacks.map((stack) => stack.id)).toEqual(expect.arrayContaining(['rust', 'sea-orm']));
        expect(seaOrm.checks.R4?.some((check) => check.includes('find_with_related'))).toBe(true);
        expect(seaOrm.checks.R4?.some((check) => check.includes('insert_many'))).toBe(true);
    });

    it('Cargo 的 sqlx 命中 rust-sqlx 而不误命中 Go 的 sqlx 档案', () => {
        const result = resolveReviewStacks(sig(['dep:sqlx']));
        const ids = result.stacks.map((stack) => stack.id);
        expect(ids).toEqual(expect.arrayContaining(['rust', 'rust-sqlx']));
        expect(ids).not.toContain('sqlx');
        expect(ids).not.toContain('go');
    });

    it('context 回退区分 Rust SQLx 与 Go SQLx（修复跨语言误匹配）', () => {
        const rust = resolveReviewStacks({ contextText: 'Rust + Axum + SQLx 后端服务' });
        expect(rust.stacks.map((stack) => stack.id)).toEqual(
            expect.arrayContaining(['rust', 'axum', 'rust-sqlx']),
        );
        expect(rust.stacks.map((stack) => stack.id)).not.toContain('go');
        expect(rust.stacks.map((stack) => stack.id)).not.toContain('sqlx');

        const go = resolveReviewStacks({ contextText: 'Go + SQLx 后端服务' });
        expect(go.stacks.map((stack) => stack.id)).toEqual(expect.arrayContaining(['go', 'sqlx']));
        expect(go.stacks.map((stack) => stack.id)).not.toContain('rust');
        expect(go.stacks.map((stack) => stack.id)).not.toContain('rust-sqlx');
    });
});
