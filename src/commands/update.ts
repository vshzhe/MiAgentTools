/**
 * iagent update 命令。
 *
 * 将内置模板的最新版本刷新到目标工具目录，按内容指纹保护用户手改：
 *   - 未安装        → 安装（新增技能）
 *   - 与内置一致     → 无动作（幂等，不重写避免 mtime 抖动）
 *   - 指纹自洽       → 升级（自上次由 iagent 写入后未被改动）
 *   - 存量无指纹     → 回退到原版本号判定（保持既有行为）
 *   - 用户手改过     → 跳过并列出，提示人工确认（--force 才覆盖）
 *
 * 指纹判定（见 core/command-generation/fingerprint.ts）独立于版本号，
 * 因此"模板正文变更但版本号未递增"也能被正确识别为可升级。
 *
 * 技能与指令分离架构：
 *   - 技能：遍历 AI_TOOLS 全部工具生成（不依赖适配器），支持 skills-invocable 工具
 *   - 指令：仅遍历有适配器的工具生成，无适配器工具（如 Codex）跳过指令生成
 *   - 权限：每个工具独立合并，不受适配器影响
 */

import path from 'path';
import { createRequire } from 'node:module';
import { getSkillTemplates, getCommandTemplates, getKnownCommandIds, rewriteCommandRefs } from '../core/templates/index.js';
import {
    generateSkillContent,
    generateCommand,
    rewriteReferencePaths,
    skillReferencesBasePath,
    CommandAdapterRegistry,
    fingerprintOf,
    readGeneratedBy,
    readGeneratedFingerprint,
    type CommandContent,
} from '../core/command-generation/index.js';
import {
    AI_TOOLS,
    TOOL_SKILLS_SUBDIR,
} from '../core/config.js';
import { alignRulesInConfig, readProjectConfig, repairRuleFiles, resolveActiveTools, writeToolsToConfig, type RuleAlignResult, type RuleRepairReport } from '../core/project-config.js';
import { resolveWorkflows } from '../core/profiles.js';
import { scanReconcileOrphans, type ReconcileOrphans } from '../core/reconcile.js';
import {
    buildPermissionEntries,
    mergePermissions,
    type MergeResult,
} from '../core/permissions.js';
import { ensureDir, writeFile, readFileIfExists, writeSkillReferences, removeDir } from '../utils/file-system.js';
import { runLegacyMigration, type LegacyMigrationReport } from '../core/legacy-migration.js';
import { cleanupMisplacedCommands, type MisplacedCleanupResult } from '../core/command-artifacts.js';
import { runSkillIdMigration, type SkillIdMigrationReport } from '../core/skill-id-migration.js';
import { migrateLessonsToDocs } from '../core/lessons.js';
import {
    ORCHESTRATOR_AGENT_ID,
    writeOpenCodeProjectArtifacts,
    type OpenCodeProjectArtifactsResult,
} from '../core/opencode-v2.js';
import { adaptSkillContentForHost, deriveOrchestrationDelegations, negotiationForHost, renderHostTokens } from '../core/host-orchestration/index.js';
import {
    detectPiRuntime,
    renderPiRuntimeMetadata,
    PI_RUNTIME_METADATA_FILE,
    type PiCommandRunner,
    type PiRuntimeStatus,
} from '../core/pi-runtime.js';
import {
    PI_ORCHESTRATOR_AGENT_ID,
    piAgentId,
    writePiNativeAgents,
    type PiNativeWriteResult,
} from '../core/pi-native.js';
import { deriveCommandId } from '../core/templates/index.js';

/** 目标工具设置文件的相对路径（会话级权限载体） */
const SETTINGS_FILE = 'settings.json';

/** update 命令选项 */
export interface UpdateOptions {
    /** 覆盖用户手改过的技能 */
    force?: boolean;
    /** 目标工具 id 列表（逗号分隔，默认全部；优先级高于 config.yaml 的 tools 字段） */
    tools?: string;
    /** 是否执行旧装机迁移（--no-migrate 时由 Commander 生成 migrate: false） */
    migrate?: boolean;
    /** 用户主目录（旧补全产物所在；仅测试与自定义环境注入，默认 os.homedir()） */
    homeDir?: string;
    /** Pi 运行时命令执行器（仅 CLI 注入真实执行器；缺省为安全空执行器 = degraded） */
    piRuntimeRunner?: PiCommandRunner;
}

