/**
 * 回归锁（变更 improve-grill-with-docs-paper-trail）。
 *
 * 覆盖 workflow-suite-skills / skill-stage-continuation / spec-bulk-archive-skill 三份 delta：
 *   1. 探索纸迹三项校验与 paperTrailStatus
 *   2. 批量口径消解（收敛深度不限 + ≤2 批规则）
 *   3. debug 排查期 grill 纸迹纪律
 *   4. 六处 CONTEXT.md 写入者漂移防护与归档取词口径收窄
 *   5. 决策可追溯（D<n>）与 handoff `## 硬约束`
 *   6. 编排纸迹衔接（唯一过桥载体 / 父级复核 / 唯一停点）
 *   7. 批量归档 a.5 / a.6 语义
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getSkillTemplates } from '../src/core/templates/index.js';
import { GATE_WHITELIST } from '../src/core/host-orchestration/protocol.js';

const skills = getSkillTemplates();

function entry(name: string) {
    const found = skills.find((s) => s.template.name === name);
    if (!found) {
        throw new Error(`技能模板缺失: ${name}`);
    }
    return found.template;
}

/** 主文件正文（不含 references） */
function body(name: string): string {
    return entry(name).instructions;
}

/** 合并语料：主文件 + 该技能全部 references（渐进披露下沉后仍应被断言覆盖） */
function corpus(name: string): string {
    const template = entry(name);
    return [template.instructions, ...(template.references ?? []).map((ref) => ref.content)].join('\n');
}

const EXPLORE = 'iagent_spec_explore';
const DEBUG = 'iagent_debug';
const ARCHIVE = 'iagent_spec_archive';
const BULK = 'iagent_spec_bulk_archive';
const WORKFLOW = 'iagent_workflow';
const AUTO = 'iagent_auto_workflow';
const PROPOSE = 'iagent_spec_propose';
const APPLY = 'iagent_spec_apply';

describe('1. 批量口径消解（N6 / N8）', () => {
    it('两批确认：至多 2 次批量确认且每批逐条列出待确认项与建议', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('批量 1');
        expect(text).toContain('批量 2');
        expect(text).toContain('至多 **2 个批量确认轮次**');
        expect(text).toContain('逐条列出');
    });

    it('最低深度 L3 保持，未确认 L4-L5 记入 Pending', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('最低深度 L3');
        expect(text).toContain('Pending');
    });

    it('收敛深度不限与 ≤2 批规则共存，且无无限定旧口径', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('收敛深度不限');
        expect(text).toContain('批量轮数受 ≤2 批规则约束（澄清门不计入流程级门预算）');
        // 旧矛盾句按精确句匹配，避免「深度不限」子串误判
        expect(text).not.toContain('不设人为上限');
        expect(text).not.toContain('轮数不限');
        // 新增问题不得触发第三个确认轮次
        expect(text).toContain('MUST NOT 为此新增第三个用户确认轮次');
    });
});

describe('2. 探索纸迹三项校验与回执声明（N10 / N11 / N12）', () => {
    it('三项齐备或显式「无」时 paperTrailStatus=complete', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('Decisions');
        expect(text).toContain('术语表');
        expect(text).toContain('ADR');
        expect(text).toContain('无决策');
        expect(text).toContain('无新术语');
        expect(text).toContain('无 ADR');
        expect(text).toContain('paperTrailStatus');
        expect(text).toContain('complete');
    });

    it('纸迹缺失并入流程最终确认门且 MUST NOT 新增阻塞门', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('并入既有的流程最终确认门呈现');
        expect(text).toContain('MUST NOT 新增阻塞确认门');
        expect(GATE_WHITELIST).toHaveLength(5);
    });

    it('用户提前结束为 user-shortened 合法终态且未覆盖层级显式列出', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('user-shortened');
        expect(text).toContain('未覆盖的 L4-L5 层级');
    });

    it('无探索文件时校验跳过并记 WARN', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('无探索文件');
        expect(text).toContain('WARN');
        expect(text).toContain('skipped');
    });

    it('存量探索文件无字段契约时 WARN 视作无硬约束', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('存量探索文件');
        expect(text).toContain('视作「无硬约束」');
        expect(text).toContain('只对本次及之后新产出');
    });

    it('EXPLORE_PHASE.handoff 登记 paperTrailStatus', async () => {
        const { getWorkflowProtocol } = await import('../src/core/host-orchestration/workflows.js');
        const explore = getWorkflowProtocol('workflow')!.phases.find((p) => p.id === 'explore')!;
        expect(explore.handoff).toContain('paperTrailStatus');
    });
});

