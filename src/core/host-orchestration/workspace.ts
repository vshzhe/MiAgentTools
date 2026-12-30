/** 流程级临时工作区路径（与回执存储、旧模块分离的纯路径工具） */

import * as path from 'node:path';

/** 流程级临时工作区目录名前缀（`pipeline-<change-name>`） */
export const PIPELINE_WORKSPACE_PREFIX = 'pipeline-';

/** 流程级临时工作区根目录（已被 `.gitignore` 排除，不进提交面） */
export const PIPELINE_WORKSPACE_ROOT = '.openspec-tmp';

/**
 * 流程级临时工作区路径（`<root>/pipeline-<change-name>`）。
 *
 * 工作区是流程级（不是阶段级）：handoff 包、阶段回执与证据文件都落在其下。
 */
export function pipelineWorkspacePath(changeName: string): string {
    return path.join(PIPELINE_WORKSPACE_ROOT, `${PIPELINE_WORKSPACE_PREFIX}${changeName}`);
}
