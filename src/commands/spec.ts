/**
 * iagent spec 子命令组：规格驱动工作流的变更生命周期管理。
 *
 * 命令（自研替代 openspec CLI，零外部依赖，ADR-0001）：
 *   iagent spec new "<name>"                          创建变更骨架（.openspec.yaml 兼容元数据）
 *   iagent spec status --change <name> [--json] [--all]  artifact 状态校验（含 skip_specs 语义）
 *   iagent spec fingerprint --change <name> [--json]  变更制品内容指纹（sourceFingerprint）
 *   iagent spec migrate --change <name> --from-json   历史 JSON → OpenSpec Markdown 显式迁移
 *   iagent spec validate --change <name> [--partial|--ready|--conformance] [--json]  结构/就绪门/终检校验
 *   iagent spec conformance --change <name> [--strict] [--json]  三层一致性矩阵（规划/实现/测试）
 *   iagent spec instructions <artifact-id> --change <name> [--json]  模板分发（artifact-id=apply 返回 apply 阶段上下文）
 *   iagent spec archive <name> [--yes] [--json]       归档移动（spec 合并由 spec-archive 技能执行）
 *   iagent spec sync --change <name> [--dry-run] [--json]  delta → 主规格确定性合并（幂等，失败不写盘）
 *   iagent spec render <type> --change <name>         兼容提示（tasks.md 已是真源，不再写入）
 *   iagent spec sidecar init --change <name> [--type] [--json]  历史 JSON 骨架创建（@deprecated 兼容层）
 *   iagent spec run <action> ...                        运行记录：阶段推进、门审批、命令证据
 *   iagent spec context --change <name> --phase ...     按阶段 / 单元选取原文片段（预算受限）
 *   iagent spec workspace <action> ...                  隔离工作区：create / inspect / integrate / discard
 *
 * skip_specs 语义（对齐 OpenSpec v1.1.20）：
 *   .openspec.yaml 声明 skip_specs: true 时，specs artifact 视为 skipped（满足态）；
 *   若 specs/ 下同时存在 delta spec 文件，则视为 conflict（冲突态），需用户二选一解决。
 */

import { Command } from 'commander';
import { createChange } from '../core/spec/new-change.js';
import {
    getChangeStatus,
    detectCompleted,
    hasDeltaSpecFiles,
    parseTaskProgress,
} from '../core/spec/status.js';
import type { ArtifactPathMap } from '../core/spec/status.js';
import { getArtifactInstructions } from '../core/spec/instructions.js';
import { buildSpecContext, type ContextPhase } from '../core/spec/context-view.js';
import {
    createIsolatedWorkspace,
    deriveIsolatedWorkspaceMetaPath,
    discardIsolatedWorkspace,
    inspectIsolatedWorkspace,
    integrateIsolatedWorkspace,
    readIsolatedWorkspaceMeta,
} from '../core/spec/isolated-workspace.js';
import { deriveBatchPlan } from '../core/spec/task-plan.js';
export { deriveBatchPlan } from '../core/spec/task-plan.js';
import type { BatchPlan } from '../core/spec/task-plan.js';
import { executeArchive, previewArchive } from '../core/spec/archive.js';
import { listSubdirectories } from '../utils/file-system.js';
import {
    SPEC_DRIVEN_SCHEMA,
    getArtifactIds,
    isOptionalArtifact,
    isValidArtifactId,
    requiredClosure,
    requiredDeps,
} from '../core/spec/schema.js';
import * as path from 'path';
import * as fs from 'fs';
import {
    initTasksJson,
    initChangeJson,
} from '../core/spec/sidecar-writer.js';
import { parseTasks } from '../core/spec/parser/task-parser.js';
import { indexUntestedList, parseUntestedList } from '../core/spec/parser/untested-list-parser.js';
import { findMarkdownFiles } from '../core/spec/parser/markdown-parser.js';
import { parseProposal } from '../core/spec/parser/proposal-parser.js';
import { parseDesign } from '../core/spec/parser/design-parser.js';
import { parseSpec } from '../core/spec/parser/spec-parser.js';
import { validateParsedChange } from '../core/spec/validation/artifact-validator.js';
import { buildReadiness } from '../core/spec/validation/readiness.js';
import { collectProjectKnowledge } from '../core/project-knowledge.js';
import {
    buildConformance,
    renderConformanceText,
    type ConformanceJsonOutput,
} from '../core/spec/validation/conformance.js';
import { migrateChangeFromJson } from '../core/spec/migration.js';
import { errorDiagnostic, renderDiagnosticEnvelope } from '../core/spec/diagnostics.js';
import { runSpecSync, type SyncResult, type SyncDiagnostic } from '../core/spec/specs-apply.js';
import {
    findRetireCandidates,
    runRetireCapabilities,
    readRetireCapabilities,
} from '../core/spec/retire.js';
import { collectRuleSources } from './rules.js';
import { computeChangeFingerprint, resolveChangeRoot } from '../core/spec/fingerprint.js';
import { buildSpecRunCommand } from './spec-run.js';
import type { ParsedChange } from '../core/spec/model/artifact-model.js';

/** 变更状态结果类型（从 getChangeStatus 派生） */
type ChangeStatusResult = ReturnType<typeof getChangeStatus>;

/** 单个 artifact 状态类型 */
type ArtifactStatus = ChangeStatusResult['artifacts'][number];

/** 扩展 artifact 状态：在 done/ready/blocked/optional 基础上增加 skipped/conflict（skip_specs 语义） */
type ExtendedArtifactStatus = Omit<ArtifactStatus, 'status'> & {
    status: 'done' | 'ready' | 'blocked' | 'invalid' | 'optional' | 'skipped' | 'conflict';
};

/** 扩展变更状态结果（artifacts 使用扩展状态） */
type ExtendedChangeStatusResult = Omit<ChangeStatusResult, 'artifacts'> & {
    artifacts: ExtendedArtifactStatus[];
};

/** 扩展 artifact instructions：增加 skipped/conflict 标记（skip_specs 语义） */
export type ExtendedArtifactInstructions = ReturnType<typeof getArtifactInstructions> & {
    skipped?: boolean;
    conflict?: boolean;
    warning?: string;
};

/** apply 阶段任务列表项 */
export interface TaskListItem {
    /** 原始行文本 */
    text: string;
    /** 是否已勾选（[x]=true，[ ]=false） */
    checked: boolean;
    /** 缩进空格数（层级信息） */
    indent: number;
    /** tasks.md 中的行号（1-based；供按行读取任务片段） */
    line: number;
    /** 稳定任务编号（如 `1.1`）；解析不出时为 null */
    id: string | null;
    /** 类型标签（无标签时为 null） */
    kind: '代码' | '测试' | 'DB脚本' | '使用说明' | null;
    /** `[测试]` 层级子标注；非测试任务或未标注时为 null */
    testLevel: '单元' | '功能' | null;
    /** `[测试]` 优先级子标注；非测试任务或未标注时为 null */
    priority: 'P0' | 'P1' | 'P2' | null;
    /** Spec Ref（规范形态 `<capability> / <Requirement>`） */
    specRefs: string[];
    /** Scenario Ref */
    scenarioRefs: string[];
    /** `依赖:` 字段解析出的任务编号 */
    dependencies: string[];
    /** 目标文件 */
    files: string[];
    /** 产出路径 */
    outputs: string[];
    /** 所属 `## N` 任务组标题 */
    group: string | null;
    /** 功能流程图节点标注（`[N<id>]`） */
    nodeRefs: string[];
}

export type { BatchPlan, BatchPlanUnit } from '../core/spec/task-plan.js';

/** apply 阶段动态指导 */
export interface ApplyInstruction {
    state: 'blocked' | 'ready' | 'all_done';
    text: string;
    /** 仅 blocked 时存在：未满足的依赖列表 */
    missingDeps?: string[];
}

/** iagent spec instructions apply --json 的返回结构 */
export interface ApplyInstructionsResult {
    changeName: string;
    changeRoot: string;
    contextFiles: {
        proposal: string;
        specs: string;
        design: string;
        tasks: string;
    };
    progress: { total: number; complete: number; remaining: number };
    taskList: TaskListItem[];
    /** 确定性批调度计划（可选；派生失败时缺省） */
    batchPlan?: BatchPlan;
    instruction: ApplyInstruction;
    /** 与 `status --json` 一致的制品状态集（含 optional / skipped / conflict） */
    artifacts: ExtendedArtifactStatus[];
    /** 进入实现前必须完成的 artifact id 列表（来自 apply.requires） */
    applyRequires: string[];
    /** applyRequires 必需依赖闭包是否全部完成（fail-safe 停止信号） */
    isPlanningComplete: boolean;
    /** 规划根目录（<projectRoot>/openspec） */
    planningHome: string;
    /** artifact id → 路径字段（与 status --json 形状一致） */
    artifactPaths: ArtifactPathMap;
}

/** iagent spec render 支持的渲染类型（仅 tasks.md；proposal/specs/design 为 JSON-only，无 MD 产物） */
type RenderType = 'tasks';

