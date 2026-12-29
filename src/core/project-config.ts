/**
 * 项目级配置（.iagent/ 目录）。
 *
 * 结构（参照 openspec/config.yaml 的 context + rules 模式）：
 *   .iagent/
 *   ├── config.yaml    # context（项目背景）+ rules（显式引用 rules/ 下文件）
 *   └── rules/
 *       ├── coding-rules.md   # impl 域（每行一条，支持 # 注释）
 *       ├── testing-rules.md  # test 域
 *       └── spec.md           # spec 域（显式声明，与回退名形态一致）
 *
 * 命名唯一真源：类型 → 语义名映射见 `RULE_FILE_NAMES` / `ruleFileNameFor` /
 * `ruleFileTypeFor`（映射外类型回退 `<type>.md`）。读 / 列 / 写 / 修复四条路径
 * MUST NOT 另写文件名字面量，新增消费点 MUST 调用同一派生函数。
 *
 * 生命周期：**常量域**（头注释 + 蒸馏规则行）由 `iagent init` / `iagent update`
 * 确定性维护（缺失重建、旧版常量对齐）；**人工域**（`MANUAL_DOMAIN_MARKS` 标记区间）
 * 内为用户手写规则，自动更新逐字保留。旧名文件（`impl.md` / `test.md`）整体删除，
 * 不做兼容读取。
 *
 * config.yaml 通过 rules 列表显式 include 规则文件：
 *   - 顺序即注入顺序
 *   - 未列出的规则文件不生效（用户可通过删除引用停用）
 *   - 列表项接受**类型 id**（canonical，如 `impl`）与**语义名**（兼容，如 `coding-rules`），
 *     经 `normalizeRuleEntry` 归一化为类型后由 `RULE_FILE_NAMES` 派生命名；同类型按首次
 *     出现去重，无法识别的条目被丢弃并记入 `ruleWarnings`（配置原文保留）
 *
 * 回写（writeWorkflowsToConfig / writeContextToConfig / writeRulesToConfig）采用逐行段替换：
 * 只替换命中的目标段，其余行（含注释行与未知段）逐字保留，
 * MUST NOT 重新序列化整个 YAML（否则会丢注释与未知段）。
 *
 * 采用极简 YAML 解析（键: 值 + 缩进列表），不引入 YAML 依赖。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { isSkillType, SKILL_TYPE_IDS, type SkillType, type AIToolOption } from './config.js';

/** 配置目录名（项目根下） */
export const IAGENT_DIR_NAME = '.iagent';

/** 配置文件路径（项目根下） */
export const CONFIG_FILE_NAME = path.join(IAGENT_DIR_NAME, 'config.yaml');

/** 规则目录路径（项目根下） */
export const RULES_DIR_NAME = path.join(IAGENT_DIR_NAME, 'rules');

/** 项目技能目录路径（项目根下） */
export const SKILLS_DIR_NAME = path.join(IAGENT_DIR_NAME, 'skills');

/**
 * 项目技能角色（`skills:` 段的分组）。
 *
 * `frontend` / `backend` 为既有两侧（分别承载 `frontend` / `service` 维度）；
 * `project` 为维度化改造新增的跨切维度组（domain / architecture / data-contracts /
 * integration / testing / build-release）。未知角色仍按既有语义静默忽略。
 */
export type ProjectSkillRole = 'frontend' | 'backend' | 'project';

/** 合法的项目技能角色集（单一源：解析与写回共用） */
export const PROJECT_SKILL_ROLES: readonly ProjectSkillRole[] = ['frontend', 'backend', 'project'];

/** 项目技能分组（`skills:` 段的一项） */
export interface ProjectSkillGroup {
    /** 角色：frontend / backend */
    role: ProjectSkillRole;
    /** 技能条目（裸名，对应 `.iagent/skills/<name>.md`） */
    entries: string[];
}

/** 项目配置结构 */
export interface ProjectConfig {
    /** 项目背景（多行文本） */
    context: string;
    /** 显式引用的规则类型（顺序即注入顺序；条目已归一化并去重） */
    rules: SkillType[];
    /**
     * `rules:` 条目的归一化告警（无法识别的条目原文；原文仍保留在配置文件中）。
     *
     * 读取链在 `readProjectConfig` 中原样透传，供 `iagent config show` 呈现。
     */
    ruleWarnings: string[];
    /** 用户选择的 workflow id 列表（空=未配置，用默认集） */
    workflows: string[];
    /** 用户选择的目标工具 id 列表（空=未配置，用全部工具） */
    tools: string[];
    /** 项目技能分组（`skills:` 段，缺段为空数组） */
    skills: ProjectSkillGroup[];
    /**
     * `compileCheck` 段的**原始解析结果**（段缺失即 undefined；字段缺失即 undefined）。
     *
     * 本字段 MUST NOT 提前填默认值 —— 生效值见 `ResolvedProjectConfig.compileCheck`。
     */
    compileCheck?: ParsedCompileCheck;
    /** `testGate` 段的原始解析结果（段缺失即 undefined） */
    testGate?: ParsedTestGate;
}

/** 解析后的完整配置（rules 文件内容已展开） */
export interface ResolvedProjectConfig {
    context: string;
    /** 类型 → 规则列表（仅含 config 引用且文件存在的内容） */
    rules: Partial<Record<SkillType, string[]>>;
    /** config 引用了但文件缺失的类型（提示用户） */
    missingRuleFiles: SkillType[];
    /** `rules:` 条目的归一化告警（无法识别的条目原文，供 `config show` 呈现） */
    ruleWarnings: string[];
    /** 用户选择的 workflow id 列表（空=未配置，用默认集） */
    workflows: string[];
    /** 用户选择的目标工具 id 列表（空=未配置，用全部工具） */
    tools: string[];
    /** 项目技能分组（`skills:` 段，缺段为空数组） */
    skills: ProjectSkillGroup[];
    /** 生效的编译检查配置（补全默认值后的完整值） */
    compileCheck: CompileCheckConfig;
    /** 生效的测试门配置（补全默认值后的完整值） */
    testGate: TestGateConfig;
    /** 生效的批调度配置（补全默认值后的完整值） */
    apply: ApplyConfig;
    /** 段级来源：段存在 = `config`（用户配置），段缺失 = `default`（默认值） */
    compileCheckSource: 'config' | 'default';
    /** 逐字段回退告警（非法取值回退默认值时给出，供 `iagent config show` 输出） */
    compileCheckWarnings: string[];
    /** `apply:` 段级来源 */
    applySource: 'config' | 'default';
    /** `apply:` 段逐字段回退告警 */
    applyWarnings: string[];
}

// ── 编译检查配置（compileCheck 单一源） ──────────────────────────

/**
 * 生效的编译检查配置（字段齐全）。
 *
 * 单一源：默认值只在 `DEFAULT_COMPILE_CHECK` 定义一次，技能模板与 CLI
 * MUST NOT 各自定义一套默认值（技能侧缺段时经 `iagent config show` 读取生效值）。
 */
export interface CompileCheckConfig {
    /** 是否执行编译检查；false 为项目级显式禁用（唯一合法的非执行终态来源） */
    enabled: boolean;
    /** 显式编译命令；空 = 按变更文件最近的构建描述符自动探测 */
    command: string;
    /** 单条命令超时上限（毫秒），超时计为失败 */
    timeoutMs: number;
    /** 批调度每批结束后是否执行批后编译检查（复用收尾全量的同一命令） */
    incremental: boolean;
    /** 编译失败后是否进入自动修复循环 */
    autoFix: boolean;
    /** 自动修复循环的重试上限（仅在 `autoFix` 为 true 时生效） */
    maxRetries: number;
}

/** 编译检查默认值（单一源；缺段 / 缺字段 / 非法取值均回退到此处） */
export const DEFAULT_COMPILE_CHECK: Readonly<CompileCheckConfig> = {
    enabled: true,
    command: '',
    timeoutMs: 600000,
    incremental: true,
    autoFix: true,
    maxRetries: 3,
};

/** `compileCheck` 段的原始解析结果（仅含显式声明且合法的字段） */
export interface CompileCheckRawConfig {
    enabled?: boolean;
    command?: string;
    timeoutMs?: number;
    incremental?: boolean;
    autoFix?: boolean;
    maxRetries?: number;
}

/** `compileCheck` 段解析结果 */
export interface ParsedCompileCheck {
    /** 段是否出现在配置中（段级来源判定：存在 = 用户配置） */
    present: boolean;
    /** 原始解析结果（字段可选，缺失即 undefined） */
    values: CompileCheckRawConfig;
    /** 逐字段回退告警（字段名 + 回退值） */
    warnings: string[];
}

/** 生效编译检查配置 + 来源标记 */
export interface ResolvedCompileCheck {
    config: CompileCheckConfig;
    source: 'config' | 'default';
    warnings: string[];
}

/** `compileCheck` 段可识别的字段名（未知字段忽略并 WARN） */
const COMPILE_CHECK_KEYS = ['enabled', 'command', 'timeoutMs', 'incremental', 'autoFix', 'maxRetries'] as const;

/** 去掉值末尾的行内注释（YAML：`#` 前须是空白） */
function stripInlineComment(value: string): string {
    const match = /\s+#.*$/.exec(value);
    return match ? value.slice(0, match.index) : value;
}

