/**
 * spec-update 技能契约测试（变更 simplify-spec-update）。
 *
 * 覆盖：注册与派生形态 / 前置校验与归档阻断 / 读取基线 / 三出口 /
 * 破坏性改动确认门 / 章节级回写与 revision.md / 失败处置 /
 * 内联修复与验证 / 分支隔离 / 六步编排与回执 / 零依赖零委派。
 */

import { describe, it, expect } from 'vitest';
import {
    getSkillTemplates,
    getCommandTemplates,
    deriveCommandId,
} from '../src/core/templates/index.js';
import { deriveCommandContent } from '../src/core/templates/derive-command.js';
import { DEFAULT_WORKFLOWS, DEPS, resolveWorkflows } from '../src/core/profiles.js';
import { WORKFLOW_PROTOCOLS } from '../src/core/host-orchestration/workflows.js';
import { GATE_WHITELIST } from '../src/core/host-orchestration/protocol.js';
import {
    CONDITIONAL_DELEGATIONS,
    ORCHESTRATION_DELEGATIONS,
    deriveOrchestrationDelegations,
} from '../src/core/host-orchestration/render.js';
import { LEGACY_WORKFLOW_ID_MAP } from '../src/core/legacy-migration.js';
import { SPEC_DRIVEN_SCHEMA } from '../src/core/spec/schema.js';
import { generateSkillContent } from '../src/core/command-generation/index.js';

/** 技能模板（主文件） */
const entry = getSkillTemplates().find(({ template }) => template.name === 'iagent_spec_update');
const skill = entry?.template;
/** 主文件正文 */
const body = skill?.instructions ?? '';
/** 主文件 + references（下沉细则同样是模板契约） */
const corpus = `${body}\n${(skill?.references ?? []).map((ref) => ref.content).join('\n')}`;
/** 配对指令模板 */
const command = getCommandTemplates().find(({ id }) => id === 'spec-update')?.template;

describe('spec-update 注册与派生形态', () => {
    it('技能与指令成对注册，指令 id 派生为 spec-update', () => {
        expect(skill, 'spec-update 技能未注册').toBeDefined();
        expect(command, 'spec-update 指令未注册').toBeDefined();
        expect(deriveCommandId('iagent_spec_update')).toBe('spec-update');
        expect(entry?.commandId).toBe('spec-update');
    });

    it('command 正文由 skill 正文经 deriveCommandContent 派生（无第二份手写正文）', () => {
        expect(command?.content).toBe(deriveCommandContent(body));
    });

    it('不进入默认集与阶段协议表', () => {
        expect(DEFAULT_WORKFLOWS).not.toContain('spec-update');
        expect(Object.keys(WORKFLOW_PROTOCOLS)).not.toContain('spec-update');
    });

    it('description 保留三向 NOT for 排歧且不超长', () => {
        const description = skill?.description ?? '';
        expect(description).toContain('NOT for 新建变更提案（改用 iagent_spec_propose）');
        expect(description).toContain('NOT for 实现未完成的变更（改用 iagent_spec_apply）');
        expect(description).toContain('NOT for 孤立缺陷的根因排查（改用 iagent_debug）');
        expect(description).toContain('读取既有提案与实现');
        expect(description.length).toBeLessThanOrEqual(1024);
    });

    it('旧标识映射表仍登记同名透传条目', () => {
        expect(LEGACY_WORKFLOW_ID_MAP['spec-update']).toBe('spec-update');
        const commandIds = new Set(getSkillTemplates().map((item) => item.commandId));
        expect(new Set(Object.values(LEGACY_WORKFLOW_ID_MAP))).toEqual(commandIds);
    });

    it('debug description 保留反向排歧句（边界不变）', () => {
        const debug = getSkillTemplates().find(({ template }) => template.name === 'iagent_debug');
        expect(debug?.template.description).toContain('已实现变更的提案修订用 iagent_spec_update');
    });

    it('白名单零委派：无任何 Skill(...) 条目，保留 CodeGraph 双写与编译测试命令', () => {
        const tools = skill?.allowedTools ?? '';
        expect(tools).not.toContain('Skill(');
        expect(tools).toContain('Bash(codegraph:*)');
        expect(tools).toContain('mcp__codegraph');
        expect(tools).toContain('Bash(git:*)');
        expect(tools).toContain('Bash(pnpm:*)');
        expect(tools).toContain('Write');
        expect(tools).toContain('Edit');
    });

    it('主 SKILL.md 行数 ≤ 84（含 frontmatter）', () => {
        const generated = generateSkillContent(skill!, 'snapshot').fileContent;
        expect(generated.split('\n').length).toBeLessThanOrEqual(84);
    });
});

