import { describe, it, expect } from 'vitest';

import {
    DAEMON_LOG_TAIL_LINES,
    TRIAD_TOLERANCE_MS,
    cleanupCodegraphStaleArtifacts,
    evaluateCodegraphLock,
    findLatestLogTimestamp,
    readCodegraphSnapshot,
    type CodegraphSnapshot,
} from '../src/core/codegraph-state.js';

const NOW = Date.parse('2026-12-12T12:27:22.389Z');

/** 构造带指定文件内容的快照读取器（键为项目相对 posix 路径） */
function reader(files: Record<string, string>) {
    const normalized = Object.fromEntries(
        Object.entries(files).map(([name, body]) => [normalizeKey(name), body]),
    );
    return {
        readFile: (filePath: string) => normalized[normalizeKey(filePath)],
        exists: (filePath: string) => normalizeKey(filePath) in normalized,
    };
}

/** 归一化到「项目相对 posix」形态，屏蔽 `path.join` 的平台差异与项目根前缀 */
function normalizeKey(filePath: string): string {
    return filePath
        .replaceAll('\\', '/')
        .replace(/^.*?(?=\.codegraph\/)/, '');
}

/** 日志行模板 */
function logLine(iso: string, pid: number): string {
    return `[${iso}] [CodeGraph daemon] Listening on \\\\.\\pipe\\codegraph-x (pid ${pid}, v1.6.2). Idle timeout 300000ms.`;
}

function makeSnapshot(overrides: Partial<CodegraphSnapshot> = {}): CodegraphSnapshot {
    return {
        projectRoot: '/repo',
        dirExists: true,
        indexLock: { state: 'absent' },
        writer: { state: 'absent' },
        rebuild: { state: 'absent' },
        daemon: { state: 'absent' },
        daemonLog: [],
        daemonLogTruncated: false,
        ...overrides,
    };
}

describe('readCodegraphSnapshot', () => {
    it('四类锁全部缺失时每项为 absent 且不抛错', () => {
        const snapshot = readCodegraphSnapshot('/repo', reader({}));
        expect(snapshot.dirExists).toBe(false);
        expect(snapshot.indexLock.state).toBe('absent');
        expect(snapshot.writer.state).toBe('absent');
        expect(snapshot.rebuild.state).toBe('absent');
        expect(snapshot.daemon.state).toBe('absent');
        expect(snapshot.daemonLog).toEqual([]);
    });

    it('把 codegraph.lock 解析为裸 PID，把 writer.pid 解析为 JSON', () => {
        const snapshot = readCodegraphSnapshot(
            '/repo',
            reader({
                '.codegraph/codegraph.lock': '31234\n',
                '.codegraph/writer.pid': JSON.stringify({
                    pid: 6452,
                    mode: 'daemon',
                    startedAt: NOW - 1000,
                    ready: true,
                }),
            }),
        );
        expect(snapshot.indexLock).toMatchObject({ state: 'parsed', pid: 31234 });
        expect(snapshot.writer).toMatchObject({
            state: 'parsed',
            pid: 6452,
            mode: 'daemon',
            ready: true,
        });
    });

    it('日志只读尾部有界并容忍文件缺失', () => {
        const lines = Array.from({ length: DAEMON_LOG_TAIL_LINES + 50 }, (_, index) =>
            logLine(new Date(NOW - (DAEMON_LOG_TAIL_LINES + 50 - index) * 1000).toISOString(), 1000),
        );
        const snapshot = readCodegraphSnapshot(
            '/repo',
            reader({ '.codegraph/daemon.log': lines.join('\n') }),
        );
        expect(snapshot.daemonLogTruncated).toBe(true);
        expect(snapshot.daemonLog.length).toBeLessThanOrEqual(DAEMON_LOG_TAIL_LINES);

        const missing = readCodegraphSnapshot('/repo', reader({}));
        expect(missing.daemonLog).toEqual([]);
        expect(missing.daemonLogTruncated).toBe(false);
    });

    it('日志中的旧 PID 记录不会被当作当前写者', () => {
        const snapshot = readCodegraphSnapshot(
            '/repo',
            reader({
                '.codegraph/daemon.log': [
                    logLine('2026-10-12T15:53:24.287Z', 20336),
                    logLine('2026-12-12T12:27:22.389Z', 6452),
                ].join('\n'),
            }),
        );
        expect(findLatestLogTimestamp(snapshot.daemonLog, 6452)).toBe(NOW);
        expect(findLatestLogTimestamp(snapshot.daemonLog, 20336)).toBe(
            Date.parse('2026-10-12T15:53:24.287Z'),
        );
        expect(findLatestLogTimestamp(snapshot.daemonLog, 999)).toBeUndefined();
    });
});

