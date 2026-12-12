/**
 * 技能覆盖矩阵与覆盖清单（`skill-coverage-matrix` 能力的单一实现）。
 *
 * 三部分职责：
 *   1. 维度定义（8 个）：分域单位 + 每维度关注点清单 + 执行者；
 *   2. 覆盖矩阵：项目类型 → 维度适用性（纯函数，确定性）；
 *   3. 覆盖清单：`.iagent/skill-coverage.json` 的读写与复核（`iagent skills --json` 消费）。
 *
 * 纯逻辑部分（矩阵 / 复核）无 I/O，便于单测；读写部分只做文件操作且失败不抛出。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { IAGENT_DIR_NAME } from './project-config.js';
import { PROJECT_TYPES, type ProjectType, type ProjectTypeConfidence } from './project-type.js';

/** 维度 id（8 个；单一源） */
export const SKILL_DIMENSIONS = [
    'domain',
    'architecture',
    'data-contracts',
    'frontend',
    'service',
    'integration',
    'testing',
    'build-release',
] as const;

export type SkillDimensionId = (typeof SKILL_DIMENSIONS)[number];

/** 维度执行者：两个生成侧技能或编排内联 */
export type DimensionOwner = 'frontend-skill-gen' | 'backend-skill-gen' | 'project-init';

/** 维度定义 */
export interface SkillDimension {
    id: SkillDimensionId;
    label: string;
    /** 覆盖内容（一句话） */
    scope: string;
    owner: DimensionOwner;
    /** 关注点（该维度内必须逐条回答的检查项，≥2 条） */
    focusPoints: string[];
}

