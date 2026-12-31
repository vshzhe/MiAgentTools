/**
 * worktree 分支隔离协议：全流程（apply / archive / debug / update / propose / workflow / auto-workflow / explore）
 * 的模板正文一致性断言。
 */

import { describe, it, expect } from 'vitest';
import { getSkillTemplates } from '../src/core/templates/registry.js';
import { BRANCH_STATE_SECTION } from '../src/core/templates/branch-isolation.js';
import { GATE_WHITELIST, GATE_WHITELIST_ANCHORS } from '../src/core/host-orchestration/protocol.js';
import { GATE_SKIP_IDS } from '../src/core/host-orchestration/delegation-contract.js';

function skillOf(name: string) {
    const found = getSkillTemplates().find(({ template }) => template.name === name);
    if (found === undefined) throw new Error(`缺少模板：${name}`);
    return found.template;
}

/** 主文件 + references 合并文本（分支协议正文可能下沉 references） */
function fullText(name: string): string {
    const template = skillOf(name);
    return [template.instructions, ...(template.references ?? []).map((ref) => ref.content)].join('\n');
}

const APPLY = 'iagent_spec_apply';
const ARCHIVE = 'iagent_spec_archive';
const DEBUG = 'iagent_debug';
const UPDATE = 'iagent_spec_update';
const PROPOSE = 'iagent_spec_propose';
const EXPLORE = 'iagent_spec_explore';
const WORKFLOW = 'iagent_workflow';
const AUTO_WORKFLOW = 'iagent_auto_workflow';

describe('分支状态载体', () => {
    it('Scenario: 首个创建者写入完整状态（五字段含 worktreePath）', () => {
        const text = fullText(APPLY);
        expect(text).toContain(BRANCH_STATE_SECTION);
        for (const field of ['branch', 'baseBranch', 'worktreePath', 'branchMode', 'createdAt']) {
            expect(text, `apply 缺字段 ${field}`).toContain(field);
        }
        expect(text).toContain('worktree');
    });

    it('Scenario: 节缺失或旧值视为不分枝（archive / debug / update 均读同一段）', () => {
        for (const name of [ARCHIVE, DEBUG, UPDATE]) {
            const text = fullText(name);
            expect(text, `${name} 未读取分支状态段`).toContain(BRANCH_STATE_SECTION);
            expect(text, `${name} 缺缺失处置`).toMatch(/段缺失|缺失或|跳过并记日志|跳过合并与移除/);
        }
        expect(fullText(APPLY)).toContain('work-branch');
        expect(fullText(ARCHIVE)).toContain('旧 `work-branch`');
    });
});

describe('apply worktree 准入（主工作区脏不阻断）', () => {
    it('Scenario: 主工作区干净创建 worktree（幂等 CLI 调用）', () => {
        const text = fullText(APPLY);
        expect(text).toContain('iagent git worktree --create');
        expect(text).toContain('iagent/<change-name>');
        expect(text).toContain('worktreePath');
    });

    it('Scenario: 主工作区脏仍正常创建（不阻断、不要求 stash）', () => {
        const text = fullText(APPLY);
        expect(text).toContain('主工作区存在未提交改动 MUST NOT 阻断');
        expect(text).toContain('MUST NOT 自动 `git stash`');
        expect(text).toContain('MUST NOT 在主工作区 `git checkout` 切换分支');
    });

    it('Scenario: 无 Git 降级（branchMode=none + WARN，不阻断）', () => {
        const text = fullText(APPLY);
        expect(text).toContain('branchMode=none');
        expect(text).toMatch(/WARN/);
    });

    it('Scenario: 创建失败必须展示 code / reason / hint（不静默降级）', () => {
        const text = fullText(APPLY);
        expect(text).toContain('`code` / `reason` / `hint`');
        expect(text).toContain('MUST NOT 只写 `branchMode=none` 而不输出原因');
        expect(text).toContain('worktreeAbsolutePath');
    });
});

describe('apply 分支模式下的实现期提交', () => {
    it('Scenario: worktree 模式精确提交（尾行 提案 / 禁 git add -A）', () => {
        const text = fullText(APPLY);
        expect(text).toContain('精确提交到 worktree 内工作分支');
        expect(text).toContain('提案: <change-name>');
        expect(text).toContain('MUST NOT 使用 `git add -A`');
        expect(text).toContain('cwd=`worktreePath`');
    });

    it('Scenario: 非 worktree 模式保持只暂存', () => {
        const text = fullText(APPLY);
        expect(text).toContain('只暂存不提交');
        expect(text).toContain('branchMode=none');
    });

    it('Scenario: 提交失败不阻断', () => {
        expect(fullText(APPLY)).toMatch(/失败记 WARN 不阻断|WARN 不阻断/);
    });

    it('MUST NOT 表述为归档自动提交（实现期提交与归档窄通道区分）', () => {
        expect(fullText(APPLY)).toContain('MUST NOT 表述为归档自动提交');
    });
});

