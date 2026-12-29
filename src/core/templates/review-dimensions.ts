/**
 * 审查维度单一源（`review-dimensions` 能力的唯一实现）。
 *
 * 变更 `upgrade-review-multistage-dimensions` 引入：R1-R9 九维定义、适用性判定、
 * P0/P1/P2 分级规则与三阶段渲染函数全部在此维护一次。
 *
 * 消费方（`review` / `proposal-review` / `spec-explore` / `spec-propose` / `spec-apply`）
 * MUST 以插值引用本模块，MUST NOT 各自手写维度清单副本；维度定义变更只改此处。
 *
 * 纯逻辑部分（适用性判定）无 I/O，便于单测。
 */

import type { ProjectType } from '../project-type.js';
import {
    renderReviewStacksReference,
    resolveReviewStacks,
    type ReviewStackInput,
    type ReviewStackResolution,
} from './review-stacks.js';

/** 维度 id（R1-R9；单一源） */
export const REVIEW_DIMENSION_IDS = [
    'R1',
    'R2',
    'R3',
    'R4',
    'R5',
    'R6',
    'R7',
    'R8',
    'R9',
] as const;

export type ReviewDimensionId = (typeof REVIEW_DIMENSION_IDS)[number];

/** 分级（严重度） */
export const REVIEW_SEVERITY_IDS = ['P0', 'P1', 'P2'] as const;

export type ReviewSeverity = (typeof REVIEW_SEVERITY_IDS)[number];

/** 审查阶段（写入 review-report.md 的 stage 列） */
export const REVIEW_STAGES = ['design', 'implement', 'code'] as const;

export type ReviewStage = (typeof REVIEW_STAGES)[number];

/** 维度对当前项目的适用性 */
export const REVIEW_APPLICABILITIES = ['applicable', 'not-applicable', 'conditional'] as const;

export type ReviewApplicability = (typeof REVIEW_APPLICABILITIES)[number];

/** 维度定义 */
export interface ReviewDimension {
    /** 维度 id（R1-R9） */
    id: ReviewDimensionId;
    /** 中文名 */
    label: string;
    /** 覆盖内容（一句话） */
    scope: string;
    /** 检查项清单（逐条可判定；细则全文见 references/review-dimensions.md） */
    checks: readonly string[];
    /** 该维度缺陷的默认分级提示 */
    severityHint: ReviewSeverity;
}