/** 8 维度定义（顺序即生成与展示顺序） */
export const SKILL_DIMENSION_DEFS: readonly SkillDimension[] = [
    {
        id: 'domain',
        label: '领域模型与业务规则',
        scope: '术语、核心实体、业务规则与不变量、关键状态机',
        owner: 'project-init',
        focusPoints: [
            '核心术语表（逐条给定义与源码锚点；无则写「无新术语」）',
            '核心实体与聚合边界（字段级：名称 / 类型 / 必填 / 约束）',
            '业务规则与不变量（触发条件 / 校验位置 / 违反后果）',
            '关键状态机（状态集合 / 允许迁移 / 禁止迁移）',
            '不可逆决策（满足三条件时提议 ADR）',
        ],
    },
    {
        id: 'architecture',
        label: '架构与模块边界',
        scope: '分层、模块职责、依赖方向、接口深度与接缝',
        owner: 'project-init',
        focusPoints: [
            '分层结构（层名 / 目录 / 职责，逐层给目录锚点）',
            '模块边界与依赖方向（禁止的反向依赖逐条列出）',
            '删除测试结论：只写「删除后复杂度回升」的模块，禁止目录树罗列',
            '接口深度与接缝（对外接口 / 可替换点 / 单适配器不算真实接缝）',
            '高频变更模块（近期提交热点，优先写入）',
        ],
    },
    {
        id: 'data-contracts',
        label: '数据与接口契约',
        scope: '存储结构、API/RPC/CLI 的请求响应契约、迁移约定',
        owner: 'project-init',
        focusPoints: [
            '存储结构（表/集合/文件的字段、类型、可空性、索引与约束）',
            '数据访问方式（SQL / ORM / 文件读写，逐条给调用点）',
            '对外契约清单（API / RPC / CLI 子命令与参数）',
            '字段级请求/响应契约（字段 / 类型 / 必填 / 默认值 / 校验）',
            '契约变更与迁移约定（版本策略 / 兼容规则 / 弃用流程）',
        ],
    },
    {
        id: 'frontend',
        label: '前端实现',
        scope: '页面骨架、组件、交互、设计令牌、文案与 i18n、表格分页弹窗',
        owner: 'frontend-skill-gen',
        focusPoints: [
            '页面骨架与布局分区（页面 / 路由 / 导航方式，逐条给文件锚点）',
            '常用组件与控件库用法（选择框 / 下拉 / 复选框 / tree / 单选框，不适用须给依据）',
            '表格与列表（列定义 / 数据绑定 / 空态与错误态）',
            '分页（页大小常量 / 参数形态 / 翻页重置语义）',
            '弹窗（遮罩 / 关闭方式 / 主页面与弹窗间数据交换）',
            '设计令牌与主题（颜色 / 间距 / 圆角，禁止硬编码）',
            '文案与 i18n（文案真源 / 新增文案流程）',
            '前后端交互（请求封装 / 数据获取与提交 / 错误处理）',
        ],
    },
    {
        id: 'service',
        label: '服务端实现',
        scope: '请求处理、事务、校验、鉴权落点、错误处理',
        owner: 'backend-skill-gen',
        focusPoints: [
            '请求入口分层（控制器 / 命令 / 路由 → 业务 → 数据访问，逐层给锚点）',
            '参数接收与校验落点（校验位置 / 方式 / 失败响应形态）',
            '业务处理与事务边界（事务开启位置 / 回滚条件）',
            '鉴权与权限判定落点（认证方式 / 判定位置 / 越权防护）',
            '错误处理与错误码约定（异常类型 / 统一响应 / 日志落点）',
            '外部依赖调用方式（超时 / 重试 / 降级）',
        ],
    },
    {
        id: 'integration',
        label: '外部集成',
        scope: '三方库、HTTP/RPC/MQ/缓存/定时任务、重试与超时',
        owner: 'project-init',
        focusPoints: [
            '三方库清单（名称 / 版本 / 用途，只写源码确有 import 的）',
            'HTTP / RPC 出站调用（地址来源 / 超时 / 重试 / 失败处理）',
            '消息队列 / 事件（生产与消费位置 / 幂等策略）',
            '缓存（键设计 / 失效策略 / 一致性处理）',
            '定时任务与批处理（触发方式 / 幂等 / 失败恢复）',
        ],
    },
    {
        id: 'testing',
        label: '测试策略',
        scope: '框架、层级、fixture、mock、断言与命名约定',
        owner: 'project-init',
        focusPoints: [
            '测试框架与运行命令（框架 / 版本 / 收集路径）',
            '测试层级划分（单元 / 集成 / 端到端，各自目录与命名）',
            'fixture 与测试数据（构造方式 / 隔离策略）',
            'mock 与打桩方式（框架 / 边界 / 禁止破坏真实性的做法）',
            '断言风格与命名约定（断言库 / 用例命名）',
            '不测清单（不可测或明确不测的区域与理由）',
        ],
    },
    {
        id: 'build-release',
        label: '构建与发布',
        scope: '构建命令、环境变量类别、打包、版本与发布流程',
        owner: 'project-init',
        focusPoints: [
            '构建命令与产物形态（命令 / 输出目录 / 清理规则）',
            '环境变量与配置类别（只看键名，MUST NOT 记录取值）',
            '打包与分发（打包工具 / 产物格式 / 需要排除的内容）',
            '版本策略（版本号来源 / 递增规则 / 变更日志）',
            '发布流程与门禁（CI 步骤 / 必需检查 / 回滚方式）',
        ],
    },
];

/** 维度 id → 定义 */
export const SKILL_DIMENSION_MAP: ReadonlyMap<SkillDimensionId, SkillDimension> = new Map(
    SKILL_DIMENSION_DEFS.map((dim) => [dim.id, dim]),
);

/**
 * 取某维度的关注点清单（未知维度返回空数组）。
 *
 * 供 `project-skills.ts` 的完整性校验核对「关注点逐条回答」使用 ——
 * 关注点单一源在此，MUST NOT 在校验侧另立副本。
 */
