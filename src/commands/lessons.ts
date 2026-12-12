/**
 * iagent lessons 命令组：教训库的读写与校验。
 *
 * 命令：
 *   iagent lessons add --topic <t> --title <s> [...]     追加一条教训（指纹去重）
 *   iagent lessons list [--type <id>] [--scope <glob>]  枚举可加载教训
 *   iagent lessons verify [--topic <t>]                 健康度校验（只报不修）
 *
 * `--json` 契约见 `docs/agent-contract.md`：stdout 恰好一份 JSON；错误路径输出
 * `{ "status": [SpecDiagnostic, ...] }` 并 exit 1；成功 payload 不带 `status` 字段。
 */

import { Command } from 'commander';
import {
    appendLesson,
    isValidLessonTopic,
    isLessonStatus,
    isLessonTypeFilter,
    readLessonStore,
    selectLessons,
    verifyLessons,
    LESSONS_DIR_NAME,
    LESSON_STATUS_LABELS,
    type LessonDiagnostic,
    type LessonEntry,
    type LessonStatus,
    type LessonVerifyResult,
} from '../core/lessons.js';
import { SKILL_TYPE_IDS } from '../core/config.js';
import { diagnosticEnvelope, errorDiagnostic, type SpecDiagnostic } from '../core/spec/diagnostics.js';

/** add 成功输出 */
export interface LessonAddOutput {
    lessonId: string;
    topic: string;
    path: string;
    fingerprint: string;
    outcome: 'added' | 'duplicate' | 'invalid-status';
    pendingMerge: string[];
    warnings: string[];
}

/** list 输出 */
export interface LessonListOutput {
    lessons: LessonListView[];
    topics: string[];
    truncated: boolean;
    warnings: string[];
}

/** list 单条视图（去掉内部行号） */
export interface LessonListView {
    id: string;
    topic: string;
    title: string;
    symptom: string;
    rootCause: string;
    fix: string;
    evidence: string;
    applies: string;
    appliesTypes: string[];
    appliesScope: string;
    foundIn: string;
    status: string;
    supersessionOf: string | null;
}

/** verify 输出 */
export interface LessonVerifyOutput {
    topics: string[];
    total: number;
    lessons: LessonListView[];
    diagnostics: LessonDiagnostic[];
    summary: LessonVerifyResult['summary'];
}

/** 转为对外视图 */
function toView(entry: LessonEntry): LessonListView {
    return {
        id: entry.id,
        topic: entry.topic,
        title: entry.title,
        symptom: entry.symptom,
        rootCause: entry.rootCause,
        fix: entry.fix,
        evidence: entry.evidence,
        applies: entry.applies,
        appliesTypes: entry.appliesTypes,
        appliesScope: entry.appliesScope,
        foundIn: entry.foundIn,
        status: entry.status,
        supersessionOf: entry.supersessionOf,
    };
}

/** 输出错误信封并置 exit 1 */
function fail(projectCode: string, message: string, extra: { filePath?: string; fix?: string } = {}): void {
    const diagnostic: SpecDiagnostic = errorDiagnostic(projectCode, message, extra);
    console.log(JSON.stringify(diagnosticEnvelope([diagnostic]), null, 2));
    process.exitCode = 1;
}