/** 九个审查维度（顺序即呈现顺序；R5 数据安全与 R6 通用安全必须分列） */
export const REVIEW_DIMENSIONS: readonly ReviewDimension[] = [
    {
        id: 'R1',
        label: '正确性',
        scope: '逻辑错误、边界条件、空值与异常分支、状态机完整性',
        checks: [
            '分支与循环的边界条件（空集合 / 单元素 / 上界 / 下界）',
            '空值、缺省字段与可选链的处理路径',
            '异常分支：抛出点、捕获点、错误传播与最终响应',
            '状态流转的全集（含未知值兜底分支）',
            '并发与重入下的数据一致性',
        ],
        severityHint: 'P0',
    },
    {
        id: 'R2',
        label: '前端实现',
        scope: '页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n',
        checks: [
            '四状态覆盖：Loading → Empty → Error → Data',
            '表单校验（前后端双重）与错误提示形态',
            '表格列定义 / 数据绑定 / 分页参数与翻页重置语义',
            '弹窗打开与关闭、主页面与弹窗数据交换',
            '组件库用法与设计令牌（禁止硬编码颜色与间距）',
            '文案真源与 i18n 新增流程',
        ],
        severityHint: 'P1',
    },
    {
        id: 'R3',
        label: '后端服务',
        scope: '请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖',
        checks: [
            '分层是否越界（入口层不含业务逻辑、数据层不含业务判断）',
            '参数接收与校验落点（校验位置 / 失败响应形态）',
            '事务开启位置与回滚条件',
            '鉴权与权限判定落点',
            '统一异常与错误码约定、日志落点',
            '外部依赖调用的超时、重试与降级',
        ],
        severityHint: 'P1',
    },
    {
        id: 'R4',
        label: '数据库',
        scope: 'SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容',
        checks: [
            'SQL 是否参数化（禁止字符串拼接）',
            '字段与列名大小写、类型与约束一致性',
            '事务边界与并发更新（版本号 / 锁）',
            '批量操作的批次大小与失败处理',
            '新增查询的索引影响评估',
            '表结构变更的迁移脚本与回滚方案',
        ],
        severityHint: 'P1',
    },
    {
        id: 'R5',
        label: '数据安全',
        scope: '数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制',
        checks: [
            '敏感字段识别与分类（身份、联系方式、凭证类）',
            '输出与导出路径的脱敏（页面 / 接口 / 文件）',
            '日志与异常信息是否记录敏感明文',
            '最小必要原则：查询是否过滤用户可见数据范围（数据级越权）',
            '存储加密与密钥来源（只查位置与方式，不记录取值）',
            '数据生命周期：保留、归档与删除的可核查性',
        ],
        severityHint: 'P0',
    },
    {
        id: 'R6',
        label: '通用安全',
        scope: '注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理',
        checks: [
            '注入类：SQL / 命令 / 模板 / 表达式注入',
            '越权与认证：水平越权、垂直越权、鉴权旁路',
            'CSRF / XSS / SSRF 与开放重定向',
            '反序列化与不安全依赖版本',
            '凭据与密钥：禁止硬编码、禁止写入日志或仓库',
            '不可信输入的信任边界（外部输入一律视为不可信）',
        ],
        severityHint: 'P0',
    },
    {
        id: 'R7',
        label: '性能',
        scope: '循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略',
        checks: [
            '循环内数据库 / 缓存 / 远程调用',
            '重复计算与可缓存结果',
            '集合初始容量与大数据量遍历',
            '不必要的对象创建与拷贝',
            '缓存键设计与失效策略',
        ],
        severityHint: 'P1',
    },
    {
        id: 'R8',
        label: '可维护性与规范',
        scope: '命名、职责单一、重复代码、魔法值、规范符合度与文档一致性',
        checks: [
            '命名见名知意、与既有代码风格一致',
            '方法职责单一、圈复杂度可控',
            '重复代码与可复用抽离机会',
            '魔法数字与硬编码常量',
            '项目规范符合度（分层、目录、单一真源约定）',
        ],
        severityHint: 'P2',
    },
    {
        id: 'R9',
        label: '兼容性',
        scope: '运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容',
        checks: [
            '运行时 / 语言版本特性约束',
            '浏览器兼容级别（如项目声明）',
            '数据库方言与分页 / 序列等方言差异',
            '对外契约向后兼容（字段增删、默认值、弃用流程）',
            '配置项兼容（新增必填参数的风险）',
        ],
        severityHint: 'P1',
    },
];

/** 维度 id → 定义 */
export const REVIEW_DIMENSION_MAP: ReadonlyMap<ReviewDimensionId, ReviewDimension> = new Map(
    REVIEW_DIMENSIONS.map((dimension) => [dimension.id, dimension]),
);

/** 分级定义（单一源） */
export const REVIEW_SEVERITIES: readonly { id: ReviewSeverity; label: string; meaning: string; blocking: string }[] = [
    {
        id: 'P0',
        label: '必须修复',
        meaning: '正确性缺陷、可被利用的安全漏洞、数据安全违规',
        blocking: 'design / implement / code 三阶段均阻断',
    },
    {
        id: 'P1',
        label: '应当修复',
        meaning: '性能退化、规范违反、契约与兼容性风险',
        blocking: '仅 code 阶段阻断归档；design / implement 记录',
    },
    {
        id: 'P2',
        label: '建议改进',
        meaning: '可读性、简化机会',
        blocking: '全程仅记录，不阻断',
    },
];

/** 各阶段阻断阈值（单一源）：阶段 → 触发阻断的分级集合 */
export const REVIEW_STAGE_THRESHOLDS: Readonly<Record<ReviewStage, readonly ReviewSeverity[]>> = {
    design: ['P0'],
    implement: ['P0'],
    code: ['P0', 'P1'],
};

/** 维度细则 references 路径（主 SKILL 按需读取） */
export const REVIEW_DIMENSIONS_REFERENCE = 'references/review-dimensions.md';

/**
 * 逐维检查项细则全文（写入消费方技能的 `references/review-dimensions.md`）。
 *
 * 单一源生成，供 `review` / `spec-explore` / `spec-propose` / `spec-apply` 共用；
 * MUST NOT 在各技能内手写副本。
 */
export const REVIEW_DIMENSIONS_REFERENCE_FULL = `# 审查维度细则（R1-R9）

> 维度定义、适用性判定与分级规则的真源是 \`src/core/templates/review-dimensions.ts\`；
> 本文件是它的展开细则，供审查时按维度逐条核对。二者冲突时以代码单一源为准。

${renderReviewDimensions()}

## 分级与阻断

${renderReviewSeverities()}

## 逐维检查项

${REVIEW_DIMENSIONS.map((dimension) => `### ${dimension.id} ${dimension.label}

