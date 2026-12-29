/**
 * CodeGraph 能力探测顺序与锁阶梯的唯一口径源。
 *
 * 背景（变更 upgrade-workflow-efficiency 的 DEC-4）：技能正文曾把「先跑 `codegraph_status`」
 * 写成硬约束、并在归档时无条件 `codegraph sync` —— 前者把探测绑定到单一工具名（宿主并不保证
 * MCP 工具齐全），后者与 daemon 的合法 writer 争锁。故把两段口径收敛到本模块：
 *
 *   - `renderCodegraphProbeOrder({ withCli })`：同一函数两种渲染（三通道 / 仅 MCP 两通道），
 *     调用方按自身是否持有 CLI 权限选择；MUST NOT 另立第二份手写文本。
 *   - `CODEGRAPH_LOCK_LADDER`：锁阶梯（读 `writer.pid` → 存活只读复用 → 不存活才 unlock），
 *     含 JSON 判据与「仅无 daemon 时按需 sync 一次」条件句。
 *
 * 两条判据 MUST 区分：判**索引可用性**只走能力探测通道，MUST NOT 用 `.codegraph/` 目录
 * 存在性（点号目录的 Glob 存在假阴性）；判 **daemon 存活** 读取 `.codegraph/writer.pid`
 * 属显式路径读取（失败即「无 daemon」），不违反该护栏。
 */

/** 探测顺序渲染选项 */
export interface CodegraphProbeOrderOptions {
    /**
     * 是否包含第三通道（CLI）。
     *
     * `true` → 三通道全文，调用方 MUST 同时具备 `CODEGRAPH_CLI` 白名单条目；
     * `false` → 仅 MCP 两通道，并声明「本技能不执行 CLI，第三通道不适用」。
     */
    withCli: boolean;
}

/** 共同的护栏句（两形态一致）：工具名缺失 ≠ 索引不可用；目录存在性不构成判据 */
const PROBE_GUARDRAILS = [
    '- **工具名缺失 ≠ 索引不可用**：某一通道在当前宿主不存在，只说明该通道不可用，MUST NOT 据此断言索引未初始化。',
    '- MUST NOT 用「`.codegraph/` 目录是否存在」判定索引可用性（点号目录的 Glob 存在假阴性）；目录存在性不构成可用性判据。',
];

/**
 * 渲染 CodeGraph 能力探测顺序。
 *
 * @param options - `withCli` 决定是否渲染第三通道（CLI）
 * @returns 可直接内联进技能正文的 Markdown 段
 */
export function renderCodegraphProbeOrder(options: CodegraphProbeOrderOptions): string {
    if (!options.withCli) {
        return [
            '**CodeGraph 能力探测（本技能不执行 CLI：仅两通道，任一成功即视为可用）**：',
            '1. 先调用 MCP 具名工具（`codegraph_explore` / `codegraph_status` 等）——能返回结果即视为可用；',
            '2. 若 MCP 具名工具未暴露，改看 `codegraph_explore` 返回的**时效横幅**（含索引构建/滞后提示）——横幅存在即视为可用。',
            '- 本技能不执行 CLI：第三通道（CLI 状态查询）不适用，MUST NOT 据其判定索引不可用。',
            ...PROBE_GUARDRAILS,
        ].join('\n');
    }
    return [
        '**CodeGraph 能力探测（按顺序尝试，三条通道任一成功即视为可用）**：',
        '1. 先调用 MCP 具名工具（`codegraph_explore` / `codegraph_status` 等）——能返回结果即视为可用；',
        '2. 若 MCP 具名工具未暴露，改看 `codegraph_explore` 返回的**时效横幅**（含索引构建/滞后提示）——横幅存在即视为可用；',
        '3. 若前两条通道均不可得，再经 Bash 运行 `codegraph status --json`——命令成功并返回 JSON 即视为可用。',
        ...PROBE_GUARDRAILS,
    ].join('\n');
}

