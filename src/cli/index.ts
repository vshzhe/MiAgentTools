/**
 * iagent CLI 主入口。
 *
 * 命令：
 *   iagent init       生成全部技能与指令到当前项目（可按工具过滤）
 *   iagent list       列出已安装技能（--json）
 *   iagent show       查看技能详情（前缀/片段匹配）
 *   iagent validate   校验技能规范符合性
 *   iagent update     更新已安装技能到内置模板最新版
 *   iagent generate   按类型生成新技能骨架
 *   iagent config     配置要安装的 workflow 集
 *   iagent uninstall  移除 iagent 技能与指令
 *   iagent completion 安装/卸载 shell 补全
 *   iagent version    按实际实现影响面判定版本等级（version / version bump）
 *   iagent rules      枚举项目规则源（--json --type 供技能三层加载）
 *   iagent knowledge  枚举项目知识源（README / CLAUDE / AGENTS / docs/project / 项目技能）
 *   iagent skills     枚举项目技能并校验完整性（--json --phase/--scope）
 *   iagent git        Git 能力（status / init / branch / merge）
 *   iagent doctor     项目只读体检（配置 / 变更制品 / 技能 / 孤立产物 / Git / 依赖，只报不修）
 *   iagent spec       规格驱动工作流子命令组（new / status / fingerprint / migrate / validate / conformance / instructions / archive / render / sidecar）
 */

import { Argument, Command, Option } from 'commander';
import * as fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { runInit } from '../commands/init.js';
import { defaultPiCommandRunner } from '../core/pi-runtime.js';
import { runList } from '../commands/list.js';
import { runGenerate } from '../commands/generate.js';
import { runValidateCommand } from '../commands/validate.js';
import { runUpdate } from '../commands/update.js';
import { runCompletion, renderCompletionOutput } from '../commands/completion.js';
import { runUninstall, previewUninstall, renderUninstallOutput } from '../commands/uninstall.js';
import { runShow } from '../commands/show.js';
import { renderOnboardingHints } from '../commands/onboarding.js';
import { buildSpecCommand } from '../commands/spec.js';
import { buildRulesCommand } from '../commands/rules.js';
import { buildKnowledgeCommand } from '../commands/knowledge.js';
import { buildSkillsCommand } from '../commands/skills.js';
import { buildGitCommand } from '../commands/git.js';
import { buildDoctorCommand } from '../commands/doctor.js';
import { buildCodegraphCommand } from '../commands/codegraph.js';
import { buildLessonsCommand } from '../commands/lessons.js';
import { ensureDependencies, renderDependencyReport } from '../core/dependencies.js';
import { renderScanReport } from '../core/project-scan.js';
import { AI_TOOLS, SKILL_TYPES } from '../core/config.js';
import { reconcileOrphanCount } from '../core/reconcile.js';
import { renderPermissionReport } from '../core/permissions.js';
import { runConfigInteractive, runConfigShow, runConfigSet } from '../commands/config.js';
import { buildVersionCommand } from '../commands/version.js';
import { renderLegacyMigrationReport } from '../core/legacy-migration.js';
import { type MisplacedCleanupResult } from '../core/command-artifacts.js';
import { type RuleAlignResult, type RuleRepairReport } from '../core/project-config.js';

/** 渲染旧位置 Pi 指令清理报告（无动作返回空串） */
function renderMisplacedCleanup(result: MisplacedCleanupResult): string {
    if (result.warning) {
        return `  ! ${result.warning}`;
    }
    if (result.removed.length === 0) {
        return '';
    }
    return `  已清理旧位置 Pi 指令：${result.removed.length} 个（.pi/commands/iagent/）`;
}

/**
 * 渲染规则文件重建/修复明细（无动作返回空串，由调用方决定是否跳过）。
 *
 * 四类明细按实际数量渲染（为 0 的类别省略）；四类全零且无告警时输出「规则文件已是最新」，
 * 四类全零但有告警时输出「规则文件：无变更」并逐行展示告警（保告警不吞）。
 * 存在 `preserved` 时追加提示行：`preservePaths` 只豁免一轮对齐，不构成永久保留，
 * 长期保留须把内容移入人工域标记区间（提示文案见 design D-2，原样输出）。
 */