- **覆盖**：${dimension.scope}
- **默认分级**：${dimension.severityHint}
- **检查项**：
${dimension.checks.map((check) => `  - ${check}`).join('\n')}`).join('\n\n')}

## 证据与计级

- 每条发现 MUST 给出 \`文件:行\`（或制品章节锚点）与触发场景；无证据的发现不计级
- \`not-applicable\` 维度跳过检查、不计入分母、MUST NOT 判为缺陷
- 安全类发现只写 \`文件:行\`、漏洞类别、触发条件类别与修复方向，MUST NOT 写入可直接复现的攻击载荷

${renderReviewStacksReference()}
`;

/** 维度适用性计划单元 */
export interface ReviewDimensionPlan {
    id: ReviewDimensionId;
    status: ReviewApplicability;
    /** 判定依据（not-applicable / conditional 必填） */
    reason?: string;
}

/** 适用性判定结果 */
export interface ReviewApplicabilityPlan {
    /** 输入的项目类型（未知时为 unknown） */
    projectType: ProjectType;
    /** 是否为未知类型回退的通用维度集 */
    fallback: boolean;
    dimensions: ReviewDimensionPlan[];
    warnings: string[];
}

/** 适用性判定选项 */
export interface ReviewApplicabilityOptions {
    /** 基线缺失时的配置 context 文本（关键词回退判定） */
    contextText?: string;
    /** monorepo 的各 app 项目类型（取并集；未提供时退化为 static conditional） */
    apps?: readonly ProjectType[];
}

type ApplicabilityCell = { status: ReviewApplicability; reason?: string };

/**
 * 按项目类型给出维度适用性表（纯数据；缺省为 conditional）。
 *
 * 与 `skill-coverage.ts` 的矩阵分属两套语义：后者决定「要生成哪些项目技能」，
 * 本矩阵决定「审查要检查哪些面」。MUST NOT 合并。
 */
const APPLICABILITY: Record<Exclude<ProjectType, 'unknown'>, Partial<Record<ReviewDimensionId, ApplicabilityCell>>> = {
    'cli-tool': {
        R1: { status: 'applicable' },
        R2: { status: 'not-applicable', reason: '本地 CLI 无页面 / 路由 / UI 框架' },
        R3: { status: 'not-applicable', reason: '本地 CLI 无请求入口与服务端分层' },
        R4: { status: 'not-applicable', reason: '未探测到数据库信号' },
        R5: { status: 'applicable', reason: '配置文件与导出产物仍可能含敏感数据' },
        R6: { status: 'applicable' },
        R7: { status: 'applicable' },
        R8: { status: 'applicable' },
        R9: { status: 'applicable' },
    },
    library: {
        R1: { status: 'applicable' },
        R2: { status: 'not-applicable', reason: '库项目无页面与 UI 信号' },
        R3: { status: 'not-applicable', reason: '库项目无请求入口' },
        R4: { status: 'conditional', reason: '视是否存在数据访问或本地持久化' },
        R5: { status: 'conditional', reason: '视库是否处理敏感数据' },
        R6: { status: 'applicable' },
        R7: { status: 'applicable' },
        R8: { status: 'applicable' },
        R9: { status: 'applicable', reason: '对外 API 契约兼容性尤为关键' },
    },
    'frontend-app': {
        R1: { status: 'applicable' },
        R2: { status: 'applicable' },
        R3: { status: 'not-applicable', reason: '纯前端应用无服务端实现' },
        R4: { status: 'conditional', reason: '视是否存在后端契约或本地持久化' },
        R5: { status: 'applicable', reason: '前端展示与本地存储同样涉及敏感数据' },
        R6: { status: 'applicable' },
        R7: { status: 'applicable' },
        R8: { status: 'applicable' },
        R9: { status: 'applicable' },
    },
    'backend-service': {
        R1: { status: 'applicable' },
        R2: { status: 'conditional', reason: '视是否含静态资源或模板渲染' },
        R3: { status: 'applicable' },
        R4: { status: 'applicable' },
        R5: { status: 'applicable' },
        R6: { status: 'applicable' },
        R7: { status: 'applicable' },
        R8: { status: 'applicable' },
        R9: { status: 'applicable' },
    },
    'web-fullstack': {
        R1: { status: 'applicable' },
        R2: { status: 'applicable' },
        R3: { status: 'applicable' },
        R4: { status: 'applicable' },
        R5: { status: 'applicable' },
        R6: { status: 'applicable' },
        R7: { status: 'applicable' },
        R8: { status: 'applicable' },
        R9: { status: 'applicable' },
    },
    'monorepo-multi-app': {
        R1: { status: 'conditional', reason: '各 app 实现形态可能不同，按 app 判定' },
        R2: { status: 'conditional', reason: '视各 app 是否含前端形态' },
        R3: { status: 'conditional', reason: '视各 app 是否含服务端形态' },
        R4: { status: 'conditional', reason: '视各 app 是否含数据访问' },
        R5: { status: 'conditional', reason: '视各 app 是否处理敏感数据' },
        R6: { status: 'conditional' },
        R7: { status: 'conditional' },
        R8: { status: 'conditional' },
        R9: { status: 'conditional' },
    },
    'legacy-web': {
        R1: { status: 'applicable' },
        R2: { status: 'applicable' },
        R3: { status: 'applicable' },
        R4: { status: 'applicable' },
        R5: { status: 'applicable' },
        R6: { status: 'applicable' },
        R7: { status: 'applicable' },
        R8: { status: 'applicable' },
        R9: { status: 'applicable', reason: '旧运行时与旧浏览器兼容是高风险面' },
    },
};

