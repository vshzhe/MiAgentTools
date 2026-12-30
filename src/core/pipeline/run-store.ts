/**
 * 运行记录的落盘与并发入口。
 *
 * 记录放在项目公共根（有 Git 时为公共 .git 所在的工作树根）下的
 * `.openspec-tmp/runs/`，不跟随 worktree 移动；worktree 只被记录引用。
 * 更新采用同目录临时文件 + rename，并由记录级锁保证同一运行只有一个写入者。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnCommand } from '../child-process.js';
import {
    RUN_SCHEMA_VERSION,
    RunTransitionError,
    validateRunRecord,
    type RunRecord,
} from './run-state.js';

/** 工作区临时目录由既有 gitignore 规则排除；运行记录不得进入提交面 */
export const RUNS_DIR = path.join('.openspec-tmp', 'runs');

/** 锁的陈旧阈值：超过则视为上次进程异常退出 */
const STALE_LOCK_MS = 30_000;
const LOCK_WAIT_MS = 5_000;

function sleepMs(ms: number): void {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * 解析项目公共根目录。
 *
 * 在 linked worktree 中 `git rev-parse --git-common-dir` 指向主仓的 .git，
 * 取其父目录即所有 worktree 共享的控制根。无 Git 时使用给定的工作目录。
 */
export function resolveControlRoot(cwd: string = process.cwd()): string {
    const result = spawnCommand(
        'git',
        ['rev-parse', '--path-format=absolute', '--git-common-dir'],
        { cwd, stdio: 'pipe', timeout: 5_000 }
    );
    const raw = result.status === 0 ? (result.stdout ?? '').trim() : '';
    if (raw === '') {
        return cwd;
    }
    const commonDir = path.isAbsolute(raw) ? raw : path.resolve(cwd, raw);
    // 普通仓库与 linked worktree 的公共目录形如 <root>/.git；
    // 裸仓库没有工作树，不把其目录当作项目根。
    return path.basename(commonDir) === '.git' ? path.dirname(commonDir) : cwd;
}

/** 运行记录文件路径（runId 已经过安全字符归一化） */
export function runRecordPath(controlRoot: string, runId: string): string {
    if (!/^[a-zA-Z0-9._-]+$/.test(runId)) {
        throw new RunTransitionError(`非法运行 id：${runId}`);
    }
    return path.join(controlRoot, RUNS_DIR, `${runId}.json`);
}

function lockPathFor(recordPath: string): string {
    return `${recordPath}.lock`;
}

function pidAlive(pid: number): boolean {
    if (!Number.isInteger(pid) || pid <= 0) {
        return false;
    }
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

function acquireLock(recordPath: string): () => void {
    const lockPath = lockPathFor(recordPath);
    fs.mkdirSync(path.dirname(recordPath), { recursive: true });
    const deadline = Date.now() + LOCK_WAIT_MS;
    for (;;) {
        try {
            const fd = fs.openSync(lockPath, 'wx');
            fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), 'utf8');
            fs.closeSync(fd);
            return () => {
                try {
                    fs.rmSync(lockPath, { force: true });
                } catch {
                    // 锁文件已被清理时忽略
                }
            };
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (code !== 'EEXIST') {
                throw error;
            }
            let stale = false;
            try {
                const raw = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as {
                    pid?: number;
                    at?: number;
                };
                stale =
                    raw.at === undefined ||
                    Date.now() - raw.at > STALE_LOCK_MS ||
                    (raw.pid !== undefined && !pidAlive(raw.pid));
            } catch {
                stale = true;
            }
            if (stale) {
                fs.rmSync(lockPath, { force: true });
                continue;
            }
            if (Date.now() >= deadline) {
                throw new RunTransitionError(
                    `运行记录正被另一进程写入（锁：${lockPath}）；等待超时，请稍后重试`
                );
            }
            sleepMs(50);
        }
    }
}

/** 读取运行记录；不存在时返回 undefined */
export function loadRun(controlRoot: string, runId: string): RunRecord | undefined {
    const recordPath = runRecordPath(controlRoot, runId);
    if (!fs.existsSync(recordPath)) {
        return undefined;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new RunTransitionError(`运行记录无法解析（${recordPath}）：${message}`);
    }
    return validateRunRecord(parsed);
}