/**
 * CodeGraph 调用纪律（唯一源，变更 improve-continuation-and-codegraph-resilience / D5 / D7）。
 *
 * 跨宿主只保证 `codegraph_explore` 可用；其余具名工具是「宿主暴露时可选」，
 * 缺失不构成「索引不可用」。并发调用是 busy 排队的来源，故必须串行。
 */
export const CODEGRAPH_CALL_DISCIPLINE: string = [
    '**CodeGraph 调用纪律（主通道优先，串行执行）**：',
    '1. **主通道**是 `codegraph_explore`（文件结构发现 / 符号定位 / 任务级上下文均可用一次自然语言查询完成）；`codegraph_impact` 为**可选增强**；',
    '2. `codegraph_files` / `codegraph_search` / `codegraph_context` / `codegraph_node` / `codegraph_callers` / `codegraph_callees` 为「**宿主暴露时可选**」通道：缺失时改用主通道，MUST NOT 记为「索引不可用」，MUST NOT 反复调用缺失工具；',
    '3. **一次广查询优先**：多符号或多主题合并为一次 `codegraph_explore`；单次查询 `maxFiles` 默认不超过 12；',
    '4. **串行**：同一时刻只发一个 CodeGraph 调用；需要多次查询时串行执行，MUST NOT 并行发起多个调用（并发正是 busy 排队的来源）。',
].join('\n');

/**
 * CodeGraph busy 阶梯（唯一源）：等待 → 同调用重试 ≤2 → 本步骤降级内置工具 + WARN。
 *
 * 与锁阶梯分工：busy 是**排队**，不是写锁争用 —— MUST NOT 触发 unlock / sync。
 * 锁冲突与重建文案由 `CODEGRAPH_LOCK_CONFLICT_PATTERNS` 识别，进入锁阶梯而非本阶梯。
 */
export const CODEGRAPH_BUSY_LADDER: string = [
    '**CodeGraph busy 阶梯（排队不是错误，也不是索引不可用；耗尽即跳过，不阻塞流程）**：',
    '1. 识别 `busy serving other concurrent requests` 一类排队文案时，**等待 5–10 秒**；',
    '2. 重试**同一调用**（同一查询参数），至多 **2 次**（合计至多 3 次调用，MUST NOT 超出）；',
    '3. 仍 busy → 该 CodeGraph **步骤**记为 `skipped-busy`，改用内置工具（Glob / Grep）补足该步骤所需信息并记 WARN，**随后继续流程**；Glob / Grep 也无法覆盖时，该步骤结论记「未覆盖（CodeGraph busy 跳过）」，MUST NOT 据此停止或反复重试；',
    '4. MUST NOT 因 busy 判「索引不可用」，MUST NOT 执行 `codegraph unlock` 或显式 `codegraph sync`；同一会话内已记 `skipped-busy` 的同类调用 MUST NOT 再次发起（避免重复排队）。',
    '5. **锁冲突 MUST NOT 判为 busy**：失败文案含 `CodeGraph database is locked by another process` 或 `CodeGraph index rebuild is in progress` 时，按**锁阶梯**重新判定并分流（见 `CODEGRAPH_LOCK_CONFLICT_PATTERNS`），MUST NOT 走本阶梯的「重试 2 次后静默降级」路径。',
].join('\n');

/**
 * CodeGraph 可跳过步骤的统一出口（唯一源）。
 *
 * 为何需要：busy / 锁冲突 / 具名工具缺失三类「无法得到结果」在模板中若只写「降级」，
 * 模型会把降级理解为重试或停顿。本段明确：CodeGraph 步骤是**可跳过的增强**，
 * 跳过不阻断归档 / 探索 / 调试主流程，且每次跳过 MUST 留痕。
 */
