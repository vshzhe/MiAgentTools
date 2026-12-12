/**
 * 维度技能蒸馏的**生成后确定性自校验**（`skill-self-check` 能力的单一实现）。
 *
 * 与 `project-skills.ts` 的 C1-C6 结构自检的分工：
 *   - C1-C6 回答「结构是否齐全」（章节 / 占位符 / 锚点是否存在 / 长度）；
 *   - 本模块回答「内容是否与项目实际吻合」（计数对不对 / 锚点指的内容对不对 /
 *     覆盖是否齐全 / 负向断言方向对不对）。
 *
 * 设计纪律（MUST 保持）：
 *   - **零猜测**：无法确定性核验的项记 `skipped` 并附理由，MUST NOT 判缺陷、
 *     MUST NOT 进评分分母 —— 宁可跳过也不猜；
 *   - **纯确定性**：无 AI 判分，同一输入必得同一输出；
 *   - **依赖目录排除**：计数与负向核实必须排除 `.venv` / `site-packages` 一类目录，
 *     否则依赖包内的同名符号会让正确断言被判缺陷（实测 `.venv/.../filelock` 含 backoff）。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { VERIFY_THRESHOLD } from './templates/verify-checklist.js';
import { BUILTIN_IGNORED_DIR_NAMES } from './scan-ignore.js';

/**
 * 自校验通过阈值（单一来源：与提案验证共用 `VERIFY_THRESHOLD`）。
 *
 * MUST NOT 另立第二个数字 —— 用户不应记两套及格线。
 */
export const SCORE_THRESHOLD = VERIFY_THRESHOLD;

/** 缺陷类型 */
export type SkillDefectKind =
    | 'count-mismatch'
    | 'anchor-content'
    | 'coverage-missing'
    | 'negative-assertion';

/** 单条缺陷 */
export interface SkillDefect {
    kind: SkillDefectKind;
    /** 缺陷所在正文行（1-based；-1 表示定位不到具体行） */
    line: number;
    /** 声称值（产物原文片段） */
    claimed: string;
    /** 实际值（代码事实） */
    actual: string;
    /** 证据位置（`文件:行` 或作用域路径） */
    evidence: string;
}

/** 被跳过的检查项（不参与评分） */
export interface SkippedCheck {
    kind: SkillDefectKind | 'anchor-file';
    line: number;
    reason: string;
}

/** 单份技能的评分结果 */
export interface SkillScore {
    /** 0-100；全部检查项 skipped 时为 null（无法评估） */
    score: number | null;
    /** 是否达标；`score === null` 时为 null */
    passed: boolean | null;
    /** 参与评分的检查项数（通过 + 缺陷） */
    checked: number;
    /** 通过的检查项数 */
    passedChecks: number;
    defects: SkillDefect[];
    skipped: SkippedCheck[];
}

/** 检查统计累加器（逐项推入，最后统一算分） */
interface CheckTally {
    passed: number;
    checked: number;
    defects: SkillDefect[];
    skipped: SkippedCheck[];
}

function createTally(): CheckTally {
    return { passed: 0, checked: 0, defects: [], skipped: [] };
}

function recordPass(tally: CheckTally): void {
    tally.passed += 1;
    tally.checked += 1;
}

function recordDefect(tally: CheckTally, defect: SkillDefect): void {
    tally.checked += 1;
    tally.defects.push(defect);
}

function recordSkip(tally: CheckTally, skipped: SkippedCheck): void {
    // skipped 既不进 passed 也不进 checked —— 不进分母
    tally.skipped.push(skipped);
}

/**
 * 由累加器算出评分。
 *
 * `checked === 0`（全 skipped）时返回 null：MUST NOT 因「没有失败项」就报 100 分。
 */
export function finalizeScore(tally: CheckTally): SkillScore {
    const score =
        tally.checked === 0 ? null : Math.round((tally.passed / tally.checked) * 100);
    return {
        score,
        passed: score === null ? null : score >= SCORE_THRESHOLD,
        checked: tally.checked,
        passedChecks: tally.passed,
        defects: tally.defects,
        skipped: tally.skipped,
    };
}

