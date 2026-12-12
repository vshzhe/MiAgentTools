/**
 * project-skill-config：`skills:` 段解析、回写与幂等注册。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
    normalizeSkillEntry,
    parseProjectConfig,
    readSkillsSection,
    registerSkillInConfig,
    writeSkillsToConfig,
} from '../src/core/project-config.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-skills-config-'));
}

describe('skills 配置段', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
        fs.mkdirSync(path.join(projectRoot, '.iagent'), { recursive: true });
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('解析分组条目', () => {
        const raw = [
            'context: |',
            '  背景',
            'skills:',
            '  frontend:',
            '    - frontend-design',
            '    - frontend-extra',
            '  backend:',
            '    - backend-design',
            'workflows:',
            '  - spec-explore',
        ].join('\n');
        expect(readSkillsSection(raw)).toEqual([
            { role: 'frontend', entries: ['frontend-design', 'frontend-extra'] },
            { role: 'backend', entries: ['backend-design'] },
        ]);
        expect(parseProjectConfig(raw).skills).toHaveLength(2);
    });

    it('回归：路径形态条目归一化为裸名（否则文件存在却报不存在）', () => {
        // 历史 AI 蒸馏曾写入 `.iagent/skills/<name>.md`；若原样当裸名会拼成重复路径
        const raw = [
            'skills:',
            '  frontend:',
            '    - .iagent/skills/frontend-design.md',
            '  backend:',
            '    - .iagent/skills/backend-design.md',
            '    - .iagent\\skills\\backend-implement.md',
            '  project:',
            '    - testing.markdown',
            '    - testing',
        ].join('\n');
        expect(readSkillsSection(raw)).toEqual([
            { role: 'frontend', entries: ['frontend-design'] },
            { role: 'backend', entries: ['backend-design', 'backend-implement'] },
            { role: 'project', entries: ['testing', 'testing'] },
        ]);
    });

    it('normalizeSkillEntry：裸名原样保留，空值不猜测', () => {
        expect(normalizeSkillEntry('frontend-design')).toBe('frontend-design');
        expect(normalizeSkillEntry('.iagent/skills/a.md')).toBe('a');
        expect(normalizeSkillEntry('  b.markdown  ')).toBe('b');
        expect(normalizeSkillEntry('')).toBe('');
    });

    it('回归：写回统一为裸名（存量路径形态被收敛）', () => {
        fs.writeFileSync(
            path.join(projectRoot, '.iagent', 'config.yaml'),
            ['skills:', '  frontend:', '    - .iagent/skills/frontend-design.md', ''].join('\n'),
            'utf8',
        );
        writeSkillsToConfig(projectRoot, [
            { role: 'frontend', entries: ['.iagent/skills/frontend-design.md'] },
        ]);
        const after = fs.readFileSync(path.join(projectRoot, '.iagent', 'config.yaml'), 'utf8');
        expect(after).toContain('- frontend-design');
        expect(after).not.toContain('.iagent/skills/frontend-design.md');
    });

    it('无 skills 段为空集', () => {
        const raw = 'context: |\n  背景\nworkflows:\n  - spec-explore\n';
        expect(readSkillsSection(raw)).toEqual([]);
        expect(parseProjectConfig(raw).skills).toEqual([]);
    });

    it('忽略未知角色与非法条目，注释不影响解析', () => {
        const raw = [
            'skills:',
            '  # 说明',
            '  frontend:',
            '    - a',
            '  tools:',
            '    - b',
            '  backend:',
            '    - c',
        ].join('\n');
        expect(readSkillsSection(raw)).toEqual([
            { role: 'frontend', entries: ['a'] },
            { role: 'backend', entries: ['c'] },
        ]);
    });

    it('回写保留注释与未知段', () => {
        const configPath = path.join(projectRoot, '.iagent', 'config.yaml');
        fs.writeFileSync(
            configPath,
            ['# 头注释', 'context: |', '  背景', 'custom-section:', '  key: value', 'skills:', '  frontend:', '    - old'].join('\n'),
            'utf8',
        );
        writeSkillsToConfig(projectRoot, [{ role: 'backend', entries: ['backend-design'] }]);
        const text = fs.readFileSync(configPath, 'utf8');
        expect(text).toContain('# 头注释');
        expect(text).toContain('custom-section:');
        expect(text).toContain('  key: value');
        expect(text).toContain('  backend:');
        expect(text).toContain('    - backend-design');
        expect(text).not.toContain('    - old');
    });

    it('自动注册幂等', () => {
        const configPath = path.join(projectRoot, '.iagent', 'config.yaml');
        fs.writeFileSync(configPath, 'context: |\n  背景\n# 注释\n', 'utf8');
        expect(registerSkillInConfig(projectRoot, 'frontend', 'frontend-design')).toBe(true);
        const first = fs.readFileSync(configPath, 'utf8');
        expect(first).toContain('  frontend:');
        expect(first).toContain('    - frontend-design');
        expect(registerSkillInConfig(projectRoot, 'frontend', 'frontend-design')).toBe(false);
        const second = fs.readFileSync(configPath, 'utf8');
        expect(second).toBe(first);
        expect(second.match(/- frontend-design/g)).toHaveLength(1);
    });
});
describe('skills 配置段：project 角色组', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
        fs.mkdirSync(path.join(projectRoot, '.iagent'), { recursive: true });
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('解析三组角色（frontend / backend / project）并保持顺序', () => {
        const raw = `skills:
  frontend:
    - frontend
  backend:
    - service
  project:
    - testing
    - domain`;
        expect(readSkillsSection(raw)).toEqual([
            { role: 'frontend', entries: ['frontend'] },
            { role: 'backend', entries: ['service'] },
            { role: 'project', entries: ['testing', 'domain'] },
        ]);
    });

    it('缺 project 组视为空组：存量配置照常解析', () => {
        const raw = `skills:
  backend:
    - backend-design`;
        expect(readSkillsSection(raw)).toEqual([{ role: 'backend', entries: ['backend-design'] }]);
    });

    it('注册到 project 组时按需追加并保留注释与既有组（幂等）', () => {
        const configPath = path.join(projectRoot, '.iagent', 'config.yaml');
        fs.writeFileSync(
            configPath,
            `# 头注释
context: |
  背景
skills:
  backend:
    - backend-design
custom:
  k: v`,
            'utf8',
        );
        expect(registerSkillInConfig(projectRoot, 'project', 'testing')).toBe(true);
        const written = fs.readFileSync(configPath, 'utf8');
        expect(written).toContain('# 头注释');
        expect(written).toContain('  backend:');
        expect(written).toContain('    - backend-design');
        expect(written).toContain('  project:');
        expect(written).toContain('    - testing');
        expect(written).toContain('custom:');
        expect(registerSkillInConfig(projectRoot, 'project', 'testing')).toBe(false);
    });

    it('未知角色仍被忽略（不猜测）', () => {
        const raw = `skills:
  tools:
    - x
  project:
    - testing`;
        expect(readSkillsSection(raw)).toEqual([{ role: 'project', entries: ['testing'] }]);
    });
});
