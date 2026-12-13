/**
 * 教训库内核（`docs/lessons/<topic>.md`）。
 *
 * 「教训」是**实现期实然反馈**的沉淀：与 `.iagent/rules/*.md`（事前约束）、
 * `.iagent/skills/*.md`（人写设计规范）、`openspec/specs/<cap>/explorations.md`
 * （探索期按能力累积的记忆）语义分离，MUST NOT 互相替代或自动迁移。
 *
 * **落点选择**：`docs/lessons/` 而非 `.iagent/lessons/` —— `docs/` 已被仓库纳管，
 * 教训可随仓库分发给团队；`.iagent/` 整目录被 `.gitignore` 忽略，落在那里等于本机私有。
 * 旧的 `.iagent/lessons/` 由 `migrateLessonsToDocs` 一次性迁移，读取侧保留过渡期回退。
 *
 * 契约见 `openspec/specs/lesson-loading-contract/spec.md`；加载协议见
 * `src/core/templates/lessons-protocol.ts`。
 *
 * 设计要点：
 *   - 纯函数优先（解析 / 指纹 / 筛选），I/O 集中在 `appendLesson` / `readLessonStore`；
 *   - **无文件锁**（D13）：写入走「单次读取 → 判定 → 追加 → 写回」；
 *   - 写入失败**非阻断**（D9）：返回 warning 而非抛错，由调用方决定如何呈现。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { isSkillType, type SkillType } from './config.js';
import { IAGENT_DIR_NAME, RULES_DIR_NAME } from './project-config.js';

/** 教训库父目录（仓库内，可分发） */
export const LESSONS_PARENT_DIR = 'docs';

/** 教训库目录名（相对项目根） */
export const LESSONS_SUBDIR = 'lessons';

/** 教训库项目相对路径（正斜杠） */
export const LESSONS_DIR_NAME = `${LESSONS_PARENT_DIR}/${LESSONS_SUBDIR}`;

/** 旧落点（相对项目根）：仅用于迁移与过渡期读取回退，MUST NOT 写新条目 */
export const LEGACY_LESSONS_DIR_NAME = `${IAGENT_DIR_NAME}/${LESSONS_SUBDIR}`;

/** topic 名合法形态（kebab-case，与 `iagent generate --name` 同规则） */
const TOPIC_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** 单次 `list` 返回上限（超出置 `truncated`，避免全量注入上下文） */
export const MAX_LIST_ITEMS = 50;

/** 单 topic 条目数告警阈值（超出报 `oversized-topic`，不自动拆分） */
export const OVERSIZED_TOPIC_THRESHOLD = 200;

/** 教训状态取值 */
export type LessonStatus = 'active' | 'pending-merge' | 'superseded';

/** 状态字面量（写入文件的中文取值 ↔ 内部枚举的映射单一源） */
export const LESSON_STATUS_LABELS: Readonly<Record<LessonStatus, string>> = {
    active: 'active',
    'pending-merge': '待合并',
    superseded: 'superseded',
};

/** 字段前缀（逐字固定，解析与渲染共用） */
export const LESSON_FIELD_PREFIXES = {
    symptom: '- **症状**：',
    rootCause: '- **根因**：',
    fix: '- **正确做法**：',
    evidence: '- **证据**：',
    applies: '- **适用范围**：',
    foundIn: '- **发现于**：',
    status: '- **状态**：',
} as const;

/** 单条教训 */
export interface LessonEntry {
    /** 条目 id（`L-<序号>`） */
    id: string;
    /** topic（文件名主干） */
    topic: string;
    /** 标题（`## L-n <标题>` 的标题部分） */
    title: string;
    symptom: string;
    rootCause: string;
    fix: string;
    /** 证据；可为空串（无证据条目只作参考） */
    evidence: string;
    /** 适用范围原文（`<类型或 *> | <glob>`） */
    applies: string;
    /** 技能类型标签（从 `applies` 解析；`*` 表示全局） */
    appliesTypes: string[];
    /** 路径 glob（从 `applies` 解析；可为空串） */
    appliesScope: string;
    foundIn: string;
    status: LessonStatus;
    /** superseded 时指向的条目 id（无则 null） */
    supersessionOf: string | null;
    /** 条目起始行号（1-based，供诊断） */
    line: number;
}

/** 教训指纹（sha256 前 12 位） */
export type LessonFingerprint = string;

/** 读取整个教训库的结果 */
export interface LessonStore {
    /** 全部条目（按 topic 字典序、再按 id 序号） */
    entries: LessonEntry[];
    /** 存在的 topic 列表（字典序） */
    topics: string[];
    /** 读取过程中的 warning（文件不可读等，非阻断） */
    warnings: string[];
}

