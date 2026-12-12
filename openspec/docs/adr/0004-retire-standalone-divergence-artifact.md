# ADR-0004：撤销「需求发散」独立制品形态，改为影响面推理镜头

- 状态：已接受
- 日期：2026-12-10
- 来源变更：`skill-divergence-integrate`
- 关联探索：`openspec/explorations/skill-divergence-integrate-explore-001.md`

## 背景

2026-11-22 引入的「需求发散」能力把影响面推理固化为**三重独立形态**：

1. 探索产物独立段 `## 需求发散`（五维：直接 / 间接 / 契约 / 同类 / 非功能）
2. 探索流程第 1.5.6 号独立检查点
3. 就绪门第 5 判定 `divergence`（确定性校验段存在 + 五维非空）

外加 proposal 的独立承接表 `### 需求发散承接`。实测后果：

- 四份技能正文（explore / propose / workflow / auto-workflow）各自复述五维定义与「为什么要做」，主文件与 `references/divergence-analysis.md` 双层重复
- 五维结论与探索既有的 `## Decisions` / `## 边界场景` / codegraph 影响分析高度重叠，形成同一结论的多个落点
- 「独立段必须非空」的确定性校验把推理方法变成了填表任务，维度写 `无` 即可通过，反而降低实质覆盖

## 决策

撤销独立制品形态，把五维降级为**推理镜头**：

- 五维不再有独立段落、独立检查点编号
- 结论归入三个既有容器：决策型 → `## Decisions`；非功能与边界 → `## 边界场景`；符号级影响 → proposal `### Impact Analysis`
- 就绪门第 5 判定保留 `id='divergence'`（避免下游断链），语义改为「影响承接」：检查 proposal `## Impact` 下存在承接内容
- 存量变更的旧段与旧承接表静默忽略，不告警、不阻断、不迁移

## 理由

| 方案 | 优势 | 代价 |
| :--- | :--- | :--- |
| 保持独立制品（现状） | 可机检、落点明确 | 四份正文复述、推理退化为填表、与 Decisions/边界场景重叠 |
| 完全删除判定 | 最简 | 失去尽早发现漏项的能力，影响面质量全压到 Phase 3 |
| **降级为推理镜头 + 判定改造（采纳）** | 消除复述与独立停点，保留确定性校验，下游不断链 | 判定语义与文案需同步多份文档与测试 |

## 影响

- 需同步：`divergence.ts`、`divergence-check.ts`、`readiness.ts`、`spec/templates/index.ts`、四份核心技能模板、四份关联模板、`AGENTS.md` 10.6、`.iagent/rules/spec.md`、`docs/agent-contract.md`、相关测试
- 破坏性：`iagent spec validate --ready` 第 5 判定的 `label` 与判定内容变化（`id` 不变）；属 minor 级 API 语义变更
- 回退成本：需把五维段落渲染、独立检查点与就绪门判定正文一并恢复，涉及 5 处以上