/**
 * 计数检查的额外排除项。
 *
 * `BUILTIN_IGNORED_DIR_NAMES` 已覆盖 `.venv` / `__pycache__` / `node_modules` 等，
 * 这里补它未列的 Python 打包产物目录 —— 这些目录在项目根未清理时会混入文件计数。
 */
const EXTRA_IGNORED_DIR_NAMES: ReadonlySet<string> = new Set([
    'site-packages',
    'dist-info',
    'egg-info',
]);

/** 判断目录是否应排除出计数与检索范围 */
function isIgnoredDir(name: string): boolean {
    const lower = name.toLowerCase();
    return BUILTIN_IGNORED_DIR_NAMES.has(lower) || EXTRA_IGNORED_DIR_NAMES.has(lower);
}

/** 把路径归一为正斜杠 */
function toPosix(value: string): string {
    return value.split(path.sep).join('/');
}

// ---------------------------------------------------------------------------
// 1. 计数声明核对
// ---------------------------------------------------------------------------

/** 量词（与「N 个/张/条/处/份/类/项」对齐） */
const COUNT_QUANTIFIERS = '个|张|条|处|份|类|项';

/** 「N + 量词 + 名词」抽取模式（工厂：避免带 `g` 的正则共享 `lastIndex` 状态） */
function countClaimPattern(): RegExp {
    return new RegExp(`(\\d+)\\s*(${COUNT_QUANTIFIERS})\\s*([^\\s|，。、）)]{1,20})`, 'g');
}

/**
 * 可被文件枚举核对的计数名词。
 *
 * 只有明说「文件 / 目录 / 份」时，计数语义才与「该作用域下有几个文件」一致。
 * 「119 个装饰器」要数装饰器出现次数、「29 张表」要数 DDL 语句 —— 都不是文件枚举，
 * 强行核对必然误判，故一律 skipped。
 */
const FILE_NOUN_PATTERN = /文件|目录|份|lock/;

/** 桶文件（Barrel）：内容仅重导出的 `index.ts` / `__init__.py`，计数时排除 */
const BARREL_FILE_PATTERN = /(^|\/)(index\.(ts|tsx|js|jsx|mjs)|__init__\.py)$/;

/** 是否是桶文件 */
function isBarrelFile(rel: string): boolean {
    return BARREL_FILE_PATTERN.test(rel);
}

