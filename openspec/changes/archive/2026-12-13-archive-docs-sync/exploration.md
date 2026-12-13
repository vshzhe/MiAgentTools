## Background

用户诉求（原文）：优化 archive、bulk-archive 归档能力，归档时需要同步更新 project-init 初始化时生成的项目、docs 文档，防止新增功能后既有文档历史脱离。

已观察到的裂缝：`project-init` 生成 `docs/project/` 五类文档 + `docs/project/README.md` 索引 + `AGENTS.md`，此后**只有 `project-init` 自己会更新它们**；`archive` / `bulk-archive` 的写入面明确排除 `docs/project/**`（`src/core/templates/workflows/spec-archive.ts` 的「归档写入面（强制）」段）。结果是文档随每次归档静默变旧，只能靠人工再跑一次 `project-init` 才对齐。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TS + Node CLI；单一真源清单；维度覆盖 |
| `AGENTS.md` | always | 是 | 已读 | 模板改动须 `pnpm build && pnpm generate:skills`；技能尺寸双预算；单一真源 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 Markdown；就绪门五判定；终检顺序 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测；设计先行；配置回写逐行段替换 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest；防漂移测试改产物不改测试 |
| `CLAUDE.md` | always | 否 | — | 不存在（合法终态） |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读 | ok | 单一真源、状态机 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读 | ok | 命令层薄内核层厚 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok | 契约增量字段 |
| `.iagent/skills/integration.md` | integration | 是 | 已读 | ok | 子进程唯一落点 |
| `.iagent/skills/testing.md` | testing | 是 | 已读 | ok | 防漂移测试改产物不改测试 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读 | ok | 快照生成 |

覆盖：`projectType=cli-tool`｜expected 6｜missing 0｜notApplicable 1（frontend）｜legacy 0。

## 提示词基线 (Prompt Baseline)

**原始提示词**：优化 archive、bulk-archive 归档能力，归档时需要同步更新 project-init 初始化时生成的项目、docs 文档，防止新增功能，已有文档历史脱离。

**提示词校验结论**：Goal（归档时同步文档）✅、Object（archive / bulk-archive + docs/project + AGENTS.md）✅、Scope ⚠️（未说明是「全量重跑 project-init」还是「增量对齐」）、Ambiguity ⚠️（"项目、docs 文档" 是否含 `openspec/CONTEXT.md`？`docs/project/README.md` 索引是否单独处理？）。判定为**软不明确**，由 grill 批量 1 收敛。

**确认后的提示词基线**：在 `archive` / `bulk-archive` 归档收尾新增「docs 对账」检查点：对 `docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md` 与 `AGENTS.md` 做**轻量、幂等、只核可机械验证项**的增量核对（命令数 / 测试规模 / 清单条目 / 本次新增能力条目），无差异零改动；失败记 WARN 不阻断；bulk-archive 归批后单点。不新增 CLI 命令，不重跑 `project-init`。

### L4 一致性检查（自动直通）

- D1（三份 + AGENTS.md）与 D6（写入面逐条列举）自洽：白名单与前者的枚举一一对应，无通配。
- D2（只核机械项）与 D3（幂等）自洽：机械项可复算，重复执行必得同结论，故「无差异零改动」可判定。
- D5（不加 CLI）与 D2（模板正文为唯一执行落点）自洽；也解释了为何 D7 只能用 WARN 而非 exit code —— 模板正文没有退出码概念，只能靠报告。
- D8（批后单点）与 bark-archive 既有 a.5 CONTEXT 串行化同构，无新机制。
- D9（人工域保真）与 `project-init` 的既有「人工域逐字保留」同源。
- 与既有规格无冲突：`openspec/specs/doctor-health-check/spec.md:41` 的「文档事实与实测一致」是**体检口径**（doctor 报告不一致），本次新增的是**归档口径**（归档时主动对齐），两者互补而非重复 —— 但需在规格里显式说明边界，避免被读成同一要求的两处实现。

## Analysis

### 事实取证（只读）

**1. 归档当前只写三类位置，明确排除 docs**

`src/core/templates/workflows/spec-archive.ts` 的「归档写入面（强制）」：
> 归档时本技能只允许写入 `openspec/specs/**`、`openspec/CONTEXT.md`、根入口（仅月份链接与全局统计更新）与当月月度索引（纯追加）。`openspec/changes/**` 只允许整目录移动。

`docs/project/**`、`AGENTS.md` 不在写入面内 —— 这是设计上的显式排除，不是遗漏。