/** update 执行结果 */
export interface UpdateResult {
    projectRoot: string;
    tools: string[];
    /** 本次新安装的技能 */
    installed: string[];
    /** 升级或覆盖刷新的技能 */
    updated: string[];
    /** 因用户手改而跳过的技能 */
    skippedModified: string[];
    /** 写入的指令文件数 */
    commandsWritten: number;
    /** 因用户手改而跳过的指令文件路径（相对项目根） */
    commandsSkippedModified: string[];
    /** 生效 workflow 集来源：default（未配置用默认集）| user（用户显式配置） */
    workflowsSource: 'default' | 'user';
    /** 依赖注入自动补全的 workflow id（供输出提示） */
    injectedDeps: string[];
    /** 已装但不在生效集内的 iagent 产物（保留不删，供输出提示） */
    reconcileOrphans: ReconcileOrphans;
    /** 会话级权限载体（.claude/settings.json）的合并结果，每个目标工具一项 */
    permissionSettings: MergeResult[];
    /** 旧装机迁移报告（未发生迁移时 migrated 为 false） */
    legacyMigration: LegacyMigrationReport;
    /** 清理早期错误位置 .pi/commands/iagent/ 的结果 */
    misplacedCommands: MisplacedCleanupResult;
    /** legacy 下划线技能目录 → canonical kebab-case 的迁移报告 */
    skillIdMigration: SkillIdMigrationReport;
    /** 规则文件重建/修复明细（旧名删除 / 新建 / 对齐 / 迁移保留 / 告警） */
    ruleRepair: RuleRepairReport;
    /** `rules:` 段非破坏对齐结果（已覆盖时 unchanged） */
    ruleAlign: RuleAlignResult;
    /** OpenCode V2 项目级编排产物（未纳入 opencode 时为 null） */
    openCodeProject: OpenCodeProjectArtifactsResult | null;
    /** Pi 编排运行时状态（未纳入 pi 时为 null） */
    piRuntime: PiRuntimeStatus | null;
    /** Pi 原生 agent 定义写入结果（未纳入 pi 时为 null） */
    piNative: PiNativeWriteResult | null;
    /** 宿主能力诊断（含 Codex degraded 结论；未纳入对应工具时为空） */
    hostDiagnostics: string[];
}

/** 读取当前包版本 */
function getPackageVersion(): string {
    try {
        const req = createRequire(import.meta.url);
        const pkg = req('../../package.json') as { version?: string };
        return pkg.version ?? '0.0.0';
    } catch {
        return '0.0.0';
    }
}

/**
 * 执行 update。
 *
 * @param projectRoot - 项目根目录
 * @param options - 命令选项
 */
