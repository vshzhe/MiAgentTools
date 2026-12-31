/**
 * 项目现实承接校验（就绪门第 6 判定，纯函数）。
 *
 * 校验 proposal 的 `## 项目约束` 是否把已存在的知识源（README / CLAUDE /
 * AGENTS / docs/project/** / 项目技能）逐项声明，约束是否带代码锚点与任务落点，
 * 以及需要设计承接的约束是否进入 design 的 `## 项目约束落实`。
 *
 * 本模块不做 I/O；文件与行号存在性由调用方注入 `anchorExists`。
 */

import type { ArtifactDiagnostic, ParsedChange, ParsedDesign, ParsedProposal } from '../model/artifact-model.js';

/** proposal 中项目约束的固定章节标题（模板与校验共用） */
export const PROJECT_CONSTRAINTS_HEADING = '## 项目约束';
/** proposal 中「已核对未采用」子节标题（模板与校验共用） */
export const PROJECT_REVIEWED_SUBHEADING = '### 已核对未采用';
/** design 中约束落实的固定章节标题 */
export const PROJECT_GROUNDING_DESIGN_HEADING = '## 项目约束落实';
/** design 中实现设计细节的固定章节标题 */
export const PROJECT_DESIGN_DETAILS_HEADING = '## 实现设计细节';
/** 无相关约束的固定字面量 */
export const NO_RELEVANT_CONSTRAINTS_LITERAL = '无相关约束';

/** 允许的约束状态枚举 */
export const PROJECT_CONSTRAINT_STATUSES = ['已落实', '代码优先', '待建立', '不适用'] as const;
export type ProjectConstraintStatus = (typeof PROJECT_CONSTRAINT_STATUSES)[number];

/** 存在性探针（由命令层注入，保持本模块无 I/O） */
export interface ProjectGroundingAnchorProbe {
    /** 项目相对路径（正斜杠）指向的文件是否存在 */
    fileExists(relativePath: string): boolean;
    /** 文件行号（1-based）是否在文件范围内 */
    lineExists(relativePath: string, line: number): boolean;
}

/** 知识源（只需路径与存在性） */
export interface ProjectGroundingKnowledgeSource {
    path: string;
    exists: boolean;
}

export interface ProjectGroundingOptions {
    knowledgeSources?: readonly ProjectGroundingKnowledgeSource[];
    anchorExists?: ProjectGroundingAnchorProbe;
}

export interface ProjectGroundingResult {
    status: 'pass' | 'fail' | 'skipped';
    skipReason?: string;
    diagnostics: ArtifactDiagnostic[];
}

interface ConstraintRow {
    id: string;
    sourceCell: string;
    codeCell: string;
    status: string;
    targetCell: string;
    line: number;
    sources: string[];
    codeAnchors: { path: string; line: number }[];
}

const STATUS_SET = new Set<string>(PROJECT_CONSTRAINT_STATUSES);