export function focusPointsOfDimension(id: string | null | undefined): readonly string[] {
    if (typeof id !== 'string') return [];
    return SKILL_DIMENSION_MAP.get(id as SkillDimensionId)?.focusPoints ?? [];
}

/** 维度适用性 */
export type DimensionApplicability = 'applicable' | 'not-applicable' | 'conditional';

/** 矩阵单元 */
export interface DimensionPlan {
    id: SkillDimensionId;
    status: DimensionApplicability;
    owner: DimensionOwner;
    focusPoints: string[];
    /** 判定依据（not-applicable 必填） */
    reason?: string;
}

/** 覆盖矩阵结果 */
export interface CoveragePlan {
    /** 输入的项目类型（未知时为 unknown） */
    projectType: ProjectType;
    /** 是否为未知类型回退的通用维度集 */
    fallback: boolean;
    /** 逐维度计划（顺序与 SKILL_DIMENSION_DEFS 一致） */
    dimensions: DimensionPlan[];
    /** 判定期告警（非阻断；如 monorepo 并集冲突、并集输入缺失降级） */
    warnings: string[];
}

/** 按项目类型给出维度适用性表（纯数据；缺省为 conditional） */
const APPLICABILITY: Record<Exclude<ProjectType, 'unknown'>, Partial<Record<SkillDimensionId, { status: DimensionApplicability; reason?: string }>>> = {
    'cli-tool': {
        domain: { status: 'applicable' },
        architecture: { status: 'applicable' },
        'data-contracts': { status: 'applicable' },
        frontend: { status: 'not-applicable', reason: '无页面 / 路由 / UI 框架依赖信号（CLI 工具）' },
        service: { status: 'conditional', reason: '视是否存在长驻服务进程或 HTTP 入口' },
        integration: { status: 'applicable' },
        testing: { status: 'applicable' },
        'build-release': { status: 'applicable' },
    },
    library: {
        domain: { status: 'applicable' },
        architecture: { status: 'applicable' },
        'data-contracts': { status: 'applicable', reason: '退化为公共 API 契约' },
        frontend: { status: 'not-applicable', reason: '库项目无页面与 UI 信号' },
        service: { status: 'not-applicable', reason: '库项目无请求入口' },
        integration: { status: 'applicable' },
        testing: { status: 'applicable' },
        'build-release': { status: 'applicable' },
    },
    'frontend-app': {
        domain: { status: 'applicable' },
        architecture: { status: 'applicable' },
        'data-contracts': { status: 'conditional', reason: '视是否有后端契约或本地持久化' },
        frontend: { status: 'applicable' },
        service: { status: 'not-applicable', reason: '纯前端应用无服务端实现' },
        integration: { status: 'applicable' },
        testing: { status: 'applicable' },
        'build-release': { status: 'applicable' },
    },
    'backend-service': {
        domain: { status: 'applicable' },
        architecture: { status: 'applicable' },
        'data-contracts': { status: 'applicable' },
        frontend: { status: 'conditional', reason: '视是否含静态资源或模板渲染' },
        service: { status: 'applicable' },
        integration: { status: 'applicable' },
        testing: { status: 'applicable' },
        'build-release': { status: 'applicable' },
    },
    'web-fullstack': {
        domain: { status: 'applicable' },
        architecture: { status: 'applicable' },
        'data-contracts': { status: 'applicable' },
        frontend: { status: 'applicable' },
        service: { status: 'applicable' },
        integration: { status: 'conditional', reason: '视是否确有外部集成信号' },
        testing: { status: 'applicable' },
        'build-release': { status: 'applicable' },
    },
    'monorepo-multi-app': {
        domain: { status: 'conditional', reason: '各 app 的领域可能不同，按 app 分节' },
        architecture: { status: 'applicable' },
        'data-contracts': { status: 'conditional' },
        frontend: { status: 'conditional' },
        service: { status: 'conditional' },
        integration: { status: 'conditional' },
        testing: { status: 'applicable' },
        'build-release': { status: 'applicable' },
    },
    'legacy-web': {
        domain: { status: 'applicable' },
        architecture: { status: 'applicable' },
        'data-contracts': { status: 'applicable' },
        frontend: { status: 'applicable' },
        service: { status: 'applicable' },
        integration: { status: 'conditional' },
        testing: { status: 'conditional', reason: '视是否存在测试目录或测试文件探针' },
        'build-release': { status: 'applicable' },
    },
};