/** render 合法类型清单（类型守卫与报错信息共用） */
const RENDER_TYPES: readonly RenderType[] = ['tasks'];

/** sidecar init 合法类型清单 */
const SIDECAR_INIT_TYPES: readonly string[] = ['change', 'tasks', 'all'];

/** spec 全部已注册子命令（未知子命令诊断的候选源，与 CLI 注册一致） */
const SPEC_SUBCOMMANDS = [
    'new', 'status', 'fingerprint', 'migrate', 'validate',
    'conformance', 'instructions', 'archive', 'sync', 'retire', 'render', 'sidecar', 'run', 'workspace', 'context',
] as const;

/** 按编辑距离取最近子命令（≤2 视为拼写近似；无候选返回 undefined） */
function suggestSubcommand(input: string): string | undefined {
    const distance = (left: string, right: string): number => {
        const rows = left.length + 1;
        const cols = right.length + 1;
        const table: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
        for (let i = 0; i < rows; i++) table[i][0] = i;
        for (let j = 0; j < cols; j++) table[0][j] = j;
        for (let i = 1; i < rows; i++) {
            for (let j = 1; j < cols; j++) {
                const cost = left[i - 1] === right[j - 1] ? 0 : 1;
                table[i][j] = Math.min(table[i - 1][j] + 1, table[i][j - 1] + 1, table[i - 1][j - 1] + cost);
            }
        }
        return table[rows - 1][cols - 1];
    };
    let best: { name: string; score: number } | undefined;
    for (const name of SPEC_SUBCOMMANDS) {
        const score = distance(input.toLowerCase(), name);
        if (score <= 2 && (best === undefined || score < best.score)) {
            best = { name, score };
        }
    }
    return best?.name;
}

/** 隔离工作区当前允许写入的任务单元（无效 / 独占 / 无写集都不可隔离） */
function resolveWorkspaceUnit(
    projectRoot: string,
    changeName: string,
    unitId: string,
): { ok: true; writeSet: string[] } | { ok: false; reason: string } {
    const result = getApplyInstructions(projectRoot, changeName);
    if (result.batchPlan === undefined) return { ok: false, reason: '没有可调度的任务计划' };
    if (!result.batchPlan.valid) {
        return {
            ok: false,
            reason: result.batchPlan.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join('；')
                || '任务计划无效',
        };
    }
    const unit = result.batchPlan.units.find((item) => item.id === unitId);
    if (unit === undefined) return { ok: false, reason: `任务计划中不存在单元：${unitId}` };
    if (unit.serial || unit.writeSet.length === 0) {
        return { ok: false, reason: `任务 ${unitId} 是独占任务或没有可证明写集，不能放入隔离并行` };
    }
    return { ok: true, writeSet: unit.writeSet };
}

function workspaceRootOf(projectRoot: string, option: string | undefined): string {
    const raw = option ?? path.join('.worktrees', 'isolation');
    return path.isAbsolute(raw) ? raw : path.join(projectRoot, raw);
}

/** 注册 `spec context`：按阶段 / 任务单元选取原文片段，不生成摘要。 */
function registerContextCommand(spec: Command): void {
    spec.command('context')
        .description('按阶段和任务单元返回相关 Markdown 原文片段（路径 + 行范围，受预算限制）')
        .requiredOption('--change <name>', '变更名')
        .requiredOption('--phase <phase>', 'propose | apply | verify | review')
        .option('--unit <id>', '任务单元 id（apply 阶段必填）')
        .option('--max-chars <n>', '返回片段的内容字符预算', (value) => Number(value))
        .option('--json', '以 JSON 输出')
        .action((options: { change: string; phase: string; unit?: string; maxChars?: number; json?: boolean }) => {
            const phases: readonly ContextPhase[] = ['propose', 'apply', 'verify', 'review'];
            if (!phases.includes(options.phase as ContextPhase)) {
                console.error(`未知阶段：${options.phase}（合法值：${phases.join(' / ')}）`);
                process.exitCode = 1;
                return;
            }
            try {
                const result = buildSpecContext({
                    projectRoot: process.cwd(),
                    changeName: options.change,
                    phase: options.phase as ContextPhase,
                    ...(options.unit === undefined ? {} : { unit: options.unit }),
                    ...(options.maxChars === undefined ? {} : { maxChars: options.maxChars }),
                });
                console.log(JSON.stringify(result, null, 2));
            } catch (error) {
                console.error((error as Error).message);
                process.exitCode = 1;
            }
        });
}

/** 注册 `spec workspace`：隔离工作区的创建、检查、整合与丢弃 */
function registerWorkspaceCommands(spec: Command): void {
    const workspace = spec.command('workspace')
        .description('任务单元的隔离工作区（复制当前状态 / 写集检查 / 校验后整合）');

    workspace.command('create')
        .requiredOption('--change <name>', '变更名')
        .requiredOption('--unit <id>', '任务单元 id')
        .option('--root <dir>', '隔离工作区根目录（默认 .worktrees/isolation）')
        .option('--reuse', '复用已存在且元数据一致的工作区')
        .option('--json', '以 JSON 输出')
        .action((options: { change: string; unit: string; root?: string; reuse?: boolean; json?: boolean }) => {
            const projectRoot = process.cwd();
            const unit = resolveWorkspaceUnit(projectRoot, options.change, options.unit);
            if (!unit.ok) {
                if (options.json) console.log(JSON.stringify({ ok: false, reason: unit.reason }, null, 2));
                else console.error(unit.reason);
                process.exitCode = 1;
                return;
            }
            const result = createIsolatedWorkspace({
                sourceRoot: projectRoot,
                workspaceRoot: workspaceRootOf(projectRoot, options.root),
                changeName: options.change,
                unitId: options.unit,
                writeSet: unit.writeSet,
                reuse: options.reuse,
            });
            if (options.json) console.log(JSON.stringify(result, null, 2));
            else if (result.ok) console.log(`隔离工作区：${result.workspacePath}`);
            else console.error(result.reason ?? '创建失败');
            if (!result.ok) process.exitCode = 1;
        });

    workspace.command('inspect')
        .requiredOption('--change <name>', '变更名')
        .requiredOption('--unit <id>', '任务单元 id')
        .option('--root <dir>', '隔离工作区根目录（默认 .worktrees/isolation）')
        .option('--json', '以 JSON 输出')
        .action((options: { change: string; unit: string; root?: string; json?: boolean }) => {
            const projectRoot = process.cwd();
            const metaPath = deriveIsolatedWorkspaceMetaPath(
                workspaceRootOf(projectRoot, options.root), options.change, options.unit,
            );
            const result = inspectIsolatedWorkspace(metaPath);
            if (options.json) console.log(JSON.stringify(result, null, 2));
            else if (result.ok) {
                console.log(`改动 ${result.changes.length}，写集外 ${result.outsideScope.length}`);
                for (const change of result.changes) console.log(`  ${change.kind} ${change.path}`);
            } else console.error(result.reason ?? '检查失败');
            if (!result.ok) process.exitCode = 1;
        });

    workspace.command('integrate')
        .requiredOption('--change <name>', '变更名')
        .requiredOption('--unit <id>', '任务单元 id')
        .option('--root <dir>', '隔离工作区根目录（默认 .worktrees/isolation）')
        .option('--json', '以 JSON 输出')
        .action((options: { change: string; unit: string; root?: string; json?: boolean }) => {
            const projectRoot = process.cwd();
            const metaPath = deriveIsolatedWorkspaceMetaPath(
                workspaceRootOf(projectRoot, options.root), options.change, options.unit,
            );
            const meta = readIsolatedWorkspaceMeta(metaPath);
            const current = resolveWorkspaceUnit(projectRoot, options.change, options.unit);
            let result;
            if (meta === null) {
                result = { ok: false, integrated: [], conflicts: [], outsideScope: [], reason: '隔离工作区不存在' };
            } else if (!current.ok) {
                result = { ok: false, integrated: [], conflicts: [], outsideScope: [], reason: current.reason };
            } else if (JSON.stringify([...current.writeSet].sort()) !== JSON.stringify([...meta.writeSet].sort())) {
                result = { ok: false, integrated: [], conflicts: [], outsideScope: [], reason: '任务写集已变化，拒绝整合旧工作区' };
            } else {
                result = integrateIsolatedWorkspace(metaPath);
            }
            if (options.json) console.log(JSON.stringify(result, null, 2));
            else if (result.ok) console.log(`已整合 ${result.integrated.length} 个文件`);
            else {
                console.error(result.reason ?? '整合失败');
                for (const file of result.conflicts) console.error(`  漂移：${file}`);
                for (const file of result.outsideScope) console.error(`  越界：${file}`);
            }
            if (!result.ok) process.exitCode = 1;
        });

    workspace.command('discard')
        .requiredOption('--change <name>', '变更名')
        .requiredOption('--unit <id>', '任务单元 id')
        .option('--root <dir>', '隔离工作区根目录（默认 .worktrees/isolation）')
        .option('--json', '以 JSON 输出')
        .action((options: { change: string; unit: string; root?: string; json?: boolean }) => {
            const projectRoot = process.cwd();
            const metaPath = deriveIsolatedWorkspaceMetaPath(
                workspaceRootOf(projectRoot, options.root), options.change, options.unit,
            );
            const result = discardIsolatedWorkspace(metaPath);
            if (options.json) console.log(JSON.stringify(result, null, 2));
            else if (result.ok) console.log('已丢弃隔离工作区');
            else console.error(result.reason ?? '丢弃失败');
            if (!result.ok) process.exitCode = 1;
        });
}

