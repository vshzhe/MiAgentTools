/**
 * 实现细节探索镜头（implementation-detail exploration lens）的单一源。
 *
 * 变更 `improve-explore-impl-detail` 引入：在 grill-with-docs 探索分析中叠加
 * 业务维度 / 逻辑维度 / 功能实现细节三层镜头，供：
 *   - `spec-explore`（`references/grill-playbook.md` 与 `references/exploration-protocol.md`）
 *   - `debug`（`references/grill-discipline.md`，§2.3 排查期 grill 纪律）
 *   - `spec-update`（Step 3 偏差定位与 `references/update-protocol.md`）
 *   - `workflow` / `auto-workflow`（纸迹衔接口径与透传说明）
 *   - `spec-propose`（最小只读消费指针）
 * 共同引用；MUST NOT 在各模板内另写一份维度清单副本。
 *
 * 职责边界：本模块描述「探索深度」（业务 / 逻辑 / 实现细节），与 `divergence.ts`
 * 的「影响面五维」（直接 / 间接 / 契约 / 同类 / 非功能）互补、互不替代。
 */

/** 业务维度条目（探索镜头） */
export interface ImplDetailLensDimension {
    /** 维度标识（英文 key，便于测试与稳定引用） */
    key: string;
    /** 维度中文名 */
    label: string;
    /** 追问问题 */
    question: string;
}

/** 功能实现细节要素条目 */
export interface ImplDetailElement {
    /** 要素标识（英文 key） */
    key: string;
    /** 要素中文名 */
    label: string;
    /** 捕获要求 */
    question: string;
}

/** 业务维度（5 项）：业务目标与规则约束、角色与权限、状态机与流转、主流程与分支流程、业务数据与计算规则 */
export const IMPL_DETAIL_BUSINESS_DIMENSIONS: readonly ImplDetailLensDimension[] = [
    { key: 'goal-rule', label: '业务目标与规则约束', question: '这项功能要达成什么业务目标？有哪些业务规则与不可违反的约束？' },
    { key: 'role-permission', label: '角色与权限', question: '谁可以执行？不同角色 / 权限下的可见范围与可操作性有何差异？' },
    { key: 'state-transition', label: '状态机与流转', question: '涉及哪些业务状态？允许的状态迁移、触发条件与回退路径是什么？' },
    { key: 'main-branch-flow', label: '主流程与分支流程', question: '主流程的分支点与判定条件是什么？异常分支如何走向？' },
    { key: 'data-compute', label: '业务数据与计算规则', question: '涉及哪些业务数据、计算规则、精度 / 舍入与单位约定？' },
] as const;

/** 逻辑维度（6 项）：处理流程与调用链、数据结构与契约、分支条件、异常与错误路径、并发与幂等 / 事务与时序、性能与容量边界 */
export const IMPL_DETAIL_LOGIC_DIMENSIONS: readonly ImplDetailLensDimension[] = [
    { key: 'processing-chain', label: '处理流程与调用链', question: '处理步骤如何串联？调用链经过哪些模块 / 方法？' },
    { key: 'data-contract', label: '数据结构与契约', question: '入参 / 出参、字段类型与必填性、错误码与返回结构是什么？' },
    { key: 'branch-condition', label: '分支条件', question: '所有条件判定与边界值（空值 / 上下界 / 默认值）如何处理？' },
    { key: 'error-path', label: '异常与错误路径', question: '异常在哪抛出 / 捕获 / 传播？失败后的重试、回滚或降级策略是什么？' },
    { key: 'concurrency-transaction', label: '并发与幂等、事务与时序', question: '并发 / 重入 / 幂等如何处理？事务边界、锁与时序依赖是什么？' },
    { key: 'perf-capacity', label: '性能与容量边界', question: '数据量 / 并发量 / 超时 / 资源上限是多少？是否需要分批与缓存？' },
] as const;

