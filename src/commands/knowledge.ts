/**
 * iagent knowledge 命令：枚举项目知识源（只读、确定性）。
 *
 * 覆盖 README.md、CLAUDE.md、AGENTS.md、docs/project/** 五类文档与项目技能，
 * 输出标题大纲供探索 / 提案 / 实现 / 验证按主题选读；不输出全文、不写文件。
 */

import { Command } from 'commander';
import {
    collectProjectKnowledge,
    renderKnowledgeText,
    type ProjectKnowledgeOutput,
} from '../core/project-knowledge.js';

export type { ProjectKnowledgeOutput };

/** 渲染人类可读文本（供测试与命令复用） */
export { renderKnowledgeText };

/** 构造 knowledge 子命令。 */
export function buildKnowledgeCommand(): Command {
    return new Command('knowledge')
        .description('枚举项目知识源（README、CLAUDE.md、AGENTS.md、docs/project/**、项目技能）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { json?: boolean }) => {
            const output = collectProjectKnowledge(process.cwd());
            console.log(options.json === true ? JSON.stringify(output, null, 2) : renderKnowledgeText(output));
        });
}
