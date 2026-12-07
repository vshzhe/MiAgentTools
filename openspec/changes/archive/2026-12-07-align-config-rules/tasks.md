# Tasks: align-config-rules

> 流程基准：`exploration.md` §功能流程图 N1-N16（已确认，2026-12-07）。
> 决策来源：`exploration.md` §Decisions D1-D6、§硬约束 6 条。

## 1. rules 归一化内核（解析层）

- [x] 1.1 [代码] 新增 `normalizeRuleEntry(entry: string): SkillType | null`：先 `isSkillType(entry)`；否则去 `.md` 后 `isSkillType(stem)`；否则 `ruleFileTypeFor(entry.endsWith('.md') ? entry : \`${entry}.md\`)`；`tr_*` 旧类型 id 不被接受（D1/D5） [N5]
  - 文件：`src/core/project-config.ts`
  - 验证：三形态（类型 id / stem / 带 .md）各自归一化正确；未知条目与 `tr_impl` 返回 null
  - Spec Ref：iagent-rules-config / 规则文件命名映射单一源
  - Spec Ref：iagent-rules-config / 非法规则条目诊断出口
  - Scenario Ref：iagent-rules-config / 规则文件命名映射单一源 / 语义名形态的列表项同样生效
  - Scenario Ref：iagent-rules-config / 非法规则条目诊断出口 / 旧类型 id 不被接受

- [x] 1.2 [代码] `parseProjectConfig` 的 rules 段改为逐条目 `normalizeRuleEntry` + 保序去重（首次出现）；归一化失败条目收集到 `ruleWarnings`（含原文与合法类型提示），不再静默丢弃（D1） [N4][N5][N6][N7]
  - 文件：`src/core/project-config.ts`
  - 验证：`coding-rules` / `testing-rules` / `spec` 解析为 `['impl','test','spec']`；`impl` + `coding-rules` 去重为一项
  - Spec Ref：iagent-rules-config / 规则文件命名映射单一源
  - Scenario Ref：语义名形态的列表项同样生效
  - Scenario Ref：两种形态并存按首次出现去重

- [x] 1.3 [代码] `ResolvedProjectConfig` 新增 `ruleWarnings: string[]`，由 `readProjectConfig` 透传（仿 `compileCheckWarnings`）；`missingRuleFiles` 判定逻辑不变（D1） [N8][N9]
  - 文件：`src/core/project-config.ts`
  - 验证：无非法条目时为空数组；有非法条目时逐条一行
  - Spec Ref：iagent-rules-config / 非法规则条目诊断出口
  - Scenario Ref：未知条目 WARN 且保留原文

## 2. config rules 对齐原语

- [x] 2.1 [代码] 新增 `writeRulesToConfig(projectRoot, types: SkillType[])`：复用 `replaceConfigSection` + `findListSectionEnd` 写回 `rules:` 段，不重新序列化 YAML（D2） [N12]
  - 文件：`src/core/project-config.ts`
  - 验证：只替换 `rules:` 段头与列表体，注释与其它段逐字保留
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：缺失类型被追加且保留既有条目

- [x] 2.2 [代码] 新增 `alignRulesInConfig(projectRoot): { state: 'unchanged' | 'aligned' | 'failed'; added: SkillType[]; warnings: string[] }`：读原文 → 归一化 → 求缺失的管理型三类型（`impl`/`test`/`spec`）→ 无缺失为 `unchanged`（零写入）；有缺失则**在既有条目末尾追加**并写回（D2） [N11][N12][N13]
  - 文件：`src/core/project-config.ts`
  - 验证：已全覆盖时文件字节不变；缺失时只追加不重排；写失败返回 failed + WARN
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：语义名形态已覆盖时为空操作
  - Scenario Ref：对齐幂等

- [x] 2.3 [代码] `ensureProjectConfig` 的 exists 分支在 `repairRuleFiles` 之后调用 `alignRulesInConfig`，把结果并入返回结构（新增 `ruleAlign` 字段）（D2/D6） [N11][N12]
  - 文件：`src/core/project-config.ts`
  - 验证：exists 分支返回 `ruleAlign`；created 分支不调用（新建模板已是规范形态）
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：缺失类型被追加且保留既有条目