/** 构造 spec 子命令组（挂到主 program 上） */
export function buildSpecCommand(): Command {
    const spec = new Command('spec');

    spec.description('规格驱动工作流：变更骨架创建 / 状态校验 / 模板分发 / 归档');

    spec.command('new <name>')
        .description('创建变更骨架（openspec/changes/<name>/ + .openspec.yaml 兼容元数据）')
        .option('--goal <goal>', '一句话变更目标（写入 .openspec.yaml）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((name: string, options: { goal?: string; json?: boolean }) => {
            const result = createChange(process.cwd(), name, { goal: options.goal });
            if (options.json) {
                console.log(JSON.stringify({ changeName: result.changeName, changeDir: result.changeDir, metadataPath: result.metadataPath }, null, 2));
                return;
            }
            console.log(`已创建变更：${result.changeName}`);
            console.log(`  目录：${path.relative(process.cwd(), result.changeDir)}`);
            console.log(`  元数据：${path.relative(process.cwd(), result.metadataPath)}（schema: spec-driven）`);
            console.log('  下一步：iagent spec instructions proposal --change <name> 生成提案');
        });

    spec.command('status')
        .description('校验变更 artifact 状态（done/ready/blocked/skipped/conflict）与任务进度')
        .option('--change <name>', '目标变更名')
        .option('--all', '列出全部活跃变更的状态')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { change?: string; all?: boolean; json?: boolean }) => {
            const { output, exitCode } = runSpecStatus(process.cwd(), options);
            console.log(output);
            if (exitCode !== 0) {
                process.exitCode = exitCode;
            }
        });

    spec.command('fingerprint')
        .description('复算变更制品内容指纹（sourceFingerprint，末尾无换行）')
        .requiredOption('--change <name>', '目标变更名')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { change: string; json?: boolean }) => {
            try {
                const changeRoot = resolveChangeRoot(options.change, process.cwd());
                const result = computeChangeFingerprint(options.change, changeRoot);
                if (options.json === true) {
                    console.log(JSON.stringify(result, null, 2));
                } else {
                    console.log(result.fingerprint);
                }
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                console.error(`指纹复算失败：${message}`);
                process.exitCode = 1;
            }
        });

    spec.command('migrate')
        .description('显式将历史 JSON 变更迁移为 OpenSpec Markdown')
        .requiredOption('--change <name>', '目标变更名')
        .option('--from-json', '从 change.json/tasks.json 或旧 JSON sidecar 迁移')
        .option('--delete-legacy', '迁移校验成功后删除 JSON 源文件')
        .option('--json', '以 JSON 输出结果')
        .action((options: { change: string; fromJson?: boolean; deleteLegacy?: boolean; json?: boolean }) => {
            if (!options.fromJson) {
                const message = '迁移需要显式指定 --from-json；默认不会修改历史 JSON。';
                console.error(message);
                process.exitCode = 1;
                return;
            }
            try {
                const result = migrateChangeFromJson(process.cwd(), options.change, { deleteLegacy: options.deleteLegacy });
                if (options.json) {
                    console.log(JSON.stringify(result, null, 2));
                } else {
                    console.log(`已迁移：${result.changeName}`);
                    for (const filePath of result.created) console.log(`  创建：${path.relative(process.cwd(), filePath)}`);
                    if (result.deletedLegacy.length > 0) {
                        for (const filePath of result.deletedLegacy) console.log(`  删除旧 JSON：${path.relative(process.cwd(), filePath)}`);
                    } else {
                        console.log('  历史 JSON：保留');
                    }
                }
            } catch (error: unknown) {
                console.error(`迁移失败：${(error as Error).message}`);
                process.exitCode = 1;
            }
        });

    spec.command('validate')
        .description('校验 OpenSpec Markdown 制品、任务依赖与规格追溯')
        .requiredOption('--change <name>', '目标变更名')
        .option('--partial', '起草期模式：缺失制品记为 incomplete（不使校验失败）')
        .option('--artifact <id>', '只校验指定制品（proposal / specs / design / tasks）')
        .option('--conformance', '一致性严格模式：未覆盖 Requirement / Scenario 与缺少测试任务升级为 error')
        .option('--ready', '就绪门模式：确定性组合校验（结构 + 覆盖 + 锚点 + 能力对齐）；与 --partial 互斥')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { change: string; partial?: boolean; artifact?: string; conformance?: boolean; ready?: boolean; json?: boolean }) => {
            const result = runSpecValidate(process.cwd(), options.change, {
                partial: options.partial,
                artifact: options.artifact,
                conformance: options.conformance,
                ready: options.ready,
            });
            console.log(options.json ? JSON.stringify(result, null, 2) : formatValidationResult(result));
            if (!result.valid) {
                process.exitCode = 1;
            }
        });

    spec.command('conformance')
        .description('实现一致性覆盖矩阵（Requirement / Scenario → 覆盖任务与测试任务）')
        .requiredOption('--change <name>', '目标变更名')
        .option('--strict', '存在缺失项时以非零退出码结束')
        .option('--rules-read <paths>', '回执实际读取的规则源（逗号分隔）；提供时校验读取完整性')
        .option('--rules-skip <paths>', '声明为不需要读的规则源（逗号分隔）；命中者不报 rules-not-read')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { change: string; strict?: boolean; rulesRead?: string; rulesSkip?: string; json?: boolean }) => {
            const rulesRead = splitCsv(options.rulesRead);
            const rulesSkip = splitCsv(options.rulesSkip);
            const result = runSpecConformance(process.cwd(), options.change, {
                strict: options.strict,
                rulesRead,
                rulesSkip,
            });
            if (options.json) {
                console.log(JSON.stringify(result.output, null, 2));
            } else {
                console.log(renderConformanceText(result.output));
            }
            if (options.strict === true && !result.output.valid) {
                process.exitCode = 1;
            }
        });

    spec.command('instructions <artifact-id>')
        .description('获取 artifact 生成指令与模板（proposal / specs / design / tasks），或 apply 阶段上下文（artifact-id=apply）')
        .requiredOption('--change <name>', '目标变更名')
        .option('--json', '以 JSON 输出（供程序处理）')
        .option('--brief', 'apply 阶段仅输出进度与批计划，不内联全部任务正文（配合按行读取）')
        .action((artifactId: string, options: { change: string; json?: boolean; brief?: boolean }) => {
            // apply 分支：返回 apply 阶段上下文（contextFiles / progress / taskList / instruction）
            if (artifactId === 'apply') {
                const result = options.brief === true
                    ? getApplyBriefInstructions(process.cwd(), options.change)
                    : getApplyInstructions(process.cwd(), options.change);
                console.log(JSON.stringify(result, null, 2));
                return;
            }
            const info = getInstructionsResult(process.cwd(), options.change, artifactId);
            if (options.json) {
                console.log(JSON.stringify(info, null, 2));
                return;
            }
            // 文本输出
            console.log(`artifact：${info.artifactId}（${info.description}）`);
            if (info.conflict) {
                console.log(`⚠ 冲突：${info.warning}`);
                console.log('请先解决冲突（删除 specs/ 下文件 或 移除 skip_specs 声明）后再获取指令。');
                return;
            }
            if (info.skipped) {
                console.log('输出路径：（已声明 skip_specs，跳过创建）');
                console.log(`依赖：${info.dependencies.map((d) => `${d.id}(${d.done ? 'done' : 'pending'})`).join('、') || '无'}`);
                console.log(`解锁：${info.unlocks.join('、') || '无'}`);
                console.log('\n生成说明：');
                console.log(info.instruction);
                return;
            }
            console.log(`输出路径：${info.outputPath}`);
            console.log(`依赖：${info.dependencies.map((d) => `${d.id}(${d.done ? 'done' : 'pending'})`).join('、') || '无'}`);
            console.log(`解锁：${info.unlocks.join('、') || '无'}`);
            console.log('\n生成说明：');
            console.log(info.instruction);
            console.log('\n模板：');
            console.log(info.template);
        });

    spec.command('archive <name>')
        .description('归档变更（移动至 openspec/changes/archive/<日期>-<名称>/；spec 合并由 spec-archive 技能执行）')
        .option('--yes', '跳过确认直接归档（未完成项仍会警告）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((name: string, options: { yes?: boolean; json?: boolean }) => {
            if (!options.yes) {
                // 无 --yes：预览后以非零码退出，不执行移动
                const preview = previewArchive(process.cwd(), name);
                if (options.json) {
                    console.log(JSON.stringify({ ...preview, confirmed: false }, null, 2));
                } else {
                    console.log(`将归档变更：${name}`);
                    console.log(`  目标：${path.relative(process.cwd(), preview.targetPath)}`);
                    for (const warning of preview.warnings) {
                        console.log(`  ⚠ ${warning}`);
                    }
                    console.log('确认执行请加 --yes。');
                }
                process.exitCode = 1;
                return;
            }
            const result = executeArchive(process.cwd(), name);
            if (options.json) {
                console.log(JSON.stringify({ ...result, archived: true }, null, 2));
                return;
            }
            console.log(`已归档：${result.changeName}`);
            console.log(`  位置：${path.relative(process.cwd(), result.archivedPath)}`);
        });

    spec.command('sync')
        .description('delta spec → 主规格确定性合并（归档前用 --dry-run 预检；幂等可重放）')
        .requiredOption('--change <name>', '变更名称')
        .option('--dry-run', '只预检不写盘（状态 would-apply / failed）')
        .option('--json', '以 JSON 输出结果（错误走 status 诊断信封）')
        .action((options: { change: string; dryRun?: boolean; json?: boolean }) => {
            const projectRoot = process.cwd();
            const changeDir = path.join(projectRoot, 'openspec', 'changes', options.change);
            if (!fs.existsSync(changeDir)) {
                const message = `变更不存在：${options.change}（期望目录 ${changeDir}）`;
                if (options.json) {
                    console.log(renderDiagnosticEnvelope([
                        errorDiagnostic('missing-change', message, { fix: `iagent spec new ${options.change}` }),
                    ]));
                } else {
                    console.error(message);
                }
                process.exitCode = 1;
                return;
            }

            const result = runSpecSync(projectRoot, options.change, { dryRun: options.dryRun === true });
            if (options.json) {
                console.log(JSON.stringify(renderSyncJson(result, projectRoot), null, 2));
            } else {
                for (const line of renderSyncText(result, projectRoot)) {
                    console.log(line);
                }
            }
            if (!result.ok) process.exitCode = 1;
        });

    spec.command('retire')
        .description('capability 退休：删除已清空的主规格（需 .openspec.yaml 声明 retire_capabilities: true）')
        .requiredOption('--change <name>', '变更名称（提供显式授权声明）')
        .option('--dry-run', '只列出将退休的 capability，不删除')
        .option('--json', '以 JSON 输出结果（错误走 status 诊断信封）')
        .action((options: { change: string; dryRun?: boolean; json?: boolean }) => {
            const projectRoot = process.cwd();
            const changeDir = path.join(projectRoot, 'openspec', 'changes', options.change);
            if (!fs.existsSync(changeDir)) {
                const message = `变更不存在：${options.change}（期望目录 ${changeDir}）`;
                if (options.json) {
                    console.log(renderDiagnosticEnvelope([
                        errorDiagnostic('missing-change', message, { fix: `iagent spec new ${options.change}` }),
                    ]));
                } else {
                    console.error(message);
                }
                process.exitCode = 1;
                return;
            }

            const authorized = readRetireCapabilities(changeDir);
            const candidates = findRetireCandidates(projectRoot, options.change);
            const result = runRetireCapabilities(projectRoot, options.change, { dryRun: options.dryRun === true });
            const payload = {
                changeName: options.change,
                authorized,
                dryRun: options.dryRun === true,
                candidates,
                retired: result.retired,
                skipped: result.skipped,
            };
            if (options.json) {
                console.log(JSON.stringify(payload, null, 2));
            } else {
                for (const line of renderRetireText(payload, projectRoot)) {
                    console.log(line);
                }
            }
            // 未授权但存在退休候选 → 仅提示，不失败（只报不修）
            if (!authorized && candidates.length > 0) {
                process.exitCode = 0;
            }
        });

    spec.command('render <type>')
        .description('兼容提示：tasks.md 已是任务真源，render 不再生成或覆盖 tasks.md')
        .requiredOption('--change <name>', '变更名称')
        .action((type: string, options: { change: string }) => {
            const projectRoot = process.cwd();
            const changeDir = path.join(projectRoot, 'openspec', 'changes', options.change);

            // 非法 type：列出合法值并以非零码退出（仅 tasks；proposal/specs/design 已移除）
            if (!isRenderType(type)) {
                console.error(`非法 type：${type}（合法值：${RENDER_TYPES.join(' / ')}）`);
                process.exitCode = 1;
                return;
            }

            // 检查变更目录存在性
            if (!fs.existsSync(changeDir)) {
                console.error(`变更目录不存在: ${changeDir}`);
                process.exitCode = 1;
                return;
            }

            // 兼容提示：Markdown-first 后 tasks.md 是唯一真源，render 不再写入任何文件。
            const tasksMdPath = path.join(changeDir, 'tasks.md');
            if (fs.existsSync(tasksMdPath)) {
                console.log('tasks.md 已是任务真源，无需渲染；请直接编辑 tasks.md 并用 `iagent spec validate --change <name>` 校验。');
                return;
            }
            console.log('未找到 tasks.md。若为历史 JSON-only 变更，请先运行 `iagent spec migrate --from-json --change <name>`；render 不再从 tasks.json 生成 tasks.md。');
        });

    spec.command('sidecar')
        .description('change.json 主产物管理（init：创建空骨架）')
        .command('init')
        .description('创建空的 JSON 骨架文件（change 仅 change.json；tasks 仅 tasks.json；all 两者）')
        .requiredOption('--change <name>', '变更名称')
        .option('--type <type>', '骨架类型（change/tasks/all，默认 all）', 'all')
        .option('--json', '以 JSON 输出结果（错误走 status 诊断信封）')
        .action((options: { change: string; type: string; json?: boolean }) => {
            const projectRoot = process.cwd();
            const changeDir = path.join(projectRoot, 'openspec', 'changes', options.change);

            // 非法 type：列出合法值并以非零码退出
            if (!SIDECAR_INIT_TYPES.includes(options.type)) {
                const message = `非法 sidecar 类型：${options.type}（合法值：${SIDECAR_INIT_TYPES.join(' / ')}）`;
                if (options.json) {
                    console.log(renderDiagnosticEnvelope([
                        errorDiagnostic('invalid-sidecar-type', message, { fix: `iagent spec sidecar init --change <name> --type all` }),
                    ]));
                } else {
                    console.error(message);
                }
                process.exitCode = 1;
                return;
            }

            if (!fs.existsSync(changeDir)) {
                fs.mkdirSync(changeDir, { recursive: true });
            }

            try {
                const created: string[] = [];
                if (options.type === 'change' || options.type === 'all') {
                    initChangeJson(changeDir, options.change);
                    created.push('change.json');
                }
                if (options.type === 'tasks' || options.type === 'all') {
                    initTasksJson(changeDir);
                    created.push('tasks.json');
                }
                if (options.json) {
                    console.log(JSON.stringify({ changeName: options.change, changeDir, created }, null, 2));
                } else {
                    console.log(`Sidecar 骨架已创建: ${created.join(', ')}`);
                }
            } catch (error: unknown) {
                const message = `创建失败: ${(error as Error).message}`;
                if (options.json) {
                    console.log(renderDiagnosticEnvelope([errorDiagnostic('sidecar-init-failed', message)]));
                } else {
                    console.error(message);
                }
                process.exitCode = 1;
            }
        });

    spec.addCommand(buildSpecRunCommand());
    registerWorkspaceCommands(spec);
    registerContextCommand(spec);

    // 组级兜底：未知 / 缺失子命令 → 统一诊断（带最近候选与 --help 指引），而非 Commander 裸报错。
    // 注意：allowUnknownOption 会让 Commander 把未知子命令当作多余参数吞掉，因此两层都要接：
    //   ① 'command:*' 事件接未知子命令；② 组自身 action 接「无子命令 / 被吞掉的未知子命令」。
    const reportUnknownSubcommand = (candidate: string | undefined, rawArgs: readonly string[]): void => {
        const json = rawArgs.includes('--json');
        const suggestion = candidate === undefined ? undefined : suggestSubcommand(candidate);
        const message = candidate === undefined
            ? `缺少子命令；合法值：${SPEC_SUBCOMMANDS.join(' / ')}`
            : `unknown command '${candidate}'：未知子命令${suggestion !== undefined ? `（是否想用 "${suggestion}"？）` : ''}；合法值：${SPEC_SUBCOMMANDS.join(' / ')}`;
        if (json) {
            console.log(renderDiagnosticEnvelope([
                errorDiagnostic(
                    candidate === undefined ? 'missing-subcommand' : 'unknown-subcommand',
                    message,
                    { fix: suggestion !== undefined ? `iagent spec ${suggestion} --help` : 'iagent spec --help' },
                ),
            ]));
        } else {
            console.error(message);
            console.error('查看帮助：iagent spec --help');
        }
        process.exitCode = 1;
    };

    spec.allowUnknownOption(true).allowExcessArguments(true);
    /** 取完整 argv：组级 rawArgs 为空时回退到父命令（Commander 内部字段，未在公开类型中声明） */
    const rawArgsOf = (command: Command): readonly string[] => {
        const own = (command as unknown as { rawArgs?: string[] }).rawArgs ?? [];
        if (own.length > 0) return own;
        const parent = (command as unknown as { parent?: { rawArgs?: string[] } }).parent;
        return parent?.rawArgs ?? [];
    };
    spec.on('command:*', function (this: Command, operands: string[]) {
        reportUnknownSubcommand(operands[0], rawArgsOf(this));
    });
    spec.action((_options: unknown, command: Command) => {
        // allowUnknownOption 下 Commander 把未知子命令塞进 args（不触发 'command:*'）；
        // args 里可能混入被吞掉的选项（如 --json），取首个非选项 token
        const candidate = command.args.find((arg) => !arg.startsWith('-'));
        reportUnknownSubcommand(candidate, rawArgsOf(command));
    });

    return spec;
}