**2. `project-init` 是唯一维护者，但它不是归档流程的一部分**

`openspec/specs/doctor-health-check/spec.md:41`「文档事实与实测一致」要求文档中的可机械核对数字与实际一致，但该要求挂在 `doctor-health-check` 能力下，**没有对应到归档流程**。

**3. 已经发生漂移（实测）**

| 项 | 文档声明 | 实测 |
| :--- | ---: | ---: |
| 测试文件数 | 109（`docs/project/README.md:45`、`技术框架.md:63`、`技术框架.md:111`） | **112** |
| 最近一次全量对齐 | HEAD `35b8169`（`docs/project/README.md:3`） | 之后已有 4 个提交（`c280f77` / `68887f1` / `c1582a3` / `21e498f`） |

`c280f77`（声明对账 + `--prune`）与 `c1582a3`（字符预算 24,000）两轮功能新增，**`docs/project/modules/模块与功能点.md` 未记录 `declarationAudit` / `--prune`**（`AGENTS.md:320` 已补 24,000，但 modules 文档未补）。

**4. CONTEXT.md 与 docs/project 是两套东西，归档只同步前者**

- `openspec/CONTEXT.md`：领域**术语表**，归档 4.5 已强制同步（只取 `exploration.md` 术语表）。
- `docs/project/**`：**架构 / 模块 / 数据库 / API / 安全**五类知识文档，归档完全不管。

两者语义不同，不能用 4.5 的同步逻辑覆盖 docs。

**5. 归档已有 4.5/4.6/4.7 三个"归档前同步"检查点，模式成熟**

- 4.5 CONTEXT.md 同步
- 4.6 CodeGraph 能力探测
- 4.7 探索记忆同步

三者共同的模式：**归档前检查 → 增量同步 → 失败记 WARN 不阻断**。docs 同步可以复用同一模式，无需发明新机制。

**6. `bulk-archive` 是并行单元结构，doc 同步需考虑单点写入**

`spec-bulk-archive` 对每个变更并行处理（≤3 并行单元），但 `CONTEXT.md` 同步是 a.5 单步串行。docs 同步若按变更并行写同一份 `docs/project/modules/模块与功能点.md` 会冲突，须归到批后单点。

**7. `project-init` 的文档生成成本很高，不适合归档内重跑**

`project-init` 的第 7 步是五类语义扫描 + 逐份确认 + `iagent-feature-doc` 委派，归档内无法承担（且会引入用户停点，违反自动归档语义）。

### 关键判断

归档要做的不是「重跑 project-init」，而是**在归档收尾对 docs 做一次轻量增量核对**：只核可机械验证的项（数字 / 清单 / 新增能力条目），不做全量语义重扫。

## Codebase Findings

### Discovered Files
- `src/core/templates/workflows/spec-archive.ts`: 归档技能模板；写入面约束在「归档写入面（强制）」段；4.5/4.6/4.7 是既有同步检查点模式
- `src/core/templates/workflows/spec-bulk-archive.ts`: 批量归档；a.5 是 CONTEXT 同步单点
- `src/core/spec/archive.ts`: CLI 侧归档只做状态检查 + 目录移动（`previewArchive` / `executeArchive`），不含文档同步
- `openspec/specs/doctor-health-check/spec.md:41`: 「文档事实与实测一致」要求（当前挂错能力）
- `docs/project/README.md` / `docs/project/architecture/技术框架.md` / `docs/project/modules/模块与功能点.md`: 实际漂移载体
- `src/core/templates/workflows/project-init.ts`: 文档生成源（第 7 步五类扫描 + 第 8 步 AGENTS.md）

### Identified Symbols
- 归档写入面约束（`src/core/templates/workflows/spec-archive.ts`，字面量「归档写入面（强制）」）
- `previewArchive` / `executeArchive`（`src/core/spec/archive.ts:38` / `:66`）
- `runDoctor`（`src/core/doctor.ts:188`）：未来可扩展为文档漂移体检

### Pattern Matches
- 「归档前同步检查点」模式：4.5 CONTEXT / 4.6 CodeGraph / 4.7 探索记忆 —— 均为「检查 → 增量同步 → 失败 WARN 不阻断」

## 功能流程图