function renderRuleRepair(result: RuleRepairReport): string {
    const categories: { label: string; items: string[]; mark: string }[] = [
        { label: `新建 ${result.created.length}`, items: result.created, mark: '+' },
        { label: `对齐 ${result.aligned.length}`, items: result.aligned, mark: '↑' },
        { label: `保留迁移内容 ${result.preserved.length}`, items: result.preserved, mark: '·' },
        { label: `删除旧名 ${result.removedOldName.length}`, items: result.removedOldName, mark: '-' },
    ];
    const active = categories.filter((category) => category.items.length > 0);
    const lines: string[] = [];
    if (active.length === 0 && result.warnings.length === 0) {
        lines.push('  规则文件已是最新');
        return lines.join('\n');
    }
    lines.push(`  规则文件：${active.map((category) => category.label).join(' / ') || '无变更'}`);
    for (const category of active) {
        for (const item of category.items) {
            lines.push(`    ${category.mark} ${item}`);
        }
    }
    for (const warning of result.warnings) {
        lines.push(`    ! ${warning}`);
    }
    if (result.preserved.length > 0) {
        lines.push(
            '    i 迁移规则已原样保留；如需长期保留请将其移入人工域标记区间，' +
                '否则下次 init/update 的常量对齐会重写该文件'
        );
    }
    return lines.join('\n');
}

/**
 * 渲染 config `rules:` 段对齐结果（unchanged 返回空串，由调用方决定是否跳过）。
 *
 * 只有实际追加或失败才输出，避免每次 init/update 都打印一行噪声。
 */
function renderRuleAlign(result: RuleAlignResult): string {
    if (result.state === 'unchanged') {
        return '';
    }
    if (result.state === 'failed') {
        return [`  规则声明：对齐失败（已跳过）`, ...result.warnings.map((w) => `    ! ${w}`)].join('\n');
    }
    return [
        `  规则声明已对齐：新增 ${result.added.length} 项`,
        ...result.added.map((type) => `    + ${type}`),
    ].join('\n');
}

const require = createRequire(import.meta.url);
const { version } = require('../../package.json') as { version: string };

const DEFAULT_TOOL_IDS = AI_TOOLS.filter((t) => !t.optIn).map((t) => t.value).join(', ');
const OPT_IN_TOOL_IDS = AI_TOOLS.filter((t) => t.optIn).map((t) => t.value).join(', ');
const TYPE_IDS = SKILL_TYPES.map((t) => t.id).join(', ');