/** 适用性强弱（并集取最大：任一 app 判适用即适用） */
const APPLICABILITY_RANK: Record<DimensionApplicability, number> = {
    applicable: 3,
    conditional: 2,
    'not-applicable': 1,
};

/** monorepo 的单 app 判定输入（最小形状；与 `ProjectTypeResult` 兼容） */
export interface CoverageApp {
    /** app 标识（相对路径或包名，用于告警与报告） */
    name: string;
    projectType: ProjectType;
}

/**
 * monorepo 多 app 并集：逐维度取各 app 判定的**最大值**（任一 app 适用即适用）。
 *
 * 判定冲突（同一维度既有 `applicable` 又有 `not-applicable`）时取证据更强的判定
 * （即 `applicable`）并记 WARN；`conditional` 参与并集时不会盖过 `applicable`。
 */
function unionCoverage(apps: readonly CoverageApp[]): { table: Partial<Record<SkillDimensionId, { status: DimensionApplicability; reason?: string }>>; warnings: string[] } {
    const warnings: string[] = [];
    const table: Partial<Record<SkillDimensionId, { status: DimensionApplicability; reason?: string }>> = {};
    const perDimension = new Map<SkillDimensionId, { status: DimensionApplicability; owners: Map<DimensionApplicability, string[]> }>();
    for (const app of apps) {
        const plan = resolveCoverage(app.projectType);
        for (const dim of plan.dimensions) {
            const existing = perDimension.get(dim.id);
            if (existing === undefined) {
                perDimension.set(dim.id, { status: dim.status, owners: new Map([[dim.status, [app.name]]]) });
                continue;
            }
            const owners = existing.owners.get(dim.status) ?? [];
            owners.push(app.name);
            existing.owners.set(dim.status, owners);
            if (APPLICABILITY_RANK[dim.status] > APPLICABILITY_RANK[existing.status]) {
                existing.status = dim.status;
            }
        }
    }
    for (const dim of SKILL_DIMENSION_DEFS) {
        const entry = perDimension.get(dim.id);
        if (entry === undefined) {
            table[dim.id] = { status: 'conditional', reason: '并集输入缺少该维度判定' };
            continue;
        }
        const cell: { status: DimensionApplicability; reason?: string } = { status: entry.status };
        const applicableApps = entry.owners.get('applicable') ?? [];
        const notApplicableApps = entry.owners.get('not-applicable') ?? [];
        // 真正的冲突是「某 app 判适用、另一 app 判不适用」；conditional 与 applicable 并存不算冲突
        if (applicableApps.length > 0 && notApplicableApps.length > 0) {
            cell.reason = `按各 app 判定并集（适用：${applicableApps.join(' / ')}；不适用：${notApplicableApps.join(' / ')}）`;
            warnings.push(
                `monorepo 维度「${dim.id}」判定冲突（适用：${applicableApps.join(' / ')}；不适用：${notApplicableApps.join(' / ')}）：已取较强判定 ${entry.status}`,
            );
        } else if (entry.status === 'not-applicable') {
            cell.reason = `各 app 均不适用（${notApplicableApps.join(' / ')}）`;
        } else if (entry.status === 'applicable') {
            cell.reason = `按各 app 判定并集（${applicableApps.join(' / ')} 判为适用）`;
        }
        table[dim.id] = cell;
    }
    return { table, warnings };
}

