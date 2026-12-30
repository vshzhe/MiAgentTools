/**
 * 委托模式词汇单一源（只保留执行归属）。
 *
 * 门授权已迁到运行记录（`iagent spec run`），不再通过技能调用参数传递；
 * 旧 `gate-skip` / `auto-mode` 参数不再解析。`GATE_SKIP_IDS` 仅作为既可自动
 * 预授权例行同意门的标识集合保留，供门策略与协议校验使用。
 *
 * 本模块是**叶依赖**：MUST NOT 导入 templates / registry。
 */

/** 执行归属轴（委托模式 delegation mode，与宿主原生 mode 字段无关） */
export type DelegationMode = 'interactive' | 'delegated';

/** 全部委托模式（展示与校验用） */
export const DELEGATION_MODES: readonly DelegationMode[] = ['interactive', 'delegated'];

/** 可自动预授权的例行同意门 id 集合（旧名保留，避免门策略出现第二份清单） */
export const GATE_SKIP_IDS: readonly string[] = ['design-confirmation'];

/** 参数键：唯一可传的委托模式键 */
export const DELEGATION_MODE_PARAM = 'mode';

/** 解析后的委托契约 */
export interface DelegationContract {
    /** 执行归属（调用方原值；非法值回落 interactive） */
    mode: DelegationMode;
    /** 解析期间的 WARN（未知参数键 / 非法模式） */
    warnings: string[];
}

/** 可解析的参数键集合（其余键一律忽略并记 WARN） */
const KNOWN_PARAMS: ReadonlySet<string> = new Set([DELEGATION_MODE_PARAM]);

/**
 * 解析委托参数。
 *
 * 只接受 `mode`；旧 `gate-skip` / `auto-mode` 视为未知参数并告警，不据此跳过任何门。
 */
export function resolveDelegationContract(
    options: Record<string, string> = {}
): DelegationContract {
    const warnings: string[] = [];
    let mode: DelegationMode = 'interactive';
    const rawMode = options[DELEGATION_MODE_PARAM];
    if (rawMode !== undefined) {
        if ((DELEGATION_MODES as readonly string[]).includes(rawMode)) {
            mode = rawMode as DelegationMode;
        } else {
            warnings.push(
                `WARN: 忽略未知委托模式 ${DELEGATION_MODE_PARAM}=${rawMode}（可选：${DELEGATION_MODES.join(' / ')}），按 interactive 处理`
            );
        }
    }
    for (const key of Object.keys(options)) {
        if (!KNOWN_PARAMS.has(key)) {
            warnings.push(
                `WARN: 忽略未知委托参数 ${key}（仅支持 ${DELEGATION_MODE_PARAM}；门授权见 iagent spec run）`
            );
        }
    }
    return { mode, warnings };
}

/**
 * 渲染模板正文用的双轴契约段（两轴说明 + 不可互换声明）。
 *
 * 模板 MUST 插值引用本函数，MUST NOT 手写第二份取值表。
 */
export function renderDelegationModeContract(): string {
    const modes = DELEGATION_MODES.map((item) => `\`${item}\``).join(' / ');
    return [
        '**委托模式契约（只描述执行归属）**',
        '',
        `- \`${DELEGATION_MODE_PARAM}\`：${modes}。\`delegated\` = 抑制结尾停点、抑制被委派技能自身验证、输出结构化回执、**回执后父编排在同一用户回合内继续**。`,
        '- 委托模式不豁免任何确认门。门是否已授权只看运行记录；阶段调用不携带“跳过门”参数。',
        '- 父编排传 `run=<id>` 供阶段查询运行状态；阶段技能通过 `iagent spec run gate-check` 判断自身门是否已授权。',
    ].join('\n');
}

/**
 * 渲染单个委托模式参数（`mode=<mode>`）。
 *
 * 模板正文中的具体委派语句 MUST 经本函数插值，MUST NOT 手写 `mode=delegated` 一类字面量。
 */
export function renderDelegationModeOption(mode: DelegationMode): string {
    return `${DELEGATION_MODE_PARAM}=${mode}`;
}

/**
 * 渲染委托模式的取值集合（`mode=interactive|delegated`）。
 *
 * 供 Input 契约等需要枚举取值的正文插值。
 */
export function renderDelegationModeOptions(): string {
    return `${DELEGATION_MODE_PARAM}=${DELEGATION_MODES.join('|')}`;
}