/** 校验渲染类型合法性（类型守卫，供 render 命令收窄 type） */
function isRenderType(value: string): value is RenderType {
    return (RENDER_TYPES as readonly string[]).includes(value);
}

/** 路径转项目相对 posix（契约：诊断 filePath 为相对项目根、正斜杠；越界时保留绝对 posix） */
function toRelativePosix(projectRoot: string, target: string): string {
    const relative = path.relative(projectRoot, target);
    return (relative.startsWith('..') ? target : relative).replaceAll('\\', '/');
}

/** sync 的 `--json` 输出（路径与诊断 filePath 归一为项目相对 posix，形状见 docs/agent-contract.md） */
function renderSyncJson(result: SyncResult, projectRoot: string): SyncResult {
    const mapDiagnostic = (diagnostic: SyncDiagnostic): SyncDiagnostic => ({
        ...diagnostic,
        filePath: toRelativePosix(projectRoot, diagnostic.filePath),
    });
    return {
        ...result,
        changedFiles: result.changedFiles.map((file) => toRelativePosix(projectRoot, file)),
        diagnostics: result.diagnostics.map(mapDiagnostic),
        results: result.results.map((entry) => ({
            ...entry,
            targetPath: toRelativePosix(projectRoot, entry.targetPath),
            diagnostics: entry.diagnostics.map(mapDiagnostic),
        })),
    };
}