describe('3. 编排技能纸迹衔接口径（N12 / N13）', () => {
    it('exploration.md 为唯一过桥载体，Envelope 携带 explorationFile', () => {
        for (const name of [AUTO, WORKFLOW]) {
            const text = corpus(name);
            expect(text, `${name} 缺唯一过桥载体`).toContain('唯一过桥载体');
            expect(text, `${name} 缺 explorationFile`).toContain('explorationFile');
        }
    });

    it('父级不改写回执纸迹字段、缺失不补默认值', () => {
        for (const name of [AUTO, WORKFLOW]) {
            const text = corpus(name);
            expect(text, `${name} 缺原样透传`).toContain('原样');
            expect(text, `${name} 缺 MUST NOT 静默补默认值`).toContain(
                'MUST NOT 静默补默认值'
            );
        }
    });

    it('全自动管线唯一停点不变，纸迹校验在流程门内完成', () => {
        const text = corpus(AUTO);
        expect(text).toContain('唯一停点');
        expect(text).toContain('流程最终确认门之内');
    });

    it('父级复核纸迹自证，MUST NOT 静默采信子级自证', () => {
        for (const name of [AUTO, WORKFLOW]) {
            const text = corpus(name);
            expect(text, `${name} 缺父级复核`).toContain('父级复核');
            expect(text, `${name} 缺 MUST NOT 静默采信子级自证`).toContain(
                'MUST NOT 静默采信子级自证'
            );
        }
    });
});

describe('4. debug 排查期 grill 纸迹纪律（N7 / N9）', () => {
    it('术语冲突检测：先读 + 同名冲突 + 显式裁决', () => {
        const text = corpus(DEBUG);
        expect(text).toContain('先读');
        expect(text).toContain('同名');
        expect(text).toContain('显式裁决');
    });

    it('ADR 三条件判定', () => {
        const text = corpus(DEBUG);
        for (const keyword of ['难以逆转', '脱离上下文', '真实权衡']) {
            expect(text, `debug 缺 ADR 条件 ${keyword}`).toContain(keyword);
        }
        expect(text).toContain('MUST NOT 为凑纸迹而写');
    });

    it('边界场景构造写入诊断记录', () => {
        const text = corpus(DEBUG);
        expect(text).toContain('≥1 边界场景');
        expect(text).toContain('写入诊断记录');
    });
});

describe('5. CONTEXT.md 多写入者漂移防护（N7 / N16）', () => {
    const WRITERS = [EXPLORE, DEBUG, ARCHIVE, BULK, WORKFLOW, PROPOSE];

    it('六处写入者均先读 CONTEXT.md 再写', () => {
        for (const name of WRITERS) {
            const text = corpus(name);
            expect(text, `${name} 缺先读后写`).toContain('先读');
            expect(text, `${name} 缺先读 CONTEXT.md`).toContain('CONTEXT.md');
        }
    });

    it('同名冲突显式裁决（更新 / 标注已过时）', () => {
        for (const name of WRITERS) {
            const text = corpus(name);
            expect(text, `${name} 缺显式裁决`).toContain('显式裁决');
            expect(text, `${name} 缺已过时标注`).toContain(
                '已过时（由 <change-name> 取代）'
            );
        }
    });

    it('归档取词口径收窄为仅 exploration.md 术语表', () => {
        for (const name of [ARCHIVE, BULK]) {
            const text = body(name);
            expect(text, `${name} 缺只同步`).toContain('只同步');
            expect(text, `${name} 缺 exploration.md 术语表`).toContain(
                'exploration.md` 术语表'
            );
            expect(text, `${name} 仍从制品反向抽取`).not.toContain(
                '获取关键领域术语'
            );
            expect(text, `${name} 仍从 design 抽取`).not.toContain('获取技术术语与决策');
        }
    });

    it('并行单元 a.5 写入串行化', () => {
        const text = body(BULK);
        expect(text).toContain('串行化');
        expect(text).toContain('MUST NOT 并发写同一文件');
        expect(text).toContain('MUST NOT 与其他并行单元的 a.5 并发写同一文件');
    });
});

