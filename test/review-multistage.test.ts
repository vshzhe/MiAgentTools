/**
 * 三阶段审查接入测试（变更 upgrade-review-multistage-dimensions）。
 *
 * 覆盖：三阶段接入点存在性、设计阶段无新增门、实现期增量、代码期终审、
 * 报告形态（stage 列 + 汇总行 status 首值）、无代码改动直通。
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getReviewSkillTemplate } from '../src/core/templates/workflows/review.js';
import { getSpecExploreSkillTemplate } from '../src/core/templates/workflows/spec-explore.js';
import { getSpecProposeSkillTemplate } from '../src/core/templates/workflows/spec-propose.js';
import { getSpecApplyChangeSkillTemplate } from '../src/core/templates/workflows/spec-apply.js';
import { getWorkflowSkillTemplate } from '../src/core/templates/workflows/workflow.js';
import { getAutoWorkflowSkillTemplate } from '../src/core/templates/workflows/auto-workflow.js';
import { getProposalReviewSkillTemplate } from '../src/core/templates/workflows/proposal-review.js';
import { getSpecVerifyProposalSkillTemplate } from '../src/core/templates/workflows/spec-verify-proposal.js';
import { getProjectInitSkillTemplate } from '../src/core/templates/workflows/project-init.js';
import { generateSkillContent } from '../src/core/command-generation/index.js';

const review = getReviewSkillTemplate().instructions;

describe('三阶段接入点', () => {
    it('review 正文含三个 stage 值', () => {
        expect(review).toContain('design');
        expect(review).toContain('implement');
        expect(review).toContain('code');
        expect(review).toContain('阶段判定');
    });

    it('review 正文含 R1-R9 维度骨架', () => {
        for (const id of ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9']) {
            expect(review, id).toContain(id);
        }
        expect(review).toContain('数据安全');
        expect(review).toContain('通用安全');
    });

    it('review 正文不含旧五维清单措辞', () => {
        expect(review).not.toMatch(/五维度|五个维度/);
        expect(review).not.toContain('规范符合度**：分层是否越界');
    });

    it('review 正文禁止在正文另写维度副本', () => {
        expect(review).toContain('MUST NOT 在本正文重复书写');
    });

    it('探索正文接入设计阶段审查镜头且不新增停点', () => {
        const explore = getSpecExploreSkillTemplate().instructions;
        expect(explore).toContain('设计阶段审查镜头');
        expect(explore).toContain('不新增停点');
        expect(explore).toContain('R1-R9');
    });

    it('探索正文的 GATE 标记数量未因审查接入而增加', () => {
        const explore = getSpecExploreSkillTemplate().instructions;
        const gates = explore.match(/⛔ GATE:/g) ?? [];
        // 既有门不变（Flow/prompt 门），审查接入 MUST NOT 引入新门
        expect(gates.length).toBeGreaterThan(0);
        expect(explore).not.toMatch(/⛔ GATE:[^\n]*审查/);
    });

    it('提案正文接入设计阶段审查自检且不新增确认门', () => {
        const propose = getSpecProposeSkillTemplate().instructions;
        expect(propose).toContain('5.1.a.1 设计阶段审查自检');
        expect(propose).toContain('MUST NOT 新增用户确认门');
    });

    it('实现正文含批后增量审查且在编译检查之后', () => {
        const template = getSpecApplyChangeSkillTemplate();
        const apply = [template.instructions, ...(template.references ?? []).map((r) => r.content)].join('\n');
        expect(apply).toContain('批后增量审查');
        const compileIdx = apply.indexOf('批后编译检查');
        const reviewIdx = apply.indexOf('批后增量审查');
        expect(compileIdx).toBeGreaterThan(-1);
        expect(reviewIdx).toBeGreaterThan(compileIdx);
        expect(apply).toContain('编译失败时审查延后');
    });

    it('编排技能引用 stage=code 或汇总行首值口径', () => {
        const workflow = getWorkflowSkillTemplate().instructions;
        const auto = getAutoWorkflowSkillTemplate().instructions;
        expect(workflow).toMatch(/status=pass\|not-applicable\|fail/);
        expect(auto).toMatch(/status=pass\|not-applicable\|fail/);
        expect(workflow).toContain('首值');
        expect(auto).toContain('首值');
    });
});

describe('证据落盘与消费口径', () => {
    it('报告含 stage 列与 dot 八段汇总行', () => {
        expect(review).toContain('| stage | dimension | severity | finding | evidence | status |');
        expect(review).toContain('**summary**: status=pass|not-applicable|fail, stage=<design|implement|code>, p0=<n>, p1=<n>, p2=<n>');
    });

    it('汇总行 status 为首值且说明取最差', () => {
        expect(review).toContain('status 必须为首值');
        expect(review).toContain('汇总状态取最差');
    });

    it('旧报告缺 stage 列按 code 处理', () => {
        expect(review).toContain('存量报告缺');
        expect(review).toContain('视为 `code` 阶段');
    });

    it('正文与汇总行不一致时以汇总行为准', () => {
        expect(review).toContain('以汇总行为唯一判定依据');
    });

    it('工作区不可写降级临时目录且不阻断审查', () => {
        expect(review).toContain('降级到系统临时目录');
        expect(review).toContain('MUST NOT 因写入失败跳过审查');
    });

    it('无代码改动判定 not-applicable（由编排语义承接）', () => {
        const workflow = getWorkflowSkillTemplate().instructions;
        const auto = getAutoWorkflowSkillTemplate().instructions;
        expect(workflow).toContain('not-applicable');
        expect(auto).toContain('not-applicable');
    });
});

describe('分级阻断阈值', () => {
    it('设计阶段 P0 阻断且不新增门', () => {
        expect(review).toMatch(/设计阶段[\s\S]*P0/);
        const explore = getSpecExploreSkillTemplate().instructions;
        expect(explore).toContain('P0 进入实现前 MUST 修复');
    });

    it('实现阶段 P0 阻断本批且不勾选任务', () => {
        const template = getSpecApplyChangeSkillTemplate();
        const apply = [template.instructions, ...(template.references ?? []).map((r) => r.content)].join('\n');
        expect(apply).toContain('P0 阻断本批');
        expect(apply).toContain('MUST NOT 勾选为');
        expect(apply).toContain('MUST NOT 进入后续批次');
    });

    it('代码阶段 P0/P1 阻断归档', () => {
        expect(review).toMatch(/代码阶段[\s\S]*P0[\s\S]*P1/);
        const workflow = getWorkflowSkillTemplate().instructions;
        expect(workflow).toContain('P0/P1');
    });

    it('修复循环上限 3 且禁止新开代理 / 全量重读', () => {
        expect(review).toContain('循环 ≤3');
        expect(review).toContain('MUST NOT 新开验证代理或全量重读');
    });
});

describe('技术栈适配与阶段接入（enhance-review-stack-adaptation）', () => {
    it('review 正文含技术栈解析与通用回退，栈检查项由 references 承载', () => {
        expect(review).toContain('signals.languages');
        expect(review).toContain('build[].facts');
        expect(review).toContain('resolveReviewPlan');
        expect(review).toContain('技术栈审查档案');
        expect(review).toContain('未知技术栈回退通用 R1-R9');
        expect(review).toContain('references/review-dimensions.md');
        expect(review).not.toContain('ObjectInputStream');
        const reference = getReviewSkillTemplate().references?.find(
            (ref) => ref.path === 'references/review-dimensions.md',
        );
        expect(reference?.content).toContain('技术栈审查档案');
        expect(reference?.content).toContain('ObjectInputStream');
    });

    it('proposal-review 清单按项目类型条件化、修正过期路径并同步 AGENTS 措辞', () => {
        const proposalReview = getProposalReviewSkillTemplate().instructions;
        expect(proposalReview).toContain('项目类型条件化');
        expect(proposalReview).toContain('[legacy-web]');
        expect(proposalReview).toContain('projectType=legacy-web');
        expect(proposalReview).not.toContain('openspec/config.yaml');
        expect(proposalReview).toContain('.iagent/config.yaml');
        expect(proposalReview).toContain('不内置产品 / 内部框架预设');
        const agents = fs.readFileSync(path.resolve('AGENTS.md'), 'utf8');
        expect(agents).toContain('不内置产品 / 内部框架预设');
        expect(agents).not.toContain('不内置任何框架预设');
    });

    it('探索 1.5.5 设计阶段审查含技术栈适配且不新增停点或门', () => {
        const template = getSpecExploreSkillTemplate();
        const explore = template.instructions;
        const exploreFull = [explore, ...(template.references ?? []).map((ref) => ref.content)].join('\n');
        expect(explore).toContain('设计阶段审查镜头');
        expect(explore).toContain('不新增停点');
        expect(exploreFull).toContain('resolveReviewPlan');
        expect(exploreFull).toContain('signals.languages');
        expect(exploreFull).toContain('技术栈审查档案');
        expect(exploreFull).not.toMatch(/⛔ GATE:[^\n]*(技术栈|审查)/);
    });

    it('提案 5.1.a.1 自检覆盖全适用维度与技术栈且符合尺寸预算', () => {
        const template = getSpecProposeSkillTemplate();
        const propose = template.instructions;
        expect(propose).toContain('5.1.a.1 设计阶段审查自检');
        expect(propose).toContain('全部适用维度');
        expect(propose).toContain('技术栈审查档案');
        expect(propose).toContain('MUST NOT 新增用户确认门');
        const generated = generateSkillContent(template, 'snapshot').fileContent;
        expect(generated.split('\n').length).toBeLessThanOrEqual(500);
        expect(generated.length).toBeLessThanOrEqual(24000);
    });

    it('验证门技术栈检测改读统一基线且符合尺寸预算', () => {
        const template = getSpecVerifyProposalSkillTemplate();
        const verify = template.instructions;
        expect(verify).toContain('.iagent/scan-baseline.json');
        expect(verify).toContain('.iagent/config.yaml');
        expect(verify).toContain('技术栈审查档案');
        expect((verify.match(/openspec\/config\.yaml/g) ?? []).length).toBeLessThanOrEqual(1);
        expect(verify).not.toContain('解析 `openspec/config.yaml`');
        const generated = generateSkillContent(template, 'snapshot').fileContent;
        expect(generated.split('\n').length).toBeLessThanOrEqual(500);
        expect(generated.length).toBeLessThanOrEqual(24000);
    });

    it('project-init 第 10 步含按技术栈蒸馏 review 规则', () => {
        const init = getProjectInitSkillTemplate().instructions;
        expect(init).toContain('审查规则（review）');
        expect(init).toContain('review-stacks');
        expect(init).toContain('人工域');
        expect(init).toContain('非阻断');
        expect(init).toContain('MUST NOT 重新序列化 YAML');
    });
});