/** 适用性强弱（并集取最大：任一 app 判适用即适用） */
const APPLICABILITY_RANK: Record<ReviewApplicability, number> = {
    applicable: 3,
    conditional: 2,
    'not-applicable': 1,
};

/**
 * 从配置 context 文本推断项目形态（基线缺失时的确定性回退）。
 *
 * 关键词判定只影响 R2 / R3 / R4 三处「形态相关」维度；其余维度保持 applicable。
 * 判定为弱信号：命中即视为 applicable，未命中保持 conditional 并记 WARN。
 */
function inferFromContext(contextText: string): {
    frontend: boolean;
    server: boolean;
    database: boolean;
} {
    const text = contextText.toLowerCase();
    return {
        frontend: /(前端|页面|组件|vue|react|angular|svelte|jsp|jsx|tsx|html)/.test(text),
        server: /(后端|服务端|server|controller|api 服务|微服务|spring|express|fastify|koa)/.test(text),
        database: /(数据库|database|\bdb\b|sql|mysql|postgres|oracle|sqlserver|redis|mongodb|表结构)/.test(text),
    };
}

/** 未知类型 + 无 context 时的通用回退集（全部 conditional） */
function fallbackPlan(projectType: ProjectType, warnings: string[]): ReviewApplicabilityPlan {
    return {
        projectType,
        fallback: true,
        warnings,
        dimensions: REVIEW_DIMENSIONS.map((dimension) => ({
            id: dimension.id,
            status: 'conditional' as const,
            reason: '项目类型未知：按证据逐维度判定适用性',
        })),
    };
}

/**
 * 判定审查维度对当前项目的适用性（纯函数）。
 *
 * 判定链（D6）：项目类型矩阵 → 基线缺失时用 `contextText` 关键词回退 →
 * 两者均不可得时全部 `conditional` 并记 WARN。
 *
 * monorepo-multi-app 传入 `apps` 时取各 app 判定的**并集**（任一 app 适用即适用，
 * 冲突取较强判定并记 WARN）；未传 `apps` 时退化为静态 conditional 并记 WARN。
 *
 * @param projectType 扫描基线 v3 的 `projectType`（`null` / `undefined` 视为 unknown）
 * @param options 回退上下文与 monorepo 各 app 判定
 */
export function resolveReviewApplicability(
    projectType: ProjectType | null | undefined,
    options: ReviewApplicabilityOptions = {},
): ReviewApplicabilityPlan {
    const type: ProjectType = projectType ?? 'unknown';
    const warnings: string[] = [];

    if (type === 'unknown') {
        if (options.contextText !== undefined && options.contextText.trim() !== '') {
            warnings.push('项目类型未知：已从配置 context 关键词推断形态（WARN）');
            return planFromContext(options.contextText, warnings);
        }
        warnings.push('项目类型与配置 context 均不可得：全部维度按 conditional 处理（WARN）');
        return fallbackPlan(type, warnings);
    }

    if (type === 'monorepo-multi-app') {
        if (options.apps !== undefined && options.apps.length > 0) {
            const union = unionApplicability(options.apps);
            warnings.push(...union.warnings);
            return {
                projectType: type,
                fallback: false,
                warnings,
                dimensions: REVIEW_DIMENSIONS.map((dimension) => {
                    const cell = union.table[dimension.id];
                    const plan: ReviewDimensionPlan = {
                        id: dimension.id,
                        status: cell?.status ?? 'conditional',
                    };
                    if (cell?.reason !== undefined) {
                        plan.reason = cell.reason;
                    }
                    return plan;
                }),
            };
        }
        warnings.push('monorepo 未提供各 app 判定结果：退化为静态矩阵（无法计算并集）');
    }

    const table = APPLICABILITY[type];
    return {
        projectType: type,
        fallback: false,
        warnings,
        dimensions: REVIEW_DIMENSIONS.map((dimension) => {
            const cell = table[dimension.id] ?? { status: 'conditional' as const };
            const plan: ReviewDimensionPlan = { id: dimension.id, status: cell.status };
            if (cell.reason !== undefined) {
                plan.reason = cell.reason;
            }
            return plan;
        }),
    };
}

