/**
 * P2 增强：未知子命令统一诊断 + instructions partialArtifact（中断续写检查）。
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildProgram } from '../src/cli/index.js';
import { getArtifactInstructions } from '../src/core/spec/instructions.js';

let root: string;
let cwd: string;
let logSpy: ReturnType<typeof vi.spyOn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-p2-'));
    cwd = process.cwd();
    process.chdir(root);
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
    process.chdir(cwd);
    process.exitCode = 0;
    logSpy.mockRestore();
    errorSpy.mockRestore();
    fs.rmSync(root, { recursive: true, force: true });
});

function lastLog(): string {
    return logSpy.mock.calls.map((call) => call.join(' ')).join('\n');
}

function lastError(): string {
    return errorSpy.mock.calls.map((call) => call.join(' ')).join('\n');
}

describe('spec 未知子命令统一诊断', () => {
    it('拼写近似 → unknown-subcommand + 最近候选 + exit 1（文本模式）', () => {
        buildProgram().parse(['node', 'iagent', 'spec', 'statsu']);
        expect(lastError()).toContain('未知子命令');
        expect(lastError()).toContain('是否想用 "status"');
        expect(process.exitCode).toBe(1);
    });

    it('--json → 诊断信封（status 数组）', () => {
        buildProgram().parse(['node', 'iagent', 'spec', 'vaildate', '--json']);
        const payload = JSON.parse(lastLog());
        expect(payload.status[0].code).toBe('unknown-subcommand');
        expect(payload.status[0].fix).toContain('iagent spec validate --help');
        expect(process.exitCode).toBe(1);
    });

    it('无子命令 → missing-subcommand', () => {
        buildProgram().parse(['node', 'iagent', 'spec', '--json']);
        const payload = JSON.parse(lastLog());
        expect(payload.status[0].code).toBe('missing-subcommand');
        expect(payload.status[0].message).toContain('sync');
    });

    it('完全无关子命令 → 不臆测候选，仍给合法值清单', () => {
        buildProgram().parse(['node', 'iagent', 'spec', 'zzzzzz']);
        expect(lastError()).toContain('unknown command \'zzzzzz\'');
        expect(lastError()).not.toContain('是否想用');
        expect(lastError()).toContain('合法值');
    });
});

describe('instructions.partialArtifact（中断续写）', () => {
    function makeChange(withSpecFile: boolean): string {
        const changeDir = path.join(root, 'openspec', 'changes', 'resume-demo');
        fs.mkdirSync(changeDir, { recursive: true });
        fs.writeFileSync(
            path.join(changeDir, 'proposal.md'),
            '# Proposal\n\n## Why\n原因\n\n## What Changes\n- 变更\n\n## Capabilities\n\n### New Capabilities\n- `demo`: 演示\n\n## Impact\n无\n',
            'utf8',
        );
        if (withSpecFile) {
            fs.mkdirSync(path.join(changeDir, 'specs', 'demo'), { recursive: true });
            fs.writeFileSync(
                path.join(changeDir, 'specs', 'demo', 'spec.md'),
                '## ADDED Requirements\n\n### Requirement: Demo\n系统 SHALL 演示。\n\n#### Scenario: 演示\n- **WHEN** a\n- **THEN** b\n',
                'utf8',
            );
        }
        return changeDir;
    }

    it('glob 制品已有部分输出 → partial=true 且列出已有文件', () => {
        makeChange(true);
        const instructions = getArtifactInstructions(root, 'resume-demo', 'specs');
        expect(instructions.partialArtifact?.partial).toBe(true);
        expect(instructions.partialArtifact?.existing).toHaveLength(1);
        expect(instructions.partialArtifact?.expectedPattern).toBe('specs/**/*.md');
    });

    it('glob 制品无输出 → partial=false（正常待生成）', () => {
        makeChange(false);
        const instructions = getArtifactInstructions(root, 'resume-demo', 'specs');
        expect(instructions.partialArtifact?.partial).toBe(false);
        expect(instructions.partialArtifact?.existing).toEqual([]);
    });

    it('单文件制品存在 → partial=false（存在即完整）', () => {
        makeChange(true);
        const instructions = getArtifactInstructions(root, 'resume-demo', 'proposal');
        expect(instructions.partialArtifact?.partial).toBe(false);
        expect(instructions.partialArtifact?.existing).toHaveLength(1);
    });
});

