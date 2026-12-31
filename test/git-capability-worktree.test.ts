/**
 * worktree-branch-capability：worktree 内核能力测试（注入 runner，无真实进程）。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    deriveWorktreePath,
    validateWorktreeName,
    createWorktree,
    mergeWorktreeBranch,
    removeWorktree,
    type GitCommandRunner,
} from '../src/core/git-capability.js';

function makeTempDir(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-worktree-'));
}

interface CallRecord {
    args: readonly string[];
    cwd?: string;
}

function mockRunner(
    handler: (args: readonly string[], cwd?: string) => { status: number; stdout?: string; stderr?: string },
    calls: CallRecord[] = [],
): GitCommandRunner {
    return (_cmd, args, options) => {
        calls.push({ args, ...(options?.cwd === undefined ? {} : { cwd: options.cwd }) });
        const out = handler(args, options?.cwd);
        return { status: out.status, stdout: out.stdout ?? '', stderr: out.stderr ?? '' };
    };
}

describe('worktree 路径派生与名校验', () => {
    it('Scenario: 合法名称派生路径', () => {
        expect(deriveWorktreePath('worktree-branch-isolation')).toBe('.worktrees/worktree-branch-isolation');
        expect(validateWorktreeName('worktree-branch-isolation')).toBeNull();
    });

    it('Scenario: 非法名称拒绝', () => {
        expect(validateWorktreeName('../evil')).not.toBeNull();
        expect(validateWorktreeName('bad name')).not.toBeNull();
        const calls: CallRecord[] = [];
        const runner = mockRunner(() => ({ status: 0, stdout: 'main\n' }), calls);
        const result = createWorktree({ name: '../evil', cwd: makeTempDir(), runner });
        expect(result.action).toBe('failed');
        expect(calls).toEqual([]);
    });
});

describe('worktree 创建、复用与种子化', () => {
    let dir: string;
    beforeEach(() => {
        dir = makeTempDir();
    });
    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('Scenario: 首次创建成功并记录字段', () => {
        const calls: CallRecord[] = [];
        const runner = mockRunner((args) => {
            if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { status: 0, stdout: 'main\n' };
            if (args[0] === 'rev-parse' && args[1] === '--verify') return { status: 1 };
            if (args[0] === 'worktree' && args[1] === 'add') return { status: 0 };
            return { status: 1 };
        }, calls);
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('created');
        expect(result.worktreePath).toBe('.worktrees/x');
        expect(result.branch).toBe('iagent/x');
        expect(result.baseBranch).toBe('main');
        expect(calls.some((c) => c.args.join(' ') === 'worktree add .worktrees/x -b iagent/x main')).toBe(true);
    });

    it('Scenario: 已存在 worktree 复用', () => {
        fs.mkdirSync(path.join(dir, '.worktrees', 'x'), { recursive: true });
        const calls: CallRecord[] = [];
        const runner = mockRunner((args, cwd) => {
            if (args[1] === '--abbrev-ref' && cwd?.includes('.worktrees')) return { status: 0, stdout: 'iagent/x\n' };
            if (args[1] === '--abbrev-ref') return { status: 0, stdout: 'main\n' };
            return { status: 1 };
        }, calls);
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('reused');
        expect(calls.some((c) => c.args[0] === 'worktree' && c.args[1] === 'add')).toBe(false);
        expect(calls.some((c) => c.args[0] === 'worktree' && c.args[1] === 'prune')).toBe(false);
    });

    it('Scenario: 种子化复制被忽略数据', () => {
        fs.mkdirSync(path.join(dir, '.iagent'), { recursive: true });
        fs.writeFileSync(path.join(dir, '.iagent', 'config.yaml'), 'context: test\n', 'utf8');
        fs.mkdirSync(path.join(dir, 'openspec', 'specs', 'a'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'openspec', 'specs', 'a', 'spec.md'), '# spec\n', 'utf8');
        const runner = mockRunner((args) => {
            if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { status: 0, stdout: 'main\n' };
            if (args[0] === 'rev-parse' && args[1] === '--verify') return { status: 1 };
            if (args[0] === 'worktree' && args[1] === 'add') {
                fs.mkdirSync(path.join(dir, '.worktrees', 'x'), { recursive: true });
                return { status: 0 };
            }
            return { status: 1 };
        });
        const result = createWorktree({ name: 'x', cwd: dir, runner });
        expect(result.action).toBe('created');
        expect(fs.existsSync(path.join(dir, '.worktrees', 'x', '.iagent', 'config.yaml'))).toBe(true);
        expect(fs.existsSync(path.join(dir, '.worktrees', 'x', 'openspec', 'specs', 'a', 'spec.md'))).toBe(true);
        expect(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8')).toContain('.worktrees/');
    });

    it('Scenario: 依赖链接失败仅 WARN', () => {
        fs.writeFileSync(path.join(dir, 'node_modules'), 'not a directory', 'utf8');
        const runner = mockRunner((args) => {
            if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { status: 0, stdout: 'main\n' };
            if (args[0] === 'rev-parse' && args[1] === '--verify') return { status: 1 };
            if (args[0] === 'worktree' && args[1] === 'add') {
                fs.mkdirSync(path.join(dir, '.worktrees', 'x'), { recursive: true });
                return { status: 0 };
            }
            return { status: 1 };
        });
        const result = createWorktree({ name: 'x', cwd: dir, runner });
        expect(result.action).toBe('created');
        expect((result.warnings ?? []).some((w) => w.includes('依赖目录链接失败'))).toBe(true);
    });
});

describe('合并前基分支校验与 worktree 分支合并', () => {
    let dir: string;
    beforeEach(() => {
        dir = makeTempDir();
    });
    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('Scenario: 基分支一致且无冲突合并成功', () => {
        const calls: CallRecord[] = [];
        const runner = mockRunner((args) => {
            if (args[0] === 'rev-parse') return { status: 0, stdout: 'main\n' };
            if (args[0] === 'merge') return { status: 0 };
            return { status: 1 };
        }, calls);
        const result = mergeWorktreeBranch({ name: 'x', into: 'main', cwd: dir, runner });
        expect(result).toEqual({ ok: true, merged: true, conflicts: [] });
        expect(calls.some((c) => c.args.join(' ') === 'merge --no-ff --no-edit iagent/x')).toBe(true);
    });

    it('Scenario: 主工作区分支漂移暂停', () => {
        const calls: CallRecord[] = [];
        const runner = mockRunner((args) => {
            if (args[0] === 'rev-parse') return { status: 0, stdout: 'feature/other\n' };
            return { status: 0 };
        }, calls);
        const result = mergeWorktreeBranch({ name: 'x', into: 'main', cwd: dir, runner });
        expect(result.ok).toBe(false);
        expect(result.detail).toContain('不一致');
        expect(calls.some((c) => c.args[0] === 'checkout' || c.args[0] === 'merge')).toBe(false);
    });

    it('Scenario: 冲突返回清单且不 abort', () => {
        const calls: CallRecord[] = [];
        const runner = mockRunner((args) => {
            if (args[0] === 'rev-parse') return { status: 0, stdout: 'main\n' };
            if (args[0] === 'merge') return { status: 1, stderr: 'CONFLICT' };
            if (args[0] === 'diff') return { status: 0, stdout: 'src/a.ts\nsrc/b.ts\n' };
            return { status: 1 };
        }, calls);
        const result = mergeWorktreeBranch({ name: 'x', into: 'main', cwd: dir, runner });
        expect(result.ok).toBe(false);
        expect(result.conflicts).toEqual(['src/a.ts', 'src/b.ts']);
        const flat = calls.map((c) => c.args.join(' '));
        expect(flat.some((a) => a.includes('--abort'))).toBe(false);
        expect(flat.some((a) => a.includes('reset'))).toBe(false);
        expect(flat.some((a) => a.includes('stash'))).toBe(false);
    });
});

describe('worktree 移除与已合并分支清理', () => {
    let dir: string;
    beforeEach(() => {
        dir = makeTempDir();
    });
    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('Scenario: 移除成功并删除已合并分支', () => {
        const calls: CallRecord[] = [];
        const runner = mockRunner((args) => {
            if (args[0] === 'worktree' && args[1] === 'remove') return { status: 0 };
            if (args[0] === 'branch' && args[1] === '-d') return { status: 0 };
            return { status: 1 };
        }, calls);
        const result = removeWorktree({ name: 'x', branch: 'iagent/x', cwd: dir, runner });
        expect(result.action).toBe('removed');
        expect(result.branchDeleted).toBe(true);
        expect(calls.some((c) => c.args.join(' ') === 'worktree remove .worktrees/x')).toBe(true);
        expect(calls.some((c) => c.args.join(' ') === 'branch -d iagent/x')).toBe(true);
    });

    it('Scenario: 未合并分支保留', () => {
        const calls: CallRecord[] = [];
        const runner = mockRunner((args) => {
            if (args[0] === 'worktree' && args[1] === 'remove') return { status: 0 };
            if (args[0] === 'branch' && args[1] === '-d') return { status: 1, stderr: 'not fully merged' };
            return { status: 1 };
        }, calls);
        const result = removeWorktree({ name: 'x', branch: 'iagent/x', cwd: dir, runner });
        expect(result.action).toBe('removed');
        expect(result.branchDeleted).toBe(false);
        expect(calls.some((c) => c.args.includes('-D'))).toBe(false);
    });

    it('Scenario: 移除失败不抛错', () => {
        const runner = mockRunner(() => ({ status: 1, stderr: 'directory in use' }));
        const result = removeWorktree({ name: 'x', branch: 'iagent/x', cwd: dir, runner });
        expect(result.action).toBe('failed');
        expect(result.reason).toContain('in use');
    });
});

describe('失败降级与不破坏约束', () => {
    let dir: string;
    beforeEach(() => {
        dir = makeTempDir();
    });
    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('Scenario: 无 Git 返回失败状态', () => {
        const runner = mockRunner(() => ({ status: 1, stderr: 'not a git repository' }));
        const result = createWorktree({ name: 'x', cwd: dir, runner });
        expect(result.action).toBe('failed');
    });

    it('Scenario: 禁止破坏性命令', () => {
        const calls: CallRecord[] = [];
        const runner = mockRunner((args) => {
            if (args[0] === 'rev-parse') return { status: 0, stdout: 'main\n' };
            if (args[0] === 'worktree' && args[1] === 'add') return { status: 0 };
            if (args[0] === 'merge') return { status: 1, stderr: 'CONFLICT' };
            if (args[0] === 'diff') return { status: 0, stdout: '' };
            if (args[0] === 'worktree' && args[1] === 'remove') return { status: 0 };
            if (args[0] === 'branch' && args[1] === '-d') return { status: 0 };
            return { status: 1 };
        }, calls);
        createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        mergeWorktreeBranch({ name: 'x', into: 'main', cwd: dir, runner });
        removeWorktree({ name: 'x', branch: 'iagent/x', cwd: dir, runner });
        const flat = calls.map((c) => c.args.join(' '));
        expect(flat.some((a) => /\bstash\b/.test(a))).toBe(false);
        expect(flat.some((a) => a.includes('--abort'))).toBe(false);
        expect(flat.some((a) => a.includes('reset --hard'))).toBe(false);
        expect(flat.some((a) => a.includes('--force'))).toBe(false);
        expect(flat.some((a) => /worktree remove --force/.test(a))).toBe(false);
    });
});

describe('worktree 创建安全自愈与诊断（中断/重跑）', () => {
    let dir: string;
    beforeEach(() => {
        dir = makeTempDir();
    });
    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    interface PorcelainEntry {
        path: string;
        branch?: string;
        detached?: boolean;
        prunable?: boolean;
    }

    function porcelain(entries: PorcelainEntry[]): string {
        return `${entries
            .map((entry) =>
                [
                    `worktree ${entry.path}`,
                    'HEAD 0000000000000000000000000000000000000000',
                    entry.detached === true ? 'detached' : `branch refs/heads/${entry.branch ?? 'main'}`,
                    ...(entry.prunable === true ? ['prunable gitdir file points to non-existent location'] : []),
                ].join('\n'),
            )
            .join('\n\n')}\n`;
    }

    interface ScenarioOptions {
        toplevel?: string;
        branch?: string;
        list?: string | null;
        branchExists?: boolean;
        add?: (attempt: number, cwd?: string, args?: readonly string[]) => { status: number; stderr?: string };
        pruneStatus?: number;
    }

    function scenarioRunner(options: ScenarioOptions, calls: CallRecord[] = []): GitCommandRunner {
        let addAttempts = 0;
        return mockRunner((args, cwd) => {
            const line = args.join(' ');
            if (line === 'rev-parse --show-toplevel') {
                return { status: 0, stdout: `${options.toplevel ?? dir}\n` };
            }
            if (line === 'worktree list --porcelain') {
                if (options.list === null) return { status: 1, stderr: 'list unsupported' };
                return { status: 0, stdout: options.list ?? porcelain([{ path: dir, branch: 'main' }]) };
            }
            if (line === 'rev-parse --abbrev-ref HEAD') {
                return { status: 0, stdout: `${options.branch ?? 'main'}\n` };
            }
            if (args[0] === 'rev-parse' && args[1] === '--verify') {
                return { status: options.branchExists === true ? 0 : 1 };
            }
            if (line === 'worktree prune --expire now') {
                return { status: options.pruneStatus ?? 0 };
            }
            if (args[0] === 'worktree' && args[1] === 'add') {
                addAttempts += 1;
                if (options.add !== undefined) return options.add(addAttempts, cwd, args);
                if (cwd !== undefined) {
                    fs.mkdirSync(path.join(cwd, args[2] ?? ''), { recursive: true });
                }
                return { status: 0 };
            }
            return { status: 1 };
        }, calls);
    }

    it('Scenario: 失效注册（目录缺失 / prunable）→ prune 后重建', () => {
        const calls: CallRecord[] = [];
        const worktreeAbs = path.join(dir, '.worktrees', 'x');
        const runner = scenarioRunner(
            {
                branchExists: true,
                list: porcelain([
                    { path: dir, branch: 'main' },
                    { path: worktreeAbs, branch: 'iagent/x', prunable: true },
                ]),
            },
            calls,
        );
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('created');
        expect(result.worktreePath).toBe('.worktrees/x');
        const flat = calls.map((c) => c.args.join(' '));
        expect(flat).toContain('worktree prune --expire now');
        expect(flat).toContain('worktree add .worktrees/x iagent/x');
        expect(flat.indexOf('worktree prune --expire now')).toBeLessThan(
            flat.indexOf('worktree add .worktrees/x iagent/x'),
        );
    });

    it('Scenario: 目标空目录（未注册）→ 删除空目录后创建', () => {
        const worktreeAbs = path.join(dir, '.worktrees', 'x');
        fs.mkdirSync(worktreeAbs, { recursive: true });
        const calls: CallRecord[] = [];
        const runner = scenarioRunner({ list: porcelain([{ path: dir, branch: 'main' }]) }, calls);
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('created');
        expect(calls.some((c) => c.args.join(' ') === 'worktree add .worktrees/x -b iagent/x main')).toBe(true);
    });

    it('Scenario: 目标非空未注册目录 → failed(target-dir-exists) 且不删除', () => {
        const worktreeAbs = path.join(dir, '.worktrees', 'x');
        fs.mkdirSync(worktreeAbs, { recursive: true });
        fs.writeFileSync(path.join(worktreeAbs, 'keep.txt'), 'keep', 'utf8');
        const calls: CallRecord[] = [];
        const runner = scenarioRunner({ list: porcelain([{ path: dir, branch: 'main' }]) }, calls);
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('failed');
        expect(result.code).toBe('target-dir-exists');
        expect(result.hint).toContain('MUST NOT 自动递归删除');
        expect(fs.existsSync(path.join(worktreeAbs, 'keep.txt'))).toBe(true);
        expect(calls.some((c) => c.args[0] === 'worktree' && c.args[1] === 'add')).toBe(false);
    });

    it('Scenario: 分支已被其他存活 worktree 检出 → failed(branch-in-use) 带占用路径', () => {
        const other = path.join(dir, '.worktrees', 'other');
        fs.mkdirSync(other, { recursive: true });
        const calls: CallRecord[] = [];
        const runner = scenarioRunner(
            {
                list: porcelain([
                    { path: dir, branch: 'main' },
                    { path: other, branch: 'iagent/x' },
                ]),
            },
            calls,
        );
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('failed');
        expect(result.code).toBe('branch-in-use');
        expect(result.reason).toContain(other);
        expect(result.hint).toContain('git worktree remove');
        expect(calls.some((c) => c.args[0] === 'worktree' && c.args[1] === 'add')).toBe(false);
    });

    it('Scenario: 目标分支即主工作区当前分支 → failed(branch-in-use) 提示主工作区', () => {
        const runner = scenarioRunner({
            branch: 'iagent/x',
            list: porcelain([{ path: dir, branch: 'iagent/x' }]),
        });
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('failed');
        expect(result.code).toBe('branch-in-use');
        expect(result.hint).toContain('主工作区');
    });

    it('Scenario: 已在目标 linked worktree 内重跑 → reused 且不嵌套创建', () => {
        const linked = path.join(dir, '.worktrees', 'x');
        fs.mkdirSync(linked, { recursive: true });
        const calls: CallRecord[] = [];
        const runner = scenarioRunner(
            {
                toplevel: linked,
                branch: 'iagent/x',
                list: porcelain([
                    { path: dir, branch: 'main' },
                    { path: linked, branch: 'iagent/x' },
                ]),
            },
            calls,
        );
        const result = createWorktree({ name: 'x', cwd: linked, runner, seed: false });
        expect(result.action).toBe('reused');
        expect(result.worktreePath).toBe('.worktrees/x');
        expect(result.repoRoot).toBe(dir);
        expect(result.worktreeAbsolutePath).toBe(linked);
        expect(calls.some((c) => c.args[0] === 'worktree' && c.args[1] === 'add')).toBe(false);
    });

    it('Scenario: cwd 为子目录 → 以 toplevel 为基准创建并从项目根种子化', () => {
        const sub = path.join(dir, 'sub');
        fs.mkdirSync(sub, { recursive: true });
        fs.mkdirSync(path.join(dir, '.iagent'), { recursive: true });
        fs.writeFileSync(path.join(dir, '.iagent', 'config.yaml'), 'context: test\n', 'utf8');
        const calls: CallRecord[] = [];
        const runner = scenarioRunner({ toplevel: dir }, calls);
        const result = createWorktree({ name: 'x', cwd: sub, runner });
        expect(result.action).toBe('created');
        expect(result.repoRoot).toBe(dir);
        expect(result.worktreeAbsolutePath).toBe(path.join(dir, '.worktrees', 'x'));
        const addCall = calls.find((c) => c.args[0] === 'worktree' && c.args[1] === 'add');
        expect(addCall?.cwd).toBe(dir);
        expect(fs.existsSync(path.join(dir, '.worktrees', 'x', '.iagent', 'config.yaml'))).toBe(true);
    });

    it('Scenario: detached HEAD → failed(detached-head)', () => {
        const runner = scenarioRunner({ branch: 'HEAD', list: null });
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('failed');
        expect(result.code).toBe('detached-head');
    });

    it('Scenario: add 首次报失效注册特征 → prune 后重试一次成功', () => {
        const calls: CallRecord[] = [];
        const runner = scenarioRunner(
            {
                add: (attempt, cwd, args) => {
                    if (attempt === 1) {
                        return { status: 1, stderr: "fatal: '.worktrees/x' is a missing but already registered worktree" };
                    }
                    if (cwd !== undefined && args !== undefined) {
                        fs.mkdirSync(path.join(cwd, args[2] ?? ''), { recursive: true });
                    }
                    return { status: 0 };
                },
            },
            calls,
        );
        const result = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
        expect(result.action).toBe('created');
        const flat = calls.map((c) => c.args.join(' '));
        expect(flat.filter((a) => a === 'worktree add .worktrees/x -b iagent/x main')).toHaveLength(2);
        expect(flat.filter((a) => a === 'worktree prune --expire now')).toHaveLength(1);
    });
});

describe('并行流程与 worktree 隔离', () => {
    it('Scenario: 并行流程互不干扰（不同 name 独立路径与分支）', () => {
        const dir = makeTempDir();
        try {
            const calls: CallRecord[] = [];
            const runner = mockRunner((args) => {
                if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { status: 0, stdout: 'main\n' };
                if (args[0] === 'rev-parse' && args[1] === '--verify') return { status: 1 };
                if (args[0] === 'worktree' && args[1] === 'add') {
                    fs.mkdirSync(path.join(dir, args[2] ?? ''), { recursive: true });
                    return { status: 0 };
                }
                return { status: 1 };
            }, calls);
            const a = createWorktree({ name: 'x', cwd: dir, runner, seed: false });
            const b = createWorktree({ name: 'y', cwd: dir, runner, seed: false });
            expect(a.worktreePath).toBe('.worktrees/x');
            expect(b.worktreePath).toBe('.worktrees/y');
            expect(a.branch).not.toBe(b.branch);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});