describe('归档合并与移除', () => {
    it('Scenario: 归档默认自动合并并移除 worktree', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain('默认自动合并');
        expect(text).toContain('iagent git worktree --merge');
        expect(text).toContain('iagent git worktree --remove');
        expect(text).toMatch(/移除 worktree|worktree 移除/);
        expect(text).toContain('推送确认门照常');
    });

    it('Scenario: 用户指令优先', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain('用户显式指令优先');
        expect(text).toContain('保留 worktree 与分支');
        expect(text).toContain('指定目标分支');
    });

    it('Scenario: 合并不再设合并门（门白名单不扩张）', () => {
        const text = fullText(ARCHIVE);
        expect(text).not.toContain('合并门归 `destructive-change`');
        expect(GATE_WHITELIST_ANCHORS).not.toContain('merge-confirmation');
        expect(GATE_SKIP_IDS as readonly string[]).not.toContain('merge');
        expect(GATE_WHITELIST.map((entry) => entry.id)).toEqual([
            'requirement-clarification',
            'flow-final-confirmation',
            'implementation-bridge',
            'archive-confirmation',
            'destructive-change',
        ]);
    });

    it('Scenario: 分支漂移暂停（不强制 checkout）', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain('主工作区当前分支 === `baseBranch`');
        expect(text).toContain('不一致暂停报告');
        expect(text).toContain('MUST NOT 强制 `git checkout`');
    });

    it('Scenario: 合并冲突暂停（不 abort / 不丢弃产出）', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain('冲突 / 主工作区脏导致失败');
        expect(text).toContain('暂停列清单');
        expect(text).toContain('MUST NOT 自动 `git stash`');
        expect(text).toContain('git merge --abort');
        expect(text).toContain('丢弃产出');
    });

    it('Scenario: 非 worktree 模式跳过合并与移除', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain(BRANCH_STATE_SECTION);
        expect(text).toMatch(/branchMode≠worktree` → 跳过合并与移除并记日志/);
        expect(text).toContain('旧 `work-branch` 记 WARN 后跳过');
    });

    it('合并失败 MUST NOT 回滚归档', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain('合并失败 MUST NOT 回滚归档');
        expect(text).toContain('MUST NOT 改写 `openspec/changes/archive/**`');
    });
});

describe('debug 与 spec-update 的 worktree 准入与验证后自动合并', () => {
    for (const [name, label] of [[DEBUG, 'debug'], [UPDATE, 'spec-update']] as const) {
        it(`${label}：验证 PASS 后自动合并移除并携带 mergeAuthorized`, () => {
            const text = fullText(name);
            expect(text).toContain('mergeAuthorized');
            expect(text).toMatch(/验证 PASS/);
            expect(text).toContain('iagent git worktree --merge');
            expect(text).toContain('iagent git worktree --remove');
        });

        it(`${label}：MUST NOT 写入 ## 已确认门（域外 id）`, () => {
            expect(fullText(name)).toContain('MUST NOT 写 `## 已确认门`');
        });

        it(`${label}：冲突不构成验证失败、不 abort`, () => {
            const text = fullText(name);
            expect(text).toMatch(/冲突暂停/);
            expect(text).toContain('MUST NOT abort');
            expect(text).toContain('不构成验证失败');
        });

        it(`${label}：自动合并不新增用户停点`, () => {
            expect(fullText(name)).toContain('不新增停点');
        });

        it(`${label}：无 worktree 时跳过并记日志`, () => {
            expect(fullText(name)).toContain('branchMode=none` 跳过合并与移除并记日志');
        });
    }

    it('Scenario: debug Phase 4 创建 worktree 并于 Phase 7 自动合并', () => {
        const text = skillOf(DEBUG).instructions;
        expect(text).toContain('Phase 4 修复前');
        expect(text).toContain('iagent git worktree --create');
        expect(text).toContain('iagent/debug-<keyword>');
        expect(text).toContain('Phase 7');
    });

    it('Scenario: update 验证通过后自动合并移除', () => {
        const text = skillOf(UPDATE).instructions;
        expect(text).toContain('iagent git worktree --create update-<change>');
        expect(text).toContain('iagent/update-<change>');
        expect(text).toContain('自动合并并移除 worktree');
    });
});

describe('各流程 worktree 创建入口', () => {
    it('Scenario: 自动工作流 Phase 2 创建并全程复用', () => {
        for (const name of [WORKFLOW, AUTO_WORKFLOW]) {
            const text = skillOf(name).instructions;
            expect(text, `${name} 缺 worktree 约定`).toContain('worktree 约定');
            expect(text, `${name} 缺 Phase 2 创建说明`).toContain('iagent git worktree --create');
            expect(text, `${name} 缺 Phase 4 复用说明`).toContain('worktree 复用');
            expect(text).toContain('worktreePath');
        }
        expect(skillOf(PROPOSE).instructions).toContain('iagent git worktree --create');
        expect(skillOf(PROPOSE).instructions).toContain('制品生成开始时');
    });

    it('Scenario: 独立 spec-explore 不创建 worktree', () => {
        const text = skillOf(EXPLORE).instructions;
        expect(text).toContain('不创建');
        expect(text).toContain('worktree');
        expect(text).toContain('exploration.md');
    });

    it('Scenario: 续跑复用既有 worktree', () => {
        const text = fullText(APPLY);
        expect(text).toContain('复用同一 worktree');
        expect(text).toContain('不重置不覆盖');
    });
});

describe('worktree 内工作根与种子化数据', () => {
    it('Scenario: 制品与证据落在 worktree 内', () => {
        for (const name of [APPLY, UPDATE, DEBUG]) {
            const text = fullText(name);
            expect(text, `${name} 缺工作根`).toContain('以 `worktreePath` 为根');
        }
        expect(fullText(APPLY)).toContain('.openspec-tmp/');
        expect(fullText(APPLY)).toContain('种子化');
    });

    it('Scenario: 被忽略数据种子化（.iagent 与 openspec）', () => {
        const text = fullText(APPLY);
        expect(text).toContain('.iagent/');
        expect(text).toContain('openspec/');
        expect(text).toContain('node_modules');
        expect(text).toContain('WARN');
    });

    it('Scenario: 主工作区脏不阻断', () => {
        expect(skillOf(APPLY).instructions).toContain('主工作区存在未提交改动 MUST NOT 阻断');
        expect(skillOf(ARCHIVE).instructions).toContain('主工作区');
    });
});

describe('旧版兼容与降级', () => {
    it('Scenario: 旧 work-branch 兼容读 + WARN', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain('旧 `work-branch`');
        expect(text).toContain('WARN');
    });

    it('Scenario: 移除失败仅 WARN 不阻断', () => {
        const text = fullText(ARCHIVE);
        expect(text).toContain('失败仅 WARN');
        expect(text).toContain('残留路径');
    });

    it('Scenario: 无 Git 降级在主工作区照常', () => {
        const text = fullText(APPLY);
        expect(text).toContain('branchMode=none');
        expect(text).toContain('在主工作区照常继续');
    });
});

describe('非目标声明', () => {
    it('Scenario: 正文声明非目标（SVN / 自动冲突解决 / bulk-archive / 不 abort）', () => {
        for (const name of [APPLY, ARCHIVE, DEBUG, UPDATE]) {
            const text = fullText(name);
            expect(text, `${name} 缺 SVN 非目标`).toContain('不覆盖 SVN');
            expect(text, `${name} 缺冲突声明`).toContain('不实现自动冲突解决');
            expect(text, `${name} 缺 bulk-archive 声明`).toContain('spec-bulk-archive');
            expect(text, `${name} 缺不 abort 声明`).toContain('git merge --abort');
        }
    });
});

describe('分支操作工具白名单', () => {
    it('apply / archive / propose 的 allowedTools 含 Bash(git:*)', () => {
        for (const name of [APPLY, ARCHIVE, PROPOSE]) {
            expect(skillOf(name).allowedTools, `${name} 缺 git 白名单`).toContain('Bash(git:*)');
        }
    });

    it('分支命令不握有超出 git 子命令的授权', () => {
        for (const name of [APPLY, ARCHIVE, DEBUG, UPDATE]) {
            expect(skillOf(name).allowedTools, `${name} 出现全量 shell`).not.toContain('Bash(*)');
        }
    });
});