/** retire 的文本输出 */
function renderRetireText(
    payload: {
        changeName: string;
        authorized: boolean;
        dryRun: boolean;
        candidates: Array<{ capability: string; requirementCount: number }>;
        retired: string[];
        skipped: Array<{ capability: string; reason: string }>;
    },
    projectRoot: string,
): string[] {
    const lines: string[] = [];
    if (!payload.authorized) {
        lines.push(`未授权：.openspec.yaml 未声明 retire_capabilities: true（变更 ${payload.changeName}）`);
        if (payload.candidates.length > 0) {
            lines.push(`发现 ${payload.candidates.length} 个已清空的 capability（退休候选，未删除）：`);
            for (const candidate of payload.candidates) {
                lines.push(`  · ${candidate.capability}`);
            }
            lines.push('如确需退休，请在 .openspec.yaml 声明 retire_capabilities: true 后重跑。');
        } else {
            lines.push('无已清空的 capability，无需退休。');
        }
        return lines;
    }
    if (payload.retired.length === 0) {
        lines.push('无可退休的 capability（主规格均非空或不存在）。');
    } else {
        lines.push(`${payload.dryRun ? '将退休' : '已退休'} ${payload.retired.length} 个 capability：`);
        for (const capability of payload.retired) {
            lines.push(`  ✓ ${capability}`);
        }
    }
    for (const item of payload.skipped) {
        lines.push(`  ⚠ 跳过 ${item.capability}：${item.reason}`);
    }
    void projectRoot;
    return lines;
}

/** sync 的文本输出（状态行 + 诊断 + 汇总） */function renderSyncText(result: SyncResult, projectRoot: string): string[] {
    const statusLabel: Record<SyncResult['results'][number]['status'], string> = {
        applied: '已写入',
        'would-apply': result.dryRun ? '将写入（dry-run）' : '待写入',
        'in-sync': '已是最新',
        failed: '失败',
    };
    const lines: string[] = [];
    for (const entry of result.results) {
        const counts = entry.counts;
        lines.push(
            `[${statusLabel[entry.status]}] ${entry.capability} +${counts.added} ~${counts.modified} -${counts.removed} →${counts.renamed}`,
        );
        for (const diagnostic of entry.diagnostics) {
            const location = `${toRelativePosix(projectRoot, diagnostic.filePath)}${diagnostic.line !== undefined ? `:${diagnostic.line}` : ''}`;
            const marker = diagnostic.severity === 'error' ? '✗' : diagnostic.severity === 'warning' ? '⚠' : '·';
            lines.push(`  ${marker} [${diagnostic.code}] ${diagnostic.message}（${location}）`);
        }
    }
    for (const diagnostic of result.diagnostics) {
        const location = toRelativePosix(projectRoot, diagnostic.filePath);
        lines.push(`✗ [${diagnostic.code}] ${diagnostic.message}（${location}）`);
    }
    const totals = result.totals;
    lines.push(`合计：+${totals.added} ~${totals.modified} -${totals.removed} →${totals.renamed}`);
    if (!result.ok) {
        lines.push('同步中止：未写入任何文件。');
    } else if (result.changedFiles.length > 0) {
        lines.push(`已更新 ${result.changedFiles.length} 个主规格。`);
    } else {
        lines.push('主规格已是最新，未写入任何文件。');
    }
    return lines;
}

/**
 * 执行 status 逻辑（单变更或全部活跃变更）。
 * 返回文本输出与退出码（变更不存在时非零）。
 */
export function runSpecStatus(
    projectRoot: string,
    options: { change?: string; all?: boolean; json?: boolean }
): { output: string; exitCode: number } {
    const warnings: string[] = [];

    if (options.all || options.change === undefined) {
        // 列出全部活跃变更（排除 archive/）
        const changes = listActiveChanges(projectRoot);
        if (changes.length === 0) {
            return { output: options.json ? JSON.stringify({ changes: [], root: projectRoot }) : '无活跃变更。', exitCode: 0 };
        }
        const statuses = changes.map((name) => {
            const raw = getChangeStatus(projectRoot, name, warnings);
            return adjustStatusForSkipSpecs(raw, warnings);
        });
        if (options.json) {
            return { output: JSON.stringify({ changes: statuses, root: projectRoot, warnings }, null, 2), exitCode: 0 };
        }
        const lines = statuses.map(renderStatusText);
        if (warnings.length > 0) {
            lines.push(...warnings.map((w) => `⚠ ${w}`));
        }
        return { output: lines.join('\n'), exitCode: 0 };
    }

    const changeRoot = path.join(projectRoot, 'openspec', 'changes', options.change);
    if (!fs.existsSync(changeRoot)) {
        const message = `变更不存在：${options.change}（期望目录 ${changeRoot}）`;
        // 错误路径单文档信封（契约见 docs/agent-contract.md）
        return {
            output: options.json
                ? renderDiagnosticEnvelope([errorDiagnostic('missing-change', message, { fix: `iagent spec new ${options.change}` })])
                : message,
            exitCode: 1,
        };
    }
    const rawStatus = getChangeStatus(projectRoot, options.change, warnings);
    const status = adjustStatusForSkipSpecs(rawStatus, warnings);
    if (options.json) {
        return { output: JSON.stringify({ ...status, warnings }, null, 2), exitCode: 0 };
    }
    const lines = [renderStatusText(status)];
    lines.push(...warnings.map((w) => `⚠ ${w}`));
    return { output: lines.join('\n'), exitCode: 0 };
}

interface SpecValidationOutput {
    changeName: string;
    changeRoot: string;
    /** 校验模式：strict（终检）/ partial（起草期）/ ready（就绪门） */
    mode: 'strict' | 'partial' | 'ready';
    /** 单制品校验时的 artifact id，未指定为 null */
    artifactId: string | null;
    valid: boolean;
    diagnostics: Array<{
        severity: string;
        code?: string;
        message: string;
        filePath: string;
        line: number;
    }>;
    /** 就绪门逐项判定（mode=ready 时） */
    checks?: Array<{
        id: string;
        label: string;
        status: 'pass' | 'fail' | 'skipped';
        skipReason?: string;
    }>;
    /** 就绪门跳过的判定 id（SKIP 排除分母） */
    skipped?: string[];
    /** 存量兼容 WARN（不阻断） */
    legacyWarnings?: Array<{
        severity: string;
        code?: string;
        message: string;
        filePath: string;
        line: number;
    }>;
}

/** validate 命令选项（模式 + 单制品定位） */
export interface SpecValidateOptions {
    /** 起草期模式：缺失制品记 incomplete，MUST NOT 使 valid 为 false */
    partial?: boolean;
    /** 只校验指定 artifact（未知 id 以非零退出码失败并列出合法 id） */
    artifact?: string;
    /** 一致性严格模式：未覆盖 Requirement / Scenario 与缺测试任务升级为 error */
    conformance?: boolean;
    /** 就绪门模式：确定性组合校验（结构 + 覆盖 + 锚点 + 能力对齐 + 影响承接）；与 partial 互斥 */
    ready?: boolean;
}

