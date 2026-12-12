/**
 * 教训沉淀（lesson capture）与加载协议的**单一源**。
 *
 * 4 个接入技能（debug / spec-apply / spec-verify-proposal / review）以插值引用，
 * MUST NOT 各自手写副本 —— 协议改动只改本文件一处（与 `verify-checklist.ts` /
 * `branch-isolation.ts` / `rule-loading-protocol.ts` 同一范式）。
 *
 * 契约见 `openspec/specs/lesson-loading-contract/spec.md`。
 */

/**
 * 阶段收尾自评协议（插入各技能的收尾段）。
 *
 * @param trigger - 该技能的触发信号描述（逐技能不同，MUST 具体到可判定）
 * @param safety - 该技能的写权限说明（review 为只读，需特别声明）
 */
export function renderLessonCaptureProtocol(trigger: string, safety?: string): string {
    return `**阶段收尾自评（教训沉淀，非阻断）**

收尾前回顾本阶段是否出现失败、重试或修复；**触发信号**：${trigger}。

- **判定为有教训** → 组装条目并执行 **一次** \`iagent lessons add\`（传 \`--topic\` / \`--title\` / \`--symptom\` / \`--root-cause\` / \`--fix\` / \`--evidence\` / \`--applies\` / \`--scope\` / \`--found-in\`）：
  - \`标题\`：一句话概括该坑；\`根因\`：真正原因（非表象）；\`正确做法\`：下次该怎么做（祈使句）
  - \`证据\`：\`文件:行\` 或命令输出片段；确实无法追溯时留空（该条只作参考，不进必读集合）
  - \`适用范围\`：技能类型标签（如 \`spec,impl\`）+ 可选路径 glob（如 \`src/core/templates/**\`）
  - \`发现于\`：\`<change-name> / <阶段> / YYYY-MM-DD\`
  - 同指纹（标题 + 根因）已被记录时命令返回 \`duplicate\`（no-op）；内容不同时旧条目标「待合并」，**MUST NOT 覆盖或删除旧条目**
- **判定为无教训** → 直接继续收尾，MUST NOT 写入空条目、MUST NOT 请求用户确认
- **失败处置** → 写入 / 读取失败、目录不可建、无写权限一律只记 WARN 并在收尾摘要说明，**MUST NOT 阻断收尾或归档**
${safety === undefined ? '' : `- **授权边界** → ${safety}\n`}`;
}

/**
 * 教训自动加载协议（插入各技能的规则基线之后）。
 */
export const LESSON_LOADING_PROTOCOL = `**教训加载（规则基线之后执行，非阻断）**

规则基线建立后、进入实质工作之前，按本技能类型拉取相关教训：

- 执行 \`iagent lessons list --json --type <本技能类型> [--scope <本阶段相关路径 glob>]\`（单次最多 50 条，超出置 \`truncated\`）
- **按证据强度分级使用**：
  - **必读**：\`status=active\` 且 \`evidence\` 非空 → MUST 读取并在执行中遵守
  - **参考**：\`status=active\` 但 \`evidence\` 为空 → MAY 读取，MUST NOT 作为硬约束引用
  - **排除**：\`待合并\` / \`superseded\` → 默认不返回；确需查阅时显式传 \`--include-inactive\`
- **声明**：在读取声明中列出加载结果；回执可选字段 \`lessonsRead\` 填本次加载的教训 id
- **禁止**：MUST NOT 在技能启动期全量读取整个教训库；MUST NOT 把教训并入规则三层（\`always\` / \`phase\` / \`onDemand\`）
- **失败**：读取失败 → 记 WARN 并声明「教训未读」，MUST NOT 伪装为已读`;

/** 完整协议（加载 + 收尾自评）—— 供 references 文件使用 */
export function renderLessonProtocolFull(trigger: string, safety?: string): string {
    return `${LESSON_LOADING_PROTOCOL}

${renderLessonCaptureProtocol(trigger, safety)}`;
}

/** references 文件路径（各接入技能共用同一份全文） */
export const LESSONS_PROTOCOL_REFERENCE = 'references/lessons-protocol.md';

/**
 * references 全文（写入各技能的 `references/lessons-protocol.md`）。
 *
 * 收尾触发信号逐技能不同，但细则（加载分级 / 字段 / 失败处置）完全共用；
 * 技能侧差异通过主文件指针的 `trigger` 参数表达，故全文不含具体触发信号。
 */
export const LESSONS_PROTOCOL_FULL = `${LESSON_LOADING_PROTOCOL}

${renderLessonCaptureProtocol('见本技能主文件「阶段收尾自评」段的触发信号')}`;

/**
 * 主 SKILL.md 的**加载**指针（插入规则基线之后）。
 *
 * 加载必须发生在实质工作之前；只在收尾段放指针会使「后续技能自动加载」不生效
 * （协议全文要到收尾才被读到）。故加载与收尾各有一处指针，细则同在
 * `references/lessons-protocol.md`。
 *
 * @param type - 本技能的技能类型（`iagent lessons list --type` 的取值）
 */
export function renderLessonLoadingPointer(type: string): string {
    return `**教训加载**（规则基线后、实质工作前，非阻断）：\`iagent lessons list --json --type ${type}\`（必要时加 \`--scope\`）→ 有证据条目**必读**、无证据仅作**参考**；失败记 WARN 标「教训未读」。细则 \`Read ${LESSONS_PROTOCOL_REFERENCE}\`。`;
}

/**
 * 主 SKILL.md 的精简指针（渐进披露）。
 *
 * 主文件只保留「何时读、读什么、硬边界」三行；完整协议下沉 `references/lessons-protocol.md`
 * 并在同一处渲染 —— 单一源不变，主文件不因协议细则膨胀（`test/skill-size-budget.test.ts`）。
 *
 * @param trigger - 该技能的收尾自评触发信号（逐技能不同）
 */
export function renderLessonProtocolPointer(trigger: string): string {
    return `**教训**（细则 \`Read ${LESSONS_PROTOCOL_REFERENCE}\`）：触发信号 ${trigger}；有教训则一次 \`iagent lessons add\`，无则直通。失败只 WARN，不阻断。`;
}
