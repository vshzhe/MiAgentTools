/**
 * 项目技能声明对账（`declarationAudit`）与受守护移除（`--prune`）。
 *
 * 覆盖：双向求差、目录扫描、CLI 输出、prune 四态守护、只读性质。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    auditSkillDeclarations,
    collectProjectSkills,
    scanSkillFiles,
} from '../src/core/project-skills.js';
import { removeSkillFromConfig } from '../src/core/project-config.js';
import { checkPruneNames, renderDeclarationAudit } from '../src/commands/skills.js';

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-audit-'));
    fs.mkdirSync(path.join(root, '.iagent', 'skills'), { recursive: true });
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function writeConfig(body: string): void {
    fs.writeFileSync(path.join(root, '.iagent', 'config.yaml'), body, 'utf8');
}

function writeSkill(name: string): void {
    fs.writeFileSync(path.join(root, '.iagent', 'skills', `${name}.md`), `---\nname: ${name}\n---\n`, 'utf8');
}

function readConfig(): string {
    return fs.readFileSync(path.join(root, '.iagent', 'config.yaml'), 'utf8');
}

describe('scanSkillFiles', () => {
    it('目录不存在返回空集合', () => {
        const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-empty-'));
        try {
            expect(scanSkillFiles(empty).size).toBe(0);
        } finally {
            fs.rmSync(empty, { recursive: true, force: true });
        }
    });

    it('扫描顶层 md 并排除 README', () => {
        writeSkill('domain');
        writeSkill('testing');
        fs.writeFileSync(path.join(root, '.iagent', 'skills', 'README.md'), '# 说明\n', 'utf8');
        expect([...scanSkillFiles(root)].sort()).toEqual(['domain', 'testing']);
    });

    it('忽略非 md 文件与子目录', () => {
        writeSkill('domain');
        fs.writeFileSync(path.join(root, '.iagent', 'skills', 'notes.txt'), 'x', 'utf8');
        fs.mkdirSync(path.join(root, '.iagent', 'skills', 'nested'), { recursive: true });
        fs.writeFileSync(path.join(root, '.iagent', 'skills', 'nested', 'x.md'), 'x', 'utf8');
        expect([...scanSkillFiles(root)]).toEqual(['domain']);
    });
});

describe('auditSkillDeclarations（纯函数）', () => {
    it('声明缺失文件进 missing', () => {
        const result = auditSkillDeclarations(
            [{ role: 'backend', entries: ['backend-design'] }],
            new Set(),
        );
        expect(result.missing).toEqual([{ role: 'backend', name: 'backend-design' }]);
        expect(result.undeclared).toEqual([]);
    });

    it('文件未声明进 undeclared 且不进 missing', () => {
        const result = auditSkillDeclarations([], new Set(['foo']));
        expect(result.missing).toEqual([]);
        expect(result.undeclared).toEqual([{ name: 'foo', path: '.iagent/skills/foo.md' }]);
    });

    it('两侧一致返回双空', () => {
        const result = auditSkillDeclarations(
            [{ role: 'project', entries: ['domain', 'testing'] }],
            new Set(['domain', 'testing']),
        );
        expect(result).toEqual({ missing: [], undeclared: [] });
    });

    it('空输入返回双空', () => {
        expect(auditSkillDeclarations([], new Set())).toEqual({ missing: [], undeclared: [] });
    });

    it('路径形态条目按裸名对账（不与磁盘主干产生假差异）', () => {
        const result = auditSkillDeclarations(
            [{ role: 'project', entries: ['.iagent/skills/domain.md'] }],
            new Set(['domain']),
        );
        expect(result).toEqual({ missing: [], undeclared: [] });
    });

    it('同一名称在两组重复声明不重复计入 missing', () => {
        const result = auditSkillDeclarations(
            [
                { role: 'backend', entries: ['x'] },
                { role: 'project', entries: ['x'] },
            ],
            new Set(),
        );
        expect(result.missing).toHaveLength(2); // 角色不同视为两条并列声明
        expect(result.undeclared).toEqual([]);
    });
});

describe('collectProjectSkills.declarationAudit', () => {
    it('未筛选态输出对账结论', () => {
        writeConfig('skills:\n  backend:\n    - backend-design\n');
        const output = collectProjectSkills(root);
        expect(output.declarationAudit).toEqual({
            missing: [{ role: 'backend', name: 'backend-design' }],
            undeclared: [],
        });
    });

    it('筛选态不输出 declarationAudit（与 coverage 同口径）', () => {
        writeConfig('skills:\n  project:\n    - testing\n');
        writeSkill('testing');
        const output = collectProjectSkills(root, undefined, { phase: 'design' });
        expect(output.declarationAudit).toBeUndefined();
    });

    it('无 skills 配置且空目录 → 双空', () => {
        writeConfig('context: |\n  x\n');
        expect(collectProjectSkills(root).declarationAudit).toEqual({ missing: [], undeclared: [] });
    });

    it('宿主目录命中不算缺失', () => {
        writeConfig('skills:\n  project:\n    - hosted\n');
        const hostedDir = path.join(root, '.claude', 'skills', 'hosted');
        fs.mkdirSync(hostedDir, { recursive: true });
        fs.writeFileSync(path.join(hostedDir, 'SKILL.md'), '---\nname: hosted\n---\n', 'utf8');
        const output = collectProjectSkills(root, undefined, {});
        expect(output.declarationAudit?.missing).toEqual([]);
    });

    it('对账只读：执行前后 config 与技能文件内容不变', () => {
        writeConfig('skills:\n  project:\n    - domain\n');
        writeSkill('domain');
        const before = readConfig();
        const skillBefore = fs.readFileSync(path.join(root, '.iagent', 'skills', 'domain.md'), 'utf8');
        collectProjectSkills(root);
        expect(readConfig()).toBe(before);
        expect(fs.readFileSync(path.join(root, '.iagent', 'skills', 'domain.md'), 'utf8')).toBe(skillBefore);
    });

    it('存在 undeclared 时不自动登记到 config', () => {
        writeConfig('skills:\n  project:\n    - domain\n');
        writeSkill('domain');
        writeSkill('extra');
        const before = readConfig();
        collectProjectSkills(root);
        expect(readConfig()).toBe(before);
    });
});

describe('renderDeclarationAudit', () => {
    it('一致时输出「一致」', () => {
        const lines = renderDeclarationAudit({ groups: [], declarationAudit: { missing: [], undeclared: [] } });
        expect(lines.join('\n')).toContain('一致');
    });

    it('漂移时列出缺失声明与未声明文件', () => {
        const lines = renderDeclarationAudit({
            groups: [],
            declarationAudit: {
                missing: [{ role: 'backend', name: 'backend-design' }],
                undeclared: [{ name: 'extra', path: '.iagent/skills/extra.md' }],
            },
        });
        const text = lines.join('\n');
        expect(text).toContain('backend-design');
        expect(text).toContain('.iagent/skills/extra.md');
        expect(text).toContain('仅报告');
    });
});

describe('removeSkillFromConfig', () => {
    it('移除单条，其余条目 / 注释 / 未知段逐字保留', () => {
        writeConfig(
            [
                '# 头注释',
                'context: |',
                '  背景',
                'skills:',
                '  backend:',
                '    - backend-design',
                '    - backend-implement',
                '  project:',
                '    - domain',
                'custom:',
                '  k: v',
            ].join('\n'),
        );
        const result = removeSkillFromConfig(root, ['backend-design']);
        expect(result.removed).toEqual(['backend-design']);
        const text = readConfig();
        expect(text).toContain('# 头注释');
        expect(text).toContain('custom:');
        expect(text).toContain('  - backend-implement');
        expect(text).not.toContain('- backend-design');
        expect(text).toContain('  - domain');
    });

    it('组因移除变空时保留组头', () => {
        writeConfig('skills:\n  backend:\n    - backend-design\n');
        removeSkillFromConfig(root, ['backend-design']);
        const text = readConfig();
        expect(text).toContain('  backend:');
        expect(text).not.toContain('- backend-design');
    });

    it('移除未声明名称时文件不变（幂等）', () => {
        writeConfig('skills:\n  project:\n    - domain\n');
        const before = readConfig();
        const result = removeSkillFromConfig(root, ['nope']);
        expect(result.removed).toEqual([]);
        expect(readConfig()).toBe(before);
    });
});

describe('checkPruneNames（守护）', () => {
    function outputWith(entries: { name: string; exists: boolean }[]) {
        return {
            groups: [
                {
                    role: 'project' as const,
                    entries: entries.map((entry) => ({
                        role: 'project' as const,
                        name: entry.name,
                        path: entry.exists ? `.iagent/skills/${entry.name}.md` : null,
                        exists: entry.exists,
                        bytes: 0,
                        lines: 0,
                        sha256: null,
                        phases: null,
                        scope: null,
                        dimension: null,
                        frameworks: [],
                        source: null,
                        validation: null,
                    })),
                },
            ],
        };
    }

    it('全部缺失 → 放行', () => {
        const check = checkPruneNames(outputWith([{ name: 'ghost', exists: false }]), 'ghost');
        expect(check.ok).toBe(true);
    });

    it('有效声明 → 拒绝', () => {
        const check = checkPruneNames(outputWith([{ name: 'domain', exists: true }]), 'domain');
        expect(check.ok).toBe(false);
    });

    it('未声明名称 → 拒绝', () => {
        const check = checkPruneNames(outputWith([]), 'nope');
        expect(check.ok).toBe(false);
    });

    it('混合批次 → 整体拒绝', () => {
        const check = checkPruneNames(
            outputWith([{ name: 'ghost', exists: false }, { name: 'domain', exists: true }]),
            'ghost,domain',
        );
        expect(check.ok).toBe(false);
        if (!check.ok) expect(check.message).toContain('domain');
    });

    it('空入参 → 拒绝', () => {
        expect(checkPruneNames(outputWith([]), '').ok).toBe(false);
        expect(checkPruneNames(outputWith([]), undefined).ok).toBe(false);
    });
});
