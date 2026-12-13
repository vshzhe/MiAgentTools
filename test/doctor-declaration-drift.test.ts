/**
 * doctor：项目技能声明双向漂移（`missing-project-skill` + `skill-declaration-drift`）。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runDoctor } from '../src/core/doctor.js';

const NO_GIT = { installed: false };

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-doctor-drift-'));
    fs.mkdirSync(path.join(root, '.iagent', 'skills'), { recursive: true });
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function writeConfig(body: string): void {
    fs.writeFileSync(path.join(root, '.iagent', 'config.yaml'), body, 'utf8');
}

function writeSkill(name: string): void {
    fs.writeFileSync(
        path.join(root, '.iagent', 'skills', `${name}.md`),
        ['---', `name: ${name}`, 'phases: both', '---', '## 框架与版本', '- 无', ''].join('\n'),
        'utf8',
    );
}

describe('doctor 技能声明漂移', () => {
    it('声明存在但文件缺失 → missing-project-skill', () => {
        writeConfig('skills:\n  backend:\n    - backend-design\n');
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        const finding = report.findings.find((item) => item.code === 'missing-project-skill');
        expect(finding).toBeDefined();
        expect(finding?.severity).toBe('warning');
        expect(finding?.message).toContain('backend-design');
    });

    it('文件存在但未声明 → skill-declaration-drift', () => {
        writeConfig('skills:\n  project:\n    - domain\n');
        writeSkill('domain');
        writeSkill('extra');
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        const finding = report.findings.find((item) => item.code === 'skill-declaration-drift');
        expect(finding).toBeDefined();
        expect(finding?.severity).toBe('warning');
        expect(finding?.message).toContain('.iagent/skills/extra.md');
        expect(finding?.path).toBe('.iagent/skills/extra.md');
    });

    it('无漂移时不输出两类 finding', () => {
        writeConfig('skills:\n  project:\n    - domain\n');
        writeSkill('domain');
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        expect(report.findings.some((item) => item.code === 'missing-project-skill')).toBe(false);
        expect(report.findings.some((item) => item.code === 'skill-declaration-drift')).toBe(false);
    });

    it('无 skills 配置但有技能文件 → 仍报告 undeclared', () => {
        writeConfig('context: |\n  x\n');
        writeSkill('orphan');
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        const finding = report.findings.find((item) => item.code === 'skill-declaration-drift');
        expect(finding).toBeDefined();
        expect(finding?.message).toContain('orphan');
    });

    it('检出漂移后不修改任何文件（只报不修）', () => {
        writeConfig('skills:\n  backend:\n    - ghost\n');
        writeSkill('extra');
        const configPath = path.join(root, '.iagent', 'config.yaml');
        const before = fs.readFileSync(configPath, 'utf8');
        const skillBefore = fs.readFileSync(path.join(root, '.iagent', 'skills', 'extra.md'), 'utf8');
        runDoctor(root, { detectGit: () => NO_GIT });
        expect(fs.readFileSync(configPath, 'utf8')).toBe(before);
        expect(fs.readFileSync(path.join(root, '.iagent', 'skills', 'extra.md'), 'utf8')).toBe(skillBefore);
    });

    it('两类漂移同时存在时各出一条，整体仍 ok（warning 不阻断）', () => {
        writeConfig('skills:\n  backend:\n    - ghost\n');
        writeSkill('extra');
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        expect(report.findings.filter((item) => item.code === 'missing-project-skill')).toHaveLength(1);
        expect(report.findings.filter((item) => item.code === 'skill-declaration-drift')).toHaveLength(1);
        expect(report.ok).toBe(true);
    });
});