export const CODEGRAPH_SKIP_POLICY: string = [
    '**CodeGraph 步骤可跳过（统一出口）**：',
    '- 以下任一情形，该 CodeGraph 步骤 MUST 记为 `skipped-*` 并**继续主流程**，不得停止、不得反复重试：`skipped-busy`（busy 阶梯耗尽）/ `skipped-lock`（锁阶梯不可解）/ `skipped-unavailable`（能力探测三通道全失败）；',
    '- 跳过 MUST 在产物中留痕（一行：步骤名 + 跳过原因 + 降级所用工具），使「没查到」与「项目中确实没有」可区分；',
    '- 跳过 MUST NOT 被表述为「已完成 CodeGraph 检查」；',
    '- 同一会话内对同一 CodeGraph 步骤至多发起一轮完整阶梯，后续同类步骤直接复用该次跳过结论，MUST NOT 重复排队。',
].join('\n');

/**
 * CodeGraph CLI 边界（唯一源）：只有 status / unlock / sync 是真实子命令。
 *
 * MCP 工具名（search / files / context / impact）不是 CLI 子命令，误用会产生
 * `unknown command` 并浪费回合。
 */
export const CODEGRAPH_CLI_BOUNDARY: string = [
    '**CodeGraph CLI 边界（子命令白名单）**：',
    '1. CLI 仅允许 `codegraph status --json` / `codegraph unlock` / `codegraph sync`（后两者受锁阶梯约束）；锁状态查询与陈旧锁产物清理 MAY 经 `iagent codegraph status --json` / `iagent codegraph cleanup --json` 执行（需 `Bash(iagent:*)` 权限，无权限技能 MUST NOT 调用）；',
    '2. MUST NOT 把 MCP 工具名当 CLI 子命令：`codegraph search` / `codegraph files` / `codegraph context` / `codegraph impact` 均**不存在**；',
    '3. 遇 `unknown command` → 立即改用 MCP 主通道完成该次检索，MUST NOT 重试同类 CLI 子命令。',
    '4. **`unlock` 触发条件与效果**：仅当 `codegraph.lock` 的裸 PID 已死且无任何存活写者（`lockState=stale-recoverable`）时执行**恰一次**；它删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**（死 PID 由 CodeGraph 下次 acquire 自愈）。MUST NOT 把「`writer.pid` 不存活」当作 unlock 的触发条件。',
    '5. **`sync` 触发条件**：仅当 `lockState=no-lock`（确认无 daemon 且无写锁）时按需执行**恰一次**；`healthy-writer` / `stale-suspect` / `rebuild-in-progress` 时 MUST NOT 显式 sync。',
    '6. **`cleanup` 触发条件与效果**：`lockState=stale-cleanable` 或任务操作收尾时执行 `iagent codegraph cleanup --json` **恰一次**；仅删除可证明已死 PID 的锁产物，存活与不可解析产物一律保留；不发送终止信号、不停止存活 daemon。',
].join('\n');

/**
 * 锁阶梯文本（唯一源）：四类锁产物 + 日志时间戳三元一致性。
 *
 * 语义变更（变更 `harden-codegraph-lock-recovery`）：
 *   - 不再把「PID 存活」等同于「daemon 健康」—— PID 可能被系统复用；
 *   - `codegraph unlock` 只删 `codegraph.lock`，**不删 `writer.pid`**，故
 *     「`writer.pid` 不存活」不再是 unlock 的触发条件；
 *   - 判定结论由 `src/core/codegraph-state.ts` 的 `evaluateCodegraphLock` 给出，
 *     正文只描述如何消费该结论，MUST NOT 让模型重新推理判定。
 */

/** 锁阶梯渲染选项 */
export interface CodegraphLockLadderOptions {
    /**
     * 是否包含 CLI 动作（unlock / sync）。
     *
     * `true` → 完整五态分流（含 `unlock-once` / `sync-once`），调用方 MUST 同时具备
     * `CODEGRAPH_CLI` 白名单条目；
     * `false` → 只读形态：只描述采集、判定与降级，MUST NOT 出现 unlock / sync 指令。
     */
    withCli: boolean;
}

