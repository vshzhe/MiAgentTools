/**
 * `iagent spec sync` 端到端（CLI）：--json 形状 / 诊断信封 / exit code / 幂等。
 */

import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildProgram } from '../src/cli/index.js';

function makeProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-sync-cli-'));
}

function makeChange(root: string, name: string, delta: string, capability = 'demo'): string {
    const dir = path.join(root, 'openspec', 'changes', name, 'specs', capability);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'spec.md'), delta, 'utf8');
    return dir;
}

const MAIN_SPEC = `# demo Specification

## Purpose

演示能力提供核心行为的可验证定义，覆盖正常与失败两条路径。

## Requirements

### Requirement: Alpha

系统 SHALL 提供 Alpha。

#### Scenario: Alpha 正常
- **WHEN** 请求 A
- **THEN** 返回 A
`;

const ADDED_DELTA = `## ADDED Requirements

### Requirement: Beta

系统 SHALL 提供 Beta。

#### Scenario: Beta 正常
- **WHEN** 请求 B
- **THEN** 返回 B
`;

describe('iagent spec sync（CLI 端到端）', () => {
    let root: string;
    let cwd: string;
    let logSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        root = makeProject();
        cwd = process.cwd();
        process.chdir(root);
        logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        process.chdir(cwd);
        process.exitCode = 0;
        logSpy.mockRestore();
        fs.rmSync(root, { recursive: true, force: true });
    });

    /** 取最后一次 console.log 的完整文本（CLI 单文档输出） */
    function lastOutput(): string {
        return logSpy.mock.calls.map((call) => call.join(' ')).join('\n');
    }

    it('--json：applied 结果含 counts / changedFiles / results', () => {
        fs.mkdirSync(path.join(root, 'openspec', 'specs', 'demo'), { recursive: true });
        fs.writeFileSync(path.join(root, 'openspec', 'specs', 'demo', 'spec.md'), MAIN_SPEC, 'utf8');
        makeChange(root, 'add-beta', ADDED_DELTA);

        buildProgram().parse(['node', 'iagent', 'spec', 'sync', '--change', 'add-beta', '--json']);

        const payload = JSON.parse(lastOutput());
        expect(process.exitCode ?? 0).toBe(0);
        expect(payload.ok).toBe(true);
        expect(payload.dryRun).toBe(false);
        expect(payload.totals).toEqual({ added: 1, modified: 0, removed: 0, renamed: 0 });
        expect(payload.results[0]).toMatchObject({ capability: 'demo', status: 'applied' });
        expect(payload.changedFiles).toEqual(['openspec/specs/demo/spec.md']);
        expect(payload.results[0].targetPath).toBe('openspec/specs/demo/spec.md');
        expect(fs.readFileSync(path.join(root, 'openspec', 'specs', 'demo', 'spec.md'), 'utf8')).toContain('### Requirement: Beta');
    });

    it('--dry-run：不写盘，状态 would-apply', () => {
        fs.mkdirSync(path.join(root, 'openspec', 'specs', 'demo'), { recursive: true });
        fs.writeFileSync(path.join(root, 'openspec', 'specs', 'demo', 'spec.md'), MAIN_SPEC, 'utf8');
        makeChange(root, 'add-beta', ADDED_DELTA);

        buildProgram().parse(['node', 'iagent', 'spec', 'sync', '--change', 'add-beta', '--dry-run', '--json']);

        const payload = JSON.parse(lastOutput());
        expect(payload.totals.added).toBe(1);
        expect(payload.results[0].status).toBe('would-apply');
        expect(payload.changedFiles).toEqual([]);
        expect(fs.readFileSync(path.join(root, 'openspec', 'specs', 'demo', 'spec.md'), 'utf8')).not.toContain('Beta');
    });

    it('变更不存在：诊断信封（status 数组）+ exit 1 + fix 提示', () => {
        buildProgram().parse(['node', 'iagent', 'spec', 'sync', '--change', 'ghost', '--json']);

        const payload = JSON.parse(lastOutput());
        expect(Array.isArray(payload.status)).toBe(true);
        expect(payload.status[0].code).toBe('missing-change');
        expect(payload.status[0].fix).toContain('iagent spec new ghost');
        expect(process.exitCode).toBe(1);
    });

    it('合并失败：ok=false + 诊断含具体 code + exit 1 + 不写盘', () => {
        fs.mkdirSync(path.join(root, 'openspec', 'specs', 'demo'), { recursive: true });
        fs.writeFileSync(path.join(root, 'openspec', 'specs', 'demo', 'spec.md'), MAIN_SPEC, 'utf8');
        makeChange(root, 'bad-delta', `## ADDED Requirements\n\n### Requirement: Alpha\n\n系统 SHALL 换定义。\n\n#### Scenario: X\n- **WHEN** a\n- **THEN** b\n`);

        buildProgram().parse(['node', 'iagent', 'spec', 'sync', '--change', 'bad-delta', '--json']);

        const payload = JSON.parse(lastOutput());
        expect(payload.ok).toBe(false);
        expect(payload.results[0].status).toBe('failed');
        expect(payload.results[0].diagnostics.some((entry: { code: string }) => entry.code === 'added-conflict')).toBe(true);
        expect(payload.changedFiles).toEqual([]);
        expect(process.exitCode).toBe(1);
    });

    it('二次执行同一 delta：in-sync（幂等）', () => {
        makeChange(root, 'add-beta', ADDED_DELTA);
        buildProgram().parse(['node', 'iagent', 'spec', 'sync', '--change', 'add-beta', '--json']);
        logSpy.mockClear();

        buildProgram().parse(['node', 'iagent', 'spec', 'sync', '--change', 'add-beta', '--json']);
        const payload = JSON.parse(lastOutput());
        expect(payload.ok).toBe(true);
        expect(payload.results[0].status).toBe('in-sync');
        expect(payload.changedFiles).toEqual([]);
        expect(payload.totals).toEqual({ added: 0, modified: 0, removed: 0, renamed: 0 });
    });
});
