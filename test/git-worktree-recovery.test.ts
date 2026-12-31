/**
 * worktree 创建安全自愈：真实 git 集成测试（临时仓库，验证中断/重跑恢复）。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createWorktree } from '../src/core/git-capability.js';

function gitAvailable(): boolean {
    const result = spawnSync('git', ['--version'], { encoding: 'utf8' });
    return result.status === 0;
}

function runGit(args: string[], cwd: string): string {
    const result = spawnSync('git', args, {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
    });
    if (result.status !== 0) {
        throw new Error(`git ${args.join(' ')} 失败：${result.stderr}`);
    }
    return `${result.stdout ?? ''}`.trim();
}

function normalized(p: string): string {
    const resolved = path.resolve(p);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

const describeGit = gitAvailable() ? describe : describe.skip;

describeGit('worktree 创建安全自愈（真实 git）', () => {
    let dir: string;

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-wt-real-'));
        runGit(['init', '-b', 'main'], dir);
        runGit(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '--allow-empty', '-m', 'init'], dir);
    });

    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    });

    it('首次创建成功且重跑幂等复用', () => {
        const first = createWorktree({ name: 'x', cwd: dir });
        expect(first.action).toBe('created');
        expect(first.worktreePath).toBe('.worktrees/x');
        expect(normalized(first.repoRoot ?? '')).toBe(normalized(dir));
        expect(fs.existsSync(path.join(dir, '.worktrees', 'x', '.git'))).toBe(true);

        const second = createWorktree({ name: 'x', cwd: dir });
        expect(second.action).toBe('reused');
        expect(second.worktreePath).toBe('.worktrees/x');
    });

    it('删除 worktree 目录但保留注册元数据后可自愈重跑', () => {
        const first = createWorktree({ name: 'x', cwd: dir });
        expect(first.action).toBe('created');
        const worktreeAbs = path.join(dir, '.worktrees', 'x');
        fs.rmSync(worktreeAbs, { recursive: true, force: true });
        expect(fs.existsSync(worktreeAbs)).toBe(false);

        const retry = createWorktree({ name: 'x', cwd: dir });
        expect(retry.action).toBe('created');
        expect(fs.existsSync(path.join(worktreeAbs, '.git'))).toBe(true);
        expect(runGit(['worktree', 'list', '--porcelain'], dir)).toContain('.worktrees');
    });

    it('残留空目录可安全清理并创建', () => {
        fs.mkdirSync(path.join(dir, '.worktrees', 'y'), { recursive: true });
        const result = createWorktree({ name: 'y', cwd: dir });
        expect(result.action).toBe('created');
        expect(fs.existsSync(path.join(dir, '.worktrees', 'y', '.git'))).toBe(true);
    });

    it('非空未注册目录失败且不删除既有内容', () => {
        const leftover = path.join(dir, '.worktrees', 'z');
        fs.mkdirSync(leftover, { recursive: true });
        fs.writeFileSync(path.join(leftover, 'keep.txt'), 'keep', 'utf8');

        const result = createWorktree({ name: 'z', cwd: dir });
        expect(result.action).toBe('failed');
        expect(result.code).toBe('target-dir-exists');
        expect(fs.existsSync(path.join(leftover, 'keep.txt'))).toBe(true);
    });

    it('目标分支已在主工作区检出时返回 branch-in-use 与提示', () => {
        runGit(['checkout', '-b', 'iagent/w'], dir);
        const result = createWorktree({ name: 'w', cwd: dir });
        expect(result.action).toBe('failed');
        expect(result.code).toBe('branch-in-use');
        expect(result.reason).toContain('iagent/w');
        expect(result.hint).toContain('主工作区');
    });

    it('从子目录执行时仍在仓库根创建并从项目根种子化', () => {
        fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
        fs.mkdirSync(path.join(dir, '.iagent'), { recursive: true });
        fs.writeFileSync(path.join(dir, '.iagent', 'config.yaml'), 'context: test\n', 'utf8');

        const result = createWorktree({ name: 'q', cwd: path.join(dir, 'sub') });
        expect(result.action).toBe('created');
        expect(normalized(result.worktreeAbsolutePath ?? '')).toBe(normalized(path.join(dir, '.worktrees', 'q')));
        expect(fs.existsSync(path.join(dir, '.worktrees', 'q', '.git'))).toBe(true);
        expect(fs.existsSync(path.join(dir, '.worktrees', 'q', '.iagent', 'config.yaml'))).toBe(true);
        expect(fs.existsSync(path.join(dir, 'sub', '.worktrees'))).toBe(false);
    });

    it('在目标 worktree 内重跑返回 reused 且不嵌套创建', () => {
        const first = createWorktree({ name: 'x', cwd: dir });
        expect(first.action).toBe('created');
        const linked = path.join(dir, '.worktrees', 'x');

        const rerun = createWorktree({ name: 'x', cwd: linked });
        expect(rerun.action).toBe('reused');
        expect(rerun.worktreePath).toBe('.worktrees/x');
        expect(normalized(rerun.worktreeAbsolutePath ?? '')).toBe(normalized(linked));
        expect(fs.existsSync(path.join(linked, '.worktrees', 'x'))).toBe(false);
    });

    it('从 linked worktree 内创建其他名称时落在主工作区根的 .worktrees 下', () => {
        expect(createWorktree({ name: 'x', cwd: dir }).action).toBe('created');
        const linked = path.join(dir, '.worktrees', 'x');

        const other = createWorktree({ name: 'y', cwd: linked });
        expect(other.action).toBe('created');
        expect(normalized(other.worktreeAbsolutePath ?? '')).toBe(normalized(path.join(dir, '.worktrees', 'y')));
        expect(fs.existsSync(path.join(linked, '.worktrees', 'y'))).toBe(false);
    });
});
