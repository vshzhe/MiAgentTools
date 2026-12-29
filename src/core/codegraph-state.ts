/**
 * CodeGraph 锁产物采集与判定内核。
 *
 * 背景（变更 `harden-codegraph-lock-recovery` / D1–D10）：技能正文长期只认
 * `.codegraph/writer.pid` 一个文件，且把「PID 存活」等同于「daemon 健康」。
 * 实测 CodeGraph v1.6.2 的实现并非如此：
 *
 *   - `codegraph.lock`   —— **裸 PID 文本**写锁（`utils.js:FileLock`），CLI 索引 / sync 持有；
 *     `codegraph unlock` 只删它，死 PID 会被下一次 acquire 自我覆盖。
 *   - `writer.pid`       —— **JSON** 写者归属（`mcp/writer-lock.js`），死 PID 由下次 acquire 自愈，
 *     `codegraph unlock` **不会**删除它。
 *   - `rebuild.pid`      —— **JSON** 重建意图（`codegraph index`），持有期间抛
 *     `CodeGraph index rebuild is in progress`。
 *   - `daemon.pid`       —— **JSON** daemon 归属；`unlock` 的 `clearStaleDaemonArtifacts`
 *     会在 socket 身份探测后清理陈旧记录。
 *   - `daemon.log`       —— 文本行 `[ISO 时间戳] ... (pid N, vX)`，**不轮转**（本机已 201KB，
 *     含数月前旧 `Listening` 行），故必须按 PID 过滤取最近一条。
 *
 * 两条判据 MUST 区分：判**索引可用性**只走能力探测通道；判**占用状态**读锁产物
 * 属显式路径读取（失败即「无锁」），不构成对前者的替代。
 *
 * 设计要点（对齐 `readiness.ts` / `version-bump.ts` 的纯函数内核惯例）：
 *   - `readCodegraphSnapshot` 承担全部 I/O，`fs` 与存活探测可注入；
 *   - `evaluateCodegraphLock` 是**纯函数**，同样输入必得同样输出；
 *   - 判定失败一律 fail-safe（`stale-suspect` / 按存活处理），绝不误删活跃写者的锁。
 *
 * 契约见 `openspec/specs/codegraph-lock-state/spec.md`。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

/** CodeGraph 索引目录名（相对项目根） */
export const CODEGRAPH_DIR_NAME = '.codegraph';

/** 锁产物文件名 */
export const LOCK_FILE_NAMES = {
    /** 裸 PID 写锁（CLI 索引 / sync 持有） */
    indexLock: 'codegraph.lock',
    /** JSON 写者归属（daemon / direct / fallback） */
    writer: 'writer.pid',
    /** JSON 重建意图（codegraph index 持有） */
    rebuild: 'rebuild.pid',
    /** JSON daemon 归属 */
    daemon: 'daemon.pid',
} as const;

/** daemon 诊断日志文件名 */
export const DAEMON_LOG_NAME = 'daemon.log';

/** 日志尾部默认读取行数（有界，MUST NOT 全量读取） */
export const DAEMON_LOG_TAIL_LINES = 200;

/**
 * 三元一致性时间差阈值（毫秒）。
 *
 * `writer.pid.startedAt` 与 `daemon.log` 中同 PID 记录的时间戳差超过本阈值即判
 * `stale-suspect` —— 覆盖 daemon 启动到写 `ready:true` 的正常跨度，同时能识别
 * 「PID 被系统复用、锁文件是历史残留」的场景。
 */
export const TRIAD_TOLERANCE_MS = 60_000;

/** 单条锁产物的读取结果 */
export type LockArtifactState = 'absent' | 'unparsable' | 'parsed';

/** `codegraph.lock`（裸 PID 文本） */
export interface IndexLockSnapshot {
    state: LockArtifactState;
    /** 解析出的 PID（state=parsed 时存在） */
    pid?: number;
    /** 原始内容（用于证据留痕与诊断） */
    raw?: string;
}

