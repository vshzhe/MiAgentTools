/**
 * iagent completion 命令。
 *
 * 安装/卸载 shell 补全（bash + PowerShell）：
 *   bash        → ~/.iagent-completion.sh + .bashrc 标记块 source
 *   powershell  → profile 目录 IagentCompletion.ps1 + $PROFILE 标记块 dot-source
 *
 * 采用 OpenSpec 同款模式：
 *   - 补全脚本是静态生成的（命令面固定，无动态数据源）
 *   - rc/profile 中的配置用 START/END 标记块包裹，卸载时只删标记块
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    bashRcPath,
    powerShellProfileDir,
    powerShellRcPath,
    removeMarkerBlock,
    upsertMarkerBlock,
    type CompletionMarkers,
} from '../core/shell-completion.js';

/** 支持的 shell */
export type CompletionShell = 'bash' | 'powershell';

/** completion 命令选项 */
export interface CompletionOptions {
    /** 目标 shell（省略时全部） */
    shell?: string;
}

/** 标记块（rc/profile 中由 iagent 管理的区段） */
export const COMPLETION_MARKERS: CompletionMarkers = {
    start: '# IAGENT-COMPLETION:START',
    end: '# IAGENT-COMPLETION:END',
};

/**
 * 顶层命令定义（静态补全数据源）。
 * 新增 CLI 命令时同步更新此表。
 * subcommands 非空的命令为嵌套子命令组（补全第二级）。
 */
const IAGENT_COMMANDS: {
    name: string;
    description: string;
    flags: string[];
    subcommands?: string[];
    /** 三级子命令的参数补全（如 spec fingerprint 的 --change / --json） */
    subcommandFlags?: Record<string, string[]>;
}[] = [
    {
        name: 'init',
        description: '生成全部技能与指令到当前项目',
        flags: ['--tools', '--force', '--no-deps', '--no-scan', '--no-scan-ignore', '--no-migrate', '--onboarding'],
    },
    { name: 'list', description: '列出已安装技能', flags: ['--json'] },
    { name: 'knowledge', description: '枚举项目知识源（README / CLAUDE / AGENTS / docs/project / 项目技能）', flags: ['--json'] },
    { name: 'validate', description: '校验技能规范符合性', flags: ['--json'] },
    { name: 'update', description: '更新技能到最新版', flags: ['--tools', '--force', '--no-migrate'] },
    {
        name: 'generate',
        description: '按类型生成新技能骨架',
        flags: ['--type', '--name', '--desc', '--force'],
    },
    { name: 'show', description: '查看技能详情', flags: ['--json'] },
    { name: 'uninstall', description: '移除 iagent 技能与指令', flags: ['--purge-config', '--yes'] },
    { name: 'completion', description: '安装/卸载 shell 补全', flags: ['--shell'] },
    { name: 'config', description: '配置要安装的 workflow', flags: ['--set', '--show'] },
    {
        name: 'version',
        description: '按实现影响面判定并递增版本',
        flags: ['--from', '--level', '--json', '--dry-run', '--no-changelog', '--no-readme'],
        subcommands: ['bump'],
    },
    {
        name: 'spec',
        description: '规格驱动工作流（new/status/migrate/validate/conformance/instructions/archive/render/sidecar/fingerprint/sync/retire/run/workspace/context）',
        flags: [],
        subcommands: ['new', 'status', 'migrate', 'validate', 'conformance', 'instructions', 'archive', 'render', 'sidecar', 'fingerprint', 'sync', 'retire', 'run', 'workspace', 'context'],
        subcommandFlags: {
            sync: ['--change', '--dry-run', '--json'],
            retire: ['--change', '--dry-run', '--json'],
            fingerprint: ['--change', '--json'],
            conformance: ['--change', '--strict', '--rules-read', '--rules-skip', '--json'],
            validate: ['--change', '--partial', '--artifact', '--conformance', '--ready', '--json'],
            run: ['--workflow', '--change', '--profile', '--run', '--stage', '--gate', '--path', '--branch', '--json'],
            context: ['--change', '--phase', '--unit', '--max-chars', '--json'],
            workspace: ['--change', '--unit', '--root', '--json'],
        },
    },
    {
        name: 'rules',
        description: '枚举项目规则源（可按技能类型筛选）',
        flags: ['--json', '--type'],
    },
    {
        name: 'skills',
        description: '枚举项目技能并校验完整性（可按阶段/范围筛选）',
        flags: ['--json', '--phase', '--scope'],
    },
    {
        name: 'git',
        description: 'Git 环境与仓库状态查询、幂等初始化、分支与 worktree 操作',
        flags: ['--json', '--create', '--delete', '--base', '--into', '--branch', '--merge'],
        subcommands: ['status', 'init', 'branch', 'merge', 'worktree'],
    },
    {
        name: 'doctor',
        description: '项目只读体检（配置 / 变更制品 / 技能 / 孤立产物 / Git / 依赖，只报不修）',
        flags: ['--json'],
    },
    {
        name: 'codegraph',
        description: 'CodeGraph 锁状态查询与陈旧锁产物清理',
        flags: [],
        subcommands: ['status', 'cleanup'],
        subcommandFlags: {
            status: ['--json'],
            cleanup: ['--json', '--dry-run'],
        },
    },
    {
        name: 'lessons',
        description: '教训库：记录使用中发现的问题并在后续技能调用时加载',
        flags: [],
        subcommands: ['add', 'list', 'verify'],
        subcommandFlags: {
            add: ['--topic', '--title', '--symptom', '--root-cause', '--fix', '--evidence', '--applies', '--scope', '--status', '--found-in', '--change', '--json'],
            list: ['--type', '--scope', '--topic', '--include-inactive', '--json'],
            verify: ['--topic', '--json'],
        },
    },
];