/** 五态分流的只读部分（两形态共享） */
const LOCK_STATE_TABLE_READONLY = [
    '| lockState | 语义 | 动作 |',
    '| :--- | :--- | :--- |',
    '| `healthy-writer` | 锁记录 PID 存活 + 日志同 PID 时间戳一致（三元一致性通过） | 只读复用既有索引；禁止 unlock / sync |',
    '| `stale-suspect` | PID 复用、时间戳不符或解析失败（证据不足以证明活跃） | 只读复用；查询失败降级 Glob / Grep + WARN；**禁止 unlock、禁止删除任何锁产物** |',
    '| `rebuild-in-progress` | `rebuild.pid` 的 PID 存活（`codegraph index` 重建中） | 等待后重试**一次**；仍失败记 `skipped-lock` + 降级；禁止 unlock |',
];

/** 六态分流的 CLI 部分 */
const LOCK_STATE_TABLE_CLI = [
    '| `stale-recoverable` | `codegraph.lock` 的 PID 已死且无任何存活写者 | 执行 `codegraph unlock` **恰一次** + 重试读取一次；仍失败记 `skipped-lock` + 降级 |',
    '| `stale-cleanable` | 存在已死 PID 的锁产物且无任何存活写者 / 索引锁 / daemon / 重建意图 | 执行 `iagent codegraph cleanup --json` **恰一次** + 重试判定一次；仍失败记 `skipped-lock` + 降级 |',
    '| `no-lock` | 四类锁产物全部缺失（纯 CLI 首次使用） | 可按需执行 `codegraph sync` **恰一次**；失败只记 WARN |',
];

/** 采集与判定的共享说明（两形态一致） */
const LOCK_LADDER_PROTOCOL = [
    '**CodeGraph 锁阶梯（四类锁产物 + 日志时间戳；误删活跃锁会损坏索引）**：',
    '1. **采集**：读取 `.codegraph/` 下四类锁产物 —— `codegraph.lock`（**裸 PID 文本**）、`writer.pid` / `rebuild.pid` / `daemon.pid`（**JSON**）；并读取 `.codegraph/daemon.log` 的**尾部**（至多 200 行，MUST NOT 全量读取）。',
    '2. **判定**：按 `src/core/codegraph-state.ts` 的 `evaluateCodegraphLock(snapshot)` 结论分流（`readCodegraphSnapshot` 负责采集，`fs` / 存活探测可注入）。MUST NOT 由模型逐步推理替代该判定。',
    '3. **三元一致性**：判 `healthy-writer` MUST 同时满足 ① 锁记录 PID 存活；② `daemon.log` 中存在该 PID 的最近记录；③ 该记录时间戳与锁记录 `startedAt` 差 **≤ 60 秒**。任一不满足 → `stale-suspect`（PID 复用 / 历史残留）。日志按 PID 过滤取最近一条，MUST NOT 取全文件最后一行。',
    '4. **解析失败**：`writer.pid` 的 JSON 解析失败 / `pid` 非正整数 / `ready:false` → `stale-suspect`；MUST NOT 删除该文件。',
    '5. **`unlock` 语义**：`codegraph unlock` 删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**（其死 PID 由 CodeGraph 下次 acquire 自愈）。MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件。',
    '6. **判定失败非阻断**：锁快照采集失败或判定不可得时，按 `stale-suspect` 只读复用并记 WARN，MUST NOT 中止技能主流程。',
    '7. 判占用是显式路径读取（失败即视为无锁），与「MUST NOT 用 `.codegraph/` 目录存在性判索引可用性」是两条独立判据，MUST NOT 混用。',
].join('\n');

/**
 * 渲染 CodeGraph 锁阶梯（唯一源）。
 *
 * @param options - `withCli` 决定是否渲染 unlock / sync 分流行与指令
 * @returns 可直接内联进技能正文的 Markdown 段
 */