/** 反引号内 token（工厂：避免带 `g` 的正则共享 `lastIndex` 状态） */
function scopeTokenPattern(): RegExp {
    return /`([^`\n]+)`/g;
}

/**
 * 判断一个 token 是否像路径或 glob（用作计数作用域）。
 *
 * 只有含 `/` 或 `*` 的才接受 —— 单个文件名（如 `routes.py`）无法确定在哪一层，
 * 强行解析会引入猜测。
 */
function looksLikeScope(token: string): boolean {
    return token.includes('/') || token.includes('*');
}

/** glob 转正则（`*` 单层、`**` 跨层，与 scan-ignore 的语义保持一致） */
function globToRegExp(glob: string): RegExp {
    let out = '^';
    for (let i = 0; i < glob.length; i++) {
        const ch = glob[i];
        if (ch === '*') {
            if (glob[i + 1] === '*') {
                out += '.*';
                i += 1;
                // 吃掉紧随的 `/`，使跨层通配也能匹配「目录直接接文件」的形态
                if (glob[i + 1] === '/') i += 1;
            } else {
                out += '[^/]*';
            }
        } else if (ch === '?') {
            out += '[^/]';
        } else if ('\\^$.|+()[]{}'.includes(ch)) {
            out += '\\' + ch;
        } else {
            out += ch;
        }
    }
    return new RegExp(out + '$');
}

/** 递归列出目录下的文件（相对项目根的正斜杠路径；跳过依赖与缓存目录） */
function listFiles(projectRoot: string, relDir: string, out: string[]): void {
    const abs = path.join(projectRoot, relDir);
    let entries: fs.Dirent[];
    try {
        entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
        return;
    }
    for (const entry of entries) {
        const relChild = relDir.length === 0 ? entry.name : `${relDir}/${entry.name}`;
        if (entry.isDirectory()) {
            if (isIgnoredDir(entry.name)) continue;
            listFiles(projectRoot, relChild, out);
        } else {
            out.push(relChild);
        }
    }
}

/**
 * 按作用域 token 从**已建索引**枚举命中的文件（避免重复遍历项目）。
 *
 * 支持两种形态：
 *   - 目录（不含 `*`）：从上下文文件清单里筛出该目录前缀下的文件；
 *   - glob（含 `*`）：对上下文文件清单做匹配。
 *
 * @returns 命中文件列表；作用域不成立（路径不存在）时返回 null
 */
function collectScopeFilesFrom(context: ScoreContext, scope: string): string[] | null {
    const isGlob = scope.includes('*');
    const normalized = scope.replace(/\/+$/, '');
    if (!isGlob) {
        // 路径存在性仍需一次 stat（上下文清单只能证明「有文件」，无法区分目录/文件）
        const abs = path.join(context.projectRoot, normalized);
        let stat: fs.Stats;
        try {
            stat = fs.statSync(abs);
        } catch {
            return null;
        }
        if (!stat.isDirectory()) {
            return [toPosix(normalized)];
        }
        const prefix = `${normalized}/`;
        return context.files.filter((rel) => rel.startsWith(prefix));
    }
    const re = globToRegExp(toPosix(scope));
    return context.files.filter((rel) => re.test(rel));
}

/**
 * 按作用域 token 枚举命中的文件（相对项目根的正斜杠路径）。
 *
 * 公开入口（供测试与外部消费）；内部评分路径改用 `collectScopeFilesFrom` 复用索引。
 *
 * @returns 命中文件列表；作用域不成立（路径不存在）时返回 null
 */
export function collectScopeFiles(projectRoot: string, scope: string): string[] | null {
    return collectScopeFilesFrom(createContext(projectRoot), scope);
}

/** 按作用域 token 枚举实际数量（`collectScopeFiles` 的计数封装） */
export function countScope(projectRoot: string, scope: string): number | null {
    const files = collectScopeFiles(projectRoot, scope);
    return files === null ? null : files.length;
}

/**
 * 核对正文中的全部计数声明。
 *
 * 严格前置条件（缺一即 skipped —— 宁可跳过也不猜）：
 *   1. 名词 MUST 是文件/目录类（`文件` / `目录` / `份`），否则计数语义不明
 *      （如「119 个装饰器」要求数装饰器出现次数，与文件枚举无关）；
 *   2. 同行 MUST 至少有 1 个反引号路径/glob 作作用域；
 *   3. 多个作用域时按**并集**计数（同名文件去重），单一作用域无法覆盖
 *      「4 份 lock = 三个 uv.lock + 一个 package-lock.json」这类声明。
 */
export function checkCountClaims(
    content: string,
    projectRoot: string,
    tally: CheckTally,
    context?: ScoreContext,
): void {
    const ctx = context ?? createContext(projectRoot);
    const lines = content.split(/\r?\n/);
    lines.forEach((line, index) => {
        const claimRe = countClaimPattern();
        let match: RegExpExecArray | null;
        while ((match = claimRe.exec(line)) !== null) {
            const claimed = Number(match[1]);
            const phrase = match[0].trim();
            const noun = match[3] ?? '';
            if (!FILE_NOUN_PATTERN.test(noun)) {
                recordSkip(tally, {
                    kind: 'count-mismatch',
                    line: index + 1,
                    reason: `计数对象非文件类（${phrase}），无法用文件枚举核对`,
                });
                continue;
            }
            // 作用域：同行反引号内的路径/glob
            const scopeRe = scopeTokenPattern();
            const scopes: string[] = [];
            let token: RegExpExecArray | null;
            while ((token = scopeRe.exec(line)) !== null) {
                if (looksLikeScope(token[1])) scopes.push(token[1]);
            }
            if (scopes.length === 0) {
                recordSkip(tally, {
                    kind: 'count-mismatch',
                    line: index + 1,
                    reason: `无法定位计数作用域（${phrase}）`,
                });
                continue;
            }
            const union = new Set<string>();
            let resolved = false;
            for (const scope of scopes) {
                const files = collectScopeFilesFrom(ctx, scope);
                if (files === null) continue;
                resolved = true;
                for (const rel of files) {
                    if (!isBarrelFile(rel)) union.add(rel);
                }
            }
            if (!resolved) {
                recordSkip(tally, {
                    kind: 'count-mismatch',
                    line: index + 1,
                    reason: `作用域无法解析（${scopes.join(', ')}）`,
                });
                continue;
            }
            const actual = union.size;
            if (actual === claimed) {
                recordPass(tally);
            } else {
                recordDefect(tally, {
                    kind: 'count-mismatch',
                    line: index + 1,
                    claimed: phrase,
                    actual: `${actual}（${scopes.join(' + ')}）`,
                    evidence: scopes.join(', '),
                });
            }
        }
    });
}

// ---------------------------------------------------------------------------
// 2. 锚点内容核对
// ---------------------------------------------------------------------------

/** 锚点抽取（工厂：避免共享 `lastIndex`） */
function anchorPattern(): RegExp {
    return /`([^`\s]+?\.[A-Za-z0-9]+):(\d+(?:[-,]\d+)*)`/g;
}

/**
 * 从规则行抽取可参与比对的**标识符 token**。
 *
 * 只取「代码标识符」形态，MUST NOT 取通用英文词：
 *   - 反引号内且整体是标识符形态（含 `.` 的路径**不取**，否则
 *     `apps/server/pyproject.toml` 会被拆成 `apps` / `server` / `pyproject`，
 *     这些词几乎在任何行里都能命中，判据失效）；
 *   - `snake_case`（含下划线）、`SCREAMING_CASE`（全大写）、
 *     `camelCase`/`PascalCase`（含大小写变化）、或长度 ≥ 6 且含数字的复合标识符。
 *
 * 中文描述与纯英文单词不参与 —— 前者与代码天然不重叠，后者噪音过大。
 */
function extractIdentifierTokens(line: string): string[] {
    const tokens = new Set<string>();
    const backtick = /`([^`\n]+)`/g;
    let m: RegExpExecArray | null;
    while ((m = backtick.exec(line)) !== null) {
        const raw = m[1].trim();
        // 含 `/` 或 `:` 的视为路径/引用，不参与内容比对
        if (raw.includes('/') || raw.includes(':')) continue;
        for (const part of raw.split(/[^A-Za-z0-9_]+/)) {
            if (isCodeIdentifier(part)) tokens.add(part);
        }
    }
    return [...tokens];
}

/**
 * 判断 token 是否命中目标文本（大小写不敏感）。
 *
 * 除原样比对外，再试三种归一化形式 —— 这三类是「产物写的是逻辑名、代码里是物理名」
 * 的系统性差异，不做归一化会整类误判：
 *   1. **环境变量前缀剥离**：`KBHUB_REDIS_URL` → `redis_url`
 *      （`KBHUB_` 前缀由配置框架剥离，代码里只剩小写字段名）；
 *   2. **全大写转小写下划线**：`SKIP LOCKED` 一类在代码里可能是 `skip_locked`；
 *   3. **点号与下划线互换**：`PropertyDef.required` ↔ `required`（取末段）。
 */
function tokenMatches(token: string, haystack: string): boolean {
    const lower = token.toLowerCase();
    if (haystack.includes(lower)) return true;
    const variants = new Set<string>();
    // 环境变量前缀（通用：全大写 + 下划线的前缀段）
    const envPrefix = /^([A-Z][A-Z0-9_]{2,})_([A-Z0-9_]{2,}(?:_[A-Z0-9_]+)*)$/.exec(token);
    if (envPrefix !== null) variants.add(envPrefix[2].toLowerCase());
    // 点号末段（`A.b` → `b`）
    if (token.includes('.')) variants.add(token.slice(token.lastIndexOf('.') + 1).toLowerCase());
    // 下划线转空格再转下划线（`SKIP LOCKED` → `skip_locked`）
    if (token.includes(' ')) variants.add(token.toLowerCase().replace(/\s+/g, '_'));
    for (const variant of variants) {
        if (variant.length >= 3 && haystack.includes(variant)) return true;
    }
    return false;
}
/**
 * 判断一个 token 是否「够特别」到能作为内容比对依据。
 *
 * 门槛刻意偏高：只有当 token 具备代码特征（下划线 / 全大写 / 驼峰 / 含数字）
 * 时才参与，避免 `apps`、`server`、`config` 这类通用词造成假阳性。
 */
function isCodeIdentifier(token: string): boolean {
    if (token.length < 4) return false;
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(token)) return false;
    const hasUnderscore = token.includes('_');
    const hasDigit = /\d/.test(token);
    const isScreamingCase = /^[A-Z][A-Z0-9_]+$/.test(token);
    const isCamelOrPascal = /[a-z][A-Z]/.test(token) || /^[A-Z][a-z]+[A-Z]/.test(token);
    return hasUnderscore || hasDigit || isScreamingCase || isCamelOrPascal;
}

/** 锚点解析结果（供内容核对与既有结构校验共用同一索引） */
interface AnchorIndex {
    files: string[];
    byBase: Map<string, string[]>;
}

/**
 * 单次评分内的共享上下文。
 *
 * 四项检查都要枚举项目文件；`scoreSkill` 只建**一次**索引与文件列表，
 * 经此上下文传给各 check，避免同一份技能完整遍历 4 次
 * （实测大项目单份 210ms，复用后约 1/3）。
 */
interface ScoreContext {
    projectRoot: string;
    /** 全部文件（正斜杠相对路径，已排除依赖与构建目录） */
    files: string[];
    /** 锚点解析索引（与 `files` 同源，惰性构建） */
    index: AnchorIndex | null;
    /** 文件内容缓存（同一份技能内多个锚点常指向同一文件） */
    texts: Map<string, string | null>;
}

/** 建立评分上下文（一次遍历） */
function createContext(projectRoot: string): ScoreContext {
    const files: string[] = [];
    listFiles(projectRoot, '', files);
    return { projectRoot, files, index: null, texts: new Map() };
}

/** 读取项目内文件内容（带上下文缓存；读不到返回 null） */
function readCached(context: ScoreContext, rel: string): string | null {
    const cached = context.texts.get(rel);
    if (cached !== undefined) return cached;
    let text: string | null;
    try {
        text = fs.readFileSync(path.join(context.projectRoot, rel), 'utf8');
    } catch {
        text = null;
    }
    context.texts.set(rel, text);
    return text;
}

/** 取上下文里的锚点索引（惰性构建，同一份技能只建一次） */
function contextIndex(context: ScoreContext): AnchorIndex {
    if (context.index === null) {
        const byBase = new Map<string, string[]>();
        for (const rel of context.files) {
            const base = rel.slice(rel.lastIndexOf('/') + 1);
            const bucket = byBase.get(base);
            if (bucket === undefined) byBase.set(base, [rel]);
            else bucket.push(rel);
        }
        context.index = { files: context.files, byBase };
    }
    return context.index;
}

/** 把锚点路径解析为全部候选（精确 → 路径后缀 → 裸文件名） */
function resolveAnchors(anchorPath: string, index: AnchorIndex): string[] {
    if (anchorPath.includes('/')) {
        if (index.files.includes(anchorPath)) return [anchorPath];
        const suffix = `/${anchorPath}`;
        return index.files.filter((rel) => rel.endsWith(suffix));
    }
    return index.byBase.get(anchorPath) ?? [];
}

/** 读取文件的行范围内容（1-based，含首尾；越界自动截断；文件不可读返回 null） */
function readLineRange(
    context: ScoreContext,
    rel: string,
    lineSpec: string,
): string | null {
    const text = readCached(context, rel);
    if (text === null) return null;
    const lines = text.split(/\r?\n/);
    // `:12` / `:12-34` / `:12,34` → 收集行号；`a-b` 视为范围
    const picks: { from: number; to: number }[] = [];
    for (const part of lineSpec.split(',')) {
        const range = /^(\d+)-(\d+)$/.exec(part);
        if (range !== null) {
            picks.push({ from: Number(range[1]), to: Number(range[2]) });
        } else if (/^\d+$/.test(part)) {
            picks.push({ from: Number(part), to: Number(part) });
        }
    }
    if (picks.length === 0) return null;
    const collected: string[] = [];
    for (const pick of picks) {
        const from = Math.max(1, pick.from);
        const to = Math.min(lines.length, pick.to);
        for (let i = from; i <= to; i++) collected.push(lines[i - 1]);
    }
    return collected.length === 0 ? null : collected.join('\n');
}

/**
 * 核对规则行的锚点内容。
 *
 * 只处理「该行确实是规则行（以 `-` 或 `|` 开头且有内容）」且能抽出标识符 token 的行。
 *
 * **多跳链路行**（含 `→` 的行，如 `routes.py:153 → _enqueue → ingest_jobs`）：
 * 一个锚点只能锚定链路上的一跳，要求命中整条链的任何符号都会误判，
 * 因此这类行只要**任一**标识符在锚点范围内出现即通过。
 *
 * 其余规则行：任一根点与任一标识符重叠即视为该行通过。
 */
export function checkAnchorContent(
    content: string,
    projectRoot: string,
    tally: CheckTally,
    context?: ScoreContext,
): void {
    const ctx = context ?? createContext(projectRoot);
    const lines = content.split(/\r?\n/);
    let index: AnchorIndex | null = null;
    lines.forEach((line, lineIdx) => {
        // 只核对规则行（列表项或表格行）
        if (!/^\s*(?:[-*]|\|)\s*\S/.test(line)) return;
        const anchorRe = anchorPattern();
        const anchors: { path: string; spec: string }[] = [];
        let m: RegExpExecArray | null;
        while ((m = anchorRe.exec(line)) !== null) {
            anchors.push({ path: m[1], spec: m[2] });
        }
        if (anchors.length === 0) return;
        const tokens = extractIdentifierTokens(line).filter((token) => token.length >= 3);
        if (tokens.length === 0) {
            recordSkip(tally, {
                kind: 'anchor-content',
                line: lineIdx + 1,
                reason: '规则行无可比对标识符（纯中文描述）',
            });
            return;
        }
        // 多跳链路行：单锚点只锚定一跳，任一命中所属即通过
        const isChainRow = line.includes('→');
        if (index === null) index = contextIndex(ctx);
        let anyResolved = false;
        for (const anchor of anchors) {
            const candidates = resolveAnchors(anchor.path, index);
            if (candidates.length === 0) continue;
            anyResolved = true;
            for (const rel of candidates) {
                // 在**整个锚点范围内**查找标识符，而非只看首行
                // （`main.py:50-71` 这类范围锚点的关键符号常在中间行）
                const target = readLineRange(ctx, rel, anchor.spec);
                if (target === null) continue;
                const haystack = target.toLowerCase();
                if (tokens.some((token) => tokenMatches(token, haystack))) {
                    recordPass(tally);
                    return;
                }
            }
        }
        if (!anyResolved) {
            // 锚点文件本身无法解析 —— 已由结构层 `unresolvableAnchors` 判缺陷，此处不重复计分
            recordSkip(tally, {
                kind: 'anchor-file',
                line: lineIdx + 1,
                reason: `锚点文件无法解析（${anchors.map((a) => a.path).join(', ')}）`,
            });
            return;
        }
        // 多跳链路行：锚点只锚定其中一跳，无命中时保守记 skipped（不判缺陷）
        if (isChainRow) {
            recordSkip(tally, {
                kind: 'anchor-content',
                line: lineIdx + 1,
                reason: '多跳链路行，单锚点无法覆盖全链（需人工核对各跳）',
            });
            return;
        }
        recordDefect(tally, {
            kind: 'anchor-content',
            line: lineIdx + 1,
            claimed: tokens.slice(0, 3).join(' / '),
            actual: `锚点行内容不含上述标识符`,
            evidence: anchors.map((a) => `${a.path}:${a.spec}`).join(', '),
        });
    });
}

// ---------------------------------------------------------------------------
// 3. 负向断言反向核实
// ---------------------------------------------------------------------------

/** 负向断言抽取（工厂：避免带 `g` 的正则共享 `lastIndex` 状态） */
function negativePattern(): RegExp {
    return /MUST\s+NOT\s+假定\s*([^\n。；;，（()]{2,40})/g;
}

/** 从断言对象中抽出可检索符号（反引号内容优先，其次首个英文标识符） */
function extractAssertionSubject(raw: string): string | null {
    const quoted = /`([^`\n]+)`/.exec(raw);
    if (quoted !== null) {
        const inner = quoted[1].trim();
        // `code_repos 进入 error` 一类：取首个 token
        const head = inner.split(/[\s/]/)[0];
        if (head.length >= 3) return head;
    }
    const ident = /\b([A-Za-z_][A-Za-z0-9_]{2,})\b/.exec(raw);
    return ident === null ? null : ident[1];
}

/** 在排除依赖目录后的源码里检索符号（复用上下文的文件清单，避免重复遍历） */
function symbolExistsInSource(context: ScoreContext, symbol: string): boolean {
    const needles = [symbol, symbol.toLowerCase()];
    for (const rel of context.files) {
        // 只看源码与配置类文件，跳过二进制与锁文件
        if (!/\.(py|ts|tsx|js|jsx|mjs|cjs|java|kt|go|rs|rb|php|sql|toml|yaml|yml|json|cfg|ini|md)$/i.test(rel)) {
            continue;
        }
        const text = readCached(context, rel);
        if (text === null) continue;
        if (needles.some((needle) => text.includes(needle))) return true;
    }
    return false;
}

/**
 * 核对负向断言。
 *
 * 判定口径：断言「MUST NOT 假定 X」成立 ⟸ X 在**排除依赖目录**后的源码中检索不到
 * 具体符号。断言对象抽不出可检索符号时记 skipped。
 *
 * **注意**：本项目往往**会**提到被否定的概念（如 config.py 里有 `redis_url`），
 * 所以这里只判「是否存在该符号的字符串」，不断言语义。这是刻意的保守边界：
 * 符号存在 ≠ 断言失效（可能只是配置项），因此符号存在时不算缺陷、记为 skipped。
 */
export function checkNegativeAssertions(
    content: string,
    projectRoot: string,
    tally: CheckTally,
    context?: ScoreContext,
): void {
    const ctx = context ?? createContext(projectRoot);
    const lines = content.split(/\r?\n/);
    lines.forEach((line, index) => {
        const negRe = negativePattern();
        let m: RegExpExecArray | null;
        while ((m = negRe.exec(line)) !== null) {
            const subject = extractAssertionSubject(m[1]);
            if (subject === null) {
                recordSkip(tally, {
                    kind: 'negative-assertion',
                    line: index + 1,
                    reason: '断言无可检索符号',
                });
                continue;
            }
            const exists = symbolExistsInSource(ctx, subject);
            if (exists) {
                // 符号存在不等于断言失效（可能仅是配置项 / 注释），保守记 skipped
                recordSkip(tally, {
                    kind: 'negative-assertion',
                    line: index + 1,
                    reason: `符号 ${subject} 在源码中出现，需人工判断是否与之矛盾（确定性判据不足）`,
                });
            } else {
                recordPass(tally);
            }
        }
    });
}

// ---------------------------------------------------------------------------
// 4. 覆盖矩阵一致性
// ---------------------------------------------------------------------------

/**
 * 核对维度覆盖一致性。
 *
 * 由调用方传入覆盖复核的 `expected` / `missing`（`reviewCoverage` 的结论），
 * 本函数只做判定，不重复枚举配置。
 */
export function checkCoverageConsistency(
    expected: readonly string[],
    missing: readonly string[],
    tally: CheckTally,
): void {
    if (expected.length === 0) {
        recordSkip(tally, {
            kind: 'coverage-missing',
            line: -1,
            reason: '无维度覆盖期望（项目类型未知或无配置）',
        });
        return;
    }
    if (missing.length === 0) {
        recordPass(tally);
        return;
    }
    recordDefect(tally, {
        kind: 'coverage-missing',
        line: -1,
        claimed: `期望 ${expected.length} 个维度`,
        actual: `缺失 ${missing.join(' / ')}`,
        evidence: '.iagent/skill-coverage.json',
    });
}

/**
 * 锚点越界复核（供自校验与测试共用）。
 *
 * 与 `project-skills.ts` 的 `auditAnchors` 语义一致：只判「最大行号是否超过文件总行数」，
 * 不判语义指向，因此正常行号漂移不会误报。多义裸文件名时任一候选可容纳即通过。
 */
export function auditAnchorsForTest(
    content: string,
    projectRoot: string,
): { unresolvable: string[]; outOfRange: string[] } {
    const index = contextIndex(createContext(projectRoot));
    const lineCounts = new Map<string, number>();
    const countLines = (rel: string): number => {
        const cached = lineCounts.get(rel);
        if (cached !== undefined) return cached;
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
    const auditRe = anchorPattern();
    let m: RegExpExecArray | null;
    while ((m = auditRe.exec(content)) !== null) {
        const key = `${m[1]}:${m[2]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const candidates = resolveAnchors(m[1], index);
        if (candidates.length === 0) {
            if (!unresolvable.includes(m[1])) unresolvable.push(m[1]);
            continue;
        }
        const maxLine = Math.max(...m[2].split(/[-,]/).map(Number));
        const fits = candidates.some((rel) => {
            const total = countLines(rel);
            return total === 0 || maxLine <= total;
        });
        if (!fits) outOfRange.push(key);
    }
    return { unresolvable, outOfRange };
}

// ---------------------------------------------------------------------------
// 汇总
// ---------------------------------------------------------------------------

/** 评分输入 */
export interface ScoreInput {
    content: string;
    projectRoot: string;
    /** 覆盖复核的期望维度集（无覆盖信息时传空数组） */
    expectedDimensions: readonly string[];
    /** 覆盖复核的缺失维度集 */
    missingDimensions: readonly string[];
}

/**
 * 计算单份维度技能的评分。
 *
 * 四项检查全部执行；`skipped` 不进分母；全 skipped 时 `score` 为 null。
 */
export function scoreSkill(input: ScoreInput): SkillScore {
    const tally = createTally();
    // 四项检查共用一次文件遍历（否则同一份技能要完整遍历 4 次）
    const context = createContext(input.projectRoot);
    checkCountClaims(input.content, input.projectRoot, tally, context);
    checkAnchorContent(input.content, input.projectRoot, tally, context);
    checkNegativeAssertions(input.content, input.projectRoot, tally, context);
    checkCoverageConsistency(input.expectedDimensions, input.missingDimensions, tally);
    return finalizeScore(tally);
}

/** 把评分结果渲染为 Markdown 报告（供 `writeScoreReport` 落盘） */
export function renderScoreReport(
    skills: readonly { name: string; score: SkillScore }[],
): string {
    const lines = [
        '# 维度技能自校验报告',
        '',
        `- 阈值：${SCORE_THRESHOLD}%`,
        '',
        '| 技能 | 评分 | 达标 | 参与项 | 通过 | 缺陷 | 跳过 |',
        '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ];
    for (const item of skills) {
        const s = item.score;
        const scoreText = s.score === null ? '无法评估' : `${s.score} / 100`;
        const passedText = s.passed === null ? '—' : s.passed ? '是' : '否';
        lines.push(
            `| ${item.name} | ${scoreText} | ${passedText} | ${s.checked} | ${s.passedChecks} | ${s.defects.length} | ${s.skipped.length} |`,
        );
    }
    const withDefects = skills.filter((item) => item.score.defects.length > 0);
    if (withDefects.length > 0) {
        lines.push('', '## 缺陷明细', '');
        for (const item of withDefects) {
            lines.push(`### ${item.name}`, '');
            for (const defect of item.score.defects) {
                const where = defect.line > 0 ? `L${defect.line}` : '全局';
                lines.push(
                    `- **${defect.kind}**（${where}）：声称「${defect.claimed}」→ 实际「${defect.actual}」｜证据：${defect.evidence}`,
                );
            }
            lines.push('');
        }
    }
    return lines.join('\n');
}

/**
 * 落盘评分报告。
 *
 * @returns 写失败的原因；成功返回 null（失败只记 WARN，不阻断）
 */
export function writeScoreReport(reportPath: string, skills: readonly { name: string; score: SkillScore }[]): string | null {
    try {
        fs.mkdirSync(path.dirname(reportPath), { recursive: true });
        fs.writeFileSync(reportPath, renderScoreReport(skills), 'utf8');
        return null;
    } catch (error) {
        return `自校验报告写入失败：${error instanceof Error ? error.message : String(error)}`;
    }
}