export function buildProgram(): Command {
    const program = new Command();

    program
        .name('iagent')
        .description('MiAgentTools —— 按技能类型生成与管理 iagent_ 前缀的 Agent 技能')
        .version(version);

    program
        .command('init')
        .description('生成全部技能（SKILL.md）与斜杠指令到当前项目，并检测依赖（codegraph / ego lite）')
        .addOption(
            new Option('--tools <ids>', `目标工具，逗号分隔（默认：${DEFAULT_TOOL_IDS}；可选：${OPT_IN_TOOL_IDS}，需显式指定才生成；init 持久化所选，update 仅指定时持久化）`)
        )
        .option('--force', '覆盖已存在的文件')
        .option('--no-deps', '跳过依赖检测与安装（codegraph / ego lite）')
        .option('--no-scan', '跳过项目预扫描（不写 .iagent/scan-baseline.json）')
        .option('--no-scan-ignore', '预扫描不解析 .gitignore / 自定义 ignore 文件（只用内置固定忽略清单）')
        .option('--no-migrate', '跳过旧装机迁移（不搬运旧配置目录、不删除旧技能与指令）')
        .option('--onboarding', '完成后显示下一步使用引导')
        .action((options: {
            tools?: string; force?: boolean; deps?: boolean; scan?: boolean; scanIgnore?: boolean;
            migrate?: boolean; onboarding?: boolean;
        }) => {
            const result = runInit(process.cwd(), { ...options, piRuntimeRunner: defaultPiCommandRunner });
            console.log(`iAgent 初始化完成（工具：${result.tools.join(', ')}）`);
            const migrationReport = renderLegacyMigrationReport(result.legacyMigration);
            if (migrationReport !== '') {
                console.log(migrationReport);
            }
            const misplacedReport = renderMisplacedCleanup(result.misplacedCommands);
            if (misplacedReport !== '') {
                console.log(misplacedReport);
            }
            if (result.piRuntime) {
                console.log(`  Pi 编排：${result.piRuntime.mode}（${result.piRuntime.package}${result.piRuntime.resolved ? `@${result.piRuntime.resolved}` : ''}）`);
                for (const reason of result.piRuntime.reasons) {
                    console.log(`    ! ${reason}`);
                }
            }
            if (result.piNative) {
                console.log(`  Pi agent 定义：${result.piNative.written.length} 个`);
                for (const removed of result.piNative.removed) {
                    console.log(`    - 清理 orphan：${removed}`);
                }
                for (const warning of result.piNative.warnings) {
                    console.log(`    ! ${warning}`);
                }
            }
            if (result.hostDiagnostics.length > 0) {
                for (const diagnostic of result.hostDiagnostics) {
                    console.log(`  ${diagnostic}`);
                }
            }
            if (result.openCodeProject?.warnings.length) {
                for (const warning of result.openCodeProject.warnings) {
                    console.log(`  ! ${warning}`);
                }
            }
            if (result.openCodeProject) {
                for (const removed of result.openCodeProject.removed) {
                    console.log(`    - 清理 orphan：${removed}`);
                }
            }
            console.log(`  技能：${result.skillsInstalled.length} 个`);
            for (const skill of result.skillsInstalled) {
                console.log(`    + ${skill}`);
            }
            console.log(`  指令：${result.commandsInstalled.length} 个`);
            for (const command of result.commandsInstalled) {
                console.log(`    + ${command}`);
            }
            if (result.skipped.length > 0) {
                console.log(`  跳过（已存在；升级请运行 iagent update，或 --force 覆盖）：${result.skipped.length} 个`);
            }
            console.log(
                result.configState === 'created'
                    ? '  配置：.iagent/ 已创建（config.yaml + rules/，可编辑定制项目约束）'
                    : '  配置：config.yaml 保留，规则文件已按最新常量修复'
            );
            console.log(renderRuleRepair(result.ruleRepair));
            console.log(renderRuleAlign(result.ruleAlign));
            console.log(
                `  workflow 来源：${result.workflowsSource === 'default' ? '默认集' : '用户配置'}`
            );
            if (result.injectedDeps.length > 0) {
                console.log(`  依赖注入自动补全：${result.injectedDeps.length} 个`);
                for (const dep of result.injectedDeps) {
                    console.log(`    + ${dep}`);
                }
            }
            const orphanCount = reconcileOrphanCount(result.reconcileOrphans);
            if (orphanCount > 0) {
                console.log(
                    `  ! ${orphanCount} 个已装产物不在当前 workflows 配置中，保留未删：`
                );
                for (const skill of result.reconcileOrphans.skills) {
                    console.log(`    - ${skill}`);
                }
                for (const cmd of result.reconcileOrphans.commands) {
                    console.log(`    - ${cmd}`);
                }
                for (const agent of result.reconcileOrphans.agents) {
                    console.log(`    - ${agent}`);
                }
                console.log('    如需移除：iagent uninstall 或手动删除');
            }
            const permissionReport = renderPermissionReport(result.permissionSettings);
            if (permissionReport !== '') {
                console.log(permissionReport);
            }
            // 依赖检测与安装（codegraph；ego lite 只检测不安装，--no-deps 跳过全部）
            const deps = ensureDependencies(process.cwd(), { skip: options.deps === false });
            console.log(renderDependencyReport(deps));
            // 项目预扫描报告（与依赖报告并列；--no-scan 时无扫描输出）
            if (options.scan !== false) {
                console.log(renderScanReport(result.scanReport));
            }
            // 扫描配置告警（如非法 IAGENT_SCAN_SOFT_TIMEOUT_MS 被忽略）
            for (const warning of result.scanWarnings) {
                console.log(`  ! ${warning}`);
            }
            // 提案制品纳管策略提示（只提示不改写 .gitignore）
            if (result.changeArtifactsHint) {
                console.log(`  ${result.changeArtifactsHint}`);
            }
            // 首次初始化（配置刚创建）或显式 --onboarding 时显示引导
            if (result.configState === 'created' || options.onboarding) {
                console.log(renderOnboardingHints());
            }
        });

    program
        .command('list')
        .description('列出已安装的 iagent 技能（按类型分组）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { json?: boolean }) => {
            console.log(runList(process.cwd(), options));
        });

    program
        .command('validate')
        .description('校验已安装技能的规范符合性（frontmatter / 类型 / 命名）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { json?: boolean }) => {
            const { output, exitCode } = runValidateCommand(process.cwd(), options);
            console.log(output);
            if (exitCode !== 0) {
                process.exitCode = exitCode;
            }
        });

    program
        .command('update')
        .description('更新已安装技能到内置模板最新版（手改过的技能会跳过保护）')
        .addOption(
            new Option('--tools <ids>', `目标工具，逗号分隔（默认：${DEFAULT_TOOL_IDS}；可选：${OPT_IN_TOOL_IDS}，需显式指定才生成；显式指定时持久化到 config.yaml）`)
        )
        .option('--force', '覆盖用户手改过的技能')
        .option('--no-migrate', '跳过旧装机迁移（不搬运旧配置目录、不删除旧技能与指令）')
        .action((options: { tools?: string; force?: boolean; migrate?: boolean }) => {
            const result = runUpdate(process.cwd(), { ...options, piRuntimeRunner: defaultPiCommandRunner });
            console.log(`iAgent 更新完成（工具：${result.tools.join(', ')}）`);
            const migrationReport = renderLegacyMigrationReport(result.legacyMigration);
            if (migrationReport !== '') {
                console.log(migrationReport);
            }
            const misplacedReport = renderMisplacedCleanup(result.misplacedCommands);
            if (misplacedReport !== '') {
                console.log(misplacedReport);
            }
            // 规则文件重建/修复明细（未 init 的项目无 rules/ 目录，不输出噪声）
            if (fs.existsSync(path.join(process.cwd(), '.iagent', 'rules'))) {
                console.log(renderRuleRepair(result.ruleRepair));
                console.log(renderRuleAlign(result.ruleAlign));
            }
            if (result.piRuntime) {
                console.log(`  Pi 编排：${result.piRuntime.mode}（${result.piRuntime.package}${result.piRuntime.resolved ? `@${result.piRuntime.resolved}` : ''}）`);
                for (const reason of result.piRuntime.reasons) {
                    console.log(`    ! ${reason}`);
                }
            }
            if (result.piNative) {
                console.log(`  Pi agent 定义：${result.piNative.written.length} 个`);
                for (const removed of result.piNative.removed) {
                    console.log(`    - 清理 orphan：${removed}`);
                }
                for (const warning of result.piNative.warnings) {
                    console.log(`    ! ${warning}`);
                }
            }
            if (result.hostDiagnostics.length > 0) {
                for (const diagnostic of result.hostDiagnostics) {
                    console.log(`  ${diagnostic}`);
                }
            }
            if (result.openCodeProject?.warnings.length) {
                for (const warning of result.openCodeProject.warnings) {
                    console.log(`  ! ${warning}`);
                }
            }
            if (result.openCodeProject) {
                for (const removed of result.openCodeProject.removed) {
                    console.log(`    - 清理 orphan：${removed}`);
                }
            }
            console.log(`  新安装：${result.installed.length} 个`);
            for (const skill of result.installed) {
                console.log(`    + ${skill}`);
            }
            console.log(`  已升级：${result.updated.length} 个`);
            for (const skill of result.updated) {
                console.log(`    ↑ ${skill}`);
            }
            console.log(`  指令刷新：${result.commandsWritten} 个`);
            if (result.skippedModified.length > 0) {
                console.log(`  跳过（检测到用户手改，--force 覆盖）：${result.skippedModified.length} 个`);
                for (const skill of result.skippedModified) {
                    console.log(`    ! ${skill}`);
                }
            }
            console.log(
                `  workflow 来源：${result.workflowsSource === 'default' ? '默认集' : '用户配置'}`
            );
            if (result.injectedDeps.length > 0) {
                console.log(`  依赖注入自动补全：${result.injectedDeps.length} 个`);
                for (const dep of result.injectedDeps) {
                    console.log(`    + ${dep}`);
                }
            }
            const orphanCount = reconcileOrphanCount(result.reconcileOrphans);
            if (orphanCount > 0) {
                console.log(
                    `  ! ${orphanCount} 个已装产物不在当前 workflows 配置中，保留未删：`
                );
                for (const skill of result.reconcileOrphans.skills) {
                    console.log(`    - ${skill}`);
                }
                for (const cmd of result.reconcileOrphans.commands) {
                    console.log(`    - ${cmd}`);
                }
                for (const agent of result.reconcileOrphans.agents) {
                    console.log(`    - ${agent}`);
                }
                console.log('    如需移除：iagent uninstall 或手动删除');
            }
            const permissionReport = renderPermissionReport(result.permissionSettings);
            if (permissionReport !== '') {
                console.log(permissionReport);
            }
        });

    program
        .command('completion')
        .description('安装/卸载 shell 补全（bash / powershell）')
        .addArgument(new Argument('<action>', 'install 或 uninstall').choices(['install', 'uninstall']))
        .option('--shell <shell>', '目标 shell（默认两个都装）')
        .action((action: 'install' | 'uninstall', options: { shell?: string }) => {
            const results = runCompletion(action, options);
            console.log(renderCompletionOutput(results, action));
        });

    program
        .command('uninstall')
        .description('移除本项目已安装的 iagent 技能与指令（非 iagent 技能不碰）')
        .option('--purge-config', '连同 .iagent/ 项目配置一起删除（默认保留）')
        .option('--yes', '跳过确认提示（脚本用）')
        .action((options: { purgeConfig?: boolean; yes?: boolean }) => {
            if (!options.yes) {
                const result = previewUninstall(process.cwd());
                console.log('将删除：');
                console.log(`  技能 ${result.removedSkills.length} 个、指令 ${result.removedCommands.length} 个${options.purgeConfig ? '、.iagent/ 配置' : ''}`);
                console.log('确认执行请加 --yes，或重新运行并确认。');
                process.exitCode = 1;
                return;
            }
            const result = runUninstall(process.cwd(), options);
            console.log(renderUninstallOutput(result));
        });

    program
        .command('show <query>')
        .description('查看技能详情（frontmatter / 类型 / 白名单 / 正文预览），支持前缀匹配')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((query: string, options: { json?: boolean }) => {
            const { output, exitCode } = runShow(process.cwd(), query, options);
            console.log(output);
            if (exitCode !== 0) {
                process.exitCode = exitCode;
            }
        });

    program
        .command('generate')
        .description('按类型生成新技能骨架（写入 skills/ 并安装到 .claude/）')
        .requiredOption('--type <type>', `技能类型（写入 frontmatter metadata.type，不进入技能名；${TYPE_IDS}）`)
        .requiredOption('--name <name>', '技能名（kebab-case，如 env-check）')
        .option('--desc <desc>', '技能描述（frontmatter description）')
        .option('--force', '覆盖已存在的技能')
        .action((options: { type: string; name: string; desc?: string; force?: boolean }) => {
            const result = runGenerate(process.cwd(), options);
            console.log(`技能已生成：${result.skillName}`);
            console.log(`  源文件：${result.sourcePath}`);
            console.log(`  已安装：${result.installedPath}`);
        });

    program
        .command('config')
        .description('配置本项目要安装的 workflow（.iagent/config.yaml 的 workflows 字段）')
        .option('--set <list>', '非交互设置 workflow 列表（逗号分隔，脚本/CI 用）')
        .option('--show', '打印当前配置与生效 workflow 集')
        .action(async (options: { set?: string; show?: boolean }) => {
            if (options.set) {
                const result = runConfigSet(process.cwd(), options.set);
                console.log(`workflow 已设置：${result.workflows?.length ?? 0} 项（含依赖注入）`);
                for (const wf of result.workflows ?? []) {
                    console.log(`  + ${wf}`);
                }
                return;
            }
            if (options.show) {
                console.log(runConfigShow(process.cwd()));
                return;
            }
            try {
                const result = await runConfigInteractive(process.cwd());
                if (result.cancelled) {
                    console.log('未修改');
                } else {
                    console.log(`workflow 已更新：${result.workflows?.length ?? 0} 项`);
                    for (const wf of result.workflows ?? []) {
                        console.log(`  + ${wf}`);
                    }
                }
            } catch (error) {
                console.error(`错误：${(error as Error).message}`);
                process.exitCode = 1;
            }
        });

    // 版本判定子命令组（iagent version / version bump）
    program.addCommand(buildVersionCommand());

    // 规格驱动工作流子命令组（iagent spec new / status / instructions / archive）
    program.addCommand(buildSpecCommand());
    program.addCommand(buildRulesCommand());
    program.addCommand(buildKnowledgeCommand());
    program.addCommand(buildGitCommand());
    program.addCommand(buildSkillsCommand());
    program.addCommand(buildDoctorCommand());
    program.addCommand(buildCodegraphCommand());
    program.addCommand(buildLessonsCommand());

    return program;
}

export function runCli(): void {
    buildProgram().parseAsync(process.argv).catch((error: unknown) => {
        console.error(`错误：${(error as Error).message}`);
        process.exitCode = 1;
    });
}