/**
 * 解析覆盖矩阵（纯函数）。
 *
 * `unknown` 返回通用维度集（全部 `conditional` + `fallback=true`），
 * MUST NOT 阻断蒸馏 —— 调用方据此逐维度按证据决定是否生成。
 *
 * `monorepo-multi-app` 传入 `apps` 时按各 app 判定取**并集**（任一 app 适用即适用），
 * 冲突记 `warnings`；未传 `apps` 时退化为静态表并记 WARN（无法计算并集）。
 *
 * @param projectType - 项目类型（`null` / `undefined` 视为 unknown）
 * @param apps - monorepo 的单 app 判定结果（其余类型忽略）
 */
export function resolveCoverage(
    projectType: ProjectType | null | undefined,
    apps?: readonly CoverageApp[],
): CoveragePlan {
    if (projectType === null || projectType === undefined || projectType === 'unknown') {
        return {
            projectType: 'unknown',
            fallback: true,
            warnings: [],
            dimensions: SKILL_DIMENSION_DEFS.map((dim) => ({
                id: dim.id,
                status: 'conditional' as const,
                owner: dim.owner,
                focusPoints: [...dim.focusPoints],
                reason: '项目类型未知：按证据逐维度判定适用性',
            })),
        };
    }
    const warnings: string[] = [];
    let table: Partial<Record<SkillDimensionId, { status: DimensionApplicability; reason?: string }>>;
    if (projectType === 'monorepo-multi-app' && apps !== undefined && apps.length > 0) {
        const unioned = unionCoverage(apps);
        table = unioned.table;
        warnings.push(...unioned.warnings);
    } else {
        if (projectType === 'monorepo-multi-app') {
            warnings.push('monorepo 未提供各 app 判定结果：退化为静态矩阵（无法计算并集）');
        }
        table = APPLICABILITY[projectType];
    }
    return {
        projectType,
        fallback: false,
        warnings,
        dimensions: SKILL_DIMENSION_DEFS.map((dim) => {
            const cell = table[dim.id] ?? { status: 'conditional' as const };
            const plan: DimensionPlan = {
                id: dim.id,
                status: cell.status,
                owner: dim.owner,
                focusPoints: [...dim.focusPoints],
            };
            if (cell.reason !== undefined) {
                plan.reason = cell.reason;
            }
            return plan;
        }),
    };
}

// ── 覆盖清单（.iagent/skill-coverage.json） ─────────────────────────

/** 覆盖清单文件名（`.iagent/` 下，本机产物，不入库） */
export const COVERAGE_FILE_NAME = 'skill-coverage.json';

/** 覆盖清单版本 */
export const COVERAGE_VERSION = 1;

/** 维度落盘状态 */
export type CoverageDimensionStatus = 'generated' | 'not-applicable' | 'skipped' | 'failed' | 'legacy';

/** 覆盖清单中的单维度记录 */
export interface CoverageDimensionRecord {
    id: SkillDimensionId;
    status: CoverageDimensionStatus;
    /** 生成的技能文件（项目相对 posix 路径）；status=generated 时必填 */
    path?: string;
    /** 不适用 / 跳过 / 失败的原因 */
    reason?: string;
}

/** 覆盖清单 */
export interface SkillCoverage {
    version: number;
    projectType: ProjectType;
    confidence: ProjectTypeConfidence;
    generatedAt: string;
    dimensions: CoverageDimensionRecord[];
}

/** 覆盖清单的项目相对路径 */
export function coverageFilePath(projectRoot: string, sep = path.sep): string {
    return path.join(projectRoot, IAGENT_DIR_NAME, COVERAGE_FILE_NAME.replace('/', sep));
}

/** 覆盖清单的项目相对展示路径（正斜杠） */
export const COVERAGE_RELATIVE_PATH = `${IAGENT_DIR_NAME}/${COVERAGE_FILE_NAME}`;

