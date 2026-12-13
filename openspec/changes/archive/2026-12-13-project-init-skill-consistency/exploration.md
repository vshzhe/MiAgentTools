## Background

用户主题（原文）：检查 project-init 自动生成 SKILL 能力，检查业务逻辑、配置、功能一致性是否完整；实际生成 SKILLS 文件目录与 config.yaml 内容不一致。

观察到的现象：
- `.iagent/config.yaml` 的 `skills:` 段声明 `backend: [backend-design, backend-implement]` 与 `project: [domain, architecture, data-contracts, integration, testing, build-release]`。
- 实际 `.iagent/skills/` 目录只有 6 个维度文件：`architecture.md` / `build-release.md` / `data-contracts.md` / `domain.md` / `integration.md` / `testing.md`。
- `backend-design` / `backend-implement` 两个声明在磁盘上没有对应文件。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TypeScript 5.9 + Node ≥20.19 CLI；16 命令；单一真源清单（技能 ID / 8 维度 / 评分 / 审查维度 / 锁判定 / 教训协议） |
| `AGENTS.md` | always | 是 | 已读 | 修改守则：改模板须 `pnpm build && pnpm generate:skills`；维度化蒸馏规则；存量侧别技能归 legacy 不删除；config 回写逐行段替换 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 Markdown；就绪门五判定；终检顺序 partial → ready → strict → handoff |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测；设计先行；配置回写逐行段替换；单一真源 |
| `CLAUDE.md` | always | 否 | — | 不存在（合法终态） |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读 | ok（评分 100） | 技能 ID 派生 / 类型体系 / 教训三态机 / 锁状态机 / 变更状态 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读 | ok（评分 100） | 命令层薄内核层厚；`src/core` 不得依赖命令层；单一真源 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok（评分 100） | 基线 v3 读写兼容；`--json` 增量字段；主规格合并只经 spec sync |
| `.iagent/skills/integration.md` | integration | 是 | 已读 | ok（评分 100） | 子进程唯一落点；runner 注入；降级不阻断 |
| `.iagent/skills/testing.md` | testing | 是 | 已读 | ok（评分 100） | Vitest；主目录沙箱；防漂移测试改产物不改测试 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读 | ok（评分 100） | build.js 清理 + tsc；快照生成；版本判定单一源 |
| `backend-design` / `backend-implement` | — | 否 | — | null | 声明存在但文件缺失（legacy 侧别技能名） |

覆盖缺口（`iagent skills --json`）：`projectType=cli-tool`，`expected`=6 个维度，`missing=[]`，`notApplicable=[frontend]`，`legacy=[backend-design, backend-implement]`，notice：「维度「service」为条件适用但未生成：请确认已有探测依据（非阻断）」。

## 提示词基线 (Prompt Baseline)

**原始提示词**：检查 project-init 自动生成 SKILL 能力，检查业务逻辑、配置、功能一致性是否完整；实际生成 SKILLS 文件目录与 config.yaml 内容不一致（附 config.yaml 的 skills 段原文）。

**优化后提示词**（推断项标 [推断]，未知项标 [待确认]）：

> 审计 `project-init` 第 11 步「项目维度技能蒸馏」在**声明集 ↔ 磁盘集**上的一致性，并修复三层缺陷：
> 1. **业务逻辑**：`registerSkillInConfig` 只追加不清理；`writeSkillsToConfig` 整段替换；模板 11.6 同时描述两种语义 [推断：矛盾]。
> 2. **配置**：本机 `.iagent/config.yaml` 声明 8 条、磁盘 6 条 —— `backend-design` / `backend-implement` 属维度化之前的侧别技能名，文件不存在。
> 3. **功能**：`iagent skills` / `doctor` 只能看到「声明→文件」方向；「文件→声明」方向不可见。
>
> 期望终态 [待确认]、修复载体 [待确认]、反向漂移是否纳管 [待确认]、验收标准 [待确认]。