/** 提取指定 `##` 章节的正文行（含标题行；遇到下一个二级标题停止） */
function sliceTopLevelSection(raw: string, heading: string): { line: number; lines: string[] } | null {
    const all = raw.split('\n');
    const target = heading.replace(/^##\s+/, '').trim();
    const start = all.findIndex((line) => /^##\s+/.test(line) && line.replace(/^##\s+/, '').trim() === target);
    if (start < 0) return null;
    const lines: string[] = [];
    for (let index = start; index < all.length; index += 1) {
        const line = all[index] ?? '';
        if (index > start && /^##\s+/.test(line)) break;
        lines.push(line);
    }
    return { line: start + 1, lines };
}

/** 去掉 HTML 注释内容（保留行数，避免模板注释里的字面量 / 路径被误判） */
function stripHtmlComments(lines: readonly string[]): string[] {
    let inComment = false;
    return lines.map((line) => {
        let result = '';
        let cursor = 0;
        while (cursor < line.length) {
            if (inComment) {
                const end = line.indexOf('-->', cursor);
                if (end < 0) {
                    cursor = line.length;
                } else {
                    inComment = false;
                    cursor = end + 3;
                }
                continue;
            }
            const start = line.indexOf('<!--', cursor);
            if (start < 0) {
                result += line.slice(cursor);
                break;
            }
            result += line.slice(cursor, start);
            inComment = true;
            cursor = start + 4;
        }
        return result;
    });
}

function splitCells(line: string): string[] {
    const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(cells: readonly string[]): boolean {
    return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s/g, '')));
}

function findHeaderIndex(cells: readonly string[], matcher: (cell: string) => boolean): number {
    return cells.findIndex((cell) => matcher(cell.replace(/`/g, '').trim()));
}

/** 从单元格提取项目相对路径（支持 `path#标题`、反引号、多个用分隔符并列） */
export function extractMarkdownPaths(cell: string): string[] {
    const matches = cell.match(/[^\s`|,;，；、()]+\.md/g) ?? [];
    return [...new Set(matches.map((item) => item.replaceAll('\\', '/').replace(/^\.\//, '')))];
}

/** 从单元格提取 `path:line` 代码锚点 */
export function extractCodeAnchors(cell: string): { path: string; line: number }[] {
    const result: { path: string; line: number }[] = [];
    const regex = /([^\s`|,;，；、()]+?):(\d+)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(cell)) !== null) {
        const rawPath = match[1] ?? '';
        if (rawPath.length === 0) continue;
        result.push({ path: rawPath.replaceAll('\\', '/').replace(/^\.\//, ''), line: Number(match[2]) });
    }
    return result;
}

function parseConstraintTable(section: { line: number; lines: string[] }): {
    rows: ConstraintRow[];
    hasHeader: boolean;
    hasNoRelevant: boolean;
    reviewedCount: number;
    reviewedLine: number | null;
} {
    let headerMap: { id: number; source: number; code: number; status: number; target: number } | null = null;
    let sawHeader = false;
    const rows: ConstraintRow[] = [];
    let hasNoRelevant = false;
    let inReviewed = false;
    let reviewedCount = 0;
    let reviewedLine: number | null = null;
    const cleanedLines = stripHtmlComments(section.lines);

    for (let offset = 0; offset < cleanedLines.length; offset += 1) {
        const rawLine = cleanedLines[offset] ?? '';
        const lineNumber = section.line + offset;
        if (/^###\s+/.test(rawLine)) {
            inReviewed = rawLine.replace(/^###\s+/, '').trim() === '已核对未采用';
            if (inReviewed && reviewedLine === null) reviewedLine = lineNumber;
            continue;
        }
        if (rawLine.includes(NO_RELEVANT_CONSTRAINTS_LITERAL)) hasNoRelevant = true;

        if (inReviewed) {
            if (/^\s*-\s+\S/.test(rawLine)) {
                reviewedCount += 1;
            } else if (rawLine.trim().startsWith('|') && !isTableSeparator(splitCells(rawLine))) {
                const cells = splitCells(rawLine);
                // 表头不算已核对条目；数据行须含路径特征
                if (cells.some((cell) => /\.md|[/\\]/.test(cell))) reviewedCount += 1;
            }
            continue;
        }

        if (!rawLine.trim().startsWith('|')) {
            headerMap = null;
            continue;
        }
        const cells = splitCells(rawLine);
        if (cells.every((cell) => !cell.trim().length) || isTableSeparator(cells)) continue;
        if (headerMap === null) {
            const id = findHeaderIndex(cells, (cell) => /^id$/i.test(cell) || /^编号$/.test(cell));
            const source = findHeaderIndex(cells, (cell) => cell.includes('来源'));
            const code = findHeaderIndex(cells, (cell) => cell.includes('代码'));
            const status = findHeaderIndex(cells, (cell) => cell.includes('状态'));
            const target = findHeaderIndex(cells, (cell) => cell.includes('落点'));
            if (id >= 0 && source >= 0 && code >= 0 && status >= 0 && target >= 0) {
                headerMap = { id, source, code, status, target };
                sawHeader = true;
                continue;
            }
        }
        if (headerMap === null) continue;
        const id = (cells[headerMap.id] ?? '').replace(/`/g, '').trim();
        if (!/^C\d+$/.test(id)) continue;
        const sourceCell = cells[headerMap.source] ?? '';
        const codeCell = cells[headerMap.code] ?? '';
        rows.push({
            id,
            sourceCell,
            codeCell,
            status: (cells[headerMap.status] ?? '').replace(/`/g, '').trim(),
            targetCell: cells[headerMap.target] ?? '',
            line: lineNumber,
            sources: extractMarkdownPaths(sourceCell),
            codeAnchors: extractCodeAnchors(codeCell),
        });
    }

    return { rows, hasHeader: sawHeader, hasNoRelevant, reviewedCount, reviewedLine };
}

function pushDiagnostic(
    diagnostics: ArtifactDiagnostic[],
    filePath: string,
    line: number,
    code: string,
    message: string,
): void {
    diagnostics.push({ severity: 'error', code, message, filePath, line });
}

/** 去掉 HTML 注释后的 Markdown（保留行号；注释中的标题 / 表格行不得参与判定） */
function cleanMarkdownComments(raw: string): string {
    return stripHtmlComments(raw.split('\n')).join('\n');
}

/** 收集 design 中声明的 DD / D 决策 id 与「项目约束落实」章节 */
function collectDesignDecisions(design: ParsedDesign): Set<string> {
    const ids = new Set<string>();
    for (const decision of design.decisions) {
        if (decision.id !== undefined) ids.add(decision.id);
    }
    const regex = /^###\s+((?:DD|D)\d+)(?=[:：\s]|$)/gm;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(cleanMarkdownComments(design.rawContent))) !== null) {
        if (match[1] !== undefined) ids.add(match[1]);
    }
    return ids;
}

/** 解析 design 的约束落实章节：C id → 该行出现的 DD id 列表 */
function parseDesignGroundingRows(raw: string): Map<string, { ddIds: string[]; line: number }> {
    const result = new Map<string, { ddIds: string[]; line: number }>();
    const section = sliceTopLevelSection(cleanMarkdownComments(raw), PROJECT_GROUNDING_DESIGN_HEADING);
    if (section === null) return result;
    for (let offset = 0; offset < section.lines.length; offset += 1) {
        const line = section.lines[offset] ?? '';
        if (!line.trim().startsWith('|')) continue;
        const cells = splitCells(line);
        if (cells.length === 0 || isTableSeparator(cells)) continue;
        const idCell = cells.map((cell) => cell.replace(/`/g, '').trim()).find((cell) => /^C\d+$/.test(cell));
        if (idCell === undefined) continue;
        const ddIds = [...line.matchAll(/\b((?:DD|D)\d+)\b/g)].map((match) => match[1] ?? '').filter((id) => id.length > 0);
        result.set(idCell, { ddIds, line: section.line + offset });
    }
    return result;
}

/**
 * 校验项目现实承接（纯函数）。
 *
 * 规则：
 *  - 无任何存在的知识源 → skipped（不阻断未初始化项目）；
 *  - proposal 缺失 / 无 raw → skipped；
 *  - 存在知识源时，proposal 必须有 `## 项目约束`，且每个存在的源在章节中被提及；
 *  - 每条约束必须有合法状态、来源路径存在、代码锚点存在、落点任务存在；
 *  - 带代码锚点或 `待建立` 的约束要求 design 存在并含 `## 项目约束落实` 且映射 DD<n>。
 */
export function validateProjectGrounding(
    change: ParsedChange,
    options: ProjectGroundingOptions = {},
): ProjectGroundingResult {
    const diagnostics: ArtifactDiagnostic[] = [];
    const sources = (options.knowledgeSources ?? []).filter((source) => source.exists);
    if (sources.length === 0) {
        return { status: 'skipped', skipReason: '项目无已存在的知识源（README / CLAUDE / AGENTS / docs/project / 项目技能）', diagnostics };
    }
    const proposal: ParsedProposal | undefined = change.proposal;
    if (proposal === undefined) {
        return { status: 'skipped', skipReason: 'proposal 尚未创建', diagnostics };
    }
    const proposalPath = proposal.filePath;
    const section = sliceTopLevelSection(cleanMarkdownComments(proposal.rawContent), PROJECT_CONSTRAINTS_HEADING);
    if (section === null) {
        pushDiagnostic(
            diagnostics,
            proposalPath,
            1,
            'missing-project-constraints',
            `proposal 缺少 ${PROJECT_CONSTRAINTS_HEADING} 章节：须逐项声明知识源对应的约束并给出代码证据与任务落点`,
        );
        return { status: 'fail', diagnostics };
    }

    const parsed = parseConstraintTable(section);
    if (!parsed.hasHeader && !parsed.hasNoRelevant) {
        pushDiagnostic(
            diagnostics,
            proposalPath,
            section.line,
            'invalid-project-constraints-table',
            `${PROJECT_CONSTRAINTS_HEADING} 缺少约束表（列：id / 约束 / 类别 / 文档来源 / 代码证据 / 状态 / 落点）或固定字面量「${NO_RELEVANT_CONSTRAINTS_LITERAL}」`,
        );
    }
    if (parsed.rows.length === 0 && !parsed.hasNoRelevant) {
        pushDiagnostic(
            diagnostics,
            proposalPath,
            section.line,
            'missing-constraint-content',
            `${PROJECT_CONSTRAINTS_HEADING} 没有约束行时须写固定字面量「${NO_RELEVANT_CONSTRAINTS_LITERAL}」`,
        );
    }
    if (parsed.rows.length === 0 && parsed.hasNoRelevant && parsed.reviewedCount === 0) {
        pushDiagnostic(
            diagnostics,
            proposalPath,
            section.line,
            'missing-reviewed-sources',
            `声明「${NO_RELEVANT_CONSTRAINTS_LITERAL}」时必须在 ${PROJECT_REVIEWED_SUBHEADING} 中逐项列出已核对的知识源与理由`,
        );
    }

    const sectionText = stripHtmlComments(section.lines).join('\n');
    for (const source of sources) {
        if (!mentionsPath(sectionText, source.path)) {
            pushDiagnostic(
                diagnostics,
                proposalPath,
                section.line,
                'undeclared-knowledge-source',
                `知识源未在 ${PROJECT_CONSTRAINTS_HEADING} 中声明：${source.path}（列入约束行或在 ${PROJECT_REVIEWED_SUBHEADING} 写不采用理由）`,
            );
        }
    }

    const taskIds = new Set((change.tasks?.tasks ?? []).map((task) => task.id));
    const design = change.design;
    const designDecisions = design === undefined ? new Set<string>() : collectDesignDecisions(design);
    const designRows = design === undefined ? new Map<string, { ddIds: string[]; line: number }>() : parseDesignGroundingRows(design.rawContent);

    let requiresDesign = false;
    const seenIds = new Set<string>();
    for (const row of parsed.rows) {
        if (seenIds.has(row.id)) {
            pushDiagnostic(diagnostics, proposalPath, row.line, 'duplicate-constraint-id', `约束 id 重复：${row.id}`);
        }
        seenIds.add(row.id);

        if (!STATUS_SET.has(row.status)) {
            pushDiagnostic(
                diagnostics,
                proposalPath,
                row.line,
                'invalid-constraint-status',
                `约束 ${row.id} 状态非法：「${row.status}」（允许：${PROJECT_CONSTRAINT_STATUSES.join(' / ')}）`,
            );
        }
        if (row.sources.length === 0) {
            pushDiagnostic(
                diagnostics,
                proposalPath,
                row.line,
                'missing-constraint-source',
                `约束 ${row.id} 缺少文档来源（格式：path#标题）`,
            );
        } else if (options.anchorExists !== undefined) {
            for (const sourcePath of row.sources) {
                if (!options.anchorExists.fileExists(sourcePath)) {
                    pushDiagnostic(
                        diagnostics,
                        proposalPath,
                        row.line,
                        'missing-constraint-source-file',
                        `约束 ${row.id} 的来源文件不存在：${sourcePath}`,
                    );
                }
            }
        }

        if (row.status === '已落实' || row.status === '代码优先') {
            if (row.codeAnchors.length === 0) {
                pushDiagnostic(
                    diagnostics,
                    proposalPath,
                    row.line,
                    'missing-code-anchor',
                    `约束 ${row.id} 状态为「${row.status}」但缺少代码证据（path:line）`,
                );
            } else if (options.anchorExists !== undefined) {
                for (const anchor of row.codeAnchors) {
                    if (!options.anchorExists.lineExists(anchor.path, anchor.line)) {
                        pushDiagnostic(
                            diagnostics,
                            proposalPath,
                            row.line,
                            'invalid-code-anchor',
                            `约束 ${row.id} 的代码证据不存在：${anchor.path}:${anchor.line}`,
                        );
                    }
                }
            }
        }

        if (row.status !== '不适用') {
            const mapped = [...taskIds].some((taskId) => new RegExp(`(^|[^0-9.])${escapeRegExp(taskId)}([^0-9.]|$)`).test(row.targetCell));
            if (!mapped) {
                pushDiagnostic(
                    diagnostics,
                    proposalPath,
                    row.line,
                    'missing-constraint-task',
                    `约束 ${row.id} 的落点未映射到 tasks.md 中存在的任务 id（落点：${row.targetCell || '空'}）`,
                );
            }
        }

        if (row.status !== '不适用' && (row.codeAnchors.length > 0 || row.status === '待建立')) {
            requiresDesign = true;
        }
    }

    if (requiresDesign) {
        if (design === undefined) {
            pushDiagnostic(
                diagnostics,
                proposalPath,
                section.line,
                'missing-grounding-design',
                '存在带代码证据或「待建立」的项目约束，必须产出 design.md 承接实现设计',
            );
        } else {
            if (!sliceTopLevelSection(design.rawContent, PROJECT_GROUNDING_DESIGN_HEADING)) {
                pushDiagnostic(
                    diagnostics,
                    design.filePath,
                    1,
                    'missing-design-grounding-section',
                    `design 缺少 ${PROJECT_GROUNDING_DESIGN_HEADING} 章节`,
                );
            } else if (!sliceTopLevelSection(design.rawContent, PROJECT_DESIGN_DETAILS_HEADING)) {
                pushDiagnostic(
                    diagnostics,
                    design.filePath,
                    1,
                    'missing-design-details-section',
                    `design 缺少 ${PROJECT_DESIGN_DETAILS_HEADING} 章节（按功能点 / 流程图节点给出实现细节）`,
                );
            } else {
                for (const row of parsed.rows) {
                    if (row.status === '不适用') continue;
                    if (!(row.codeAnchors.length > 0 || row.status === '待建立')) continue;
                    const mapped = designRows.get(row.id);
                    if (mapped === undefined) {
                        pushDiagnostic(
                            diagnostics,
                            design.filePath,
                            1,
                            'missing-design-constraint-row',
                            `design 的 ${PROJECT_GROUNDING_DESIGN_HEADING} 缺少约束 ${row.id} 的落实行`,
                        );
                        continue;
                    }
                    if (mapped.ddIds.length === 0) {
                        pushDiagnostic(
                            diagnostics,
                            design.filePath,
                            mapped.line,
                            'missing-design-decision',
                            `约束 ${row.id} 在 design 中未映射到设计决策 DD<n>（或兼容的 D<n>）`,
                        );
                    } else {
                        for (const ddId of mapped.ddIds) {
                            if (!designDecisions.has(ddId)) {
                                pushDiagnostic(
                                    diagnostics,
                                    design.filePath,
                                    mapped.line,
                                    'unknown-design-decision',
                                    `约束 ${row.id} 引用的设计决策不存在：${ddId}`,
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    return { status: diagnostics.some((item) => item.severity === 'error') ? 'fail' : 'pass', diagnostics };
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 路径级提及判定：避免 README.md 被 docs/project/README.md 的子串误命中 */
function mentionsPath(text: string, relativePath: string): boolean {
    const escaped = escapeRegExp(relativePath);
    return new RegExp(`(?<![A-Za-z0-9_./\\\\-])${escaped}(?![A-Za-z0-9_./\\\\-])`).test(text);
}