export function renderCodegraphLockLadder(options: CodegraphLockLadderOptions): string {
    if (!options.withCli) {
        return [
            LOCK_LADDER_PROTOCOL,
            '',
            '**六态分流（本技能不执行 CLI：仅只读形态）**：',
            ...LOCK_STATE_TABLE_READONLY,
            '- 本技能不执行 CLI：`stale-cleanable` 视同 `stale-suspect` 只读复用并记 WARN（MUST NOT 执行清理命令）；`stale-recoverable` / `no-lock` 的 CLI 动作不适用 —— `stale-recoverable` 视同 `stale-suspect` 只读复用并记 WARN，`no-lock` 直接只读查询。MUST NOT 执行 `codegraph unlock` / `codegraph sync`。',
            '- 存活探测不可得时按**存活**处理（fail-safe）：只读复用 + 查询失败降级，MUST NOT 删除任何锁产物。',
        ].join('\n');
    }
    return [
        LOCK_LADDER_PROTOCOL,
        '',
        '- 判定入口：可经 `iagent codegraph status --json` 获取与 `evaluateCodegraphLock` 一致的确定性结论（需 `Bash(iagent:*)` 权限）。',
        '',
        '**六态分流（完整形态）**：',
        ...LOCK_STATE_TABLE_READONLY,
        ...LOCK_STATE_TABLE_CLI,
    ].join('\n');
}

/** 任务后状态归还渲染选项 */
export interface CodegraphReleaseProtocolOptions {
    /** 是否持有 `Bash(iagent:*)` 权限（可执行 `iagent codegraph cleanup`） */
    withCli: boolean;
}

/**
 * 任务后状态归还协议（唯一源）：所有消费 CodeGraph 的技能在任务操作完成后执行。
 *
 * - `withCli: true`：渲染可执行的 `iagent codegraph cleanup --json` 动作与结果记录要求；
 * - `withCli: false`：只读降级声明（不扩白名单、不出现清理命令）。
 */
export function renderCodegraphReleaseProtocol(options: CodegraphReleaseProtocolOptions): string {
    if (!options.withCli) {
        return [
            '**CodeGraph 任务后状态归还（本技能不执行清理命令：只读降级）**：',
            '- 本技能无 `Bash(iagent:*)` 权限：任务收尾不调用清理命令，按只读判定继续；MUST NOT 为清理扩大白名单。',
            '- 若任务中观察到锁状态异常，记录 WARN 并降级 Glob / Grep；MUST NOT 将未执行清理表述为「状态已归还」。',
        ].join('\n');
    }
    return [
        '**CodeGraph 任务后状态归还（强制；任务操作完成后执行）**：',
        '- 读取 / 更新 / 同步 / 状态更新等 CodeGraph 任务操作结束后，执行一次 `iagent codegraph cleanup --json` 并记录结果（`removed` / `preserved` / `skipped`）；',
        '- 仅清理可证明已死 PID 的陈旧锁产物（`writer.pid` / `daemon.pid` / `rebuild.pid` / `codegraph.lock`）；存活写者与不可解析产物一律保留，不发送终止信号、不主动停止存活 daemon；',
        '- 清理失败 / 竞态 / 不可判定只记 WARN，MUST NOT 阻断主流程，也 MUST NOT 表述为「状态已归还」；无陈旧产物时为 no-op（`removed: []`）。',
    ].join('\n');
}

/** 兼容常量：可执行形态的任务后状态归还协议 */
export const CODEGRAPH_RELEASE_PROTOCOL: string = renderCodegraphReleaseProtocol({ withCli: true });

/**
 * 兼容常量：完整形态锁阶梯。
 *
 * 既有调用点（`spec-archive` / `spec-bulk-archive`）以常量插值；保留本导出使
 * 它们无需改动即可继续工作，真源仍是 `renderCodegraphLockLadder`。
 */
export const CODEGRAPH_LOCK_LADDER: string = renderCodegraphLockLadder({ withCli: true });

/**
 * 锁冲突文案识别（唯一源）。
 *
 * 与 busy 分属两条阶梯：锁冲突是**争锁**，处置是重新判定锁状态；
 * busy 是**排队**，处置是等待后重试同一调用。
 */
export const CODEGRAPH_LOCK_CONFLICT_PATTERNS: readonly string[] = [
    'CodeGraph database is locked by another process',
    'CodeGraph index rebuild is in progress',
];
