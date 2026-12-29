/**
 * 项目类型确定性判定（`project-type-detection` 能力的单一实现）。
 *
 * 纯函数、无 I/O：输入为 `scanProject` 产出的确定性基线（含 v3 的
 * `signals.languages` 与 `signals.build[].facts`），输出类型、置信度与逐条证据。
 *
 * 判定纪律（MUST 保持）：
 *   - 只消费确定性信号（build / skeleton / routes / config / docs / tests / languages）；
 *   - 依赖候选（`candidates`）MUST NOT 参与判定 —— 候选不等同于实际使用；
 *   - 证据不足时降级 `unknown`，由覆盖矩阵回退通用维度集，MUST NOT 阻断蒸馏；
 *   - 同一输入必得同一输出（按固定优先级裁决，无随机、无时间依赖）。
 */

/** 项目类型（单一源；覆盖矩阵按该集合建模） */
export const PROJECT_TYPES = [
    'cli-tool',
    'library',
    'frontend-app',
    'backend-service',
    'web-fullstack',
    'monorepo-multi-app',
    'legacy-web',
    'unknown',
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];

/** 置信度 */
export type ProjectTypeConfidence = 'high' | 'medium' | 'low';

/** 证据条目（可核对的命中事实） */
export interface ProjectTypeEvidence {
    /** 信号类别（与基线 signals 键一致） */
    signal: 'build' | 'skeleton' | 'routes' | 'config' | 'docs' | 'tests' | 'languages';
    /** 命中对象（文件路径 / 目录 / 扩展名） */
    target: string;
    /** 判定理由 */
    reason: string;
}

/** 判定结果 */
export interface ProjectTypeResult {
    primary: ProjectType;
    confidence: ProjectTypeConfidence;
    evidence: ProjectTypeEvidence[];
}

/** 判定所需的最小基线形状（结构兼容 `ProjectScanReport`，避免循环依赖） */
export interface ProjectTypeInput {
    signals?: {
        build?: { file: string; evidence?: string; facts?: string[] }[];
        skeleton?: { path: string; shape: string }[];
        config?: { file: string; keys: string[] }[];
        routes?: { file: string }[];
        docs?: { path: string }[];
        tests?: unknown[];
        languages?: { extension: string; count: number }[];
    };
    candidates?: unknown[];
}

/** 源码扩展名（只统计这些扩展名，避免把 Markdown / 配置噪声计入语言分布） */
export const SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
    '.vue', '.svelte',
    '.java', '.kt', '.kts', '.groovy', '.scala',
    '.py', '.go', '.rs', '.rb', '.php', '.cs', '.c', '.h', '.cpp', '.hpp',
    '.jsp', '.jspf', '.asp', '.aspx', '.cshtml', '.html', '.htm',
]);

/** 前端框架扩展名（页面/组件形态） */
const FRONTEND_EXTENSIONS = ['.tsx', '.jsx', '.vue', '.svelte', '.jsp', '.jspf'];
/** 服务端语言扩展名 */
const SERVER_EXTENSIONS = ['.java', '.kt', '.kts', '.groovy', '.py', '.go', '.rs', '.rb', '.php', '.cs'];
/** JS/TS 扩展名 */
const NODE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

/** package.json facts 中的前端框架依赖名 */
const FRONTEND_DEPS = ['react', 'react-dom', 'vue', 'next', 'nuxt', 'svelte', '@angular/core', 'solid-js', 'preact'];
/** package.json facts 中的服务端框架依赖名 */
const SERVER_DEPS = [
    'express',
    'fastify',
    'koa',
    'nestjs',
    '@nestjs/core',
    'hapi',
    'fastapi',
    'flask',
    'django',
    'spring',
    'spring-boot',
    'github.com/gin-gonic/gin',
    'github.com/labstack/echo',
    'github.com/gofiber/fiber',
    'gorm.io/gorm',
    'axum',
    'actix-web',
    'rocket',
    'warp',
    'sqlx',
    'diesel',
    'sea-orm',
];

/** 取语言扩展名计数映射 */
function languageCounts(input: ProjectTypeInput): Map<string, number> {
    const map = new Map<string, number>();
    for (const entry of input.signals?.languages ?? []) {
        if (typeof entry?.extension === 'string' && typeof entry?.count === 'number' && entry.count > 0) {
            map.set(entry.extension.toLowerCase(), entry.count);
        }
    }
    return map;
}

/** 扩展名集合是否命中（任一存在即真） */
function hasAnyExtension(counts: Map<string, number>, extensions: readonly string[]): string | null {
    for (const ext of extensions) {
        if ((counts.get(ext) ?? 0) > 0) return ext;
    }
    return null;
}

