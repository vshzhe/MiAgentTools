## Context

### 现状

维度技能蒸馏的校验链路只有两道：

1. **写入前 C1-C6**（`src/core/templates/skill-distill.ts:39`）：frontmatter 必填 / 八章节齐全 / 规则行带锚点 / 无占位符 / 规则冲突标注 / 超 300 行拆分 —— 全部是**散文约定**，由 AI 在生成时自检。
2. **写入后结构校验**（`src/core/project-skills.ts:481` `validateProjectSkill`）：9 项**布尔**判定 —— 缺章节 / 空章节 / 占位符 / 无证据规则行 / 未覆盖关注点 / 超长 / 名称不符 / 无效锚点 / 越界锚点。

两者都回答「结构是否齐全」，都不回答「内容是否与项目实际吻合」。

**实测缺口**（knowledge-hub 8 份产物）：结构 8/8 `ok`，人工比对出 12+ 处事实错误。复核器当时对第 3 章 C3 的判定只是 `EVIDENCE_PATTERN = /证据[:：]|`[^`\n]+:\d+`|.../`（`src/core/project-skills.ts:78`）—— 只要正文出现 `文件:行` 形态就算「有证据」，不看该行内容是否支持结论。

**两处上一轮已修的相邻缺陷**（本次不重复解决，仅作设计背景）：
- 裸文件名多义锚点行号判定（已修为「任一候选可容纳即通过」）
- HTML/JSX 标签被误判占位符（已修）

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/skill-score.ts` | **新增**：四项核验 + 评分 + 缺陷清单 | 全新文件，被 `project-skills.ts` 消费 | 低；纯函数、可注入项目根 |
| `src/core/project-skills.ts` | 技能载体与校验单一源 | `SkillValidation` 增 `score` / `defects`；`validateProjectSkill` 调评分 | 中；`describeSkill` 已在做文件系统遍历，评分再遍历一次会翻倍开销 → 复用同一索引 |
| `src/commands/skills.ts` | `iagent skills` CLI | 新增 `--score`；`--json` 输出带评分 | 低；纯增量选项 |
| `src/core/templates/skill-distill.ts` | 蒸馏协议单一源 | 新增自校验协议 + 修复循环常量 | 中；三模板插值消费，需同步 `pnpm generate:skills` |
| `src/core/templates/workflows/*.ts` | 三个消费模板 | 插值新常量 | 中；`test/skills-parity.test.ts` + `test/skill-size-budget.test.ts` 会拦截不一致 |
| `src/core/scan-ignore.ts` | 忽略规则单一源 | 只读复用 `BUILTIN_IGNORED_DIR_NAMES` | 低 |
| `src/core/templates/verify-checklist.ts` | 验证清单与阈值单一源 | 只读复用 `VERIFY_THRESHOLD` | 低 |

## Goals / Non-Goals

**Goals**:
- 四类内容核验全部确定性实现，可单测、零 AI 判分
- 每份维度技能得到 0-100 评分，阈值 90（复用既有 `VERIFY_THRESHOLD`）
- 缺陷清单可驱动「只重蒸馏失败维度」的修复循环（≤3 轮）
- 用 knowledge-hub 上一轮那批真实错误做验收基准，证明评分能抓出来

**Non-Goals**:
- 不做语义级正确性判定（如「这条规则是否是最佳实践」）—— 无确定性判据
- 不改变既有 C1-C6 的条款与编号
- 不改变 `VERIFY_THRESHOLD` 的数值，也不抽公共评分内核（范围控制）
- 不自动执行重蒸馏（由模板协议在 AI 侧驱动，代码只给分与缺陷单）

## Decisions

### D1: 核验范围取四类而非单一类

- **选择**: 计数声明 / 锚点内容 / 覆盖矩阵 / 负向断言，四类全做，等权计分。
- **理由**: 上一轮 12 处错误分散在这四类里 —— 计数（services 17→20）、锚点（`retrieval.py:45-700` 越界）、覆盖（维度声明与矩阵不符）、负向断言（「本副本无 git」方向性错误）。只做一类覆盖面不足。
- **备选**: 只做锚点内容核对。否决 —— 计数类是错误密度最高的，且锚点核对对「数字写错但文件存在」无能为力。

### D2: 评分用等权而非加权

- **选择**: `score = 通过项 / 参与项 × 100`，`skipped` 不进分母。
- **理由**: 与 `VERIFY_SCORE_FORMULA`（`verify-checklist.ts:52`）同型，用户不必记两套口径。加权需要给出权重取值，而权重没有客观依据，会变成新的猜测点。
- **备选**: 结构项 40% / 内容项 60%。否决 —— 权重无依据。

### D3: 作用域绑定用同行反引号，定位不到就跳过

- **选择**: 计数声明只在「同一行内存在反引号包裹的路径或 glob」时才核算；否则 `skipped`。
- **理由**: 实测 `| 服务层 | `apps/server/kbhub/services/`（20 个文件） |` 与 `| 路由分工 | `apps/server/kbhub/api/routes*.py`（10 个文件） |` 都能精确定位。而 `31 张表 + 1 视图 + 2 分区` 无作用域线索 —— 猜「表」对应 `db/migrations/` 属凭空推断，正是本次要消除的行为。
- **备选**: 按名词做领域词典映射（「表」→ migrations、「端点」→ routes）。否决 —— 领域词典是本工具不掌握的知识，且会引入跨项目误判。

### D4: 锚点内容只比对标识符 token

- **选择**: 从规则行抽取 `` ` `` 包裹内容、英文标识符、`snake_case`、`SCREAMING_CASE`，与锚点行内容做包含判定；≥1 个命中即通过。
- **理由**: 实测 `page.tsx:15` 声称 `UNCATEGORIZED`、实际第 15 行是 `const PAGE_SIZE = 50;` → 不命中，正确抓出。中文摘要与代码天然不重叠，纳入会造成 100% 误判。
- **备选**: 整行做相似度（编辑距离）。否决 —— 中文与代码的相似度无意义。

### D5: 负向断言核实排除依赖目录

- **选择**: 复用 `BUILTIN_IGNORED_DIR_NAMES`，额外排除 `.venv` / `site-packages` / `__pycache__`。
- **理由**: 实测 `grep -rn tenacity apps` 命中 `apps/codegraph/.venv/Lib/site-packages/filelock/_api.py`，排除后为空。不排除则「无重试框架」这条**正确**断言会被判缺陷。
- **备选**: 用 `.gitignore` 的忽略规则。否决 —— `.venv` 可能未列入 `.gitignore`（实测该项目的 `.gitignore:4` 有 `.venv/`，但不能假定所有项目都有）。

### D6: 只重蒸馏失败维度

- **选择**: 评分达标的维度不进修复循环。
- **理由**: 与 project-init 第 11 步既有的「单维度失败隔离」一致。全量重蒸馏会重写已正确的产物，引入新错误的概率远高于修复收益。
- **备选**: 全量重蒸馏。否决 —— 破坏已正确产出。

### D7: 评分作为 `SkillValidation` 的增量字段

- **选择**: `SkillValidation` 加 `score: number | null` / `passed: boolean | null` / `defects: SkillDefect[]`；`validateProjectSkill` 内部调用评分。
- **理由**: 既有消费方（`iagent skills` / 覆盖复核）只读既有字段，增量扩展不破坏。若另立 `scoreSkill` 独立接口，`describeSkill` 会重复遍历文件系统。
- **备选**: 独立 `iagent skills score` 子命令。否决 —— 用户需跑两次；且与「首次枚举即带评分」的直觉不符。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 评分遍历项目文件，大库耗时 | 评分复用 `describeSkill` 已建立的索引；计数只扫指定作用域目录，不做全库遍历 |
| 锚点内容核对误判（摘要与代码措辞差异） | 只比对标识符 token，中文不参与；无法抽取标识符时记 `skipped` |
| 计数作用域绑定过窄导致大量 `skipped` | 接受 —— 宁可跳过也不猜；`skipped` 不进分母，不会虚高分数 |
| 三模板插值新常量后快照不一致 | 强制 `pnpm build && pnpm generate:skills`；`test/skills-parity.test.ts` 拦截 |
| 阈值 90 对小项目过严（项数少时 1 项失败即跌破） | 阈值与提案验证同口径，用户已有认知；缺陷清单给出具体修复点 |
| 新增代码与既有 `validateProjectSkill` 耦合变深 | 评分逻辑独立在 `skill-score.ts`，`project-skills.ts` 只做一次调用 |