/** 从 Markdown 构造统一运行时模型并校验。 */
export function runSpecValidate(
    projectRoot: string,
    changeName: string,
    options: SpecValidateOptions = {},
): SpecValidationOutput {
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    const partial = options.partial === true;
    const ready = options.ready === true;
    const mode: 'strict' | 'partial' | 'ready' = ready ? 'ready' : partial ? 'partial' : 'strict';
    const artifactId = options.artifact ?? null;
    if (!fs.existsSync(changeRoot)) {
        return {
            changeName,
            changeRoot,
            mode,
            artifactId,
            valid: false,
            diagnostics: [{ severity: 'error', code: 'missing-change', message: `变更不存在：${changeName}`, filePath: changeRoot, line: 1 }],
        };
    }

    // 就绪门与起草期模式互斥：同时传入时显式报冲突，MUST NOT 静默选择其中一种语义
    if (ready && partial) {
        return {
            changeName,
            changeRoot,
            mode,
            artifactId,
            valid: false,
            diagnostics: [{
                severity: 'error',
                code: 'conflicting-validate-modes',
                message: '`--ready`（就绪门）与 `--partial`（起草期）互斥，MUST NOT 同时使用',
                filePath: changeRoot,
                line: 1,
            }],
        };
    }

    // 未知 artifact id：以非零退出码失败并列出合法 id（不做任何制品解析）
    if (artifactId !== null && !isValidArtifactId(artifactId)) {
        return {
            changeName,
            changeRoot,
            mode,
            artifactId,
            valid: false,
            diagnostics: [{
                severity: 'error',
                code: 'invalid-artifact-id',
                message: `未知的 artifact id："${artifactId}"（合法 id：${getArtifactIds().join(' / ')}）`,
                filePath: changeRoot,
                line: 1,
            }],
        };
    }

    const wants = (id: string): boolean => artifactId === null || artifactId === id;
    const missingSeverity = partial ? 'incomplete' : 'error';

    const proposalPath = path.join(changeRoot, 'proposal.md');
    const designPath = path.join(changeRoot, 'design.md');
    const tasksPath = path.join(changeRoot, 'tasks.md');
    const specs = wants('specs') ? findMarkdownFiles(path.join(changeRoot, 'specs')).map((filePath) => parseSpec(filePath)) : [];
    const proposal = wants('proposal') && fs.existsSync(proposalPath) ? parseProposal(proposalPath) : undefined;
    // design 为可选制品：仅在文件存在时校验，缺失 MUST NOT 产生 missing-design
    const design = wants('design') && fs.existsSync(designPath) ? parseDesign(designPath) : undefined;
    const tasks = wants('tasks') && fs.existsSync(tasksPath) ? parseTasks(tasksPath) : undefined;
    const explorationPath = path.join(changeRoot, 'exploration.md');
    const explorationRaw = fs.existsSync(explorationPath) ? fs.readFileSync(explorationPath, 'utf8') : undefined;

    // specs 是否已完成（有文件且结构无 error）——决定起草期未匹配引用能否降级
    const specsCompleted = specs.length > 0 && specs.every((spec) => spec.diagnostics.every((item) => item.severity !== 'error'));

    const model: ParsedChange = {
        changeName,
        changeRoot,
        proposal,
        design,
        specs,
        tasks,
        ...(explorationRaw === undefined ? {} : { explorationRaw }),
        diagnostics: [],
        warnings: [],
    };

    // 就绪门模式：确定性组合校验（结构 + 覆盖 + 锚点 + 能力对齐）
    if (ready) {
        const metadata = readChangeMetadata(changeRoot);
        const knowledge = collectProjectKnowledge(projectRoot);
        const readiness = buildReadiness(model, {
            created: metadata.created,
            skipSpecs: readSkipSpecs(changeRoot),
            legacyJson: specs.length === 0 && tasks === undefined && fs.existsSync(path.join(changeRoot, 'change.json')),
            knowledgeSources: knowledge.sources.map((source) => ({ path: source.path, exists: source.exists })),
            anchorExists: {
                fileExists: (relativePath: string): boolean => {
                    const abs = path.join(projectRoot, ...relativePath.split('/'));
                    return fs.existsSync(abs) && fs.statSync(abs).isFile();
                },
                lineExists: (relativePath: string, line: number): boolean => {
                    const abs = path.join(projectRoot, ...relativePath.split('/'));
                    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return false;
                    const lineCount = fs.readFileSync(abs, 'utf8').split('\n').length;
                    return line >= 1 && line <= lineCount;
                },
            },
        });
        return {
            changeName,
            changeRoot,
            mode,
            artifactId,
            valid: readiness.valid,
            diagnostics: readiness.diagnostics,
            checks: readiness.checks,
            skipped: readiness.skipped,
            legacyWarnings: readiness.legacyWarnings,
        };
    }

    const result = validateParsedChange(model, {
        degradeUnmatchedRefs: partial && !specsCompleted,
        conformance: options.conformance === true,
    });
    const diagnostics = [...result.diagnostics];
    if (wants('proposal') && proposal === undefined) {
        diagnostics.push({ severity: missingSeverity, code: 'missing-proposal', message: '缺少 proposal.md', filePath: proposalPath, line: 1 });
    }
    // skip_specs 豁免：声明跳过且 specs/ 下无文件时视为已满足，MUST NOT 报 error
    if (wants('specs') && specs.length === 0 && !readSkipSpecs(changeRoot)) {
        diagnostics.push({ severity: missingSeverity, code: 'missing-specs', message: '缺少 specs/**/*.md', filePath: path.join(changeRoot, 'specs'), line: 1 });
    }
    if (wants('tasks') && tasks === undefined) {
        diagnostics.push({ severity: missingSeverity, code: 'missing-tasks', message: '缺少 tasks.md', filePath: tasksPath, line: 1 });
    }
    // 单制品校验无法执行跨制品追溯时显式说明，避免被误读为「全局通过」
    if (artifactId !== null && (tasks === undefined || specs.length === 0)) {
        diagnostics.push({
            severity: 'incomplete',
            code: 'traceability-skipped',
            message: '跨制品追溯未执行：Spec Ref / Scenario Ref 匹配需要 tasks 与 specs 同时可用',
            filePath: changeRoot,
            line: 1,
        });
    }
    return {
        changeName,
        changeRoot,
        mode,
        artifactId,
        valid: diagnostics.every((item) => item.severity !== 'error'),
        diagnostics,
    };
}

/** conformance 命令选项 */
export interface SpecConformanceOptions {
    /** 存在缺失项时以非零退出码结束 */
    strict?: boolean;
    /** 回执实际读取的规则源路径（逗号分隔输入由 CLI 拆分；缺省不校验规则读取完整性） */
    rulesRead?: string[];
    /** 声明为不需要读的规则源路径（命中者不报 rules-not-read） */
    rulesSkip?: string[];
}

/** 拆分逗号分隔参数（空值返回 undefined） */
function splitCsv(raw: string | undefined): string[] | undefined {
    if (raw === undefined) return undefined;
    const items = raw.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
    return items.length > 0 ? items : undefined;
}

/** conformance 命令结果 */
export interface SpecConformanceResult {
    output: ConformanceJsonOutput;
}

/**
 * 运行实现一致性判定并返回覆盖矩阵。
 *
 * 复用既有 Markdown 解析（parseSpec / parseTasks / findMarkdownFiles），
 * MUST NOT 另立第二套解析器。
 */
export function runSpecConformance(
    projectRoot: string,
    changeName: string,
    options: SpecConformanceOptions = {},
): SpecConformanceResult {
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    const mode: 'report' | 'strict' = options.strict === true ? 'strict' : 'report';
    if (!fs.existsSync(changeRoot)) {
        return {
            output: {
                changeName,
                changeRoot,
                mode,
                valid: false,
                matrix: [],
                findings: [{
                    code: 'change-not-found',
                    message: `变更不存在：${changeName}`,
                    filePath: changeRoot,
                    line: 1,
                }],
                notices: [],
            },
        };
    }

    const specs = findMarkdownFiles(path.join(changeRoot, 'specs')).map((filePath) => parseSpec(filePath));
    const tasksPath = path.join(changeRoot, 'tasks.md');
    const tasks = fs.existsSync(tasksPath) ? parseTasks(tasksPath) : undefined;
    const legacyJson = specs.length === 0
        && tasks === undefined
        && fs.existsSync(path.join(changeRoot, 'change.json'));
    const requiredRules = options.rulesRead === undefined
        ? undefined
        : collectRuleSources(projectRoot).sources
            .filter((source) => source.exists)
            .map((source) => source.path);
    const result = buildConformance(specs, tasks?.tasks ?? [], {
        tasksFilePath: tasksPath,
        skipSpecs: readSkipSpecs(changeRoot),
        legacyJson,
        untestedScenarios: tasks === undefined
            ? undefined
            : indexUntestedList(parseUntestedList(tasks.rawContent)),
        ...(requiredRules !== undefined && options.rulesRead !== undefined
            ? { rules: { required: requiredRules, read: options.rulesRead, skip: options.rulesSkip ?? [] } }
            : {}),
    });
    return {
        output: {
            changeName,
            changeRoot,
            mode,
            valid: result.valid,
            matrix: result.matrix,
            findings: result.findings,
            notices: result.notices,
        },
    };
}

