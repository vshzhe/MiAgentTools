import { describe, it, expect } from 'vitest';
import {
    PROJECT_CONSTRAINTS_HEADING,
    PROJECT_GROUNDING_DESIGN_HEADING,
    PROJECT_REVIEWED_SUBHEADING,
    validateProjectGrounding,
    type ProjectGroundingAnchorProbe,
} from '../src/core/spec/validation/project-grounding.js';
import type { ParsedChange } from '../src/core/spec/model/artifact-model.js';
import { buildReadiness } from '../src/core/spec/validation/readiness.js';

const PROPOSAL_HEAD = '# Demo\n\n## Why\n\n演示。\n\n';

function proposalWith(section: string): string {
    return `${PROPOSAL_HEAD}${PROJECT_CONSTRAINTS_HEADING}\n\n${section}\n`;
}

const OK_TABLE = [
    '| id | 约束 | 类别 | 文档来源 | 代码证据 | 状态 | 落点 |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    '| C1 | 查询统一走 QueryHelper | 数据访问 | `docs/project/database/数据库.md#SQL 封装` | `src/query.ts:10` | 已落实 | DD1 / 2.1 |',
    '',
    PROJECT_REVIEWED_SUBHEADING,
    '',
    '- `README.md` — 与本次数据访问改动无关',
].join('\n');

const OK_DESIGN = `# Design

## Decisions

### DD1: 复用 QueryHelper

- **选择**: 调用既有查询封装。

${PROJECT_GROUNDING_DESIGN_HEADING}

| 约束 id | 复用点 | 影响文件 | 设计决策 | 任务 id |
| :--- | :--- | :--- | :--- | :--- |
| C1 | QueryHelper / src/query.ts:10 | src/feature.ts | DD1 | 2.1 |

## 实现设计细节

| 功能点 / 节点 | 入口 → 出口调用链 | 接口与数据结构 | 复用点 | 错误 / 事务 | 并发 / 幂等 | 配置 / 兼容 | 可观测性 | 测试策略 | 实现落点 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 查询 | Controller → QueryHelper | DTO | QueryHelper | 无 | 无 | 无 | 日志 | 单测 | src/feature.ts |
`;

const probe: ProjectGroundingAnchorProbe = {
    fileExists: (relative) => relative === 'docs/project/database/数据库.md' || relative === 'README.md',
    lineExists: (relative, line) => relative === 'src/query.ts' && line === 10,
};

const sources = [
    { path: 'README.md', exists: true },
    { path: 'docs/project/database/数据库.md', exists: true },
];

function change(proposalRaw: string | undefined, designRaw?: string, taskIds: string[] = ['2.1']): ParsedChange {
    return {
        changeName: 'demo',
        changeRoot: '/tmp/demo',
        ...(proposalRaw === undefined ? {} : {
            proposal: {
                filePath: 'openspec/changes/demo/proposal.md',
                sections: new Map(),
                whatChanges: [],
                capabilities: [],
                rawContent: proposalRaw,
                diagnostics: [],
            },
        }),
        ...(designRaw === undefined ? {} : {
            design: {
                filePath: 'openspec/changes/demo/design.md',
                sections: new Map(),
                decisions: [],
                rawContent: designRaw,
                diagnostics: [],
            },
        }),
        specs: [],
        tasks: {
            filePath: 'openspec/changes/demo/tasks.md',
            tasks: taskIds.map((id) => ({
                id,
                checked: false,
                description: '实现',
                rawLine: `- [ ] ${id} [代码] 实现`,
                line: 1,
                indent: 0,
                dependencies: [],
                files: [],
                specRefs: [],
                scenarioRefs: [],
                outputs: [],
            })),
            rawContent: '',
            diagnostics: [],
        },
        diagnostics: [],
        warnings: [],
    };
}