/** `writer.pid` / `rebuild.pid`（JSON，结构相同） */
export interface WriterLockSnapshot {
    state: LockArtifactState;
    pid?: number;
    /** `direct` | `daemon` | `fallback` */
    mode?: string;
    startedAt?: number;
    ready?: boolean;
    raw?: string;
}

/** `daemon.pid`（JSON） */
export interface DaemonPidSnapshot {
    state: LockArtifactState;
    pid?: number;
    version?: string;
    socketPath?: string;
    startedAt?: number;
    raw?: string;
}

/** `daemon.log` 中一行可识别记录 */
export interface DaemonLogEntry {
    /** 行内 ISO 时间戳解析出的毫秒值 */
    timestamp: number;
    /** 该行出现的 PID */
    pid: number;
    /** 原始行（截断到 200 字符，避免证据膨胀） */
    line: string;
}

/** 锁快照（`readCodegraphSnapshot` 的产出） */
export interface CodegraphSnapshot {
    /** 项目根（原样记录，便于诊断） */
    projectRoot: string;
    /** `.codegraph/` 目录是否存在 */
    dirExists: boolean;
    indexLock: IndexLockSnapshot;
    writer: WriterLockSnapshot;
    rebuild: WriterLockSnapshot;
    daemon: DaemonPidSnapshot;
    /** `daemon.log` 尾部可识别记录（按文件顺序） */
    daemonLog: readonly DaemonLogEntry[];
    /** 日志是否因有界读取被截断 */
    daemonLogTruncated: boolean;
}

/** 锁状态五态（契约见规格） */
export type LockState =
    | 'no-lock'
    | 'healthy-writer'
    | 'stale-suspect'
    | 'stale-recoverable'
    | 'stale-cleanable'
    | 'rebuild-in-progress';

/** 动作建议 */
export type LockAction = 'read-only' | 'unlock-once' | 'sync-once' | 'cleanup-once' | 'wait-retry' | 'skip';

/** 三元一致性各分项结论 */
export interface TriadEvidence {
    /** `writer.pid` 的 PID 是否存活 */
    pidAlive?: boolean;
    /** 日志中是否找到同 PID 记录 */
    logPidFound?: boolean;
    /** 同 PID 最近日志时间戳（毫秒） */
    logTimestamp?: number;
    /** 锁记录 `startedAt`（毫秒） */
    startedAt?: number;
    /** 时间戳差绝对值（毫秒） */
    deltaMs?: number;
    /** 一致性是否通过 */
    consistent?: boolean;
    /** 未通过时的原因码 */
    reason?: 'pid-dead' | 'log-pid-missing' | 'timestamp-skew' | 'unparsable' | 'not-ready';
}

/** 判定结论（`evaluateCodegraphLock` 的产出） */
export interface CodegraphLockVerdict {
    lockState: LockState;
    action: LockAction;
    evidence: {
        triad: TriadEvidence;
        /** 参与判定的锁产物状态摘要（不含原始正文） */
        artifacts: {
            indexLock: LockArtifactState;
            writer: LockArtifactState;
            rebuild: LockArtifactState;
            daemon: LockArtifactState;
        };
    };
}

/** 存活探测函数（只读、无副作用；`EPERM` 视为存活） */
export type ProcessAliveProbe = (pid: number) => boolean;

/** 快照采集依赖注入 */
export interface ReadSnapshotOptions {
    /** 读取文件内容（不存在返回 undefined） */
    readFile?: (filePath: string) => string | undefined;
    /** 文件是否存在 */
    exists?: (filePath: string) => boolean;
    /** 进程存活探测（缺省用 `process.kill(pid, 0)` 语义） */
    isProcessAlive?: ProcessAliveProbe;
    /** 日志尾部读取行数（缺省 `DAEMON_LOG_TAIL_LINES`） */
    logTailLines?: number;
    /**
     * 尾部读取实现（缺省从文件末尾按块回退）。
     *
     * 注入 `readFile` 的测试场景下不派生真实文件句柄；生产路径用默认实现，
     * 保证「不把整份日志读入内存」。
     */
    readLogTail?: (filePath: string, lines: number) => string | undefined;
}

