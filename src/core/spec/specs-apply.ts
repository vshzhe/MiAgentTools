/**
 * delta spec → 主规格确定性合并内核（`iagent spec sync` 唯一实现，单一源）。
 *
 * 语义对齐 OpenSpec `src/core/specs-apply.ts`（v2.3.0），关键约定：
 *   - **主匹配永远精确**（normalize 后大小写敏感）；fold（lower + 空白折叠）只用于
 *     near-miss 检测（五处：REMOVED×RENAMED、rename source/target、removed、added）；
 *   - **early-sync 幂等**：ADDED 同内容 / REMOVED 源不存在 / RENAMED 源缺失目标在 /
 *     MODIFIED 内容相等 → no-op 不计数；counts 全 0 即 in-sync，不写文件；
 *   - **MODIFIED 不允许整块新建**：主规格没有同名块 → error（不拷贝）；
 *   - **scenario 比较是多重集**：同名 N vs M 只抵消 min(N,M)，主规格多出的场景必须
 *     出现在 MODIFIED 块中，否则拒绝（防静默丢场景）；
 *   - **保序重组**：原块按主规格原序，RENAMED 原地改 key 保位，ADDED 追加尾部；
 *   - **全量构建 → 全量校验 → 指纹复核 → 才写**：任一 capability 失败则一个字节不写。
 *
 * 诊断严重级别：error 阻断（不写盘）、warning 只报、info 为 no-op / 信号提示。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';

/** 诊断严重级别 */
export type SyncSeverity = 'error' | 'warning' | 'info';

/** sync 诊断条目（`--json` 输出走 `spec diagnostics` 信封，见 docs/agent-contract.md） */
export interface SyncDiagnostic {
    severity: SyncSeverity;
    /** snake_case 诊断码（目录见 docs/agent-contract.md） */
    code: string;
    message: string;
    /** 相关文件绝对路径 */
    filePath: string;
    /** 1-based 行号（可选） */
    line?: number;
}

/** 操作计数（只统计真正生效的替换） */
export interface SyncCounts {
    added: number;
    modified: number;
    removed: number;
    renamed: number;
}

/** 单 capability 合并结果 */
export interface CapabilitySyncResult {
    /** 相对 specs 根的 capability id（posix 分隔） */
    capability: string;
    /** 主规格绝对路径 */
    targetPath: string;
    /** 合并前主规格是否已存在 */
    targetExists: boolean;
    /** applied=已写入；in-sync=counts 全 0；would-apply=dry-run 将写入；failed=有 error 未写 */
    status: 'applied' | 'in-sync' | 'would-apply' | 'failed';
    counts: SyncCounts;
    diagnostics: SyncDiagnostic[];
    /** 主规格中合并无法记账的非空行（去重，warning 级线索） */
    unaccountedContent: string[];
    /** 重排后剩余 requirement 块数为 0（退休候选信号） */
    noRequirementBlocks: boolean;
}

/** sync 总结果 */
export interface SyncResult {
    changeName: string;
    dryRun: boolean;
    results: CapabilitySyncResult[];
    totals: SyncCounts;
    /** 无 error 诊断（failed 时为 false） */
    ok: boolean;
    /** 实际写入的文件（dry-run 恒为空） */
    changedFiles: string[];
    /** 全局诊断（如 no-delta-specs / target-changed），与 capability 诊断分列 */
    diagnostics: SyncDiagnostic[];
}

/** 构建期 error（携带单条诊断，fail-fast：一个 capability 内先到先抛） */
export class SyncBuildError extends Error {
    readonly diagnostic: SyncDiagnostic;
    constructor(diagnostic: SyncDiagnostic) {
        super(diagnostic.message);
        this.name = 'SyncBuildError';
        this.diagnostic = diagnostic;
    }
}

/** delta 四类操作段 */
type DeltaOp = 'ADDED' | 'MODIFIED' | 'REMOVED' | 'RENAMED';

/** 新主规格 Purpose 占位符（与 OpenSpec 语义一致：归档/sync 后需人工补写） */
export function purposePlaceholder(changeName: string): string {
    return `TBD - created by sync from change ${changeName}. Update Purpose after sync.`;
}

