/**
 * `iagent doctor` 只读体检内核（诊断与修复彻底分离）。
 *
 * 原则（对齐 OpenSpec 2.3.0 的 relationship-health）：
 *   - **Nothing here clones, syncs, or repairs** —— 每条发现只报不修；
 *   - 每条发现带 snake_case `code` 与一句话可粘贴 `fix`；
 *   - `severity`：error（必须处理）/ warning（建议处理）/ info（信息）。
 *
 * 检查面：
 *   config      .iagent/config.yaml 存在性与规则文件缺失
 *   changes     openspec/changes 下变更的制品完整性（经 status 单一源）
 *   skills      项目技能声明与实际文件（iagent projects skills 单一源）
 *   orphans     已装但不在生效 workflow 集的产物（reconcile 单一源）
 *   git         Git 可用性与仓库状态（git-capability 单一源，无则判但我）。
 *   lessons     教训库健康度（无证据 / 待合并 / 悬空取代 / 超大 topic，见 lessons.ts）
 *   docs        项目知识文档的机械事实漂移（docs-drift 单一源）
 *   deps        外部 CLI 依赖（codegraph）
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readProjectConfig } from './project-config.js';
import { resolveWorkflows } from './profiles.js';
import { getChangeStatus } from './spec/status.js';
import { collectProjectSkills } from './project-skills.js';
import { scanReconcileOrphans } from './reconcile.js';
import { detectGit } from './git-capability.js';
import { verifyLessons } from './lessons.js';
import { collectDocsFacts, extractDocsClaims, findDocsDrift } from './docs-drift.js';
import {
    CODEGRAPH_DIR_NAME,
    evaluateCodegraphLock,
    readCodegraphSnapshot,
    type CodegraphSnapshot,
} from './codegraph-state.js';

/** 体检严重级别 */
export type DoctorSeverity = 'error' | 'warning' | 'info';

/** 单条体检发现 */
export interface DoctorFinding {
    /** 检查面：config / changes / skills / orphans / git / lessons / deps */
    area: string;
    severity: DoctorSeverity;
    /** snake_case 诊断码 */
    code: string;
    message: string;
    /** 一句话可粘贴修复命令（只报不修） */
    fix?: string;
    /** 相关路径（项目相对 posix） */
    path?: string;
}

/** 体检报告 */
export interface DoctorReport {
    projectRoot: string;
    findings: DoctorFinding[];
    /** 按严重级别统计 */
    summary: { error: number; warning: number; info: number; ok: number };
    /** 无 error（warning 不阻断） */
    ok: boolean;
}

/** 体检选项（测试注入外部探针） */
export interface DoctorOptions {
    /** Git 检测（默认走 git-capability 的真实 CLI 检测） */
    detectGit?: () => { installed: boolean; version?: string };
    /** 外部 CLI 可用性探针（默认不探测；提供 false 表示不可用） */
    checkCli?: (command: string) => boolean;
    /** CodeGraph 锁快照（默认按项目根真实采集；测试注入固定快照，避免依赖本机进程） */
    codegraphSnapshot?: CodegraphSnapshot;
    /** CodeGraph 存活探测（默认 `process.kill(pid, 0)` 语义；测试注入固定结论） */
    codegraphIsProcessAlive?: (pid: number) => boolean;
    /**
     * CLI 顶层命令数（docs 漂移检查用）。
     *
     * **必填于 docs 检查生效时**：`src/core/` 不得依赖 `src/cli/` / `src/commands/`，
     * 而命令清单的权威来源在命令层，故由调用方（`buildDoctorCommand`）注入。
     * 缺省时 docs 检查跳过并记 info —— MUST NOT 猜测命令数。
     */
    commandCount?: number;
}

function toPosix(target: string): string {
    return target.replaceAll('\\', '/');
}

/**
 * CodeGraph 锁健康（只读，只报不修）。
 *
 * 复用 `src/core/codegraph-state.ts` 的快照与判定，MUST NOT 另立第二份判定。
 * 全部结果为 warning / info —— 锁残留不阻断体检放行（`DoctorReport.ok` 语义不变）。
 */