/** 校验 shell 参数 */
/** 全部 iagent 顶层命令名（`doctor` 的 docs 漂移检查以此为准，MUST NOT 另立清单） */
export function listIagentCommandNames(): string[] {
    return IAGENT_COMMANDS.map((command) => command.name);
}

export function isCompletionShell(value: string): value is CompletionShell {
    return value === 'bash' || value === 'powershell';
}

/** 生成 bash 补全脚本（compgen + complete 模式） */
export function generateBashCompletion(): string {
    const commandList = IAGENT_COMMANDS.map((c) => c.name).join(' ');
    const caseBlocks = IAGENT_COMMANDS.map((cmd) => {
        const flags = cmd.flags.join(' ');
        // 三级参数补全（如 spec fingerprint）：优先于二级子命令名
        if (cmd.subcommandFlags !== undefined) {
            const subFlagCases = Object.entries(cmd.subcommandFlags)
                .map(
                    ([sub, subFlags]) => `          ${sub})
            COMPREPLY=($(compgen -W "${subFlags.join(' ')}" -- "$cur"))
            ;;`
                )
                .join('\n');
            return `    ${cmd.name})
      if [[ $COMP_CWORD -eq 3 ]]; then
        case "\${COMP_WORDS[2]}" in
${subFlagCases}
        esac
      elif [[ $cur == -* ]]; then
        COMPREPLY=($(compgen -W "${flags}" -- "$cur"))
      elif [[ $COMP_CWORD -eq 2 ]]; then
        COMPREPLY=($(compgen -W "${(cmd.subcommands ?? []).join(' ')}" -- "$cur"))
      fi
      ;;`;
        }
        // 嵌套子命令组：第二级补全子命令名；普通命令：仅 flags
        const tail =
            cmd.subcommands === undefined
                ? '      fi\n      ;;'
                : `      elif [[ $COMP_CWORD -eq 2 ]]; then
        COMPREPLY=($(compgen -W "${cmd.subcommands.join(' ')}" -- "$cur"))
      fi
      ;;`;
        return `    ${cmd.name})
      if [[ $cur == -* ]]; then
        COMPREPLY=($(compgen -W "${flags}" -- "$cur"))
${tail}`;
    }).join('\n');

    return `# Bash completion script for iagent CLI
# Auto-generated by iagent completion install - do not edit manually

_iagent_completion() {
  local cur
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  local cmd="\${COMP_WORDS[1]}"

  if [[ $COMP_CWORD -eq 1 ]]; then
    local commands="${commandList}"
    COMPREPLY=($(compgen -W "$commands" -- "$cur"))
    return 0
  fi

  case "$cmd" in
${caseBlocks}
  esac
  return 0
}

complete -F _iagent_completion iagent
`;
}