**优化说明**：原始输入给出了现象与配置原文，但未给出「期望终态 / 修复载体 / 是否处理反向漂移 / 验收标准」四项，故按不明确处理；优化未新增用户未提出的需求，仅把已观察到的三层缺陷显式化。

**确认后的提示词基线**：审计并修复 `project-init` 第 11 步在「config `skills:` 声明集 ↔ `.iagent/skills/` 磁盘集」上的一致性缺陷：① 新增确定性对账（`declarationAudit` 增量字段 + `doctor` 双层告警）；② 新增受守护的 `--prune` 只接受缺失声明；③ 模板 11.6 消费对账结论并逐份确认；④ 修复写回语义分裂（追加式 / 整段替换）与模板措辞矛盾；⑤ 反向漂移（文件未声明）只报告不登记；⑥ 本机 2 条残留声明经逐份确认后清理。存量侧别技能**文件**不删除。

### L4 一致性检查（自动直通）

读取全部已确认决策后逐对扫描 → 0 个硬冲突：
- D2（逐份确认移除声明）与 D7（prune 只接受缺失声明）方向一致，前者是流程语义、后者是程序守护。
- D3（CLI 对账）+ D5（反向只报告）与 D6 验收（两份计数为空即一致）自洽 —— 注意：只有 `missing` 需要清零，`undeclared` 是否清零取决于用户是否登记自建文件，故验收口径写为「用户明确选择登记后才视为一致」。
- D2「文件不删除」与 ADR-0006「禁令只约束文件」无冲突：ADR 只澄清适用范围，不削弱禁令。
- 与既有代码无冲突：`collectProjectSkills` 只遍历 config，新增 `scanSkillFiles` 是**新增**方向，不改变既有输出语义（D4 约束）。

## 决策树（1.3.1）

```
D1 期望终态（声明集如何与磁盘集对齐）
├── D2 缺失声明的处置（自动清理 / 仅报告 / 逐份确认）
├── D3 修复载体（CLI 确定性通道 / 模板约定 / 两者）
│   └── D4 对账字段形状（--json 增量字段名与语义）
├── D5 反向漂移（目录有文件但未声明）是否纳管
└── D6 验收标准（doctor 0 warning / 对账字段为空 / 测试覆盖）
```

## 功能流程图

<!-- 1.5.5 强制产出：待 grill 完成后填写并经流程最终确认门确认 -->

## Analysis

### Deep Analysis Trigger
- Triggered: Yes
- Reason: 输入含「检查…一致性是否完整」，属对既有实现的行为审计（修改既有代码判断）
- Scope: `src/core/templates/workflows/project-init.ts`（第 11 步注册）、`src/core/project-config.ts`（`registerSkillInConfig` / `writeSkillsToConfig` / `readSkillsSection`）、`src/core/project-skills.ts`（`collectProjectSkills` / `rebuildCoverage` / `collectAllEntries`）、`src/core/skill-coverage.ts`（`reconcileCoverage` / `reviewCoverage` / `classifySkillDimension`）、`src/core/doctor.ts`（missing-project-skill）

### 一致性矩阵（三层缺陷对照）

| 层 | 期望 | 现状 | 证据 |
| :--- | :--- | :--- | :--- |
| 声明 → 文件 | 每条声明都能解析到文件 | 8 条声明中 2 条解析为 `exists=false` | `iagent skills --json`（`backend-design` / `backend-implement`） |
| 文件 → 声明 | 每个维度技能文件都被声明 | 6 个文件均已声明，当前无反向漂移 | `.iagent/skills/` 与 config `project` 组逐项比对 |
| 写回语义 | 单一语义 | 追加式（`registerSkillInConfig`）与整段替换式（`writeSkillsToConfig`）并存 | `src/core/project-config.ts:1378` / `src/core/project-config.ts:1353` |
| 模板措辞 | 与实现语义一致 | 11.6 同时写「统一写 skills 段」与「逐行段替换、保留未知段」，两者冲突 | `src/core/templates/workflows/project-init.ts:392` |
| 覆盖复核 | legacy 只表「存量且存在」 | `classifySkillDimension` 不看存在性，缺失文件也计入 legacy | `src/core/skill-coverage.ts:642` |
| 可见性 | 两方向不一致都可观察 | 仅「声明→文件」有 `doctor` warning；反向不可见 | `src/core/doctor.ts:267` vs `src/core/project-skills.ts:665` |