describe('evaluateCodegraphLock — 五态判定', () => {
    const alive = () => true;
    const dead = () => false;

    it('三元一致判定为健康写者', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW - 500, ready: true },
            daemon: { state: 'parsed', pid: 6452, startedAt: NOW - 500 },
            daemonLog: [{ timestamp: NOW, pid: 6452, line: 'x' }],
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: alive });
        expect(verdict.lockState).toBe('healthy-writer');
        expect(verdict.action).toBe('read-only');
        expect(verdict.evidence.triad.consistent).toBe(true);
        expect(verdict.evidence.triad.deltaMs).toBeLessThanOrEqual(TRIAD_TOLERANCE_MS);
    });

    it('PID 存活但日志无该 PID → stale-suspect（PID 复用）', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 7172, mode: 'direct', startedAt: NOW, ready: true },
            daemonLog: [{ timestamp: NOW, pid: 6452, line: 'x' }],
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: alive });
        expect(verdict.lockState).toBe('stale-suspect');
        expect(verdict.action).toBe('read-only');
        expect(verdict.evidence.triad.reason).toBe('log-pid-missing');
    });

    it('时间戳差超过阈值 → stale-suspect（时间戳不符）', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW - 600_000, ready: true },
            daemonLog: [{ timestamp: NOW, pid: 6452, line: 'x' }],
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: alive });
        expect(verdict.lockState).toBe('stale-suspect');
        expect(verdict.evidence.triad.reason).toBe('timestamp-skew');
    });

    it('死写锁且无存活写者 → stale-recoverable / unlock-once', () => {
        const snapshot = makeSnapshot({
            indexLock: { state: 'parsed', pid: 31234 },
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW, ready: true },
        });
        const verdict = evaluateCodegraphLock(snapshot, {
            isProcessAlive: (pid) => pid === 6452,
        });
        expect(verdict.lockState).toBe('stale-suspect');

        const recoverable = makeSnapshot({
            indexLock: { state: 'parsed', pid: 31234 },
            writer: { state: 'absent' },
        });
        const recovered = evaluateCodegraphLock(recoverable, { isProcessAlive: dead });
        expect(recovered.lockState).toBe('stale-recoverable');
        expect(recovered.action).toBe('unlock-once');
    });

    it('重建进行中 → rebuild-in-progress / wait-retry，绝不 unlock', () => {
        const snapshot = makeSnapshot({
            rebuild: { state: 'parsed', pid: 8888, startedAt: NOW },
            indexLock: { state: 'parsed', pid: 31234 },
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: alive });
        expect(verdict.lockState).toBe('rebuild-in-progress');
        expect(verdict.action).toBe('wait-retry');
        expect(verdict.action).not.toBe('unlock-once');
    });

    it('四类锁全部缺失 → no-lock / sync-once', () => {
        const verdict = evaluateCodegraphLock(makeSnapshot(), { isProcessAlive: alive });
        expect(verdict.lockState).toBe('no-lock');
        expect(verdict.action).toBe('sync-once');
    });

    it('解析失败按 stale-suspect 处理', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'unparsable', raw: '{oops' },
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: alive });
        expect(verdict.lockState).toBe('stale-suspect');
        expect(verdict.action).toBe('read-only');
        expect(verdict.evidence.triad.reason).toBe('unparsable');
    });
});

