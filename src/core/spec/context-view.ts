/**
 * 阶段上下文视图：从现有 Markdown 制品中选取当前阶段需要的原文片段。
 *
 * 不生成摘要、不写回文件、不建立第二份内容；每段都带路径与行范围。超出预算
 * 时截断当前片段并标记，调用方按位置继续读取即可。选择只做确定性的标题与
 * 引用匹配，不判断语义。
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
    findMarkdownFiles,
    parseSections,
    readMarkdownDocument,
} from './parser/markdown-parser.js';
import { parseTasks } from './parser/task-parser.js';
import type { ParsedTask } from './model/artifact-model.js';

export type ContextPhase = 'propose' | 'apply' | 'verify' | 'review';

export interface SpecContextSection {
    /** 项目根相对路径（/ 分隔） */
    path: string;
    heading: string;
    level: number | null;
    startLine: number;
    endLine: number;
    content: string;
    kind: 'task' | 'decision' | 'requirement' | 'scenario' | 'handoff' | 'artifact';
    truncated?: boolean;
}

export interface SpecContextTask {
    id: string;
    line: number;
    text: string;
    dependencies: string[];
    files: string[];
    specRefs: string[];
    scenarioRefs: string[];
    verification?: string;
}

export interface SpecContextView {
    version: 1;
    changeName: string;
    phase: ContextPhase;
    unit?: string;
    fingerprint: string;
    maxChars: number;
    sections: SpecContextSection[];
    task?: SpecContextTask;
    omitted: { sections: number; chars: number };
    truncated: boolean;
    issues: string[];
}

export interface BuildContextOptions {
    projectRoot: string;
    changeName: string;
    phase: ContextPhase;
    unit?: string;
    maxChars?: number;
}

interface Candidate {
    priority: number;
    section: SpecContextSection;
}

const DEFAULT_MAX_CHARS = 12000;
const MIN_MAX_CHARS = 1000;
const MAX_MAX_CHARS = 100000;
const REQUIREMENT_HEADING = /^Requirement\s*[:：]\s*(.+)$/i;
const SCENARIO_HEADING = /^Scenario\s*[:：]\s*(.+)$/i;

function toPosix(value: string): string {
    return value.replaceAll('\\', '/');
}

function projectRelative(projectRoot: string, filePath: string): string {
    return toPosix(path.relative(projectRoot, filePath));
}

function readLines(filePath: string): string[] {
    return fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
}