/** 生成 PowerShell 补全脚本（Register-ArgumentCompleter 模式） */
export function generatePowerShellCompletion(): string {
    const commandEntries = IAGENT_COMMANDS.map(
        (c) => `    [System.Management.Automation.CompletionResult]::new("${c.name}", "${c.name}", "ParameterValue", "${c.description}")`
    ).join('\n');

    const flagSwitchCases = IAGENT_COMMANDS.map((cmd) => {
        const flagList = cmd.flags.map((f) => `"${f}"`).join(', ');
        // 三级参数补全（如 spec fingerprint）：优先于二级子命令名
        const subFlagBlock =
            cmd.subcommandFlags === undefined
                ? ''
                : Object.entries(cmd.subcommandFlags)
                      .map(
                          ([sub, subFlags]) => `
            if ($commandCount -ge 3 -and $tokens[2] -eq '${sub}') {
                @(${subFlags.map((flag) => `'${flag}'`).join(', ')}) | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
                    [System.Management.Automation.CompletionResult]::new($_, $_, "ParameterName", "")
                }
                return
            }`
                      )
                      .join('');
        // 嵌套子命令组：第二级补全子命令名
        const subcommandBlock =
            cmd.subcommands === undefined
                ? ''
                : `            elseif ($commandCount -eq 2 -or ($commandCount -eq 3 -and $wordToComplete)) {
                @(${cmd.subcommands.map((s) => `'${s}'`).join(', ')}) | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
                    [System.Management.Automation.CompletionResult]::new($_, $_, "ParameterValue", "${cmd.description}")
                }
            }`;
        return `        '${cmd.name}' {${subFlagBlock}
            if ($wordToComplete -like '-*') {
                $flags = @(${flagList})
                $flags | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
                    [System.Management.Automation.CompletionResult]::new($_, $_, "ParameterName", "")
                }
                return
            }${subcommandBlock}
        }`;
    }).join('\n');

    return `# PowerShell completion script for iagent CLI
# Auto-generated by iagent completion install - do not edit manually

$iagentCompleter = {
    param($wordToComplete, $commandAst, $cursorPosition)

    $tokens = $commandAst.ToString() -split '\\s+'
    $commandCount = ($tokens | Measure-Object).Count

    # Top-level commands
    if ($commandCount -eq 1 -or ($commandCount -eq 2 -and $wordToComplete)) {
${commandEntries}
        return
    }

    $command = $tokens[1]
    switch ($command) {
${flagSwitchCases}
    }
}

Register-ArgumentCompleter -CommandName iagent -ScriptBlock $iagentCompleter
`;
}

/** 安装/卸载结果 */
export interface CompletionActionResult {
    shell: CompletionShell;
    /** 补全脚本路径 */
    scriptPath: string;
    /** rc/profile 路径 */
    rcPath: string;
    action: 'installed' | 'already-installed' | 'removed' | 'not-installed';
}

/** bash 安装路径：~/.iagent-completion.sh */
function bashScriptPath(): string {
    return path.join(os.homedir(), '.iagent-completion.sh');
}

/** PowerShell 脚本路径：profile 目录下 IagentCompletion.ps1 */
function powerShellScriptPath(): string {
    return path.join(powerShellProfileDir(os.homedir()), 'IagentCompletion.ps1');
}

