/**
 * 探索分析规则单一源（变更 `improve-explore-analysis`）。
 *
 * 承载：
 *   - 中英文关键词表（1.2.2 新增/修改判定 + 1.4 类目 / 子类目 / 修饰词检测共用）；
 *   - 探索深度分级（轻量 / 标准 / 深度）确定性判定与渲染；
 *   - CodeGraph 查询复用纪律与 1.5.5 产物自检规则渲染。
 *
 * 供 `spec-explore.ts` 的 `EXPLORATION_PROTOCOL_FULL` / `GRILL_PLAYBOOK_FULL` /
 * `DEEP_ANALYSIS_FULL` 插值引用；MUST NOT 在其它模板中另写关键词 / 分级副本。
 */

/** 关键词类目条目 */
export interface ExploreKeywordCategory {
    /** 类目 / 子类目 / 修饰符标识 */
    id: string;
    /** 中文说明 */
    label: string;
    /** 关键词集合（英文 + 中文） */
    keywords: readonly string[];
}

/** Layer 1 类目关键词（触发分析类目） */
export const EXPLORE_KEYWORD_CATEGORIES: readonly ExploreKeywordCategory[] = [
    {
        id: 'Security',
        label: '安全',
        keywords: [
            'security', 'authentication', 'auth', 'login', 'password', 'token', 'session',
            'vulnerability', 'xss', 'sql injection', 'csrf', 'sanitization', 'validation',
            'sanitize', 'escape',
            '安全', '认证', '鉴权', '登录', '密码', '令牌', '会话', '漏洞', '注入', '校验', '转义', '脱敏',
        ],
    },
    {
        id: 'Architecture',
        label: '架构',
        keywords: [
            'architecture', 'refactor', 'restructure', 'migrate', 'move', 'rename', 'extract',
            'merge', 'split', 'component', 'module', 'service', 'api', 'endpoint', 'route',
            'call chain', 'dependency', 'integration',
            '架构', '重构', '迁移', '拆分', '合并', '组件', '模块', '服务', '接口', '路由', '调用链', '依赖', '集成',
        ],
    },
    {
        id: 'Business',
        label: '业务',
        keywords: [
            'business', 'workflow', 'process', 'flow', 'state', 'transition', 'rule', 'logic',
            'validation', 'trigger', 'event', 'handler', 'step', 'procedure',
            '业务', '流程', '状态', '流转', '规则', '逻辑', '校验', '触发', '事件', '处理', '步骤',
        ],
    },
    {
        id: 'Impact',
        label: '影响',
        keywords: [
            'impact', 'change', 'modify', 'update', 'delete', 'remove', 'add', 'replace',
            'rename', 'signature', 'parameter', 'return type', 'breaking',
            '影响', '变更', '修改', '更新', '删除', '移除', '新增', '替换', '重命名', '签名', '参数', '返回', '破坏',
        ],
    },
] as const;

/** Layer 2 子类目关键词（细化分析类型） */
export const EXPLORE_KEYWORD_SUB_CATEGORIES: readonly ExploreKeywordCategory[] = [
    {
        id: 'Security.InputValidation',
        label: '输入校验',
        keywords: ['input', 'validate', 'sanitize', 'escape', 'user input', 'form', 'request', 'parameter', '输入', '校验', '转义', '参数'],
    },
    {
        id: 'Security.Authentication',
        label: '认证',
        keywords: ['login', 'signin', 'authenticate', 'password', 'token', 'jwt', 'oauth', 'session', '登录', '认证', '密码', '令牌', '会话'],
    },
    {
        id: 'Security.DataFlow',
        label: '数据流',
        keywords: ['data flow', 'track', 'trace', 'source', 'sink', 'propagate', 'tainted', '数据流', '追踪', '溯源'],
    },
    {
        id: 'Architecture.CallChain',
        label: '调用链',
        keywords: ['call chain', 'caller', 'callee', 'invocation', 'dependency', 'reference', 'import', '调用链', '调用方', '被调', '依赖', '引用'],
    },
    {
        id: 'Architecture.DataFlow',
        label: '数据流（架构）',
        keywords: ['data flow', 'model', 'entity', 'dto', 'vo', 'database', 'query', 'dao', 'mapper', '数据流', '模型', '实体', '数据库', '查询'],
    },
    {
        id: 'Architecture.API',
        label: 'API',
        keywords: ['api', 'endpoint', 'route', 'handler', 'controller', 'request', 'response', '接口', '端点', '路由', '处理器', '控制器', '请求', '响应'],
    },
    {
        id: 'Business.StateTransition',
        label: '状态流转',
        keywords: ['state', 'transition', 'status', 'change', 'trigger', 'event', 'condition', '状态', '流转', '触发', '事件', '条件'],
    },
    {
        id: 'Business.Validation',
        label: '业务校验',
        keywords: ['validate', 'rule', 'check', 'constraint', 'requirement', 'condition', '校验', '规则', '约束', '需求', '条件'],
    },
] as const;

