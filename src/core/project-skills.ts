/**
 * 项目技能（`.iagent/skills/<name>.md`）载体：路径解析、frontmatter 读取与完整性校验。
 *
 * 定位：项目技能不是宿主注册技能，而是由技能正文 `Read` 加载的 Markdown 规范；
 * 默认落 `.iagent/skills/`，缺失时按生效工具顺序回退宿主技能目录同名 skill。
 * 本模块是蒸馏期自检与 `iagent skills --json` 校验的**共享常量单一源**。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { selectSkillEntries } from './rule-selection.js';
import { AI_TOOLS } from './config.js';
import {
    focusPointsOfDimension,
    readCoverage,
    reconcileCoverage,
    reviewCoverage,
    SKILL_DIMENSIONS,
    writeCoverage,
    type CoverageReview,
    type SkillCoverage,
} from './skill-coverage.js';
import { SCAN_BASELINE_PATH, parseScanBaseline } from './project-scan.js';
import type { ProjectType, ProjectTypeConfidence } from './project-type.js';
import {
    SKILLS_DIR_NAME,
    readProjectConfig,
    resolveActiveTools,
    type ProjectSkillGroup,
    type ProjectSkillRole,
} from './project-config.js';

/** 技能阶段归属 */
export type ProjectSkillPhases = 'design' | 'implement' | 'both';

/** 技能角色范围 */
export type ProjectSkillScope = 'frontend' | 'backend' | 'both';

/**
 * 技能维度（8 个维度 id 的可选标注；无该字段的存量技能为 null）。
 *
 * 维度定义与取值集合的单一源在 `skill-coverage.ts`；此处只做解析与类型收窄，
 * MUST NOT 另立第二份维度清单。
 */
export type ProjectSkillDimension =
    | 'domain'
    | 'architecture'
    | 'data-contracts'
    | 'frontend'
    | 'service'
    | 'integration'
    | 'testing'
    | 'build-release';

/** 完整性校验必需章节（与蒸馏自检共享） */
export const REQUIRED_SKILL_SECTIONS = [
    '## 框架与版本',
    '## 目录与分层',
    '## 设计规范',
    '## 实现规范',
    '## 约定与禁止项',
    '## 证据索引',
    '## 不适用项',
] as const;

/**
 * 维度技能追加的必需章节（仅当 frontmatter 声明了 `dimension` 时校验）。
 *
 * 存量侧别技能（无 `dimension`）不要求该章节，保持向后兼容。
 */
export const DIMENSION_REQUIRED_SECTION = '## 维度关注点';

/** 占位符模式（与蒸馏自检共享） */
export const SKILL_PLACEHOLDER_PATTERN = /\[待补充\]|\bTODO\b|\bTBD\b|<[^>\n]{1,40}>/;

/** 规则行证据锚点模式（`文件:行`、`类.方法` 不强制，docs 章节亦可） */
const EVIDENCE_PATTERN = /证据[:：]|`[^`\n]+:\d+`|[\w./-]+\.\w+:\d+|docs\/project\//;

/** 维度取值集合（单一源：`skill-coverage.ts` 的 8 维度定义） */
const SKILL_DIMENSION_VALUES: readonly string[] = SKILL_DIMENSIONS;

/** 完整性校验结果 */
export interface SkillValidation {
    status: 'ok' | 'incomplete';
    missingSections: string[];
    emptySections: string[];
    placeholders: string[];
    ruleLinesWithoutEvidence: number;
    nameMismatch: boolean;
    /** 单文件行数（维度技能按 C6 判 ≤300 行；非维度技能不改判定） */
    lines: number;
    /** 维度 `focusPoints` 中未在 `## 维度关注点` 覆盖的条数（仅维度技能统计） */
    uncoveredFocusPoints: string[];
}