describe('evaluateCodegraphLock — 边界', () => {
    it('daemon.pid 存活但 socket 不通时按健康写者只读复用', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW, ready: true },
            daemon: { state: 'parsed', pid: 6452, startedAt: NOW, socketPath: '\\\\.\\pipe\\gone' },
            daemonLog: [{ timestamp: NOW, pid: 6452, line: 'x' }],
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: () => true });
        expect(verdict.lockState).toBe('healthy-writer');
        expect(verdict.action).toBe('read-only');
    });

    it('存活探测抛错时按存活处理（fail-safe，不判可恢复）', () => {
        const snapshot = makeSnapshot({
            indexLock: { state: 'parsed', pid: 31234 },
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW, ready: true },
        });
        const verdict = evaluateCodegraphLock(snapshot, {
            isProcessAlive: () => {
                throw new Error('access denied');
            },
        });
        expect(verdict.lockState).not.toBe('stale-recoverable');
    });

    it('仅 writer.pid 的 PID 已死时不触发 unlock，转 stale-cleanable / cleanup-once', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 6452, mode: 'direct', startedAt: NOW },
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: () => false });
        expect(verdict.action).not.toBe('unlock-once');
        expect(verdict.lockState).toBe('stale-cleanable');
        expect(verdict.action).toBe('cleanup-once');
    });
});

describe('evaluateCodegraphLock — 第六态 stale-cleanable 与 ready:false', () => {
    const dead = () => false;

    it('已死 writer.pid + daemon.pid 且无存活产物 → stale-cleanable / cleanup-once', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW, ready: true },
            daemon: { state: 'parsed', pid: 6452, startedAt: NOW },
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: dead });
        expect(verdict.lockState).toBe('stale-cleanable');
        expect(verdict.action).toBe('cleanup-once');
    });

    it('存在任一存活产物时不判 stale-cleanable', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW, ready: true },
            daemon: { state: 'parsed', pid: 7172, startedAt: NOW },
        });
        const verdict = evaluateCodegraphLock(snapshot, {
            isProcessAlive: (pid) => pid === 7172,
        });
        expect(verdict.lockState).toBe('stale-suspect');
        expect(verdict.lockState).not.toBe('stale-cleanable');
    });

    it('writer.pid 存活但 ready:false → stale-suspect / read-only', () => {
        const snapshot = makeSnapshot({
            writer: { state: 'parsed', pid: 6452, mode: 'daemon', startedAt: NOW, ready: false },
            daemonLog: [{ timestamp: NOW, pid: 6452, line: 'x' }],
        });
        const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: () => true });
        expect(verdict.lockState).toBe('stale-suspect');
        expect(verdict.action).toBe('read-only');
        expect(verdict.evidence.triad.reason).toBe('not-ready');
    });
});