/**
 * 默认存活探测：`process.kill(pid, 0)` 语义，`EPERM` 视为存活。
 *
 * 与 CodeGraph 自身 `isProcessAlive`（`writer-lock.js` / `daemon-registry.js`）一致：
 * `EPERM` 说明进程存在但不属于当前用户，MUST NOT 据此判死。
 */
export function defaultIsProcessAlive(pid: number): boolean {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        return code === 'EPERM';
    }
}

/** 解析裸 PID 文本（`codegraph.lock`） */
function parseBarePid(raw: string): number | undefined {
    const trimmed = raw.trim();
    if (trimmed === '') return undefined;
    // 只接受纯十进制；兼容历史上可能带换行 / 空格
    if (!/^\d+$/.test(trimmed)) return undefined;
    const pid = Number.parseInt(trimmed, 10);
    return Number.isInteger(pid) && pid > 0 ? pid : undefined;
}

/** 解析 JSON 锁文件（`writer.pid` / `rebuild.pid` / `daemon.pid`） */
function parseJsonLock(raw: string): Record<string, unknown> | undefined {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
        return parsed as Record<string, unknown>;
    } catch {
        return undefined;
    }
}

/** 从 JSON 对象取正整数 PID */
function pickPid(value: unknown): number | undefined {
    if (typeof value !== 'number') return undefined;
    if (!Number.isInteger(value) || value <= 0) return undefined;
    return value;
}

/** 采集 `codegraph.lock` */
function readIndexLock(raw: string | undefined): IndexLockSnapshot {
    if (raw === undefined) return { state: 'absent' };
    const pid = parseBarePid(raw);
    return pid === undefined ? { state: 'unparsable', raw } : { state: 'parsed', pid, raw };
}

/** 采集 `writer.pid` / `rebuild.pid` */
function readWriterLock(raw: string | undefined): WriterLockSnapshot {
    if (raw === undefined) return { state: 'absent' };
    const parsed = parseJsonLock(raw);
    if (parsed === undefined) return { state: 'unparsable', raw };
    const pid = pickPid(parsed['pid']);
    if (pid === undefined) return { state: 'unparsable', raw };
    const snapshot: WriterLockSnapshot = { state: 'parsed', pid, raw };
    if (typeof parsed['mode'] === 'string') snapshot.mode = parsed['mode'];
    if (typeof parsed['startedAt'] === 'number') snapshot.startedAt = parsed['startedAt'];
    if (typeof parsed['ready'] === 'boolean') snapshot.ready = parsed['ready'];
    return snapshot;
}

/** 采集 `daemon.pid` */
function readDaemonPid(raw: string | undefined): DaemonPidSnapshot {
    if (raw === undefined) return { state: 'absent' };
    const parsed = parseJsonLock(raw);
    if (parsed === undefined) return { state: 'unparsable', raw };
    const pid = pickPid(parsed['pid']);
    if (pid === undefined) return { state: 'unparsable', raw };
    const snapshot: DaemonPidSnapshot = { state: 'parsed', pid, raw };
    if (typeof parsed['version'] === 'string') snapshot.version = parsed['version'];
    if (typeof parsed['socketPath'] === 'string') snapshot.socketPath = parsed['socketPath'];
    if (typeof parsed['startedAt'] === 'number') snapshot.startedAt = parsed['startedAt'];
    return snapshot;
}

/**
 * 从日志行提取 `[ISO 时间戳]` 与 `(pid N`。
 *
 * 真实格式（`mcp/daemon.js`）：`[2026-12-12T12:27:22.389Z] [CodeGraph daemon] Listening on ... (pid 6452, v1.6.2).`
 * 判据宽松到「行内先有 ISO 时间戳，后有 pid 数字」，以覆盖 `Shutting down (idle timeout; clients=0)`
 * 之外的其余日志行（无 pid 的行直接忽略）。
 */