function addCodegraphLockFindings(
    projectRoot: string,
    options: DoctorOptions,
    add: (finding: DoctorFinding) => void,
): void {
    const cgDir = path.join(projectRoot, CODEGRAPH_DIR_NAME);
    let snapshot: CodegraphSnapshot;
    try {
        snapshot = options.codegraphSnapshot ?? readCodegraphSnapshot(projectRoot);
    } catch (error) {
        add({
            area: 'deps',
            severity: 'info',
            code: 'codegraph-lock-unreadable',
            message: `CodeGraph 锁快照读取失败（已跳过）：${error instanceof Error ? error.message : String(error)}`,
            path: '.codegraph',
        });
        return;
    }
    if (!snapshot.dirExists) {
        return;
    }

    const verdict = evaluateCodegraphLock(snapshot, {
        isProcessAlive: options.codegraphIsProcessAlive,
    });
    const { triad, artifacts } = verdict.evidence;

    if (verdict.lockState === 'stale-recoverable') {
        add({
            area: 'deps',
            severity: 'warning',
            code: 'codegraph-stale-write-lock',
            message:
                'CodeGraph 索引写锁残留：codegraph.lock 的持有进程已退出且无存活写者'
                + '（索引读写可能被阻塞）',
            fix: 'codegraph unlock',
            path: toPosix(path.join(cgDir, 'codegraph.lock')),
        });
    }

    if (verdict.lockState === 'stale-suspect') {
        const reason = triad.reason;
        const detail = reason === 'log-pid-missing'
            ? 'writer.pid 的 PID 在 daemon.log 中无记录（疑似 PID 复用或历史残留）'
            : reason === 'timestamp-skew'
                ? 'writer.pid 的 startedAt 与 daemon.log 时间戳不一致（疑似历史残留）'
                : reason === 'pid-dead'
                    ? 'writer.pid 的持有进程已退出（等待 CodeGraph 下次 acquire 自愈）'
                    : reason === 'not-ready'
                        ? 'writer.pid 的写者尚未就绪（ready:false，按启动期半写者只读处理）'
                        : 'writer.pid 不可解析（按不可判定处理，不删除）';
        add({
            area: 'deps',
            severity: 'warning',
            code: 'codegraph-lock-stale-suspect',
            message: `CodeGraph 写者归属存疑：${detail}`,
            fix: 'iagent doctor --json（查看 evidence 后按需处理）',
            path: toPosix(path.join(cgDir, 'writer.pid')),
        });
    }

    if (verdict.lockState === 'stale-cleanable') {
        add({
            area: 'deps',
            severity: 'warning',
            code: 'codegraph-stale-lock-artifacts',
            message:
                'CodeGraph 历史锁产物残留：存在 PID 已退出的锁产物且无存活写者'
                + '（后续读取 / 同步可能被阻塞）',
            fix: 'iagent codegraph cleanup',
            path: '.codegraph',
        });
    }

    if (verdict.lockState === 'rebuild-in-progress') {
        add({
            area: 'deps',
            severity: 'info',
            code: 'codegraph-rebuild-in-progress',
            message: 'CodeGraph 索引重建进行中（rebuild.pid 的持有进程存活）：等待其结束后重试查询',
            path: toPosix(path.join(cgDir, 'rebuild.pid')),
        });
    }

    if (snapshot.daemon.state === 'unparsable' || artifacts.daemon === 'unparsable') {
        add({
            area: 'deps',
            severity: 'info',
            code: 'codegraph-daemon-pid-unparsable',
            message: 'CodeGraph daemon.pid 不可解析：按不可判定处理，建议确认无活跃 daemon 后再清理',
            path: toPosix(path.join(cgDir, 'daemon.pid')),
        });
    }
}

/** 相对项目根的 posix 路径（越界时保留原样） */
function rel(projectRoot: string, target: string): string {
    const relative = path.relative(projectRoot, target);
    return toPosix(relative.startsWith('..') ? target : relative);
}