function formatValidationResult(result: SpecValidationOutput): string {
    // 就绪门：逐项判定 + 可定位诊断（FAIL 输出 MUST NOT 仅给计数）
    if (result.mode === 'ready' && result.checks !== undefined) {
        const lines = [`就绪门${result.valid ? '通过' : '未通过'}：${result.changeName}`];
        for (const check of result.checks) {
            const reason = check.status === 'skipped' && check.skipReason !== undefined ? `（${check.skipReason}）` : '';
            lines.push(`  ${check.status === 'pass' ? '✓' : check.status === 'fail' ? '✗' : '-'} ${check.label}：${check.status}${reason}`);
        }
        for (const diagnostic of result.diagnostics) {
            lines.push(`  [${diagnostic.severity}] ${diagnostic.filePath}:${diagnostic.line} ${diagnostic.message}`);
        }
        for (const warning of result.legacyWarnings ?? []) {
            lines.push(`  [${warning.severity}] ${warning.filePath}:${warning.line} ${warning.message}`);
        }
        return lines.join('\n');
    }
    if (result.valid && result.diagnostics.length === 0) {
        return `Markdown 制品校验通过：${result.changeName}`;
    }
    const lines = [`Markdown 制品校验${result.valid ? '通过（含警告）' : '失败'}：${result.changeName}`];
    for (const diagnostic of result.diagnostics) {
        lines.push(`  [${diagnostic.severity}] ${diagnostic.filePath}:${diagnostic.line} ${diagnostic.message}`);
    }
    return lines.join('\n');
}

/** 列出活跃变更名（openspec/changes/ 下排除 archive/） */
function listActiveChanges(projectRoot: string): string[] {
    const changesDir = path.join(projectRoot, 'openspec', 'changes');
    return listSubdirectories(changesDir).filter((name) => name !== 'archive');
}

/** 渲染单变更状态文本 */
function renderStatusText(status: ExtendedChangeStatusResult): string {
    const lines = [`变更：${status.changeName}（schema: ${status.schemaName}）`];
    for (const artifact of status.artifacts) {
        const suffix =
            artifact.status === 'blocked' ? `（缺失依赖：${artifact.missingDeps?.join('、')}）` :
            artifact.status === 'conflict' ? '（冲突：skip_specs 与 specs 文件共存）' :
            artifact.status === 'skipped' ? '（已声明 skip_specs，跳过）' :
            artifact.status === 'optional' ? '（可选制品，缺失不阻塞下游）' :
            '';
        lines.push(`  ${artifact.id.padEnd(10)} ${artifact.status}${suffix}`);
    }
    if (status.progress !== null) {
        lines.push(
            `  任务进度：${status.progress.complete}/${status.progress.total} 完成（剩余 ${status.progress.remaining}）`
        );
    }
    lines.push(`  规划完成：${status.isPlanningComplete ? '是' : '否'}`);
    return lines.join('\n');
}

// ===== skip_specs 语义与 apply 分支实现 =====

/**
 * 读取 .openspec.yaml 的 skip_specs 声明。
 *
 * @param changeRoot - 变更目录绝对路径
 * @returns skip_specs: true 时返回 true，否则 false（含未声明）
 */
function readSkipSpecs(changeRoot: string): boolean {
    const metadataPath = path.join(changeRoot, '.openspec.yaml');
    if (!fs.existsSync(metadataPath)) {
        return false;
    }
    const content = fs.readFileSync(metadataPath, 'utf8');
    const match = /^skip_specs:\s*(true|false)\s*$/m.exec(content);
    return match !== null && match[1] === 'true';
}

interface ChangeMetadata {
    /** `.openspec.yaml` 的 created 字段（YYYY-MM-DD）；缺失为 undefined */
    created?: string;
    /** `.openspec.yaml` 的 schema 字段 */
    schema?: string;
}

/**
 * 读取 `.openspec.yaml` 的简单标量字段（不引入 yaml 依赖，与 new-change.ts 的写入手写格式对应）。
 *
 * 缺失文件或字段时返回 undefined —— 就绪门据 `created` 缺失按新变更处理（fail-safe）。
 */