/** 汇总全部 build facts（去重） */
function buildFacts(input: ProjectTypeInput): Set<string> {
    const facts = new Set<string>();
    for (const entry of input.signals?.build ?? []) {
        for (const fact of entry.facts ?? []) {
            facts.add(fact);
        }
    }
    return facts;
}

/** build facts 中是否含某个依赖名（事实形态为 `dep:<name>`） */
function hasDep(facts: Set<string>, names: readonly string[]): string | null {
    for (const name of names) {
        if (facts.has(`dep:${name}`)) return name;
    }
    return null;
}

/** 构建设施名（从 build 条目 evidence / file 推断，兼容无 facts 的旧基线） */
function buildKinds(input: ProjectTypeInput): Set<string> {
    const kinds = new Set<string>();
    for (const entry of input.signals?.build ?? []) {
        const file = (entry.file ?? '').toLowerCase();
        const evidence = entry.evidence ?? '';
        if (file.endsWith('package.json') || evidence.includes('npm')) kinds.add('npm');
        if (file.endsWith('pom.xml') || evidence.includes('Maven')) kinds.add('maven');
        if (file.endsWith('build.gradle') || file.endsWith('build.gradle.kts') || evidence.includes('Gradle')) kinds.add('gradle');
        if (file.endsWith('build.xml') || evidence.includes('Ant')) kinds.add('ant');
        if (file.endsWith('pyproject.toml') || file.endsWith('requirements.txt')) kinds.add('python');
        if (file.endsWith('go.mod') || evidence.includes('Go')) kinds.add('go');
        if (file.endsWith('cargo.toml') || evidence.includes('Rust')) kinds.add('cargo');
    }
    return kinds;
}

/**
 * 判定项目类型。
 *
 * 裁决顺序（先命中先返回；越具体的形态越靠前）：
 *   legacy-web → monorepo-multi-app → web-fullstack → frontend-app → backend-service → cli-tool → library → unknown
 *
 * @param input - 扫描基线（结构兼容 `ProjectScanReport`）
 */