/** 追加结果 */
export interface AppendLessonResult {
    /**
     * `added` = 已落盘；`duplicate` = 同指纹同内容 no-op；
     * `invalid-status` = 提交的状态不是三态之一，**未写盘**（写侧严格 / 读侧宽容）。
     */
    outcome: 'added' | 'duplicate' | 'invalid-status';
    /** 新建条目 id；duplicate 时为命中的既有条目 id；invalid-status 时为空串 */
    lessonId: string;
    topic: string;
    /** 项目相对 posix 路径 */
    path: string;
    fingerprint: LessonFingerprint;
    /** 因同指纹异内容被置为「待合并」的既有条目 id（无则空数组） */
    pendingMerge: string[];
    warnings: string[];
}

/** 健康度诊断严重级别 */
export type LessonDiagnosticSeverity = 'warning' | 'info';

/** 健康度诊断条目 */
export interface LessonDiagnostic {
    severity: LessonDiagnosticSeverity;
    /** snake_case 诊断码 */
    code: string;
    message: string;
    /** 项目相对 posix 路径 */
    filePath?: string;
    /** 1-based 行号 */
    line?: number;
}

/** 健康度校验结果 */
export interface LessonVerifyResult {
    topics: string[];
    total: number;
    diagnostics: LessonDiagnostic[];
    summary: {
        active: number;
        pendingMerge: number;
        superseded: number;
        withoutEvidence: number;
    };
}

/** 路径归一化为正斜杠（写入原样保留，比对前归一，D14） */
function toPosix(value: string): string {
    return value.replaceAll('\\', '/');
}

/** topic 名是否合法 */
export function isValidLessonTopic(topic: string): boolean {
    return TOPIC_PATTERN.test(topic);
}

/** 状态是否为三态之一（写侧严格校验用） */
export function isLessonStatus(value: string): value is LessonStatus {
    return value === 'active' || value === 'pending-merge' || value === 'superseded';
}

/** topic 文件的绝对路径 */
export function lessonFilePath(projectRoot: string, topic: string): string {
    return path.join(projectRoot, LESSONS_PARENT_DIR, LESSONS_SUBDIR, `${topic}.md`);
}

/** 旧落点下 topic 文件的绝对路径（仅迁移与读取回退使用） */
export function legacyLessonFilePath(projectRoot: string, topic: string): string {
    return path.join(projectRoot, IAGENT_DIR_NAME, LESSONS_SUBDIR, `${topic}.md`);
}

/** topic 文件的项目相对 posix 路径 */
export function lessonRelPath(topic: string): string {
    return `${LESSONS_DIR_NAME}/${topic}.md`;
}

/** 归一化文本用于指纹（去首尾空白、连续空白折叠） */
export function normalizeForFingerprint(value: string): string {
    return value.trim().replace(/\s+/g, ' ');
}

/**
 * 计算教训指纹：`sha256(normalize(title) + "\n" + normalize(rootCause))` 前 12 位。
 *
 * 只取标题与根因（DD2）：正确做法可能因表述优化而变化，纳入指纹会绕过
 * 「不覆盖、置待合并」的保护逻辑。
 */
export function computeLessonFingerprint(title: string, rootCause: string): LessonFingerprint {
    const payload = `${normalizeForFingerprint(title)}\n${normalizeForFingerprint(rootCause)}`;
    return createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 12);
}

/** 从「状态」字段原文解析状态与取代目标 */
function parseStatus(raw: string): { status: LessonStatus; supersessionOf: string | null } {
    const value = raw.trim();
    if (value === LESSON_STATUS_LABELS['pending-merge']) {
        return { status: 'pending-merge', supersessionOf: null };
    }
    if (value.startsWith('superseded')) {
        const match = /L-(\d+)/.exec(value);
        return { status: 'superseded', supersessionOf: match === null ? null : `L-${match[1]}` };
    }
    return { status: 'active', supersessionOf: null };
}