### 根因链（证据）

1. **历史演进**：维度化改造（ADR-0005）把产物命名从 `<side>-design.md` / `<side>-implement.md` 切到 `<dimension>.md`，但 `skills:` 段的存量条目被「MUST NOT 删除或改写存量侧别技能」这条正确规则**连带保护**了 —— 该规则面向**文件**，被误用到了**配置声明**（`src/core/templates/skill-distill.ts` 的 `SKILL_DISTILL_EXISTING_HANDLING`）。
2. **写回语义分裂**：`registerSkillInConfig` 只追加（`src/core/project-config.ts:1388-1391`），没有对称的移除 / 对账函数；`writeSkillsToConfig` 是整段替换（`src/core/project-config.ts:1353`），但 project-init 模板从未调用它做对账。
3. **对账缺口**：`reconcileCoverage` 只对账**覆盖清单**（`.iagent/skill-coverage.json`），不对账 **config 声明**；`reviewCoverage` 把缺失文件归 legacy 而非疑似漂移（`src/core/skill-coverage.ts:646-649`）。
4. **测试盲区**：`test/project-skill-templates.test.ts:81` 只断言模板含 `skills:` 与 `幂等` 字样；`test/project-config-skills.test.ts` 未覆盖「缺失声明」与「反向漂移」两类场景。

### 本机事实（只读取证）
- config `skills:` 段：`backend: [backend-design, backend-implement]` + `project: [domain, architecture, data-contracts, integration, testing, build-release]`。
- `.iagent/skills/`：6 个文件，全部 `validation.status=ok`，评分 100。
- `iagent skills --json`：`missing=[]`、`legacy=[backend-design, backend-implement]`、notice 提示 `service` 条件适用未生成。
- `iagent doctor`：0 error / 2 warning / 1 info（2 条均为 `missing-project-skill`）。

## Codebase Findings

### Discovered Files
- `src/core/templates/workflows/project-init.ts`: 第 11 步「项目维度技能蒸馏」编排协议（注册在 11.6，`src/core/templates/workflows/project-init.ts:392`）
- `src/core/project-config.ts`: `registerSkillInConfig`（追加式、幂等）`src/core/project-config.ts:1378`；`writeSkillsToConfig`（整段替换）`src/core/project-config.ts:1353`；`readSkillsSection` `src/core/project-config.ts:774`；`normalizeSkillEntry` `src/core/project-config.ts:752`
- `src/core/project-skills.ts`: `collectAllEntries` `src/core/project-skills.ts:665`（只遍历 config 声明，不遍历目录）；`rebuildCoverage` `src/core/project-skills.ts:697`；`collectProjectSkills` `src/core/project-skills.ts:753`
- `src/core/skill-coverage.ts`: `classifySkillDimension` `src/core/skill-coverage.ts:642`（legacy 名称优先归 legacy）；`reviewCoverage` `src/core/skill-coverage.ts:658`；`reconcileCoverage` `src/core/skill-coverage.ts:457`
- `src/core/doctor.ts`: `missing-project-skill` warning `src/core/doctor.ts:267`
- `test/project-skill-templates.test.ts`: 第 11 步正文断言（仅断言 `skills:` 与 `幂等` 字样，不断言「声明与磁盘一致」）
- `test/project-config-skills.test.ts`: `registerSkillInConfig` 追加 / 幂等用例；未覆盖「声明存在但文件缺失」的清理语义