/** 规范化 requirement 名：剥尾部空白与闭合 `#` 串（主匹配键，大小写敏感） */
export function normalizeRequirementName(raw: string): string {
    return raw.replace(/[ \t]+#+\s*$/, '').trim();
}

/** fold 名：normalize → lower → 空白折叠为单空格（仅 near-miss 检测用） */
export function foldRequirementName(raw: string): string {
    return normalizeRequirementName(raw).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** 块内容规范化（内容相等判定：CRLF→LF + trim） */
function normalizeBlockRaw(raw: string): string {
    return raw.replace(/\r\n/g, '\n').trim();
}

/** 带 fence 状态的行扫描结果 */
interface ScannedLine {
    text: string;
    inFence: boolean;
}

/**
 * 逐行扫描并标注是否处于代码围栏内（``` / ~~~，至多 3 空格缩进）。
 * 所有结构化识别（段头 / requirement 头 / scenario 头）MUST 走本扫描结果，围栏内不识别。
 */
function scanLines(content: string): ScannedLine[] {
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    const scanned: ScannedLine[] = [];
    let fence: string | null = null;
    for (const text of lines) {
        const marker = /^ {0,3}(`{3,}|~{3,})/.exec(text)?.[1];
        if (fence === null && marker !== undefined) {
            fence = marker[0] === '`' ? '`' : '~';
            scanned.push({ text, inFence: true });
            continue;
        }
        if (fence !== null && marker !== undefined && marker[0] === fence) {
            fence = null;
            scanned.push({ text, inFence: true });
            continue;
        }
        scanned.push({ text, inFence: fence !== null });
    }
    return scanned;
}

/** `## <OP> Requirements` 段头匹配（大小写不敏感，剥尾部闭合 `#` 串） */
function matchDeltaSection(text: string): DeltaOp | null {
    if (/^ {0,3}##\s+/.test(text) === false) return null;
    const title = text.replace(/^ {0,3}##\s+/, '').replace(/\s+#+\s*$/, '').trim();
    const match = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i.exec(title);
    if (match === null) return null;
    return match[1].toUpperCase() as DeltaOp;
}

/** 以 `Requirements` 结尾但非四段之一的 `##` 段头（orphan-in-delta-like-section 判定） */
function isDeltaLikeSection(text: string): boolean {
    if (/^ {0,3}##\s+/.test(text) === false) return false;
    const title = text.replace(/^ {0,3}##\s+/, '').replace(/\s+#+\s*$/, '').trim();
    return /Requirements$/i.test(title) && matchDeltaSection(text) === null;
}

/** canonical requirement 头（精确三级，不含四级 scenario） */
function matchRequirementHeading(text: string): string | null {
    if (/^ {0,3}###\s+/.test(text) === false) return null;
    if (/^ {0,3}####/.test(text)) return null;
    const title = text.replace(/^ {0,3}###\s+/, '').trim();
    const match = /^Requirement:\s*(.*)$/i.exec(title);
    if (match === null) return null;
    const name = normalizeRequirementName(match[1]);
    return name.length > 0 ? name : null;
}

/** REMOVED 的 bullet 拼写：`- ### Requirement: X`（CommonMark 三种 marker） */
function matchRemovedBullet(text: string): string | null {
    const match = /^\s{0,3}[-*+]\s+###\s+Requirement:\s*(.+?)\s*$/.exec(text);
    if (match === null) return null;
    const name = normalizeRequirementName(match[1]);
    return name.length > 0 ? name : null;
}

/** scenario 头名（四级标题） */
function matchScenarioHeading(text: string): string | null {
    if (/^ {0,3}####\s+/.test(text) === false) return null;
    if (/^ {0,3}#####/.test(text)) return null;
    const title = text.replace(/^ {0,3}####\s+/, '').trim();
    const match = /^Scenario:\s*(.*)$/i.exec(title);
    if (match === null) return null;
    return normalizeRequirementName(match[1]);
}

/** 从块文本提取场景名列表（多重集用，保持文档序） */
function scenarioNamesOf(raw: string): string[] {
    const names: string[] = [];
    for (const line of scanLines(raw)) {
        if (line.inFence) continue;
        const name = matchScenarioHeading(line.text);
        if (name !== null) names.push(name);
    }
    return names;
}

/** 场景名多重集差集：`names` 中未能与 `against` 抵消的实例（保序，可重复） */
function unmatchedScenarios(names: readonly string[], against: readonly string[]): string[] {
    const remaining = new Map<string, number>();
    for (const name of against) remaining.set(name, (remaining.get(name) ?? 0) + 1);
    const out: string[] = [];
    for (const name of names) {
        const left = remaining.get(name) ?? 0;
        if (left > 0) remaining.set(name, left - 1);
        else out.push(name);
    }
    return out;
}

/** 需求块（delta 与主规格共用） */
interface RequirementBlock {
    name: string;
    raw: string;
    line: number;
}

/** RENAMED 配对 */
interface RenamePair {
    from: string;
    to: string;
    line: number;
}

/** 解析后的 delta 计划 */
interface DeltaPlan {
    capability: string;
    filePath: string;
    added: RequirementBlock[];
    modified: RequirementBlock[];
    removed: RequirementBlock[];
    renamed: RenamePair[];
    /** 未配对的 FROM/TO（apply 一律 error，不猜配对） */
    unpairedRenames: string[];
    /** canonical 块位于非 delta 段（error）或散文区（warning） */
    orphans: Array<{ name: string; line: number; deltaLike: boolean }>;
    /** delta 携带的 Purpose 正文（可选） */
    purpose?: string;
    /** delta 带 frontmatter（warning：不带入主规格） */
    hasFrontmatter: boolean;
    /** 首段前 / 段内首块前的散文（warning：不带入主规格） */
    unappliedContent: Array<{ line: number; snippet: string }>;
    diagnostics: SyncDiagnostic[];
}

/** 主规格 Requirements 段切片 */
interface MainSections {
    /** `## Requirements` 之前的全部内容 */
    before: string;
    /** `## Requirements` 标题行（含行尾） */
    headerLine: string;
    /** 段头与首个 requirement 块之间的 preamble */
    preamble: string;
    /** 段内 body 块（保序） */
    bodyBlocks: RequirementBlock[];
    /** 段后全部内容（含后续 `## ` 段） */
    after: string;
    /** 段头行号（0-based，围栏外） */
    headerIndex: number;
    /** 段结束行号（下一个 `## ` 或 EOF，0-based exclusive） */
    endIndex: number;
}

/** 构造 error 诊断并抛出（fail-fast） */
function fail(code: string, message: string, filePath: string, line?: number): never {
    throw new SyncBuildError({ severity: 'error', code, message, filePath, line });
}

/**
 * 解析 delta spec 为合并计划（纯解析，不做跨段冲突判定）。
 *
 * @param content - delta 文件全文
 * @param filePath - 诊断定位用绝对路径
 * @param capability - capability id（诊断文案用）
 */
export function parseDeltaPlan(content: string, filePath: string, capability: string): DeltaPlan {
    const normalized = content.replace(/^﻿/, '').replace(/\r\n/g, '\n');
    const scanned = scanLines(normalized);
    const diagnostics: SyncDiagnostic[] = [];
    const plan: DeltaPlan = {
        capability,
        filePath,
        added: [],
        modified: [],
        removed: [],
        renamed: [],
        unpairedRenames: [],
        orphans: [],
        hasFrontmatter: false,
        unappliedContent: [],
        diagnostics,
    };

    // frontmatter 整块跳过（不参与结构识别，仅告警）
    let bodyStart = 0;
    if (scanned.length > 0 && scanned[0].text.trim() === '---') {
        const close = scanned.findIndex((line, index) => index > 0 && line.text.trim() === '---');
        if (close > 0) {
            plan.hasFrontmatter = true;
            bodyStart = close + 1;
            diagnostics.push({
                severity: 'warning',
                code: 'frontmatter-ignored',
                message: 'delta 的 frontmatter 不带入主规格，保留在变更目录',
                filePath,
                line: 1,
            });
        }
    }

    // 段边界（围栏外 `## `）
    interface SectionRange { op: DeltaOp | null; deltaLike: boolean; title: string; start: number; end: number }
    const sections: SectionRange[] = [];
    for (let i = bodyStart; i < scanned.length; i++) {
        const line = scanned[i];
        if (line.inFence || /^ {0,3}##\s+/.test(line.text) === false) continue;
        const op = matchDeltaSection(line.text);
        sections.push({ op, deltaLike: isDeltaLikeSection(line.text), title: line.text.trim(), start: i, end: scanned.length });
        if (sections.length > 1) sections[sections.length - 2].end = i;
    }

    // Purpose 段（delta 可携带；同名段可重复，取首个非空）
    const purposeSection = sections.find((section) => /^ {0,3}##\s+Purpose\s*#*\s*$/i.test(scanned[section.start].text));
    if (purposeSection !== undefined) {
        const purposeLines: string[] = [];
        for (let i = purposeSection.start + 1; i < purposeSection.end; i++) {
            if (!scanned[i].inFence && /^ {0,3}##\s+/.test(scanned[i].text)) break;
            purposeLines.push(scanned[i].text);
        }
        const purpose = purposeLines.join('\n').trim();
        if (purpose.length > 0) plan.purpose = purpose;
    }

    // 首段前散文（非空、非围栏）→ unapplied-content
    const firstSectionStart = sections.length > 0 ? sections[0].start : scanned.length;
    for (let i = bodyStart; i < firstSectionStart; i++) {
        const line = scanned[i];
        if (line.inFence || line.text.trim().length === 0 || /^ {0,3}#{1,6}\s/.test(line.text)) continue;
        plan.unappliedContent.push({ line: i + 1, snippet: line.text.trim().slice(0, 80) });
    }

    // 四段解析（同名段按文档顺序合并；RENAMED 配对状态机按段收口）
    const deltaRanges = sections.filter((section) => section.op !== null);
    const inDeltaSection = (index: number): boolean =>
        deltaRanges.some((section) => index > section.start && index < section.end);
    let pendingRename: PendingRename = {};

    for (const section of deltaRanges) {
        const op = section.op as DeltaOp;
        let sawBlock = false;
        for (let i = section.start + 1; i < section.end; i++) {
            const line = scanned[i];
            if (line.inFence) continue;
            if (/^ {0,3}##\s+/.test(line.text)) break;
            const bulletName = op === 'REMOVED' ? matchRemovedBullet(line.text) : null;
            const name = matchRequirementHeading(line.text) ?? bulletName;
            if (name !== null) {
                if (!sawBlock && i > section.start + 1) {
                    // 段内首个块前的散文
                    for (let j = section.start + 1; j < i; j++) {
                        const prior = scanned[j];
                        if (prior.inFence || prior.text.trim().length === 0) continue;
                        if (/^ {0,3}#{1,6}\s/.test(prior.text) && matchRequirementHeading(prior.text) === null && matchRemovedBullet(prior.text) === null) {
                            plan.unappliedContent.push({ line: j + 1, snippet: prior.text.trim().slice(0, 80) });
                        }
                    }
                }
                sawBlock = true;
                if (op === 'REMOVED') {
                    plan.removed.push({ name, raw: line.text, line: i + 1 });
                    continue;
                }
                if (op === 'RENAMED') continue; // RENAMED 走 FROM/TO 状态机
                // ADDED / MODIFIED：块吃到下一个 canonical 头 / `## ` 段头 / EOF
                let end = i + 1;
                while (end < section.end) {
                    const next = scanned[end];
                    if (!next.inFence && (/^ {0,3}##\s+/.test(next.text) || matchRequirementHeading(next.text) !== null)) break;
                    end++;
                }
                const raw = scanned.slice(i, end).map((entry) => entry.text).join('\n').trimEnd();
                const block: RequirementBlock = { name, raw, line: i + 1 };
                (op === 'ADDED' ? plan.added : plan.modified).push(block);
                i = end - 1;
                continue;
            }
            // RENAMED：FROM:/TO: 配对状态机
            if (op === 'RENAMED') {
                const pair = matchRenameField(line.text);
                if (pair !== null) {
                    handleRenameField(plan, pendingRename, pair, i + 1);
                }
            }
        }
        if (op === 'RENAMED') {
            flushRenamePending(plan, pendingRename);
            pendingRename = {};
        }
    }

    // orphan：canonical 块位于四段之外
    for (let i = bodyStart; i < scanned.length; i++) {
        const line = scanned[i];
        if (line.inFence) continue;
        const name = matchRequirementHeading(line.text);
        if (name === null || inDeltaSection(i)) continue;
        const section = sections.find((range) => i > range.start && i < range.end);
        plan.orphans.push({ name, line: i + 1, deltaLike: section?.deltaLike ?? false });
    }

    return plan;
}

/** RENAMED FROM/TO 行匹配（bullet / 加粗 / 反引号 / 裸字段均可） */
function matchRenameField(text: string): { field: 'FROM' | 'TO'; value: string } | null {
    const match = /^\s{0,3}(?:[-*+]\s+)?(?:\*\*)?(FROM|TO)(?:\*\*)?\s*[:：]\s*(.+?)\s*$/i.exec(text);
    if (match === null) return null;
    // 去掉常见包裹：`### Requirement: X` / **### Requirement: X** / ### Requirement: X
    const unwrapped = match[2]
        .trim()
        .replace(/^`+|`+$/g, '')
        .replace(/^\*\*|\*\*$/g, '')
        .trim()
        .replace(/^###\s+Requirement:\s*/i, '');
    const value = normalizeRequirementName(unwrapped);
    if (value.length === 0) return null;
    return { field: match[1].toUpperCase() as 'FROM' | 'TO', value };
}

interface PendingRename {
    from?: string;
    fromLine?: number;
}

function handleRenameField(
    plan: DeltaPlan,
    pending: PendingRename,
    pair: { field: 'FROM' | 'TO'; value: string },
    line: number,
): void {
    if (pair.field === 'FROM') {
        if (pending.from !== undefined) {
            plan.unpairedRenames.push(`line ${pending.fromLine ?? '?'}: FROM "${pending.from}" 没有等到 TO 就被新的 FROM 顶掉`);
        }
        pending.from = pair.value;
        pending.fromLine = line;
        return;
    }
    // TO
    if (pending.from === undefined) {
        plan.unpairedRenames.push(`line ${line}: TO "${pair.value}" 没有对应的 FROM`);
        return;
    }
    plan.renamed.push({ from: pending.from, to: pair.value, line: pending.fromLine ?? line });
    pending.from = undefined;
    pending.fromLine = undefined;
}

function flushRenamePending(plan: DeltaPlan, pending: PendingRename): void {
    if (pending.from !== undefined) {
        plan.unpairedRenames.push(`line ${pending.fromLine ?? '?'}: FROM "${pending.from}" 没有等到 TO（段尾悬空）`);
    }
}

/** 主规格 `## Requirements` 段切片（缺失时合成「末尾追加空段」） */
export function extractMainSections(content: string): MainSections {
    const scanned = scanLines(content);
    let headerIndex = -1;
    for (let i = 0; i < scanned.length; i++) {
        const line = scanned[i];
        if (line.inFence || /^ {0,3}##\s+/.test(line.text) === false) continue;
        const title = line.text.replace(/^ {0,3}##\s+/, '').replace(/\s+#+\s*$/, '').trim();
        if (/^Requirements$/i.test(title)) {
            headerIndex = i;
            break;
        }
    }
    if (headerIndex < 0) {
        // 合成空段：追加到文末
        const base = content.replace(/\s*$/, '');
        return {
            before: base.length > 0 ? `${base}\n\n` : '',
            headerLine: '## Requirements\n',
            preamble: '',
            bodyBlocks: [],
            after: '',
            headerIndex: -1,
            endIndex: -1,
        };
    }
    let endIndex = scanned.length;
    for (let i = headerIndex + 1; i < scanned.length; i++) {
        if (!scanned[i].inFence && /^ {0,3}##\s+/.test(scanned[i].text)) {
            endIndex = i;
            break;
        }
    }
    const before = scanned.slice(0, headerIndex).map((line) => line.text).join('\n');
    const headerLineText = `${scanned[headerIndex].text.trim()}\n`;
    const bodyLines = scanned.slice(headerIndex + 1, endIndex);

    // 块切分
    const bodyBlocks: RequirementBlock[] = [];
    const preambleLines: string[] = [];
    let current: RequirementBlock | null = null;
    let sawBlock = false;
    for (let offset = 0; offset < bodyLines.length; offset++) {
        const line = bodyLines[offset];
        const absolute = headerIndex + 1 + offset;
        if (!line.inFence && matchRequirementHeading(line.text) !== null) {
            sawBlock = true;
            if (current !== null) bodyBlocks.push(current);
            current = { name: matchRequirementHeading(line.text) as string, raw: line.text, line: absolute + 1 };
            continue;
        }
        if (!sawBlock && !line.inFence && /^ {0,3}#{1,6}\s/.test(line.text) && matchRequirementHeading(line.text) === null) {
            // 段内、首块前的非规范标题 → 记入 preamble（会被重组保留）
            preambleLines.push(line.text);
            continue;
        }
        if (current !== null) {
            current.raw = current.raw.length > 0 ? `${current.raw}\n${line.text}` : line.text;
        } else {
            preambleLines.push(line.text);
        }
    }
    if (current !== null) bodyBlocks.push(current);
    for (const block of bodyBlocks) block.raw = block.raw.trimEnd();

    const after = endIndex < scanned.length
        ? `\n${scanned.slice(endIndex).map((line) => line.text).join('\n')}`
        : '';
    return {
        before: before.replace(/\s*$/, ''),
        headerLine: headerLineText,
        preamble: preambleLines.join('\n').trimEnd(),
        bodyBlocks,
        after,
        headerIndex,
        endIndex,
    };
}

/** 主规格结构校验（delta 头混入 / requirement 头在段外 / 段内重名 → error） */
function assertMainStructure(content: string, filePath: string): void {
    const scanned = scanLines(content);
    let inRequirements = false;
    const seen = new Map<string, number>();
    for (let i = 0; i < scanned.length; i++) {
        const line = scanned[i];
        if (line.inFence) continue;
        if (/^ {0,3}##\s+/.test(line.text)) {
            const title = line.text.replace(/^ {0,3}##\s+/, '').replace(/\s+#+\s*$/, '').trim();
            if (/^Requirements$/i.test(title)) {
                inRequirements = true;
                continue;
            }
            if (matchDeltaSection(line.text) !== null) {
                fail(
                    'target-structurally-invalid',
                    `主规格混入 delta 段头「${line.text.trim()}」：主规格只含 \`## Requirements\`，delta 段只出现在变更目录`,
                    filePath,
                    i + 1,
                );
            }
            inRequirements = false;
            continue;
        }
        const name = matchRequirementHeading(line.text);
        if (name === null) continue;
        if (!inRequirements) {
            fail(
                'target-structurally-invalid',
                `requirement 头位于 \`## Requirements\` 段之外：### Requirement: ${name}`,
                filePath,
                i + 1,
            );
        }
        const previous = seen.get(name);
        if (previous !== undefined) {
            fail(
                'target-structurally-invalid',
                `主规格段内重名：### Requirement: ${name}（首次出现 line ${previous}）`,
                filePath,
                i + 1,
            );
        }
        seen.set(name, i + 1);
    }
}

/** fold 后同名但精确不等的既有块名（near-miss；exclude 为豁免名，允许大小写改名） */
function foldNearMiss(key: string, keys: Iterable<string>, exclude?: string): string | null {
    const folded = foldRequirementName(key);
    for (const candidate of keys) {
        if (exclude !== undefined && candidate === exclude) continue;
        if (candidate !== key && foldRequirementName(candidate) === folded) return candidate;
    }
    return null;
}

/** 场景漂移描述（balance 句：delta 侧 vs 主规格侧计数与差集） */
function describeScenarioBalance(
    current: readonly string[],
    incoming: readonly string[],
    missing: readonly string[],
): string {
    const added = unmatchedScenarios(incoming, current);
    const balance = added.length === 0
        ? `MODIFIED 块有 ${incoming.length} 个场景，主规格有 ${current.length} 个；它没有新增场景`
        : `MODIFIED 块有 ${incoming.length} 个场景，主规格有 ${current.length} 个；它新增了主规格没有的场景：${added.slice(0, 3).map((name) => `"${name}"`).join('、')}`;
    return `主规格存在 MODIFIED 块未包含的场景：${missing.slice(0, 3).map((name) => `"${name}"`).join('、')}。${balance}。归档前请刷新变更 spec，避免静默丢场景`;
}

/** 简化版未记账内容审计：原 Requirements 段中合并无法命名的非空行 */
function auditUnaccountedContent(sections: MainSections): string[] {
    const unaccounted: string[] = [];
    const bodyText = [sections.preamble, ...sections.bodyBlocks.map((block) => block.raw)].join('\n');
    const scanned = scanLines(bodyText);
    let statementRegion = false;
    for (const line of scanned) {
        const text = line.text;
        if (line.inFence) continue;
        if (text.trim().length === 0) continue;
        if (/^ {0,3}#{1,6}\s/.test(text)) {
            statementRegion = matchRequirementHeading(text) !== null;
            continue;
        }
        if (statementRegion && matchScenarioHeading(text) === null) continue; // 陈述段散文随块记账
        if (/^\s+/.test(text)) continue; // 缩进续行随上一行记账
        if (/^\s{0,3}[-*+]\s/.test(text)) continue; // bullet（场景步骤等）
        if (matchScenarioHeading(text) !== null) continue;
        unaccounted.push(text.trim());
    }
    return [...new Set(unaccounted)];
}

/** 折叠围栏外连续空行 */
function collapseBlankRunsOutsideFences(content: string): string {
    const scanned = scanLines(content);
    const out: string[] = [];
    let blankRun = 0;
    for (const line of scanned) {
        if (!line.inFence && line.text.trim().length === 0) {
            blankRun += 1;
            if (blankRun > 1) continue;
            out.push('');
            continue;
        }
        blankRun = 0;
        out.push(line.text);
    }
    return out.join('\n');
}

/** 内容相等判定的块 key（CRLF→LF + trim） */
function blockKey(raw: string): string {
    return normalizeBlockRaw(raw);
}

/**
 * 构建合并后的主规格文本（纯函数：读两个输入，不写盘）。
 *
 * @throws {SyncBuildError} 任一 error 规则命中（fail-fast）
 */
export function buildUpdatedSpec(
    plan: DeltaPlan,
    targetContent: string | null,
    changeName: string,
): {
    rebuilt: string;
    counts: SyncCounts;
    warnings: SyncDiagnostic[];
    unaccountedContent: string[];
    noRequirementBlocks: boolean;
} {
    const { filePath, capability } = plan;
    const warnings: SyncDiagnostic[] = [];
    const warn = (code: string, message: string, line?: number): void => {
        warnings.push({ severity: 'warning', code, message, filePath, line });
    };
    const counts: SyncCounts = { added: 0, modified: 0, removed: 0, renamed: 0 };

    // —— 预校验：delta 侧 ——
    if (plan.unpairedRenames.length > 0) {
        fail(
            'unpaired-rename',
            `RENAMED 的 FROM/TO 未配对：${plan.unpairedRenames.join('；')}。每条重命名必须写成紧邻的 FROM: 行 + TO: 行`,
            filePath,
            plan.renamed[0]?.line ?? 1,
        );
    }
    for (const orphan of plan.orphans) {
        if (orphan.deltaLike) {
            fail(
                'orphan-in-delta-like-section',
                `requirement "${orphan.name}"（line ${orphan.line}）位于非四段的 Requirements 段下，不会被应用；请移到 ADDED/MODIFIED/REMOVED/RENAMED Requirements 段`,
                filePath,
                orphan.line,
            );
        }
        warn(
            'orphan-outside-delta',
            `requirement "${orphan.name}"（line ${orphan.line}）位于 delta 段之外，未被应用`,
            orphan.line,
        );
    }
    for (const entry of plan.unappliedContent) {
        warn('unapplied-content', `line ${entry.line} 的散文不会带入主规格：${entry.snippet}`, entry.line);
    }

    const assertNoDup = (blocks: readonly RequirementBlock[], op: string): void => {
        const seen = new Map<string, number>();
        for (const block of blocks) {
            const previous = seen.get(block.name);
            if (previous !== undefined) {
                fail(
                    `dup-${op.toLowerCase()}`,
                    `${op} 段内重名：### Requirement: ${block.name}（line ${previous} 与 line ${block.line}）`,
                    filePath,
                    block.line,
                );
            }
            seen.set(block.name, block.line);
        }
    };
    assertNoDup(plan.added, 'ADDED');
    assertNoDup(plan.modified, 'MODIFIED');
    assertNoDup(plan.removed, 'REMOVED');
    {
        const seenFrom = new Map<string, number>();
        const seenTo = new Map<string, number>();
        for (const rename of plan.renamed) {
            const prevFrom = seenFrom.get(rename.from);
            if (prevFrom !== undefined) {
                fail('dup-rename-from', `RENAMED 重复 FROM：${rename.from}（line ${prevFrom} 与 line ${rename.line}）`, filePath, rename.line);
            }
            seenFrom.set(rename.from, rename.line);
            const prevTo = seenTo.get(rename.to);
            if (prevTo !== undefined) {
                fail('dup-rename-to', `RENAMED 重复 TO：${rename.to}（line ${prevTo} 与 line ${rename.line}）`, filePath, rename.line);
            }
            seenTo.set(rename.to, rename.line);
        }
    }

    const addedKeys = new Set(plan.added.map((block) => block.name));
    const modifiedKeys = new Set(plan.modified.map((block) => block.name));
    const removedKeys = new Set(plan.removed.map((block) => block.name));
    const renamedFromKeys = new Set(plan.renamed.map((rename) => rename.from));
    const renamedToKeys = new Set(plan.renamed.map((rename) => rename.to));
    const conflict = (left: Set<string>, right: Set<string>, leftName: string, rightName: string): void => {
        for (const key of left) {
            if (right.has(key)) {
                fail(
                    'conflict-cross-section',
                    `requirement 同时出现在 ${leftName} 与 ${rightName} 段：### Requirement: ${key}`,
                    filePath,
                );
            }
        }
    };
    conflict(modifiedKeys, removedKeys, 'MODIFIED', 'REMOVED');
    conflict(addedKeys, modifiedKeys, 'ADDED', 'MODIFIED');
    conflict(addedKeys, removedKeys, 'ADDED', 'REMOVED');
    for (const from of renamedFromKeys) {
        if (foldNearMiss(from, removedKeys) !== null || removedKeys.has(from)) {
            fail(
                'conflict-renamed-removed',
                `requirement 同时出现在 RENAMED 与 REMOVED 段：### Requirement: ${from}`,
                filePath,
            );
        }
        if (modifiedKeys.has(from)) {
            fail(
                'modified-references-from',
                `存在重命名时 MODIFIED 必须引用新名：### Requirement: ${[...renamedToKeys].join(' / ')}，而不是 FROM 名 "${from}"`,
                filePath,
            );
        }
    }
    for (const to of renamedToKeys) {
        if (addedKeys.has(to)) {
            fail('conflict-added-rename-to', `RENAMED TO 与 ADDED 撞名：### Requirement: ${to}`, filePath);
        }
    }

    const totalOps = plan.added.length + plan.modified.length + plan.removed.length + plan.renamed.length;
    if (totalOps === 0) {
        fail(
            'no-operations',
            `delta 未解析出任何操作（${capability}）。请提供 ADDED/MODIFIED/REMOVED/RENAMED Requirements 段`,
            filePath,
        );
    }

    // —— 目标读取与结构校验 ——
    const isNewSpec = targetContent === null;
    let working = targetContent ?? '';
    let removedIgnored = 0;
    if (isNewSpec) {
        if (plan.modified.length > 0 || plan.renamed.length > 0) {
            fail(
                'target-missing-modified-renamed',
                `主规格不存在（${capability}）；新规格只允许 ADDED。MODIFIED 与 RENAMED 需要已存在的主规格`,
                filePath,
            );
        }
        removedIgnored = plan.removed.length;
        if (removedIgnored > 0) {
            warn('removed-on-new-spec', `${removedIgnored} 条 REMOVED 已忽略（新规格无可删除项）`);
        }
        const purpose = plan.purpose ?? purposePlaceholder(changeName);
        if (plan.purpose !== undefined && plan.purpose.replace(/\s+/g, '').length < 50) {
            warn('purpose-too-brief', 'delta 携带的 Purpose 少于 50 字符，建议补写后再同步');
        }
        working = `# ${capability} Specification\n\n## Purpose\n\n${purpose}\n\n## Requirements\n`;
    } else {
        assertMainStructure(working, filePath);
        if (plan.purpose !== undefined) {
            const existing = extractPurpose(working);
            if (existing !== null && existing.trim() !== plan.purpose.trim()) {
                warn('purpose-conflict', `delta 的 Purpose 与主规格不一致，已忽略；如需修改请直接编辑 ${filePath}`);
            }
        }
    }

    const sections = extractMainSections(working);
    const unaccountedContent = isNewSpec ? [] : auditUnaccountedContent(sections);

    // name → 块（保序 key 列表）
    const nameToBlock = new Map<string, RequirementBlock>();
    for (const block of sections.bodyBlocks) {
        if (!nameToBlock.has(block.name)) nameToBlock.set(block.name, block);
    }
    const orderedKeys = sections.bodyBlocks.map((block) => block.name);

    // —— RENAMED（原地改 key 保位）——
    for (const rename of plan.renamed) {
        const source = nameToBlock.get(rename.from);
        if (source === undefined) {
            if (nameToBlock.has(rename.to)) {
                // early-sync：源缺失目标在 → 视为已改名
                if (foldNearMiss(rename.from, nameToBlock.keys()) !== null) {
                    fail(
                        'rename-source-near-miss',
                        `RENAMED 失败（### Requirement: ${rename.from}）：源不存在，但存在仅大小写/空白不同的 "### Requirement: ${foldNearMiss(rename.from, nameToBlock.keys())}"，请精确对齐头`,
                        filePath,
                        rename.line,
                    );
                }
                continue;
            }
            const near = foldNearMiss(rename.from, nameToBlock.keys());
            if (near !== null) {
                fail(
                    'rename-source-near-miss',
                    `RENAMED 失败（### Requirement: ${rename.from}）：源不存在，但 "### Requirement: ${near}" 存在且仅大小写/空白不同，请精确对齐头`,
                    filePath,
                    rename.line,
                );
            }
            fail(
                'rename-source-missing',
                `RENAMED 失败（### Requirement: ${rename.from}）：源不存在`,
                filePath,
                rename.line,
            );
        }
        if (nameToBlock.has(rename.to)) {
            fail(
                'rename-target-exists',
                `RENAMED 失败（### Requirement: ${rename.to}）：目标已存在`,
                filePath,
                rename.line,
            );
        }
        const nearTo = foldNearMiss(rename.to, nameToBlock.keys(), rename.from);
        if (nearTo !== null) {
            fail(
                'rename-target-near-miss',
                `RENAMED 失败（### Requirement: ${rename.to}）："### Requirement: ${nearTo}" 已存在且仅大小写/空白不同，请改用不同名`,
                filePath,
                rename.line,
            );
        }
        const firstLine = source.raw.split('\n')[0] ?? '';
        const rewritten = firstLine.replace(/^([ \t]*###\s+Requirement:\s*).*$/i, `$1${rename.to}`);
        source.raw = [rewritten, ...source.raw.split('\n').slice(1)].join('\n');
        nameToBlock.delete(rename.from);
        nameToBlock.set(rename.to, source);
        const keyIndex = orderedKeys.indexOf(rename.from);
        if (keyIndex >= 0) orderedKeys[keyIndex] = rename.to;
        counts.renamed += 1;
    }

    // —— REMOVED ——
    for (const block of plan.removed) {
        if (isNewSpec) continue; // 已在上方整体忽略
        if (!nameToBlock.has(block.name)) {
            const near = foldNearMiss(block.name, nameToBlock.keys());
            if (near !== null) {
                fail(
                    'removed-missing-near-miss',
                    `REMOVED 失败（### Requirement: ${block.name}）：未找到，但 "### Requirement: ${near}" 存在且仅大小写/空白不同，请精确对齐头`,
                    filePath,
                    block.line,
                );
            }
            warn(
                'removed-already-synced',
                `REMOVED 的 "${block.name}" 不在当前主规格中，视为已删除`,
                block.line,
            );
            continue;
        }
        nameToBlock.delete(block.name);
        counts.removed += 1;
    }

    // —— MODIFIED（必须命中已有块；场景多重集防漂移）——
    for (const block of plan.modified) {
        const current = nameToBlock.get(block.name);
        if (current === undefined) {
            const near = foldNearMiss(block.name, nameToBlock.keys());
            if (near !== null) {
                fail(
                    'modified-not-found',
                    `MODIFIED 失败（### Requirement: ${block.name}）：主规格无此块，但存在仅大小写/空白不同的 "### Requirement: ${near}"；MODIFIED 不会新建块，请精确对齐头或改用 ADDED`,
                    filePath,
                    block.line,
                );
            }
            fail(
                'modified-not-found',
                `MODIFIED 失败（### Requirement: ${block.name}）：主规格无此块（MODIFIED 必须整块改写已有块，不会新建）`,
                filePath,
                block.line,
            );
        }
        const headerName = matchRequirementHeading(block.raw.split('\n')[0] ?? '');
        if (headerName !== block.name) {
            fail(
                'modified-header-mismatch',
                `MODIFIED 失败（### Requirement: ${block.name}）：块内容头部与名称不一致`,
                filePath,
                block.line,
            );
        }
        const currentScenarios = scenarioNamesOf(current.raw);
        const incomingScenarios = scenarioNamesOf(block.raw);
        const missing = unmatchedScenarios(currentScenarios, incomingScenarios);
        if (missing.length > 0) {
            fail(
                'modified-scenario-drift',
                `MODIFIED 失败（### Requirement: ${block.name}）：${describeScenarioBalance(currentScenarios, incomingScenarios, missing)}`,
                filePath,
                block.line,
            );
        }
        if (blockKey(current.raw) !== blockKey(block.raw)) counts.modified += 1;
        nameToBlock.set(block.name, block);
    }

    // —— ADDED ——
    for (const block of plan.added) {
        const existing = nameToBlock.get(block.name);
        if (existing !== undefined) {
            if (blockKey(existing.raw) === blockKey(block.raw)) continue; // early-sync no-op
            fail(
                'added-conflict',
                `ADDED 失败（### Requirement: ${block.name}）：主规格已存在同名但内容不同的块`,
                filePath,
                block.line,
            );
        }
        const near = foldNearMiss(block.name, nameToBlock.keys());
        if (near !== null) {
            fail(
                'added-near-miss',
                `ADDED 失败（### Requirement: ${block.name}）："### Requirement: ${near}" 已存在且仅大小写/空白不同；请改用 MODIFIED 精确修改该头，或换一个名字`,
                filePath,
                block.line,
            );
        }
        nameToBlock.set(block.name, block);
        counts.added += 1;
    }

    // —— 重组（原序保位 + 新增垫底）——
    const kept: RequirementBlock[] = [];
    const keptSet = new Set<RequirementBlock>();
    for (const key of orderedKeys) {
        const block = nameToBlock.get(key);
        if (block !== undefined && !keptSet.has(block)) {
            kept.push(block);
            keptSet.add(block);
        }
    }
    for (const block of nameToBlock.values()) {
        if (!keptSet.has(block)) {
            kept.push(block);
            keptSet.add(block);
        }
    }

    const parts: string[] = [];
    if (sections.before.trim().length > 0) parts.push(sections.before.trimEnd());
    parts.push(sections.headerLine.trimEnd());
    const bodyParts: string[] = [];
    if (sections.preamble.trim().length > 0) bodyParts.push(sections.preamble.trimEnd());
    for (const block of kept) bodyParts.push(block.raw.trimEnd());
    parts.push(bodyParts.join('\n\n'));
    if (sections.after.trim().length > 0) parts.push(sections.after.trim());
    const rebuilt = `${collapseBlankRunsOutsideFences(parts.join('\n\n')).trimEnd()}\n`;

    return {
        rebuilt,
        counts,
        warnings,
        unaccountedContent,
        noRequirementBlocks: kept.length === 0,
    };
}

/** 提取主规格 `## Purpose` 正文（围栏遮蔽；缺失返回 null） */
function extractPurpose(content: string): string | null {
    const scanned = scanLines(content);
    for (let i = 0; i < scanned.length; i++) {
        const line = scanned[i];
        if (line.inFence || /^ {0,3}##\s+/.test(line.text) === false) continue;
        const title = line.text.replace(/^ {0,3}##\s+/, '').replace(/\s+#+\s*$/, '').trim();
        if (!/^Purpose$/i.test(title)) continue;
        const purposeLines: string[] = [];
        for (let j = i + 1; j < scanned.length; j++) {
            if (!scanned[j].inFence && /^ {0,3}##\s+/.test(scanned[j].text)) break;
            purposeLines.push(scanned[j].text);
        }
        return purposeLines.join('\n').trim();
    }
    return null;
}

/** 内容 sha256（防漂移复核用） */
function contentHash(content: string): string {
    return createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex');
}

/** 行尾匹配：原文件为 CRLF 时把重建文本转回 CRLF */
function matchLineEnding(rebuilt: string, previous: string): string {
    const previousCrlf = previous.includes('\r\n');
    if (!previousCrlf) return rebuilt;
    return rebuilt.replace(/\n/g, '\r\n');
}

function emptyCounts(): SyncCounts {
    return { added: 0, modified: 0, removed: 0, renamed: 0 };
}

function addCounts(target: SyncCounts, source: SyncCounts): void {
    target.added += source.added;
    target.modified += source.modified;
    target.removed += source.removed;
    target.renamed += source.renamed;
}

/** 发现变更内的全部 delta spec（`specs/<capability>/spec.md`，capability 支持嵌套目录） */
export function findDeltaSpecs(changeRoot: string): Array<{ capability: string; filePath: string }> {
    const specsRoot = path.join(changeRoot, 'specs');
    if (!fs.existsSync(specsRoot)) return [];
    const found: Array<{ capability: string; filePath: string }> = [];
    const walk = (dir: string, prefix: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const entryPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                const childPrefix = prefix.length > 0 ? `${prefix}/${entry.name}` : entry.name;
                walk(entryPath, childPrefix);
            } else if (entry.isFile() && entry.name === 'spec.md' && prefix.length > 0) {
                // capability id = spec.md 所在目录相对 specs 根的 posix 路径；根级 spec.md 无 capability 语义，跳过
                found.push({ capability: prefix, filePath: entryPath });
            }
        }
    };
    walk(specsRoot, '');
    return found.sort((left, right) => left.capability.localeCompare(right.capability));
}

/**
 * 执行 delta → 主规格同步（`iagent spec sync` 内核）。
 *
 * 全量构建 → 全量校验 → 指纹复核 → 才写盘；任一 capability 有 error 则**一个字节不写**。
 * 状态语义：构建期成功记 `would-apply`，全部写盘成功后翻转为 `applied`；
 * 全局中止（任一 capability 失败 / 指纹漂移）时保持 `would-apply` 并置 `ok=false`。
 *
 * @param projectRoot - 项目根（openspec/ 的父目录）
 * @param changeName - 变更名
 * @param options.dryRun - 只预检不写盘（状态恒为 would-apply / in-sync / failed）
 */
export function runSpecSync(projectRoot: string, changeName: string, options: { dryRun?: boolean } = {}): SyncResult {
    const dryRun = options.dryRun === true;
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    const mainSpecsRoot = path.join(projectRoot, 'openspec', 'specs');
    const deltaSpecs = findDeltaSpecs(changeRoot);
    const globalDiagnostics: SyncDiagnostic[] = [];
    if (deltaSpecs.length === 0) {
        return {
            changeName,
            dryRun,
            results: [],
            totals: emptyCounts(),
            ok: false,
            changedFiles: [],
            diagnostics: [{
                severity: 'error',
                code: 'no-delta-specs',
                message: `变更 ${changeName} 下没有 delta spec（期望 openspec/changes/${changeName}/specs/<capability>/spec.md）`,
                filePath: path.join(changeRoot, 'specs'),
            }],
        };
    }

    const results: CapabilitySyncResult[] = [];
    const totals = emptyCounts();
    let ok = true;

    interface PendingWrite { targetPath: string; content: string; expectedHash: string | null }
    const pendingWrites: PendingWrite[] = [];

    for (const delta of deltaSpecs) {
        const targetPath = path.join(mainSpecsRoot, ...delta.capability.split('/'), 'spec.md');
        const targetExists = fs.existsSync(targetPath);
        const targetContent = targetExists ? fs.readFileSync(targetPath, 'utf8') : null;
        const base: CapabilitySyncResult = {
            capability: delta.capability,
            targetPath,
            targetExists,
            status: 'in-sync',
            counts: emptyCounts(),
            diagnostics: [],
            unaccountedContent: [],
            noRequirementBlocks: false,
        };
        try {
            const plan = parseDeltaPlan(fs.readFileSync(delta.filePath, 'utf8'), delta.filePath, delta.capability);
            const built = buildUpdatedSpec(plan, targetContent, changeName);
            base.counts = built.counts;
            base.diagnostics = [...plan.diagnostics, ...built.warnings];
            base.unaccountedContent = built.unaccountedContent;
            base.noRequirementBlocks = built.noRequirementBlocks;
            if (built.noRequirementBlocks) {
                base.diagnostics.push({
                    severity: 'info',
                    code: 'no-requirement-blocks',
                    message: `合并后 ${delta.capability} 主规格不含任何 requirement 块（退休候选信号）`,
                    filePath: targetPath,
                });
            }
            const total = built.counts.added + built.counts.modified + built.counts.removed + built.counts.renamed;
            if (total === 0) {
                base.status = 'in-sync';
            } else {
                base.status = 'would-apply';
                if (!dryRun) {
                    pendingWrites.push({
                        targetPath,
                        content: matchLineEnding(built.rebuilt, targetContent ?? ''),
                        expectedHash: targetContent === null ? null : contentHash(targetContent),
                    });
                }
            }
            addCounts(totals, built.counts);
        } catch (error) {
            ok = false;
            if (error instanceof SyncBuildError) {
                base.status = 'failed';
                base.diagnostics = [...base.diagnostics, error.diagnostic];
            } else {
                base.status = 'failed';
                base.diagnostics.push({
                    severity: 'error',
                    code: 'sync-failed',
                    message: `同步失败：${error instanceof Error ? error.message : String(error)}`,
                    filePath: delta.filePath,
                });
            }
        }
        results.push(base);
    }

    // 任一失败 / dry-run → 不写（全量回滚语义：尚未写任何文件）
    if (!ok || dryRun || pendingWrites.length === 0) {
        return { changeName, dryRun, results, totals, ok, changedFiles: [], diagnostics: globalDiagnostics };
    }

    // 指纹复核（build 后到写盘前目标未被外部改动）→ 通过才写
    for (const write of pendingWrites) {
        if (write.expectedHash !== null) {
            const current = fs.readFileSync(write.targetPath, 'utf8');
            if (contentHash(current) !== write.expectedHash) {
                globalDiagnostics.push({
                    severity: 'error',
                    code: 'target-changed',
                    message: `主规格在同步期间被外部修改，已中止且未写入任何文件：${write.targetPath}`,
                    filePath: write.targetPath,
                });
                return { changeName, dryRun, results, totals, ok: false, changedFiles: [], diagnostics: globalDiagnostics };
            }
        }
    }

    const changedFiles: string[] = [];
    for (const write of pendingWrites) {
        fs.mkdirSync(path.dirname(write.targetPath), { recursive: true });
        fs.writeFileSync(write.targetPath, write.content, 'utf8');
        changedFiles.push(write.targetPath);
    }
    // 写盘成功：would-apply → applied
    for (const result of results) {
        if (result.status === 'would-apply') result.status = 'applied';
    }
    return { changeName, dryRun, results, totals, ok, changedFiles, diagnostics: globalDiagnostics };
}