```mermaid
flowchart TD
  N1[N1 归档前：变更制品就绪] --> N2[N2 delta spec 同步]
  N2 --> N3[N3 CONTEXT.md 术语同步 4.5]
  N3 --> N4[N4 CodeGraph 探测 4.6]
  N4 --> N5[N5 探索记忆同步 4.7]
  N5 --> N6{docs/project 存在?}
  N6 -->|否| N6W[N6W 记 WARN 跳过]
  N6 -->|是| N7[N7 实测机械项：命令数 / 测试规模]
  N7 --> N8[N8 与三份文档 + AGENTS.md 比对]
  N8 --> N9{有差异?}
  N9 -->|否| N10[N10 零改动]
  N9 -->|是| N11[N11 增量改写差异项]
  N11 --> N12{写入失败?}
  N12 -->|是| N12W[N12W WARN 不阻断]
  N12 -->|否| N10
  N10 --> N13[N13 目录移动 / 归档索引]
  N6W --> N13
  N12W --> N13
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 归档前置：制品完成度与任务进度检查 | `iagent spec archive` / 归档技能启动 | `src/core/spec/archive.ts:38`（previewArchive） | 制品未完成 → 告警但继续 |
| N2 | delta spec 同步（确定性内核） | 归档前 | `src/core/spec/specs-apply.ts:1081`（runSpecSync） | 冲突 → 修复后重跑（≤3） |
| N3 | CONTEXT.md 术语同步 | 归档前 | `src/core/templates/workflows/spec-archive.ts:159`（4.5） | 术语表缺失 → WARN 跳过 |
| N4 | CodeGraph 能力探测 + 锁阶梯 | 归档前 | `src/core/templates/workflows/spec-archive.ts:185`（4.6） | 三通道全失败 → 跳过全部 CodeGraph 步骤 |
| N5 | 探索记忆同步到能力规格 | 归档前 | `src/core/templates/workflows/spec-archive.ts:209`（4.7） | 无探索文件 → 跳过 |
| N6 | 判定 `docs/project/` 是否存在 | N5 之后 | `docs/project/README.md` | 不存在 → N6W |
| N7 | 实测机械项：`iagent --help` 命令数、`test/*.test.ts` 文件数、vitest 用例数 | N6 为是 | [新建] 归档技能新增 4.8 步骤 | 实测失败 → WARN 跳过该项 |
| N8 | 与三份文档 + `AGENTS.md` 比对清单/数字/新增条目 | N7 之后 | `docs/project/modules/模块与功能点.md`、`docs/project/architecture/技术框架.md`、`docs/project/README.md`、`AGENTS.md` | 文档不可读 → WARN 跳过该份 |
| N9 | 判定是否存在差异 | N8 之后 | [新建] 同 N8 | — |
| N10 | 无差异：零改动（不改时间戳/格式） | N9 为否 | [新建] 幂等语义 | — |
| N11 | 增量改写差异项（人工域区间逐字保留） | N9 为是 | [新建] 增量改写 | 人工域破损 → 取保留侧 |
| N12 | 判定写入是否失败 | N11 之后 | — | 失败 → N12W |
| N12W | 记 WARN，继续归档 | N12 为是 | 与 4.5/4.6/4.7 同语义 | — |
| N13 | 目录移动 + 归档索引维护 | N10 / N6W / N12W 之后 | `src/core/spec/archive.ts:66`（executeArchive） | 目标名冲突 → 唯一化后缀 |

> 本次变更新增 N6-N12W 一组节点（归档技能 4.8「docs 对账」）；N1-N5、N13 行为不变。

## Questions

（grill 答复累积于此）

## 术语表 (NEW)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 文档漂移 | `docs/project/**` 或 `AGENTS.md` 中的数字 / 清单 / 能力条目与当前代码不符 | 文档过期（口语） |
| 文档对账 | 归档收尾对文档做的轻量增量核对（只核可机械验证项） | 文档同步（易与 CONTEXT.md 同步混淆） |

## 架构决策 (NEW)

无 ADR（尚未确认是否触及不可逆决策）。

## Decisions

- **D1 对账范围：三份文档**。`docs/project/README.md`（索引）、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md`。排除 `database/` / `api/`（本项目不适用）、排除 `security/安全规范.md`（无机械可核项）。`AGENTS.md` 由 D4 单独纳入。
- **D2 对账深度：只核可机械验证项**。① CLI 顶层命令数（`iagent --help` 实测）；② `test/*.test.ts` 文件数与 vitest 用例数；③ 模块清单 / 命令清单中的条目名集合；④ 本次变更新增的公共能力条目（命令 / 模块 / 技能模板）。MUST NOT 做全量语义重扫，MUST NOT 重跑 `project-init` 的五类扫描。
- **D3 触发条件：每次归档都核，幂等**。只有在实测值与文档不符、或本次变更引入了文档未记录的新条目时才写入；无差异时零改动（MUST NOT 仅因「核对过」而改写时间戳或格式）。
- **D4 `AGENTS.md` 纳入**：只核其「仓库地图」的模块清单与「修改守则」条目是否覆盖本次新增能力面；MUST NOT 重写既有守则措辞。
- **D5 无 CLI 确定性通道**：本次只在技能模板正文 + 规格约束层面落地，不新增 `iagent docs --check` 一类命令。理由：避免范围膨胀；`doctor` 已有只读体检模式，docs 漂移可后续单独评估。**对账口径以模板正文为唯一执行落点**（与 4.5/4.6/4.7 同构）。
- **D6 写入面修正**：把 `docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md` 与 `AGENTS.md` 加入归档写入面白名单（逐条列举，MUST NOT 用 `docs/project/**` 通配）；其余 `docs/project/**` 与所有非白名单路径仍排除。
- **D7 失败语义与 4.5/4.6/4.7 一致**：对账失败 / 文件不可读记 WARN 并继续归档，MUST NOT 阻断。
- **D8 bulk-archive 批后单点**：多变更并行单元 MUST NOT 各自写 docs；由批后单点在全部变更归档完成后统一对账一次（与 a.5 的 CONTEXT 同步串行化同构）。
- **D9 人工域保真**：文档中的 `<!-- 人工域:开始 -->` / `<!-- 人工域:结束 -->` 区间 MUST 逐字保留；无标记时按普通文本处理（MUST NOT 为此报错）。

## 硬约束 (NEW)

- 对账范围 SHALL 只含 `docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md` 三份 + `AGENTS.md` — source: D1 / D4
- 对账深度 SHALL 限于可机械验证项（命令数 / 测试规模 / 清单条目 / 新增能力条目），MUST NOT 全量语义重扫 — source: D2
- 无差异时 MUST NOT 改写文件（含时间戳） — source: D3
- 归档写入面白名单 MUST NOT 使用 `docs/project/**` 通配 — source: D6
- 对账失败 MUST 记 WARN 不阻断归档 — source: D7
- bulk-archive MUST 在批后单点执行一次对账，并行单元 MUST NOT 各自写 docs — source: D8
- 人工域区间 MUST 逐字保留 — source: D9
- 本次 MUST NOT 新增 `iagent docs` 类 CLI 命令 — source: D5

## 边界场景 (NEW)

- B-1：归档变更未触及任何文档所覆盖的范围（如纯测试修复）→ 对账无差异，零改动
- B-2：`docs/project/` 不存在（项目未跑过 project-init）→ 跳过并记 WARN，MUST NOT 创建
- B-3：变更新增了 CLI 命令 / 模块 → modules 文档补条目、技术框架补模块、README 索引核对
- B-4：变更改变了测试规模 → 技术框架与 README 的数字需更新
- B-5：人工域内容（`<!-- 人工域:开始 -->` 区间）→ 逐字保留
- B-6：bulk-archive 多变更并行 → docs 写入归批后单点
- B-7：文档对账失败 → WARN 不阻断归档（与 4.5/4.6/4.7 同语义）
- B-8：`AGENTS.md` 只核模块清单与守则覆盖面，不改既有措辞
- B-9：文档中的数字声明无法实测（如 CI 相关）→ 标「未确认」跳过，MUST NOT 臆测

## Scope Changes (NEW)

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---|---|---|---|
| 2026-12-13 | — | — | — |

## Pending (enhanced)

### For Phase 2 Impact Analysis
- 归档写入面约束（`src/core/templates/workflows/spec-archive.ts`）- Priority: HIGH
- `spec-bulk-archive` a.5 单点同步模式（`src/core/templates/workflows/spec-bulk-archive.ts:188`）- Priority: HIGH
- 「文档事实与实测一致」要求（`openspec/specs/doctor-health-check/spec.md:41`）- Priority: MEDIUM
- `executeArchive`（`src/core/spec/archive.ts:66`）- Priority: LOW（CLI 侧不含文档逻辑）

### Unresolved Decisions
- [待确认] 对账范围：哪些文档纳入（五类全量？还是只 modules + 技术框架？）
- [待确认] 对账深度：只核数字/清单，还是也核能力条目（新增模块/命令）
- [待确认] 触发条件：每次归档都核，还是只在变更触及相关范围时核
- [待确认] `AGENTS.md` 是否纳入
- [待确认] 是否同步提供 CLI 确定性通道（如 `iagent docs --check`）供 doctor 复用