describe('validate --ready 第 5 判定（影响承接）CLI 端到端', () => {
    function writeChange(name: string, impactBody: string): string {
        const dir = path.join(root, 'openspec', 'changes', name);
        fs.mkdirSync(path.join(dir, 'specs', 'alpha'), { recursive: true });
        fs.writeFileSync(
            path.join(dir, '.openspec.yaml'),
            ['schema: spec-driven', 'created: 2099-01-01', ''].join('\n'),
        );
        fs.writeFileSync(
            path.join(dir, 'proposal.md'),
            [
                '## Why',
                '',
                '需要变更。',
                '',
                '## Capabilities',
                '',
                '### New Capabilities',
                '',
                '- `alpha`: 能力',
                '',
                '## Impact',
                '',
                '### Impact Analysis',
                '',
                '| 符号 | 位置 |',
                '| :--- | :--- |',
                impactBody,
                '',
            ].join('\n'),
        );
        fs.writeFileSync(
            path.join(dir, 'design.md'),
            ['## Context', '', '### 架构影响', '', '| 模块 | 职责 |', '| :--- | :--- |', '| `m` | x |', ''].join('\n'),
        );
        fs.writeFileSync(
            path.join(dir, 'specs', 'alpha', 'spec.md'),
            ['## ADDED Requirements', '', '### Requirement: R', '系统 SHALL x。', '', '#### Scenario: S', '- **WHEN** a', '- **THEN** b', ''].join('\n'),
        );
        fs.writeFileSync(
            path.join(dir, 'tasks.md'),
            [
                '# Tasks',
                '',
                '- [ ] 1.1 [代码] 实现',
                '  - Spec Ref：alpha / R',
                '  - Scenario Ref：S',
                '',
                '- [ ] 1.2 [测试][单元][P0] 测试',
                '  - Spec Ref：alpha / R',
                '  - Scenario Ref：S',
                '',
                '### Caller Updates',
                '',
                '| 模块 | 承接任务 |',
                '| :--- | :--- |',
                '| `m` | 1.1 |',
                '',
            ].join('\n'),
        );
        return dir;
    }

    it('Scenario: 缺少影响承接判 fail（诊断码 impact-handoff-missing）', async () => {
        writeChange('missing', '');
        await buildProgram().parseAsync(['node', 'iagent', 'spec', 'validate', '--change', 'missing', '--ready', '--json']);
        const payload = JSON.parse(lastLog()) as {
            valid: boolean;
            checks: Array<{ id: string; label: string; status: string }>;
            diagnostics: Array<{ code: string }>;
        };
        expect(payload.valid).toBe(false);
        const check = payload.checks.find((item) => item.id === 'divergence');
        expect(check?.label).toBe('影响承接');
        expect(check?.status).toBe('fail');
        expect(payload.diagnostics.some((d) => d.code === 'impact-handoff-missing')).toBe(true);
    });

    it('Scenario: checks 数组含五项且第 5 项 id 为 divergence', async () => {
        writeChange('ok', '| `a` | `src/a.ts:1` |');
        await buildProgram().parseAsync(['node', 'iagent', 'spec', 'validate', '--change', 'ok', '--ready', '--json']);
        const payload = JSON.parse(lastLog()) as { valid: boolean; checks: Array<{ id: string; label: string }> };
        expect(payload.valid).toBe(true);
        expect(payload.checks.map((item) => item.id)).toEqual([
            'structure', 'coverage', 'anchors', 'capabilities', 'divergence', 'project-grounding',
        ]);
        expect(payload.checks[4].label).toBe('影响承接');
    });

    it('Scenario: CLI --ready 文本输出含「影响承接」', async () => {
        writeChange('text', '| `a` | `src/a.ts:1` |');
        await buildProgram().parseAsync(['node', 'iagent', 'spec', 'validate', '--change', 'text', '--ready']);
        expect(lastLog()).toContain('影响承接');
    });

    it('Scenario: 与 partial 模式互斥', async () => {
        writeChange('conflict', '| `a` | `src/a.ts:1` |');
        await buildProgram().parseAsync([
            'node', 'iagent', 'spec', 'validate', '--change', 'conflict', '--ready', '--partial', '--json',
        ]);
        const payload = JSON.parse(lastLog()) as { diagnostics: Array<{ code: string }> };
        expect(payload.diagnostics.some((d) => d.code === 'conflicting-validate-modes')).toBe(true);
        expect(process.exitCode).toBe(1);
    });
});