function parseDaemonLogLine(line: string): DaemonLogEntry | undefined {
    const timestampMatch = /^\[(\d{4}-\d{2}-\d{2}T[\d:.]+Z?)\]/.exec(line.trim());
    if (timestampMatch === null) return undefined;
    const timestamp = Date.parse(timestampMatch[1]);
    if (Number.isNaN(timestamp)) return undefined;
    const pidMatch = /\(pid\s+(\d+)/.exec(line);
    if (pidMatch === null) return undefined;
    const pid = Number.parseInt(pidMatch[1], 10);
    if (!Number.isInteger(pid) || pid <= 0) return undefined;
    return { timestamp, pid, line: line.trim().slice(0, 200) };
}

/**
 * 从日志文件**尾部**读取至多 `tailLines` 行（真正有界，MUST NOT 全量读入内存）。
 *
 * 按固定大小的块从文件末尾向前读，直到凑够行数或到达文件头 —— 日志不轮转
 * （本机已 200KB+），全量 `readFile` 既浪费又会随运行时长线性增长。
 * 注入 `readFile` 时退化为「读全文再切尾」（测试用，避免依赖真实文件句柄）。
 */
function readDaemonLogTail(
    logPath: string,
    readFile: (filePath: string) => string | undefined,
    tailLines: number,
    readTail?: (filePath: string, lines: number) => string | undefined,
): { entries: DaemonLogEntry[]; truncated: boolean } {
    const raw = readTail !== undefined
        ? readTail(logPath, tailLines)
        : readFile(logPath);
    if (raw === undefined) return { entries: [], truncated: false };
    // 注入式 readFlex 返回全文时按行数切尾；真实 readTail 已只返回尾部
    const allLines = raw.split(/\r?\n/);
    const truncated = allLines.length > tailLines;
    const tail = truncated ? allLines.slice(-tailLines) : allLines;
    const entries: DaemonLogEntry[] = [];
    for (const line of tail) {
        const entry = parseDaemonLogLine(line);
        if (entry !== undefined) entries.push(entry);
    }
    return { entries, truncated };
}

/** 尾部读取块大小（字节；按块回退，凑够行数即停） */
const TAIL_CHUNK_BYTES = 16 * 1024;

/**
 * 真实文件尾部读取：从末尾按块回退，凑够 `lines` 行即停。
 *
 * 返回内容可能从某行中间开始（块边界），调用方按行切分后丢弃首段残缺行即可 ——
 * 本函数负责丢弃，保证返回的是完整行。
 */
function readFileTailFromDisk(filePath: string, lines: number): string | undefined {
    let fd: number | undefined;
    try {
        fd = fs.openSync(filePath, 'r');
        const size = fs.fstatSync(fd).size;
        if (size === 0) return '';
        let position = size;
        let collected = '';
        let newlineCount = 0;
        while (position > 0 && newlineCount <= lines) {
            const chunkSize = Math.min(TAIL_CHUNK_BYTES, position);
            position -= chunkSize;
            const buffer = Buffer.alloc(chunkSize);
            fs.readSync(fd, buffer, 0, chunkSize, position);
            const chunk = buffer.toString('utf8');
            collected = chunk + collected;
            newlineCount = countNewlines(collected);
        }
        // 从起始位置若不是行首，丢弃首段残缺行
        let body = collected;
        if (position > 0) {
            const firstBreak = body.indexOf('\n');
            body = firstBreak === -1 ? '' : body.slice(firstBreak + 1);
        }
        const all = body.split(/\r?\n/);
        return all.slice(-lines).join('\n');
    } catch {
        return undefined;
    } finally {
        if (fd !== undefined) {
            try {
                fs.closeSync(fd);
            } catch {
                /* ignore */
            }
        }
    }
}

/** 统计换行数 */
function countNewlines(text: string): number {
    let count = 0;
    for (let i = 0; i < text.length; i++) {
        if (text.charCodeAt(i) === 10) count++;
    }
    return count;
}

/**
 * 采集 CodeGraph 锁快照。
 *
 * 全部 I/O 集中在此；`options` 可注入 `readFile` / `exists` / `isProcessAlive`
 * 以便纯函数测试。任何文件读取失败都退化为 `absent`，MUST NOT 抛错。
 *
 * @param projectRoot - 项目根目录（`.codegraph/` 的父目录）
 * @param options - 依赖注入项
 */
export function readCodegraphSnapshot(
    projectRoot: string,
    options: ReadSnapshotOptions = {},
): CodegraphSnapshot {
    const readFile = options.readFile ?? defaultReadFile;
    const exists = options.exists ?? defaultExists;
    const tailLines = options.logTailLines ?? DAEMON_LOG_TAIL_LINES;
    const cgDir = path.join(projectRoot, CODEGRAPH_DIR_NAME);

    const dirExists = safeExists(exists, cgDir);
    const read = (name: string): string | undefined => {
        const target = path.join(cgDir, name);
        if (!safeExists(exists, target)) return undefined;
        return readFile(target);
    };

    const daemonLogPath = path.join(cgDir, DAEMON_LOG_NAME);
    const readTail = options.readLogTail
        ?? (options.readFile === undefined ? readFileTailFromDisk : undefined);
    const logTail = readDaemonLogTail(daemonLogPath, readFile, tailLines, readTail);

    return {
        projectRoot,
        dirExists,
        indexLock: readIndexLock(read(LOCK_FILE_NAMES.indexLock)),
        writer: readWriterLock(read(LOCK_FILE_NAMES.writer)),
        rebuild: readWriterLock(read(LOCK_FILE_NAMES.rebuild)),
        daemon: readDaemonPid(read(LOCK_FILE_NAMES.daemon)),
        daemonLog: logTail.entries,
        daemonLogTruncated: logTail.truncated,
    };
}

/** 默认文件读取 */
function defaultReadFile(filePath: string): string | undefined {
    try {
        return fs.readFileSync(filePath, 'utf8');
    } catch {
        return undefined;
    }
}

/** 默认存在性检查 */
function defaultExists(filePath: string): boolean {
    try {
        return fs.existsSync(filePath);
    } catch {
        return false;
    }
}

/** 存在性检查包裹（注入实现异常时按「不存在」处理） */
function safeExists(exists: (filePath: string) => boolean, filePath: string): boolean {
    try {
        return exists(filePath);
    } catch {
        return false;
    }
}

/** 存活探测包裹（注入实现异常时按「存活」处理，fail-safe） */
function safeAlive(probe: ProcessAliveProbe, pid: number): boolean {
    try {
        return probe(pid);
    } catch {
        // 探测本身失败 → 不可判定 → 按存活处理（MUST NOT 据此 unlock）
        return true;
    }
}

/**
 * 在日志中查找同 PID 的最近记录。
 *
 * @param entries - 日志尾部记录（文件顺序）
 * @param pid - 目标 PID
 * @returns 最近一条记录的毫秒时间戳；未找到时 `undefined`
 */
export function findLatestLogTimestamp(
    entries: readonly DaemonLogEntry[],
    pid: number,
): number | undefined {
    let latest: number | undefined;
    for (const entry of entries) {
        if (entry.pid !== pid) continue;
        if (latest === undefined || entry.timestamp > latest) latest = entry.timestamp;
    }
    return latest;
}

/**
 * 判定锁状态（纯函数）。
 *
 * 判定顺序（先到先判，前一条命中即返回）：
 *   1. `rebuild.pid` 存活 → `rebuild-in-progress` / `wait-retry`
 *   2. `writer.pid` 存活 + 三元一致性通过 → `healthy-writer` / `read-only`
 *   3. `writer.pid` 存活（或不可判定）但一致性失败 → `stale-suspect` / `read-only`
 *   4. `codegraph.lock` 的 PID 已死且无存活写者 → `stale-recoverable` / `unlock-once`
 *   5. 四类锁均缺失 → `no-lock` / `sync-once`
 *   6. 其余（解析失败 / 仅 `writer.pid` 死 PID 等）→ `stale-suspect` / `read-only`
 *
 * @param snapshot - `readCodegraphSnapshot` 的产出
 * @param options - 存活探测（缺省 `defaultIsProcessAlive`）
 */
export function evaluateCodegraphLock(
    snapshot: CodegraphSnapshot,
    options: { isProcessAlive?: ProcessAliveProbe } = {},
): CodegraphLockVerdict {
    const probe = options.isProcessAlive ?? defaultIsProcessAlive;

    // ── 1. 重建意图优先 ────────────────────────────────────────────
    if (snapshot.rebuild.state === 'parsed' && snapshot.rebuild.pid !== undefined) {
        if (safeAlive(probe, snapshot.rebuild.pid)) {
            return verdict('rebuild-in-progress', 'wait-retry', snapshot, {
                pidAlive: true,
                startedAt: snapshot.rebuild.startedAt,
            });
        }
    }

    // ── 2/3. 写者归属 ──────────────────────────────────────────────
    if (snapshot.writer.state === 'unparsable') {
        return verdict('stale-suspect', 'read-only', snapshot, { reason: 'unparsable' });
    }
    if (snapshot.writer.state === 'parsed' && snapshot.writer.pid !== undefined) {
        const pidAlive = safeAlive(probe, snapshot.writer.pid);
        if (!pidAlive) {
            // 写者已死：转看是否有死写锁可恢复
            return recoverOrSuspect(snapshot, probe, { pidAlive: false, reason: 'pid-dead' });
        }
        // 写者尚未发布就绪（ready:false）→ 启动期半写者，按 stale-suspect 只读处理
        if (snapshot.writer.ready === false) {
            return verdict('stale-suspect', 'read-only', snapshot, {
                pidAlive: true,
                startedAt: snapshot.writer.startedAt,
                consistent: false,
                reason: 'not-ready',
            });
        }
        // PID 存活：做三元一致性（日志同 PID + 时间戳差）
        const logTimestamp = findLatestLogTimestamp(snapshot.daemonLog, snapshot.writer.pid);
        const triad: TriadEvidence = {
            pidAlive: true,
            startedAt: snapshot.writer.startedAt,
        };
        if (logTimestamp === undefined) {
            triad.logPidFound = false;
            triad.reason = 'log-pid-missing';
            triad.consistent = false;
            return verdict('stale-suspect', 'read-only', snapshot, triad);
        }
        triad.logPidFound = true;
        triad.logTimestamp = logTimestamp;
        if (snapshot.writer.startedAt !== undefined) {
            const delta = Math.abs(snapshot.writer.startedAt - logTimestamp);
            triad.deltaMs = delta;
            if (delta > TRIAD_TOLERANCE_MS) {
                triad.consistent = false;
                triad.reason = 'timestamp-skew';
                return verdict('stale-suspect', 'read-only', snapshot, triad);
            }
        }
        triad.consistent = true;
        return verdict('healthy-writer', 'read-only', snapshot, triad);
    }

    // ── 4. 死写锁可恢复 ────────────────────────────────────────────
    return recoverOrSuspect(snapshot, probe, {});
}

/**
 * 写者不存在或已死时的收束判定：
 * `codegraph.lock` 的 PID 已死且无存活写者 → `stale-recoverable`；否则 `stale-suspect`。
 */
function recoverOrSuspect(
    snapshot: CodegraphSnapshot,
    probe: ProcessAliveProbe,
    triad: TriadEvidence,
): CodegraphLockVerdict {
    if (
        snapshot.indexLock.state === 'parsed'
        && snapshot.indexLock.pid !== undefined
        && !safeAlive(probe, snapshot.indexLock.pid)
    ) {
        return verdict('stale-recoverable', 'unlock-once', snapshot, {
            ...triad,
            consistent: false,
        });
    }
    // 无任何锁产物 → 纯 CLI 首次使用
    if (
        snapshot.indexLock.state === 'absent'
        && snapshot.writer.state === 'absent'
        && snapshot.rebuild.state === 'absent'
        && snapshot.daemon.state === 'absent'
    ) {
        return verdict('no-lock', 'sync-once', snapshot, { ...triad, consistent: false });
    }
    // 任一存活产物（存活的 indexLock / daemon / rebuild）→ 不可清理，按 stale-suspect 只读
    const anyLive = [
        snapshot.indexLock.state === 'parsed' ? snapshot.indexLock.pid : undefined,
        snapshot.daemon.state === 'parsed' ? snapshot.daemon.pid : undefined,
        snapshot.rebuild.state === 'parsed' ? snapshot.rebuild.pid : undefined,
        snapshot.writer.state === 'parsed' ? snapshot.writer.pid : undefined,
    ].some((pid) => pid !== undefined && safeAlive(probe, pid));
    if (anyLive) {
        return verdict('stale-suspect', 'read-only', snapshot, { ...triad, consistent: false });
    }
    // 无存活产物且至少一个 parsed 且 PID 已死的锁产物 → stale-cleanable（确定性清理出口）
    const hasDeadParsed = [
        snapshot.indexLock.state === 'parsed' ? snapshot.indexLock.pid : undefined,
        snapshot.daemon.state === 'parsed' ? snapshot.daemon.pid : undefined,
        snapshot.rebuild.state === 'parsed' ? snapshot.rebuild.pid : undefined,
        snapshot.writer.state === 'parsed' ? snapshot.writer.pid : undefined,
    ].some((pid) => pid !== undefined && !safeAlive(probe, pid));
    if (hasDeadParsed) {
        return verdict('stale-cleanable', 'cleanup-once', snapshot, { ...triad, consistent: false });
    }
    // 例如仅不可解析的锁产物存在 → 不可判定，只读
    return verdict('stale-suspect', 'read-only', snapshot, { ...triad, consistent: false });
}

/** 组装判定结论 */
function verdict(
    lockState: LockState,
    action: LockAction,
    snapshot: CodegraphSnapshot,
    triad: TriadEvidence,
): CodegraphLockVerdict {
    return {
        lockState,
        action,
        evidence: {
            triad,
            artifacts: {
                indexLock: snapshot.indexLock.state,
                writer: snapshot.writer.state,
                rebuild: snapshot.rebuild.state,
                daemon: snapshot.daemon.state,
            },
        },
    };
}

/** 清理时被保留的锁产物条目 */
export interface CodegraphCleanupPreserved {
    /** 锁产物文件名（`codegraph.lock` / `writer.pid` / `rebuild.pid` / `daemon.pid`） */
    file: string;
    /** 保留原因 */
    reason: 'live-writer' | 'unparsable' | 'other-artifact-present';
}

/** 清理时跳过的锁产物条目（竞态 / 删除失败） */
export interface CodegraphCleanupSkipped {
    file: string;
    reason: 'content-changed' | 'unlink-failed';
}

/** 清理结果（`cleanupCodegraphStaleArtifacts` 的产出） */
export interface CodegraphCleanupResult {
    lockStateBefore: LockState;
    action: LockAction;
    dryRun: boolean;
    removed: string[];
    wouldRemove: string[];
    preserved: CodegraphCleanupPreserved[];
    skipped: CodegraphCleanupSkipped[];
    warnings: string[];
}

/** 清理选项（在快照采集选项基础上追加删除与 dry-run 注入） */
export interface CleanupCodegraphOptions extends ReadSnapshotOptions {
    /** dry-run：只计算待清理项，不执行删除 */
    dryRun?: boolean;
    /** 删除文件（缺省 `fs.unlinkSync`；可注入以便测试） */
    unlink?: (filePath: string) => void;
}

/**
 * 确定性清理陈旧 CodeGraph 锁产物（任务后状态归还的内核）。
 *
 * 安全边界（见 `codegraph-lock-state` 规格）：
 *   - 仅删除 `state=parsed` 且 PID 已不存活的锁产物；
 *   - 任一存活产物或任一不可解析产物存在时不删除任何文件（全部 preserved）；
 *   - 删除前重读目标文件并与快照原文比对，内容变化则跳过并记 WARN（竞态保护）；
 *   - 不发送进程终止信号，不调用 `codegraph unlock` / `codegraph sync`；
 *   - 文件系统错误记入 warnings 而不抛出，保持幂等。
 *
 * @param projectRoot - 项目根目录（`.codegraph/` 的父目录）
 * @param options - 依赖注入项（fs / 存活探测 / 删除 / dry-run）
 */
export function cleanupCodegraphStaleArtifacts(
    projectRoot: string,
    options: CleanupCodegraphOptions = {},
): CodegraphCleanupResult {
    const snapshot = readCodegraphSnapshot(projectRoot, options);
    const probe = options.isProcessAlive ?? defaultIsProcessAlive;
    const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: probe });
    const result: CodegraphCleanupResult = {
        lockStateBefore: verdict.lockState,
        action: verdict.action,
        dryRun: options.dryRun === true,
        removed: [],
        wouldRemove: [],
        preserved: [],
        skipped: [],
        warnings: [],
    };
    const cgDir = path.join(projectRoot, CODEGRAPH_DIR_NAME);
    const entries: {
        file: string;
        state: LockArtifactState;
        pid?: number;
        raw?: string;
    }[] = [
        { file: LOCK_FILE_NAMES.indexLock, state: snapshot.indexLock.state, pid: snapshot.indexLock.pid, raw: snapshot.indexLock.raw },
        { file: LOCK_FILE_NAMES.writer, state: snapshot.writer.state, pid: snapshot.writer.pid, raw: snapshot.writer.raw },
        { file: LOCK_FILE_NAMES.rebuild, state: snapshot.rebuild.state, pid: snapshot.rebuild.pid, raw: snapshot.rebuild.raw },
        { file: LOCK_FILE_NAMES.daemon, state: snapshot.daemon.state, pid: snapshot.daemon.pid, raw: snapshot.daemon.raw },
    ].filter((entry) => entry.state !== 'absent');
    if (entries.length === 0) {
        return result;
    }

    const hasLive = entries.some(
        (entry) => entry.state === 'parsed' && entry.pid !== undefined && safeAlive(probe, entry.pid),
    );
    const hasUnparsable = entries.some((entry) => entry.state === 'unparsable');
    if (hasLive || hasUnparsable) {
        for (const entry of entries) {
            let reason: CodegraphCleanupPreserved['reason'] = 'other-artifact-present';
            if (entry.state === 'unparsable') {
                reason = 'unparsable';
            } else if (entry.pid !== undefined && safeAlive(probe, entry.pid)) {
                reason = 'live-writer';
            }
            result.preserved.push({ file: entry.file, reason });
        }
        return result;
    }

    const readFile = options.readFile ?? defaultReadFile;
    const unlink = options.unlink ?? defaultUnlink;
    for (const entry of entries) {
        if (entry.state !== 'parsed' || entry.pid === undefined) continue;
        if (safeAlive(probe, entry.pid)) {
            result.preserved.push({ file: entry.file, reason: 'live-writer' });
            continue;
        }
        const target = path.join(cgDir, entry.file);
        const current = readFile(target);
        if (current === undefined || current !== entry.raw) {
            result.skipped.push({ file: entry.file, reason: 'content-changed' });
            result.warnings.push(`${entry.file} 在判定后内容发生变化，已跳过删除`);
            continue;
        }
        if (result.dryRun) {
            result.wouldRemove.push(entry.file);
            continue;
        }
        try {
            unlink(target);
            result.removed.push(entry.file);
        } catch (error) {
            result.skipped.push({ file: entry.file, reason: 'unlink-failed' });
            result.warnings.push(
                `${entry.file} 删除失败（已跳过）：${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }
    return result;
}

/** 默认删除实现 */
function defaultUnlink(filePath: string): void {
    fs.unlinkSync(filePath);
}
