/**
 * iagent skills 命令：枚举输出与完整性校验（JSON / 文本 / 只读）。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { buildSkillsCommand } from '../src/commands/skills.js';
import { collectProjectSkills, renderScoreText, renderSkillsText } from '../src/core/project-skills.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-skills-cli-'));
}

const VALID = [
    '---',
    'name: backend-design',
    'description: 后端设计实现规范',
    'phases: both',
    'scope: backend',
    'source: distilled',
    '---',
    '## 框架与版本',
    '- Spring（证据：pom.xml:10）',
    '## 目录与分层',
    '- Controller/Service/DAO（证据：src/main/java/App.java:1）',
    '## 设计规范',
    '- 事务边界在 Service（证据：src/main/java/App.java:5）',
    '## 实现规范',
    '- 异常统一 ErrorCode（证据：src/main/java/App.java:9）',
    '## 约定与禁止项',
    '- 禁止跨层调用（证据：src/main/java/App.java:12）',
    '## 证据索引',
    '- pom.xml:10',
    '## 不适用项',
    '- 无',
    '',
].join('\n');

describe('iagent skills 命令', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
        fs.mkdirSync(path.join(projectRoot, '.iagent', 'skills'), { recursive: true });
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'config.yaml'),
            'skills:\n  backend:\n    - backend-design\n    - missing-skill\n',
            'utf8'
        );
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('构造 skills 命令且含 --json', () => {
        const command = buildSkillsCommand();
        expect(command.name()).toBe('skills');
        expect(command.options.some((option) => option.long === '--json')).toBe(true);
    });

    it('JSON 输出含路径 / 哈希 / frontmatter / validation', () => {
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'backend-design.md'), VALID, 'utf8');
        const output = collectProjectSkills(projectRoot);
        const entries = output.groups.flatMap((group) => group.entries);
        const present = entries.find((entry) => entry.name === 'backend-design');
        expect(present?.path).toBe('.iagent/skills/backend-design.md');
        expect(present?.sha256).toHaveLength(12);
        expect(present?.phases).toBe('both');
        expect(present?.validation).toEqual({
            status: 'ok',
            missingSections: [],
            emptySections: [],
            placeholders: [],
            ruleLinesWithoutEvidence: 0,
            nameMismatch: false,
            lines: expect.any(Number),
            uncoveredFocusPoints: [],
            unresolvableAnchors: [],
            outOfRangeAnchors: [],
            score: null,
            passed: null,
            checked: 0,
            defects: [],
            skippedChecks: [],
        });
    });

    it('无配置返回空集合并可渲染「无技能配置」', () => {
        const emptyRoot = makeTempProject();
        try {
            const output = collectProjectSkills(emptyRoot);
            expect(output.groups).toEqual([]);
            expect(renderSkillsText(output)).toContain('无技能配置');
        } finally {
            fs.rmSync(emptyRoot, { recursive: true, force: true });
        }
    });

    it('缺章节判 incomplete', () => {
        const content = VALID.replace('## 实现规范\n- 异常统一 ErrorCode（证据：src/main/java/App.java:9）\n', '');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'backend-design.md'), content, 'utf8');
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.validation?.status).toBe('incomplete');
        expect(entry?.validation?.missingSections).toContain('## 实现规范');
    });

    it('含占位符判 incomplete', () => {
        const content = VALID.replace('## 不适用项\n- 无\n', '## 不适用项\n- TODO\n');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'backend-design.md'), content, 'utf8');
        const entry = collectProjectSkills(projectRoot).groups[0]?.entries[0];
        expect(entry?.validation?.status).toBe('incomplete');
        expect(entry?.validation?.placeholders.length).toBeGreaterThan(0);
    });

    it('不存在条目 validation=null', () => {
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'backend-design.md'), VALID, 'utf8');
        const missing = collectProjectSkills(projectRoot)
            .groups[0]?.entries.find((entry) => entry.name === 'missing-skill');
        expect(missing?.exists).toBe(false);
        expect(missing?.validation).toBeNull();
    });

    it('命令只读：枚举不修改配置与技能文件', () => {
        const skillPath = path.join(projectRoot, '.iagent', 'skills', 'backend-design.md');
        fs.writeFileSync(skillPath, VALID, 'utf8');
        const configPath = path.join(projectRoot, '.iagent', 'config.yaml');
        const configBefore = fs.readFileSync(configPath, 'utf8');
        collectProjectSkills(projectRoot);
        expect(fs.readFileSync(skillPath, 'utf8')).toBe(VALID);
        expect(fs.readFileSync(configPath, 'utf8')).toBe(configBefore);
    });
});

describe('skills --phase / --scope：按阶段与范围筛选', () => {
    let projectRoot: string;

    function skill(name: string, phases: string, scope: string): string {
        return [
            '---',
            `name: ${name}`,
            'description: 测试技能',
            `phases: ${phases}`,
            `scope: ${scope}`,
            'source: distilled',
            '---',
            '## 框架与版本',
            '- Spring（证据：pom.xml:10）',
            '## 目录与分层',
            '- 分层（证据：src/main/java/App.java:1）',
            '## 设计规范',
            '- 规范（证据：src/main/java/App.java:2）',
            '## 实现规范',
            '- 实现（证据：src/main/java/App.java:3）',
            '## 约定与禁止项',
            '- 禁止（证据：src/main/java/App.java:4）',
            '## 证据索引',
            '- pom.xml',
            '## 不适用项',
            '- 无',
            '',
        ].join('\n');
    }

    beforeEach(() => {
        projectRoot = makeTempProject();
        fs.mkdirSync(path.join(projectRoot, '.iagent', 'skills'), { recursive: true });
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'config.yaml'),
            'skills:\n  backend:\n    - be-design\n    - be-impl\n    - be-both\n',
            'utf8'
        );
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'be-design.md'), skill('be-design', 'design', 'backend'), 'utf8');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'be-impl.md'), skill('be-impl', 'implement', 'backend'), 'utf8');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'be-both.md'), skill('be-both', 'both', 'frontend'), 'utf8');
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    function names(output: ReturnType<typeof collectProjectSkills>): string[] {
        return output.groups.flatMap((group) => group.entries).map((entry) => entry.name).sort();
    }

    it('Scenario: 按阶段筛选（implement）', () => {
        const output = collectProjectSkills(projectRoot, undefined, { phase: 'implement' });
        expect(names(output)).toEqual(['be-both', 'be-impl']);
    });

    it('Scenario: 按阶段筛选（design）', () => {
        const output = collectProjectSkills(projectRoot, undefined, { phase: 'design' });
        expect(names(output)).toEqual(['be-both', 'be-design']);
    });

    it('Scenario: 按范围筛选（backend）', () => {
        const output = collectProjectSkills(projectRoot, undefined, { scope: 'backend' });
        expect(names(output)).toEqual(['be-design', 'be-impl']);
    });

    it('Scenario: 无参输出不变', () => {
        const output = collectProjectSkills(projectRoot);
        expect(names(output)).toEqual(['be-both', 'be-design', 'be-impl']);
        // valiation 子对象仍在
        const entry = output.groups[0].entries[0];
        expect(entry).toHaveProperty('validation');
        expect(entry).toHaveProperty('sha256');
    });

    it('命令暴露 --phase / --scope', () => {
        const command = buildSkillsCommand();
        const flags = command.options.map((option) => option.long);
        expect(flags).toContain('--phase');
        expect(flags).toContain('--scope');
    });
});

describe('iagent skills --score（维度技能自校验评分）', () => {
    let projectRoot: string;

    const DIMENSIONED = [
        '---',
        'name: testing',
        'description: 测试策略规范',
        'phases: both',
        'scope: both',
        'dimension: testing',
        'source: distilled',
        '---',
        '## 框架与版本',
        '- Vitest（证据：`package.json:1`）',
        '## 目录与分层',
        '- 测试位于 test/（证据：`package.json:1`）',
        '## 维度关注点',
        '- 测试框架与运行命令（证据：`package.json:1`）',
        '- 测试层级划分（证据：`package.json:1`）',
        '- fixture 与测试数据（证据：`package.json:1`）',
        '- mock 与打桩方式（证据：`package.json:1`）',
        '- 断言风格与命名约定（证据：`package.json:1`）',
        '- 不测清单（证据：`package.json:1`）',
        '## 设计规范',
        '- 每层独立目录（证据：`package.json:1`）',
        '## 实现规范',
        '- 命名 *.test.ts（证据：`package.json:1`）',
        '## 约定与禁止项',
        '- 禁止 sleep（证据：`package.json:1`）',
        '## 证据索引',
        '- package.json:1',
        '## 不适用项',
        '- 无',
        '',
    ].join(String.fromCharCode(10));

    beforeEach(() => {
        projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-skills-score-'));
        fs.mkdirSync(path.join(projectRoot, '.iagent', 'skills'), { recursive: true });
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'config.yaml'),
            ['skills:', '  project:', '    - testing', ''].join(String.fromCharCode(10)),
            'utf8',
        );
        fs.writeFileSync(path.join(projectRoot, 'package.json'), '{"name":"x"}', 'utf8');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'testing.md'), DIMENSIONED, 'utf8');
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('维度技能在 JSON 输出中带评分字段', () => {
        const output = collectProjectSkills(projectRoot);
        const entry = output.groups[0]?.entries[0];
        expect(entry?.validation?.score).not.toBeNull();
        expect(typeof entry?.validation?.score).toBe('number');
        expect(Array.isArray(entry?.validation?.defects)).toBe(true);
    });

    it('侧别技能（无 dimension）不评分', () => {
        const legacy = DIMENSIONED.replace('dimension: testing' + String.fromCharCode(10), '');
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'skills', 'testing.md'), legacy, 'utf8');
        const output = collectProjectSkills(projectRoot);
        const entry = output.groups[0]?.entries[0];
        expect(entry?.validation?.score).toBeNull();
        expect(entry?.validation?.passed).toBeNull();
    });

    it('--score 渲染评分表且含阈值', () => {
        const output = collectProjectSkills(projectRoot);
        const text = renderScoreText(output);
        expect(text).toContain('阈值 90%');
        expect(text).toContain('testing');
    });

    it('无维度技能时 --score 给出明确提示', () => {
        const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-skills-score-empty-'));
        try {
            const output = collectProjectSkills(emptyRoot);
            expect(renderScoreText(output)).toContain('无可评分');
        } finally {
            fs.rmSync(emptyRoot, { recursive: true, force: true });
        }
    });


    it('筛选不改变自校验参与项数（评分可比）', () => {
        // 同一份技能在「无筛选」与「带 dimension 筛选」下必须得到相同的参与项数，
        // 否则两种调用方式的评分百分比不可比（Review W1 回归）。
        const unfiltered = collectProjectSkills(projectRoot);
        const filtered = collectProjectSkills(projectRoot, undefined, { dimension: 'testing' });
        const a = unfiltered.groups.flatMap((g) => g.entries)[0]?.validation;
        const b = filtered.groups.flatMap((g) => g.entries)[0]?.validation;
        expect(a?.checked).toBe(b?.checked);
        expect(a?.score).toBe(b?.score);
    });

    it('命令行注册 --score 选项', () => {
        const command = buildSkillsCommand();
        expect(command.options.some((option) => option.long === '--score')).toBe(true);
    });
});