/** 审查适用性计划选项：适用性选项 + 技术栈档案输入 */
export interface ReviewPlanOptions extends ReviewApplicabilityOptions {
    /** 技术栈派生输入（扫描基线 signals / contextText） */
    stackInput?: ReviewStackInput;
}

/** 审查适用性计划：维度适用性矩阵 + 技术栈审查档案合并结果 */
export interface ReviewPlan {
    applicability: ReviewApplicabilityPlan;
    stacks: ReviewStackResolution;
    /** 过滤 `not-applicable` 维度后的技术栈附加检查项 */
    stackChecks: Partial<Record<ReviewDimensionId, string[]>>;
    warnings: string[];
}

/**
 * 合并审查适用性矩阵与技术栈审查档案（纯函数，D2）。
 *
 * `not-applicable` 维度的栈检查项不计入计划；未知项目类型 / 未知栈沿用
 * `resolveReviewApplicability` / `resolveReviewStacks` 的回退与 WARN，不误判维度不适用。
 */
export function resolveReviewPlan(
    projectType: ProjectType | null | undefined,
    options: ReviewPlanOptions = {},
): ReviewPlan {
    const applicability = resolveReviewApplicability(projectType, options);
    const stackInput: ReviewStackInput =
        options.stackInput ??
        (options.contextText !== undefined ? { contextText: options.contextText } : {});
    const stacks = resolveReviewStacks(stackInput);
    const stackChecks: Partial<Record<ReviewDimensionId, string[]>> = {};
    for (const dimension of applicability.dimensions) {
        if (dimension.status === 'not-applicable') continue;
        const checks = stacks.checks[dimension.id];
        if (checks !== undefined && checks.length > 0) {
            stackChecks[dimension.id] = [...checks];
        }
    }
    return {
        applicability,
        stacks,
        stackChecks,
        warnings: [...applicability.warnings, ...stacks.warnings],
    };
}

/** context 关键词回退的判定 */
function planFromContext(contextText: string, warnings: string[]): ReviewApplicabilityPlan {
    const signals = inferFromContext(contextText);
    const decide = (hit: boolean, kind: string): ApplicabilityCell => {
        if (hit) return { status: 'applicable' };
        warnings.push(`context 未命中「${kind}」信号：按 conditional 处理（WARN）`);
        return { status: 'conditional', reason: `context 未命中${kind}信号` };
    };
    return {
        projectType: 'unknown',
        fallback: true,
        warnings,
        dimensions: REVIEW_DIMENSIONS.map((dimension) => {
            let cell: ApplicabilityCell;
            switch (dimension.id) {
                case 'R2':
                    cell = decide(signals.frontend, '前端');
                    break;
                case 'R3':
                    cell = decide(signals.server, '服务端');
                    break;
                case 'R4':
                    cell = decide(signals.database, '数据库');
                    break;
                default:
                    cell = { status: 'applicable' };
            }
            const plan: ReviewDimensionPlan = { id: dimension.id, status: cell.status };
            if (cell.reason !== undefined) plan.reason = cell.reason;
            return plan;
        }),
    };
}