/** 从「适用范围」原文解析类型标签与 glob（`|` 分隔，前后可省略） */
function parseApplies(raw: string): { types: string[]; scope: string } {
    const value = raw.trim();
    if (value === '') {
        return { types: ['*'], scope: '' };
    }
    const parts = value.split('|');
    const typePart = (parts[0] ?? '').trim();
    const scope = toPosix((parts[1] ?? '').trim());
    if (typePart === '' || typePart === '*') {
        return { types: ['*'], scope };
    }
    const types = typePart
        .split(/[,，\s]+/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    return { types: types.length === 0 ? ['*'] : types, scope };
}

/** 渲染「适用范围」字段值 */
export function renderApplies(types: readonly string[], scope: string): string {
    const typePart = types.length === 0 ? '*' : [...types].join(', ');
    const scopePart = scope.trim();
    return scopePart === '' ? typePart : `${typePart} | ${toPosix(scopePart)}`;
}

/**
 * 解析单个 topic 文件的正文为条目列表。
 *
 * 只认 `## L-<数字> <标题>` 二级标题段；字段行按固定前缀匹配，缺失字段按空串处理
 * （容忍手写与历史条目），状态非法时回落 `active` 并在 `warnings` 中提示。
 */
export function parseLessonFile(
    content: string,
    topic: string
): { entries: LessonEntry[]; warnings: string[] } {
    const warnings: string[] = [];
    const lines = content.split(/\r?\n/);
    const entries: LessonEntry[] = [];
    let current: LessonEntry | null = null;

    const flush = (): void => {
        if (current !== null) {
            entries.push(current);
            current = null;
        }
    };

    for (let index = 0; index < lines.length; index++) {
        const raw = lines[index];
        const heading = /^##\s+L-(\d+)\s+(.*)$/.exec(raw.trim());
        if (heading !== null) {
            flush();
            const id = `L-${heading[1]}`;
            current = {
                id,
                topic,
                title: heading[2].trim(),
                symptom: '',
                rootCause: '',
                fix: '',
                evidence: '',
                applies: '',
                appliesTypes: ['*'],
                appliesScope: '',
                foundIn: '',
                status: 'active',
                supersessionOf: null,
                line: index + 1,
            };
            continue;
        }
        if (current === null) continue;
        // 遇到同级或更高级标题即结束当前条目
        if (/^#{1,2}\s+/.test(raw.trim())) {
            flush();
            continue;
        }
        const trimmed = raw.trim();
        if (trimmed.startsWith(LESSON_FIELD_PREFIXES.symptom)) {
            current.symptom = trimmed.slice(LESSON_FIELD_PREFIXES.symptom.length).trim();
        } else if (trimmed.startsWith(LESSON_FIELD_PREFIXES.rootCause)) {
            current.rootCause = trimmed.slice(LESSON_FIELD_PREFIXES.rootCause.length).trim();
        } else if (trimmed.startsWith(LESSON_FIELD_PREFIXES.fix)) {
            current.fix = trimmed.slice(LESSON_FIELD_PREFIXES.fix.length).trim();
        } else if (trimmed.startsWith(LESSON_FIELD_PREFIXES.evidence)) {
            current.evidence = trimmed.slice(LESSON_FIELD_PREFIXES.evidence.length).trim();
        } else if (trimmed.startsWith(LESSON_FIELD_PREFIXES.applies)) {
            current.applies = trimmed.slice(LESSON_FIELD_PREFIXES.applies.length).trim();
            const parsed = parseApplies(current.applies);
            current.appliesTypes = parsed.types;
            current.appliesScope = parsed.scope;
        } else if (trimmed.startsWith(LESSON_FIELD_PREFIXES.foundIn)) {
            current.foundIn = trimmed.slice(LESSON_FIELD_PREFIXES.foundIn.length).trim();
        } else if (trimmed.startsWith(LESSON_FIELD_PREFIXES.status)) {
            const rawStatus = trimmed.slice(LESSON_FIELD_PREFIXES.status.length).trim();
            const parsed = parseStatus(rawStatus);
            if (
                parsed.status === 'active' &&
                rawStatus !== '' &&
                rawStatus !== LESSON_STATUS_LABELS.active &&
                !rawStatus.startsWith('superseded')
            ) {
                warnings.push(
                    `${lessonRelPath(topic)}:${index + 1} 未知的教训状态「${rawStatus}」，已按 active 处理`
                );
            }
            current.status = parsed.status;
            current.supersessionOf = parsed.supersessionOf;
        }
    }
    flush();
    return { entries, warnings };
}

/** 渲染单条教训为 Markdown（可被 `parseLessonFile` 回读） */
export function renderLessonEntry(entry: LessonEntry): string {
    const applies = entry.applies.trim() !== ''
        ? entry.applies
        : renderApplies(entry.appliesTypes, entry.appliesScope);
    const statusLabel =
        entry.status === 'superseded'
            ? `superseded${entry.supersessionOf === null ? '' : `（由 ${entry.supersessionOf} 取代）`}`
            : LESSON_STATUS_LABELS[entry.status];
    return [
        `## ${entry.id} ${entry.title}`,
        `${LESSON_FIELD_PREFIXES.symptom}${entry.symptom}`,
        `${LESSON_FIELD_PREFIXES.rootCause}${entry.rootCause}`,
        `${LESSON_FIELD_PREFIXES.fix}${entry.fix}`,
        `${LESSON_FIELD_PREFIXES.evidence}${entry.evidence}`,
        `${LESSON_FIELD_PREFIXES.applies}${applies}`,
        `${LESSON_FIELD_PREFIXES.foundIn}${entry.foundIn}`,
        `${LESSON_FIELD_PREFIXES.status}${statusLabel}`,
    ].join('\n');
}

/** 组装输入的必填字段 */
export interface NewLessonInput {
    topic: string;
    title: string;
    symptom?: string;
    rootCause?: string;
    fix?: string;
    evidence?: string;
    /** 技能类型标签（可含 `*`）；空数组视为 `*` */
    appliesTypes?: readonly string[];
    appliesScope?: string;
    foundIn?: string;
    /**
     * 状态（可选；缺省 `active`）。
     *
     * 写侧严格校验：非三态之一 → `appendLesson` 返回 `invalid-status` 且不落盘。
     */
    status?: LessonStatus;
}

/** 同 topic 内的下一个 id（单调递增、不复用已删除序号） */
export function nextLessonId(entries: readonly LessonEntry[]): string {
    let max = 0;
    for (const entry of entries) {
        const match = /^L-(\d+)$/.exec(entry.id);
        if (match === null) continue;
        const value = Number.parseInt(match[1], 10);
        if (Number.isFinite(value) && value > max) max = value;
    }
    return `L-${max + 1}`;
}

/** 构造一条新教训（id 由调用方给定） */
export function buildLessonEntry(input: NewLessonInput, id: string): LessonEntry {
    const types = (input.appliesTypes ?? []).map((item) => item.trim()).filter((item) => item.length > 0);
    return {
        id,
        topic: input.topic,
        title: input.title.trim(),
        symptom: (input.symptom ?? '').trim(),
        rootCause: (input.rootCause ?? '').trim(),
        fix: (input.fix ?? '').trim(),
        evidence: (input.evidence ?? '').trim(),
        applies: renderApplies(types.length === 0 ? ['*'] : types, input.appliesScope ?? ''),
        appliesTypes: types.length === 0 ? ['*'] : types,
        appliesScope: toPosix((input.appliesScope ?? '').trim()),
        foundIn: (input.foundIn ?? '').trim(),
        status: input.status ?? 'active',
        supersessionOf: null,
        line: 0,
    };
}

/** 按指纹查找命中条目 */
export function findByFingerprint(
    entries: readonly LessonEntry[],
    fingerprint: LessonFingerprint
): LessonEntry | null {
    for (const entry of entries) {
        if (computeLessonFingerprint(entry.title, entry.rootCause) === fingerprint) {
            return entry;
        }
    }
    return null;
}

/**
 * 读取教训库（不存在的 topic 目录视为空库，BS-2）。
 *
 * **过渡期读取回退**：`docs/lessons/` 缺失某 topic 时，若 `.iagent/lessons/` 存在同名
 * 文件（尚未迁移），仍读取它并记 WARN 提示运行 `iagent update`。新位置**优先**且
 * 不与旧位置合并 —— 同一 topic 两侧并存时只取 `docs/lessons/`。
 */
export function readLessonStore(projectRoot: string, topic?: string): LessonStore {
    const warnings: string[] = [];
    const topics: string[] = [];
    const entries: LessonEntry[] = [];

    const readDir = (dir: string, relPrefix: string): Map<string, string> => {
        const byTopic = new Map<string, string>();
        let files: string[];
        try {
            files = fs
                .readdirSync(dir)
                .filter((name) => name.endsWith('.md'))
                .sort();
        } catch (error) {
            warnings.push(`教训库读取失败（已跳过）：${describeError(error)}`);
            return byTopic;
        }
        for (const file of files) {
            const bare = file.slice(0, -'.md'.length);
            if (topic !== undefined && bare !== topic) continue;
            byTopic.set(bare, path.join(dir, file));
        }
        void relPrefix;
        return byTopic;
    };

    // 新位置优先
    const primary = new Map<string, string>();
    const primaryDir = path.join(projectRoot, LESSONS_PARENT_DIR, LESSONS_SUBDIR);
    if (fs.existsSync(primaryDir)) {
        for (const [bare, full] of readDir(primaryDir, LESSONS_DIR_NAME)) {
            primary.set(bare, full);
        }
    }

    // 过渡期回退：旧位置独有 topic
    const secondaryDir = path.join(projectRoot, IAGENT_DIR_NAME, LESSONS_SUBDIR);
    if (fs.existsSync(secondaryDir)) {
        for (const [bare, full] of readDir(secondaryDir, LEGACY_LESSONS_DIR_NAME)) {
            if (primary.has(bare)) continue;   // 新位置优先，不合并
            primary.set(bare, full);
            warnings.push(
                `教训 topic「${bare}」仍位于旧落点 ${LEGACY_LESSONS_DIR_NAME}/，尚未迁移（运行 iagent update 迁移到 ${LESSONS_DIR_NAME}/）`,
            );
        }
    }

    for (const bare of [...primary.keys()].sort()) {
        const absolute = primary.get(bare);
        if (absolute === undefined) continue;
        topics.push(bare);
        let content: string;
        try {
            content = fs.readFileSync(absolute, 'utf8');
        } catch (error) {
            warnings.push(`教训文件 ${lessonRelPath(bare)} 读取失败（已跳过）：${describeError(error)}`);
            continue;
        }
        const parsed = parseLessonFile(content, bare);
        warnings.push(...parsed.warnings);
        entries.push(...parsed.entries);
    }
    return { entries, topics, warnings };
}

/** 迁移结果 */
export interface LessonMigrationResult {
    /** 成功迁移的 topic（按字典序） */
    migrated: string[];
    /** 因目标已存在而跳过（两侧保留）的 topic */
    conflicts: string[];
    /** 迁移过程中的 WARN（失败原因等） */
    warnings: string[];
}

/**
 * 把旧落点 `.iagent/lessons/*.md` 一次性迁移到 `docs/lessons/`.
 *
 * 纪律（与配置迁移同源）：
 *   - **内容保真**：整文件复制后删源，MUST NOT 重新序列化条目；
 *   - **冲突不覆盖**：目标已存在时保留两侧并记 WARN（合并需按条目指纹去重，属独立能力）；
 *   - **幂等**：旧落点不存在时直接返回；
 *   - **失败非阻断**：读取 / 写入 / 删除失败记 WARN 并保留源文件。
 */
export function migrateLessonsToDocs(projectRoot: string): LessonMigrationResult {
    const result: LessonMigrationResult = { migrated: [], conflicts: [], warnings: [] };
    const legacyDir = path.join(projectRoot, IAGENT_DIR_NAME, LESSONS_SUBDIR);
    if (!fs.existsSync(legacyDir)) {
        return result;
    }
    let files: string[];
    try {
        files = fs.readdirSync(legacyDir).filter((name) => name.endsWith('.md')).sort();
    } catch (error) {
        result.warnings.push(`旧教训库读取失败（未迁移）：${describeError(error)}`);
        return result;
    }
    if (files.length === 0) {
        return result;
    }
    const targetDir = path.join(projectRoot, LESSONS_PARENT_DIR, LESSONS_SUBDIR);
    try {
        fs.mkdirSync(targetDir, { recursive: true });
    } catch (error) {
        result.warnings.push(`教训库目标目录创建失败（未迁移）：${describeError(error)}`);
        return result;
    }
    for (const file of files) {
        const source = path.join(legacyDir, file);
        const target = path.join(targetDir, file);
        if (fs.existsSync(target)) {
            const bare = file.slice(0, -'.md'.length);
            result.conflicts.push(bare);
            result.warnings.push(
                `教训 topic「${bare}」迁移冲突：${LESSONS_DIR_NAME}/${file} 已存在，保留两侧未覆盖`,
            );
            continue;
        }
        let content: string;
        try {
            content = fs.readFileSync(source, 'utf8');
        } catch (error) {
            result.warnings.push(`旧教训文件 ${file} 读取失败（未迁移）：${describeError(error)}`);
            continue;
        }
        try {
            fs.writeFileSync(target, content, 'utf8');
        } catch (error) {
            result.warnings.push(`教训文件 ${file} 写入新落点失败（未迁移）：${describeError(error)}`);
            continue;
        }
        try {
            fs.unlinkSync(source);
        } catch (error) {
            result.warnings.push(
                `教训文件 ${file} 已复制到新落点，但旧文件删除失败（请手动删除）：${describeError(error)}`,
            );
        }
        result.migrated.push(file.slice(0, -'.md'.length));
    }
    return result;
}

/** 错误文本（失败原因须可读） */
function describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/**
 * 两条教训的**实质内容**是否一致。
 *
 * 比对排除 `id` / `line` / `status`（结构性字段）与 `foundIn`（每次发现的出处本就不同，
 * 不是教训的实质内容）。只比标题与五个内容字段。
 */
function sameContent(a: LessonEntry, b: LessonEntry): boolean {
    return (
        normalizeForFingerprint(a.title) === normalizeForFingerprint(b.title) &&
        normalizeForFingerprint(a.symptom) === normalizeForFingerprint(b.symptom) &&
        normalizeForFingerprint(a.rootCause) === normalizeForFingerprint(b.rootCause) &&
        normalizeForFingerprint(a.fix) === normalizeForFingerprint(b.fix) &&
        normalizeForFingerprint(a.evidence) === normalizeForFingerprint(b.evidence) &&
        normalizeForFingerprint(a.applies) === normalizeForFingerprint(b.applies)
    );
}

/**
 * 追加一条教训（指纹去重 + 冲突置待合并）。
 *
 * 流程：读取 topic 文件 → 指纹判定 → （命中同内容）返回 duplicate →（命中异内容）
 * 旧条目标「待合并」→ 追加新条目 → 写回。**无文件锁**（D13）；并发竞争由
 * `verifyLessons` 的重复诊断兜底。
 *
 * 目录边界（D12）：`docs/lessons/` 不存在时只创建该目录，
 * MUST NOT 创建 `.iagent/` 下的 `config.yaml` 或 `rules/` —— 该例外是刻意为之，勿「修正」为完整 init。
 *
 * 失败处置（D9）：写盘 / 建目录失败时把错误放进 `warnings` 并返回 outcome，
 * MUST NOT 抛错，以免阻断调用方的阶段收尾。
 */
export function appendLesson(projectRoot: string, input: NewLessonInput): AppendLessonResult {
    const topic = input.topic;
    const target = lessonFilePath(projectRoot, topic);
    const relPath = lessonRelPath(topic);
    const warnings: string[] = [];
    const fingerprint = computeLessonFingerprint(input.title, input.rootCause ?? '');

    // 写侧严格（状态取值受限）：提交的状态不是三态之一 → 拒绝落盘。
    // 读侧保持宽容（parseStatus 回落 active + 告警），以免一条坏数据冻住整个 topic。
    if (input.status !== undefined && !isLessonStatus(input.status)) {
        return {
            outcome: 'invalid-status',
            lessonId: '',
            topic,
            path: relPath,
            fingerprint,
            pendingMerge: [],
            warnings: [
                `非法的教训状态「${String(input.status)}」：合法值 ${Object.values(LESSON_STATUS_LABELS).join(' / ')}（未写入）`,
            ],
        };
    }

    let existingText = '';
    let entries: LessonEntry[] = [];
    if (fs.existsSync(target)) {
        try {
            existingText = fs.readFileSync(target, 'utf8');
        } catch (error) {
            warnings.push(`教训文件 ${relPath} 读取失败（将重建）：${describeError(error)}`);
        }
        const parsed = parseLessonFile(existingText, topic);
        warnings.push(...parsed.warnings);
        entries = parsed.entries;
    }

    const candidate = buildLessonEntry(input, nextLessonId(entries));
    const hit = findByFingerprint(entries, fingerprint);

    if (hit !== null && sameContent(hit, candidate)) {
        return {
            outcome: 'duplicate',
            lessonId: hit.id,
            topic,
            path: relPath,
            fingerprint,
            pendingMerge: [],
            warnings,
        };
    }

    const pendingMerge: string[] = [];
    for (const entry of entries) {
        if (computeLessonFingerprint(entry.title, entry.rootCause) !== fingerprint) continue;
        if (entry.status === 'pending-merge') continue;
        entry.status = 'pending-merge';
        pendingMerge.push(entry.id);
    }

    const nextEntries = [...entries, candidate];
    const body = nextEntries.map((entry) => renderLessonEntry(entry)).join('\n\n');
    const output = `${body}\n`;

    // 惰性创建：只建 `docs/lessons/`，不碰 `.iagent/` 的 config.yaml / rules/（D12）
    const lessonsDir = path.dirname(target);
    if (!fs.existsSync(lessonsDir)) {
        try {
            fs.mkdirSync(lessonsDir, { recursive: true });
        } catch (error) {
            warnings.push(`教训库目录创建失败（教训未写入）：${describeError(error)}`);
            return {
                outcome: 'added',
                lessonId: candidate.id,
                topic,
                path: relPath,
                fingerprint,
                pendingMerge,
                warnings,
            };
        }
    }

    try {
        fs.writeFileSync(target, output, 'utf8');
    } catch (error) {
        warnings.push(`教训文件 ${relPath} 写入失败（教训未落盘）：${describeError(error)}`);
    }

    return {
        outcome: 'added',
        lessonId: candidate.id,
        topic,
        path: relPath,
        fingerprint,
        pendingMerge,
        warnings,
    };
}

/** glob（仅支持 `*` / `**` 段通配）与路径是否相交 */
function globMatches(glob: string, target: string): boolean {
    const normalizedGlob = toPosix(glob).trim();
    const normalizedTarget = toPosix(target).trim();
    if (normalizedGlob === '') return false;
    // 正则化：** → 任意层级，* → 单段内任意字符
    const escaped = normalizedGlob
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '\u0000')
        .replace(/\*/g, '[^/]*')
        .replace(/\u0000/g, '.*');
    const pattern = new RegExp(`^${escaped}$`);
    return pattern.test(normalizedTarget);
}