/** Layer 3 上下文修饰关键词（调整分析范围） */
export const EXPLORE_KEYWORD_MODIFIERS: readonly ExploreKeywordCategory[] = [
    {
        id: 'Scope.Modify',
        label: '修改',
        keywords: ['modify', 'update', 'change', 'edit', 'refactor', 'enhance', '优化', '修改', '调整', '增强', '重构', '改进'],
    },
    {
        id: 'Scope.Add',
        label: '新增',
        keywords: ['add', 'create', 'new', 'introduce', 'implement', '新增', '添加', '增加', '引入', '实现'],
    },
    {
        id: 'Scope.Remove',
        label: '移除',
        keywords: ['remove', 'delete', 'drop', 'deprecate', '删除', '移除', '废弃'],
    },
    {
        id: 'Depth.Deep',
        label: '深度',
        keywords: ['deep', 'comprehensive', 'thorough', 'full', 'complete', '深入', '全面', '彻底', '完整', '深度'],
    },
    {
        id: 'Depth.Targeted',
        label: '定向',
        keywords: ['targeted', 'specific', 'particular', 'focused', '定向', '特定', '聚焦'],
    },
] as const;

/** 关键词命中结果 */
export interface ExploreKeywordMatch {
    /** 命中的 Layer 1 类目 id */
    categories: string[];
    /** 命中的 Layer 2 子类目 id */
    subCategories: string[];
    /** 命中的 Layer 3 修饰符 id */
    modifiers: string[];
}

function matchKeywords(text: string, groups: readonly ExploreKeywordCategory[]): string[] {
    const normalized = text.toLowerCase();
    return groups
        .filter((group) => group.keywords.some((keyword) => normalized.includes(keyword.toLowerCase())))
        .map((group) => group.id);
}

/** 按共享关键词表检测文本命中的类目 / 子类目 / 修饰符（中英文统一，大小写不敏感） */
export function matchExploreKeywords(text: string): ExploreKeywordMatch {
    return {
        categories: matchKeywords(text, EXPLORE_KEYWORD_CATEGORIES),
        subCategories: matchKeywords(text, EXPLORE_KEYWORD_SUB_CATEGORIES),
        modifiers: matchKeywords(text, EXPLORE_KEYWORD_MODIFIERS),
    };
}

/** 渲染 1.2.2 新增 / 修改意图关键词摘要（引用共享常量） */
export function renderExploreIntentRules(): string {
    const modify = EXPLORE_KEYWORD_MODIFIERS.find((item) => item.id === 'Scope.Modify')!.keywords.join('、');
    const add = EXPLORE_KEYWORD_MODIFIERS.find((item) => item.id === 'Scope.Add')!.keywords.join('、');
    return [
        `1. **分析用户输入关键词**中的修改意图（共享关键词源 \`src/core/templates/explore-analysis.ts\`，中英文双写）：`,
        `   - 修改意图（${modify}）→ 触发深度分析`,
        `   - 新增意图（${add}）→ 可跳过深度分析`,
    ].join('\n');
}