export function detectProjectType(input: ProjectTypeInput): ProjectTypeResult {
    const evidence: ProjectTypeEvidence[] = [];
    const counts = languageCounts(input);
    const facts = buildFacts(input);
    const kinds = buildKinds(input);
    const routes = input.signals?.routes ?? [];
    const skeleton = input.signals?.skeleton ?? [];
    const configs = input.signals?.config ?? [];

    const frontendExt = hasAnyExtension(counts, FRONTEND_EXTENSIONS);
    const serverExt = hasAnyExtension(counts, SERVER_EXTENSIONS);
    const nodeExt = hasAnyExtension(counts, NODE_EXTENSIONS);
    const frontendDep = hasDep(facts, FRONTEND_DEPS);
    const serverDep = hasDep(facts, SERVER_DEPS);
    const hasBin = facts.has('has-bin');
    const hasWorkspaces = facts.has('has-workspaces');
    const hasDbConfig = configs.some((entry) =>
        (entry.keys ?? []).some((key) => /(jdbc|datasource|database|db\.|redis|mysql|postgres|mongo)/i.test(key)),
    );
    const distinctLanguages = [...counts.keys()].filter((ext) => SOURCE_EXTENSIONS.has(ext)).length;

    // ── legacy-web：传统服务端页面模板形态（JSP / ASP 等 + 传统路由）────
    // 判定门槛：必须有服务端页面模板扩展名（仅 web.xml 不足以断言为传统 Web，
    // 现代服务端项目也可能声明 web.xml）；传统路由文件作为增强证据。
    const jspExt = hasAnyExtension(counts, ['.jsp', '.jspf', '.asp', '.aspx', '.cshtml']);
    const routeFiles = routes.map((entry) => entry.file ?? '');
    const legacyRoute = routeFiles.find((file) => /(^|\/)(web\.xml|struts-config\.xml|.*-mappings\.xml)$/i.test(file));
    if (jspExt !== null) {
        evidence.push({
            signal: 'languages',
            target: jspExt,
            reason: '存在服务端页面模板文件（传统 Web 渲染形态）',
        });
        if (legacyRoute !== undefined) {
            evidence.push({
                signal: 'routes',
                target: legacyRoute,
                reason: '存在传统 Web 路由/部署描述文件（web.xml / struts-config / *-mappings）',
            });
        }
        if (kinds.size > 0) {
            evidence.push({
                signal: 'build',
                target: [...kinds].join(', '),
                reason: '存在构建描述文件',
            });
        }
        return { primary: 'legacy-web', confidence: evidence.length >= 2 ? 'high' : 'medium', evidence };
    }

    // ── monorepo-multi-app：workspaces 或多构建体系 + 多语言 ──────────
    if (hasWorkspaces || (kinds.size >= 2 && distinctLanguages >= 2)) {
        if (hasWorkspaces) {
            evidence.push({
                signal: 'build',
                target: 'package.json',
                reason: 'package.json 声明 workspaces（多包仓库）',
            });
        }
        if (kinds.size >= 2) {
            evidence.push({
                signal: 'build',
                target: [...kinds].slice(0, 4).join(', '),
                reason: `存在 ${kinds.size} 套构建描述（多应用/多语言）`,
            });
        }
        if (distinctLanguages >= 2) {
            evidence.push({
                signal: 'languages',
                target: `${distinctLanguages} 种源码扩展名`,
                reason: '源码扩展名跨越多种语言',
            });
        }
        return { primary: 'monorepo-multi-app', confidence: hasWorkspaces ? 'high' : 'medium', evidence };
    }

    // ── web-fullstack：前端形态 + 服务端形态并存 ─────────────────────
    const frontendSignal = frontendExt !== null || frontendDep !== null;
    const serverSignal = serverExt !== null || serverDep !== null || routes.length > 0 || skeleton.length > 0 || hasDbConfig;
    if (frontendSignal && serverSignal) {
        evidence.push({
            signal: frontendDep !== null ? 'build' : 'languages',
            target: frontendDep ?? frontendExt ?? '',
            reason: '存在前端框架依赖或页面/组件源码',
        });
        evidence.push({
            signal: routes.length > 0 ? 'routes' : serverExt !== null ? 'languages' : serverDep !== null ? 'build' : hasDbConfig ? 'config' : 'skeleton',
            target: routes[0]?.file ?? serverExt ?? serverDep ?? (hasDbConfig ? '数据源配置键名' : skeleton[0]?.path ?? ''),
            reason: '存在服务端实现信号（路由 / 服务端语言 / 服务端框架依赖 / 数据源配置 / 源码骨架）',
        });
        return { primary: 'web-fullstack', confidence: evidence.length >= 2 ? 'high' : 'medium', evidence };
    }

    // ── frontend-app：仅前端形态 ──────────────────────────────────────
    if (frontendSignal) {
        evidence.push({
            signal: frontendDep !== null ? 'build' : 'languages',
            target: frontendDep ?? frontendExt ?? '',
            reason: '存在前端框架依赖或页面/组件源码，且无服务端实现信号',
        });
        if (kinds.has('npm')) {
            evidence.push({ signal: 'build', target: 'package.json', reason: '存在 npm 构建描述文件' });
        }
        return { primary: 'frontend-app', confidence: 'medium', evidence };
    }

    // ── backend-service：服务端形态（无前端） ─────────────────────────
    if (serverSignal) {
        if (serverExt !== null) {
            evidence.push({
                signal: 'languages',
                target: serverExt,
                reason: '存在服务端语言源码且无前端形态信号',
            });
        }
        if (serverDep !== null) {
            evidence.push({ signal: 'build', target: `dep:${serverDep}`, reason: '依赖清单含服务端框架' });
        }
        if (routes.length > 0) {
            evidence.push({ signal: 'routes', target: routes[0]?.file ?? '', reason: '存在路由声明文件' });
        }
        if (skeleton.length > 0) {
            evidence.push({ signal: 'skeleton', target: skeleton[0]?.path ?? '', reason: skeleton[0]?.shape ?? '存在标准源码骨架' });
        }
        if (hasDbConfig) {
            evidence.push({ signal: 'config', target: configs[0]?.file ?? '', reason: '配置键名含数据源类别' });
        }
        return { primary: 'backend-service', confidence: evidence.length >= 2 ? 'high' : 'medium', evidence };
    }

    // ── cli-tool / library：Node 形态 ────────────────────────────────
    if (kinds.has('npm') && nodeExt !== null) {
        if (hasBin) {
            evidence.push({ signal: 'build', target: 'package.json', reason: 'package.json 声明 bin（可执行命令行入口）' });
            evidence.push({ signal: 'languages', target: nodeExt, reason: '存在 JS/TS 源码且无页面与服务端信号' });
            return { primary: 'cli-tool', confidence: 'high', evidence };
        }
        evidence.push({ signal: 'build', target: 'package.json', reason: 'package.json 未声明 bin（非可执行入口）' });
        evidence.push({ signal: 'languages', target: nodeExt, reason: '存在 JS/TS 源码且无页面与服务端信号' });
        return { primary: 'library', confidence: 'medium', evidence };
    }

    // ── 兜底：unknown（无决定性信号，或仅有单一弱信号） ───────────────
    if (facts.size > 0 || distinctLanguages > 0) {
        evidence.push({
            signal: facts.size > 0 ? 'build' : 'languages',
            target: facts.size > 0 ? '构建描述事实' : `${distinctLanguages} 种源码扩展名`,
            reason: '仅命中弱信号，不足以确定项目形态',
        });
    }
    return { primary: 'unknown', confidence: 'low', evidence };
}