### Identified Symbols
- `registerSkillInConfig` (`src/core/project-config.ts:1378`): 只追加、从不移除缺失条目 → 存量声明永续
- `writeSkillsToConfig` (`src/core/project-config.ts:1353`): 整段替换为传入分组 → 若传入仅本次生成分组，会丢弃未传入的声明
- `collectAllEntries` (`src/core/project-skills.ts:665`): 枚举来源仅为 config 声明；目录中未被声明但存在的文件不进入输出
- `reviewCoverage` (`src/core/skill-coverage.ts:658`): `legacy` 判定只看名称 / frontmatter，**不看存在性**；声明缺失文件仍计入 legacy
- `doctor` `missing-project-skill` (`src/core/doctor.ts:267`): 唯一对外暴露该不一致的只读通道

### Pattern Matches
- 追加式配置写回：`registerSkillInConfig`（模板第 11 步 6 与两个生成侧「独立调用」分支共用）
- 整段替换式配置写回：`writeSkillsToConfig`（生成侧注册双态与旧实现共用），与追加式语义并存 → 同一段存在两种写回语义

### 关键事实（证据）
1. `project-init` 模板 11.6 写「全部维度完成后由本步骤统一写 `.iagent/config.yaml` 的 `skills:` 段」，但**未区分**「整段替换」与「逐组追加」；且紧接着写「逐行段替换、保留注释与未知段」——两种语义冲突（`src/core/templates/workflows/project-init.ts:392`）。
2. 规格 `openspec/specs/project-skill-distillation/spec.md`「蒸馏产物自动注册」要求「已存在的同名条目 MUST NOT 重复追加（幂等）」→ 追加语义；未规定缺失条目的处置。
3. 规格 `openspec/specs/skill-coverage-matrix/spec.md`「覆盖复核」把 legacy 定义为「不在 8 维度集合内、但存在于配置或目录的存量技能」，并 MUST NOT 计入 missing / expected。
4. 规则基线（AGENTS.md）与模板均要求「存量侧别技能 MUST NOT 删除或改写」——**未区分文件与配置声明**。
5. 现状结果：声明 8 条、磁盘 6 条；`doctor` 报 2 条 warning；`iagent skills` 把 2 条列为 legacy，不报 missing。
6. 目录中「存在但未声明」的文件不会出现在 `iagent skills` 输出（`collectAllEntries` 仅遍历 config）——反向不一致同样不可见。

## Questions

（grill 答复将累积于此）

## 术语表 (NEW)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 声明集 | `.iagent/config.yaml` 的 `skills:` 段列出的技能条目 | 配置技能 |
| 磁盘集 | `.iagent/skills/` 下实际存在的技能文件（及宿主回退目录命中项） | 实际技能 |
| 声明漂移 | 声明集与磁盘集不相等（多声明 / 少声明） | 配置不一致（口语） |

## 架构决策 (NEW)

待 grill 与方案确认后填写；当前无 ADR。

## 边界场景 (NEW)

- 声明存在但文件缺失（本次现状：`backend-design` / `backend-implement`）
- 文件存在但未声明（目录中多出的 `.iagent/skills/*.md`）
- 同名文件同时存在于 `.iagent/skills/` 与宿主目录（`.iagent` 优先）
- 用户手工新增的合法条目（不得被自动清理）
- 用户手工新增但文件尚未创建的条目（可能是「待创建」意图，不得误删）

## Decisions

