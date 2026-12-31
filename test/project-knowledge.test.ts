import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    collectProjectKnowledge,
    parseKnowledgeHeadings,
    renderKnowledgeText,
    PROJECT_KNOWLEDGE_DOCS,
} from '../src/core/project-knowledge.js';

function write(root: string, relative: string, content: string): void {
    const abs = path.join(root, ...relative.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
}

describe('项目知识源枚举（iagent knowledge 核心）', () => {
    let root: string;

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-knowledge-'));
    });

    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    it('枚举 README / CLAUDE / AGENTS / docs/project 五类与标题行号', () => {
        write(root, 'README.md', '# Demo\n\n## 运行\n');
        write(root, 'CLAUDE.md', '# 规则\n');
        write(root, 'AGENTS.md', '# 导航\n');
        write(root, PROJECT_KNOWLEDGE_DOCS.index, [
            '| 类型 | 路径 | 状态 |',
            '| --- | --- | --- |',
            `| 数据库 | \`${PROJECT_KNOWLEDGE_DOCS.database}\` | 已生成 |`,
            '| API 规范 | API规范.md | 不适用（无对外接口） |',
        ].join('\n'));
        write(root, PROJECT_KNOWLEDGE_DOCS.database, '# 数据库\n\n## SQL 封装\n\n所有查询走 QueryHelper。\n');
        write(root, PROJECT_KNOWLEDGE_DOCS.architecture, '# 技术框架\n\n## 分层\n');

        const output = collectProjectKnowledge(root);
        const byPath = new Map(output.sources.map((source) => [source.path, source]));

        expect(byPath.get('README.md')?.exists).toBe(true);
        expect(byPath.get('README.md')?.headings.map((item) => item.text)).toContain('运行');
        expect(byPath.get(PROJECT_KNOWLEDGE_DOCS.database)?.status).toBe('generated');
        expect(byPath.get(PROJECT_KNOWLEDGE_DOCS.database)?.headings).toContainEqual({
            level: 2,
            text: 'SQL 封装',
            line: 3,
        });
        expect(byPath.get(PROJECT_KNOWLEDGE_DOCS.api)?.exists).toBe(false);
        expect(byPath.get(PROJECT_KNOWLEDGE_DOCS.api)?.status).toBe('not-applicable');
        expect(byPath.get('CLAUDE.md')?.exists).toBe(true);
        expect(byPath.get('AGENTS.md')?.exists).toBe(true);
    });

    it('索引标记已生成但文件缺失：状态以磁盘为准记为 missing', () => {
        write(root, PROJECT_KNOWLEDGE_DOCS.index, [
            '| 类型 | 路径 | 状态 |',
            '| --- | --- | --- |',
            `| 数据库 | \`${PROJECT_KNOWLEDGE_DOCS.database}\` | 已生成 |`,
        ].join('\n'));

        const output = collectProjectKnowledge(root);
        const database = output.sources.find((source) => source.path === PROJECT_KNOWLEDGE_DOCS.database);
        expect(database?.exists).toBe(false);
        expect(database?.status).toBe('missing');
    });

    it('解析标题时跳过围栏代码块', () => {
        const headings = parseKnowledgeHeadings([
            '# 标题',
            '```md',
            '## 不是标题',
            '```',
            '## 真标题',
        ].join('\n'));
        expect(headings.map((item) => item.text)).toEqual(['标题', '真标题']);
        expect(headings[1]?.line).toBe(5);
    });

    it('枚举项目技能（含 implement-only 阶段与维度）', () => {
        write(root, '.iagent/config.yaml', ['skills:', '  backend:', '    - data-contracts-implement', ''].join('\n'));
        write(root, '.iagent/skills/data-contracts-implement.md', [
            '---',
            'name: data-contracts-implement',
            'description: 实现约定',
            'phases: implement',
            'scope: backend',
            'dimension: data-contracts',
            'frameworks: []',
            'source: distilled',
            '---',
            '# 实现约定',
            '## SQL 封装',
        ].join('\n'));

        const output = collectProjectKnowledge(root);
        const skill = output.sources.find((source) => source.kind === 'project-skill');
        expect(skill).toBeDefined();
        expect(skill?.exists).toBe(true);
        expect(skill?.phases).toBe('implement');
        expect(skill?.dimension).toBe('data-contracts');
        expect(skill?.headings.map((item) => item.text)).toContain('SQL 封装');
    });

    it('文本渲染包含存在性与标题数量', () => {
        write(root, 'README.md', '# Demo\n');
        const text = renderKnowledgeText(collectProjectKnowledge(root));
        expect(text).toContain('README.md');
        expect(text).toContain('CLAUDE.md（不存在');
    });
});