/** 渲染 1.4 关键词规则全文（Layer 1/2/3 表格 + 检测逻辑） */
export function renderExploreKeywordRules(): string {
    const table = (title: string, note: string, rows: readonly ExploreKeywordCategory[]): string =>
        [
            `**${title}**（${note}）`,
            '',
            '| 标识 | 关键词 |',
            '|----------|----------|',
            ...rows.map((row) => `| ${row.id} | ${row.keywords.join(', ')} |`),
        ].join('\n');
    return [
        '#### 关键词检测规则',
        '',
        '> 关键词表单一源：`src/core/templates/explore-analysis.ts`（与 1.2.2 共用，中英文双写；MUST NOT 在本文件另写副本）。',
        '',
        table('Layer 1: 类目关键词', '触发分析类目', EXPLORE_KEYWORD_CATEGORIES),
        '',
        table('Layer 2: 子类目关键词', '细化分析类型', EXPLORE_KEYWORD_SUB_CATEGORIES),
        '',
        table('Layer 3: 上下文修饰关键词', '调整分析范围', EXPLORE_KEYWORD_MODIFIERS),
        '',
        '#### 检测逻辑',
        '',
        '```text',
        '1. Exact match priority: Check exact keyword match first',
        '2. Substring match: If no exact match, check substring presence',
        '3. Case-insensitive: Match regardless of case',
        '4. Multi-category: Allow multiple categories detected simultaneously',
        '5. 中英文关键词等价命中（如「优化」≡ modify、「登录」≡ login）',
        '```',
    ].join('\n');
}

/** 探索深度分级取值 */
export const EXPLORE_DEPTH_TIERS = ['light', 'standard', 'deep'] as const;

/** 探索深度分级取值类型 */
export type ExploreDepthTier = (typeof EXPLORE_DEPTH_TIERS)[number];

/** 探索深度分级输入 */
export interface ExploreDepthInput {
    /** 输入清晰度（来自提示词校验门） */
    clarity: 'clear' | 'ambiguous';
    /** 新增 / 修改 / 无法判定意图 */
    intent: 'add' | 'modify' | 'unknown';
    /** 基础扫描命中的既有符号数 */
    symbolHits: number;
    /** 是否命中 Depth.Deep 关键词 */
    deepKeyword?: boolean;
    /** 影响面范围（可选） */
    impactScope?: 'local' | 'cross-module';
    /** 是否未命中任何关键词类目（纯文档 / 纯配置 / 概念探讨） */
    noKeywordMatch?: boolean;
}

/** 探索深度分级结论 */
export interface ExploreDepthDecision {
    tier: ExploreDepthTier;
    reason: string;
}

/**
 * 确定性探索深度分级（纯函数）。
 *
 * 判定顺序：深度关键词 / 跨模块影响 → deep；修改且命中既有符号 → deep；
 * 意图未知 / 输入含糊 / 命中符号 → standard；纯新增且无符号命中 → light；
 * 其余证据不足 → standard（保守侧）。
 */
export function resolveExploreDepthTier(input: ExploreDepthInput): ExploreDepthDecision {
    if (input.deepKeyword === true || input.impactScope === 'cross-module') {
        return { tier: 'deep', reason: input.deepKeyword === true ? 'Depth.Deep 关键词命中' : '影响范围跨模块' };
    }
    if (input.noKeywordMatch === true && input.symbolHits === 0) {
        return { tier: 'light', reason: '未命中关键词类目（纯文档 / 纯配置 / 概念探讨）' };
    }
    if (input.intent === 'modify' && input.symbolHits > 0) {
        return { tier: 'deep', reason: '修改既有代码且命中既有符号' };
    }
    if (input.clarity === 'ambiguous') {
        return { tier: 'standard', reason: '输入含糊，取标准并继续澄清' };
    }
    if (input.intent === 'unknown') {
        return { tier: 'standard', reason: '新增/修改意图未知，取保守侧标准' };
    }
    if (input.symbolHits > 0) {
        return { tier: 'standard', reason: '命中既有符号，按标准深度分析' };
    }
    if (input.intent === 'add') {
        return { tier: 'light', reason: '纯新增功能且无既有符号命中' };
    }
    return { tier: 'standard', reason: '分级证据不足，取保守侧标准' };
}

