/**
 * iagent doctor：项目只读体检（诊断与修复彻底分离，只报不修）。
 *
 * 输出契约见 docs/agent-contract.md：`--json` 恰好一份 JSON；error 存在时 exit 1。
 */

import { Command } from 'commander';
import { runDoctor, renderDoctorText, type DoctorReport } from '../core/doctor.js';

/** 构造 doctor 命令 */
export function buildDoctorCommand(): Command {
    const command = new Command('doctor');

    command
        .description('项目只读体检：配置 / 变更制品 / 项目技能 / 孤立产物 / Git / 依赖（只报不修）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { json?: boolean }) => {
            const report = runDoctor(process.cwd());
            if (options.json === true) {
                console.log(JSON.stringify(report, null, 2));
            } else {
                console.log(renderDoctorText(report));
            }
            if (!report.ok) {
                process.exitCode = 1;
            }
        });

    return command;
}

/** 直接调用（供测试与库调用） */
export function runDoctorCommand(projectRoot: string): DoctorReport {
    return runDoctor(projectRoot);
}