describe('6. 决策可追溯（D<n>）与 handoff 硬约束（N14 / N15）', () => {
    it('Decisions 带稳定 D<n> 且不复用 / 重排', () => {
        const text = body(PROPOSE);
        expect(text).toContain('D<n>');
        expect(text).toContain('MUST NOT 复用');
        expect(text).toContain('重排');
    });

    it('spec 标注 (探索 D<n>)、design 标注 (DD<n>)', () => {
        expect(body(PROPOSE)).toContain('(探索 D<n>)');
        expect(body(PROPOSE)).toContain('(DD<n>)');
    });

    it('[测试] 任务覆盖相关硬约束', () => {
        expect(body(PROPOSE)).toContain('测试任务覆盖相关硬约束');
    });

    it('探索硬约束声明：source: D<n> / 无硬约束 / MUST NOT 留空', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('## 硬约束');
        expect(text).toContain('source: D<n>');
        expect(text).toContain('无硬约束');
        expect(text).toContain('MUST NOT 留空');
    });

    it('version-minor 硬约束有测试守护（不硬编码具体版本号）', () => {
        const pkg = JSON.parse(
            fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')
        ) as { version: string };
        const changelog = fs.readFileSync(path.join(process.cwd(), 'CHANGELOG.md'), 'utf8');
        const [major, minor] = pkg.version.split('.').map(Number);
        // 基线 4.1.0：版本单调递增（允许 major 递增的破坏性发布，不允许回退）
        expect(major * 1000 + minor).toBeGreaterThanOrEqual(4 * 1000 + 1);
        expect(changelog).toContain(`## [${pkg.version}]`);
    });

    it('apply-exclusion 硬约束有测试守护：spec-apply 无新增 grill 纸迹逻辑', () => {
        const text = body(APPLY);
        expect(text).toContain('## 硬约束');
        expect(text).toContain('只读复用');
        expect(text).not.toContain('paperTrailStatus');
        expect(text).not.toMatch(/CONTEXT\.md[^\n]*(写入|追加|同步)/);
    });
});

describe('7. spec-bulk-archive a.5 / a.6（N16）', () => {
    const bulk = body(BULK);
    const a6Start = bulk.indexOf('a.6 **（已移除）**');
    const a6 = bulk.slice(a6Start, bulk.indexOf('b. **执行归档**'));

    it('a.5 取词口径收窄：只同步 exploration.md 术语表', () => {
        expect(bulk).toContain('只同步');
        expect(bulk).toContain('MUST NOT 从 `proposal.md` / `design.md` / `specs/**` 正文反向抽取');
    });

    it('a.5 先读后写与同名冲突显式裁决', () => {
        expect(bulk).toContain('写入前 MUST 先读');
        expect(bulk).toContain('已过时（由 <change-name> 取代）');
    });

    it('a.5 并行单元写入串行化且不丢失更新', () => {
        expect(bulk).toContain('串行化');
        expect(bulk).toContain('丢失更新');
    });

    it('CONTEXT.md 不存在时仅从 exploration 术语表创建', () => {
        expect(bulk).toContain('CONTEXT.md` 不存在');
        expect(bulk).toContain('exploration.md` 术语表创建');
        expect(bulk).toContain('MUST NOT 从制品正文创建');
    });

    it('a.6 已移除：无只读报告、无需求文档分支', () => {
        expect(a6Start).toBeGreaterThanOrEqual(0);
        expect(a6).toContain('整体移除');
        expect(a6).toContain('不再读取');
        expect(a6).not.toContain('需求文档：已存在');
        expect(a6).not.toContain('需求文档：缺失');
    });
});

