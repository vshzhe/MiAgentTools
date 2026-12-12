/**
 * project-skill-config：项目技能路径解析、frontmatter 与完整性校验。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { selectSkillEntries } from '../src/core/rule-selection.js';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
    collectProjectSkills,
    parseSkillFrontmatter,
    rebuildCoverage,
    renderSkillsText,
    resolveProjectSkillPath,
    validateProjectSkill,
} from '../src/core/project-skills.js';
import { focusPointsOfDimension, reviewCoverage } from '../src/core/skill-coverage.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-skills-'));
}

function skillBody(options: { name?: string; phases?: string; includeImplement?: boolean } = {}): string {
    const name = options.name ?? 'frontend-design';
    const phases = options.phases ?? 'both';
    const lines = [
        '---',
        `name: ${name}`,
        'description: 前端设计实现规范',
        `phases: ${phases}`,
        'scope: frontend',
        'source: distilled',
        '---',
        '## 框架与版本',
        '- Vue 3（证据：package.json:12）',
        '## 目录与分层',
        '- 页面位于 src/views（证据：src/views/Home.vue:1）',
        '## 设计规范',
        '- 每页覆盖 Loading/Empty/Error/Data（证据：docs/project/architecture/技术框架.md）',
    ];
    if (options.includeImplement !== false) {
        lines.push('## 实现规范', '- 组件命名 PascalCase（证据：src/components/App.vue:3）');
    }
    lines.push(
        '## 约定与禁止项',
        '- 禁止直接操作 DOM（证据：src/views/Home.vue:9）',
        '## 证据索引',
        '- package.json:12',
        '## 不适用项',
        options.includeImplement === false ? '- 实现规范：证据不足' : '- 无',
        ''
    );
    return lines.join('\n');
}

describe('项目技能载体', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
        fs.mkdirSync(path.join(projectRoot, '.iagent', 'skills'), { recursive: true });
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'config.yaml'),
            'skills:\n  frontend:\n    - frontend-design\n',
            'utf8'
        );
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('读取有效技能文件并返回元数据', () => {
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'), skillBody(), 'utf8');
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.exists).toBe(true);
        expect(entry?.path).toBe('.iagent/skills/frontend-design.md');
        expect(entry?.sha256).toHaveLength(12);
        expect(entry?.phases).toBe('both');
        expect(entry?.scope).toBe('frontend');
        expect(entry?.source).toBe('distilled');
        expect(entry?.validation?.status).toBe('ok');
    });

    it('frontmatter 非法计为不完整且不猜测阶段', () => {
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'),
            '---\nname: frontend-design\nphases: 未知\n---\n## 框架与版本\n- x\n',
            'utf8'
        );
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.phases).toBeNull();
        expect(entry?.validation?.status).toBe('incomplete');
    });

    it('name 与文件名不一致', () => {
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'),
            skillBody({ name: 'frontend-design-v2' }),
            'utf8'
        );
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.validation?.nameMismatch).toBe(true);
        expect(entry?.validation?.status).toBe('incomplete');
    });

    it('缺少必需章节判 incomplete', () => {
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'),
            ['---', 'name: frontend-design', 'description: x', 'phases: both', 'scope: frontend', 'source: distilled', '---', '## 框架与版本', '- x（证据：package.json:1）'].join('\n'),
            'utf8'
        );
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.validation?.missingSections.length).toBeGreaterThan(0);
        expect(entry?.validation?.status).toBe('incomplete');
    });

    it('占位符判 incomplete', () => {
        const content = skillBody().replace('## 不适用项\n- 无\n', '## 不适用项\n- [待补充]\n');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'), content, 'utf8');
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.validation?.placeholders.length).toBeGreaterThan(0);
        expect(entry?.validation?.status).toBe('incomplete');
    });

    it('拆分产物按 phases 计算必需章节', () => {
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'),
            skillBody({ phases: 'design', includeImplement: false }),
            'utf8'
        );
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.validation?.missingSections).toEqual([]);
        expect(entry?.validation?.status).toBe('ok');
    });

    it('.iagent 优先于宿主目录，且同名冲突不合并', () => {
        fs.mkdirSync(path.join(projectRoot, '.claude', 'skills', 'frontend-design'), { recursive: true });
        fs.writeFileSync(path.join(projectRoot, '.claude', 'skills', 'frontend-design', 'SKILL.md'), skillBody(), 'utf8');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'), skillBody(), 'utf8');
        const resolved = resolveProjectSkillPath(projectRoot, 'frontend-design', [{ skillsDir: '.claude' }]);
        expect(resolved).toBe(path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md'));
        const entry = collectProjectSkills(projectRoot, [{ skillsDir: '.claude' }]).groups[0]?.entries[0];
        expect(entry?.path).toBe('.iagent/skills/frontend-design.md');
    });

    it('回退宿主目录并按工具顺序命中', () => {
        fs.mkdirSync(path.join(projectRoot, '.pi', 'skills', 'frontend-design'), { recursive: true });
        fs.writeFileSync(path.join(projectRoot, '.pi', 'skills', 'frontend-design', 'SKILL.md'), skillBody(), 'utf8');
        const resolved = resolveProjectSkillPath(projectRoot, 'frontend-design', [
            { skillsDir: '.claude' },
            { skillsDir: '.pi' },
        ]);
        expect(resolved).toBe(path.join(projectRoot, '.pi', 'skills', 'frontend-design', 'SKILL.md'));
        const entry = collectProjectSkills(projectRoot, [{ skillsDir: '.claude' }, { skillsDir: '.pi' }]).groups[0]?.entries[0];
        expect(entry?.path).toBe('.pi/skills/frontend-design/SKILL.md');
    });

    it('全部未命中 exists=false 且 validation=null', () => {
        const entry = collectProjectSkills(projectRoot, [{ skillsDir: '.claude' }]).groups[0]?.entries[0];
        expect(entry?.exists).toBe(false);
        expect(entry?.validation).toBeNull();
    });

    it('无配置输出空集合与「无技能配置」文案', () => {
        const emptyRoot = makeTempProject();
        try {
            const output = collectProjectSkills(emptyRoot);
            expect(output.groups).toEqual([]);
            expect(renderSkillsText(output)).toContain('无技能配置');
        } finally {
            fs.rmSync(emptyRoot, { recursive: true, force: true });
        }
    });

    it('parseSkillFrontmatter 读取数组与布尔字段', () => {
        const frontmatter = parseSkillFrontmatter(
            '---\nname: x\nphases: design\nscope: backend\nframeworks: [spring, mybatis]\nsource: user\n---\n'
        );
        expect(frontmatter).toEqual({
            name: 'x',
            phases: 'design',
            scope: 'backend',
            dimension: null,
            frameworks: ['spring', 'mybatis'],
            source: 'user',
        });
    });

    it('parseSkillFrontmatter 读取 dimension：合法收窄、非法降级 null', () => {
        const valid = parseSkillFrontmatter(['---', 'name: testing', 'dimension: testing', '---', ''].join('\n'));
        expect(valid.dimension).toBe('testing');
        const invalid = parseSkillFrontmatter(['---', 'name: ui', 'dimension: ui', '---', ''].join('\n'));
        expect(invalid.dimension).toBeNull();
        const absent = parseSkillFrontmatter(['---', 'name: legacy', '---', ''].join('\n'));
        expect(absent.dimension).toBeNull();
    });

    it('维度技能要求维度关注点章节；存量侧别技能不要求', () => {
        const base = skillBody();
        const dimensioned = parseSkillFrontmatter(['---', 'name: testing', 'phases: both', 'dimension: testing', '---', ''].join(String.fromCharCode(10)));
        const withoutSection = validateProjectSkill('testing', base, dimensioned);
        expect(withoutSection.missingSections).toContain('## 维度关注点');

        const withSection = validateProjectSkill(
            'testing',
            base.replace('## 证据索引', ['## 维度关注点', '- 测试框架（证据：test/a.test.ts:1）', '', '## 证据索引'].join(String.fromCharCode(10))),
            dimensioned,
        );
        expect(withSection.missingSections).not.toContain('## 维度关注点');

        const legacy = parseSkillFrontmatter(['---', 'name: backend-design', 'phases: both', '---', ''].join(String.fromCharCode(10)));
        expect(validateProjectSkill('backend-design', base, legacy).missingSections).toEqual([]);
    });

    it('validateProjectSkill 统计无证据规则行', () => {
        const content = skillBody().replace(
            '- 组件命名 PascalCase（证据：src/components/App.vue:3）',
            '- 组件命名 PascalCase'
        );
        const validation = validateProjectSkill('frontend-design', content, parseSkillFrontmatter(content));
        expect(validation.ruleLinesWithoutEvidence).toBeGreaterThan(0);
        expect(validation.status).toBe('incomplete');
    });

    it('只读：枚举不修改文件', () => {
        const file = path.join(projectRoot, '.iagent', 'skills', 'frontend-design.md');
        fs.writeFileSync(file, skillBody(), 'utf8');
        const before = fs.readFileSync(file, 'utf8');
        collectProjectSkills(projectRoot);
        expect(fs.readFileSync(file, 'utf8')).toBe(before);
    });
});

describe('S2 校验补强：关注点逐条回答与 300 行上限', () => {
    const dimensionBody = (options: { dimension?: string; extraLines?: number; focusLines?: string[] } = {}): string => {
        const lines = [
            '---',
            'name: testing',
            'description: 测试策略规范',
            'phases: both',
            'scope: both',
            'dimension: testing',
            'source: distilled',
            '---',
            '## 框架与版本',
            '- Vitest 3（证据：package.json:20）',
            '## 目录与分层',
            '- 测试位于 test/（证据：test/a.test.ts:1）',
            '## 维度关注点',
            ...(options.focusLines ?? []),
            '## 设计规范',
            '- 每层测试独立目录（证据：test/a.test.ts:1）',
            '## 实现规范',
            '- 命名 *。test.ts（证据：test/a.test.ts:1）',
            '## 约定与禁止项',
            '- 禁止 sleep 等待（证据：test/a.test.ts:9）',
            '## 证据索引',
            '- package.json:20',
            '## 不适用项',
            '- 无',
        ];
        for (let index = 0; index < (options.extraLines ?? 0); index++) {
            lines.push(`- 补充说明行 ${index}（证据：test/a.test.ts:1）`);
        }
        return lines.join(String.fromCharCode(10));
    };

    it('关注点未覆盖 → status=incomplete 并列出未覆盖项', () => {
        const content = dimensionBody({ focusLines: ['- 测试框架与运行命令（证据：package.json:20）'] });
        const validation = validateProjectSkill('testing', content, parseSkillFrontmatter(content));
        expect(validation.uncoveredFocusPoints.length).toBeGreaterThan(0);
        expect(validation.status).toBe('incomplete');
    });

    it('关注点全部覆盖 → 不报未覆盖', () => {
        const focusLines = focusPointsOfDimension('testing').map(
            (point) => `- ${point.split('（')[0]}（证据：test/a.test.ts:1）`,
        );
        const content = dimensionBody({ focusLines: [...focusLines] });
        const validation = validateProjectSkill('testing', content, parseSkillFrontmatter(content));
        expect(validation.uncoveredFocusPoints).toEqual([]);
    });

    it('无证据关注点写入「不适用项」时视为已覆盖', () => {
        const points = focusPointsOfDimension('testing').slice(1);
        const content = dimensionBody({
            focusLines: [`- ${focusPointsOfDimension('testing')[0]}（证据：package.json:20）`],
        }).replace(
            '- 无',
            points.map((point) => `- ${point.split('（')[0]}：本项目无此约定`).join(String.fromCharCode(10)),
        );
        const validation = validateProjectSkill('testing', content, parseSkillFrontmatter(content));
        expect(validation.uncoveredFocusPoints).toEqual([]);
    });

    it('维度技能超 300 行 → status=incomplete', () => {
        const content = dimensionBody({ extraLines: 300 });
        const validation = validateProjectSkill('testing', content, parseSkillFrontmatter(content));
        expect(validation.lines).toBeGreaterThan(300);
        expect(validation.status).toBe('incomplete');
    });

    it('存量技能（无 dimension）不受 300 行与关注点约束', () => {
        const legacy = parseSkillFrontmatter(['---', 'name: backend-design', 'phases: both', '---', ''].join(String.fromCharCode(10)));
        const longLines = Array.from({ length: 400 }, (_unused, index) => `- 补充说明 ${index}（证据：a.java:1）`);
        const longBody = [skillBody(), ...longLines].join(String.fromCharCode(10));
        const validation = validateProjectSkill('backend-design', longBody, legacy);
        expect(validation.uncoveredFocusPoints).toEqual([]);
        expect(validation.lines).toBeGreaterThan(300);
        expect(validation.status).toBe('ok');
    });
});

describe('覆盖清单对账（rebuildCoverage）', () => {
    let root: string;

    beforeEach(() => {
        root = makeTempProject();
        fs.mkdirSync(path.join(root, '.iagent', 'skills'), { recursive: true });
        fs.writeFileSync(
            path.join(root, '.iagent', 'config.yaml'),
            ['skills:', '  frontend:', '    - .iagent/skills/frontend-design.md', ''].join(String.fromCharCode(10)),
            'utf8',
        );
        fs.writeFileSync(path.join(root, '.iagent', 'skills', 'frontend-design.md'), skillBody(), 'utf8');
    });

    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    const writeLedger = (projectType: string): void => {
        fs.writeFileSync(
            path.join(root, '.iagent', 'skill-coverage.json'),
            JSON.stringify({ version: 1, projectType, confidence: 'high', generatedAt: 'x', dimensions: [] }),
            'utf8',
        );
    };

    it('回归：旧 v2 基线（无 projectType）MUST NOT 把已知类型降级为 unknown', () => {
        // v2 基线缺 projectType → 解析为 null；既有清单已有 web-fullstack
        fs.writeFileSync(path.join(root, '.iagent', 'scan-baseline.json'), JSON.stringify({ version: 2 }), 'utf8');
        writeLedger('web-fullstack');
        const result = rebuildCoverage(root);
        expect(result.coverage.projectType).toBe('web-fullstack');
        expect(result.warn).toContain('回退既有清单结论');
        expect(result.coverage.dimensions.some((dim) => dim.status === 'generated')).toBe(false);
    });

    it('基线存在确定性类型时以基线为准', () => {
        fs.writeFileSync(
            path.join(root, '.iagent', 'scan-baseline.json'),
            JSON.stringify({
                version: 3,
                projectType: { primary: 'backend-service', confidence: 'high', evidence: [] },
                signals: {},
            }),
            'utf8',
        );
        writeLedger('web-fullstack');
        expect(rebuildCoverage(root).coverage.projectType).toBe('backend-service');
    });

    it('路径形态条目的产物仍被识别为 legacy（文件存在即可核对）', () => {
        const result = rebuildCoverage(root);
        // frontend-design 无 dimension 字段 → 归 legacy，不写入清单
        expect(result.coverage.dimensions).toEqual([]);
        const review = reviewCoverage(result.coverage, [
            { name: 'frontend-design', path: '.iagent/skills/frontend-design.md', exists: true, dimension: null },
        ]);
        expect(review.legacy).toContain('frontend-design');
    });
});

describe('技能范围筛选与跳过声明（动态加载）', () => {
    it('Scenario: --scope 收窄且 scope 为空的条目不排除', () => {
        const entries = [
            { name: 'a', path: 'a.md', exists: true, phases: 'both', scope: 'backend' },
            { name: 'b', path: 'b.md', exists: true, phases: 'both', scope: 'frontend' },
            { name: 'c', path: 'c.md', exists: true, phases: 'both', scope: null },
        ];
        const result = selectSkillEntries(entries, { scope: 'backend' });
        expect(result.map((entry: { name: string }) => entry.name)).toEqual(['a', 'c']);
    });
});
