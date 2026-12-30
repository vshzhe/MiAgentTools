/**
 * 运行记录协议的共享渲染。
 *
 * 编排器与阶段技能引用的命令与语义只在这里维护，避免各模板再写一份
 * “如何推进阶段 / 如何确认门”的说明。运行记录由 CLI 校验与落盘，技能
 * 不直接编辑 `.openspec-tmp/runs/*.json`。
 */

/** 运行记录的权威性与命令入口（编排器使用） */
export function renderRunProtocol(): string {
    return `**运行记录（强制）**

- 开始前用 \`iagent spec run start --workflow <workflow> --change <name> --profile <guided|auto>\` 建立记录；同一条变更不要重复建立。
- 每个阶段进入前运行 \`iagent spec run enter --run <id> --stage <stage>\`，阶段完成后运行 \`iagent spec run complete --run <id> --stage <stage> --status <passed|failed|blocked>\`。命令拒绝时不得继续推进，先处理它报告的阻塞项。
- 编译、测试等质量结论用 \`iagent spec run exec --run <id> --stage <stage> --name <compile|test> --cmd <exe> --arg <arg>\` 执行并留证；只有这种带标签的 CLI 观察退出码能满足 apply 的必需证据，执行者的文字断言不能替代。
- 需要用户同意的门先由 \`iagent spec run show --run <id>\` 找出待确认项，展示内容并取得用户明确确认后运行 \`approve\`；用户拒绝时不写审批。
- 运行策略只在创建记录时选定，不在阶段调用中临时跳过门。阶段技能不接收“跳过确认”参数。
- 运行记录是状态、审批与引用源；handoff 包只作阅读缓存，用 \`iagent spec run attach-handoff\` 登记路径与指纹，不手改其中的门或阶段状态。分支 / worktree 用 \`run attach-branch\` 登记。状态以 \`run show\` 为准。`;
}

/** 阶段技能检查自身内部确认门的命令片段 */
export function renderStageGateCheck(
    stage: string,
    gate: string,
    display: string
): string {
    return `**${display}（由运行记录授权）**

- 以 \`run=<id>\` 被调用时，先运行 \`iagent spec run gate-check --run <id> --stage ${stage} --gate ${gate} --json\`：
  - \`allowed=true\`：授权已存在（自动策略的例行预授权会留下审批记录），继续执行；
  - \`allowed=false\`：展示需要确认的内容，等待用户明确确认，再运行 \`iagent spec run approve --run <id> --stage ${stage} --gate ${gate} --reason "<用户决定>"\` 后重查；用户拒绝或要求修改时不得继续。
- 独立调用且没有运行记录时，照常展示并等待用户确认；不得从调用参数、父流程描述或旧文件推断已经确认。
- 不得通过任何跳过参数绕过本门；自动运行也不例外。`;
}
