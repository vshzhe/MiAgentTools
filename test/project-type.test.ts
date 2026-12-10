/**
 * 项目类型确定性判定（`project-type-detection`）。
 *
 * 断言源为纯函数 `detectProjectType`：无 I/O、无副作用、同输入同输出。
 */

import { describe, it, expect } from 'vitest';
import {
    PROJECT_TYPES,
    detectProjectType,
    type ProjectTypeInput,
} from '../src/core/project-type.js';

/** 构造最小基线输入 */
function inputOf(partial: Partial<NonNullable<ProjectTypeInput['signals']>> & { candidates?: unknown[] } = {}): ProjectTypeInput {
    return {
        signals: {
            build: [],
            skeleton: [],
            config: [],
            routes: [],
            docs: [],
            tests: [],
            languages: [],
            ...partial,
        },
    };
}

describe('项目类型判定：类型集与形状', () => {
    it('类型集恰为 8 个且含 unknown 兜底', () => {
        expect([...PROJECT_TYPES]).toEqual([
            'cli-tool',
            'library',
            'frontend-app',
            'backend-service',
            'web-fullstack',
            'monorepo-multi-app',
            'legacy-web',
            'unknown',
        ]);
    });

    it('输出含 primary / confidence / evidence 三字段', () => {
        const result = detectProjectType(inputOf());
        expect(result).toMatchObject({
            primary: expect.any(String),
            confidence: expect.any(String),
            evidence: expect.any(Array),
        });
    });
});

describe('项目类型判定：各形态命中', () => {
    it('package.json 声明 bin + 只有 JS/TS 源码 → cli-tool（high）', () => {
        const result = detectProjectType(
            inputOf({
                build: [{ file: 'package.json', facts: ['has-bin', 'dep:commander'] }],
                languages: [{ extension: '.ts', count: 30 }],
            }),
        );
        expect(result.primary).toBe('cli-tool');
        expect(result.confidence).toBe('high');
        expect(result.evidence.some((item) => item.signal === 'build' && item.target === 'package.json')).toBe(true);
    });

    it('package.json 无 bin + 只有 JS/TS 源码 → library', () => {
        const result = detectProjectType(
            inputOf({
                build: [{ file: 'package.json', facts: ['dep:lodash'] }],
                languages: [{ extension: '.ts', count: 12 }],
            }),
        );
        expect(result.primary).toBe('library');
    });

    it('前端依赖 + 服务端语言 → web-fullstack', () => {
        const result = detectProjectType(
            inputOf({
                build: [{ file: 'package.json', facts: ['dep:react', 'dep:express'] }],
                languages: [
                    { extension: '.tsx', count: 20 },
                    { extension: '.java', count: 40 },
                ],
                skeleton: [{ path: 'src/main/java', shape: '标准源码根' }],
            }),
        );
        expect(result.primary).toBe('web-fullstack');
        expect(result.evidence.length).toBeGreaterThanOrEqual(2);
    });

    it('仅前端依赖 → frontend-app', () => {
        const result = detectProjectType(
            inputOf({
                build: [{ file: 'package.json', facts: ['dep:vue'] }],
                languages: [{ extension: '.vue', count: 15 }],
            }),
        );
        expect(result.primary).toBe('frontend-app');
    });

    it('仅服务端语言 + 路由 → backend-service', () => {
        const result = detectProjectType(
            inputOf({
                build: [{ file: 'pom.xml', facts: ['dep:spring-boot-starter-web'] }],
                languages: [{ extension: '.java', count: 50 }],
                routes: [{ file: 'web.xml' }],
            }),
        );
        expect(result.primary).toBe('backend-service');
    });

    it('JSP + 传统路由文件 → legacy-web', () => {
        const result = detectProjectType(
            inputOf({
                build: [{ file: 'build.xml', facts: ['build:ant'] }],
                languages: [
                    { extension: '.jsp', count: 10 },
                    { extension: '.java', count: 40 },
                ],
                routes: [{ file: 'WEB-INF/struts-config.xml' }],
            }),
        );
        expect(result.primary).toBe('legacy-web');
    });

    it('workspaces → monorepo-multi-app', () => {
        const result = detectProjectType(
            inputOf({
                build: [{ file: 'package.json', facts: ['has-workspaces', 'dep:react'] }],
                languages: [{ extension: '.tsx', count: 30 }],
            }),
        );
        expect(result.primary).toBe('monorepo-multi-app');
        expect(result.confidence).toBe('high');
    });
});

describe('项目类型判定：输入信号纪律', () => {
    it('依赖候选不参与判定（仅 candidates 时不得得出非 unknown 的具体类型）', () => {
        const result = detectProjectType({
            signals: { build: [], skeleton: [], config: [], routes: [], docs: [], tests: [], languages: [] },
            candidates: [{ kind: 'jar', name: 'spring-webmvc', note: '候选' }],
        });
        expect(result.primary).toBe('unknown');
        expect(result.evidence.every((item) => item.signal !== 'build')).toBe(true);
    });

    it('语言分布参与判定：.java + .jsp + web.xml → legacy-web', () => {
        const result = detectProjectType(
            inputOf({
                languages: [
                    { extension: '.java', count: 5 },
                    { extension: '.jsp', count: 3 },
                ],
                routes: [{ file: 'web.xml' }],
            }),
        );
        expect(result.primary).toBe('legacy-web');
    });

    it('命中信号更多时置信度不低于命中更少', () => {
        const weak = detectProjectType(
            inputOf({
                build: [{ file: 'package.json', facts: ['has-bin'] }],
                languages: [{ extension: '.ts', count: 3 }],
            }),
        );
        const strong = detectProjectType(
            inputOf({
                build: [{ file: 'package.json', facts: ['has-bin'] }],
                languages: [
                    { extension: '.ts', count: 30 },
                    { extension: '.java', count: 2 },
                    { extension: '.tsx', count: 1 },
                ],
                docs: [{ path: 'README.md' }],
            }),
        );
        const rank = { low: 0, medium: 1, high: 2 } as const;
        expect(rank[strong.confidence]).toBeGreaterThanOrEqual(rank[weak.confidence]);
    });
});

describe('项目类型判定：unknown 降级与纯函数性', () => {
    it('弱信号（仅 docs）→ unknown / low', () => {
        const result = detectProjectType(inputOf({ docs: [{ path: 'README.md' }] }));
        expect(result.primary).toBe('unknown');
        expect(result.confidence).toBe('low');
    });

    it('完全空基线 → unknown / low，且不抛错', () => {
        expect(() => detectProjectType({})).not.toThrow();
        expect(detectProjectType({}).primary).toBe('unknown');
    });

    it('纯函数：同输入两次调用结果深度相等', () => {
        const input = inputOf({
            build: [{ file: 'package.json', facts: ['has-bin', 'dep:commander'] }],
            languages: [{ extension: '.ts', count: 9 }],
        });
        expect(detectProjectType(input)).toEqual(detectProjectType(input));
    });
});