/** 渲染 1.2.2.5 探索深度分级段（供 exploration-protocol 引用） */
export function renderExploreDepthTierSection(): string {
    return `### 1.2.2.5 探索深度分级（强制检查点）

**⚠️ 强制：delegated 模式在 1.2.2 判定后执行确定性探索深度分级，结论写入探索文件 \`## Analysis > ### Exploration Depth\`（\`tier\` / \`reason\` / \`evidence\`）并随探索回执携带 \`depthTier\`。**

| 强度 | 判定依据（按序命中） | 行为差异 |
| :--- | :--- | :--- |
| 深度（deep） | 命中 Depth.Deep 关键词；影响范围跨模块；或「修改既有代码 + 命中既有符号」 | 1.2.3 深度分析、1.3.4.5 实现细节镜头与 1.4.5 实现深潜全部强化执行 |
| 标准（standard） | 输入含糊；新增/修改意图未知；命中既有符号；其他证据不足 | 执行 1.2.1 基础扫描 + 常规 1.2.3 / 1.4 分析（复用 1.2.1 结果，仅缺口增量） |
| 轻量（light） | 纯新增功能且基础扫描未命中既有符号；或纯文档 / 纯配置 / 概念探讨且未命中关键词类目 | 复用既有结论，跳过重复深潜；1.2.3 / 1.4.5 可跳过并在 \`## Exploration Depth\` 记录「跳过原因」；未命中类目时显式记「无」 |

**硬约束**：轻量路径 MUST NOT 跳过规则 / 技能基线、纸迹校验与 1.5.5 流程最终确认门；分级证据不足 MUST 取标准或深度保守侧；存量探索文件无分级声明时记 WARN 并按「标准」处理（MUST NOT 回溯迁移旧文件或静默降级为轻量）。`;
}

/** 渲染 CodeGraph 分析结果复用规则（供 1.2.1 / 1.2.3 / 1.4 引用） */
export function renderAnalysisReuseRules(): string {
    return `**分析结果复用与查询纪律（共享规则，参见 \`src/core/templates/explore-analysis.ts\`）**：

- 1.2.1 基础扫描的一次 \`codegraph_explore\` 广查询结果 SHALL 写入 \`## Codebase Findings\` 并供 1.2.3 深度分析与 1.4 分析复用；
- 1.2.3 / 1.4 默认复用已有结果，仅对未覆盖缺口发起增量查询；**同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询**；
- 复用范围与跳过 / 降级（\`skipped-busy\` / \`skipped-lock\` / \`skipped-unavailable\` / WARN）SHALL 在 exploration.md 留痕；
- CodeGraph 不可用 / busy / 锁冲突时仍按既有探测、锁阶梯与 busy 阶梯出口降级，复用规则 MUST NOT 阻塞降级或重复排队。`;
}

/** 1.4 类目分析可执行清单（四类目：Security / Architecture / Business / Impact） */
export interface ExploreCategoryAnalysis {
    /** 类目 id */
    id: string;
    /** 中文名称 */
    label: string;
    /** 可执行检查项 */
    checks: readonly string[];
    /** 结果落点 */
    output: string;
}

/** 1.4 四类目可执行分析清单（与关键词类目 id 对应） */
export const EXPLORE_CATEGORY_ANALYSIS: readonly ExploreCategoryAnalysis[] = [
    {
        id: 'Security',
        label: '安全',
        checks: [
            '认证与授权：入口鉴权、权限校验落点、水平/垂直越权风险',
            '输入校验与信任边界：外部输入校验、转义/参数化、不可信输入传播路径',
            '敏感数据：凭据/密钥是否硬编码、日志与错误信息脱敏、存储与传输保护',
            '攻击面：SQL/命令/模板注入、XSS/CSRF/SSRF、不安全反序列化',
        ],
        output: '`## Analysis > ### Security Findings` 与 `## Pending > ### Security Concerns`（每条含 `文件:行`、触发条件与修复方向）',
    },
    {
        id: 'Architecture',
        label: '架构',
        checks: [
            '调用链与模块边界：入口 → 业务逻辑 → 数据/外部依赖的调用路径与分层归属',
            '依赖方向与耦合：是否跨层调用、循环依赖、共享工具/配置/数据模型影响',
            '扩展点与模式：既有模式/接口/注册点能否复用，是否偏离项目惯例',
            '复用盘点：对 SQL 查询 / 事务 / 分页 / 鉴权 / 错误码 / 日志 / 请求封装等关注点，逐功能点找出现有封装与调用点（`文件:行`），明确允许的调用方式与禁止的绕过方式',
            '影响范围：受影响模块、共享契约与向后兼容性',
        ],
        output: '`## Analysis > ### Architecture Flow`、`## Codebase Findings` 与 `## Pending`（每条附 `文件:行` 或 `[推断]` / `[新建]`）',
    },
    {
        id: 'Business',
        label: '业务',
        checks: [
            '业务规则与不变量：规则/约束/计算口径、精度与默认值',
            '状态与流转：状态集合、迁移条件、异常与回退路径',
            '主流程与分支：触发条件、重复提交、并发与时序依赖',
            '角色与权限：不同角色的可见范围与可操作差异',
        ],
        output: '`## Decisions`、`## 边界场景` 与 `## 功能实现细节`',
    },
    {
        id: 'Impact',
        label: '影响',
        checks: [
            '受影响符号与调用方：直接/间接调用方、共享工具、同类调用点',
            '契约影响：CLI/API/事件/文件格式/配置/数据库 schema 与向后兼容',
            '非功能影响：性能、并发、权限、可观测性、多平台/多语言',
            '迁移与回归面：既有行为变更、测试影响面与待验证假设',
        ],
        output: '`## Pending > ### For Phase 2 Impact Analysis`（后续由 proposal `### Impact Analysis` 承接）',
    },
] as const;

