/**
 * iagent skills 命令：枚举项目技能（`.iagent/config.yaml` 的 `skills:` 段）。
 *
 * 只读：解析配置条目、路径（`.iagent` 优先 → 宿主技能目录回退）、
 * frontmatter 与完整性校验（`validation`），并在无筛选时附覆盖复核（`coverage`）。
 * 供探索 / 实现阶段的技能基线消费。
 */

import { Command } from 'commander';
import {
    collectProjectSkills,
    rebuildCoverage,
    renderScoreText,
    renderSkillsText,
    type ProjectSkillFilter,
} from '../core/project-skills.js';
import { SKILL_DIMENSIONS } from '../core/skill-coverage.js';

export type { ProjectSkillsOutput } from '../core/project-skills.js';

/** 合法阶段值 */
const SKILL_PHASES = ['design', 'implement'] as const;
/** 合法范围值 */
const SKILL_SCOPES = ['backend', 'frontend'] as const;

/** 构造 skills 子命令。 */
export function buildSkillsCommand(): Command {
    return new Command('skills')
        .description('枚举项目技能（.iagent/config.yaml 的 skills 段）并校验完整性与维度覆盖')
        .option('--json', '以 JSON 输出（供程序处理）')
        .option('--phase <phase>', `按阶段筛选（合法值：${SKILL_PHASES.join(' / ')}）`)
        .option('--scope <scope>', `按范围筛选（合法值：${SKILL_SCOPES.join(' / ')}）`)
        .option('--dimension <dimension>', `按维度筛选（合法值：${SKILL_DIMENSIONS.join(' / ')}）`)
        .option('--sync-coverage', '由扫描基线与技能枚举对账并落盘 .iagent/skill-coverage.json')
        .option('--score', '只输出维度技能的自校验评分表（含缺陷明细）')
        .action((options: { json?: boolean; phase?: string; scope?: string; dimension?: string; syncCoverage?: boolean; score?: boolean }) => {
            const filter: ProjectSkillFilter = {};
            if (options.phase !== undefined) {
                if (!(SKILL_PHASES as readonly string[]).includes(options.phase)) {
                    console.error(`未知的阶段：${options.phase}（合法值：${SKILL_PHASES.join(' / ')}）`);
                    process.exitCode = 1;
                    return;
                }
                filter.phase = options.phase as ProjectSkillFilter['phase'];
            }
            if (options.scope !== undefined) {
                if (!(SKILL_SCOPES as readonly string[]).includes(options.scope)) {
                    console.error(`未知的范围：${options.scope}（合法值：${SKILL_SCOPES.join(' / ')}）`);
                    process.exitCode = 1;
                    return;
                }
                filter.scope = options.scope as ProjectSkillFilter['scope'];
            }
            if (options.dimension !== undefined) {
                if (!(SKILL_DIMENSIONS as readonly string[]).includes(options.dimension)) {
                    console.error(
                        `未知的维度：${options.dimension}（合法值：${SKILL_DIMENSIONS.join(' / ')}）`
                    );
                    process.exitCode = 1;
                    return;
                }
                filter.dimension = options.dimension as ProjectSkillFilter['dimension'];
            }
            // 先对账再枚举：保证本次输出的 coverage 反映刚写出的清单（同回合一致）
            if (options.syncCoverage === true) {
                const rebuilt = rebuildCoverage(process.cwd());
                if (rebuilt.warn !== null) {
                    console.error(`WARN：${rebuilt.warn}`);
                }
            }
            const output = collectProjectSkills(process.cwd(), undefined, filter);
            if (options.json === true) {
                console.log(JSON.stringify(output, null, 2));
                return;
            }
            if (options.score === true) {
                console.log(renderScoreText(output));
                return;
            }
            console.log(renderSkillsText(output));
        });
}