/** 安装单个 shell 的补全 */
function installShell(shell: CompletionShell): CompletionActionResult {
    if (shell === 'bash') {
        const scriptPath = bashScriptPath();
        const rcPath = bashRcPath(os.homedir());
        const script = generateBashCompletion();
        const block = [
            COMPLETION_MARKERS.start,
            '# iAgent CLI 补全（由 iagent completion install 管理，勿手工编辑）',
            `if [ -f "${scriptPath.replaceAll('\\', '/')}" ]; then`,
            `    . "${scriptPath.replaceAll('\\', '/')}"`,
            'fi',
            COMPLETION_MARKERS.end,
        ].join('\n');

        fs.writeFileSync(scriptPath, script, 'utf8');
        const rcContent = fs.existsSync(rcPath) ? fs.readFileSync(rcPath, 'utf8') : '';
        if (rcContent.includes(COMPLETION_MARKERS.start)) {
            // 已有标记块：替换为最新（幂等升级）
            fs.writeFileSync(rcPath, upsertMarkerBlock(rcContent, block, COMPLETION_MARKERS), 'utf8');
            return { shell, scriptPath, rcPath, action: 'already-installed' };
        }
        fs.writeFileSync(rcPath, upsertMarkerBlock(rcContent, block, COMPLETION_MARKERS), 'utf8');
        return { shell, scriptPath, rcPath, action: 'installed' };
    }

    // powershell
    const scriptPath = powerShellScriptPath();
    const rcPath = powerShellRcPath(os.homedir());
    const script = generatePowerShellCompletion();
    const block = [
        COMPLETION_MARKERS.start,
        '# iAgent CLI 补全（由 iagent completion install 管理，勿手工编辑）',
        `if (Test-Path "${scriptPath.replaceAll('\\', '\\\\')}") {`,
        `    . "${scriptPath.replaceAll('\\', '\\\\')}"`,
        '}',
        COMPLETION_MARKERS.end,
    ].join('\n');

    fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
    fs.writeFileSync(scriptPath, script, 'utf8');
    const profileContent = fs.existsSync(rcPath) ? fs.readFileSync(rcPath, 'utf8') : '';
    if (profileContent.includes(COMPLETION_MARKERS.start)) {
        fs.writeFileSync(rcPath, upsertMarkerBlock(profileContent, block, COMPLETION_MARKERS), 'utf8');
        return { shell, scriptPath, rcPath, action: 'already-installed' };
    }
    fs.writeFileSync(rcPath, upsertMarkerBlock(profileContent, block, COMPLETION_MARKERS), 'utf8');
    return { shell, scriptPath, rcPath, action: 'installed' };
}

/** 卸载单个 shell 的补全（只删标记块与脚本文件，不动其他配置） */
function uninstallShell(shell: CompletionShell): CompletionActionResult {
    if (shell === 'bash') {
        const scriptPath = bashScriptPath();
        const rcPath = bashRcPath(os.homedir());
        if (fs.existsSync(rcPath)) {
            const rcContent = fs.readFileSync(rcPath, 'utf8');
            if (rcContent.includes(COMPLETION_MARKERS.start)) {
                fs.writeFileSync(rcPath, removeMarkerBlock(rcContent, COMPLETION_MARKERS), 'utf8');
            }
        }
        if (fs.existsSync(scriptPath)) {
            fs.rmSync(scriptPath);
        }
        return { shell, scriptPath, rcPath, action: 'removed' };
    }

    const scriptPath = powerShellScriptPath();
    const rcPath = powerShellRcPath(os.homedir());
    if (fs.existsSync(rcPath)) {
        const profileContent = fs.readFileSync(rcPath, 'utf8');
        if (profileContent.includes(COMPLETION_MARKERS.start)) {
            fs.writeFileSync(rcPath, removeMarkerBlock(profileContent, COMPLETION_MARKERS), 'utf8');
        }
    }
    if (fs.existsSync(scriptPath)) {
        fs.rmSync(scriptPath);
    }
    return { shell, scriptPath, rcPath, action: 'removed' };
}

/**
 * 执行 install / uninstall。
 *
 * @param action - install 或 uninstall
 * @param options - 命令选项
 */
export function runCompletion(action: 'install' | 'uninstall', options: CompletionOptions): CompletionActionResult[] {
    const shells: CompletionShell[] = options.shell && isCompletionShell(options.shell)
        ? [options.shell]
        : ['bash', 'powershell'];
    if (options.shell && !isCompletionShell(options.shell)) {
        throw new Error(`未知的 shell：${options.shell}（可选：bash, powershell）`);
    }
    return shells.map((shell) =>
        action === 'install' ? installShell(shell) : uninstallShell(shell)
    );
}

/** 输出结果文本 */
export function renderCompletionOutput(results: CompletionActionResult[], action: 'install' | 'uninstall'): string {
    const lines: string[] = [];
    for (const r of results) {
        if (action === 'install') {
            const state = r.action === 'already-installed' ? '已安装，已刷新' : '安装完成';
            lines.push(`[${r.shell}] ${state}`);
            lines.push(`  补全脚本：${r.scriptPath}`);
            lines.push(`  生效配置：${r.rcPath}`);
            lines.push(r.shell === 'bash' ? '  新开终端或 source ~/.bashrc 后生效' : '  新开 PowerShell 窗口后生效');
        } else {
            lines.push(`[${r.shell}] 已卸载（清理 ${r.rcPath} 中的标记块）`);
        }
    }
    return lines.join('\n');
}