/** monorepo 并集：逐维度取最大值（任一 app 适用即适用），冲突记 WARN */
function unionApplicability(apps: readonly ProjectType[]): {
    table: Partial<Record<ReviewDimensionId, ApplicabilityCell>>;
    warnings: string[];
} {
    const warnings: string[] = [];
    const table: Partial<Record<ReviewDimensionId, ApplicabilityCell>> = {};
    for (const dimension of REVIEW_DIMENSIONS) {
        let best: ReviewApplicability = 'not-applicable';
        const seen: ReviewApplicability[] = [];
        for (const appType of apps) {
            const perApp = resolveReviewApplicability(appType);
            const cell = perApp.dimensions.find((entry) => entry.id === dimension.id);
            const status = cell?.status ?? 'conditional';
            seen.push(status);
            if (APPLICABILITY_RANK[status] > APPLICABILITY_RANK[best]) {
                best = status;
            }
        }
        // 冲突 = 同一维度在本批 app 中同时出现 applicable 与 not-applicable（与顺序无关）
        const conflict = seen.includes('applicable') && seen.includes('not-applicable');
        if (conflict) {
            warnings.push(`${dimension.id} 在各 app 间判定冲突：取较强判定 ${best}（WARN）`);
        }
        table[dimension.id] = { status: best };
    }
    return { table, warnings };
}

/** 渲染维度骨架表（主 SKILL 使用；逐维细则见 references） */
export function renderReviewDimensions(): string {
    const rows = REVIEW_DIMENSIONS.map(
        (dimension) =>
            `| ${dimension.id} | ${dimension.label} | ${dimension.scope} | ${dimension.severityHint} |`,
    );
    return [
        '| 维度 | 名称 | 覆盖内容 | 默认分级 |',
        '| :--- | :--- | :--- | :--- |',
        ...rows,
    ].join('\n');
}

/** 渲染分级规则表 */
export function renderReviewSeverities(): string {
    const rows = REVIEW_SEVERITIES.map(
        (severity) =>
            `| ${severity.id} | ${severity.label} | ${severity.meaning} | ${severity.blocking} |`,
    );
    return ['| 分级 | 含义 | 判定范围 | 阻断 |', '| :--- | :--- | :--- | :--- |', ...rows].join('\n');
}

/** 阶段展示名 */
const STAGE_LABELS: Readonly<Record<ReviewStage, string>> = {
    design: '设计阶段',
    implement: '实现阶段',
    code: '代码阶段',
};

/** 阶段接入位置说明（单一源） */
const STAGE_ENTRY: Readonly<Record<ReviewStage, string>> = {
    design:
        '探索 1.5.5 流程最终确认门同轮呈现 + 提案 5.1.a 压缩自检：读取 `.iagent/scan-baseline.json` 的 `projectType` / `signals.languages` / `build[].facts`（缺失回退 `.iagent/config.yaml` 的 `context`），按 `resolveReviewPlan()` 解析适用性 + 技术栈审查档案，按栈附加检查项检查设计面（数据库表 / 事务 / 索引、API 契约、MVC 分层、鉴权与安全设计、依赖选型）；结论并入既有容器，MUST NOT 新增用户停点',
    implement: 'apply 批调度「批后收束」：批后编译检查通过后，仅审查本批改动文件（增量，禁止全量重扫），并应用命中的技术栈附加检查项',
    code: '实现验证桥之后执行 R1-R9 全量终审 + 命中的技术栈附加检查项，保留既有变更关联检测与提案↔实现一致性检查',
};

/**
 * 渲染某阶段的审查段（含维度骨架、阻断阈值与证据要求）。
 *
 * 三阶段消费同一维度源，只呈现接入位置、阈值与证据要求差异。
 */
export function renderReviewSection(stage: ReviewStage): string {
    const thresholds = REVIEW_STAGE_THRESHOLDS[stage]
        .map((severity) => `${severity}（${REVIEW_SEVERITIES.find((item) => item.id === severity)?.label ?? severity}）`)
        .join(' + ');
    const dimensionLines = REVIEW_DIMENSIONS.map(
        (dimension) => `- **${dimension.id} ${dimension.label}** — ${dimension.scope}`,
    );
    return [
        `**${STAGE_LABELS[stage]}审查（维度单一源 \`src/core/templates/review-dimensions.ts\`，细则见 \`${REVIEW_DIMENSIONS_REFERENCE}\`）**`,
        '',
        `- **接入位置**：${STAGE_ENTRY[stage]}`,
        `- **阻断阈值**：${thresholds} 阻断；其余分级仅记录`,
        '- **证据要求**：每条发现 MUST 带 `文件:行`（或制品章节锚点）与触发场景；无证据的发现不计级',
        '- **适用性**：`not-applicable` 维度不计入分母、不判缺陷；判定由 `resolveReviewApplicability()` 给出',
        '',
        '审查维度（R1-R9，逐维检查项见 references）：',
        '',
        ...dimensionLines,
    ].join('\n');
}