describe('cleanupCodegraphStaleArtifacts', () => {
    /** 内存文件系统（镜像 readFile / exists / unlink 注入面） */
    function memFs(files: Record<string, string>) {
        const map = new Map(
            Object.entries(files).map(([name, body]) => [normalizeKey(name), body]),
        );
        return {
            map,
            readFile: (filePath: string) => map.get(normalizeKey(filePath)),
            exists: (filePath: string) => map.has(normalizeKey(filePath)),
            unlink: (filePath: string) => {
                const key = normalizeKey(filePath);
                if (!map.has(key)) throw new Error(`ENOENT: ${key}`);
                map.delete(key);
            },
        };
    }

    const dead = () => false;
    const writerJson = JSON.stringify({ pid: 6452, mode: 'daemon', startedAt: NOW, ready: true });
    const daemonJson = JSON.stringify({ pid: 6452, version: '1.6.2', startedAt: NOW });

    it('清理已死 writer.pid 与 daemon.pid，清理后判定回到 no-lock', () => {
        const fsx = memFs({
            '.codegraph/writer.pid': writerJson,
            '.codegraph/daemon.pid': daemonJson,
        });
        const result = cleanupCodegraphStaleArtifacts('/repo', {
            ...fsx,
            isProcessAlive: dead,
        });
        expect(result.lockStateBefore).toBe('stale-cleanable');
        expect(result.removed.sort()).toEqual(['daemon.pid', 'writer.pid']);
        expect(fsx.map.size).toBe(0);
        const after = evaluateCodegraphLock(
            readCodegraphSnapshot('/repo', { ...fsx, isProcessAlive: dead }),
            { isProcessAlive: dead },
        );
        expect(after.lockState).toBe('no-lock');
    });

    it('存活写者存在时一个文件也不删', () => {
        const fsx = memFs({
            '.codegraph/writer.pid': writerJson,
            '.codegraph/daemon.pid': daemonJson,
        });
        const result = cleanupCodegraphStaleArtifacts('/repo', {
            ...fsx,
            isProcessAlive: (pid) => pid === 6452,
        });
        expect(result.removed).toEqual([]);
        expect(result.preserved.map((entry) => entry.file).sort()).toEqual(['daemon.pid', 'writer.pid']);
        expect(fsx.map.has('.codegraph/daemon.pid')).toBe(true);
    });

    it('不可解析产物保留（整个清理步骤不删任何文件）', () => {
        const fsx = memFs({
            '.codegraph/writer.pid': '{oops',
            '.codegraph/daemon.pid': daemonJson,
        });
        const result = cleanupCodegraphStaleArtifacts('/repo', {
            ...fsx,
            isProcessAlive: dead,
        });
        expect(result.removed).toEqual([]);
        expect(result.preserved).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ file: 'writer.pid', reason: 'unparsable' }),
                expect.objectContaining({ file: 'daemon.pid', reason: 'other-artifact-present' }),
            ]),
        );
        expect(fsx.map.size).toBe(2);
    });

    it('竞态内容变化时跳过删除并记 WARN', () => {
        const fsx = memFs({ '.codegraph/writer.pid': writerJson });
        let writerReads = 0;
        const result = cleanupCodegraphStaleArtifacts('/repo', {
            ...fsx,
            isProcessAlive: dead,
            readFile: (filePath: string) => {
                if (!filePath.endsWith('writer.pid')) return undefined;
                writerReads += 1;
                return writerReads === 1 ? writerJson : `${writerJson} `;
            },
        });
        expect(result.removed).toEqual([]);
        expect(result.skipped).toEqual(
            expect.arrayContaining([expect.objectContaining({ file: 'writer.pid', reason: 'content-changed' })]),
        );
        expect(result.warnings.join('\n')).toContain('内容发生变化');
        expect(fsx.map.has('.codegraph/writer.pid')).toBe(true);
    });

    it('dry-run 不执行删除', () => {
        const fsx = memFs({ '.codegraph/writer.pid': writerJson });
        const result = cleanupCodegraphStaleArtifacts('/repo', {
            ...fsx,
            isProcessAlive: dead,
            dryRun: true,
        });
        expect(result.dryRun).toBe(true);
        expect(result.removed).toEqual([]);
        expect(result.wouldRemove).toEqual(['writer.pid']);
        expect(fsx.map.has('.codegraph/writer.pid')).toBe(true);
    });

    it('删除失败记入 warnings 而不抛出', () => {
        const fsx = memFs({ '.codegraph/writer.pid': writerJson });
        const result = cleanupCodegraphStaleArtifacts('/repo', {
            ...fsx,
            isProcessAlive: dead,
            unlink: () => {
                throw new Error('EPERM');
            },
        });
        expect(result.removed).toEqual([]);
        expect(result.skipped).toEqual(
            expect.arrayContaining([expect.objectContaining({ file: 'writer.pid', reason: 'unlink-failed' })]),
        );
        expect(result.warnings.join('\n')).toContain('删除失败');
    });
});

describe('readCodegraphSnapshot — 真实文件读入边界', () => {
    it('大日志文件只从尾部读取，不在内存里拼全文', async () => {
        const fs = await import('node:fs');
        const os = await import('node:os');
        const path = await import('node:path');
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-lock-'));
        try {
            const cgDir = path.join(dir, '.codegraph');
            fs.mkdirSync(cgDir, { recursive: true });
            // 生成一个远超单块（16KB）的日志，末尾放一条可识别记录
            const filler = `${'[2026-01-01T00:00:00.000Z] [CodeGraph daemon] noise line without pid marker\n'.repeat(2000)}`;
            const tailLine = logLine('2026-12-12T12:27:22.389Z', 6452);
            fs.writeFileSync(path.join(cgDir, 'daemon.log'), `${filler}${tailLine}\n`);
            const size = fs.statSync(path.join(cgDir, 'daemon.log')).size;
            expect(size).toBeGreaterThan(16 * 1024);

            const snapshot = readCodegraphSnapshot(dir);
            expect(findLatestLogTimestamp(snapshot.daemonLog, 6452)).toBe(NOW);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});