function writeAtomic(recordPath: string, record: RunRecord): void {
    const dir = path.dirname(recordPath);
    fs.mkdirSync(dir, { recursive: true });
    const temp = path.join(dir, `.${path.basename(recordPath)}.${process.pid}.tmp`);
    fs.writeFileSync(temp, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
    fs.renameSync(temp, recordPath);
}

/** 在锁内更新既有记录；回调抛错时不写盘 */
export function updateRun(
    controlRoot: string,
    runId: string,
    mutator: (record: RunRecord) => RunRecord
): RunRecord {
    const recordPath = runRecordPath(controlRoot, runId);
    const release = acquireLock(recordPath);
    try {
        const current = loadRun(controlRoot, runId);
        if (current === undefined) {
            throw new RunTransitionError(`运行记录不存在：${runId}`);
        }
        const next = mutator(current);
        validateRunRecord(next);
        writeAtomic(recordPath, next);
        return next;
    } finally {
        release();
    }
}

/**
 * 确认目标变更没有另一条活跃运行。
 *
 * 只允许同一变更同时存在一条活跃运行；已结束的（completed / cancelled）不阻止新运行。
 */
export function assertChangeHasNoActiveRun(
    controlRoot: string,
    changeName: string | undefined,
    excludeRunId?: string
): void {
    if (changeName === undefined) {
        return;
    }
    const conflict = listRuns(controlRoot).find(
        (record) =>
            record.status === 'active' &&
            record.changeName === changeName &&
            record.id !== excludeRunId
    );
    if (conflict !== undefined) {
        throw new RunTransitionError(
            `变更 ${changeName} 已有活跃运行 ${conflict.id}；先查询或取消该运行，再绑定新的运行`
        );
    }
}

/** 新建记录；同 id 记录已存在时拒绝，避免静默覆盖正在进行的流程 */
export function createRunRecord(controlRoot: string, record: RunRecord): RunRecord {
    if (record.schemaVersion !== RUN_SCHEMA_VERSION) {
        throw new RunTransitionError('新建运行记录的版本不匹配');
    }
    const recordPath = runRecordPath(controlRoot, record.id);
    const release = acquireLock(recordPath);
    try {
        if (fs.existsSync(recordPath)) {
            throw new RunTransitionError(
                `运行 ${record.id} 已存在；请先查询状态或取消后再新建`
            );
        }
        assertChangeHasNoActiveRun(controlRoot, record.changeName, record.id);
        validateRunRecord(record);
        writeAtomic(recordPath, record);
        return record;
    } finally {
        release();
    }
}

/** 列出全部可解析的运行记录（按更新时间倒序） */
export function listRuns(controlRoot: string): RunRecord[] {
    const dir = path.join(controlRoot, RUNS_DIR);
    if (!fs.existsSync(dir)) {
        return [];
    }
    const records: RunRecord[] = [];
    for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith('.json')) {
            continue;
        }
        const runId = name.slice(0, -'.json'.length);
        try {
            const record = loadRun(controlRoot, runId);
            if (record !== undefined) {
                records.push(record);
            }
        } catch {
            // 损坏的记录由 show 单条读取报告，列表跳过以免拖垮全部查询
        }
    }
    return records.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

/**
 * 按变更或运行 id 解析当前应操作的运行。
 *
 * 优先精确 runId；否则取同一变更最近更新的一条活跃记录。多条活跃记录时
 * 要求显式传入 --run，防止把状态写到另一条流程。
 */
export function resolveRun(
    controlRoot: string,
    options: { runId?: string; changeName?: string } = {}
): RunRecord | undefined {
    if (options.runId !== undefined) {
        return loadRun(controlRoot, options.runId);
    }
    const candidates = listRuns(controlRoot).filter(
        (record) =>
            options.changeName === undefined || record.changeName === options.changeName
    );
    const active = candidates.filter((record) => record.status === 'active');
    if (active.length > 1) {
        throw new RunTransitionError(
            `变更 ${options.changeName ?? ''} 有 ${active.length} 条活跃运行；请用 --run 指定`
        );
    }
    return active[0] ?? candidates[0];
}