function normalizeText(value: string): string {
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function markdownSections(
    projectRoot: string,
    filePath: string,
    kind: SpecContextSection['kind'],
): SpecContextSection[] {
    if (!fs.existsSync(filePath)) return [];
    const document = readMarkdownDocument(filePath);
    return parseSections(document).map((section) => ({
        path: projectRelative(projectRoot, filePath),
        heading: section.heading.text,
        level: section.heading.level,
        startLine: section.heading.line,
        endLine: section.endLine,
        content: document.lines.slice(section.heading.line - 1, section.endLine).join('\n'),
        kind,
    }));
}

function headingName(heading: string, pattern: RegExp): string | null {
    const match = pattern.exec(heading);
    return match === null ? null : normalizeText(match[1]);
}

function refParts(ref: string): string[] {
    return ref
        .replace(/^(?:Spec|Scenario)\s+Ref\s*[:：]\s*/i, '')
        .split(/\s*(?:\/|→)\s*/)
        .map((part) => normalizeText(part.replace(/^(?:Requirement|Scenario)\s*[:：]\s*/i, '')))
        .filter((part) => part !== '');
}

/** 规格目录名（能力名）；用于区分不同能力下的同名需求 */
function specCapability(filePath: string): string {
    return normalizeText(path.basename(path.dirname(filePath)));
}

function specMatches(
    ref: readonly string[],
    capability: string,
    name: string,
    depth: 'requirement' | 'scenario',
): boolean {
    if (ref.length === 0) return false;
    if (normalizeText(ref[ref.length - 1]) !== name) return false;
    if (depth === 'requirement') {
        return ref.length < 2 || normalizeText(ref[ref.length - 2]) === capability;
    }
    if (ref.length >= 3) {
        return normalizeText(ref[ref.length - 3]) === capability
            && normalizeText(ref[ref.length - 2]) !== '';
    }
    return true;
}

function referencedSpecSections(
    projectRoot: string,
    specFiles: readonly string[],
    task: ParsedTask,
): Candidate[] {
    const result: Candidate[] = [];
    const requirementRefs = task.specRefs.map(refParts);
    const scenarioRefs = task.scenarioRefs.map(refParts);
    for (const file of specFiles) {
        const capability = specCapability(file);
        for (const section of markdownSections(projectRoot, file, 'requirement')) {
            const requirement = headingName(section.heading, REQUIREMENT_HEADING);
            if (requirement !== null) {
                section.kind = 'requirement';
                if (requirementRefs.some((ref) => specMatches(ref, capability, requirement, 'requirement'))) {
                    result.push({ priority: 1, section });
                }
                continue;
            }
            const scenario = headingName(section.heading, SCENARIO_HEADING);
            if (scenario === null) continue;
            section.kind = 'scenario';
            if (scenarioRefs.some((ref) => specMatches(ref, capability, scenario, 'scenario'))) {
                result.push({ priority: 1, section });
            }
        }
    }
    return result;
}

/** 任务行起的片段（含缩进子字段），止于下一个同级/更浅任务或标题 */
function taskBlock(lines: readonly string[], task: ParsedTask): { startLine: number; endLine: number } {
    const start = task.line;
    let end = start;
    for (let line = start + 1; line <= lines.length; line += 1) {
        const text = lines[line - 1] ?? '';
        if (/^#{1,6}\s+/.test(text)) break;
        const nextTask = /^(\s*)-\s*\[[ xX]\]/.exec(text);
        if (nextTask !== null && nextTask[1].length <= task.indent) break;
        if (text.trim() !== '') end = line;
    }
    return { startLine: start, endLine: end };
}

function handoffCandidates(projectRoot: string, changeName: string): Candidate[] {
    const handoff = path.join(projectRoot, '.openspec-tmp', `pipeline-${changeName}`, 'handoff-pack.md');
    return markdownSections(projectRoot, handoff, 'handoff')
        .filter((section) => /硬约束|契约|变更摘要/.test(section.heading))
        .map((section) => ({ priority: 1, section }));
}

function specFilesOf(changeRoot: string): string[] {
    const specsRoot = path.join(changeRoot, 'specs');
    return fs.existsSync(specsRoot) ? findMarkdownFiles(specsRoot) : [];
}

function selectPropose(projectRoot: string, changeRoot: string, issues: string[]): Candidate[] {
    const candidates: Candidate[] = [];
    const exploration = path.join(changeRoot, 'exploration.md');
    const explorationSections = markdownSections(projectRoot, exploration, 'decision');
    if (explorationSections.length === 0) {
        issues.push('变更目录没有 exploration.md；只能使用现有制品');
    }
    for (const section of explorationSections) {
        candidates.push({
            priority: /决策|Decision|硬约束|边界|未决|Question|风险/i.test(section.heading) ? 1 : 3,
            section,
        });
    }
    for (const name of ['proposal.md', 'design.md']) {
        for (const section of markdownSections(projectRoot, path.join(changeRoot, name), 'artifact')) {
            candidates.push({ priority: name === 'proposal.md' ? 2 : 3, section });
        }
    }
    for (const file of specFilesOf(changeRoot)) {
        for (const section of markdownSections(projectRoot, file, 'artifact')) {
            const requirement = headingName(section.heading, REQUIREMENT_HEADING);
            const scenario = headingName(section.heading, SCENARIO_HEADING);
            if (requirement !== null || scenario !== null) {
                section.kind = requirement !== null ? 'requirement' : 'scenario';
                candidates.push({ priority: 4, section });
            }
        }
    }
    for (const section of markdownSections(projectRoot, path.join(changeRoot, 'tasks.md'), 'artifact')) {
        candidates.push({ priority: 5, section });
    }
    return candidates;
}

function selectApply(
    projectRoot: string,
    changeName: string,
    changeRoot: string,
    unit: string,
    issues: string[],
): { candidates: Candidate[]; task: SpecContextTask } {
    const tasksFile = path.join(changeRoot, 'tasks.md');
    if (!fs.existsSync(tasksFile)) throw new Error('tasks.md 不存在，无法构建 apply 单元上下文');
    const task = parseTasks(tasksFile).tasks.find((item) => item.id === unit);
    if (task === undefined) throw new Error(`任务 ${unit} 不存在`);
    const lines = readLines(tasksFile);
    const block = taskBlock(lines, task);
    const candidates: Candidate[] = [{
        priority: 1,
        section: {
            path: projectRelative(projectRoot, tasksFile),
            heading: `Task ${task.id}`,
            level: null,
            startLine: block.startLine,
            endLine: block.endLine,
            content: lines.slice(block.startLine - 1, block.endLine).join('\n'),
            kind: 'task',
        },
    }];
    candidates.push(...handoffCandidates(projectRoot, changeName));
    candidates.push(...referencedSpecSections(projectRoot, specFilesOf(changeRoot), task));
    for (const section of markdownSections(projectRoot, path.join(changeRoot, 'design.md'), 'artifact')) {
        candidates.push({ priority: 3, section });
    }
    if (candidates.length === 1) issues.push(`任务 ${unit} 没有可解析的 Spec Ref，也未找到设计章节`);
    return {
        candidates,
        task: {
            id: task.id,
            line: task.line,
            text: task.rawLine,
            dependencies: task.dependencies,
            files: task.files,
            specRefs: task.specRefs,
            scenarioRefs: task.scenarioRefs,
            ...(task.verification === undefined ? {} : { verification: task.verification }),
        },
    };
}

function selectBroad(
    projectRoot: string,
    changeRoot: string,
    phase: 'verify' | 'review',
): Candidate[] {
    const candidates: Candidate[] = [];
    for (const section of markdownSections(projectRoot, path.join(changeRoot, 'proposal.md'), 'artifact')) {
        candidates.push({
            priority: phase === 'review' && !/Impact|影响/.test(section.heading) ? 4 : 1,
            section,
        });
    }
    for (const section of markdownSections(projectRoot, path.join(changeRoot, 'design.md'), 'artifact')) {
        candidates.push({
            priority: /Decision|决策|架构|Architecture|风险/.test(section.heading) ? 2 : 4,
            section,
        });
    }
    for (const file of specFilesOf(changeRoot)) {
        for (const section of markdownSections(projectRoot, file, 'artifact')) {
            const requirement = headingName(section.heading, REQUIREMENT_HEADING);
            const scenario = headingName(section.heading, SCENARIO_HEADING);
            if (requirement !== null) {
                section.kind = 'requirement';
                candidates.push({ priority: 1, section });
            } else if (scenario !== null) {
                section.kind = 'scenario';
                candidates.push({ priority: 2, section });
            } else {
                candidates.push({ priority: 5, section });
            }
        }
    }
    for (const section of markdownSections(projectRoot, path.join(changeRoot, 'tasks.md'), 'task')) {
        candidates.push({ priority: 3, section });
    }
    return candidates;
}

/** 上下文指纹覆盖实际可被选取的文件（含 exploration 与 handoff），内容不变才可复用 */
function contextFingerprint(projectRoot: string, changeName: string, changeRoot: string): string {
    const files = [
        ...['proposal.md', 'design.md', 'tasks.md', 'exploration.md']
            .map((name) => path.join(changeRoot, name))
            .filter((file) => fs.existsSync(file)),
        ...specFilesOf(changeRoot),
        path.join(projectRoot, '.openspec-tmp', `pipeline-${changeName}`, 'handoff-pack.md'),
    ].filter((file) => fs.existsSync(file));
    const hash = crypto.createHash('sha256');
    for (const file of files.sort((a, b) => a.localeCompare(b))) {
        hash.update(projectRelative(projectRoot, file));
        hash.update('\0');
        hash.update(fs.readFileSync(file));
        hash.update('\0');
    }
    return `sha256:${hash.digest('hex').slice(0, 16)}`;
}

/** 构建阶段上下文；apply 必须提供任务单元。 */
export function buildSpecContext(options: BuildContextOptions): SpecContextView {
    const projectRoot = path.resolve(options.projectRoot);
    const changeName = options.changeName;
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    if (!fs.existsSync(changeRoot)) throw new Error(`变更不存在：${changeName}（期望目录 ${changeRoot}）`);
    if (options.phase === 'apply' && (options.unit === undefined || options.unit === '')) {
        throw new Error('apply 阶段上下文必须指定 --unit <任务 id>');
    }
    const maxChars = Math.min(
        MAX_MAX_CHARS,
        Math.max(MIN_MAX_CHARS, Math.floor(options.maxChars ?? DEFAULT_MAX_CHARS)),
    );
    const issues: string[] = [];
    let candidates: Candidate[];
    let task: SpecContextTask | undefined;
    if (options.phase === 'apply') {
        const selected = selectApply(projectRoot, changeName, changeRoot, options.unit!, issues);
        candidates = selected.candidates;
        task = selected.task;
    } else if (options.phase === 'propose') {
        candidates = selectPropose(projectRoot, changeRoot, issues);
    } else {
        candidates = selectBroad(projectRoot, changeRoot, options.phase);
    }

    const unique = new Map<string, Candidate>();
    for (const candidate of candidates) {
        const { section } = candidate;
        const key = `${section.path}:${section.startLine}:${section.endLine}:${section.heading}`;
        const existing = unique.get(key);
        if (existing === undefined || candidate.priority < existing.priority) unique.set(key, candidate);
    }
    const ordered = [...unique.values()].sort((a, b) =>
        a.priority - b.priority
        || a.section.path.localeCompare(b.section.path)
        || a.section.startLine - b.section.startLine);

    const sections: SpecContextSection[] = [];
    let used = 0;
    let omittedSections = 0;
    let omittedChars = 0;
    let truncated = false;
    for (const candidate of ordered) {
        const { content } = candidate.section;
        if (used + content.length <= maxChars) {
            sections.push({ ...candidate.section });
            used += content.length;
            continue;
        }
        const remaining = maxChars - used;
        if (!truncated && remaining > 120) {
            sections.push({
                ...candidate.section,
                content: `${content.slice(0, remaining)}\n…（已截断；继续读取 ${candidate.section.path}:${candidate.section.startLine}-${candidate.section.endLine}）`,
                truncated: true,
            });
            used = maxChars;
            truncated = true;
        }
        omittedSections += 1;
        omittedChars += content.length;
    }

    return {
        version: 1,
        changeName,
        phase: options.phase,
        ...(options.unit === undefined ? {} : { unit: options.unit }),
        fingerprint: contextFingerprint(projectRoot, changeName, changeRoot),
        maxChars,
        sections,
        ...(task === undefined ? {} : { task }),
        omitted: { sections: omittedSections, chars: omittedChars },
        truncated,
        issues,
    };
}