/**
 * 覆盖清单**对账**（纯函数）：以磁盘产物校正 `generated`，保留既有证据结论。
 *
 * 这是覆盖清单在生产路径上的确定性实现（`iagent skills --sync-coverage` 调用）。
 * 关键取舍 —— 代码只能证明「文件存在」，不能证明「该维度经探测不适用」：
 *
 *   - `generated`：**以磁盘为准**（有产物即 `generated` 并给出 `path`；产物消失则撤销）；
 *   - `not-applicable` / `skipped` / `failed` / `legacy`：**只从既有清单继承**，
 *     因为这些状态携带探测依据 / 跳过理由，代码 MUST NOT 凭空合成
 *     （矩阵的 `not-applicable` 是类型级依据，由 `reviewCoverage` 直接消费矩阵，无需写入清单）；
 *   - 其余情况不写记录 → 由复核按矩阵判 `missing`，缺口因此真实可见（MUST NOT 自证清白）。
 *
 * @param projectType - 项目类型判定结论（缺失时 `unknown`）
 * @param confidence - 置信度（缺失时为 `low`）
 * @param skills - 技能枚举结果（用 `dimension` 字段与存在性判定）
 * @param previous - 既有覆盖清单（提供证据结论；缺失时为 null）
 * @param apps - monorepo 的单 app 判定结果（可选；用于并集）
 * @param generatedAt - 落盘时间（ISO；调用方注入以保证可测）
 */
export function reconcileCoverage(
    projectType: ProjectType | null | undefined,
    confidence: ProjectTypeConfidence | null | undefined,
    skills: readonly CoverageSkillLike[],
    previous: SkillCoverage | null = null,
    generatedAt: string = new Date().toISOString(),
): SkillCoverage {
    const type: ProjectType = projectType ?? 'unknown';
    const pathByDimension = new Map<SkillDimensionId, string>();
    for (const skill of skills) {
        if (!skill.exists) continue;
        const dimension = classifySkillDimension(skill);
        if (dimension === null) continue;
        if (!pathByDimension.has(dimension) && typeof skill.path === 'string') {
            pathByDimension.set(dimension, skill.path);
        }
    }
    const inherited = new Map<SkillDimensionId, CoverageDimensionRecord>();
    for (const record of previous?.dimensions ?? []) {
        // 只继承「非 generated」状态：generated 必须由磁盘重新证明
        if (record.status !== 'generated') {
            inherited.set(record.id, record);
        }
    }
    const dimensions: CoverageDimensionRecord[] = [];
    for (const dim of SKILL_DIMENSIONS) {
        const path = pathByDimension.get(dim);
        if (path !== undefined) {
            dimensions.push({ id: dim, status: 'generated', path });
            continue;
        }
        const record = inherited.get(dim);
        // 产物已消失时，继承的「不适用 / 跳过 / 失败」仍保留其证据理由；
        // 但仅在确有理由时保留（无理由的记录无从核对，按未决处理）
        if (record !== undefined && typeof record.reason === 'string' && record.reason.length > 0) {
            dimensions.push({ ...record });
        }
    }
    return {
        version: COVERAGE_VERSION,
        projectType: type,
        confidence: confidence ?? 'low',
        generatedAt,
        dimensions,
    };
}

/**
 * 写出覆盖清单（整体覆盖；失败只返回 WARN 文本，MUST NOT 抛出）。
 *
 * 维度顺序按 `SKILL_DIMENSIONS` 固定排列（同一结论必得同一字节内容）。
 *
 * @returns 失败时的 WARN 文本；成功返回 null
 */