describe('8. 实现细节探索镜头（improve-explore-impl-detail）', () => {
    it('批量 1 追问包含业务 / 逻辑 / 实现细节镜头且不新增确认轮次', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('业务维度');
        expect(text).toContain('逻辑维度');
        expect(text).toContain('功能实现细节');
        expect(text).toContain('MUST NOT 触发第三个用户确认轮次');
        expect(text).toContain('1.3.4.5');
    });

    it('功能实现细节段落盘并带证据 / 标记', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('## 功能实现细节');
        expect(text).toContain('功能点 / 操作节点');
        expect(text).toContain('证据位置');
        expect(text).toContain('[新建]');
        expect(text).toContain('[推断]');
        expect(text).toContain('[待确认]');
    });

    it('完整性核对缺项并入既有流程最终确认门（不新增阻塞门）', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('实现细节完整性核对');
        expect(text).toContain('并入本节流程最终确认门呈现');
        expect(text).toContain('补写 / 显式声明无');
        expect(text).toContain('MUST NOT 新增阻塞确认门或单独用户停顿');
    });

    it('信息不足入 Pending / 用户提前结束记 user-shortened 不阻断', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('user-shortened');
        expect(text).toContain('`[待确认]` / `[推断]`');
        expect(text).toContain('## Pending');
        expect(text).toContain('不阻断流程最终确认门');
    });

    it('新建功能无既有代码时标注预期产物且不编造文件:行', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('新建功能无既有代码');
        expect(text).toContain('MUST NOT 编造 `文件:行`');
        expect(text).toContain('`[新建]` / `[推断]`');
    });

    it('用户拒绝流程最终确认门时记录未确认状态且不新增阻塞门', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('记未确认状态');
        expect(text).toContain('不得陷入等待死锁');
        expect(text).toContain('MUST NOT 新增阻塞确认门');
    });

    it('debug §2.3 接入共享镜头并写入诊断记录', () => {
        const text = corpus(DEBUG);
        expect(text).toContain('业务维度');
        expect(text).toContain('逻辑维度');
        expect(text).toContain('功能实现细节');
        expect(text).toContain('诊断记录');
        expect(text).toContain('2.4 诊断包');
    });

    it('debug 缺陷链路边界不变且不新增确认门', () => {
        const text = corpus(DEBUG);
        expect(text).toContain('缺陷链路仍只覆盖前置条件 → 触发 → 异常 → 根因');
        expect(text).toContain('不新增确认门');
        expect(text).toContain('显式记「无」');
    });
});

describe('9. 探索分析优化：深度分级 / 查询复用 / 术语批量 / 产物自检（improve-explore-analysis）', () => {
    it('协议包含 1.2.2.5 深度分级章节与 Exploration Depth 容器', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('### 1.2.2.5 探索深度分级');
        expect(text).toContain('## Analysis > ### Exploration Depth');
        expect(text).toContain('轻量（light）');
        expect(text).toContain('标准（standard）');
        expect(text).toContain('深度（deep）');
        expect(text).toContain('### Exploration Depth');
    });

    it('1.2.3 / 1.4 复用 1.2.1 结果且同一符号不重复查询', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('复用优先');
        expect(text).toContain('同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询');
        expect(text).toContain('仅对未覆盖缺口发起增量查询');
    });

    it('探索回执携带 depthTier 且既有回执字段保留', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('`depthTier`');
        expect(text).toContain('`light` / `standard` / `deep`');
        expect(text).toContain('flowBaselineConfirmed');
        expect(text).toContain('paperTrailStatus');
    });

    it('术语建议随批确认且确认后立即写入 CONTEXT.md 与 exploration 术语表', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('术语精确化（批量确认 —— 并入当前 grill 批量轮次）');
        expect(text).toContain('并入当前 grill 批量轮次随批确认');
        expect(text).toContain('用户确认后**立即写入 `openspec/CONTEXT.md`**');
        expect(text).toContain('MUST 同时同步到 exploration.md 术语表');
    });

    it('1.5.5 产物自检缺项并入既有流程最终确认门且不新增阻塞门', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('探索产物自检（1.5.5 前置');
        expect(text).toContain('并入既有流程最终确认门呈现');
        expect(text).toContain('MUST NOT 新增阻塞确认门或单独用户停顿');
        expect(text).toContain('补写 / 显式声明无');
    });

    it('产物自检通过时 paperTrailStatus=complete 且既有纸迹 / 实现细节校验语义不变', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('自检通过时 `paperTrailStatus` 记 `complete`');
        expect(text).toContain('既有纸迹三项校验与实现细节完整性核对语义保持不变');
        expect(text).toContain('## 功能实现细节');
        expect(text).toContain('无 ADR');
    });

    it('用户提前结束或拒绝确认时记录状态且不阻断、不死锁', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('user-shortened');
        expect(text).toContain('记未确认状态');
        expect(text).toContain('不得陷入等待死锁');
    });
});