describe('spec-update 前置校验与阻断出口', () => {
    it('以 progress.remaining 为判据并给出阻断出口（无跳过出口）', () => {
        expect(body).toContain('progress.remaining');
        expect(body).toContain('`progress` 为 `null` 视为未完成');
        expect(body).toContain('提示先走 `/iagent:spec-apply`');
        expect(body).toContain('不提供跳过出口');
    });

    it('变更不存在时阻断，不自建变更目录', () => {
        expect(body).toContain('iagent spec new');
        expect(body).toContain('/iagent:spec-propose');
    });

    it('已归档变更阻断而非复制（复制动作被显式禁止）', () => {
        expect(body).toContain('归档目录只读');
        expect(body).toContain('MUST NOT 复制归档变更');
        // 只剩负向约束：不存在「执行复制」的指令形态
        expect(corpus).not.toContain('cpSync(<源>');
        expect(corpus).not.toContain('fs.cpSync(src');
        expect(corpus).not.toMatch(/再继续修订/);
    });
});

describe('spec-update 读取基线与偏差定位三出口', () => {
    it('读取既有制品清单且明确不复制不新建', () => {
        for (const artifact of ['proposal.md', 'specs/**/spec.md', 'design.md', 'tasks.md', 'exploration.md']) {
            expect(body, `读取面缺 ${artifact}`).toContain(artifact);
        }
        expect(body).toContain('MUST NOT 复制变更目录、MUST NOT 新建变更');
    });

    it('偏差结论必须带证据锚点', () => {
        expect(body).toContain('每条结论带 `文件:行` 或章节锚点');
        expect(body).toContain('无证据的条目 MUST NOT 计入结论');
    });

    it('三出口且不委派 debug', () => {
        expect(body).toContain('三出口');
        expect(body).toContain('/iagent:debug');
        expect(body).toContain('MUST NOT 委派 debug');
        expect(body).toContain('MUST NOT 表述为「已委派 debug」');
    });
});

describe('spec-update 破坏性改动确认门', () => {
    it('门归第 5 类 destructive-change 且不自造第 6 类', () => {
        expect(body).toContain('⛔ GATE: 破坏性改动确认门');
        expect(body).toContain('destructive-change');
        expect(body).toContain('MUST NOT 自造第 6 类门');
        expect(GATE_WHITELIST.length).toBe(5);
        expect(GATE_WHITELIST.find((item) => item.id === 'destructive-change')?.conditional).toBe(false);
    });

    it('门段引用既有白名单（正向枚举 5 类）', () => {
        expect(body).toContain('正向枚举 5 类');
        expect(body).toContain('破坏性改动确认');
    });

    it('用户拒绝时不改制品且无跳过出口', () => {
        expect(body).toContain('拒绝 → 停在方案阶段，不改制品，无跳过出口');
    });
});

describe('spec-update 章节级回写与修订记录', () => {
    it('只改写命中章节，顺序固定且不引入 JSON 制品', () => {
        expect(body).toContain('只改写清单命中的章节');
        expect(body).toContain('`proposal.md` → `specs/**` → `design.md` → `tasks.md`');
        expect(body).toContain('未命中者 MUST NOT 打开写入');
        expect(body).toContain('MUST NOT 引入 `change.json` / `tasks.json`');
    });

    it('revision.md 追加写入且含回归证据字段', () => {
        expect(body).toContain('追加** `revision.md`');
        expect(body).toContain('MUST NOT 覆盖历史条目');
        expect(corpus).toContain('## 修订记录');
        expect(corpus).toContain('回归证据');
    });

    it('revision.md 模板字段固定', () => {
        for (const field of ['问题现象', '根因', '修订点', '影响制品', '回归证据', '来源']) {
            expect(corpus, `revision.md 模板缺字段 ${field}`).toContain(field);
        }
    });
});

describe('spec-update 失败处置', () => {
    it('制品写失败整体回滚并停在回写阶段', () => {
        expect(body).toContain('内存快照');
        expect(body).toContain('还原全部已改写制品');
        expect(body).toContain('停在回写阶段');
    });

    it('编译/测试失败：代码保留、制品回滚、禁止自动回滚代码', () => {
        expect(body).toContain('代码改动保留');
        expect(body).toContain('制品按写前快照回滚');
        expect(body).toContain('MUST NOT 自动 `git checkout` / `reset --hard` / `stash`');
    });
});

describe('spec-update 内联修复与验证', () => {
    it('内联改码，不委派 spec-apply', () => {
        expect(body).toContain('内联改码');
        expect(body).toContain('MUST NOT 委派 `iagent_spec_apply`');
    });

    it('验证口径为编译 + 受影响测试，与 spec-apply 同一探测口径', () => {
        expect(body).toContain('与 `iagent-spec-apply` 同一口径');
        expect(body).toContain('受影响测试');
    });

    it('行为变更必须补回归测试', () => {
        expect(body).toContain('修复涉及行为变更时 MUST 补回归测试');
        expect(body).toContain('纯文档 / 注释类免补');
    });

    it('不产出能力对比制品（仅保留禁令字样，无模板与模板段）', () => {
        // 正文只剩一句负向禁令；不存在对比表模板或字段
        expect(corpus).not.toContain('| 能力 | 修复前表现 | 修复后表现 | 证据位置 | 结论 |');
        expect(corpus).not.toContain('## 能力测试对比');
        const outputPaths = SPEC_DRIVEN_SCHEMA.artifacts.map((artifact) => artifact.outputPath);
        expect(outputPaths).not.toContain('revision.md');
        expect(outputPaths).not.toContain('capability-comparison.md');
    });
});