function readChangeMetadata(changeRoot: string): ChangeMetadata {
    const metadataPath = path.join(changeRoot, '.openspec.yaml');
    if (!fs.existsSync(metadataPath)) {
        return {};
    }
    const content = fs.readFileSync(metadataPath, 'utf8');
    const createdMatch = /^created:\s*["']?([0-9]{4}-[0-9]{2}-[0-9]{2})["']?\s*$/m.exec(content);
    const schemaMatch = /^schema:\s*["']?([A-Za-z0-9._-]+)["']?\s*$/m.exec(content);
    return {
        ...(createdMatch === null ? {} : { created: createdMatch[1] }),
        ...(schemaMatch === null ? {} : { schema: schemaMatch[1] }),
    };
}

/**
 * 根据 skip_specs 声明调整变更状态：
 * - 声明且 specs 文件不存在 → specs 状态为 skipped（满足态），下游 missingDeps 不含 specs
 * - 声明且 specs 文件存在   → specs 状态为 conflict（冲突态），下游 missingDeps 含 specs
 * - 未声明                    → 原样返回
 *
 * @param status - getChangeStatus 的原始结果
 * @param warnings - 容错/冲突警告收集
 */
function adjustStatusForSkipSpecs(status: ChangeStatusResult, warnings: string[]): ExtendedChangeStatusResult {
    const skipSpecs = readSkipSpecs(status.changeRoot);
    if (!skipSpecs) {
        return status;
    }

    const completed = detectCompleted(status.changeRoot);
    // 冲突信号独立于完成判定：skip_specs 与遗留 specs/**/*.md 共存即冲突
    const specsExist = hasDeltaSpecFiles(status.changeRoot);
    const conflict = specsExist;
    const skipped = !specsExist;

    // 满足集合：completed 为基础；skipped 时加入 specs（视为满足）；conflict 时移除 specs（视为未满足）
    const satisfied = new Set(completed);
    if (skipped) {
        satisfied.add('specs');
    }
    if (conflict) {
        satisfied.delete('specs');
    }

    const artifacts: ExtendedArtifactStatus[] = status.artifacts.map((artifact) => {
        if (artifact.id === 'specs') {
            if (conflict) {
                warnings.push(
                    `变更 ${status.changeName} 冲突：声明 skip_specs: true，但 specs/ 目录下仍存在 delta spec 文件。请二选一：删除 specs/ 下文件，或移除 skip_specs 声明。`
                );
                return { ...artifact, status: 'conflict' as const, missingDeps: [] };
            }
            // skipped 态：视为满足，missingDeps 为空数组
            return { ...artifact, status: 'skipped' as const, missingDeps: [] };
        }

        // 下游 artifact（design/tasks）：只按必需依赖判定（`design?` 视为不阻塞）
        const definition = SPEC_DRIVEN_SCHEMA.artifacts.find((candidate) => candidate.id === artifact.id);
        const missingDeps = definition === undefined ? [] : requiredDeps(definition).filter((dep) => !satisfied.has(dep));
        if (completed.has(artifact.id)) {
            return { ...artifact, status: 'done' as const, missingDeps: undefined };
        }
        if (missingDeps.length === 0) {
            // 可选制品（`design?`）缺失：既不是 ready 也不是 blocked
            return isOptionalArtifact(artifact.id)
                ? { ...artifact, status: 'optional' as const, missingDeps: undefined }
                : { ...artifact, status: 'ready' as const, missingDeps: undefined };
        }
        return { ...artifact, status: 'blocked' as const, missingDeps };
    });

    // isPlanningComplete：applyRequires 的必需依赖闭包全部满足（skipped specs 视为满足）
    const planningComplete = requiredClosure(SPEC_DRIVEN_SCHEMA.apply.requires).every((id) => satisfied.has(id));

    return { ...status, artifacts, isPlanningComplete: planningComplete };
}

/**
 * 获取 artifact instructions（含 skip_specs 语义后处理）。
 * 非 specs artifact 直接返回原始结果；specs artifact 按 skip_specs 声明调整。
 *
 * @param projectRoot - 目标项目根目录
 * @param changeName - 变更名
 * @param artifactId - artifact 标识（proposal/specs/design/tasks）
 */
export function getInstructionsResult(
    projectRoot: string,
    changeName: string,
    artifactId: string
): ExtendedArtifactInstructions {
    const info = getArtifactInstructions(projectRoot, changeName, artifactId) as ExtendedArtifactInstructions;
    if (artifactId === 'specs') {
        adjustSpecsInstructionsForSkipSpecs(projectRoot, changeName, info);
    }
    return info;
}

/**
 * 调整 specs artifact 的 instructions 输出以反映 skip_specs 语义。
 * - 冲突态：清空 template/outputPath，设置 conflict 标记与警告
 * - 跳过态：template 设为 skip guidance 文本，outputPath 清空
 * - 未声明：原样不动
 */
function adjustSpecsInstructionsForSkipSpecs(
    projectRoot: string,
    changeName: string,
    info: ExtendedArtifactInstructions
): void {
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    const skipSpecs = readSkipSpecs(changeRoot);
    if (!skipSpecs) {
        return;
    }
    const specsExist = hasDeltaSpecFiles(changeRoot);
    if (specsExist) {
        // 冲突态：不返回正常模板也不返回 skip guidance
        info.conflict = true;
        info.warning = 'skip_specs 声明与 specs/ 下 delta spec 文件共存。请二选一：删除 specs/ 下文件，或移除 skip_specs 声明。';
        info.template = '';
        info.outputPath = '';
        info.resolvedOutputPath = '';
        info.instruction = '检测到冲突：skip_specs 声明与 specs 文件共存。请先解决冲突后再获取指令。';
    } else {
        // 跳过态：返回 skip guidance
        info.skipped = true;
        info.template = '已声明 skip_specs，无需创建 delta spec 文件。';
        info.outputPath = '';
        info.resolvedOutputPath = '';
        info.instruction = '已声明 skip_specs，无需创建 delta spec 文件。';
    }
}

/**
 * 获取 apply 阶段上下文（iagent spec instructions apply --change <name> --json 的数据源）。
 *
 * 基于内置 spec-driven 依赖图计算当前状态，返回 contextFiles / progress / taskList / instruction。
 * 不读外部 schema.yaml（ADR-0001），不读项目代码，不触发写操作。
 *
 * @param projectRoot - 目标项目根目录
 * @param changeName - 变更名
 * @throws 变更目录不存在时抛出
 */
export function getApplyInstructions(projectRoot: string, changeName: string): ApplyInstructionsResult {
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    if (!fs.existsSync(changeRoot)) {
        throw new Error(`变更不存在：${changeName}（期望目录 ${changeRoot}）`);
    }

    // 状态语义单一源：getChangeStatus + adjustStatusForSkipSpecs（与 status --json 逐项一致）
    const warnings: string[] = [];
    const status = adjustStatusForSkipSpecs(getChangeStatus(projectRoot, changeName, warnings), warnings);
    const byId = new Map(status.artifacts.map((artifact) => [artifact.id, artifact]));
    const specsStatus = byId.get('specs')?.status;
    const conflict = specsStatus === 'conflict';
    const isSatisfied = (artifactId: string): boolean => {
        const artifactStatus = byId.get(artifactId)?.status;
        return artifactStatus === 'done' || artifactStatus === 'skipped';
    };

    const artifactPaths = status.artifactPaths;
    const contextFiles = {
        proposal: artifactPaths.proposal?.existingOutputPaths[0] ?? '',
        specs: (artifactPaths.specs?.existingOutputPaths.length ?? 0) > 0 ? artifactPaths.specs.resolvedOutputPath : '',
        design: artifactPaths.design?.existingOutputPaths[0] ?? '',
        tasks: artifactPaths.tasks?.existingOutputPaths[0] ?? '',
    };

    const rawProgress = parseTaskProgress(changeRoot);
    const progress = rawProgress ?? { total: 0, complete: 0, remaining: 0 };
    const taskList = parseTaskList(changeRoot);
    const batchPlan = deriveBatchPlan(taskList);

    // 必需集：applyRequires 的必需依赖闭包（可选依赖 `design?` 不计入），tasks 自身单独处理
    const requiredIds = requiredClosure(status.applyRequires).filter((id) => id !== 'tasks');
    const missingDeps = requiredIds.filter((id) => !isSatisfied(id));
    if (missingDeps.length === 0 && !isSatisfied('tasks')) {
        missingDeps.push('tasks');
    }

    let state: 'blocked' | 'ready' | 'all_done';
    let text: string;
    if (conflict) {
        state = 'blocked';
        text = '检测到 skip_specs 声明与 specs/ 下文件共存。请先解决冲突（删除 specs/ 下文件 或 移除 skip_specs 声明）后再进入实现。';
    } else if (batchPlan !== undefined && !batchPlan.valid) {
        state = 'blocked';
        text = `任务计划无效：${batchPlan.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join('；') || '存在无法调度的任务'}。请先修正 tasks.md 的依赖后再进入实现。`;
    } else if (missingDeps.length > 0) {
        state = 'blocked';
        text = `依赖未满足：${missingDeps.join('、')}。请先完成对应 artifact（使用 iagent spec instructions <artifact-id> --change ${changeName}）再进入实现。`;
    } else if (progress.remaining > 0) {
        state = 'ready';
        text = '按 tasks.md 逐项实现，规格行为完整实现后将对应 checkbox 更新为 [x]。';
    } else if (progress.total > 0) {
        state = 'all_done';
        text = `所有任务已完成，准备归档（iagent spec archive ${changeName} --yes）。`;
    } else {
        state = 'ready';
        text = `tasks.md 无可识别任务。请先按 iagent spec instructions tasks --change ${changeName} 补充任务清单。`;
    }

    return {
        changeName,
        changeRoot,
        contextFiles,
        progress,
        taskList,
        batchPlan,
        instruction: {
            state,
            text,
            missingDeps: missingDeps.length > 0 ? missingDeps : undefined,
        },
        artifacts: status.artifacts,
        applyRequires: status.applyRequires,
        isPlanningComplete: status.isPlanningComplete,
        planningHome: status.planningHome,
        artifactPaths,
    };
}

/** apply 阶段精简视图：不内联整份任务正文与制品状态，执行时按 unit.line 读取任务片段。 */
export interface ApplyInstructionsBrief {
    changeName: string;
    changeRoot: string;
    progress: ApplyInstructionsResult['progress'];
    batchPlan?: BatchPlan;
    instruction: ApplyInstruction;
}

/** 获取 apply 阶段精简上下文（配合 `--brief` 与 tasks.md 按行读取）。 */
export function getApplyBriefInstructions(projectRoot: string, changeName: string): ApplyInstructionsBrief {
    const result = getApplyInstructions(projectRoot, changeName);
    return {
        changeName: result.changeName,
        changeRoot: result.changeRoot,
        progress: result.progress,
        batchPlan: result.batchPlan,
        instruction: result.instruction,
    };
}

/** 解析 tasks.md 为 apply 阶段任务列表；历史 tasks.json 仅保留读取兼容。 */
function parseTaskList(changeRoot: string): TaskListItem[] {
    const tasksFile = path.join(changeRoot, 'tasks.md');
    if (fs.existsSync(tasksFile)) {
        const parsed = parseTasks(tasksFile);
        return parsed.tasks.map((task) => ({
            text: task.rawLine,
            checked: task.checked,
            indent: task.indent,
            line: task.line,
            id: task.id,
            kind: normalizeKind(task.kind),
            testLevel: normalizeTestLevel(task.testLevel),
            priority: normalizePriority(task.priority),
            specRefs: task.specRefs,
            scenarioRefs: task.scenarioRefs,
            dependencies: task.dependencies,
            files: task.files,
            outputs: task.outputs,
            group: task.group ?? null,
            nodeRefs: task.nodeRefs ?? (task.nodeRef !== undefined ? [task.nodeRef] : []),
        }));
    }
    const legacyFile = path.join(changeRoot, 'tasks.json');
    if (!fs.existsSync(legacyFile)) return [];
    try {
        const tasks = JSON.parse(fs.readFileSync(legacyFile, 'utf8')) as { tasks?: Array<{ id?: string; label?: string; description?: string; status?: string }> };
        if (!Array.isArray(tasks.tasks)) return [];
        return tasks.tasks.map((task) => ({
            text: `- [${task.status === 'done' ? 'x' : ' '}] [${task.label ?? ''}] ${task.id ?? ''} ${task.description ?? ''}`,
            checked: task.status === 'done',
            indent: 0,
            line: 1,
            id: task.id ?? null,
            kind: normalizeKind(task.label),
            testLevel: null,
            priority: null,
            specRefs: [],
            scenarioRefs: [],
            dependencies: [],
            files: [],
            outputs: [],
            group: null,
            nodeRefs: [],
        }));
    } catch {
        return [];
    }
}

/** 归一化任务类型标签（无法识别时为 null） */
function normalizeKind(kind: string | undefined): TaskListItem['kind'] {
    return kind === '代码' || kind === '测试' || kind === 'DB脚本' || kind === '使用说明' ? kind : null;
}

/** 归一化测试层级（非 `单元`/`功能` 时为 null） */
function normalizeTestLevel(level: string | undefined): TaskListItem['testLevel'] {
    return level === '单元' || level === '功能' ? level : null;
}

/** 归一化优先级（仅 `P0`/`P1`/`P2` 有效） */
function normalizePriority(priority: string | undefined): TaskListItem['priority'] {
    return priority === 'P0' || priority === 'P1' || priority === 'P2' ? priority : null;
}


