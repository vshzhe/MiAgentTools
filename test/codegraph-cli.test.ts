import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import {
    buildCodegraphCommand,
    renderCodegraphCleanupText,
    renderCodegraphStatusText,
    runCodegraphCleanup,
    runCodegraphStatus,
} from '../src/commands/codegraph.js';
import { generateBashCompletion } from '../src/commands/completion.js';

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-cg-cli-'));
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function cgDir(): string {
    const dir = path.join(root, '.codegraph');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}

const NOW = Date.parse('2026-12-29T12:00:00.000Z');

describe('iagent codegraph status 子命令', () => {
    it('status --json 输出判定结论与证据（healthy-writer）', () => {
        const dir = cgDir();
        fs.writeFileSync(
            path.join(dir, 'writer.pid'),
            JSON.stringify({ pid: 6452, mode: 'daemon', startedAt: NOW, ready: true }),
        );
        fs.writeFileSync(
            path.join(dir, 'daemon.log'),
            `[${new Date(NOW + 500).toISOString()}] [CodeGraph daemon] Listening (pid 6452, v1.6.2)\n`,
        );
        const report = runCodegraphStatus(root, { isProcessAlive: () => true });
        expect(report.lockState).toBe('healthy-writer');
        expect(report.action).toBe('read-only');
        expect(report.evidence.artifacts.writer).toBe('parsed');
        const parsed = JSON.parse(JSON.stringify(report)) as Record<string, unknown>;
        expect(parsed.lockState).toBe('healthy-writer');
        expect(parsed.action).toBe('read-only');
        expect(parsed.evidence).toBeDefined();
    });

    it('未初始化项目返回 no-lock 而不报错', () => {
        const report = runCodegraphStatus(root, { isProcessAlive: () => false });
        expect(report.dirExists).toBe(false);
        expect(report.lockState).toBe('no-lock');
        expect(report.action).toBe('sync-once');
    });

    it('人类可读输出展示状态与动作', () => {
        const report = runCodegraphStatus(root, { isProcessAlive: () => false });
        const text = renderCodegraphStatusText(report);
        expect(text).toContain('no-lock');
        expect(text).toContain('sync-once');
    });
});

describe('iagent codegraph cleanup 子命令', () => {
    it('清理已死 PID 的陈旧锁产物', () => {
        const dir = cgDir();
        fs.writeFileSync(
            path.join(dir, 'writer.pid'),
            JSON.stringify({ pid: 111, mode: 'daemon', startedAt: NOW, ready: true }),
        );
        fs.writeFileSync(
            path.join(dir, 'daemon.pid'),
            JSON.stringify({ pid: 111, version: '1.6.2', startedAt: NOW }),
        );
        const result = runCodegraphCleanup(root, { isProcessAlive: () => false });
        expect(result.lockStateBefore).toBe('stale-cleanable');
        expect(result.removed.sort()).toEqual(['daemon.pid', 'writer.pid']);
        expect(fs.existsSync(path.join(dir, 'writer.pid'))).toBe(false);
        expect(fs.existsSync(path.join(dir, 'daemon.pid'))).toBe(false);
        expect(runCodegraphStatus(root, { isProcessAlive: () => false }).lockState).toBe('no-lock');
    });

    it('dry-run 只报告不删除', () => {
        const dir = cgDir();
        fs.writeFileSync(
            path.join(dir, 'writer.pid'),
            JSON.stringify({ pid: 111, mode: 'daemon', startedAt: NOW, ready: true }),
        );
        const result = runCodegraphCleanup(root, { isProcessAlive: () => false, dryRun: true });
        expect(result.removed).toEqual([]);
        expect(result.wouldRemove).toEqual(['writer.pid']);
        expect(fs.existsSync(path.join(dir, 'writer.pid'))).toBe(true);
        const text = renderCodegraphCleanupText(result);
        expect(text).toContain('dry-run');
        expect(text).toContain('待清理');
    });

    it('存活写者产物被保留', () => {
        const dir = cgDir();
        fs.writeFileSync(
            path.join(dir, 'writer.pid'),
            JSON.stringify({ pid: 6452, mode: 'daemon', startedAt: NOW, ready: true }),
        );
        const result = runCodegraphCleanup(root, { isProcessAlive: (pid) => pid === 6452 });
        expect(result.removed).toEqual([]);
        expect(result.preserved).toEqual(
            expect.arrayContaining([expect.objectContaining({ file: 'writer.pid', reason: 'live-writer' })]),
        );
        expect(fs.existsSync(path.join(dir, 'writer.pid'))).toBe(true);
    });

    it('不可解析锁产物被保留', () => {
        const dir = cgDir();
        fs.writeFileSync(path.join(dir, 'writer.pid'), '{oops');
        const result = runCodegraphCleanup(root, { isProcessAlive: () => false });
        expect(result.removed).toEqual([]);
        expect(result.preserved).toEqual(
            expect.arrayContaining([expect.objectContaining({ file: 'writer.pid', reason: 'unparsable' })]),
        );
        expect(fs.existsSync(path.join(dir, 'writer.pid'))).toBe(true);
    });

    it('无陈旧产物时幂等 no-op', () => {
        cgDir();
        const first = runCodegraphCleanup(root, { isProcessAlive: () => false });
        const second = runCodegraphCleanup(root, { isProcessAlive: () => false });
        expect(first.removed).toEqual([]);
        expect(second.removed).toEqual([]);
        expect(second.skipped).toEqual([]);
        expect(renderCodegraphCleanupText(second)).toContain('无陈旧锁产物');
    });

    it('清理失败不阻断调用方（记 warnings 不抛出）', () => {
        const dir = cgDir();
        fs.writeFileSync(
            path.join(dir, 'writer.pid'),
            JSON.stringify({ pid: 111, mode: 'daemon', startedAt: NOW, ready: true }),
        );
        const result = runCodegraphCleanup(root, {
            isProcessAlive: () => false,
            unlink: () => {
                throw new Error('EPERM');
            },
        });
        expect(result.removed).toEqual([]);
        expect(result.warnings.length).toBeGreaterThan(0);
        expect(result.skipped).toEqual(
            expect.arrayContaining([expect.objectContaining({ reason: 'unlink-failed' })]),
        );
    });
});

describe('iagent codegraph 命令注册与补全表同步', () => {
    it('补全表包含 codegraph', () => {
        const script = generateBashCompletion();
        expect(script).toContain('codegraph');
        expect(script).toMatch(/codegraph\)[\s\S]*?compgen -W "/);
    });

    it('命令帮助列出 status 与 cleanup 子命令', () => {
        const command = buildCodegraphCommand();
        expect(command.name()).toBe('codegraph');
        expect(command.commands.map((sub) => sub.name()).sort()).toEqual(['cleanup', 'status']);
    });
});
