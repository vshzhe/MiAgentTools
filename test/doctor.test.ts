/**
 * iagent doctor：只读体检（config / changes / skills / orphans / git / deps）。
 *
 * 重点断言「只报不修」：体检不得修改任何文件。
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runDoctor, renderDoctorText } from '../src/core/doctor.js';
import { buildProgram } from '../src/cli/index.js';

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-doctor-'));
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

/** 快照整棵树（路径 → 内容哈希），用于断言「只报不修」 */
function snapshotTree(dir: string): Record<string, string> {
    const result: Record<string, string> = {};
    const walk = (current: string): void => {
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
            const entryPath = path.join(current, entry.name);
            if (entry.isDirectory()) {
                result[path.relative(dir, entryPath)] = '<dir>';
                walk(entryPath);
            } else {
                result[path.relative(dir, entryPath)] = fs.readFileSync(entryPath, 'utf8');
            }
        }
    };
    walk(dir);
    return result;
}

const NO_GIT = { installed: false };

describe('doctor 只读体检', () => {
    it('空项目：配置缺失 / openspec 未初始化 / Git 缺失全部报出且不写盘', () => {
        const before = snapshotTree(root);
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        expect(report.findings.some((finding) => finding.code === 'no-project-config')).toBe(true);
        expect(report.findings.some((finding) => finding.code === 'no-openspec-root')).toBe(true);
        expect(report.findings.some((finding) => finding.code === 'git-not-installed')).toBe(true);
        expect(snapshotTree(root)).toEqual(before);
    });

    it('每条发现都带 area / code / message，warning 以上带 fix', () => {
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        expect(report.findings.length).toBeGreaterThan(0);
        for (const finding of report.findings) {
            expect(finding.area.length).toBeGreaterThan(0);
            expect(finding.code).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
            expect(finding.message.length).toBeGreaterThan(0);
            if (finding.severity !== 'info') {
                expect(finding.fix, `${finding.code} 缺 fix`).toBeDefined();
            }
        }
    });

    it('无 error 时 ok=true，warning/info 不阻断', () => {
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        expect(report.summary.error).toBe(0);
        expect(report.ok).toBe(true);
        expect(report.summary.warning + report.summary.info).toBeGreaterThan(0);
    });

    it('变更制品结构非法 → error（exit 语义 ok=false）', () => {
        const changeDir = path.join(root, 'openspec', 'changes', 'broken');
        fs.mkdirSync(changeDir, { recursive: true });
        // proposal 出现重复的二级章节 → duplicate-section error → artifact invalid
        fs.writeFileSync(
            path.join(changeDir, 'proposal.md'),
            '# Proposal\n\n## Why\n原因\n\n## Why\n重复章节\n\n## What Changes\n- 变更\n\n## Impact\n无\n',
            'utf8',
        );
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        const invalid = report.findings.find((finding) => finding.code === 'invalid-artifact');
        expect(invalid).toBeDefined();
        expect(invalid?.fix).toContain('iagent spec validate --change broken');
        expect(report.ok).toBe(false);
    });

    it('config 声明的规则文件缺失 → missing-rule-file', () => {
        fs.mkdirSync(path.join(root, '.iagent', 'rules'), { recursive: true });
        fs.writeFileSync(
            path.join(root, '.iagent', 'config.yaml'),
            'rules:\n  - spec\n  - impl\n',
            'utf8',
        );
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        expect(report.findings.some((finding) => finding.code === 'missing-rule-file')).toBe(true);
    });

    it('Git 已安装但非仓库 → not-a-git-repo（warning）', () => {
        const report = runDoctor(root, { detectGit: () => ({ installed: true, version: 'git version 2.44.0' }) });
        const finding = report.findings.find((entry) => entry.code === 'not-a-git-repo');
        expect(finding?.severity).toBe('warning');
        expect(finding?.fix).toBe('iagent git init');
    });

    it('codegraph 探针报告不可用 → codegraph-unavailable', () => {
        const report = runDoctor(root, { detectGit: () => NO_GIT, checkCli: () => false });
        expect(report.findings.some((finding) => finding.code === 'codegraph-unavailable')).toBe(true);
    });

    it('发现按 severity 排序（error 在前）', () => {
        const changeDir = path.join(root, 'openspec', 'changes', 'broken');
        fs.mkdirSync(changeDir, { recursive: true });
        fs.writeFileSync(
            path.join(changeDir, 'proposal.md'),
            '# Proposal\n\n## Why\n原因\n\n## Why\n重复章节\n\n## What Changes\n- 变更\n\n## Impact\n无\n',
            'utf8',
        );
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        const severities = report.findings.map((finding) => finding.severity);
        const firstError = severities.indexOf('error');
        const lastError = severities.lastIndexOf('error');
        if (firstError >= 0) {
            expect(firstError).toBe(0);
            expect(severities.slice(0, lastError + 1).every((value) => value === 'error')).toBe(true);
        }
    });

    it('renderDoctorText：无发现输出体检通过', () => {
        expect(renderDoctorText({
            projectRoot: root,
            findings: [],
            summary: { error: 0, warning: 0, info: 0, ok: 1 },
            ok: true,
        })).toContain('体检通过');
    });
});

describe('iagent doctor（CLI）', () => {
    let cwd: string;
    let logSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        cwd = process.cwd();
        process.chdir(root);
        logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        process.chdir(cwd);
        process.exitCode = 0;
        logSpy.mockRestore();
    });

    it('--json：单文档含 findings / summary / ok', () => {
        buildProgram().parse(['node', 'iagent', 'doctor', '--json']);
        const payload = JSON.parse(logSpy.mock.calls.map((call) => call.join(' ')).join('\n'));
        expect(Array.isArray(payload.findings)).toBe(true);
        expect(payload.summary).toBeTypeOf('object');
        expect(typeof payload.ok).toBe('boolean');
        expect(payload.projectRoot.length).toBeGreaterThan(0);
    });
});