/** 功能实现细节（11 要素，按功能点 / 操作节点逐项捕获） */
export const IMPL_DETAIL_ELEMENTS: readonly ImplDetailElement[] = [
    { key: 'entry', label: '触发入口', question: '用户操作 / 事件 / 接口 / 命令入口是什么？' },
    { key: 'io', label: '输入输出', question: '输入从哪来、输出到哪去？字段与类型是什么？' },
    { key: 'precondition', label: '前置校验', question: '执行前的参数校验、权限校验与前置条件是什么？' },
    { key: 'core-steps', label: '核心处理步骤', question: '核心处理步骤的顺序与关键算法 / 规则是什么？' },
    { key: 'data-read-write', label: '数据读写', question: '读写哪些数据源 / 文件 / 缓存？读写的粒度与时机是什么？' },
    { key: 'state-change', label: '状态变更', question: '哪些状态 / 字段发生变化？变更条件与结果是什么？' },
    { key: 'failure-handling', label: '失败处理 / 错误码', question: '失败场景如何识别、返回什么错误码 / 提示、是否回滚？' },
    { key: 'boundary-concurrency', label: '边界与并发', question: '空值 / 上限 / 重复提交 / 并发冲突等边界如何处理？' },
    { key: 'dependency-caller', label: '依赖与调用方', question: '依赖哪些模块 / 外部服务？谁调用它、受影响的调用方有哪些？' },
    { key: 'reuse-convention', label: '复用点与约定', question: '该功能点应复用哪些既有封装 / 基类 / 拦截器 / 工具（SQL 查询、事务、分页、鉴权、错误码、日志、请求封装等）？既有调用方式与禁止的绕过方式是什么？' },
    { key: 'observability', label: '可观测性', question: '需要哪些日志 / 指标 / 审计记录？' },
    { key: 'test-points', label: '测试要点', question: '最关键的验收与回归测试点是什么？' },
] as const;

/** 渲染主文件 / references 可用的紧凑镜头段（不含第二份维度数据，仅引用常量） */
export function renderImplDetailLensSection(): string {
    const business = IMPL_DETAIL_BUSINESS_DIMENSIONS.map((d) => d.label).join(' / ');
    const logic = IMPL_DETAIL_LOGIC_DIMENSIONS.map((d) => d.label).join(' / ');
    const elements = IMPL_DETAIL_ELEMENTS.map((e) => e.label).join('、');
    return [
        '**实现细节探索镜头（单一源 `src/core/templates/grill-impl-detail.ts`）**：在 grill 追问中以三层镜头检查每个功能点 / 操作节点，MUST NOT 另写维度清单副本。',
        `- **业务维度**：${business}。`,
        `- **逻辑维度**：${logic}。`,
        `- **功能实现细节**：${elements}。`,
        '- **落盘与门**：结果写入对应记录载体 —— 探索场景为探索产物 `## 功能实现细节` 段、调试场景为诊断记录（并随 2.4 诊断包）、修订场景为回写清单与 `revision.md`；按功能点清单，每条带 `文件:行` 证据或 `[新建]` / `[推断]` / `[待确认]`；不可改写片段（探索场景）写入 `## 硬约束`（带 `source: D<n>`）；嵌入既有 grill 批量 1/2 追问，MUST NOT 新增第三个确认轮次或阻塞确认门；维度不适用时显式记「无」不虚构。',
        '- **信息不足与提前结束**：标 `[待确认]` / `[推断]` 入 `## Pending`，不阻断流程最终确认门；用户提前结束时显式列出未覆盖维度并记 `user-shortened`。',
    ].join('\n');
}

