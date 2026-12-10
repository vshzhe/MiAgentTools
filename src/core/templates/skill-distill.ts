/**
 * 项目技能蒸馏共享协议（单一真源）。
 *
 * project-init 第 11 步（编排 + 跨切维度内联）与两个生成侧技能模板
 * （frontend-skill-gen / backend-skill-gen）引用同一套蒸馏文本，
 * 防止「project-init / 前端侧 / 后端侧」三处各自维护而漂移。
 *
 * 维度化（`skill-distill-coverage` 变更）：分域单位由「前/后端」改为 8 个维度
 * （定义单一源在 `src/core/skill-coverage.ts`），产物形态按维度拆分。
 *
 * 本模块只承载文本常量，无 IO、无依赖（同 codegraph-protocol.ts 模式）：
 * 模板经模板字符串插值消费，正文断言对**解析后**的 instructions 生效。
 */

import { SKILL_DIMENSION_DEFS } from '../skill-coverage.js';

/** 维度关注点清单（由 8 维度定义渲染；维度内必须逐条回答的检查项） */
export function renderDimensionFocusPoints(): string {
    return SKILL_DIMENSION_DEFS.map((dim) => {
        const points = dim.focusPoints.map((point) => `  - ${point}`).join('\n');
        return `- **${dim.id}**（${dim.label}；执行者 \`${dim.owner}\`；${dim.scope}）\n${points}`;
    }).join('\n');
}

/** 单侧证据判定骨架（候选 ≠ 使用；零猜测补扫；证据不足不生成） */
export const SKILL_DISTILL_EVIDENCE_RULE = `- **证据判定**：依据扫描基线 \`signals\` / \`candidates\`、五类 \`docs/project/\` 文档与源码实际使用证据判定该维度是否适用；依赖或 jar 的存在只作候选，MUST NOT 据此断言使用；证据不足按零猜测补扫，仍不足则该维度**不生成**并标 \`not-applicable\` + 探测依据（MUST NOT 造占位空壳）。`;

/** 证据采集深度（吸收 iagent_feature_doc 的分层扫描与字段级契约要求） */
export const SKILL_DISTILL_EVIDENCE_DEPTH = `- **证据采集深度（强制）**：每个维度的关注点 MUST 按下列深度采集，禁止只罗列文件名：
  - **分层扫描**：入口（路由 / 命令 / 页面 / 定时任务）→ 业务处理 → 数据访问 → 存储，逐层给出 \`文件:行\` 或 \`类.方法\`；
  - **字段级契约**：请求 / 参数 / 响应 / 存储字段逐字段列出名称、类型、必填性与默认值，无法确证标 \`[待确认]\`；
  - **全覆盖**：被采集的类 MUST 覆盖全部方法（含 private），分支 MUST 对应真实 if/else/switch；禁止「等 / 大致 / 相关 / 一些」类概括写法；
  - **反幻觉**：每条结论必须有代码证据；调用外部依赖或无法完全理解的逻辑标 \`[待确认：原因]\`，MUST NOT 猜测算法、库或表结构。`;

/** 产物形态契约（维度化：每维度一份 + 拆分判据 + 多 app 分节） */
export const SKILL_DISTILL_PRODUCT_SHAPE = `- **产物形态（维度化）**：默认每个适用维度一份 \`.iagent/skills/<dimension>.md\`（frontmatter \`phases: both\`、\`scope\`、\`dimension\`、\`source: distilled\`）。满足任一条件时按阶段拆分：该阶段内容超约 150 行 / 设计与实现约定确有差异 → \`<dimension>-design.md\`（\`phases: design\`）+ \`<dimension>-implement.md\`（\`phases: implement\`）；单文件 MUST NOT 超过 300 行。多 app 仓库在同侧文档内按 app 分节（\`## <app-dir>\`），\`frameworks\` 逐项列出。拆分判据与结论写入报告。MUST NOT 再按「每侧一份 \`<side>-design.md\`」产出（该形态已退役）。`;