describe('10. 探索分析后续优化：Pending 呈现与跟进问题并入批量（improve-explore-analysis-followup）', () => {
    it('Pending / Unresolved Decisions 未决项在流程最终确认门逐条呈现', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('Pending 呈现');
        expect(text).toContain('`## Pending` 中未决项');
        expect(text).toContain('`### Unresolved Decisions` 非空');
        expect(text).toContain('MUST 在流程最终确认门中逐条列出');
        expect(text).toContain('MUST NOT 静默忽略');
        expect(text).toContain('MUST NOT 新增阻塞确认门');
    });

    it('HIGH 优先级跟进问题并入当前 grill 批量轮次且不新增停顿', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('分析驱动的跟进问题');
        expect(text).toContain('并入当前已开启的 grill 批量轮次');
        expect(text).toContain('MUST NOT 新增独立确认停顿');
        expect(text).toContain('HIGH 优先级');
        expect(text).toContain('MEDIUM / LOW 优先级');
    });
});

describe('11. 探索分析精炼：Pending 完成判定 / 类目分析容器的既有行为（improve-explore-analysis-refine）', () => {
    it('仅含 Phase 2 符号时视为完成，未决项仍需处置', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('`### For Phase 2 Impact Analysis` 是 Phase 2 交接输入');
        expect(text).toContain('不要求回答，也不阻断完成判定');
        expect(text).toContain('`## Pending` 中未决项');
        expect(text).toContain('MUST NOT 静默忽略');
    });

    it('类目分析结果归入既有容器且不新增确认门', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('类目分析可执行清单');
        expect(text).toContain('MUST NOT 新增独立确认门或确认轮次');
        expect(text).toContain('`## Decisions`、`## 边界场景` 与 `## 功能实现细节`');
    });
});

describe('12. 探索分析精炼2：深度分级触发与决策证据链（improve-explore-analysis-refine2）', () => {
    it('深度分级决定 1.2.3 执行且轻量路径不无条件触发', () => {
        const text = corpus(EXPLORE);
        expect(text).not.toContain('1.2.2 检测到修改意图，或检测到 Scope.Modify 关键词时');
        expect(text).toContain('由 1.2.2.5 探索深度分级决定');
        expect(text).toContain('轻量路径跳过并记录原因');
        expect(text).toContain('轻量路径跳过并在 `## Analysis > ### Exploration Depth` 记录跳过原因');
    });

    it('决策带证据或推断标记通过自检，既有自检语义不变', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('附证据链');
        expect(text).toContain('无证据且未标注者计缺项');
        expect(text).toContain('术语同步');
        expect(text).toContain('硬约束来源');
        expect(text).toContain('Pending 呈现');
        expect(text).toContain('流程图-实现细节一致性');
    });
});

describe('13. 探索分析精炼3：能力记忆冲突与硬约束聚合门（improve-explore-analysis-refine3）', () => {
    it('过时记忆仅参考、与代码冲突入 Pending 不静默采信', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('标有 `已过时（由 <change-name> 取代）` 的段落仅作历史参考');
        expect(text).toContain('历史结论与当前代码事实冲突时，MUST 写入 `## Pending > ### Unresolved Decisions` 待用户裁决');
        expect(text).toContain('MUST NOT 静默采信');
    });

    it('聚合门检查硬约束来源/互斥/与决策矛盾且硬冲突暂停', () => {
        const text = corpus(EXPLORE);
        expect(text).toContain('硬约束一致性检查（扩展）');
        expect(text).toContain('每条 `source: D<n>` MUST 指向存在且语义一致的 `## Decisions` 条目');
        expect(text).toContain('检查硬约束之间是否互斥');
        expect(text).toContain('硬约束与来源决策是否矛盾');
        expect(text).toContain('发现硬冲突按第 5 条处理（暂停呈现）');
    });
});