/** 筛选选项 */
export interface SelectLessonOptions {
    /** 技能类型（命中 `appliesTypes` 含该类型或 `*`） */
    type?: SkillType | string;
    /** 路径 glob（与条目的 `appliesScope` 相交即命中；条目不设 glob 时不排除） */
    scope?: string;
    /** topic 限定 */
    topic?: string;
    /** 是否包含 `待合并` / `superseded` 条目（默认不含） */
    includeInactive?: boolean;
}

/** 筛选后的结果（含截断标记） */
export interface SelectedLessons {
    lessons: LessonEntry[];
    topics: string[];
    truncated: boolean;
    warnings: string[];
}

/**
 * 按类型 / 路径 / 状态筛选教训（加载入口的确定性内核）。
 *
 * 默认只返回 `active`；单次结果不超过 `MAX_LIST_ITEMS` 条，超出置 `truncated`
 * 并截断 —— MUST NOT 一次返回全库（上下文成本硬约束）。
 */
export function selectLessons(
    store: LessonStore,
    options: SelectLessonOptions = {}
): SelectedLessons {
    const filtered = store.entries.filter((entry) => {
        if (options.includeInactive !== true && entry.status !== 'active') return false;
        if (options.type !== undefined && options.type !== '') {
            const wanted = options.type;
            const matchesType =
                entry.appliesTypes.includes('*') || entry.appliesTypes.includes(wanted);
            if (!matchesType) return false;
        }
        if (options.scope !== undefined && options.scope.trim() !== '') {
            const scope = entry.appliesScope.trim();
            // 条目不设 glob 时不排除（向后兼容手写条目）
            if (scope !== '' && !globMatches(scope, options.scope)) return false;
        }
        return true;
    });

    const truncated = filtered.length > MAX_LIST_ITEMS;
    const lessons = truncated ? filtered.slice(0, MAX_LIST_ITEMS) : filtered;
    const topics = [...new Set(lessons.map((entry) => entry.topic))].sort();
    return { lessons, topics, truncated, warnings: [...store.warnings] };
}