/** C1-C6 写入前完整性自检（全部通过才可写入） */
export const SKILL_DISTILL_CHECKLIST_C1_C6 = `- **写入前完整性自检 C1-C6**（全部通过才可写入）：
  - C1 frontmatter 必填：\`name\` / \`description\` / \`phases\` / \`scope\` / \`dimension\` / \`frameworks\` / \`source\`；\`name\` 必须等于文件名主干；\`dimension\` 必须是 8 维度 id 之一且与文件名主干前缀一致；\`frameworks\` 为检测到的框架逐项列出（能进入该维度即已有框架证据，MUST NOT 留空）；
  - C2 必需章节齐全：\`## 框架与版本\` / \`## 目录与分层\` / \`## 维度关注点\` / \`## 设计规范\` / \`## 实现规范\` / \`## 约定与禁止项\` / \`## 证据索引\` / \`## 不适用项\`；\`## 维度关注点\` 须逐条回答该维度 \`focusPoints\`；无内容须写「不适用 + 探测依据」，不得删章节或留空（拆分文件按 \`phases\` 计算：design 可把实现规范标不适用，implement 可把设计规范标不适用）；
  - C3 每条规则行必须带证据锚点（\`文件:行\` / 类.方法 / \`docs/project/\` 章节），无证据不写入；
  - C4 禁止占位符：\`[待补充]\` / \`TODO\` / \`TBD\` / \`<...>\`（\`[待确认]\` 为合法标注，不属占位符）；
  - C5 与 \`.iagent/rules/*.md\` 冲突时以代码事实为准并记 WARN，冲突项在 \`## 证据索引\` 标注；
  - C6 单文件超约 300 行时按关注点下沉或再拆分，禁止超长无结构文件；
  - 自检不通过先补齐；无法补齐时 MUST NOT 写入该维度，报告列出缺失章节 / 证据 / 不适用依据。`;

/** 已存在处理（逐份确认 + 人工域标记，破损取保留侧） */
export const SKILL_DISTILL_EXISTING_HANDLING = `- **已存在处理**：复用逐份确认（确认重新生成 / 修改 / 跳过）与人工域标记（\`<!-- 人工域:开始 -->\` 与 \`<!-- 人工域:结束 -->\` 区间**逐字保留**，破损取保留侧——未闭合由开始标记至文末整体保留，嵌套或乱序取最外层最大连续区间）；全部跳过时正常结束。存量侧别技能（如 \`frontend-design.md\` / \`backend-design.md\`）MUST NOT 删除或改写，由覆盖复核归入 \`legacy\`。`;

/** 安全边界（两条显式禁令） */
export const SKILL_DISTILL_SECURITY_BAN = `- **安全边界**：MUST NOT 写入凭据值（口令、密钥、令牌、连接串中的口令段，只写键名与位置），MUST NOT 写入可利用的绕过细节。`;

/** 蒸馏报告（逐维度结论） */
export const SKILL_DISTILL_REPORT_RULE = `- **报告**：逐维度给出状态（\`generated\` / \`not-applicable\` / \`skipped\` / \`failed\` / \`legacy\`）、生成文件、C1-C6 结论、不适用项依据、冲突项；未生成维度写明原因（证据不足）；并给出覆盖复核摘要（\`expected\` / \`missing\` / \`notApplicable\` / \`legacy\` 计数）。`;

/** 覆盖清单落盘（确定性产物，供 `iagent skills --json` 复核） */
export const SKILL_DISTILL_COVERAGE_RULE = `- **覆盖清单**：全部维度处理完毕后 MUST 落盘 \`.iagent/skill-coverage.json\`（\`{ version, projectType, confidence, generatedAt, dimensions: [{ id, status, path?, reason? }] }\`；写法与结构见 \`src/core/skill-coverage.ts\` 的 \`writeCoverage\`）；写失败记 WARN 并继续，MUST NOT 回滚已生成文件。该文件为本机产物（随 \`.iagent/\` 不入库）。`;

/** 委派回执（四列最小回执） */
export const SKILL_DISTILL_RECEIPT_RULE = `- **委派回执**：完成或终止时输出四列最小回执：\`<任务 id> | <状态> | <产出文件> | <公开签名>\`；不粘贴文件正文，MUST NOT 把本地降级执行表述为已并发委派完成。`;