/** 解析 `--applies`（逗号分隔的标签列表） */
function parseApplies(raw: string | undefined): string[] {
    if (raw === undefined || raw.trim() === '') return [];
    return raw
        .split(/[,，\s]+/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
}

/** 渲染 add 的人类可读文本 */
function renderAddText(output: LessonAddOutput): string {
    const lines: string[] = [];
    if (output.outcome === 'duplicate') {
        lines.push(`已存在等价教训：${output.topic} / ${output.lessonId}（未写入）`);
    } else if (output.outcome === 'invalid-status') {
        lines.push(`教训未写入：${output.topic}（状态非法）`);
    } else {
        lines.push(`教训已记录：${output.topic} / ${output.lessonId}`);
        lines.push(`  路径：${output.path}`);
        lines.push(`  指纹：${output.fingerprint}`);
    }
    if (output.pendingMerge.length > 0) {
        lines.push(`  以下同指纹条目已标记「待合并」：${output.pendingMerge.join(', ')}`);
    }
    for (const warning of output.warnings) {
        lines.push(`  ! ${warning}`);
    }
    return lines.join('\n');
}

/** 渲染 list 的人类可读文本 */
function renderListText(output: LessonListOutput): string {
    if (output.lessons.length === 0) {
        return `教训库：${LESSONS_DIR_NAME}（无匹配条目）`;
    }
    const lines = [`教训库：${LESSONS_DIR_NAME}（${output.lessons.length} 条${output.truncated ? '，已截断' : ''}）`];
    for (const lesson of output.lessons) {
        const evidence = lesson.evidence === '' ? '参考（无证据）' : `必读（${lesson.evidence}）`;
        lines.push(`  - ${lesson.topic} / ${lesson.id} ${lesson.title} —— ${evidence}`);
        if (lesson.fix !== '') {
            lines.push(`      正确做法：${lesson.fix}`);
        }
    }
    for (const warning of output.warnings) {
        lines.push(`  ! ${warning}`);
    }
    return lines.join('\n');
}

/** 渲染 verify 的人类可读文本 */
export function renderVerifyText(output: LessonVerifyOutput): string {
    const lines = [
        `教训库健康度：${output.topics.length} 个 topic / ${output.total} 条`,
        `  活跃 ${output.summary.active} / 待合并 ${output.summary.pendingMerge} / 已取代 ${output.summary.superseded} / 无证据 ${output.summary.withoutEvidence}`,
    ];
    if (output.diagnostics.length === 0) {
        lines.push('  无发现');
        return lines.join('\n');
    }
    for (const diagnostic of output.diagnostics) {
        const location = diagnostic.filePath === undefined
            ? ''
            : ` (${diagnostic.filePath}${diagnostic.line === undefined ? '' : `:${diagnostic.line}`})`;
        lines.push(`  [${diagnostic.severity}] ${diagnostic.code}: ${diagnostic.message}${location}`);
    }
    return lines.join('\n');
}

/** 构造 lessons 命令组 */
export function buildLessonsCommand(): Command {
    const command = new Command('lessons')
        .description('教训库：记录使用过程中发现的问题，并在后续技能调用时按类型加载');

    command
        .command('add')
        .description('追加一条教训（按「标题 + 根因」指纹去重；冲突时旧条目标「待合并」）')
        .requiredOption('--topic <topic>', '主题（kebab-case，如 template-generation）')
        .requiredOption('--title <title>', '一句话标题')
        .option('--symptom <text>', '症状：观察到的错误现象')
        .option('--root-cause <text>', '根因：真正原因')
        .option('--fix <text>', '正确做法：下次该怎么做')
        .option('--evidence <text>', '证据：文件:行 或命令输出片段（可为空）')
        .option('--applies <tags>', '适用范围：技能类型标签，逗号分隔（如 spec,impl）')
        .option('--scope <glob>', '适用范围：路径 glob（如 src/core/templates/**）')
        .option('--status <state>', `状态（${Object.values(LESSON_STATUS_LABELS).join(' / ')}；缺省 active）`)
        .option('--found-in <text>', '发现于：变更名 / 阶段 / 日期')
        .option('--change <name>', '发现于的变更名（--found-in 的简写，二者等价）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: {
            topic: string; title: string; symptom?: string; rootCause?: string; fix?: string;
            evidence?: string; applies?: string; scope?: string; status?: string;
            foundIn?: string; change?: string; json?: boolean;
        }) => {
            if (!isValidLessonTopic(options.topic)) {
                fail(
                    'invalid-lesson-topic',
                    `非法的 topic「${options.topic}」：须为 kebab-case（小写字母 / 数字 / 连字符）`,
                );
                return;
            }
            const applies = parseApplies(options.applies);
            for (const tag of applies) {
                if (tag !== '*' && !isLessonTypeFilter(tag)) {
                    fail(
                        'invalid-lesson-type',
                        `非法的适用范围类型「${tag}」：合法值 ${SKILL_TYPE_IDS.join(' / ')} 或 *`,
                    );
                    return;
                }
            }
            if (options.status !== undefined && !isLessonStatus(options.status)) {
                fail(
                    'invalid-lesson-status',
                    `非法的教训状态「${options.status}」：合法值 ${Object.values(LESSON_STATUS_LABELS).join(' / ')}`,
                );
                return;
            }
            const result = appendLesson(process.cwd(), {
                topic: options.topic,
                title: options.title,
                symptom: options.symptom,
                rootCause: options.rootCause,
                fix: options.fix,
                evidence: options.evidence,
                appliesTypes: applies,
                appliesScope: options.scope,
                foundIn: options.foundIn ?? options.change,
                status: options.status as LessonStatus | undefined,
            });
            const output: LessonAddOutput = {
                lessonId: result.lessonId,
                topic: result.topic,
                path: result.path,
                fingerprint: result.fingerprint,
                outcome: result.outcome,
                pendingMerge: result.pendingMerge,
                warnings: result.warnings,
            };
            console.log(options.json === true ? JSON.stringify(output, null, 2) : renderAddText(output));
            // 写盘失败或状态非法时本次命令失败（仅本命令），调用方流程不受影响（D9）
            if (
                result.outcome === 'invalid-status' ||
                result.warnings.some((warning) => warning.includes('写入失败') || warning.includes('创建失败'))
            ) {
                process.exitCode = 1;
            }
        });

    command
        .command('list')
        .description('枚举可加载的教训（默认只含 active；单次最多 50 条）')
        .option('--type <id>', `按技能类型筛选（合法值：${SKILL_TYPE_IDS.join(' / ')}）`)
        .option('--scope <glob>', '按路径 glob 筛选（如 src/core/templates/**）')
        .option('--topic <topic>', '限定单个 topic')
        .option('--include-inactive', '包含「待合并」/「已取代」条目')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { type?: string; scope?: string; topic?: string; includeInactive?: boolean; json?: boolean }) => {
            if (options.type !== undefined && !isLessonTypeFilter(options.type)) {
                fail(
                    'invalid-lesson-type',
                    `非法的技能类型「${options.type}」：合法值 ${SKILL_TYPE_IDS.join(' / ')}`,
                );
                return;
            }
            if (options.topic !== undefined && !isValidLessonTopic(options.topic)) {
                fail('invalid-lesson-topic', `非法的 topic「${options.topic}」：须为 kebab-case`);
                return;
            }
            const store = readLessonStore(process.cwd(), options.topic);
            const selected = selectLessons(store, {
                type: options.type,
                scope: options.scope,
                includeInactive: options.includeInactive,
            });
            // 库不存在时返回空集合（BS-2）
            const output: LessonListOutput = {
                lessons: selected.lessons.map((entry) => toView(entry)),
                topics: selected.topics,
                truncated: selected.truncated,
                warnings: selected.warnings,
            };
            console.log(options.json === true ? JSON.stringify(output, null, 2) : renderListText(output));
        });

    command
        .command('verify')
        .description('教训库健康度校验（只报不修：无证据 / 待合并 / 悬空取代 / 超大 topic）')
        .option('--topic <topic>', '限定单个 topic')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { topic?: string; json?: boolean }) => {
            if (options.topic !== undefined && !isValidLessonTopic(options.topic)) {
                fail('invalid-lesson-topic', `非法的 topic「${options.topic}」：须为 kebab-case`);
                return;
            }
            const result = verifyLessons(process.cwd(), options.topic);
            const store = readLessonStore(process.cwd(), options.topic);
            const output: LessonVerifyOutput = {
                topics: result.topics,
                total: result.total,
                lessons: store.entries.map((entry) => toView(entry)),
                diagnostics: result.diagnostics,
                summary: result.summary,
            };
            console.log(options.json === true ? JSON.stringify(output, null, 2) : renderVerifyText(output));
        });

    return command;
}
