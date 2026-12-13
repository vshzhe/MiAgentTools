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
import { BUILTIN_IGNORED_DIR_NAMES } from './scan-ignore.js';
import { SCORE_THRESHOLD, scoreSkill, type SkillDefect, type SkippedCheck } from './skill-score.js';
import type { ProjectType, ProjectTypeConfidence } from './project-type.js';
import {
    SKILLS_DIR_NAME,
    normalizeSkillEntry,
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

/**
 * 占位符模式（与蒸馏自检共享）。
 *
 * `<...>` 分支是给「示例占位」用的，必须区分**真正的尖括号占位**与**代码里的 HTML/JSX 标签**：
 * 后者是技能正文的合法内容（前端技能常以内联 JSX 说明骨架），此前一律误判为占位符
 * （knowledge-hub 的 `frontend-design.md` 有 11 处 `<div className="...">` 被误报）。
 *
 * 判据：紧跟已知 HTML 标签名 + 空白/`/`/`>` 结尾者视为代码，不算占位符。
 */
export const SKILL_PLACEHOLDER_PATTERN = /\[待补充\]|\bTODO\b|\bTBD\b|<[^>\n]{1,40}>/;

/** HTML / JSX 常见标签名（`<div ...>` / `<Component ... />` 判为代码而非占位符） */
const HTML_TAG_PATTERN =
    /^<\/?(?:html|head|body|div|span|p|a|ul|ol|li|table|thead|tbody|tr|td|th|form|input|button|select|option|textarea|label|img|h[1-6]|section|header|footer|nav|main|aside|pre|code|br|hr|svg|path|[A-Z][A-Za-z0-9]*)\b/;

/**
 * 判断一处尖括号匹配是否为代码标签（而非占位符）。
 *
 * `match` 形如 `<div className="x">`；取 `<` 后的标签名判定。
 */
function isHtmlTagPlaceholder(match: string): boolean {
    return HTML_TAG_PATTERN.test(match);
}

/** 规则行证据锚点模式（`文件:行`、`类.方法` 不强制，docs 章节亦可） */
const EVIDENCE_PATTERN = /证据[:：]|`[^`\n]+:\d+`|[\w./-]+\.\w+:\d+|docs\/project\//;

/**
 * 锚点抽取模式：反引号包裹的 `路径:行号`。
 *
 * 行号支持 `:12` / `:12-34` / `:12,34` 三种形态（与蒸馏模板的引用习惯一致）。
 * 路径至少含一个 `.` 扩展名，避免把 `Protocol:` 一类文字误当路径。
 */
const ANCHOR_PATTERN = /`([^`\s]+?\.[A-Za-z0-9]+):(\d+(?:[-,]\d+)*)`/g;

/**
 * 锚点解析时跳过的目录名（与预扫描同源，另加测试与缓存目录）。
 *
 * 复用 `BUILTIN_IGNORED_DIR_NAMES` 会导致「被忽略即无法锚定」，
 * 但 `.claude/skills/...` 这类产物确实不该被技能正文引用，故仍按同一清单剔除。
 */
const ANCHOR_SKIP_DIRS: ReadonlySet<string> = BUILTIN_IGNORED_DIR_NAMES;

/**
 * 建立项目文件索引（仅用于锚点存在性判定）。
 *
 * 懒构建：只在存在待校验锚点时才遍历，且单次枚举内复用。
 * 遍历失败（权限等）按 fail-open 处理：索引不完整只会**少报**问题，不会误报。
 */
function buildAnchorIndex(projectRoot: string): { rel: string[]; byBase: Map<string, string[]> } {
    const rel: string[] = [];
    const walk = (dir: string): void => {
        let entries: fs.Dirent[];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return;
        }
        for (const entry of entries) {
            if (entry.isDirectory()) {
                if (ANCHOR_SKIP_DIRS.has(entry.name)) {
                    continue;
                }
                walk(path.join(dir, entry.name));
            } else {
                rel.push(toPosix(path.relative(projectRoot, path.join(dir, entry.name))));
            }
        }
    };
    walk(projectRoot);
    const byBase = new Map<string, string[]>();
    for (const item of rel) {
        const base = item.slice(item.lastIndexOf('/') + 1);
        const bucket = byBase.get(base);
        if (bucket === undefined) {
            byBase.set(base, [item]);
        } else {
            bucket.push(item);
        }
    }
    return { rel, byBase };
}

/**
 * 把一个锚点路径解析为**全部**可能命中的项目相对路径。
 *
 * 三级判定（从严到宽），任一级有命中即返回该级结果：
 *   1. 项目相对路径精确匹配；
 *   2. 以 `/` 结尾的路径后缀匹配（正文常用 `services/usage.py` 这类省略前缀的写法）；
 *   3. 无 `/` 的裸文件名匹配（可能多命中，如多个 `README.md`）。
 *
 * 返回**全部**候选而非首个，是因为后续行号校验对多义锚点必须「任一候选满足即通过」：
 * 取首个会把 `README.md:300`（指根 README，521 行）误判为越界（首个候选可能是
 * `apps/codegraph/README.md`，仅 40 行）。
 */
function resolveAnchorPaths(
    anchor: string,
    index: { rel: string[]; byBase: Map<string, string[]> },
): string[] {
    if (anchor.includes('/')) {
        if (index.rel.includes(anchor)) {
            return [anchor];
        }
        const suffix = `/${anchor}`;
        const hits = index.rel.filter((item) => item.endsWith(suffix));
        if (hits.length > 0) {
            return hits;
        }
        return [];
    }
    return index.byBase.get(anchor) ?? [];
}

/** 锚点校验结果（`unresolvable` 为文件缺失，`outOfRange` 为行号越界） */
export interface AnchorAudit {
    unresolvable: string[];
    outOfRange: string[];
}

/**
 * 抽取并校验正文中的全部证据锚点。
 *
 * 行号越界判定只看「锚点最大行号 > 文件总行数」，不判断语义指向，
 * 因此正常行号漂移不会被误报。
 */
export function auditAnchors(content: string, projectRoot: string): AnchorAudit {
    const anchors: { path: string; spec: string }[] = [];
    ANCHOR_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = ANCHOR_PATTERN.exec(content)) !== null) {
        anchors.push({ path: match[1], spec: match[2] });
    }
    if (anchors.length === 0) {
        return { unresolvable: [], outOfRange: [] };
    }
    const index = buildAnchorIndex(projectRoot);
    const lineCounts = new Map<string, number>();
    const countLines = (rel: string): number => {
        const cached = lineCounts.get(rel);
        if (cached !== undefined) {
            return cached;
        }
        let total = 0;
        try {
            total = fs.readFileSync(path.join(projectRoot, rel), 'utf8').split(/\r?\n/).length;
        } catch {
            total = 0;
        }
        lineCounts.set(rel, total);
        return total;
    };
    const unresolvable: string[] = [];
    const outOfRange: string[] = [];
    const seen = new Set<string>();
    for (const anchor of anchors) {
        const key = `${anchor.path}:${anchor.spec}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        const candidates = resolveAnchorPaths(anchor.path, index);
        if (candidates.length === 0) {
            if (!unresolvable.includes(anchor.path)) {
                unresolvable.push(anchor.path);
            }
            continue;
        }
        const maxLine = Math.max(...anchor.spec.split(/[-,]/).map(Number));
        // 多义锚点（多个同名文件）：任一候选能容纳该行号即视为未越界
        const fits = candidates.some((rel) => {
            const total = countLines(rel);
            return total === 0 || maxLine <= total;
        });
        if (!fits) {
            outOfRange.push(key);
        }
    }
    return { unresolvable, outOfRange };
}

/** 仅取无法解析到文件的锚点（供调用方快速判定；`auditAnchors` 的薄封装） */
export function collectUnresolvableAnchors(content: string, projectRoot: string): string[] {
    return auditAnchors(content, projectRoot).unresolvable;
}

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
    /**
     * 无法在项目内解析到文件的证据锚点（`文件:行` 中的文件部分）。
     *
     * 只校验**文件存在性**（确定性、零猜测），不校验行号语义：行号越界与「指向哪一行」
     * 需要按语言解析，误判代价高（生成期行号必然随代码漂移），故不做强判定。
     * 无该文件的锚点只可能是凭空编造的，属 C3「无证据不写入」的直接违反。
     */
    unresolvableAnchors: string[];
    /**
     * 行号超出文件总行数的证据锚点（形如 `a.py:45-700`，而该文件仅 689 行）。
     *
     * 与 `unresolvableAnchors` 分开统计：文件存在但行号越界说明锚点是**凭空写的**。
     * 只判「超出 EOF」而不判「指向哪一行」，因此**不会**把普通的行号漂移算作缺陷
     * （代码在上方新增几行会让锚点偏移，但不会越界）。
     */
    outOfRangeAnchors: string[];
    /**
     * 生成后自校验评分（0-100）。
     *
     * 只对**维度技能**计算（`dimension !== null` 且传入了 `projectRoot`）；
     * 存量侧别技能与未传项目根的调用为 `null`。
     * 全部检查项都被跳过（无法确定性核验）时同样为 `null`，语义是「无法评估」，
     * MUST NOT 读作 100 分。
     */
    score: number | null;
    /** 是否达到自校验阈值（`SCORE_THRESHOLD`）；`score === null` 时为 `null` */
    passed: boolean | null;
    /** 参与评分的检查项数（`skipped` 不计入） */
    checked: number;
    /** 自校验发现的缺陷（为空表示无缺陷或未评分） */
    defects: SkillDefect[];
    /** 自校验跳过项及理由（不参与评分分母） */
    skippedChecks: SkippedCheck[];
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
    /**
     * 声明集与磁盘集对账结论（增量字段）。
     *
     * 与 `coverage` 正交：`coverage` 回答「维度是否按矩阵生成」，本字段回答
     * 「`skills:` 声明与 `.iagent/skills/` 文件是否一一对应」。两个方向都可见：
     * `missing` = 声明了但没有文件；`undeclared` = 有文件但没有声明。
     *
     * 计算恒按全量进行（与筛选无关），输出口径与 `coverage` 一致。
     */
    declarationAudit?: SkillDeclarationAudit;
}

/** 单条缺失声明（已声明但解析不到文件） */
export interface MissingSkillDeclaration {
    role: ProjectSkillRole;
    name: string;
}

/** 单条未声明文件（磁盘存在但未在 `skills:` 段登记） */
export interface UndeclaredSkillFile {
    name: string;
    /** 项目相对 posix 路径 */
    path: string;
}

/** 声明集与磁盘集的对账结论 */
export interface SkillDeclarationAudit {
    /** 已声明但解析不到文件 */
    missing: MissingSkillDeclaration[];
    /** `.iagent/skills/` 存在但未声明 */
    undeclared: UndeclaredSkillFile[];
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
    frontmatter: SkillFrontmatter,
    /** 项目根目录；传入时额外校验证据锚点的文件存在性并计算自校验评分 */
    projectRoot?: string,
    /** 覆盖复核结论（供自校验的覆盖矩阵一致性检查；缺省时该项跳过） */
    coverage?: { expected: readonly string[]; missing: readonly string[] }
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
        // HTML / JSX 标签是合法内容（前端技能常以内联标签说明骨架），不算占位符
        if (match && !isHtmlTagPlaceholder(match[0])) {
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
    // C3 的确定性部分：证据锚点必须能在项目内解析到文件、且行号不超过文件末尾。
    // 仅对维度技能施加（与 `lines` / `uncoveredFocusPoints` 同一边界）：
    // 存量侧别技能不带行号锚点，回溯施加会使用户升级后集体判不完整。
    const anchorAudit =
        projectRoot === undefined || frontmatter.dimension === null
            ? { unresolvable: [], outOfRange: [] }
            : auditAnchors(content, projectRoot);
    const nameMismatch = frontmatter.name !== name;
    // 生成后自校验（四项内容核验 + 评分）：只对维度技能计算。
    // 存量侧别技能不回溯施加（与 anchorAudit / lines 同一边界）。
    const scored =
        projectRoot === undefined || frontmatter.dimension === null
            ? null
            : scoreSkill({
                  content,
                  projectRoot,
                  expectedDimensions: coverage?.expected ?? [],
                  missingDimensions: coverage?.missing ?? [],
              });
    const status =
        missingSections.length === 0 &&
        emptySections.length === 0 &&
        placeholders.length === 0 &&
        ruleLinesWithoutEvidence === 0 &&
        uncoveredFocusPoints.length === 0 &&
        anchorAudit.unresolvable.length === 0 &&
        anchorAudit.outOfRange.length === 0 &&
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
        unresolvableAnchors: anchorAudit.unresolvable,
        outOfRangeAnchors: anchorAudit.outOfRange,
        score: scored === null ? null : scored.score,
        passed: scored === null ? null : scored.passed,
        checked: scored === null ? 0 : scored.checked,
        defects: scored === null ? [] : scored.defects,
        skippedChecks: scored === null ? [] : scored.skipped,
    };
}

/** 构造单个技能条目 */
function describeSkill(
    projectRoot: string,
    role: ProjectSkillRole,
    name: string,
    tools: readonly { skillsDir: string }[],
    coverage?: { expected: readonly string[]; missing: readonly string[] }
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
        validation: validateProjectSkill(name, content, frontmatter, projectRoot, coverage),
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

/** 对账扫描时排除的非技能文件（通常是说明文档） */
const DECLARATION_SCAN_EXCLUDED = new Set(['README']);

/**
 * 扫描 `.iagent/skills/` 顶层 `*.md`，返回文件名主干集合。
 *
 * 只扫顶层（项目技能载体为平铺 `<name>.md`，不递归子目录）；`README.md`
 * 等说明文档不计入技能集合。目录不存在返回空集合（合法终态）。
 */
export function scanSkillFiles(projectRoot: string): Set<string> {
    const names = new Set<string>();
    const dir = path.join(projectRoot, SKILLS_DIR_NAME);
    let entries: fs.Dirent[];
    try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
        return names;
    }
    for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (!entry.name.toLowerCase().endsWith('.md')) continue;
        const stem = entry.name.slice(0, -'.md'.length);
        if (stem.length === 0) continue;
        if (DECLARATION_SCAN_EXCLUDED.has(stem)) continue;
        names.add(stem);
    }
    return names;
}

/**
 * 声明集 × 磁盘集求差（纯函数，无 I/O）。
 *
 * - `missing`：声明条目名不在「已解析存在的名称集合」中
 * - `undeclared`：磁盘文件名不在任何声明条目中
 *
 * 条目名与磁盘主干都按 `normalizeSkillEntry` 口径归一（去路径与扩展名），
 * 因此存量路径形态条目不会与裸文件名产生假差异。
 *
 * @param groups - config `skills:` 的角色分组
 * @param files - `.iagent/skills/` 顶层文件名主干（`scanSkillFiles` 产出）
 * @param resolvedNames - 已解析到文件的声明名（含宿主目录回退命中）；缺省时仅用 `files`
 */
export function auditSkillDeclarations(
    groups: readonly { role: ProjectSkillRole; entries: readonly string[] }[],
    files: ReadonlySet<string>,
    resolvedNames?: ReadonlySet<string>,
): SkillDeclarationAudit {
    // 存在性集合 = 磁盘集合 ∪ 宿主回退命中集合
    const existing = new Set<string>(files);
    for (const name of resolvedNames ?? []) {
        existing.add(normalizeSkillEntry(name));
    }
    const missing: MissingSkillDeclaration[] = [];
    for (const group of groups) {
        for (const raw of group.entries) {
            const name = normalizeSkillEntry(raw);
            if (name.length === 0) continue;
            if (existing.has(name)) continue;
            if (missing.some((item) => item.name === name && item.role === group.role)) continue;
            missing.push({ role: group.role, name });
        }
    }
    const declared = new Set<string>();
    for (const group of groups) {
        for (const raw of group.entries) {
            const name = normalizeSkillEntry(raw);
            if (name.length > 0) declared.add(name);
        }
    }
    // 宿主回退命中的技能同样视为「已声明」—— 其文件不在 `.iagent/skills/` 中。
    // 注意：这里只并入 `resolvedNames`，MUST NOT 并入 `files`
    // （磁盘文件本身就是待判定的「可能未声明」集合）。
    for (const name of resolvedNames ?? []) {
        declared.add(normalizeSkillEntry(name));
    }
    const undeclared: UndeclaredSkillFile[] = [];
    for (const name of [...files].sort()) {
        if (declared.has(name)) continue;
        undeclared.push({ name, path: toPosix(path.join(SKILLS_DIR_NAME, `${name}.md`)) });
    }
    return { missing, undeclared };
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
    // 先枚举「名字 + frontmatter」以取得全部维度，再算覆盖复核，
    // 最后带覆盖结论重新构造条目 —— 这样自校验的「覆盖矩阵一致性」项有确定输入。
    const skeleton = (config?.skills ?? []).map((group) => ({
        role: group.role,
        items: group.entries.map((name) => {
            const abs = resolveProjectSkillPath(projectRoot, name, tools);
            const fm = abs === null ? null : parseSkillFrontmatter(readIfExists(abs) ?? '');
            return { name, abs, dimension: fm?.dimension ?? null };
        }),
    }));
    const isUnfiltered =
        filter.phase === undefined && filter.scope === undefined && filter.dimension === undefined;
    // 覆盖率（含自校验的「覆盖矩阵一致性」项）**始终按全量算**，与筛选无关。
    //
    // 为什么不随筛选收窄：自校验评分是「这份技能本身质量」的度量，
    // 分母必须稳定 —— 否则 `--score --dimension domain` 与 `--score` 会得到
    // 不同的参与项数（评分不可比，且筛选态看起来分数更高）。
    // 输出层面仍保持既有契约：筛选态不输出 coverage 字段（子集视图不构成整体覆盖判定）。
    const coverageInput = reviewCoverage(
        readCoverage(projectRoot),
        skeleton
            .flatMap((group) => group.items)
            .map((item) => ({
                name: item.name,
                path: item.abs === null ? null : toPosix(path.relative(projectRoot, item.abs)),
                exists: item.abs !== null,
                dimension: item.dimension,
            })),
    );
    const scoreCoverage = { expected: coverageInput.expected, missing: coverageInput.missing };
    const groups: ProjectSkillGroupOutput[] = [];
    for (const group of config?.skills ?? []) {
        const entries = group.entries.map((name) =>
            describeSkill(projectRoot, group.role, name, tools, scoreCoverage),
        );
        // 无筛选时 MUST 保持改造前的分组形状（含空组），避免破坏既有输出契约
        if (isUnfiltered) {
            groups.push({ role: group.role, entries });
            continue;
        }
        const filtered = applySkillFilter(entries, filter);
        // 筛选态下为空的组不输出（避免空壳组）
        if (filtered.length > 0) {
            groups.push({ role: group.role, entries: filtered });
        }
    }
    // 覆盖复核（无筛选时才输出：筛选态是「看某些维度」的子集视图，不是整体覆盖判定）
    // coverage 字段只在无筛选时输出（筛选态是子集视图，不构成整体覆盖判定），
    // 但覆盖率**计算**已在上面无条件完成，供自校验使用。
    //
    // declarationAudit 与 coverage 同口径：**计算恒按全量**，输出只在无筛选态
    // （筛选态是子集视图，整体对账结论会误导为「这批维度即全部声明」）。
    const declarationAudit = buildDeclarationAudit(config?.skills ?? [], skeleton, projectRoot);
    if (isUnfiltered) {
        return { groups, coverage: coverageInput, declarationAudit };
    }
    return { groups };
}

/**
 * 构造声明对账结论（薄封装：把已解析结果转成统一入参后委托 `auditSkillDeclarations`）。
 *
 * 存在性判定必须与 `resolveProjectSkillPath` **同一口径**：宿主目录回退命中的
 * 技能不算缺失（否则会把 `.claude/skills/x/SKILL.md` 已存在的条目误报为缺失）。
 * 因此把 `skeleton` 解析出的命中名作为 `resolvedNames` 传入 —— 对账算法本身
 * 仍只有 `auditSkillDeclarations` 一处实现。
 */
function buildDeclarationAudit(
    groups: readonly { role: ProjectSkillRole; entries: readonly string[] }[],
    skeleton: readonly { role: ProjectSkillRole; items: { name: string; abs: string | null }[] }[],
    projectRoot: string,
): SkillDeclarationAudit {
    const resolvedNames = new Set<string>();
    for (const group of skeleton) {
        for (const item of group.items) {
            if (item.abs === null) continue;
            const name = normalizeSkillEntry(item.name);
            if (name.length > 0) resolvedNames.add(name);
        }
    }
    return auditSkillDeclarations(groups, scanSkillFiles(projectRoot), resolvedNames);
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

/**
 * 渲染自校验评分表（`iagent skills --score`）。
 *
 * 只列维度技能（有 `score` 的条目）；未达标者附缺陷明细，便于直接据此重蒸馏。
 */
export function renderScoreText(output: ProjectSkillsOutput): string {
    const entries = output.groups
        .flatMap((group) => group.entries)
        .filter((entry) => entry.validation !== null && entry.validation.score !== null);
    if (entries.length === 0) {
        return '评分：无可评分的维度技能（需要技能声明 dimension 且产物已存在）';
    }
    const lines = [`维度技能评分（阈值 ${SCORE_THRESHOLD}%）：`];
    for (const entry of entries) {
        const v = entry.validation;
        if (v === null) continue;
        const mark = v.passed === true ? '达标' : '未达标';
        lines.push(`  - ${entry.name}：${v.score} / 100（${mark}｜参与 ${v.checked} 项｜缺陷 ${v.defects.length} 项）`);
        for (const defect of v.defects) {
            const where = defect.line > 0 ? `L${defect.line}` : '全局';
            lines.push(`      · [${defect.kind}] ${where} 声称「${defect.claimed}」→ 实际「${defect.actual}」`);
        }
    }
    const failing = entries.filter((entry) => entry.validation?.passed === false);
    if (failing.length > 0) {
        lines.push(`  需重蒸馏：${failing.map((entry) => entry.name).join(' / ')}`);
    }
    return lines.join('\n');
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
            const scorePart =
                validation !== null && validation.score !== null
                    ? ` / 评分 ${validation.score}${validation.passed === true ? '' : `（未达标，缺陷 ${validation.defects.length}）`}`
                    : '';
            const status =
                validation === null
                    ? '未校验'
                    : validation.status === 'ok'
                      ? `完整${scorePart}`
                      : `不完整（缺章节 ${validation.missingSections.length} / 占位 ${validation.placeholders.length} / 无证据规则 ${validation.ruleLinesWithoutEvidence}${validation.uncoveredFocusPoints.length > 0 ? ` / 未覆盖关注点 ${validation.uncoveredFocusPoints.length}` : ''}${validation.unresolvableAnchors.length > 0 ? ` / 无效锚点 ${validation.unresolvableAnchors.length}` : ''}${validation.outOfRangeAnchors.length > 0 ? ` / 越界锚点 ${validation.outOfRangeAnchors.length}` : ''}${validation.lines > 300 && entry.dimension !== null ? ` / 超长 ${validation.lines} 行` : ''}${scorePart}）`;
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