/** 单个项目技能条目 */
export interface ProjectSkillEntry {
    role: ProjectSkillRole;
    name: string;
    /** 项目相对路径（正斜杠）；未命中为 null */
    path: string | null;
    exists: boolean;
    bytes: number;
    lines: number;
    /** sha256 前 12 位；不存在为 null */
    sha256: string | null;
    phases: ProjectSkillPhases | null;
    scope: ProjectSkillScope | null;
    /** 维度标注（frontmatter 可选字段 `dimension`；无或非法为 null） */
    dimension: ProjectSkillDimension | null;
    frameworks: string[];
    source: 'distilled' | 'user' | null;
    /** 不存在时为 null */
    validation: SkillValidation | null;
}

/** 技能分组输出 */
export interface ProjectSkillGroupOutput {
    role: ProjectSkillRole;
    entries: ProjectSkillEntry[];
}

/** `iagent skills` 输出 */
export interface ProjectSkillsOutput {
    groups: ProjectSkillGroupOutput[];
    /**
     * 覆盖复核结果（维度化能力的确定性产物）。
     *
     * 增量字段：既有消费方只读 `groups` 时不受影响；`--dimension` 筛选态下同样输出。
     */
    coverage?: CoverageReview;
}

/** frontmatter 解析结果 */
export interface SkillFrontmatter {
    name: string | null;
    phases: ProjectSkillPhases | null;
    scope: ProjectSkillScope | null;
    dimension: ProjectSkillDimension | null;
    frameworks: string[];
    source: 'distilled' | 'user' | null;
}

/** 把路径归一化为项目相对 posix 路径 */
function toPosix(value: string): string {
    return value.replaceAll('\\', '/');
}

/** 读取文件内容（不存在返回 null） */
function readIfExists(absolutePath: string): string | null {
    if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
        return null;
    }
    return fs.readFileSync(absolutePath, 'utf8');
}