<!-- 每条决策带稳定 id；已确认 -->
- **D1 期望终态**：声明集与磁盘集可**确定性对账**，不一致两侧都可见；不一致的收敛以「逐份确认」为唯一自动移除前提。终态不是「本机清干净」，而是「每次运行都能看见差异并有确定处置路径」。
- **D2 缺失声明处置**：默认只报告、永不自删；`project-init` 第 11 步对账后**逐份确认**（沿用既有「确认重新生成 / 修改 / 跳过」门语义），用户确认才移除该条声明。MUST NOT 删除或改写任何 `.iagent/skills/*.md` 文件 —— 「存量侧别技能不删除」规则**只约束文件，不约束 config 声明**（该边界由本决策显式化）。
- **D3 修复载体**：两者并行 —— ① `src/core/project-skills.ts` 新增纯函数对账 `auditSkillDeclarations`，由 `iagent skills --json` 以**增量字段** `declarationAudit` 暴露；② `project-init` 模板第 11 步消费该结论并逐份确认。对账逻辑 MUST 只有一处实现（CLI 与模板共用同一 JSON）。
- **D4 字段形状**：`declarationAudit = { missing: [{ role, name }], undeclared: [{ name, path }] }`；既有 `groups` / `coverage` 字段 MUST NOT 改语义。
- **D5 反向漂移**：纳入对账并报告（`undeclared`）；MUST NOT 自动登记到 config（可能是用户自建、暂未声明的文件，自动登记会改变加载面）。
- **D6 验收标准**：① `declarationAudit.missing=[]` 且 `undeclared=[]` 为一致；② `doctor` 对两类漂移各给出 warning（已有一类 + 新增一类）；③ 单测覆盖纯函数、CLI 字段、prune 守护与模板正文；④ 本机现状经逐份确认清理后 `doctor` 0 warning（若用户选择保留则保留 warning 并记录理由）。
- **D7 prune 守护**：`iagent skills --prune <names>` 只接受**当前解析为 `exists=false`** 的声明名；名称存在但文件存在、或名称未声明 → 拒绝并返回非零退出码（防误删有效声明）。

## 硬约束 (NEW)

- `--prune` 只接受缺失声明（解析为 `exists=false`）的名称，其余拒绝 — source: D7
- 移除声明 MUST 走逐行段替换，`skills:` 段外的注释与未知段逐字保留 — source: D3
- MUST NOT 删除或改写 `.iagent/skills/*.md` 文件 — source: D2
- 未声明文件只报告、不自动登记 — source: D5
- `declarationAudit` 为增量字段，既有 `groups` / `coverage` 形状不变 — source: D3 / D4
- 对账实现唯一落点 `auditSkillDeclarations`，CLI 与模板 MUST NOT 各自实现一套 — source: D3

## 功能流程图