describe('spec-update worktree 准入与自动合并', () => {
    it('worktree 准入：主工作区脏不阻断、分支名 iagent/update-', () => {
        expect(corpus).toContain('iagent git worktree --create update-<change>');
        expect(corpus).toContain('iagent/update-<change>');
        expect(corpus).toContain('主工作区未提交改动不阻断');
        expect(corpus).toContain('MUST NOT 自动 `git stash`');
        expect(corpus).toContain('worktreePath');
    });

    it('验证 PASS 后自动合并并移除 worktree、携带 mergeAuthorized，不写 ## 已确认门', () => {
        expect(body).toContain('mergeAuthorized');
        expect(corpus).toMatch(/验证 PASS/);
        expect(corpus).toContain('MUST NOT 写 `## 已确认门`');
        expect(corpus).toContain('iagent git worktree --merge');
        expect(corpus).toContain('iagent git worktree --remove');
    });

    it('冲突不 abort、不构成验证失败、不新增停点', () => {
        expect(corpus).toMatch(/冲突暂停/);
        expect(corpus).toContain('MUST NOT abort');
        expect(corpus).toContain('不构成验证失败');
        expect(corpus).toContain('不新增停点');
    });
});

describe('spec-update 六步编排与结构化回执', () => {
    it('六步段序固定且全程内联', () => {
        const steps = [
            '1. **前置校验**',
            '2. **读取既有提案与实现**',
            '3. **偏差定位（三方比对）**',
            '4. **回写清单 → ⛔ 门 → 章节级回写**',
            '5. **worktree 准入 → 内联修复 → 编译与受影响测试**',
            '6. **修订记录 → 自动合并并移除 worktree → 回执**',
        ];
        const positions = steps.map((step) => body.indexOf(step));
        positions.forEach((position, index) => {
            expect(position, `缺少步骤段「${steps[index]}」`).toBeGreaterThanOrEqual(0);
        });
        expect(new Set(positions).size).toBe(steps.length);
        expect(positions).toEqual([...positions].sort((left, right) => left - right));
        expect(body).toContain('全程内联，MUST NOT 委派任何技能');
    });

    it('回执含 phase / status / artifact / nextAllowed 四字段', () => {
        for (const field of ['phase: spec-update', 'status:', 'artifact:', 'nextAllowed:']) {
            expect(body, `回执字段缺失 ${field}`).toContain(field);
        }
        expect(body).toContain('MUST NOT 以会话小结替代');
    });
});

describe('spec-update 零依赖与零委派面', () => {
    it('DEPS 与 CONDITIONAL_DELEGATIONS 均无 spec-update 键', () => {
        expect(DEPS['spec-update']).toBeUndefined();
        expect(CONDITIONAL_DELEGATIONS['spec-update']).toBeUndefined();
    });

    it('派生委派表不含 spec-update', () => {
        const derived = deriveOrchestrationDelegations(
            getSkillTemplates().map(({ template, commandId }) => ({
                commandId,
                allowedTools: template.allowedTools,
            }))
        );
        expect(derived.workflowIds).not.toContain('spec-update');
        expect(derived.delegations['spec-update']).toBeUndefined();
        expect(ORCHESTRATION_DELEGATIONS['spec-update']).toBeUndefined();
    });

    it('resolveWorkflows 不给 spec-update 注入任何依赖', () => {
        const resolved = resolveWorkflows(['spec-update']);
        expect(resolved.workflows).toEqual(['spec-update']);
        expect(resolved.injected).toEqual([]);
    });
});

describe('spec-update 偏差定位实现细节镜头（improve-explore-impl-detail）', () => {
    it('Step 3 引用共享镜头并将命中项落入回写清单 / revision.md', () => {
        expect(body).toContain('共享实现细节探索镜头');
        expect(corpus).toContain('业务维度');
        expect(corpus).toContain('逻辑维度');
        expect(corpus).toContain('功能实现细节');
        expect(corpus).toContain('实现细节命中');
        expect(corpus).toContain('实现细节：<业务 / 逻辑 / 功能实现细节命中项；无则「无」>');
    });

    it('镜头不适用显式记「无」且保持六步内联零委派、不新增确认门', () => {
        expect(body).toContain('不适用维度显式记「无」');
        expect(corpus).toContain('六步内联、零委派、不新建制品；不新增确认门');
        expect(corpus).toContain('偏差无结论时走既有三出口');
    });
});