- [x] 2.4 [代码] `src/commands/update.ts` 在 `repairRuleFiles`（0.3 步）之后接入 `alignRulesInConfig` 并纳入 update 结果（新增字段），保持「legacy 迁移最先、修复后读 config」既有顺序（D2） [N3][N11][N12]
  - 文件：`src/commands/update.ts`
  - 验证：update 对已对齐 config 零写入；对缺失类型追加
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：语义名形态已覆盖时为空操作

## 3. 诊断出口（config show）

- [x] 3.1 [代码] `runConfigShow` 在 `rules:` 行之后逐条输出 `ruleWarnings`（仅非空时输出，保持既有输出在无告警时逐字不变）（D1） [N7][N10]
  - 文件：`src/commands/config.ts`
  - 验证：本仓 config（语义名三类型）无告警且显示 `rules: impl, test, spec`；含 `custom-rule` 时输出告警行
  - Spec Ref：iagent-rules-config / 非法规则条目诊断出口
  - Scenario Ref：未知条目 WARN 且保留原文

## 4. 默认模板与契约表述

- [x] 4.1 [代码] `defaultConfigFileContent()` 的 `rules:` 保持 `impl` / `test` / `spec`，注释补充「也可写语义名（coding-rules / testing-rules），两者等价」；`# 引用 rules/ 目录下的规则文件` 块注释同步（D3） [N2]
  - 文件：`src/core/project-config.ts`
  - 验证：`parseProjectConfig(defaultConfigFileContent()).rules` 仍为 `['impl','test','spec']`
  - Spec Ref：iagent-rules-config / init 生成蒸馏规则
  - Scenario Ref：新装 config 的 rules 声明可解析

- [x] 4.2 [代码] `ensureProjectConfig` 与 `iagent-rules-config` 相关的既有注释 / 文档字符串收窄为「config.yaml 除 `rules:` 段外逐字保留，rules 段仅做非破坏对齐」（D4） [N1][N11]
  - 文件：`src/core/project-config.ts`
  - 验证：注释与实现一致；无「整体逐字保留」的过时声明
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：语义名形态已覆盖时为空操作

## 5. project-init 技能步骤

- [x] 5.1 [代码] `project-init` 模板新增 Step 10.5「config rules 对齐」：核对 → 缺失追加 → 空操作报告 → 失败 WARN 非阻断；编号与后续「Step 11 技能蒸馏」衔接（D6） [N14][N15][N16]
  - 文件：`src/core/templates/workflows/project-init.ts`
  - 验证：正文含 Step 10.5 且与 `writeRulesToConfig` 同源表述；主文件行数 ≤ 500
  - Spec Ref：project-init-rule-distill / config rules 对齐步骤
  - Scenario Ref：语义名已覆盖时为空操作
  - Scenario Ref：缺类型时追加且保留既有条目
  - Scenario Ref：写入失败非阻断

- [x] 5.2 [代码] `project-init` Step 10 的触发顺序说明更新为「文档 → AGENTS.md → context → rules → config rules 对齐 → 技能蒸馏」 [N14][N16]
  - 文件：`src/core/templates/workflows/project-init.ts`
  - 验证：顺序表述与 Step 编号一致
  - Spec Ref：project-init-rule-distill / 规则蒸馏步骤（文档完成时点触发）
  - Scenario Ref：文档完成时点触发蒸馏

- [x] 5.3 [代码] 执行 `pnpm build && pnpm generate:skills` 重新生成 `skills/` 快照 [N14]
  - 文件：`skills/iagent-project-init/SKILL.md`（生成物）
  - 验证：`test/skills-parity.test.ts` 通过
  - Spec Ref：project-init-rule-distill / config rules 对齐步骤
  - Scenario Ref：缺类型时追加且保留既有条目

## 6. 文档同步