/** 探索产物 `## 功能实现细节` 段模板（按功能点清单） */
export function renderImplDetailSectionTemplate(): string {
    return `## 功能实现细节

<!-- 按功能点 / 操作节点逐项捕获实现要素；证据位置填 文件:行 或 [新建]/[推断]/[待确认] -->
| 功能点 / 操作节点 | 触发入口 | 输入输出 | 前置校验 | 核心处理步骤 | 数据读写 | 状态变更 | 失败处理 / 错误码 | 边界与并发 | 依赖与调用方 | 可观测性 | 测试要点 | 证据位置 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| <功能点> | <入口> | <入参/出参> | <校验> | <步骤> | <读写> | <变更> | <错误码/回滚> | <边界/并发> | <依赖/调用方> | <日志/指标> | <测试点> | <文件:行 或 [新建]/[推断]/[待确认]> |

### 复用与约定

<!-- 每个功能点 / 操作节点一行：既有封装与调用方式必须有代码证据；禁止的绕过方式显式列出 -->
| 功能点 / 操作节点 | 关注点 | 既有封装 / 入口与调用方式 | 禁止的绕过方式 | 新抽象理由（确需新建时） | 证据 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <功能点> | <数据访问 / 事务 / 分页 / 鉴权 / 错误码 / 日志 / 请求封装> | <符号 + 调用示例> | <禁止做法；无则 —> | <无 / 为何既有封装不适用> | <文件:行 或 [新建]/[推断]/[待确认]> |

> 复用结论来源见 \`## 项目现实基线\`（C 编号）；每个功能点 MUST 有复用结论（无既有封装时写「无，新建并说明理由」）。
> 维度不适用（纯文档 / 纯配置 / 概念探讨）时：本段写固定字面量 \`无\`，MUST NOT 虚构内容。
> 不可改写片段（顺序保证 / 否定式需求 / 数值型默认值）逐条写入 \`## 硬约束\` 并带 \`source: D<n>\`。
> 信息不足项标 \`[待确认]\` / \`[推断]\` 并进入 \`## Pending\`；存量探索文件无本段时消费方记 WARN 并按「无」处理。`;
}

/** 完整镜头协议正文（写入 references/grill-playbook.md 等，按需读取） */
export const IMPL_DETAIL_LENS_FULL = `#### 1.3.4.5 实现细节探索镜头（业务维度 / 逻辑维度 / 功能实现细节）

${renderImplDetailLensSection()}

##### 三层维度追问清单

| 业务维度 | 追问 |
| :--- | :--- |
${IMPL_DETAIL_BUSINESS_DIMENSIONS.map((d) => `| ${d.label} | ${d.question} |`).join('\n')}

| 逻辑维度 | 追问 |
| :--- | :--- |
${IMPL_DETAIL_LOGIC_DIMENSIONS.map((d) => `| ${d.label} | ${d.question} |`).join('\n')}

##### 功能实现细节捕获要素（按功能点 / 操作节点逐项填写）

| 要素 | 捕获要求 |
| :--- | :--- |
${IMPL_DETAIL_ELEMENTS.map((e) => `| ${e.label} | ${e.question} |`).join('\n')}

##### 嵌入方式（不新增确认门 / 确认轮次）

- 批量 1（L1-L3）与批量 2（L4-L5）的既有追问中叠加三层镜头；新增待澄清问题在当前已开启批次内继续收敛，MUST NOT 触发第三个用户确认轮次。
- 无需新增独立阻塞门：实现细节完整性与纸迹三项校验一并并入 1.5.5 既有流程最终确认门呈现。
- 纯文档 / 纯配置 / 概念探讨：三层镜头不适用时显式记「无」，MUST NOT 虚构节点或细节。
- 新建功能无既有代码：功能实现细节按 \`[新建]\` / \`[推断]\` 标注预期产物，MUST NOT 编造 \`文件:行\`；暂不可定项入 \`## Pending\`。
- 功能流程图节点清单承接证据：每个节点对应功能点的实现细节在 \`## 功能实现细节\` 中有行可查；遗漏节点 MUST 回 1.5.5 更新并重新经用户确认。

${renderImplDetailSectionTemplate()}`;