```mermaid
flowchart TD
  N1[N1 枚举 config 声明] --> N2[N2 扫描磁盘技能文件]
  N2 --> N3[N3 对账声明集与磁盘集]
  N3 -->|无差异| N4[N4 输出 declarationAudit 空]
  N3 -->|声明缺失| N5[N5 输出 missing]
  N3 -->|文件未声明| N6[N6 输出 undeclared]
  N4 --> N7[N7 doctor / 文本报告]
  N5 --> N7
  N6 --> N7
  N7 --> N8{project-init 第 11 步}
  N8 -->|逐份确认移除| N9[N9 iagent skills --prune]
  N8 -->|保留| N10[N10 保留声明并记 WARN]
  N8 -->|未声明文件| N11[N11 仅报告，不登记]
  N9 -->|写回失败| N12[N12 WARN，不回滚文件]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 读取 `.iagent/config.yaml` 的 `skills:` 段并解析为角色分组 | `iagent skills` / `doctor` / project-init 第 11 步执行 | `src/core/project-skills.ts:753`（collectProjectSkills） | config 不存在 → 空集合，不报错 |
| N2 | 扫描 `.iagent/skills/` 顶层 `*.md`（排除 `README.md`）得到文件名主干 | 同上 | [新建] `scanSkillFiles`（`src/core/project-skills.ts`） | 目录不存在 → 空列表 |
| N3 | 声明集 × 磁盘集求差，输出 `missing` / `undeclared` | N1、N2 均完成 | [新建] `auditSkillDeclarations`（纯函数） | 条目归一化失败 → 跳过该条并记 WARN |
| N4 | `--json` 输出 `declarationAudit`（增量字段） | 无筛选态 | `src/commands/skills.ts:27`（buildSkillsCommand） | 写输出失败 → 非零退出码 |
| N5 | `missing` 逐条列出（角色 + 名称） | 存在声明但无文件 | [新建] 同 N3 | — |
| N6 | `undeclared` 逐条列出（名称 + 路径） | 存在文件但未声明 | [新建] 同 N3 | — |
| N7 | `doctor` 报告两类漂移；文本模式渲染对账段 | `iagent doctor` / `iagent skills` | `src/core/doctor.ts:267`（missing-project-skill） | 对账失败 → info + 跳过 |
| N8 | project-init 第 11 步读取对账结论并逐份呈现 | 第 11 步注册完成后 | `src/core/templates/workflows/project-init.ts:392` | 读取失败 → WARN 并继续 |
| N9 | 用户确认后移除单条声明 | N8 用户确认「移除」 | [新建] `removeSkillFromConfig`（`src/core/project-config.ts`）+ CLI `--prune` | 名称非缺失声明 → 拒绝（D7） |
| N10 | 用户选择保留 → 声明不动，WARN 记录 | N8 用户选择「保留 / 跳过」 | `src/core/templates/workflows/project-init.ts:392` | — |
| N11 | 未声明文件仅报告 | N6 非空 | [新建] 同 N3 | — |
| N12 | 写回失败只 WARN，不回滚 | N9 写盘失败 | `src/core/project-config.ts:1249`（replaceConfigSection） | 文件保持原样 |

> 确认后的流程图 = **流程基准**，由 propose / verify 消费；节点遗漏须回本段更新并重新确认。

## 架构决策 (NEW)

- **ADR-0006（提议）**：「存量侧别技能不删除」的边界 —— 该禁令约束**技能文件**，不约束 `config.yaml` 的**声明条目**；声明移除属配置操作，须逐份确认、可逆、可审计。满足 ADR 三条件：脱离上下文会令人意外（同一「不删除」措辞被误用到配置）、是真实权衡（自动收敛 vs 破坏性风险）、语义契约需要长期稳定。
- 若用户不接受提议，改为在探索产物与规格中记录「无 ADR」及理由。

## 边界场景 (NEW)

- **B-1 声明存在但文件缺失**（现状）：对账进 `missing`，doctor warning，project-init 逐份确认后 prune。
- **B-2 文件存在但未声明**：对账进 `undeclared`，只报告；不自动登记。
- **B-3 用户手工新增合法声明且文件已就绪**：对账两侧均命中，不报告。
- **B-4 用户手工新增声明但文件尚未创建（待创建意图）**：进 `missing`；若用户在第 11 步选择「保留」，声明不删、warning 保留。
- **B-5 prune 传入有效声明名**：拒绝并返回非零退出码（D7 守护）。
- **B-6 `skills:` 段含段内注释**：prune 逐行删除条目，注释与其它组逐字保留。
- **B-7 `.iagent/skills/` 不存在**：磁盘集为空；全部声明进 `missing`（若项目从未蒸馏则如实报告）。
- **B-8 同名文件同时存在 `.iagent/skills/` 与宿主目录**：磁盘集以 `.iagent` 为准（`resolveProjectSkillPath` 既有优先级），不重复报告。

## Scope Changes (NEW)

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---|---|---|---|
| 2026-12-13 | expand | 增加 D7 prune 守护与 ADR-0006 提议 | grill L4 发现「不删除」禁令与配置声明处置存在语义冲突，需显式裁决 |

## Pending (enhanced)

### For Phase 2 Impact Analysis
- `registerSkillInConfig` (`src/core/project-config.ts:1378`) - Priority: HIGH
- `writeSkillsToConfig` (`src/core/project-config.ts:1353`) - Priority: HIGH
- `collectAllEntries` (`src/core/project-skills.ts:665`) - Priority: MEDIUM
- `reviewCoverage` (`src/core/skill-coverage.ts:658`) - Priority: HIGH
- `project-init` 模板 11.6 (`src/core/templates/workflows/project-init.ts:392`) - Priority: HIGH

### Unresolved Decisions
- [待确认] 声明漂移的期望终态：保留 legacy 声明并显式报告 vs 自动清理缺失文件且属机器登记的 legacy 条目 vs 由用户逐份确认后清理
- [待确认] 修复载体：仅改 project-init 模板正文 vs 新增确定性 CLI（如 `iagent skills --sync-config` / `--prune-missing`）vs 两者
- [待确认] 是否处理反向漂移（目录中存在但未声明）