- [x] 6.1 [使用说明] `README.md`：rules 示例保留类型 id，补充「语义名写法等价（`coding-rules` / `testing-rules`）」与「config.yaml 除 rules 段外逐字保留」表述
  - 文件：`README.md`
  - 产出：`README.md`（原地更新）
  - 验证：示例与 `defaultConfigFileContent()` 一致
  - Spec Ref：iagent-rules-config / 规则文件命名映射单一源
  - Scenario Ref：语义名形态的列表项同样生效

- [x] 6.2 [使用说明] `docs/getting-started.md`：rules 示例补充形态说明
  - 文件：`docs/getting-started.md`
  - 产出：`docs/getting-started.md`（原地更新）
  - 验证：示例与 canonical 一致
  - Spec Ref：iagent-rules-config / 规则文件命名映射单一源
  - Scenario Ref：语义名形态的列表项同样生效

- [x] 6.3 [使用说明] `docs/project/security/安全规范.md`：`rules` 键说明补充「类型 id（canonical）/ 语义名（兼容）」与对齐行为
  - 文件：`docs/project/security/安全规范.md`
  - 产出：`docs/project/security/安全规范.md`（原地更新）
  - 验证：配置约定表与实现一致
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：未知条目保留且不参与覆盖判定

- [x] 6.4 [使用说明] `AGENTS.md`：补充「rules 条目形态」与「config 除 rules 段外逐字保留」的项目约定
  - 文件：`AGENTS.md`
  - 产出：`AGENTS.md`（原地更新）
  - 验证：表述与 `project-config.ts` 实现一致
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：缺失类型被追加且保留既有条目

## 7. 测试

- [x] 7.1 [测试][单元][P0] 归一化与解析：三形态归一化、并存去重、未知条目 WARN、`tr_*` 拒绝、旧类型 id 不生效
  - 文件：`test/project-config-rules-normalize.test.ts`
  - 验证：`pnpm test test/project-config-rules-normalize.test.ts` 全绿
  - Spec Ref：iagent-rules-config / 规则文件命名映射单一源
  - Scenario Ref：语义名形态的列表项同样生效
  - Scenario Ref：两种形态并存按首次出现去重

- [x] 7.2 [测试][单元][P0] 对齐内核：已覆盖零写入（字节断言）、缺失追加且保序、未知条目保留、幂等两次字节一致、只读目录失败非阻断、rules 段缺失时追加规范段、声明缺失文件不被删除、语义名文件读取链路仍生效
  - 文件：`test/project-config-rules-align.test.ts`
  - 验证：`pnpm test test/project-config-rules-align.test.ts` 全绿
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：语义名形态已覆盖时为空操作
  - Scenario Ref：缺失类型被追加且保留既有条目
  - Scenario Ref：未知条目保留且不参与覆盖判定
  - Scenario Ref：对齐幂等
  - Scenario Ref：写入失败非阻断
  - Scenario Ref：rules 段缺失时追加规范段
  - Scenario Ref：声明缺失文件不被对齐删除

- [x] 7.3 [测试][功能][P1] init / update 端点与既有规则文件能力回归：created 分支写类型 id 且解析三类生效；exists 分支对齐；update 接入后同样幂等；`listRuleFiles` 双形态、映射外回退、旧名清理与 created 分支不覆盖
  - 文件：`test/project-config-rules.test.ts`（扩展）/ `test/completion-config.test.ts`（调整）
  - 验证：既有用例 + 新增断言全绿
  - Spec Ref：iagent-rules-config / init 生成蒸馏规则
  - Spec Ref：iagent-rules-config / 规则文件命名映射单一源
  - Scenario Ref：iagent-rules-config / init 生成蒸馏规则 / 新装机生成三份语义名文件
  - Scenario Ref：iagent-rules-config / init 生成蒸馏规则 / 新装 config 的 rules 声明可解析
  - Scenario Ref：iagent-rules-config / init 生成蒸馏规则 / 无 config.yaml 时仍清理旧名规则文件
  - Scenario Ref：iagent-rules-config / init 生成蒸馏规则 / created 分支不覆盖既有语义名文件
  - Scenario Ref：iagent-rules-config / init 生成蒸馏规则 / 重复 init 转入重建与修复
  - Scenario Ref：iagent-rules-config / 规则文件命名映射单一源 / 读取语义名文件
  - Scenario Ref：iagent-rules-config / 规则文件命名映射单一源 / listRuleFiles 双形态识别
  - Scenario Ref：iagent-rules-config / 规则文件命名映射单一源 / 映射外类型回退