export function writeCoverage(projectRoot: string, coverage: SkillCoverage): string | null {
    const order = new Map<SkillDimensionId, number>(SKILL_DIMENSIONS.map((id, index) => [id, index]));
    const normalized: SkillCoverage = {
        version: COVERAGE_VERSION,
        projectType: coverage.projectType,
        confidence: coverage.confidence,
        generatedAt: coverage.generatedAt,
        dimensions: [...coverage.dimensions]
            .filter((item) => order.has(item.id))
            .sort((left, right) => (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0)),
    };
    try {
        const target = coverageFilePath(projectRoot);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
        return null;
    } catch (error) {
        return `覆盖清单写入失败（已跳过，不影响蒸馏主流程）：${error instanceof Error ? error.message : String(error)}`;
    }
}

/**
 * 读取覆盖清单（缺失 / 不可解析 / 结构非法时返回 null，MUST NOT 抛出）。
 */
export function readCoverage(projectRoot: string): SkillCoverage | null {
    try {
        const target = coverageFilePath(projectRoot);
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
            return null;
        }
        const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as Record<string, unknown>;
        if (parsed === null || typeof parsed !== 'object') return null;
        const rawDimensions = Array.isArray(parsed.dimensions) ? parsed.dimensions : [];
        const dimensions: CoverageDimensionRecord[] = [];
        for (const item of rawDimensions) {
            if (item === null || typeof item !== 'object') continue;
            const record = item as Record<string, unknown>;
            const id = record.id;
            if (typeof id !== 'string' || !(SKILL_DIMENSIONS as readonly string[]).includes(id)) continue;
            const status = record.status;
            if (status !== 'generated' && status !== 'not-applicable' && status !== 'skipped' && status !== 'failed' && status !== 'legacy') {
                continue;
            }
            const entry: CoverageDimensionRecord = { id: id as SkillDimensionId, status };
            if (typeof record.path === 'string') entry.path = record.path;
            if (typeof record.reason === 'string') entry.reason = record.reason;
            dimensions.push(entry);
        }
        // projectType 必须收窄到已知类型集：非法取值一律降级 unknown（否则矩阵索引会越界）
        const projectType: ProjectType =
            typeof parsed.projectType === 'string' && (PROJECT_TYPES as readonly string[]).includes(parsed.projectType)
                ? (parsed.projectType as ProjectType)
                : 'unknown';
        const confidence =
            parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
                ? parsed.confidence
                : 'low';
        return {
            version: typeof parsed.version === 'number' ? parsed.version : COVERAGE_VERSION,
            projectType,
            confidence,
            generatedAt: typeof parsed.generatedAt === 'string' ? parsed.generatedAt : '',
            dimensions,
        };
    } catch {
        return null;
    }
}

/** 复核用的最小技能条目形状（与 `ProjectSkillEntry` 兼容） */
export interface CoverageSkillLike {
    name: string;
    path: string | null;
    exists: boolean;
    dimension?: string | null;
}

/** 覆盖复核结果 */
export interface CoverageReview {
    projectType: ProjectType;
    /** 期望生成且已生成的维度 */
    expected: SkillDimensionId[];
    /** 期望生成但缺失的维度 */
    missing: SkillDimensionId[];
    /** 判定不适用且有依据的维度 */
    notApplicable: SkillDimensionId[];
    /** 不在 8 维度集合内的存量技能名 */
    legacy: string[];
    /** 非阻断提示（清单缺失降级等） */
    notices: string[];
}

/**
 * 存量侧别技能名（维度化之前的历史形态）。
 *
 * `frontend-design` / `frontend-implement` 与维度化后的拆分命名**同名**，仅凭文件名
 * 无法区分两者；权威判据是 frontmatter `dimension` 字段（维度技能必填，见 C1）。
 * 本集合只约束「**无 `dimension` 字段**时的归类」：历史侧别产物 MUST 归入 `legacy`，
 * MUST NOT 计入 `expected` 或 `missing`。
 */
export const LEGACY_SIDE_SKILL_NAMES: ReadonlySet<string> = new Set([
    'frontend-design',
    'frontend-implement',
    'backend-design',
    'backend-implement',
]);