export function runUpdate(projectRoot: string, options: UpdateOptions = {}): UpdateResult {
    const packageVersion = getPackageVersion();
    const installed: string[] = [];
    const updated: string[] = [];
    const skippedModified: string[] = [];
    const permissionSettings: MergeResult[] = [];
    let commandsWritten = 0;
    const commandsSkippedModified: string[] = [];

    // 0. 旧装机迁移（最先执行）：先于配置读取与产物刷新，也先于 reconcile 扫描 ——
    //    旧产物须在被判定为「不在生效 workflows 配置中」之前清掉，否则会被误报为孤立产物。
    const legacyMigration = runLegacyMigration(projectRoot, {
        homeDir: options.homeDir,
        skip: options.migrate === false,
    });

    // 0.1 清理早期版本错误生成到 .pi/commands/iagent/ 的产物（幂等，失败仅告警）
    const misplacedCommands = cleanupMisplacedCommands(projectRoot);

    // 0.2 legacy 下划线技能目录 → canonical kebab-case 迁移（须先于产物生成）
    const skillIdMigration = runSkillIdMigration(projectRoot);

    // 0.25 教训库落点迁移（`.iagent/lessons/` → `docs/lessons/`，幂等、失败非阻断）
    //      与 0 同一前置纪律：迁移须早于任何读取；冲突不覆盖（保留两侧 + WARN）。
    const lessonMigration = migrateLessonsToDocs(projectRoot);
    for (const warning of lessonMigration.warnings) {
        console.warn(`  ! ${warning}`);
    }
    if (lessonMigration.migrated.length > 0) {
        console.log(`  教训库已迁移到 docs/lessons/：${lessonMigration.migrated.length} 个 topic`);
    }

    // 0.3 规则文件重建/修复（须先于读 config：修复结果立即可被 readProjectConfig 读到，
    //     missingRuleFiles 不因缺失误报；也须后于 0 legacy 迁移 —— 迁移产物优先落盘）。
    //     本轮迁移产出的规则文件按 preservePaths 只登记不对齐；未 init 项目为空操作（不建目录）。
    const ruleRepair = repairRuleFiles(projectRoot, { preservePaths: legacyMigration.movedRules });

    // 0.4 config rules 对齐（`rules:` 段非破坏补齐；已覆盖管理型三类型时零写入）
    //     须后于 0.3 规则修复：缺失文件已重建，对齐判定不会因文件缺失而误判
    const ruleAlign = alignRulesInConfig(projectRoot);

    // 读项目配置，解析生效 workflow 集（未配置用默认集 + 依赖注入补全）
    const projectConfig = readProjectConfig(projectRoot);
    const resolved = resolveWorkflows(projectConfig?.workflows);
    const workflowsSource = projectConfig && projectConfig.workflows.length > 0 ? 'user' : 'default';

    // 解析生效工具列表（CLI --tools > config tools > 全部 AI_TOOLS）
    const tools = resolveActiveTools(options.tools, projectConfig?.tools, AI_TOOLS);

    // 生效技能模板（一次取得，供权限聚合 / Pi / OpenCode 派生共用同一真源）
    const activeSkillTemplates = getSkillTemplates(undefined, resolved.workflows);
    const orchestration = deriveOrchestrationDelegations(
        activeSkillTemplates.map(({ template, commandId }) => ({
            commandId,
            allowedTools: template.allowedTools,
        }))
    );
    // Codex 为 skills-only：显式 degraded 诊断（非 null 协商，MUST NOT 静默跳过）
    const hostDiagnostics: string[] = [];
    const codexNegotiation = negotiationForHost('codex');
    if (tools.some((tool) => tool.value === 'codex') && codexNegotiation) {
        hostDiagnostics.push(
            `Codex 编排：${codexNegotiation.mode}（缺失能力：${codexNegotiation.missing.join(', ')}）—— skills-only，阶段由当前 agent 本地执行，不构成委派`
        );
    }

    // 仅当显式传入 --tools 时回写持久选择，避免常规刷新意外改动配置
    if (options.tools) {
        writeToolsToConfig(projectRoot, tools.map((t) => t.value));
    }

    // 会话级放行条目：源自生效集技能模板的白名单（与 frontmatter 同源，避免第二份真源）
    const permissionEntries = buildPermissionEntries(
        getSkillTemplates(undefined, resolved.workflows).map((entry) => entry.template.allowedTools)
    );
    // 已知指令 id：正文引用按工具布局改写时使用（单一源，派生自注册表）
    const knownCommandIds = getKnownCommandIds();

    // Pi 原生编排（update 仅检测不安装）：写入 agent 定义 → 以定义已落盘重算 strict → 落诊断元数据
    let piStatus: PiRuntimeStatus | null = null;
    let piNative: PiNativeWriteResult | null = null;
    if (tools.some((t) => t.value === 'pi')) {
        const stages = activeSkillTemplates.map((entry) => ({
            workflowId: entry.commandId,
            description: entry.template.description,
        }));
        piNative = writePiNativeAgents(projectRoot, stages, orchestration);
        piStatus = detectPiRuntime({
            projectRoot,
            runner: options.piRuntimeRunner,
            requiredAgents: [PI_ORCHESTRATOR_AGENT_ID, ...stages.map((stage) => piAgentId(stage.workflowId))],
        });
        try {
            ensureDir(path.join(projectRoot, '.iagent'));
            writeFile(path.join(projectRoot, PI_RUNTIME_METADATA_FILE), renderPiRuntimeMetadata(piStatus), {
                force: true,
            });
        } catch {
            // 元数据写入失败不阻断
        }
    }

    // 1. 技能生成（遍历所有工具，不依赖适配器）
    for (const tool of tools) {
        const skillsRoot = path.join(projectRoot, tool.skillsDir, TOOL_SKILLS_SUBDIR);
        ensureDir(skillsRoot);

        const negotiation = negotiationForHost(tool.value, piStatus?.mode);

        const syncReferences = (skillDir: string, references: Array<{ path: string; content: string }> | undefined): void => {
            removeDir(path.join(skillDir, 'references'));
            writeSkillReferences(skillDir, references);
        };
        for (const { template } of getSkillTemplates(undefined, resolved.workflows)) {
            const base = rewriteCommandRefs(template.instructions, tool.commandsLayout, knownCommandIds);
            const instructions =
                negotiation === null
                    ? base
                    : adaptSkillContentForHost(base, negotiation, deriveCommandId(template.name), orchestration);
            // references 与主正文同等改写（未知名保持原样，技能 ID 归一化在生成器单点完成）
            const references = template.references?.map((ref) => ({
                ...ref,
                content: rewriteCommandRefs(ref.content, tool.commandsLayout, knownCommandIds),
            }));
            const generated = generateSkillContent({ ...template, instructions, references }, packageVersion, {
                hostId: tool.value,
            });
            const skillDir = path.join(skillsRoot, generated.dirName);
            const skillFile = path.join(skillDir, 'SKILL.md');
            const existing = readFileIfExists(skillFile);
            const relativeSkill = path.relative(projectRoot, skillFile);

            if (existing === undefined) {
                ensureDir(skillDir);
                writeFile(skillFile, generated.fileContent, { force: true });
                syncReferences(skillDir, generated.references);
                installed.push(relativeSkill);
            } else if (existing === generated.fileContent) {
                continue;
            } else if (isUnmodified(existing)) {
                ensureDir(skillDir);
                writeFile(skillFile, generated.fileContent, { force: true });
                syncReferences(skillDir, generated.references);
                updated.push(relativeSkill);
            } else if (isLegacyVersionMismatched(existing, packageVersion)) {
                ensureDir(skillDir);
                writeFile(skillFile, generated.fileContent, { force: true });
                syncReferences(skillDir, generated.references);
                updated.push(relativeSkill);
            } else if (options.force) {
                ensureDir(skillDir);
                writeFile(skillFile, generated.fileContent, { force: true });
                syncReferences(skillDir, generated.references);
                updated.push(relativeSkill);
            } else {
                skippedModified.push(relativeSkill);
            }
        }

        // 会话级权限载体：每个工具独立合并，不受适配器影响；
        // sessionPermissions === false 的工具（OpenCode）不写惰性载体
        if (tool.sessionPermissions !== false) {
            try {
                permissionSettings.push(
                    mergePermissions(projectRoot, path.join(tool.skillsDir, SETTINGS_FILE), permissionEntries)
                );
            } catch (error) {
                permissionSettings.push({
                    path: path.join(tool.skillsDir, SETTINGS_FILE).replaceAll('\\', '/'),
                    state: 'preserved-invalid',
                    added: 0,
                    note: `写入失败（已跳过，不影响产物刷新）：${(error as Error).message}`,
                });
            }
        }
    }

    // 2. 指令生成（仅遍历有适配器的工具）
    for (const tool of tools) {
        const adapter = CommandAdapterRegistry.get(tool.value);
        if (!adapter) {
            continue;
        }
        const negotiation = negotiationForHost(tool.value, piStatus?.mode);
        for (const { template, id } of getCommandTemplates(undefined, resolved.workflows)) {
                const baseBody = renderHostTokens(
                    rewriteReferencePaths(
                        rewriteCommandRefs(template.content, tool.commandsLayout, knownCommandIds),
                        skillReferencesBasePath(tool.value, id)
                    ),
                    tool.value,
                    negotiation?.mode
                );
                const content: CommandContent = {
                    id,
                    name: template.name,
                    description: template.description,
                    category: template.category,
                    tags: template.tags,
                    body:
                        negotiation === null
                            ? baseBody
                            : adaptSkillContentForHost(baseBody, negotiation, id, orchestration),
                    allowedTools: template.allowedTools,
                    generatedBy: packageVersion,
                    hostMeta:
                        tool.value === 'opencode'
                            ? { agent: ORCHESTRATOR_AGENT_ID, subagent: false }
                            : undefined,
                };
                const generated = generateCommand(content, adapter);
                const commandFile = path.join(projectRoot, generated.path);
                const existing = readFileIfExists(commandFile);
                const relativeCommand = path.relative(projectRoot, commandFile);

                if (existing === undefined) {
                    writeFile(commandFile, generated.fileContent, { force: true });
                    commandsWritten++;
                } else if (existing === generated.fileContent) {
                    continue;
                } else if (isUnmodified(existing)) {
                    writeFile(commandFile, generated.fileContent, { force: true });
                    commandsWritten++;
                } else if (isLegacyVersionMismatched(existing, packageVersion)) {
                    writeFile(commandFile, generated.fileContent, { force: true });
                    commandsWritten++;
                } else if (
                    readGeneratedBy(existing) === undefined
                    && readGeneratedFingerprint(existing) === undefined
                ) {
                    // 存量无 metadata 的指令（pre-fingerprint 时代）：安全升级
                    writeFile(commandFile, generated.fileContent, { force: true });
                    commandsWritten++;
                } else if (options.force) {
                    writeFile(commandFile, generated.fileContent, { force: true });
                    commandsWritten++;
                } else {
                    // 用户手改：跳过保护
                    commandsSkippedModified.push(relativeCommand);
                }
            }
    }

    // OpenCode V2 项目级编排产物（agents + permissions），仅显式纳入时生成/刷新
    let openCodeProject: OpenCodeProjectArtifactsResult | null = null;
    if (tools.some((t) => t.value === 'opencode')) {
        const stages = activeSkillTemplates.map((entry) => ({
            workflowId: entry.commandId,
            description: entry.template.description,
            allowedTools: entry.template.allowedTools,
        }));
        openCodeProject = writeOpenCodeProjectArtifacts(projectRoot, stages, orchestration);
    }

    // reconcile 扫描：已装但不在生效集内的 iagent 产物（保留不删，供输出提示）
    const reconcileOrphans = scanReconcileOrphans(projectRoot, resolved.workflows);

    return {
        projectRoot,
        tools: tools.map((t) => t.value),
        installed,
        updated,
        skippedModified,
        commandsWritten,
        commandsSkippedModified,
        workflowsSource,
        injectedDeps: resolved.injected,
        reconcileOrphans,
        permissionSettings,
        legacyMigration,
        misplacedCommands,
        skillIdMigration,
        ruleRepair,
        ruleAlign,
        openCodeProject,
        piRuntime: piStatus,
        piNative,
        hostDiagnostics,
    };
}