/** 取代环检测（返回参与环的 id） */
function findSupersessionCycles(entries: readonly LessonEntry[]): string[] {
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    const inCycle = new Set<string>();
    for (const entry of entries) {
        if (entry.supersessionOf === null) continue;
        const seen = new Set<string>([entry.id]);
        let cursor: string | null = entry.supersessionOf;
        while (cursor !== null) {
            if (seen.has(cursor)) {
                for (const id of seen) inCycle.add(id);
                break;
            }
            seen.add(cursor);
            cursor = byId.get(cursor)?.supersessionOf ?? null;
        }
    }
    return [...inCycle].sort();
}

/**
 * 教训库健康度校验（只报不修）。
 *
 * 五类发现：无证据 / 待合并积压 / 悬空取代 / 超大 topic / 与规则文件重复。
 * 全部为 `warning` 级 —— MUST NOT 使调用方失败。
 */
export function verifyLessons(projectRoot: string, topic?: string): LessonVerifyResult {
    const store = readLessonStore(projectRoot, topic);
    const diagnostics: LessonDiagnostic[] = [];
    const pathByTopic = (name: string): string => lessonRelPath(name);

    let active = 0;
    let pendingMerge = 0;
    let superseded = 0;
    let withoutEvidence = 0;
    const idsByTopic = new Map<string, Set<string>>();

    for (const entry of store.entries) {
        if (entry.status === 'active') active += 1;
        if (entry.status === 'pending-merge') {
            pendingMerge += 1;
            diagnostics.push({
                severity: 'warning',
                code: 'pending-merge',
                message: `教训 ${entry.topic} / ${entry.id} 处于「待合并」：存在同指纹不同内容的条目，需人工裁决`,
                filePath: pathByTopic(entry.topic),
                line: entry.line,
            });
        }
        if (entry.status === 'superseded') superseded += 1;
        if (entry.evidence === '') {
            withoutEvidence += 1;
            diagnostics.push({
                severity: 'warning',
                code: 'lesson-without-evidence',
                message: `教训 ${entry.topic} / ${entry.id} 缺少证据：不进入必读集合，只作参考`,
                filePath: pathByTopic(entry.topic),
                line: entry.line,
            });
        }
        if (!idsByTopic.has(entry.topic)) idsByTopic.set(entry.topic, new Set());
        idsByTopic.get(entry.topic)?.add(entry.id);
    }

    // 悬空取代（跨 topic 的 id 引用按本 topic 判定）
    for (const entry of store.entries) {
        if (entry.status !== 'superseded' || entry.supersessionOf === null) continue;
        const ids = idsByTopic.get(entry.topic) ?? new Set<string>();
        if (!ids.has(entry.supersessionOf)) {
            diagnostics.push({
                severity: 'warning',
                code: 'dangling-supersession',
                message: `教训 ${entry.topic} / ${entry.id} 的取代目标 ${entry.supersessionOf} 不存在`,
                filePath: pathByTopic(entry.topic),
                line: entry.line,
            });
        }
    }

    // 取代环
    for (const name of store.topics) {
        const scoped = store.entries.filter((entry) => entry.topic === name);
        for (const id of findSupersessionCycles(scoped)) {
            const entry = scoped.find((item) => item.id === id);
            diagnostics.push({
                severity: 'warning',
                code: 'supersession-cycle',
                message: `教训 ${name} / ${id} 参与取代环：取代链必须无环`,
                filePath: pathByTopic(name),
                line: entry?.line,
            });
        }
    }

    // 超大 topic
    for (const name of store.topics) {
        const count = store.entries.filter((entry) => entry.topic === name).length;
        if (count <= OVERSIZED_TOPIC_THRESHOLD) continue;
        diagnostics.push({
            severity: 'warning',
            code: 'oversized-topic',
            message: `教训 topic「${name}」含 ${count} 条（阈值 ${OVERSIZED_TOPIC_THRESHOLD}）：建议拆分为更细的主题`,
            filePath: pathByTopic(name),
        });
    }

    // 与规则文件重复（仅提示，不自动合并 / 迁移）
    diagnostics.push(...detectRuleDuplicates(projectRoot, store.entries));

    for (const warning of store.warnings) {
        diagnostics.push({ severity: 'warning', code: 'lesson-read-failure', message: warning });
    }

    return {
        topics: store.topics,
        total: store.entries.length,
        diagnostics,
        summary: { active, pendingMerge, superseded, withoutEvidence },
    };
}