/** 渲染 1.4 类目分析可执行清单（供 deep-analysis 引用） */
export function renderExploreCategoryAnalysisRules(): string {
    return [
        '#### 类目分析可执行清单（共享单一源 `src/core/templates/explore-analysis.ts`）',
        '',
        '检测到类目关键词后，按对应类目的检查项逐条分析；每条发现 MUST 带证据位置（`文件:行` 或 `[推断]` / `[新建]`）并写入既有容器，MUST NOT 新增独立确认门或确认轮次：',
        '',
        ...EXPLORE_CATEGORY_ANALYSIS.map((category) => [
            `**${category.id}（${category.label}）**`,
            ...category.checks.map((check) => `- ${check}`),
            `- 落点：${category.output}`,
            '',
        ].join('\n')),
    ].join('\n');
}

/** 渲染 1.5.5 产物结构 / 证据锚点 / 术语同步自检规则 */
export function renderExploreSelfCheckRules(): string {
    return `**探索产物自检（1.5.5 前置，强制；与纸迹三项校验、实现细节完整性核对同轮）**：

1. **结构**：\`## Decisions\` 每条非空决策带稳定编号 \`D<n>\` 且附证据链（\`文件:行\` 或 类.方法；推断项标 \`[推断]\` / \`[待确认]\`），无证据且未标注者计缺项（存量无 id 时记 WARN 并提示补写 / 显式声明无）；
2. **证据锚点**：关键结论带 \`文件:行\`（或 类.方法）证据，或标 \`[新建]\` / \`[推断]\` / \`[待确认]\`；无法追溯证据且未标注者计缺项；
3. **术语同步**：\`## 术语表\` 中的术语已同步到 \`openspec/CONTEXT.md\`（同名定义不一致须已显式裁决）；
4. **硬约束来源**：\`## 硬约束\` 每行带 \`source: D<n>\` 且对应 \`D<n>\` 存在于 \`## Decisions\`；段内写有固定字面量 \`无硬约束\` 为合法终态（MUST NOT 判缺项）；
5. **Pending 呈现**：\`## Pending\` 中未决项（\`### Unresolved Decisions\` 非空、\`### Business Validation\` 存在未回答问题、或正文含未消解的 \`[待确认]\`）MUST 在流程最终确认门中逐条列出并等待用户处置，MUST NOT 静默忽略；\`### For Phase 2 Impact Analysis\` 符号清单是 Phase 2 交接输入，不要求回答、不列入未决项、不阻断完成判定；
6. **流程图-实现细节一致性**：\`## 功能流程图\` 每个节点的证据位置 MUST 非空，并与 \`## 功能实现细节\` 按功能点的证据一致（缺对应行须显式声明「无」）。
7. **项目现实基线**：\`## 项目现实基线\` 每条 C 约束有文档来源与代码证据（或 \`待建立\`），已存在的知识源均有已读 / 未读理由；\`## 功能实现细节 > ### 复用与约定\` 每个功能点有复用结论（无既有封装时写「无」并说明理由）。

缺项 MUST **并入既有流程最终确认门呈现**（逐条列出并给出「补写 / 显式声明无」处置），MUST NOT 新增阻塞确认门或单独用户停顿；自检通过时 \`paperTrailStatus\` 记 \`complete\`，缺项记 \`incomplete\`（既有纸迹三项校验与实现细节完整性核对语义保持不变）。`;
}