/**
 * 判断已安装产物是否**未被改动过** —— 即记录的指纹与其内容自洽。
 *
 * 指纹由 iagent 写入产物时按内容算出；用户任何改动都会让内容与记录的指纹
 * 失配，从而被识别为手改。该判定**独立于版本号**：模板正文变更而版本号
 * 未递增时，指纹仍自洽，故能正确升级（原先只能靠 `--force`）。
 *
 * @returns 指纹自洽返回 true；无指纹字段（存量产物）或指纹失配返回 false
 */
function isUnmodified(existing: string): boolean {
    const recorded = readGeneratedFingerprint(existing);
    return recorded !== undefined && recorded === fingerprintOf(existing);
}

/**
 * 存量回退：产物**无指纹字段**时，沿用原版本号判定（版本号与当前包版本
 * 不一致即视为可升级）。仅用于本版之前安装的历史产物；一旦被本版覆盖写入
 * 即带上指纹，后续一律走精确的指纹判定。
 *
 * 注意语义是"**不一致**"而非"早于"：升级方向无法从版本号推断，故不比较大小。
 *
 * @returns 无指纹且版本号不一致返回 true；有指纹（走指纹判定）或版本号
 *          缺失/与当前一致返回 false
 */
function isLegacyVersionMismatched(existing: string, currentVersion: string): boolean {
    if (readGeneratedFingerprint(existing) !== undefined) {
        return false;
    }
    const generatedBy = readGeneratedBy(existing);
    return generatedBy !== undefined && generatedBy !== currentVersion;
}