/** 列出活跃变更名（排除 archive/） */
function listActiveChanges(projectRoot: string): string[] {
    const changesDir = path.join(projectRoot, 'openspec', 'changes');
    if (!fs.existsSync(changesDir)) return [];
    return fs
        .readdirSync(changesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name !== 'archive' && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort();
}

/**
 * 执行只读体检。
 *
 * @param projectRoot - 项目根目录
 * @param options - 注入探针（测试用）
 */
export function runDoctor(projectRoot: string, options: DoctorOptions = {}): DoctorReport {
    const findings: DoctorFinding[] = [];
    const add = (finding: DoctorFinding): void => {
        findings.push(finding);
    };

    // —— config ——
    const config = readProjectConfig(projectRoot);
    if (config === null) {
        add({
            area: 'config',
            severity: 'warning',
            code: 'no-project-config',
            message: '未找到 .iagent/config.yaml：技能将按默认规则集运行（规则三层加载的 always/phase 层退化为缺省）',
            fix: 'iagent init',
            path: '.iagent/config.yaml',
        });
    } else {
        for (const missing of config.missingRuleFiles ?? []) {
            add({
                area: 'config',
                severity: 'warning',
                code: 'missing-rule-file',
                message: `config.yaml 声明的规则文件不存在：${missing}（该类型规则层将为空）`,
                fix: 'iagent init',
                path: toPosix(missing),
            });
        }
    }

    // —— changes（制品完整性）——
    const changesRoot = path.join(projectRoot, 'openspec', 'changes');
    if (!fs.existsSync(changesRoot)) {
        add({
            area: 'changes',
            severity: 'info',
            code: 'no-openspec-root',
            message: '未找到 openspec/changes：规格驱动工作流尚未初始化',
            fix: 'iagent spec new <name>',
            path: 'openspec/changes',
        });
    } else {
        for (const changeName of listActiveChanges(projectRoot)) {
            const warnings: string[] = [];
            const status = getChangeStatus(projectRoot, changeName, warnings);
            for (const artifact of status.artifacts) {
                if (artifact.status === 'invalid') {
                    add({
                        area: 'changes',
                        severity: 'error',
                        code: 'invalid-artifact',
                        message: `变更 ${changeName} 的制品 ${artifact.id} 结构非法（${(artifact.diagnostics ?? []).length} 条诊断）`,
                        fix: `iagent spec validate --change ${changeName} --artifact ${artifact.id} --json`,
                        path: rel(projectRoot, status.changeRoot),
                    });
                }
            }
            for (const warning of warnings) {
                add({
                    area: 'changes',
                    severity: 'warning',
                    code: 'artifact-warning',
                    message: `变更 ${changeName}：${warning}`,
                    fix: `iagent spec validate --change ${changeName} --json`,
                    path: rel(projectRoot, status.changeRoot),
                });
            }
        }
    }

    // —— skills（项目技能声明与实际文件）——
    // 无论 config 是否声明技能都枚举一次：反向漂移（有文件但无声明）同样需要报告，
    // 因此不能把整段置于 `config.skills.length > 0` 的守卫内。
    const skills = collectProjectSkills(projectRoot);
    for (const group of skills.groups) {
        for (const entry of group.entries) {
            if (!entry.exists) {
                add({
                    area: 'skills',
                    severity: 'warning',
                    code: 'missing-project-skill',
                    message: `config.yaml 声明的项目技能 ${entry.name} 文件缺失（该技能不会被加载）`,
                    fix: 'iagent skills --json',
                    path: entry.path === null ? undefined : toPosix(entry.path),
                });
                continue;
            }
            const issues: string[] = [];
            for (const issue of entry.validation?.missingSections ?? []) {
                issues.push(`缺少章节 ${issue}`);
            }
            for (const issue of entry.validation?.emptySections ?? []) {
                issues.push(`空章节 ${issue}`);
            }
            for (const issue of entry.validation?.placeholders ?? []) {
                issues.push(`占位符 ${issue}`);
            }
            if (entry.validation?.nameMismatch === true) {
                issues.push('frontmatter name 与文件名主干不一致');
            }
            for (const issue of issues) {
                add({
                    area: 'skills',
                    severity: 'warning',
                    code: 'skill-incomplete',
                    message: `项目技能 ${entry.name} 不完整：${issue}`,
                    fix: 'iagent skills --json',
                    path: entry.path === null ? undefined : toPosix(entry.path),
                });
            }
        }
    }
    // —— 反向漂移（有文件但未声明）——
    // 与「声明→文件」方向分属两个处置动作（前者可 prune，后者只报告），
    // 故不合并为同一条 finding。判定复用 declarationAudit 单一实现。
    const audit = skills.declarationAudit;
    if (audit !== undefined) {
        for (const item of audit.undeclared) {
            add({
                area: 'skills',
                severity: 'warning',
                code: 'skill-declaration-drift',
                message: `技能文件 ${item.path} 未被 skills: 段声明（仅报告，不自动登记）`,
                fix: 'iagent skills --json',
                path: item.path,
            });
        }
    }

    // —— orphans（已装但不在生效集）——
    // 判据与 init / update 同源：生效 workflow 集（含依赖注入补全），而不是工具 id。
    // 工具 id（claude / pi / opencode）与 workflow id 分属两个命名空间，混用会把
    // 全部已装产物判为孤儿（D1）。config 缺失时回退默认集，MUST NOT 回退空集（D2）。
    try {
        const effective = resolveWorkflows(config?.workflows).workflows;
        const orphans = scanReconcileOrphans(projectRoot, effective);
        const total = orphans.skills.length + orphans.commands.length + orphans.agents.length;
        if (total > 0) {
            const sample = [...orphans.skills, ...orphans.commands, ...orphans.agents].slice(0, 3).map(toPosix);
            add({
                area: 'orphans',
                severity: 'info',
                code: 'orphan-artifacts',
                message: `发现 ${total} 个已安装但不在生效 workflow 集的产物（如 ${sample.join(', ')}）`,
                fix: 'iagent update',
            });
        }
    } catch {
        // reconcile 是只读提示，失败不阻断体检
    }

    // —— git ——
    const detect = options.detectGit ?? (() => detectGit());
    let git: { installed: boolean; version?: string };
    try {
        git = detect();
    } catch {
        git = { installed: false };
    }
    if (!git.installed) {
        add({
            area: 'git',
            severity: 'info',
            code: 'git-not-installed',
            message: '未检测到 Git CLI：分支隔离与归档自动提交将降级为 branchMode=none（实现与归档照常）',
            fix: 'iagent git status --json',
        });
    } else if (!fs.existsSync(path.join(projectRoot, '.git'))) {
        add({
            area: 'git',
            severity: 'warning',
            code: 'not-a-git-repo',
            message: '当前目录不是 Git 仓库：分支隔离不可用（branchMode=none）',
            fix: 'iagent git init',
        });
    } else {
        add({
            area: 'git',
            severity: 'info',
            code: 'git-ready',
            message: `Git 可用${git.version !== undefined ? `（${git.version}）` : ''}，仓库已初始化`,
        });
    }

    // —— lessons（教训库健康度，只报不修）——
    // 与 `iagent doctor` 既有发现项并列：全部为 warning / info 级，MUST NOT 改变 ok 语义。
    try {
        const lessonHealth = verifyLessons(projectRoot);
        for (const diagnostic of lessonHealth.diagnostics) {
            add({
                area: 'lessons',
                severity: diagnostic.severity,
                code: diagnostic.code,
                message: diagnostic.message,
                fix: 'iagent lessons verify --json',
                path: diagnostic.filePath,
            });
        }
        if (lessonHealth.total > 0) {
            add({
                area: 'lessons',
                severity: 'info',
                code: 'lessons-summary',
                message:
                    `教训库：${lessonHealth.topics.length} 个 topic / ${lessonHealth.total} 条` +
                    `（活跃 ${lessonHealth.summary.active} / 待合并 ${lessonHealth.summary.pendingMerge} / ` +
                    `已取代 ${lessonHealth.summary.superseded} / 无证据 ${lessonHealth.summary.withoutEvidence}）`,
            });
        }
    } catch (error) {
        // 教训库是旁路能力：读取异常不阻断体检
        add({
            area: 'lessons',
            severity: 'info',
            code: 'lessons-unreadable',
            message: `教训库读取失败（已跳过）：${error instanceof Error ? error.message : String(error)}`,
            fix: 'iagent lessons verify --json',
        });
    }

    // —— docs（项目知识文档的机械事实漂移，只报不修）——
    // 与归档的 docs 对账（spec-archive Step 4.9）共用同一组机械项定义，
    // 但本处**只读**：MUST NOT 修改任何文档。
    // 命令数须由调用方注入（core 不得依赖 cli / commands 层）；缺失则跳过。
    if (options.commandCount === undefined) {
        add({
            area: 'docs',
            severity: 'info',
            code: 'docs-check-skipped',
            message: '未提供命令数，跳过 docs 机械事实检查（命令清单权威来源在命令层）',
        });
    } else {
        try {
            const facts = collectDocsFacts(projectRoot, { commandCount: options.commandCount });
            const claims = extractDocsClaims(projectRoot);
            if (claims.length === 0) {
                add({
                    area: 'docs',
                    severity: 'info',
                    code: 'no-docs-claims',
                    message: '未在 docs/project 与 AGENTS.md 中找到可核对的机械事实声明（项目可能未运行过 project-init）',
                });
            }
            for (const item of findDocsDrift(claims, facts)) {
                add({
                    area: 'docs',
                    severity: 'warning',
                    code: 'docs-fact-drift',
                    message:
                        `文档声明的${item.label}为 ${item.value}，实测为 ${item.actual}` +
                        `（原文：${item.snippet}）`,
                    fix: 'iagent spec archive（归档收尾会做 docs 对账）',
                    path: item.path,
                });
            }
        } catch (error) {
            // docs 检查是旁路能力：失败不阻断体检
            add({
                area: 'docs',
                severity: 'info',
                code: 'docs-unreadable',
                message: `docs 机械事实检查失败（已跳过）：${error instanceof Error ? error.message : String(error)}`,
            });
        }
    }

    // —— deps ——
    const checkCli = options.checkCli;    if (checkCli !== undefined && !checkCli('codegraph')) {
        add({
            area: 'deps',
            severity: 'warning',
            code: 'codegraph-unavailable',
            message: '未检测到 codegraph CLI/MCP：技能将回退到 Glob/Grep 检索（精度下降）',
            fix: 'iagent init',
        });
    }

    // —— CodeGraph 锁健康（只读；复用 codegraph-state 单一源）——
    addCodegraphLockFindings(projectRoot, options, add);

    const summary = { error: 0, warning: 0, info: 0, ok: 0 };
    for (const finding of findings) {
        summary[finding.severity] += 1;
    }
    summary.ok = findings.length === 0 ? 1 : 0;

    findings.sort((left, right) => {
        const order: Record<DoctorSeverity, number> = { error: 0, warning: 1, info: 2 };
        return order[left.severity] - order[right.severity] || left.area.localeCompare(right.area);
    });

    return {
        projectRoot,
        findings,
        summary,
        ok: summary.error === 0,
    };
}

/** 渲染 doctor 文本报告 */
export function renderDoctorText(report: DoctorReport): string {
    if (report.findings.length === 0) {
        return '✓ 体检通过：未发现问题。';
    }
    const marker: Record<DoctorSeverity, string> = { error: '✗', warning: '⚠', info: '·' };
    const lines = report.findings.map((finding) => {
        const location = finding.path !== undefined ? `（${finding.path}）` : '';
        const fix = finding.fix !== undefined ? `\n    修复：${finding.fix}` : '';
        return `${marker[finding.severity]} [${finding.area}/${finding.code}] ${finding.message}${location}${fix}`;
    });
    lines.push(
        `\n合计：${report.summary.error} error / ${report.summary.warning} warning / ${report.summary.info} info`,
    );
    if (!report.ok) {
        lines.push('体检未通过：存在 error。doctor 只报不修，请按上述修复提示处理。');
    }
    return lines.join('\n');
}