/**
 * 目录名是否对应维度文件主干（`<dimension>` / `<dimension>-design` / `<dimension>-implement`）。
 *
 * 纯命名约定映射：仅在 frontmatter 缺 `dimension` 字段时作为兜底推断使用。
 * 「无字段的历史侧别产物归 legacy」属覆盖策略，由 `reviewCoverage` 承担
 * （见 `LEGACY_SIDE_SKILL_NAMES`），MUST NOT 在此处混淆。
 */
export function dimensionOfSkillName(name: string): SkillDimensionId | null {
    for (const id of SKILL_DIMENSIONS) {
        if (name === id || name === `${id}-design` || name === `${id}-implement`) {
            return id;
        }
    }
    return null;
}

/**
 * 归类一个技能条目：维度技能（返回维度 id）或存量技能（返回 null → legacy）。
 *
 * 优先级（MUST 保持）：
 *   1. frontmatter `dimension` 字段合法 → 按字段归类（权威判据）；
 *   2. 无字段且名称属历史侧别形态 → `legacy`（MUST NOT 按文件名推断为维度）；
 *   3. 无字段的其他名称 → 按 `<dimension>` / `-design` / `-implement` 主干兜底推断。
 */
function classifySkillDimension(skill: CoverageSkillLike): SkillDimensionId | null {
    if (typeof skill.dimension === 'string' && (SKILL_DIMENSIONS as readonly string[]).includes(skill.dimension)) {
        return skill.dimension as SkillDimensionId;
    }
    if (LEGACY_SIDE_SKILL_NAMES.has(skill.name)) {
        return null;
    }
    return dimensionOfSkillName(skill.name);
}

/**
 * 覆盖复核（纯函数）：比对覆盖清单与技能枚举结果。
 *
 * - 清单缺失时降级为「按技能条目存在性 + WARN」，`missing` 留空（无法判定期望集）
 * - `legacy` 列出非维度技能（存量侧别技能或用户自建技能）
 */
export function reviewCoverage(
    coverage: SkillCoverage | null,
    skills: readonly CoverageSkillLike[],
): CoverageReview {
    const notices: string[] = [];
    const legacy: string[] = [];
    const presentDimensions = new Set<SkillDimensionId>();
    for (const skill of skills) {
        const dimension = classifySkillDimension(skill);
        if (dimension !== null) {
            if (skill.exists) presentDimensions.add(dimension);
            continue;
        }
        legacy.push(skill.name);
    }
    legacy.sort();

    if (coverage === null) {
        notices.push('覆盖清单不存在或不可解析：按技能条目存在性复核（记 WARN，不阻断）');
        return {
            projectType: 'unknown',
            expected: [...presentDimensions].sort(),
            missing: [],
            notApplicable: [],
            legacy,
            notices,
        };
    }

    const plan = resolveCoverage(coverage.projectType);
    const expected: SkillDimensionId[] = [];
    const missing: SkillDimensionId[] = [];
    const notApplicable: SkillDimensionId[] = [];
    const recordById = new Map<SkillDimensionId, CoverageDimensionRecord>(
        coverage.dimensions.map((record) => [record.id, record]),
    );

    for (const dim of plan.dimensions) {
        const record = recordById.get(dim.id);
        const generatedOnDisk = presentDimensions.has(dim.id);
        if (dim.status === 'not-applicable' || record?.status === 'not-applicable') {
            notApplicable.push(dim.id);
            continue;
        }
        if (generatedOnDisk || record?.status === 'generated') {
            expected.push(dim.id);
            continue;
        }
        if (dim.status === 'applicable') {
            missing.push(dim.id);
            continue;
        }
        // conditional 且无产物：视为不适用（按证据判定），不报缺口
        notices.push(`维度「${dim.id}」为条件适用但未生成：请确认已有探测依据（非阻断）`);
    }

    return {
        projectType: coverage.projectType,
        expected,
        missing,
        notApplicable,
        legacy,
        notices,
    };
}