/** 去掉值两侧成对的引号（单引号 / 双引号） */
function stripQuotes(value: string): string {
    const trimmed = value.trim();
    if (trimmed.length >= 2) {
        const first = trimmed[0];
        const last = trimmed[trimmed.length - 1];
        if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
            return trimmed.slice(1, -1);
        }
    }
    return trimmed;
}

/** 回退告警文本（字段名 + 回退值，供 `config show` 逐行输出） */
function compileCheckFallbackWarning(field: string, rawValue: string, fallback: string | number): string {
    return `compileCheck: ${field} 非法，已回退默认值 ${fallback}（原值：${rawValue}）`;
}

/**
 * 解析 config.yaml 的 `compileCheck` 段（极简 YAML 子集：段头 + 两空格缩进的 `key: value`）。
 *
 * - 段缺失 → `present: false`（生效值全部取默认）；
 * - 字段缺失 → 该字段留空（由 `resolveCompileCheck` 回退默认）；
 * - 非法取值 → 不写入 `values`，记一条回退告警；
 * - 未知字段 → 忽略并记告警（不阻断）。
 *
 * @param raw - config.yaml 原始内容
 */
export function parseCompileCheck(raw: string): ParsedCompileCheck {
    const warnings: string[] = [];
    const values: CompileCheckRawConfig = {};
    const lines = raw.split(/\r?\n/);
    const head = lines.findIndex((line) => /^compileCheck:\s*(#.*)?$/.test(line));
    if (head === -1) {
        return { present: false, values, warnings };
    }

    for (let i = head + 1; i < lines.length; i++) {
        const line = lines[i];
        if (line.trim() === '') {
            continue;
        }
        // 段体结束：出现顶格行（下一个顶层键）
        if (!/^\s+/.test(line)) {
            break;
        }
        if (/^\s*#/.test(line)) {
            continue;
        }
        const match = /^\s+([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
        if (!match) {
            continue;
        }
        const field = match[1];
        const rawValue = stripInlineComment(match[2]).trim();
        if (!(COMPILE_CHECK_KEYS as readonly string[]).includes(field)) {
            warnings.push(`compileCheck: 未知字段 ${field} 已忽略`);
            continue;
        }
        if (field === 'enabled' || field === 'incremental' || field === 'autoFix') {
            const lowered = rawValue.toLowerCase();
            if (lowered === 'true' || lowered === 'false') {
                values[field] = lowered === 'true';
            } else {
                warnings.push(compileCheckFallbackWarning(field, rawValue, String(DEFAULT_COMPILE_CHECK[field])));
            }
            continue;
        }
        if (field === 'timeoutMs' || field === 'maxRetries') {
            if (/^\d+$/.test(rawValue) && Number(rawValue) > 0) {
                values[field] = Number(rawValue);
            } else {
                warnings.push(compileCheckFallbackWarning(field, rawValue, DEFAULT_COMPILE_CHECK[field]));
            }
            continue;
        }
        // command：非字符串或全空白视为空（自动探测）；原值非空时告警
        const unquoted = stripQuotes(rawValue);
        if (unquoted.trim().length === 0) {
            if (unquoted.length > 0) {
                warnings.push(compileCheckFallbackWarning('command', rawValue, '(自动探测)'));
            }
            values.command = '';
            continue;
        }
        values.command = unquoted.trim();
    }

    return { present: true, values, warnings };
}

/**
 * 由原始解析结果得到生效配置（补全默认值 + 段级来源 + 逐字段回退告警）。
 *
 * @param parsed - `parseCompileCheck` 的结果；缺省按「段缺失」处理
 */
export function resolveCompileCheck(parsed?: ParsedCompileCheck): ResolvedCompileCheck {
    const source = parsed?.present ? 'config' : 'default';
    const config: CompileCheckConfig = { ...DEFAULT_COMPILE_CHECK, ...(parsed?.values ?? {}) };
    return { config, source, warnings: [...(parsed?.warnings ?? [])] };
}

/** 测试门配置（`.iagent/config.yaml` 的可选 `testGate` 段） */
export interface TestGateConfig {
    /** 实现收尾时是否对未被 `[测试]` 任务覆盖的有行为改动文件自动补齐单测 */
    autoGenerate: boolean;
    /**
     * 是否启用 UI 自动操作层（真实浏览器页面操作验证，经 ego lite 的 `ego-browser`）。
     *
     * 缺省 `false`：UI 层依赖真实浏览器、登录态与 dev server，无条件执行会破坏可重复性。
     * `tasks.md` 含 `[UI测试]` 任务时亦视为启用（见 web-ui-verification 规格）。
     */
    uiVerification: boolean;
}

/** 测试门默认值（单一源） */
export const DEFAULT_TEST_GATE: Readonly<TestGateConfig> = {
    autoGenerate: true,
    uiVerification: false,
};

/** `testGate` 段原始解析结果 */
export interface ParsedTestGate {
    present: boolean;
    values: Partial<TestGateConfig>;
    warnings: string[];
}

/** `testGate` 段可识别的字段名（未知字段忽略；与 `TestGateConfig` 的键集合一致） */
const TEST_GATE_KEYS = ['autoGenerate', 'uiVerification'] as const;

/**
 * 解析 `testGate` 段（识别 `autoGenerate` / `uiVerification`，未知字段忽略并 WARN）。
 *
 * 布尔字段一律按「`true` / `false` 采用，其余取值回退默认值 + WARN」处理，
 * MUST NOT 令整段解析失败、MUST NOT 静默接受非法取值。
 */
export function parseTestGate(raw: string): ParsedTestGate {
    const lines = raw.split(/\r?\n/);
    const warnings: string[] = [];
    const values: Partial<TestGateConfig> = {};
    let present = false;
    let inSection = false;
    for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        if (/^testGate:\s*(#.*)?$/.test(line)) {
            present = true;
            inSection = true;
            continue;
        }
        if (!inSection) continue;
        if (line.trim().length === 0 || line.trimStart().startsWith('#')) continue;
        if (!/^\s+/.test(line)) {
            inSection = false;
            continue;
        }
        const match = /^\s+([A-Za-z][A-Za-z0-9]*):\s*(.*)$/.exec(line);
        if (match === null) continue;
        const field = match[1];
        if (!(TEST_GATE_KEYS as readonly string[]).includes(field)) {
            warnings.push(`testGate: 未知字段 ${field} 已忽略`);
            continue;
        }
        const key = field as keyof TestGateConfig;
        const value = stripInlineComment(stripQuotes(match[2]));
        if (value === 'true') {
            values[key] = true;
        } else if (value === 'false') {
            values[key] = false;
        } else {
            warnings.push(`testGate: ${field} 非法，已回退默认值 ${DEFAULT_TEST_GATE[key]}（原值：${match[2].trim()}）`);
        }
    }
    return { present, values, warnings };
}

/** 由原始解析结果得到生效测试门配置 */
export function resolveTestGate(parsed?: ParsedTestGate): TestGateConfig {
    return { ...DEFAULT_TEST_GATE, ...(parsed?.values ?? {}) };
}

// ── 批调度配置（apply 单一源） ──────────────────────────────────

/**
 * 生效的批调度配置（`.iagent/config.yaml` 的 `apply:` 段）。
 *
 * 单一源：默认值只在 `DEFAULT_APPLY_CONFIG` 定义一次；技能模板 MUST NOT
 * 各自定义一套默认值（缺段时经 `iagent config show` 读取生效值）。
 */
export interface ApplyConfig {
    /** 每批单元数软上限（正整数；非法值回退默认） */
    concurrency: number;
    /** 相邻简单任务是否合并为一个派发单元 */
    mergeAdjacent: boolean;
    /** 单批允许派发的子代理数上限；1 = 不派发（纯内联），0 = 显式关闭 */
    maxParallelSubagents: number;
}

/** 批调度默认值（单一源；缺段 / 缺字段 / 非法取值均回退到此处） */
export const DEFAULT_APPLY_CONFIG: Readonly<ApplyConfig> = {
    concurrency: 3,
    mergeAdjacent: true,
    maxParallelSubagents: 1,
};

/** `apply` 段的原始解析结果（仅含显式声明且合法的字段） */
export interface ApplyRawConfig {
    concurrency?: number;
    mergeAdjacent?: boolean;
    maxParallelSubagents?: number;
}

/** `apply` 段解析结果 */
export interface ParsedApply {
    /** 段是否出现在配置中 */
    present: boolean;
    values: ApplyRawConfig;
    warnings: string[];
}

/** 生效批调度配置 + 来源标记 */
export interface ResolvedApply {
    config: ApplyConfig;
    source: 'config' | 'default';
    warnings: string[];
}

/** `apply` 段可识别的字段名（未知字段忽略并 WARN） */
const APPLY_KEYS = ['concurrency', 'mergeAdjacent', 'maxParallelSubagents'] as const;

/** 回退告警文本 */
function applyFallbackWarning(field: string, rawValue: string, fallback: string | number): string {
    return `apply: ${field} 非法，已回退默认值 ${fallback}（原值：${rawValue}）`;
}

/**
 * 解析 config.yaml 的 `apply:` 段（与 `compileCheck` 同模式的极简 YAML 子集）。
 *
 * - 段缺失 → `present: false`（生效值全部取默认）；
 * - 字段缺失 → 该字段留空（由 `resolveApply` 回退默认）；
 * - 非法取值 → 不写入 `values`，记一条回退告警；
 * - 未知字段 → 忽略并记告警（不阻断）。
 *
 * @param raw - config.yaml 原始内容
 */
export function parseApply(raw: string): ParsedApply {
    const warnings: string[] = [];
    const values: ApplyRawConfig = {};
    const lines = raw.split(/\r?\n/);
    const head = lines.findIndex((line) => /^apply:\s*(#.*)?$/.test(line));
    if (head === -1) {
        return { present: false, values, warnings };
    }

    for (let i = head + 1; i < lines.length; i++) {
        const line = lines[i];
        if (line.trim() === '') {
            continue;
        }
        // 段体结束：顶格行（下一个顶层键）
        if (!/^\s+/.test(line)) {
            break;
        }
        if (/^\s*#/.test(line)) {
            continue;
        }
        const match = /^\s+([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
        if (!match) {
            continue;
        }
        const field = match[1];
        const rawValue = stripInlineComment(stripQuotes(match[2])).trim();
        if (!(APPLY_KEYS as readonly string[]).includes(field)) {
            warnings.push(`apply: 未知字段 ${field} 已忽略`);
            continue;
        }
        if (field === 'mergeAdjacent') {
            const lowered = rawValue.toLowerCase();
            if (lowered === 'true' || lowered === 'false') {
                values.mergeAdjacent = lowered === 'true';
            } else {
                warnings.push(applyFallbackWarning(field, rawValue, String(DEFAULT_APPLY_CONFIG.mergeAdjacent)));
            }
            continue;
        }
        // concurrency：正整数；maxParallelSubagents：非负整数（0 显式关闭）
        const allowZero = field === 'maxParallelSubagents';
        const valid = allowZero ? /^\d+$/.test(rawValue) : /^\d+$/.test(rawValue) && Number(rawValue) > 0;
        if (valid) {
            if (field === 'concurrency') {
                values.concurrency = Number(rawValue);
            } else {
                values.maxParallelSubagents = Number(rawValue);
            }
        } else {
            const fallbackNumber =
                field === 'concurrency' ? DEFAULT_APPLY_CONFIG.concurrency : DEFAULT_APPLY_CONFIG.maxParallelSubagents;
            warnings.push(applyFallbackWarning(field, rawValue, fallbackNumber));
        }
    }

    return { present: true, values, warnings };
}

/** 由原始解析结果得到生效批调度配置（补全默认值 + 段级来源 + 逐字段回退告警） */
export function resolveApply(parsed?: ParsedApply): ResolvedApply {
    const source = parsed?.present ? 'config' : 'default';
    const config: ApplyConfig = { ...DEFAULT_APPLY_CONFIG, ...(parsed?.values ?? {}) };
    return { config, source, warnings: [...(parsed?.warnings ?? [])] };
}

/**
 * 旧配置位置弃用检查（`openspec/config.yaml` 的 `apply` 字段）。
 *
 * 本工具从不生成 `openspec/config.yaml`；若目标项目手写了该文件且含 `apply`
 * 相关字段，按「一次性 WARN 指向迁移目标」处理，MUST NOT 采用其取值。
 *
 * @param raw - `openspec/config.yaml` 的内容（不存在时传 undefined）
 * @returns 告警行（空数组 = 无旧字段）
 */
export function detectLegacyApplyConfig(raw: string | undefined): string[] {
    if (raw === undefined) {
        return [];
    }
    const hasApplySection = /^apply:\s*(#.*)?$/m.test(raw);
    const hasLegacyFields = /^\s+(concurrency|mergeAdjacent|incrementalCheck):/m.test(raw);
    if (!hasApplySection && !hasLegacyFields) {
        return [];
    }
    return [
        'openspec/config.yaml 的 apply 配置已弃用（本工具从不生成该文件）：'
        + '请迁移到 .iagent/config.yaml 的 apply: 段（concurrency / mergeAdjacent / maxParallelSubagents），旧取值不会被采用',
    ];
}

/** 默认 config.yaml 内容 */
export function defaultConfigFileContent(): string {
    return `# MiAgentTools 项目配置
# 修改后对后续 iagent generate / 技能引导生效

context: |
  项目背景（供技能参考的技术栈与约定）：
  - 技术栈：待补充（如 TypeScript + Node.js 20+ / JDK 17 + Spring Boot 3）
  - 包管理器：待补充（如 pnpm / maven）
  - 分层约定：待补充（如 Controller → Service → DAO）

# 引用 rules/ 目录下的规则文件（每文件一个类型，每行一条规则）
# 列表顺序即注入顺序；删除某行即停用对应规则
# 条目可写类型 id（impl / test / spec / review，canonical）或语义名（coding-rules / testing-rules），两者等价
rules:
  - impl
  - test
  - spec
  - review

# 选择本项目要安装的 workflow（iagent init/update 据此过滤生成）
# 未配置或为空时使用默认集（DEFAULT_WORKFLOWS 8 项：project-init + test + spec 全 6）
# 下列写回的默认内容为 7 项显式（不含 test）：test 由 spec-apply ⇒ test 依赖注入补足
# 选了 spec-propose 自动带 spec-verify-proposal；选了 spec-archive 自动带 spec-verify
# 选了 project-init 自动带 frontend-skill-gen + backend-skill-gen（生成侧套件，安装总数 10）
workflows:
  - project-init
  - spec-explore
  - spec-propose
  - spec-apply
  - spec-archive
  - spec-verify
  - spec-verify-proposal

# 选择要生成适配的目标 AI 工具（iagent init/update 据此过滤生成）
# iagent init 会把本次选择的工具集回写到此处（可查看、可编辑）；
# iagent update 仅在显式传入 --tools 时回写；删除该字段（或留空）则回退默认工具集
# 默认工具集：claude, pi, codex；可选（opt-in）工具：opencode（需显式加入此列表或 --tools 才生成）
tools:
  - claude
  - pi
  - codex

# 编译检查（spec-apply Step 8 的硬门；缺省启用，段缺失即全部取默认值）
# 生效值可用 iagent config show 查看；本段仅约束 spec-apply，debug 只共享 enabled 与缺省语义
# compileCheck:
#   enabled: true            # false = 项目级显式禁用（唯一合法的非执行终态来源）
#   command: ""              # 空 = 按变更文件最近的构建描述符自动探测
#   timeoutMs: 600000        # 单条命令超时（毫秒），超时计为失败
#   incremental: true        # 批调度每批结束后执行批后编译检查（复用同一命令）
#   autoFix: true            # 编译失败后进入自动修复循环
#   maxRetries: 3            # 自动修复重试上限

# 批调度（spec-apply 的批计划；缺省时全部取默认值）
# 唯一权威载体：本文件。openspec/config.yaml 的同名字段已弃用（只读一次 WARN）
# apply:
#   concurrency: 3             # 每批单元数软上限（正整数）
#   mergeAdjacent: true        # 相邻简单任务是否合并为一个派发单元
#   maxParallelSubagents: 1    # 单批允许派发的子代理数上限；1 = 不派发（纯内联），0 = 显式关闭
`;
}

// ── 命名映射与人工域常量（单一源） ────────────────────────────────

/**
 * 类型 → 规则文件语义名（D-Q3 / D-Q9）。
 *
 * 管理型三类型使用语义名；映射外的合法类型回退 `<type>.md`（见 `ruleFileNameFor`）。
 * `spec` 的语义名恰与回退名一致，属**显式契约**而非巧合。
 */
export const RULE_FILE_NAMES: Readonly<Partial<Record<SkillType, string>>> = {
    impl: 'coding-rules.md',
    test: 'testing-rules.md',
    spec: 'spec.md',
};

/**
 * 由本变更改名产生的旧名规则文件（检测删除对象）。
 *
 * 只含 `.iagent/rules/` 域内的旧名；`.venus/rules/tr_*.md` 属旧装机迁移域，
 * 由 legacy-migration 的 `LEGACY_TYPE_RENAME` 一次性搬移（落点直达语义名），
 * MUST NOT 并入本清单。
 */
export const LEGACY_RULE_FILE_NAMES = ['impl.md', 'test.md'] as const;

/**
 * 人工域标记字面量（唯一代码真源）。
 *
 * project-init 技能模板正文从此常量插值渲染，避免第二份手写字面量；
 * 读取链过滤标记行本身，标记区间内的规则行照常注入。
 */
export const MANUAL_DOMAIN_MARKS = {
    start: '<!-- 人工域:开始 -->',
    end: '<!-- 人工域:结束 -->',
} as const;

/** 管理型类型（默认内容生成 / 缺失重建 / 常量对齐的固定作用域） */
const MANAGED_RULE_TYPES: readonly SkillType[] = ['impl', 'test', 'spec', 'review'];

/** 类型 → 规则文件语义名（映射优先，映射外回退 `<type>.md`） */
export function ruleFileNameFor(type: SkillType): string {
    return RULE_FILE_NAMES[type] ?? `${type}.md`;
}

/**
 * 文件名 → 类型反查（仅认语义名与**映射外**类型的合法 id 回退名）。
 *
 * 映射内类型的旧名（`impl.md` / `test.md`）返回 `null` —— 旧名整体删除、不做兼容读取，
 * 故 `listRuleFiles` 不会把旧名文件当合法规则列出。非 `.md` 与未知类型同样返回 `null`。
 */
export function ruleFileTypeFor(fileName: string): SkillType | null {
    for (const [type, name] of Object.entries(RULE_FILE_NAMES)) {
        if (name === fileName) {
            return type as SkillType;
        }
    }
    if (!fileName.endsWith('.md')) {
        return null;
    }
    const bare = fileName.slice(0, -'.md'.length);
    if (!isSkillType(bare)) {
        return null;
    }
    // 映射内类型只认语义名：旧名（impl.md / test.md）不识别
    if (RULE_FILE_NAMES[bare] !== undefined) {
        return null;
    }
    return bare;
}

/** 项目相对 posix 路径（报告字段统一口径，Windows 反斜杠归一） */
function toPosixPath(relativePath: string): string {
    return relativePath.replaceAll('\\', '/');
}

/** 管理型类型的规则文件项目相对 posix 路径 */
function ruleRelPath(type: SkillType): string {
    return toPosixPath(path.join(RULES_DIR_NAME, ruleFileNameFor(type)));
}

/**
 * 蒸馏常量规则行（D-5：要点行级，不复制源仓全文）。
 *
 * - `impl` 域蒸馏 `.iagent/rules` 之前的源仓护栏要点（零猜测 / 设计先行 / 数据与分层 /
 *   UI 四状态 / 生成交付）；
 * - `spec` 域蒸馏 Markdown-first 制品协议要点（真源 / 依赖序 / 写后校验 / JSON 弃用），
 *   并补 G1（变更目录创建）与 G6（上下文包）各一行，再补验证锚点产出、就绪门
 *   与固定终检顺序三行（与 `test/proposal-readiness-chain.test.ts` 的规则源同步断言对应）；
 * - `test` 域 CLI 侧只有占位兜底行，项目特异性约定由 project-init 技能蒸馏进人工域。
 */
const RULE_CONSTANT_LINES: Readonly<Partial<Record<SkillType, readonly string[]>>> = {
    impl: [
        '零猜测：未明确的字段、参数与业务规则一律标 [待确认] 并询问用户，禁止猜测或推迟为 todo',
        '设计先行：实现前先给设计与影响面，过确认门后再改码；父编排已完成实现桥（implementation-bridge）时子技能不再重复设计确认，仅在无父流程授权时独立执行确认',
        '数据变更须明确字段 / 类型 / 约束；Schema 变更单独确认',
        '严格分层，禁止跨层调用；异常统一走 ErrorCode',
        'UI 组件须显式覆盖四状态：Loading → Empty → Error → Data',
        '按依赖层级顺序生成；破坏性改动先暂停并确认',
    ],
    test: ['（待补充）测试框架与既有用例保持一致'],
    spec: [
        '变更真源为 openspec/changes/ 下的 Markdown（proposal.md / design.md / specs/**/*.md / tasks.md）',
        '允许并行起草：proposal 完成后 specs / design / tasks 可并行生成（design 可选），终检按依赖序',
        '写入后运行 `iagent spec validate` 校验循环，失败则修正 Markdown 并重跑',
        '不创建 change.json / tasks.json（JSON 制品已弃用，MUST NOT 重新引入）',
        '提案实现前须通过评分门（阈值 90%）',
        '变更目录不存在时先 `iagent spec new`；已存在则询问复用或改名',
        '变更级 handoff 包：propose 一次性产出、跨阶段只读并只追加阶段结论，MUST NOT 逐阶段重复蒸馏（`.openspec-tmp/pipeline-<change>/handoff-pack.md`）',
        '生成制品必须含验证锚点：proposal `### Impact Analysis` / design `### 架构影响` / tasks `### Caller Updates`（单一源 anchors.ts）',
        '定稿前必过就绪门：`iagent spec validate --ready`（结构 / 覆盖 / 锚点 / 能力对齐 / 影响承接五判定）',
        '终检顺序固定 partial → ready → strict → handoff 包，MUST NOT 重排',
    ],
    review: [
        '只读审查：审查阶段只报告问题，不在审查阶段修改业务代码（就地修复仅限调用方要求且只改与该阶段阈值对应的文件）',
        '分级阻断阈值：design / implement 阶段阻断 P0；code 阶段阻断 P0 + P1；P2 全程仅记录',
        '证据要求：每条发现 MUST 带 `文件:行`（或制品章节锚点）与触发场景；无证据的发现不计级',
        '安全边界：MUST NOT 写入凭据值或可直接复现的攻击载荷；安全发现只写漏洞类别、触发条件类别与修复方向',
        '审查维度单一源 `src/core/templates/review-dimensions.ts`（R1-R9）；技术栈附加检查项见 `references/review-dimensions.md` 的技术栈审查档案',
        '未知技术栈回退通用 R1-R9 并记 WARN，MUST NOT 误判维度 `not-applicable`',
    ],
};

/** 常量块：头注释行 → 蒸馏常量规则行 → 空行（不含人工域标记对，D-5 第 1 条） */
function ruleConstantBlock(type: SkillType): string[] {
    const rules = RULE_CONSTANT_LINES[type] ?? ['（待补充）本项目该类型的约束'];
    return [`# ${ruleFileNameFor(type)} 项目规则（${type} 域，每行一条，# 开头为注释）`, ...rules, ''];
}

/** 新建文件时附带的空人工域骨架（标记对 + `#` 使用指引，D-5 第 7 条） */
function manualDomainSkeletonLines(): string[] {
    return [MANUAL_DOMAIN_MARKS.start, '# 人工域：可自由增删规则行，自动更新逐字保留', MANUAL_DOMAIN_MARKS.end];
}

/**
 * 组装规则文件内容：常量块 + 按原序拼接的人工域区间原文（D-5 对齐输出算法）。
 *
 * 文末统一单个换行；区间原文（含其标记行与区间内每一行）逐字保留，不重排、不合并、不去重。
 */
function composeRuleFileContent(type: SkillType, intervals: readonly string[][]): string {
    const lines = [...ruleConstantBlock(type)];
    for (const interval of intervals) {
        lines.push(...interval);
    }
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
        lines.pop();
    }
    return `${lines.join('\n')}\n`;
}

/**
 * 解析人工域区间（含破损取保留侧语义）。
 *
 * - 未闭合（有开始标记、无结束标记）：保留开始标记至文末并记问题；
 * - 嵌套 / 乱序：按最外层最大连续区间保留（嵌套的开始标记收进区间原文）并记问题；
 * - 孤立结束标记：该行属常量域（会被丢弃）并记问题。
 */
function parseManualDomains(content: string): { intervals: string[][]; issues: string[] } {
    const lines = content.split(/\r?\n/);
    const intervals: string[][] = [];
    const issues = new Set<string>();
    let open: number | null = null;
    for (let index = 0; index < lines.length; index++) {
        const trimmed = lines[index].trim();
        if (trimmed === MANUAL_DOMAIN_MARKS.start) {
            if (open === null) {
                open = index;
            } else {
                issues.add('人工域标记嵌套或乱序，已按最外层最大连续区间保留');
            }
            continue;
        }
        if (trimmed === MANUAL_DOMAIN_MARKS.end) {
            if (open === null) {
                issues.add('人工域结束标记缺少开始标记，该行已忽略');
                continue;
            }
            intervals.push(lines.slice(open, index + 1));
            open = null;
        }
    }
    if (open !== null) {
        intervals.push(lines.slice(open));
        issues.add('人工域标记未闭合（缺结束标记），已保留开始标记至文末');
    }
    return { intervals, issues: [...issues] };
}

/** 各类型默认规则文件内容：常量块 + 一对空人工域骨架 */
export function defaultRuleFileContent(type: SkillType): string {
    return composeRuleFileContent(type, [manualDomainSkeletonLines()]);
}

/** 规则重建/修复明细（路径均为**项目相对 posix 路径**；warnings 为面向用户的告警行） */
export interface RuleRepairReport {
    /** 检测并整体删除的旧名规则文件（`impl.md` / `test.md`） */
    removedOldName: string[];
    /** 本次新建（缺失重建）的规则文件 */
    created: string[];
    /** 本次按常量对齐重写的规则文件（人工域区间逐字保留） */
    aligned: string[];
    /** 本轮 legacy 迁移产出、按 preservePaths 跳过对齐的文件（只登记不重写） */
    preserved: string[];
    /** 告警行（删除丢失风险、标记破损、写入失败等） */
    warnings: string[];
}

/** 规则重建/修复选项 */
export interface RuleRepairOptions {
    /**
     * 本轮 legacy 迁移产出的规则文件（项目相对 posix 路径）。
     *
     * 命中的文件只登记 `preserved`、跳过常量对齐；目标不存在或非管理型三类型时安全忽略。
     * 该豁免只延后一轮对齐，不构成永久保留。
     */
    preservePaths?: readonly string[];
}

/** `ensureProjectConfig` 选项 */
export interface EnsureProjectConfigOptions {
    /** 同 {@link RuleRepairOptions.preservePaths}（两分支均透传） */
    preservePaths?: readonly string[];
}

/** 空修复明细 */
function emptyRuleRepair(): RuleRepairReport {
    return { removedOldName: [], created: [], aligned: [], preserved: [], warnings: [] };
}

/** 错误文本（失败原因须可读，禁止空 catch） */
function describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/** 读取 config.yaml 原始内容（目录不存在返回 null） */
function readConfigRaw(projectRoot: string): string | null {
    const configPath = path.join(projectRoot, CONFIG_FILE_NAME);
    if (!fs.existsSync(configPath)) {
        return null;
    }
    return fs.readFileSync(configPath, 'utf8');
}

/**
 * 规则条目归一化：把 `rules:` 列表项解析为技能类型。
 *
 * 接受两种形态（D1）：
 *   - **类型 id**（canonical）：`impl` / `test` / `spec` 等，直接命中 `isSkillType`
 *   - **语义名**（兼容）：`coding-rules` / `testing-rules` / 带 `.md` 的写法，经
 *     `ruleFileTypeFor` 反查为类型
 *
 * 归一化失败返回 `null`（调用方丢弃该条目并记 WARN，文件原文保留）。
 * 旧类型 id（`tr_impl` / `tr_test`）不被接受 —— 旧装机改名归 `legacy-migration`（D5）。
 *
 * 行内注释（`- impl   # 说明`，YAML 中 `#` 前须为空白）在归一化前剥离，与
 * `compileCheck` 段的取值口径一致。
 *
 * @param entry - `rules:` 列表项的原文
 */
export function normalizeRuleEntry(entry: string): SkillType | null {
    const value = stripInlineComment(entry).trim();
    if (value.length === 0) {
        return null;
    }
    if (isSkillType(value)) {
        return value;
    }
    const bare = value.endsWith('.md') ? value.slice(0, -'.md'.length) : value;
    if (isSkillType(bare)) {
        return bare;
    }
    return ruleFileTypeFor(value.endsWith('.md') ? value : `${value}.md`);
}

/**
 * `rules:` 列表条目的归一化告警文本。
 *
 * @param entry - 无法识别的条目原文
 */
function ruleEntryWarning(entry: string): string {
    return (
        `rules: 条目「${entry}」无法识别，已忽略（规则文件不会生效，配置原文保留）；` +
        `可用类型 id（${SKILL_TYPE_IDS.join(' / ')}）或语义名（如 coding-rules / testing-rules）`
    );
}

/**
 * 极简解析 config.yaml：
 *   context: | 后跟缩进块（多行文本）
 *   rules: 下挂 "- <type>" 列表项
 */
export function parseProjectConfig(raw: string): ProjectConfig {
    const lines = raw.split(/\r?\n/);
    const config: ProjectConfig = { context: '', rules: [], ruleWarnings: [], workflows: [], tools: [], skills: [] };

    let i = 0;
    while (i < lines.length) {
        // context 多行块
        if (/^context:\s*\|/.test(lines[i])) {
            const block: string[] = [];
            i++;
            while (i < lines.length && (lines[i].startsWith('  ') || lines[i].trim() === '')) {
                block.push(lines[i].replace(/^  /, ''));
                i++;
            }
            config.context = block.join('\n').trimEnd();
            continue;
        }
        i++;
    }
    // 列表段（workflow id 连字符形式如 spec-explore，与 rules 类型正交，故这里不校验类型）
    // rules 条目归一化（类型 id canonical + 语义名兼容），同类型按首次出现去重并逐条告警
    const seenTypes = new Set<SkillType>();
    for (const entry of readListSection(raw, /^rules:/)) {
        const type = normalizeRuleEntry(entry);
        if (type === null) {
            config.ruleWarnings.push(ruleEntryWarning(entry));
            continue;
        }
        if (seenTypes.has(type)) {
            continue;
        }
        seenTypes.add(type);
        config.rules.push(type);
    }
    config.workflows = readListSection(raw, /^workflows:/);
    config.tools = readListSection(raw, /^tools:/);
    // 项目技能段：两级列表（角色组 + 裸名条目）
    config.skills = readSkillsSection(raw);
    // compileCheck 段：仅承载原始解析结果（段缺失即 undefined，不填默认值）
    const compileCheck = parseCompileCheck(raw);
    if (compileCheck.present) {
        config.compileCheck = compileCheck;
    }
    const testGate = parseTestGate(raw);
    if (testGate.present) {
        config.testGate = testGate;
    }
    return config;
}

/**
 * 归一化 `skills:` 条目为**裸名**（技能文件名主干）。
 *
 * 规范形态是裸名（`frontend-design`，对应 `.iagent/skills/<name>.md`），
 * 但历史 AI 蒸馏曾写入路径形态（`.iagent/skills/frontend-design.md`）。
 * 若原样当裸名用，`resolveProjectSkillPath` 会拼成
 * `.iagent/skills/.iagent/skills/frontend-design.md.md` → 文件明明存在却报「不存在」。
 *
 * 本函数是唯一的条目归一化落点（MUST NOT 在解析与写回各自实现一套）：
 *   - 取路径末段并去掉 `.md` / `.markdown` 扩展名；
 *   - 结果为空时回退原文（不猜测）。
 *
 * 写回侧仍统一写裸名（见 `writeSkillsToConfig`），存量路径形态在读取时被兼容。
 */
export function normalizeSkillEntry(entry: string): string {
    const trimmed = entry.trim();
    if (trimmed === '') return trimmed;
    const base = trimmed.split(/[\\/]/).pop() ?? trimmed;
    const withoutExt = base.replace(/\.(?:md|markdown)$/i, '');
    return withoutExt.length > 0 ? withoutExt : trimmed;
}

/**
 * 读取 `skills:` 段（两级缩进列表）。
 *
 * ```yaml
 * skills:
 *   frontend:
 *     - frontend-design
 *   backend:
 *     - backend-design
 * ```
 *
 * 只接受 `frontend` / `backend` / `project` 三个角色；未知角色与非法条目忽略（不猜测）。
 * 条目经 `normalizeSkillEntry` 归一化为裸名（兼容历史路径形态）。
 */
export function readSkillsSection(raw: string): ProjectSkillGroup[] {
    const lines = raw.split(/\r?\n/);
    const groups: ProjectSkillGroup[] = [];
    let inSkills = false;
    let current: ProjectSkillGroup | null = null;
    for (const line of lines) {
        if (/^skills:\s*(#.*)?$/.test(line)) {
            inSkills = true;
            current = null;
            continue;
        }
        if (!inSkills) {
            continue;
        }
        if (line.trim().length === 0 || line.trim().startsWith('#')) {
            continue;
        }
        // 顶层键结束本段
        if (/^\S/.test(line)) {
            inSkills = false;
            current = null;
            continue;
        }
        const groupMatch = /^\s{2}([A-Za-z][\w-]*):\s*(#.*)?$/.exec(line);
        if (groupMatch) {
            const role = groupMatch[1].toLowerCase();
            current = (PROJECT_SKILL_ROLES as readonly string[]).includes(role)
                ? { role: role as ProjectSkillRole, entries: [] }
                : null;
            if (current) {
                groups.push(current);
            }
            continue;
        }
        const itemMatch = /^\s{4,}-\s*(\S+)\s*$/.exec(line);
        if (itemMatch && current) {
            const name = normalizeSkillEntry(itemMatch[1]);
            if (name.length > 0) {
                current.entries.push(name);
            }
        }
    }
    return groups;
}

/**
 * 列表条目行判定（YAML 块序列）。
 *
 * 缩进可有可无：`rules:` 下的 `- impl` 与 `  - impl` 都是合法 YAML 序列条目；
 * 早先只认缩进形态，导致零缩进配置被读成空列表并在对齐时重复追加。
 */
function isListEntryLine(line: string): boolean {
    return /^\s*-\s/.test(line);
}

/** 从 `from` 起找第一个非空、非注释行的下标（到文末返回 lines.length） */
function nextSignificantLine(lines: string[], from: number): number {
    let i = from;
    while (i < lines.length && (lines[i].trim() === '' || /^\s*#/.test(lines[i]))) {
        i++;
    }
    return i;
}

/**
 * 列表段的段体结束位置（条目 / 段内空行 / 段内注释都属段体）。
 *
 * 空行与注释行只在**其后仍有条目**时才计入段体：段尾的空行与注释属于段外，
 * 必须留给调用方逐字保留（否则会吞掉用户写在列表后的注释）。
 *
 * @param lines - config 全文按行拆分
 * @param start - 段头下一行的下标
 */
function findListBodyEnd(lines: string[], start: number): number {
    let i = start;
    while (i < lines.length) {
        if (isListEntryLine(lines[i])) {
            i++;
            continue;
        }
        if (lines[i].trim() === '' || /^\s*#/.test(lines[i])) {
            const next = nextSignificantLine(lines, i);
            if (next < lines.length && isListEntryLine(lines[next])) {
                i = next;
                continue;
            }
        }
        break;
    }
    return i;
}

/**
 * 读取 config.yaml 中某个列表段的条目（按出现顺序）。
 *
 * 供解析与遗留迁移共用：迁移须读**旧**类型 id 与旧 workflow id，
 * 而 `parseProjectConfig` 会按新类型过滤，故不能复用它读旧值。
 *
 * 段体规则见 {@link findListBodyEnd}：条目行（缩进可有可无）、段内空行与注释不结束段体；
 * 仅返回条目行（空行与注释行不计入条目）。
 *
 * @param raw - config 原始内容
 * @param sectionHead - 段头匹配（如 /^rules:/）
 * @returns 段内 `- <item>` 的非空条目（段不存在返回空数组）
 */
export function readListSection(raw: string, sectionHead: RegExp): string[] {
    const lines = raw.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        if (!sectionHead.test(lines[i])) {
            continue;
        }
        const items: string[] = [];
        const end = findListBodyEnd(lines, i + 1);
        for (let j = i + 1; j < end; j++) {
            if (!isListEntryLine(lines[j])) {
                continue;
            }
            const item = lines[j].replace(/^\s*-\s/, '').trim();
            if (item.length > 0) {
                items.push(item);
            }
        }
        return items;
    }
    return [];
}

/**
 * 读取单个规则文件内容（每行一条，忽略空行与 # 注释）。
 *
 * 人工域标记行本身不参与注入（`MANUAL_DOMAIN_MARKS` 两枚均过滤），
 * 标记区间内的规则行照常注入 —— 用户人工域规则与常量域规则同等生效。
 */
function readRuleFile(filePath: string): string[] {
    if (!fs.existsSync(filePath)) {
        return [];
    }
    return fs
        .readFileSync(filePath, 'utf8')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(
            (line) =>
                line.length > 0 &&
                !line.startsWith('#') &&
                line !== MANUAL_DOMAIN_MARKS.start &&
                line !== MANUAL_DOMAIN_MARKS.end
        );
}

/**
 * 读取并解析项目配置（config.yaml 引用 + rules 文件内容展开）。
 * 目录不存在返回 null；存在则返回解析结果（含缺失文件提示）。
 */
export function readProjectConfig(projectRoot: string): ResolvedProjectConfig | null {
    const raw = readConfigRaw(projectRoot);
    if (raw === null) {
        return null;
    }
    const { context, rules, ruleWarnings, workflows, tools, skills } = parseProjectConfig(raw);
    const resolved: ResolvedProjectConfig = {
        context,
        rules: {},
        missingRuleFiles: [],
        ruleWarnings,
        workflows,
        tools,
        skills,
        compileCheck: { ...DEFAULT_COMPILE_CHECK },
        compileCheckSource: 'default',
        compileCheckWarnings: [],
        testGate: { ...DEFAULT_TEST_GATE },
        apply: { ...DEFAULT_APPLY_CONFIG },
        applySource: 'default',
        applyWarnings: [],
    };
    const compileCheck = resolveCompileCheck(parseCompileCheck(raw));
    resolved.compileCheck = compileCheck.config;
    resolved.compileCheckSource = compileCheck.source;
    resolved.compileCheckWarnings = compileCheck.warnings;
    resolved.testGate = resolveTestGate(parseTestGate(raw));
    const apply = resolveApply(parseApply(raw));
    resolved.apply = apply.config;
    resolved.applySource = apply.source;
    resolved.applyWarnings = apply.warnings;

    for (const type of rules) {
        const ruleFile = path.join(projectRoot, RULES_DIR_NAME, ruleFileNameFor(type));
        if (!fs.existsSync(ruleFile)) {
            resolved.missingRuleFiles.push(type);
            continue;
        }
        const items = readRuleFile(ruleFile);
        if (items.length > 0) {
            resolved.rules[type] = items;
        }
    }
    return resolved;
}

/**
 * 旧名规则文件检测删除单步。
 *
 * init 的 created 分支与 `repairRuleFiles` 共用本函数，保证两条路径的删除行为与告警
 * 文案完全一致。检出即**整体删除**（不做内容合并读取），逐文件输出丢失风险 WARN。
 *
 * @param projectRoot - 项目根目录
 * @returns removed（已删除的项目相对 posix 路径）与 warnings（面向用户的告警行）
 */
export function removeLegacyRuleFiles(projectRoot: string): { removed: string[]; warnings: string[] } {
    const removed: string[] = [];
    const warnings: string[] = [];
    const rulesDir = path.join(projectRoot, RULES_DIR_NAME);
    if (!fs.existsSync(rulesDir)) {
        return { removed, warnings };
    }
    for (const legacyName of LEGACY_RULE_FILE_NAMES) {
        const target = path.join(rulesDir, legacyName);
        if (!fs.existsSync(target)) {
            continue;
        }
        const rel = toPosixPath(path.relative(projectRoot, target));
        const bare = legacyName.slice(0, -'.md'.length);
        const replacement = isSkillType(bare) ? `.iagent/rules/${ruleFileNameFor(bare)}` : '语义名规则文件';
        try {
            fs.rmSync(target, { force: true });
            removed.push(rel);
            warnings.push(
                `旧名规则文件 ${rel} 已整体删除：该文件可能承载你手写的内容，删除存在丢失风险；` +
                    `新规则请写入 ${replacement}`
            );
        } catch (error) {
            warnings.push(`旧名规则文件 ${rel} 删除失败（已跳过）：${describeError(error)}`);
        }
    }
    return { removed, warnings };
}

/**
 * 规则文件重建/修复（幂等、非阻断）：preservePaths 登记 → 旧名删除 → 缺失重建 →
 * 人工域外常量对齐（D-2 契约 / D-5 算法）。
 *
 * 项目无 `.iagent/`（未 init）时为空操作，MUST NOT 凭空创建配置目录。
 * 读写失败（权限 / 只读 / IO 异常）只记 WARN，MUST NOT 抛出或中断调用方。
 *
 * @param projectRoot - 项目根目录
 * @param options - preservePaths：本轮 legacy 迁移产出的规则文件（项目相对 posix 路径）
 * @returns 修复明细（路径为项目相对 posix 路径）
 */
export function repairRuleFiles(projectRoot: string, options: RuleRepairOptions = {}): RuleRepairReport {
    const report = emptyRuleRepair();
    const iagentDir = path.join(projectRoot, IAGENT_DIR_NAME);
    if (!fs.existsSync(iagentDir)) {
        return report;
    }
    const rulesDir = path.join(projectRoot, RULES_DIR_NAME);
    const preserve = new Set((options.preservePaths ?? []).map((item) => toPosixPath(item)));

    // 1. 本轮迁移产出：只登记、不对齐（目标不存在或非管理型路径安全忽略）
    const preservedTypes = new Set<SkillType>();
    for (const type of MANAGED_RULE_TYPES) {
        const rel = ruleRelPath(type);
        if (!preserve.has(rel)) {
            continue;
        }
        if (!fs.existsSync(path.join(projectRoot, rel))) {
            continue;
        }
        report.preserved.push(rel);
        preservedTypes.add(type);
    }

    // 2. 旧名检测删除（与 init 的 created 分支同一单步）
    const legacy = removeLegacyRuleFiles(projectRoot);
    report.removedOldName.push(...legacy.removed);
    report.warnings.push(...legacy.warnings);

    // 3/4. 缺失重建与人工域外对齐
    let rulesDirReady = fs.existsSync(rulesDir);
    for (const type of MANAGED_RULE_TYPES) {
        if (preservedTypes.has(type)) {
            continue;
        }
        const rel = ruleRelPath(type);
        const abs = path.join(projectRoot, rel);
        if (!fs.existsSync(abs)) {
            try {
                if (!rulesDirReady) {
                    fs.mkdirSync(rulesDir, { recursive: true });
                    rulesDirReady = true;
                }
                fs.writeFileSync(abs, defaultRuleFileContent(type), 'utf8');
                report.created.push(rel);
            } catch (error) {
                report.warnings.push(`规则文件 ${rel} 重建失败（已跳过）：${describeError(error)}`);
            }
            continue;
        }

        let existing: string;
        try {
            existing = fs.readFileSync(abs, 'utf8');
        } catch (error) {
            report.warnings.push(`规则文件 ${rel} 读取失败（已跳过错位对齐）：${describeError(error)}`);
            continue;
        }
        const parsed = parseManualDomains(existing);
        for (const issue of parsed.issues) {
            report.warnings.push(`规则文件 ${rel}：${issue}`);
        }
        const aligned = composeRuleFileContent(type, parsed.intervals);
        if (aligned === existing) {
            continue;
        }
        if (parsed.intervals.length === 0) {
            report.warnings.push(
                `规则文件 ${rel} 未检出人工域标记，已整块重写为常量内容：` +
                    `手写规则请置于 ${MANUAL_DOMAIN_MARKS.start} 与 ${MANUAL_DOMAIN_MARKS.end} 之间`
            );
        }
        try {
            fs.writeFileSync(abs, aligned, 'utf8');
            report.aligned.push(rel);
        } catch (error) {
            report.warnings.push(`规则文件 ${rel} 对齐写入失败（已跳过）：${describeError(error)}`);
        }
    }
    return report;
}

/**
 * init 时创建/修复 `.iagent/` 目录结构。
 *
 * 双层语义：
 * - `config.yaml` 不存在（created）→ 创建 config.yaml + 三份语义名规则文件；
 *   写文件前**先执行旧名检测删除**（无 config.yaml 但存在 impl.md 时不得逃过清理）；
 *   已存在的语义名文件不覆盖、不做常量对齐，记 WARN 提示改用 `iagent update` 修复；
 * - `config.yaml` 已存在（exists）→ 转 `repairRuleFiles`（旧名清理 / 缺失重建 / 人工域外对齐），
 *   再执行 `alignRulesInConfig`（`rules:` 段非破坏补齐）。
 *
 * `config.yaml` 的保留语义为「**除 `rules:` 段外**逐字保留」—— `rules:` 段只做非破坏对齐
 * （已覆盖管理型三类型时零写入），其余段（含未知段与注释）MUST 逐字保留。
 *
 * @param projectRoot - 项目根目录
 * @param options - preservePaths：本轮 legacy 迁移产出的规则文件（两分支均透传）
 */
export function ensureProjectConfig(
    projectRoot: string,
    options: EnsureProjectConfigOptions = {}
): {
    state: 'created' | 'exists';
    ruleFiles: string[];
    ruleRepair: RuleRepairReport;
    /** `rules:` 段对齐结果（created 分支为空操作） */
    ruleAlign: RuleAlignResult;
} {
    const configPath = path.join(projectRoot, CONFIG_FILE_NAME);
    if (fs.existsSync(configPath)) {
        return {
            state: 'exists',
            ruleFiles: [],
            ruleRepair: repairRuleFiles(projectRoot, { preservePaths: options.preservePaths }),
            ruleAlign: alignRulesInConfig(projectRoot),
        };
    }

    const ruleRepair = emptyRuleRepair();
    const preserve = new Set((options.preservePaths ?? []).map((item) => toPosixPath(item)));
    const rulesDir = path.join(projectRoot, RULES_DIR_NAME);
    fs.mkdirSync(rulesDir, { recursive: true });
    fs.writeFileSync(configPath, defaultConfigFileContent(), 'utf8');

    // 旧名清理无条件执行（先于新名文件写入）
    const legacy = removeLegacyRuleFiles(projectRoot);
    ruleRepair.removedOldName.push(...legacy.removed);
    ruleRepair.warnings.push(...legacy.warnings);

    const created: string[] = [];
    for (const type of MANAGED_RULE_TYPES) {
        const ruleFile = path.join(rulesDir, ruleFileNameFor(type));
        const rel = ruleRelPath(type);
        if (fs.existsSync(ruleFile)) {
            // created 分支不进入常量对齐：既有文件字节不变
            if (preserve.has(rel)) {
                ruleRepair.preserved.push(rel);
            } else {
                ruleRepair.warnings.push(
                    `规则文件 ${rel} 已存在，未做常量对齐；内容可能过期，可运行 \`iagent update\` 修复`
                );
            }
            continue;
        }
        fs.writeFileSync(ruleFile, defaultRuleFileContent(type), 'utf8');
        created.push(path.relative(projectRoot, ruleFile));
        ruleRepair.created.push(rel);
    }
    return { state: 'created', ruleFiles: created, ruleRepair, ruleAlign: emptyRuleAlign() };
}

/**
 * 列出 rules/ 目录下已有的规则文件（项目相对路径）。
 *
 * 双形态识别：语义名（`coding-rules.md` / `testing-rules.md` / `spec.md`）与
 * **映射外**类型的合法 id 回退名（如用户自建的 `commit.md`）；映射内类型的旧名
 * （`impl.md` / `test.md`）不列出（旧名整体删除、不做兼容读取）。
 */
export function listRuleFiles(projectRoot: string): string[] {
    const rulesDir = path.join(projectRoot, RULES_DIR_NAME);
    if (!fs.existsSync(rulesDir)) {
        return [];
    }
    return fs
        .readdirSync(rulesDir)
        .filter((name) => ruleFileTypeFor(name) !== null)
        .map((name) => path.join(RULES_DIR_NAME, name));
}

/**
 * 段替换的纯函数实现：逐行扫描原始内容，只替换命中的目标段，其余行逐字保留
 * （含注释行与未知段），MUST NOT 重新序列化整个 YAML。
 *
 * 命中目标段时以 renderSection 渲染的新内容替换原段头与段体。
 * 返回内容统一以单个换行结尾（与原回写路径的落盘格式一致）。
 *
 * @param raw - config 原始内容
 * @param sectionHead - 目标段头的行匹配（如 /^workflows:/）
 * @param findSectionBodyEnd - 传入段头下一行的下标，返回原段体结束后的下标（段体行被跳过）
 * @param renderSection - 渲染新段内容（段头 + 缩进体），逐行压入 out
 * @param options - appendWhenMissing：段头未命中时是否在文末追加（默认 true，回写路径沿用；
 *                  遗留迁移传 false —— 旧配置本就没有该段时不得凭空补一个）
 * @returns 替换后的内容，以及是否命中目标段
 */
export function replaceConfigSectionInRaw(
    raw: string,
    sectionHead: RegExp,
    findSectionBodyEnd: (lines: string[], start: number) => number,
    renderSection: (out: string[]) => void,
    options: { appendWhenMissing?: boolean } = {}
): { content: string; found: boolean } {
    const lines = raw.split(/\r?\n/);
    const out: string[] = [];
    let i = 0;
    let found = false;

    while (i < lines.length) {
        // 命中目标段：替换为渲染内容，并跳过原段体
        if (sectionHead.test(lines[i])) {
            found = true;
            renderSection(out);
            i = findSectionBodyEnd(lines, i + 1);
            continue;
        }
        out.push(lines[i]);
        i++;
    }
    // 原 config 无该段
    if (!found) {
        if (options.appendWhenMissing === false) {
            return { content: raw, found: false };
        }
        // 文末追加（与上一行以空行分隔）
        if (out.length > 0 && out[out.length - 1] !== '') {
            out.push('');
        }
        renderSection(out);
    }
    // 统一以单个换行结尾：去掉原文末尾的空行（否则每次回写都会累积一个空行，破坏幂等）
    while (out.length > 0 && out[out.length - 1] === '') {
        out.pop();
    }
    return { content: out.join('\n') + '\n', found };
}

/**
 * 段替换并落盘：写入前确保 .iagent/ 目录存在
 * （config.yaml 不存在时先以默认内容为基底）。
 *
 * @param projectRoot - 项目根目录
 * @param sectionHead - 目标段头的行匹配（如 /^workflows:/）
 * @param findSectionBodyEnd - 传入段头下一行的下标，返回原段体结束后的下标
 * @param renderSection - 渲染新段内容（段头 + 缩进体），逐行压入 out
 */
function replaceConfigSection(
    projectRoot: string,
    sectionHead: RegExp,
    findSectionBodyEnd: (lines: string[], start: number) => number,
    renderSection: (out: string[]) => void
): void {
    const raw = readConfigRaw(projectRoot) ?? defaultConfigFileContent();
    const { content } = replaceConfigSectionInRaw(raw, sectionHead, findSectionBodyEnd, renderSection);

    // 确保配置目录存在（config.yaml 不存在时首次创建）
    const configDir = path.join(projectRoot, IAGENT_DIR_NAME);
    if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
    }
    fs.writeFileSync(path.join(projectRoot, CONFIG_FILE_NAME), content, 'utf8');
}

/**
 * 列表段（rules / workflows / tools）的段体结束位置。
 *
 * 与 {@link readListSection} 共用同一扫描口径：零缩进条目、段内空行与段内注释
 * 都属段体，使读取与回写对「段体范围」的判定一致（否则回写会把旧条目留在段外，
 * 造成重复追加）。
 */
export function findListSectionEnd(lines: string[], start: number): number {
    return findListBodyEnd(lines, start);
}

/**
 * context 段体（`context: |` 后的缩进块）结束位置。
 * 空行仅在其后方仍有缩进行时才计入段体（YAML 块标量允许块内空行），
 * 从而不吞掉段体之后的空行——其余行必须逐字保留。
 */
function findContextBlockEnd(lines: string[], start: number): number {
    let i = start;
    let bodyEnd = start;
    while (i < lines.length) {
        if (lines[i].startsWith('  ')) {
            i++;
            bodyEnd = i;
            continue;
        }
        if (lines[i].trim() === '') {
            i++;
            continue;
        }
        break;
    }
    return bodyEnd;
}

/**
 * 更新 config.yaml 的 workflows 字段（保留 context/rules 不动）。
 * 若 config.yaml 不存在则先创建目录与默认 context/rules，再写入指定 workflows。
 *
 * @param projectRoot - 项目根目录
 * @param workflows - 要写入的 workflow id 列表
 */
export function writeWorkflowsToConfig(projectRoot: string, workflows: string[]): void {
    replaceConfigSection(
        projectRoot,
        /^workflows:/,
        findListSectionEnd,
        (out) => {
            out.push('workflows:');
            for (const wf of workflows) {
                out.push(`  - ${wf}`);
            }
        }
    );
}

/**
 * 缩进子段的段体结束位置（如 `skills:` 下挂角色组 + 条目）。
 *
 * 段体行必须带缩进；空行仅在其后仍有缩进行时才计入，避免吞掉后续段的空行。
 */
function findIndentedSectionEnd(lines: string[], start: number): number {
    let i = start;
    let bodyEnd = start;
    while (i < lines.length) {
        if (/^\s+\S/.test(lines[i])) {
            i++;
            bodyEnd = i;
            continue;
        }
        if (lines[i].trim() === '') {
            i++;
            continue;
        }
        break;
    }
    return bodyEnd;
}

/**
 * 回写 config.yaml 的 `skills:` 段（保留其余行逐字不变）。
 *
 * 写回统一为**裸名**形态（经 `normalizeSkillEntry` 归一化；存量路径形态在下次写回时被收敛），
 * 避免解析侧与写回侧出现两套条目形态。
 *
 * @param projectRoot - 项目根目录
 * @param groups - 角色分组与条目
 */
export function writeSkillsToConfig(projectRoot: string, groups: readonly ProjectSkillGroup[]): void {
    replaceConfigSection(
        projectRoot,
        /^skills:\s*(#.*)?$/,
        findIndentedSectionEnd,
        (out) => {
            out.push('skills:');
            for (const group of groups) {
                out.push(`  ${group.role}:`);
                for (const entry of group.entries) {
                    const name = normalizeSkillEntry(entry);
                    if (name.length > 0) {
                        out.push(`    - ${name}`);
                    }
                }
            }
        }
    );
}

/**
 * 把单个技能注册到 `skills:` 段（幂等：同名条目已存在时不重复追加）。
 *
 * @returns 本次是否发生写入
 */
export function registerSkillInConfig(
    projectRoot: string,
    role: ProjectSkillRole,
    name: string
): boolean {
    const raw = readConfigRaw(projectRoot) ?? defaultConfigFileContent();
    const groups = readSkillsSection(raw);
    const bare = normalizeSkillEntry(name);
    const existing = groups.find((group) => group.role === role);
    if (existing) {
        if (existing.entries.includes(bare)) {
            return false;
        }
        existing.entries.push(bare);
    } else {
        groups.push({ role, entries: [bare] });
    }
    writeSkillsToConfig(projectRoot, groups);
    return true;
}

/**
 * 从 `skills:` 段逐条移除声明（与 `registerSkillInConfig` 对称）。
 *
 * 语义边界（ADR-0006）：
 *   - 只删除**条目行**，角色组头即使变空也保留（不删组）
 *   - 写回走逐行段替换，`skills:` 段外的注释、空行与未知段逐字保留
 *   - 未声明的名称不报错、不写入（幂等）
 *
 * **调用方**须自行完成「仅允许移除缺失声明」的守护（见 `iagent skills --prune`）；
 * 本函数只做机械删除，不判定技能文件是否存在。
 *
 * @param projectRoot - 项目根目录
 * @param names - 要移除的声明名（可含路径形态，经 `normalizeSkillEntry` 归一）
 * @returns 实际移除的名称（归一后的裸名，按入参顺序去重）
 */
export function removeSkillFromConfig(
    projectRoot: string,
    names: readonly string[]
): { removed: string[] } {
    const raw = readConfigRaw(projectRoot);
    if (raw === null) {
        return { removed: [] };
    }
    const targets = new Set<string>();
    for (const name of names) {
        const bare = normalizeSkillEntry(name);
        if (bare.length > 0) targets.add(bare);
    }
    if (targets.size === 0) {
        return { removed: [] };
    }
    const before = readSkillsSection(raw);
    const removed: string[] = [];
    const seen = new Set<string>();
    for (const name of names) {
        const bare = normalizeSkillEntry(name);
        if (bare.length === 0 || seen.has(bare)) continue;
        seen.add(bare);
        for (const group of before) {
            if (group.entries.includes(bare)) {
                removed.push(bare);
                break;
            }
        }
    }
    if (removed.length === 0) {
        return { removed: [] };
    }
    const replaced = replaceConfigSectionInRaw(
        raw,
        /^skills:\s*(#.*)?$/,
        findIndentedSectionEnd,
        (out) => {
            out.push('skills:');
            for (const group of before) {
                out.push(`  ${group.role}:`);
                for (const entry of group.entries) {
                    if (targets.has(entry)) continue;
                    out.push(`    - ${entry}`);
                }
            }
        }
    );
    const configDir = path.join(projectRoot, IAGENT_DIR_NAME);
    if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
    }
    fs.writeFileSync(path.join(projectRoot, CONFIG_FILE_NAME), replaced.content, 'utf8');
    return { removed };
}

/**
 * 回写 config.yaml 的 context 段（`context: |` + 缩进块），其余行逐字保留。
 * 若 config.yaml 不存在则先创建 .iagent/ 目录与默认配置，再写入指定 context。
 *
 * @param projectRoot - 项目根目录
 * @param context - 项目背景多行文本（每行统一缩进 2 空格）
 */
export function writeContextToConfig(projectRoot: string, context: string): void {
    const contentLines = context.trimEnd().split(/\r?\n/);
    replaceConfigSection(
        projectRoot,
        /^context:\s*\|/,
        findContextBlockEnd,
        (out) => {
            out.push('context: |');
            for (const line of contentLines) {
                // 块内空行保持为空行，不写出行尾多余空格
                out.push(line.length > 0 ? `  ${line}` : '');
            }
        }
    );
}

/**
 * 回写 config.yaml 的 `rules:` 段（保留其余行逐字不变）。
 *
 * 逐行段替换（复用 `replaceConfigSection`），MUST NOT 重新序列化整个 YAML ——
 * 注释行与未知段（如 `skills` / `compileCheck`）逐字保留。
 *
 * @param projectRoot - 项目根目录
 * @param types - 要写入的规则类型（顺序即注入顺序）
 */
export function writeRulesToConfig(projectRoot: string, types: readonly SkillType[]): void {
    replaceConfigSection(
        projectRoot,
        /^rules:/,
        findListSectionEnd,
        (out) => {
            out.push('rules:');
            for (const type of types) {
                out.push(`  - ${type}`);
            }
        }
    );
}

/** `alignRulesInConfig` 结果 */
export interface RuleAlignResult {
    /** unchanged：三类型已被任一形态覆盖（零写入）；aligned：已追加缺失类型；failed：写入失败 */
    state: 'unchanged' | 'aligned' | 'failed';
    /** 本次追加的类型（仅 aligned 时非空） */
    added: SkillType[];
    /** 告警行（写入失败等） */
    warnings: string[];
}

/** 空对齐结果 */
function emptyRuleAlign(): RuleAlignResult {
    return { state: 'unchanged', added: [], warnings: [] };
}

/**
 * `rules:` 段非破坏对齐（D2 / D6）。
 *
 * 判定管理型三类型（`impl` / `test` / `spec`）是否均已被**任一形态**（类型 id 或语义名）
 * 覆盖：全已覆盖 → `unchanged`（文件字节不变，幂等）；否则把缺失类型**追加到既有段体
 * 末尾**并写回。
 *
 * 约束：段体原文（既有条目、行内注释、段内注释行，含无法识别的条目）逐字保留、顺序不变；
 * MUST NOT 删除声明了但文件缺失的条目；`rules:` 段缺失时按段替换的 `appendWhenMissing`
 * 默认语义追加该段。写入失败只记 WARN，MUST NOT 抛出或中断调用方。
 *
 * @param projectRoot - 项目根目录
 */
export function alignRulesInConfig(projectRoot: string): RuleAlignResult {
    const result = emptyRuleAlign();
    const raw = readConfigRaw(projectRoot);
    if (raw === null) {
        // 无 config.yaml：由 ensureProjectConfig 的 created 分支负责生成规范默认内容
        return result;
    }
    const entries = readListSection(raw, /^rules:/);
    const covered = new Set<SkillType>();
    for (const entry of entries) {
        const type = normalizeRuleEntry(entry);
        if (type !== null) {
            covered.add(type);
        }
    }
    const missing = MANAGED_RULE_TYPES.filter((type) => !covered.has(type));
    if (missing.length === 0) {
        return result;
    }
    // 段体原文（条目 / 行内注释 / 段内注释行）逐字保留，只在其后追加缺失类型
    const lines = raw.split(/\r?\n/);
    const headIndex = lines.findIndex((line) => /^rules:/.test(line));
    const bodyEnd = findListBodyEnd(lines, headIndex + 1);
    const bodyLines = lines.slice(headIndex + 1, bodyEnd);
    try {
        replaceConfigSection(
            projectRoot,
            /^rules:/,
            findListSectionEnd,
            (out) => {
                out.push('rules:');
                out.push(...bodyLines);
                for (const type of missing) {
                    out.push(`  - ${type}`);
                }
            }
        );
    } catch (error) {
        result.state = 'failed';
        result.warnings.push(`rules: 段对齐写入失败（已跳过）：${describeError(error)}`);
        return result;
    }
    result.state = 'aligned';
    result.added = missing;
    return result;
}

/**
 * 更新 config.yaml 的 tools 字段（保留其他段不动）。
 * 若 config.yaml 不存在则先创建目录与默认配置，再写入指定 tools。
 *
 * @param projectRoot - 项目根目录
 * @param tools - 要写入的工具 id 列表
 */
export function writeToolsToConfig(projectRoot: string, tools: string[]): void {
    replaceConfigSection(
        projectRoot,
        /^tools:/,
        findListSectionEnd,
        (out) => {
            out.push('tools:');
            for (const t of tools) {
                out.push(`  - ${t}`);
            }
        }
    );
}

/**
 * 解析生效的工具列表：CLI --tools > config tools > 默认工具集（全部 AI_TOOLS 排除 opt-in）。
 *
 * @param cliTools - CLI --tools 参数值（逗号分隔字符串，可选）
 * @param configTools - .iagent/config.yaml 的 tools 列表（可选）
 * @param allTools - AI_TOOLS 全量列表
 * @returns 生效的工具对象列表；非法 id 直接抛错
 */
export function resolveActiveTools(
    cliTools: string | undefined,
    configTools: string[] | undefined,
    allTools: AIToolOption[]
): AIToolOption[] {
    const raw: string[] = cliTools
        ? cliTools.split(/[,\s]+/).filter((t) => t.length > 0)
        : configTools && configTools.length > 0
            ? configTools
            : allTools.filter((t) => !t.optIn).map((t) => t.value);

    const resolved: AIToolOption[] = [];
    for (const id of raw) {
        const tool = allTools.find((t) => t.value === id);
        if (!tool) {
            throw new Error(`未知的工具标识：${id}（可选：${allTools.map((t) => t.value).join(', ')}）`);
        }
        resolved.push(tool);
    }
    return resolved;
}