describe('项目现实承接就绪门校验（纯函数）', () => {
    it('完整约束表 + 代码锚点 + 任务落点 + design 承接 → pass', () => {
        const result = validateProjectGrounding(change(proposalWith(OK_TABLE), OK_DESIGN), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.status).toBe('pass');
        expect(result.diagnostics).toEqual([]);
    });

    it('无知识源时 skipped（不阻断未初始化项目）', () => {
        const result = validateProjectGrounding(change(proposalWith('无相关约束')), { knowledgeSources: [] });
        expect(result.status).toBe('skipped');
    });

    it('缺少 ## 项目约束 → fail', () => {
        const result = validateProjectGrounding(change(PROPOSAL_HEAD), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.status).toBe('fail');
        expect(result.diagnostics.some((item) => item.code === 'missing-project-constraints')).toBe(true);
    });

    it('存在知识源未声明 → fail', () => {
        const table = OK_TABLE.replace('- `README.md` — 与本次数据访问改动无关', '- `CLAUDE.md` — 无关');
        const result = validateProjectGrounding(change(proposalWith(table), OK_DESIGN), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'undeclared-knowledge-source')).toBe(true);
    });

    it('README.md 不被 docs/project/README.md 子串误判为已声明', () => {
        const table = OK_TABLE.replace('- `README.md` — 与本次数据访问改动无关', '- `docs/project/README.md` — 无关');
        const result = validateProjectGrounding(change(proposalWith(table), OK_DESIGN), {
            knowledgeSources: [
                ...sources,
                { path: 'docs/project/README.md', exists: true },
            ],
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'undeclared-knowledge-source' && item.message.includes('README.md'))).toBe(true);
    });

    it('代码锚点不存在 → fail', () => {
        const table = OK_TABLE.replace('`src/query.ts:10`', '`src/query.ts:99`');
        const result = validateProjectGrounding(change(proposalWith(table), OK_DESIGN), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'invalid-code-anchor')).toBe(true);
    });

    it('落点任务不存在 → fail', () => {
        const table = OK_TABLE.replace('DD1 / 2.1', 'DD1 / 9.9');
        const result = validateProjectGrounding(change(proposalWith(table), OK_DESIGN), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'missing-constraint-task')).toBe(true);
    });

    it('带代码证据约束但缺 design → fail', () => {
        const result = validateProjectGrounding(change(proposalWith(OK_TABLE)), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'missing-grounding-design')).toBe(true);
    });

    it('design 未映射到存在的 DD 决策 → fail', () => {
        const design = OK_DESIGN.replace('DD1: 复用 QueryHelper', 'DD2: 其他决策').replace('| DD1 | 2.1 |', '| DD9 | 2.1 |');
        const result = validateProjectGrounding(change(proposalWith(OK_TABLE), design), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'unknown-design-decision')).toBe(true);
    });

    it('模板注释中的字面量不触发「无相关约束」判定', () => {
        const table = [
            '<!-- 确无相关约束时写固定字面量「无相关约束」 -->',
            '| id | 约束 | 类别 | 文档来源 | 代码证据 | 状态 | 落点 |',
            '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
            '| C1 | 查询统一走 QueryHelper | 数据访问 | `docs/project/database/数据库.md` | `src/query.ts:10` | 已落实 | 2.1 |',
            '',
            PROJECT_REVIEWED_SUBHEADING,
            '- `README.md` — 无关',
        ].join('\n');
        const result = validateProjectGrounding(change(proposalWith(table), OK_DESIGN), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'missing-reviewed-sources')).toBe(false);
    });

    it('接入就绪门第 6 判定：新变更缺约束段 fail，存量为 skipped + WARN', () => {
        const missing = change(PROPOSAL_HEAD, OK_DESIGN);
        const fresh = buildReadiness(missing, {
            created: '2099-01-01',
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(fresh.checks.find((item) => item.id === 'project-grounding')?.status).toBe('fail');
        expect(fresh.diagnostics.some((item) => item.code === 'missing-project-constraints')).toBe(true);

        const legacy = buildReadiness(missing, {
            created: '2020-01-01',
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(legacy.checks.find((item) => item.id === 'project-grounding')?.status).toBe('skipped');
        expect(legacy.legacyWarnings.some((item) => item.code === 'missing-project-constraints-legacy')).toBe(true);

        // 第 6 判定使用独立生效日期（2026-12-31）：在途旧变更不追溯阻断
        const inFlight = buildReadiness(missing, {
            created: '2026-12-15',
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(inFlight.checks.find((item) => item.id === 'project-grounding')?.status).toBe('skipped');
    });

    it('只有表头、既无约束行也无固定字面量 → fail', () => {
        const section = [
            '| id | 约束 | 类别 | 文档来源 | 代码证据 | 状态 | 落点 |',
            '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
            '',
            PROJECT_REVIEWED_SUBHEADING,
            '- `README.md` — 无关',
            '- `docs/project/database/数据库.md` — 无关',
        ].join('\n');
        const result = validateProjectGrounding(change(proposalWith(section)), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'missing-constraint-content')).toBe(true);
    });

    it('无相关约束但不列核对清单 → fail', () => {
        const section = '无相关约束';
        const result = validateProjectGrounding(change(proposalWith(section)), {
            knowledgeSources: sources,
            anchorExists: probe,
        });
        expect(result.diagnostics.some((item) => item.code === 'missing-reviewed-sources')).toBe(true);
    });
});