/** 解析简单 YAML frontmatter（只读取项目技能约定字段） */
export function parseSkillFrontmatter(content: string): SkillFrontmatter {
    const result: SkillFrontmatter = {
        name: null,
        phases: null,
        scope: null,
        dimension: null,
        frameworks: [],
        source: null,
    };
    const lines = content.split(/\r?\n/);
    if (lines[0]?.trim() !== '---') {
        return result;
    }
    let end = -1;
    for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === '---') {
            end = i;
            break;
        }
    }
    if (end === -1) {
        return result;
    }
    for (const line of lines.slice(1, end)) {
        const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line.trim());
        if (!match) {
            continue;
        }
        const key = match[1].toLowerCase();
        const rawValue = match[2].trim().replace(/^["']|["']$/g, '');
        if (key === 'name') {
            result.name = rawValue;
        } else if (key === 'phases') {
            result.phases =
                rawValue === 'design' || rawValue === 'implement' || rawValue === 'both'
                    ? rawValue
                    : null;
        } else if (key === 'scope') {
            result.scope =
                rawValue === 'frontend' || rawValue === 'backend' || rawValue === 'both'
                    ? rawValue
                    : null;
        } else if (key === 'dimension') {
            // 非法取值降级为 null（不视为整份技能无效）；由调用方按 WARN 口径呈现
            result.dimension = SKILL_DIMENSION_VALUES.includes(rawValue)
                ? (rawValue as ProjectSkillDimension)
                : null;
        } else if (key === 'frameworks') {
            const inner = rawValue.replace(/^\[|\]$/g, '');
            result.frameworks = inner
                .split(',')
                .map((item) => item.trim().replace(/^["']|["']$/g, ''))
                .filter((item) => item.length > 0);
        } else if (key === 'source') {
            result.source = rawValue === 'distilled' || rawValue === 'user' ? rawValue : null;
        }
    }
    return result;
}

/**
 * 解析项目技能路径：`.iagent/skills/<name>.md` 优先，未命中时按生效工具顺序回退
 * `<tool.skillsDir>/skills/<name>/SKILL.md`。
 */
export function resolveProjectSkillPath(
    projectRoot: string,
    name: string,
    tools: readonly { skillsDir: string }[]
): string | null {
    const candidates: string[] = [path.join(projectRoot, SKILLS_DIR_NAME, `${name}.md`)];
    for (const tool of tools) {
        candidates.push(path.join(projectRoot, tool.skillsDir, 'skills', name, 'SKILL.md'));
    }
    for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return candidate;
        }
    }
    return null;
}

/** 按行拆分 Markdown 二级章节（不含 `## ` 前缀） */
function splitSections(content: string): Map<string, string[]> {
    const sections = new Map<string, string[]>();
    let current = '';
    for (const line of content.split(/\r?\n/)) {
        const match = /^##\s+(.+?)\s*$/.exec(line);
        if (match) {
            current = `## ${match[1]}`;
            if (!sections.has(current)) {
                sections.set(current, []);
            }
            continue;
        }
        if (current.length > 0) {
            sections.get(current)?.push(line);
        }
    }
    return sections;
}

/** 章节正文是否为空（仅空行 / 注释） */
function isBlankBody(lines: readonly string[]): boolean {
    return lines.every((line) => line.trim().length === 0 || line.trim().startsWith('<!--'));
}

/** 必需章节（按 phases 计算；声明 dimension 时追加维度关注点章节） */
export function requiredSectionsForPhases(
    phases: ProjectSkillPhases | null,
    dimension?: ProjectSkillDimension | null,
): string[] {
    const base: string[] = phases === 'design'
        ? REQUIRED_SKILL_SECTIONS.filter((section) => section !== '## 实现规范')
        : phases === 'implement'
          ? REQUIRED_SKILL_SECTIONS.filter((section) => section !== '## 设计规范')
          : [...REQUIRED_SKILL_SECTIONS];
    // 维度技能（frontmatter 声明 dimension）额外要求 `## 维度关注点`；
    // 存量侧别技能无该字段，MUST NOT 因缺该章节被判不完整
    if (dimension !== undefined && dimension !== null) {
        base.push(DIMENSION_REQUIRED_SECTION);
    }
    return base;
}

/** 维度技能单文件行数上限（C6：超限须下沉或拆分） */
export const DIMENSION_MAX_LINES = 300;

/**
 * 关注点的核对关键词：取条目标题段（`（` / `(` / `：` / `:` 之前）的第一段。
 *
 * 例：
 * - `测试框架与运行命令（框架 / 版本 / 收集路径）` → `测试框架与运行命令`
 * - `删除测试结论：只写「删除后复杂度回升」的模块，禁止目录树罗列` → `删除测试结论`
 *
 * 只取标题段而非整句，是因为技能正文通常以小节标题复述关注点，
 * 要求整句逐字出现会把「已正确回答但措辞不同」误判为未覆盖。
 */
function focusPointKey(point: string): string {
    const separator = point.search(/[（(：:]/);
    return (separator > 0 ? point.slice(0, separator) : point).trim();
}

/** 校验一份项目技能文档 */
export function validateProjectSkill(
    name: string,
    content: string,
    frontmatter: SkillFrontmatter
): SkillValidation {
    const sections = splitSections(content);
    const required = requiredSectionsForPhases(frontmatter.phases, frontmatter.dimension);
    const notApplicableBody = (sections.get('## 不适用项') ?? []).join('\n');
    const missingSections = required.filter((section) => {
        if (sections.has(section)) {
            return false;
        }
        // 缺失章节在「不适用项」给出依据时视为已声明
        return !notApplicableBody.includes(section.replace(/^##\s+/, ''));
    });
    const emptySections = required.filter((section) => {
        const body = sections.get(section);
        return body !== undefined && isBlankBody(body);
    });
    const placeholders: string[] = [];
    for (const line of content.split(/\r?\n/)) {
        const match = SKILL_PLACEHOLDER_PATTERN.exec(line);
        if (match) {
            placeholders.push(match[0]);
        }
    }
    let ruleLinesWithoutEvidence = 0;
    for (const section of ['## 目录与分层', '## 设计规范', '## 实现规范', '## 约定与禁止项']) {
        for (const line of sections.get(section) ?? []) {
            if (!/^\s*-\s+\S/.test(line)) {
                continue;
            }
            if (!EVIDENCE_PATTERN.test(line)) {
                ruleLinesWithoutEvidence += 1;
            }
        }
    }
    // 维度关注点逐条回答（Scenario: 关注点逐条回答）：无证据的关注点须在「不适用项」给依据
    const focusPoints = focusPointsOfDimension(frontmatter.dimension);
    const focusBody = (sections.get(DIMENSION_REQUIRED_SECTION) ?? []).join('\n');
    const uncoveredFocusPoints = focusPoints.filter((point) => {
        const key = focusPointKey(point);
        if (key.length === 0) return false;
        return !focusBody.includes(key) && !notApplicableBody.includes(key);
    });
    // 行数（C6 / Scenario: 单文件超 300 行被判不通过）
    const lineCount = content.split(/\r?\n/).length;
    const overLong = frontmatter.dimension !== null && lineCount > DIMENSION_MAX_LINES;
    const nameMismatch = frontmatter.name !== name;
    const status =
        missingSections.length === 0 &&
        emptySections.length === 0 &&
        placeholders.length === 0 &&
        ruleLinesWithoutEvidence === 0 &&
        uncoveredFocusPoints.length === 0 &&
        !overLong &&
        !nameMismatch
            ? 'ok'
            : 'incomplete';
    return {
        status,
        missingSections,
        emptySections,
        placeholders,
        ruleLinesWithoutEvidence,
        nameMismatch,
        lines: lineCount,
        uncoveredFocusPoints,
    };
}

/** 构造单个技能条目 */
function describeSkill(
    projectRoot: string,
    role: ProjectSkillRole,
    name: string,
    tools: readonly { skillsDir: string }[]
): ProjectSkillEntry {
    const absolutePath = resolveProjectSkillPath(projectRoot, name, tools);
    if (absolutePath === null) {
        return {
            role,
            name,
            path: null,
            exists: false,
            bytes: 0,
            lines: 0,
            sha256: null,
            phases: null,
            scope: null,
            dimension: null,
            frameworks: [],
            source: null,
            validation: null,
        };
    }
    const content = readIfExists(absolutePath) ?? '';
    const frontmatter = parseSkillFrontmatter(content);
    return {
        role,
        name,
        path: toPosix(path.relative(projectRoot, absolutePath)),
        exists: true,
        bytes: Buffer.byteLength(content, 'utf8'),
        lines: content.split('\n').length,
        sha256: createHash('sha256').update(content, 'utf8').digest('hex').slice(0, 12),
        phases: frontmatter.phases,
        scope: frontmatter.scope,
        dimension: frontmatter.dimension,
        frameworks: frontmatter.frameworks,
        source: frontmatter.source,
        validation: validateProjectSkill(name, content, frontmatter),
    };
}

/** 枚举全部技能条目（含空组；`collectProjectSkills` 与覆盖重建共用） */
function collectAllEntries(
    projectRoot: string,
    activeTools?: readonly { skillsDir: string }[],
): { groups: ProjectSkillGroupOutput[]; entries: ProjectSkillEntry[] } {
    const config = readProjectConfig(projectRoot);
    const tools = activeTools ?? resolveActiveTools(undefined, config?.tools, AI_TOOLS);
    const groups: ProjectSkillGroupOutput[] = [];
    for (const group of config?.skills ?? []) {
        groups.push({ role: group.role, entries: group.entries.map((name) => describeSkill(projectRoot, group.role, name, tools)) });
    }
    return { groups, entries: groups.flatMap((group) => group.entries) };
}

/** 覆盖清单重建结果（`--sync-coverage` 的返回值） */
export interface CoverageRebuildResult {
    /** 对账后的清单（已按固定顺序规范化） */
    coverage: SkillCoverage;
    /** 落盘失败 / 降级提示（非阻断；成功且无提示为 null） */
    warn: string | null;
}

/**
 * 由**扫描基线 + 技能枚举 + 既有清单**确定性对账覆盖清单并落盘。
 *
 * 这是覆盖清单在生产路径上的确定性实现：`iagent skills --json --sync-coverage` 调用它，
 * 使 `.iagent/skill-coverage.json` 的 `generated` 状态有代码保证（而非只靠蒸馏技能正文的
 * AI 约定）。语义边界见 `reconcileCoverage`：`generated` 以磁盘为准，证据类状态只继承。
 *
 * 基线缺失 / 不可解析 → 项目类型降级 `unknown` 并记 warn（不阻断）；落盘失败同样只回 warn。
 *
 * @param projectRoot - 项目根目录
 */
export function rebuildCoverage(projectRoot: string): CoverageRebuildResult {
    const { entries } = collectAllEntries(projectRoot);
    const warned: string[] = [];
    const previous = readCoverage(projectRoot);
    let fromBaseline: { projectType: ProjectType; confidence: ProjectTypeConfidence } | null = null;
    try {
        const baselinePath = path.join(projectRoot, SCAN_BASELINE_PATH);
        if (fs.existsSync(baselinePath) && fs.statSync(baselinePath).isFile()) {
            const report = parseScanBaseline(fs.readFileSync(baselinePath, 'utf8'));
            if (report.projectType !== null) {
                fromBaseline = {
                    projectType: report.projectType.primary,
                    confidence: report.projectType.confidence,
                };
            } else {
                warned.push('扫描基线未含项目类型判定（旧基线或 v2）：回退既有清单结论');
            }
        } else {
            warned.push('扫描基线不存在：回退既有清单结论（请先运行 iagent init 以获得确定性类型判定）');
        }
    } catch (error) {
        warned.push(`扫描基线解析失败：${error instanceof Error ? error.message : String(error)}`);
    }
    // 项目类型来源优先级：基线判定 > 既有清单 > unknown。
    // MUST NOT 用基线的 unknown / 缺失去覆盖清单里已有的确定性类型判定
    // （旧 v2 基线无 projectType，直接写 unknown 会把 web-fullstack 降级，复核结论随之失真）。
    let projectType: ProjectType | null = null;
    let confidence: ProjectTypeConfidence | null = null;
    if (fromBaseline !== null && fromBaseline.projectType !== 'unknown') {
        projectType = fromBaseline.projectType;
        confidence = fromBaseline.confidence;
    } else if (previous !== null && previous.projectType !== 'unknown') {
        projectType = previous.projectType;
        confidence = previous.confidence;
        if (fromBaseline !== null) {
            warned.push('基线判定为 unknown，沿用既有清单的项目类型（MUST NOT 用 unknown 覆盖已知类型）');
        }
    } else if (fromBaseline !== null) {
        projectType = fromBaseline.projectType;
        confidence = fromBaseline.confidence;
    }
    const skillLikes = entries.map((entry) => ({
        name: entry.name,
        path: entry.path,
        exists: entry.exists,
        dimension: entry.dimension,
    }));
    const coverage = reconcileCoverage(projectType, confidence, skillLikes, previous);
    const warn = writeCoverage(projectRoot, coverage);
    if (warn !== null) {
        warned.push(warn);
    }
    return { coverage, warn: warned.length > 0 ? warned.join('；') : null };
}

/** 枚举项目技能（只读）。 */
export function collectProjectSkills(
    projectRoot: string,
    activeTools?: readonly { skillsDir: string }[],
    filter: ProjectSkillFilter = {},
): ProjectSkillsOutput {
    const config = readProjectConfig(projectRoot);
    const tools = activeTools ?? resolveActiveTools(undefined, config?.tools, AI_TOOLS);
    const groups: ProjectSkillGroupOutput[] = [];
    for (const group of config?.skills ?? []) {
        const entries = group.entries.map((name) => describeSkill(projectRoot, group.role, name, tools));
        // 无筛选时 MUST 保持改造前的分组形状（含空组），避免破坏既有输出契约
        if (filter.phase === undefined && filter.scope === undefined && filter.dimension === undefined) {
            groups.push({ role: group.role, entries });
            continue;
        }
        const filtered = applySkillFilter(entries, filter);
        // 筛选态下为空的组不输出（避免空壳组）
        if (filtered.length > 0) {
            groups.push({ role: group.role, entries: filtered });
        }
    }
    // 覆盖复核（无筛选时才计算：筛选态是「看某些维度」的子集视图，不是整体覆盖判定）
    if (filter.phase === undefined && filter.scope === undefined && filter.dimension === undefined) {
        const allEntries = groups.flatMap((group) => group.entries);
        return {
            groups,
            coverage: reviewCoverage(
                readCoverage(projectRoot),
                allEntries.map((entry) => ({
                    name: entry.name,
                    path: entry.path,
                    exists: entry.exists,
                    dimension: entry.dimension,
                })),
            ),
        };
    }
    return { groups };
}

/** 技能筛选选项（`iagent skills --phase / --scope / --dimension`） */
export interface ProjectSkillFilter {
    /** 阶段：design 匹配 {design, both}；implement 匹配 {implement, both} */
    phase?: 'design' | 'implement';
    /** 范围：backend / frontend；不传时不做范围排除 */
    scope?: 'backend' | 'frontend';
    /** 维度：只保留该维度技能（`dimension` 为空/NULL 的存量技能不排除） */
    dimension?: ProjectSkillDimension;
}

/**
 * 对条目应用阶段 / 范围筛选。
 *
 * 筛选语义委托 `rule-selection.ts` 的 `selectSkillEntries`（单一实现），
 * 本函数只负责把 `ProjectSkillEntry` 适配为其所需的最小形状。
 */
function applySkillFilter(
    entries: readonly ProjectSkillEntry[],
    filter: ProjectSkillFilter,
): ProjectSkillEntry[] {
    if (filter.phase === undefined && filter.scope === undefined && filter.dimension === undefined) {
        return [...entries];
    }
    const selected = new Set(
        selectSkillEntries(
            entries.map((entry) => ({
                name: entry.name,
                path: entry.path ?? '',
                exists: entry.exists,
                phases: entry.phases,
                scope: entry.scope,
                dimension: entry.dimension,
            })),
            {
                phase: filter.phase,
                scope: filter.scope ?? null,
                dimension: filter.dimension ?? null,
            },
        ).map((item) => item.name),
    );
    return entries.filter((entry) => selected.has(entry.name));
}

/** 渲染人类可读文本。 */
export function renderSkillsText(output: ProjectSkillsOutput): string {
    const lines = ['项目技能：'];
    const entries = output.groups.flatMap((group) => group.entries);
    if (entries.length === 0) {
        lines.push('  （无技能配置）');
    } else {
        for (const entry of entries) {
            if (!entry.exists) {
                lines.push(`  - [${entry.role}] ${entry.name}（不存在）`);
                continue;
            }
            const validation = entry.validation;
            const status =
                validation === null
                    ? '未校验'
                    : validation.status === 'ok'
                      ? '完整'
                      : `不完整（缺章节 ${validation.missingSections.length} / 占位 ${validation.placeholders.length} / 无证据规则 ${validation.ruleLinesWithoutEvidence}${validation.uncoveredFocusPoints.length > 0 ? ` / 未覆盖关注点 ${validation.uncoveredFocusPoints.length}` : ''}${validation.lines > 300 && entry.dimension !== null ? ` / 超长 ${validation.lines} 行` : ''}）`;
            const dimension = entry.dimension === null ? '—' : entry.dimension;
            lines.push(
                `  - [${entry.role}] ${entry.name}（维度 ${dimension}） → ${entry.path}（${entry.bytes} 字节 / ${entry.lines} 行 / sha256:${entry.sha256} / ${status}）`
            );
        }
    }
    const coverage = output.coverage;
    if (coverage !== undefined) {
        lines.push(
            `覆盖复核：项目类型 ${coverage.projectType}｜已生成 ${coverage.expected.length}｜缺失 ${coverage.missing.length}｜不适用 ${coverage.notApplicable.length}｜存量 ${coverage.legacy.length}`
        );
        if (coverage.missing.length > 0) {
            lines.push(`  缺失维度：${coverage.missing.join(' / ')}`);
        }
        if (coverage.legacy.length > 0) {
            lines.push(`  存量（非维度）技能：${coverage.legacy.join(' / ')}`);
        }
    }
    return lines.join('\n');
}

/** 分组访问器（供蒸馏注册复用类型） */
export type { ProjectSkillGroup };