- [x] 7.4 [测试][单元][P2] `config show` 与诊断出口：无告警时逐字不变；有告警时输出告警行；`tr_*` 记 WARN 且不被归一化
  - 文件：`test/commands.test.ts`（扩展）
  - 验证：两条路径断言通过
  - Spec Ref：iagent-rules-config / 非法规则条目诊断出口
  - Scenario Ref：未知条目 WARN 且保留原文
  - Scenario Ref：旧类型 id 不被接受

- [x] 7.5 [测试][单元][P2] 技能模板断言：Step 10.5 存在且含「核对 / 追加 / 空操作 / WARN 非阻断」要点；Step 10 顺序表述含「config rules 对齐」；蒸馏既有四个场景要点仍在正文；行数预算与快照一致
  - 文件：`test/skills-parity.test.ts` / `test/skill-size-budget.test.ts`（既有守护）/ `test/project-init-template.test.ts`（新增断言）
  - 验证：三组用例全绿
  - Spec Ref：project-init-rule-distill / config rules 对齐步骤
  - Spec Ref：project-init-rule-distill / 规则蒸馏步骤（文档完成时点触发）
  - Scenario Ref：project-init-rule-distill / config rules 对齐步骤 / 语义名已覆盖时为空操作
  - Scenario Ref：project-init-rule-distill / config rules 对齐步骤 / 缺类型时追加且保留既有条目
  - Scenario Ref：project-init-rule-distill / config rules 对齐步骤 / 写入失败非阻断
  - Scenario Ref：project-init-rule-distill / 规则蒸馏步骤（文档完成时点触发） / 文档完成时点触发蒸馏
  - Scenario Ref：project-init-rule-distill / 规则蒸馏步骤（文档完成时点触发） / 目标文件缺失时补建
  - Scenario Ref：project-init-rule-distill / 规则蒸馏步骤（文档完成时点触发） / 目标文件存在但无人工域区间
  - Scenario Ref：project-init-rule-distill / 规则蒸馏步骤（文档完成时点触发） / 蒸馏写入人工域保护生效

- [x] 7.6 [测试][单元][P2] 评估：`workflows:` / `tools:` / `skills:` 无别名形态，本次不扩展（依据：探索 §需求发散「同类场景」判定），无需新增测试
  - 文件：`test/project-config-context.test.ts`（既有覆盖）
  - 验证：既有用例全绿，确认未改动
  - Spec Ref：iagent-rules-config / config rules 对齐
  - Scenario Ref：对齐幂等

- [x] 7.7 [测试][单元][P2] 评估：`docs/*` 与 `AGENTS.md` 为纯文档变更，无可验证运行时行为（依据：不参与运行时），一致性由 7.3 的示例断言与人工核对承担
  - 文件：—（判定留痕）
  - 验证：无
  - Spec Ref：iagent-rules-config / 规则文件命名映射单一源
  - Scenario Ref：语义名形态的列表项同样生效

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/project-config.ts`（解析 / 回写 / 对齐） | 1.1、1.2、1.3、2.1、2.2、2.3、4.1、4.2 |
| `src/commands/update.ts` | 2.4 |
| `src/commands/config.ts` | 3.1 |
| `src/core/templates/workflows/project-init.ts` | 5.1、5.2、5.3 |
| `skills/`（生成快照） | 5.3 |
| `README.md` / `docs/getting-started.md` / `docs/project/security/安全规范.md` / `AGENTS.md` | 6.1、6.2、6.3、6.4 |
| `test/` | 7.1、7.2、7.3、7.4、7.5、7.6、7.7 |