/** 检测教训「正确做法」与 `.iagent/rules/*.md` 行的重复（BS-10，只提示） */
function detectRuleDuplicates(
    projectRoot: string,
    entries: readonly LessonEntry[]
): LessonDiagnostic[] {
    const rulesDir = path.join(projectRoot, RULES_DIR_NAME);
    if (!fs.existsSync(rulesDir) || entries.length === 0) return [];
    const ruleLines: { file: string; line: number; text: string }[] = [];
    let files: string[] = [];
    try {
        files = fs.readdirSync(rulesDir).filter((name) => name.endsWith('.md'));
    } catch {
        return [];
    }
    for (const file of files) {
        let content: string;
        try {
            content = fs.readFileSync(path.join(rulesDir, file), 'utf8');
        } catch {
            continue;
        }
        content.split(/\r?\n/).forEach((line, index) => {
            const text = normalizeForFingerprint(line.replace(/^[-*]\s+/, ''));
            if (text.length < 12) return;
            ruleLines.push({ file: toPosix(path.join(RULES_DIR_NAME, file)), line: index + 1, text });
        });
    }
    if (ruleLines.length === 0) return [];
    const diagnostics: LessonDiagnostic[] = [];
    for (const entry of entries) {
        const fix = normalizeForFingerprint(entry.fix);
        if (fix.length < 12) continue;
        const hit = ruleLines.find(
            (item) => item.text === fix || (item.text.includes(fix) && fix.length >= 20)
        );
        if (hit === undefined) continue;
        diagnostics.push({
            severity: 'warning',
            code: 'possible-rule-duplicate',
            message: `教训 ${entry.topic} / ${entry.id} 的正确做法与 ${hit.file}:${hit.line} 的规则重复：请确认是否应保留在教训库`,
            filePath: lessonRelPath(entry.topic),
            line: entry.line,
            });
    }
    return diagnostics;
}

/** 供 doctor 复用：教训库健康度（只读） */
export function collectLessonFindings(
    projectRoot: string
): { findings: LessonDiagnostic[]; total: number; topics: string[] } {
    const result = verifyLessons(projectRoot);
    return { findings: result.diagnostics, total: result.total, topics: result.topics };
}

/** 类型守卫：字符串是否为合法技能类型（供 CLI 校验 `--type`） */
export function isLessonTypeFilter(value: string): value is SkillType {
    return isSkillType(value);
}
