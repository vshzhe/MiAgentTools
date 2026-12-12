# Tasks: add-skill-distill-selfcheck

## 1. 评分内核（`src/core/skill-score.ts`）

- [x] 1.1 [代码] 新建评分模块骨架：`SkillDefect` / `SkillScore` 接口、`SCORE_THRESHOLD` 复用 `VERIFY_THRESHOLD`、缺陷去重与 `skipped` 收集器 [N1]
  - 文件：`src/core/skill-score.ts`
  - 验证：`pnpm build` 通过；`SCORE_THRESHOLD === VERIFY_THRESHOLD` 有单测断言
  - Spec Ref：skill-self-check / 评分与阈值判定
  - Scenario Ref：得分达到阈值

- [x] 1.2 [代码] 实现计数声明核对 `checkCountClaims`：抽取「N + 量词 + 名词」，按同行反引号内的路径/glob 定位作用域，枚举实际数量比对 [N3]
  - 文件：`src/core/skill-score.ts`
  - 验证：对 `apps/server/kbhub/services/` 声称 20 实际 20 → 通过；声称 17 → 缺陷
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：计数声明与实际不符

- [x] 1.3 [代码] 计数作用域缺失时记 `skipped`（不进分母，附理由） [N3]
  - 文件：`src/core/skill-score.ts`
  - 验证：`31 张表`（无作用域）→ `skipped`，评分分母不含该项
  - Spec Ref：skill-self-check / 无法确定性核验的项按跳过处理
  - Scenario Ref：计数声明缺少作用域线索

- [x] 1.4 [代码] 作用域枚举实现：目录（递归该目录）与 glob（`*` 单层、`**` 跨层）两种形态，MUST 排除依赖与缓存目录 [N3]
  - 文件：`src/core/skill-score.ts`
  - 验证：`apps/*/uv.lock` → 4；`apps/server/kbhub/api/routes*.py` → 10；`.venv` 内文件不计
  - Spec Ref：skill-self-check / 负向断言反向核实的依赖目录排除
  - Scenario Ref：依赖包内的同名符号不导致误判

- [x] 1.5 [代码] 实现锚点内容核对 `checkAnchorContent`：从规则行抽标识符 token，与锚点行列内容做包含判定；中文不参与 [N4]
  - 文件：`src/core/skill-score.ts`
  - 验证：`page.tsx:15` + `UNCATEGORIZED` → 缺陷；`retrieval.py:588` + `weights` → 通过
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：锚点行号偏移导致内容不匹配

- [x] 1.6 [代码] 实现负向断言核实 `checkNegativeAssertions`：抽「MUST NOT 假定 X」，在排除依赖目录后检索 X [N6]
  - 文件：`src/core/skill-score.ts`
  - 验证：「无重试框架」在排除 `.venv` 后为空 → 通过；植入 `import tenacity` → 缺陷
  - Spec Ref：skill-self-check / 负向断言反向核实的依赖目录排除
  - Scenario Ref：项目源码中确实存在被否定的事物

- [x] 1.7 [代码] 实现覆盖矩阵一致性 `checkCoverageConsistency`：`reviewCoverage` 的 `expected` 与磁盘维度技能集比对 [N5]
  - 文件：`src/core/skill-score.ts`
  - 验证：8 维度 applicable 且有 8 份文件 → 通过；缺 1 份 → 缺陷列出维度 id
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：覆盖矩阵存在缺失维度

- [x] 1.8 [代码] 实现评分汇总 `scoreSkill`：等权 `通过/参与×100`，`skipped` 不进分母；全 `skipped` → `null`（无法评估） [N7]
  - 文件：`src/core/skill-score.ts`
  - 验证：18/20 → 90 达标；16/20 → 80 未达标；全 skipped → `score=null` / `passed=null`
  - Spec Ref：skill-self-check / 评分与阈值判定
  - Scenario Ref：全部检查项被跳过

- [x] 1.9 [代码] 实现报告落盘 `writeScoreReport`：逐维度评分 + 缺陷清单，写失败只 WARN [N13]
  - 文件：`src/core/skill-score.ts`
  - 验证：生成 Markdown 报告；只读目录下写失败返回 WARN 且不抛
  - Spec Ref：skill-self-check / CLI 评分输出
  - Scenario Ref：--score 输出评分表

- [x] 1.10 [测试][单元][P0] 计数核对：符合 / 不符 / 无法定位作用域 三分支 [N3]
  - 文件：`test/skill-score.test.ts`
  - 验证：`npx vitest run test/skill-score.test.ts`
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：计数声明与实际不符

- [x] 1.11 [测试][单元][P0] 锚点内容核对：标识符命中 / 不命中 / 中文摘要不参与 [N4]
  - 文件：`test/skill-score.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：中文摘要不参与锚点内容匹配

- [x] 1.12 [测试][单元][P0] 负向断言核实：依赖目录排除生效 / 源码确有则判缺陷 [N6]
  - 文件：`test/skill-score.test.ts`
  - 验证：临时目录内造 `.venv/x.py` 含关键词 → 仍判通过；造 `src/x.py` 含关键词 → 判缺陷
  - Spec Ref：skill-self-check / 负向断言反向核实的依赖目录排除
  - Scenario Ref：依赖包内的同名符号不导致误判

- [x] 1.13 [测试][单元][P0] 评分与阈值：90 边界 / 低于阈值 / 全 skipped [N7]
  - 文件：`test/skill-score.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / 评分与阈值判定
  - Scenario Ref：得分低于阈值

- [x] 1.14 [测试][单元][P1] 覆盖矩阵一致性：缺维度 / projectType unknown 跳过 [N5]
  - 文件：`test/skill-score.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：项目类型未知


- [x] 1.15 [测试][单元][P0] 计数声明无法定位作用域 → skipped，不进分母 [N3]
  - 文件：`test/skill-score.test.ts`
  - 验证：`npx vitest run test/skill-score.test.ts`
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：计数声明无法定位作用域

- [x] 1.16 [测试][单元][P1] 覆盖矩阵存在缺失维度时判缺陷并列出维度 id [N5]
  - 文件：`test/skill-score.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：覆盖矩阵存在缺失维度

- [x] 1.17 [测试][单元][P1] 负向断言：源码确有被否定事物 → 判缺陷 [N6]
  - 文件：`test/skill-score.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / 负向断言反向核实的依赖目录排除
  - Scenario Ref：项目源码中确实存在被否定的事物

- [x] 1.18 [测试][单元][P0] 评分边界：恰好 90 判达标 [N7]
  - 文件：`test/skill-score.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / 评分与阈值判定
  - Scenario Ref：得分达到阈值

- [x] 1.19 [测试][单元][P0] 全 skipped → score=null，不得报 100 [N7]
  - 文件：`test/skill-score.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / 评分与阈值判定
  - Scenario Ref：全部检查项被跳过

- [x] 1.20 [测试][单元][P1] 缺陷清单可驱动「只重蒸馏失败维度」的判定输入 [N10]
  - 文件：`test/skill-score.test.ts`
  - 验证：3 份产物中 1 份 <90 → 缺陷单只含该维度
  - Spec Ref：skill-self-check / 缺陷驱动的修复循环
  - Scenario Ref：只重蒸馏失败维度

- [x] 1.21 [测试][单元][P1] 轮次记录：3 轮仍不达标 → 标记停止并保留最高分 [N12]
  - 文件：`test/skill-score.test.ts`
  - 验证：模拟三轮评分序列，断言选出最高分轮次
  - Spec Ref：skill-self-check / 缺陷驱动的修复循环
  - Scenario Ref：第 3 轮仍不达标


- [x] 1.22 [测试][单元][P0] 锚点行号偏移导致内容不匹配时判缺陷 [N4]
  - 文件：`test/skill-score.test.ts`
  - 验证：`page.tsx:15` + `UNCATEGORIZED`（实际在第 14 行）→ 缺陷
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：锚点行号偏移导致内容不匹配

- [x] 1.23 [测试][单元][P0] 计数声明缺少作用域线索时记 skipped 并附理由 [N3]
  - 文件：`test/skill-score.test.ts`
  - 验证：`31 张表`（无作用域）→ skipped，理由为「无法定位计数作用域」
  - Spec Ref：skill-self-check / 无法确定性核验的项按跳过处理
  - Scenario Ref：计数声明缺少作用域线索

## 2. 接入技能载体（`src/core/project-skills.ts`）

- [x] 2.1 [代码] `SkillValidation` 扩展 `score` / `passed` / `defects` 三字段（增量，存量字段不动） [N7]
  - 文件：`src/core/project-skills.ts`
  - 验证：既有字段语义不变；新字段在无 `dimension` 时为 `null` / `[]`
  - Spec Ref：skill-self-check / CLI 评分输出
  - Scenario Ref：默认输出不含评分表

- [x] 2.2 [代码] `validateProjectSkill` 对维度技能调用 `scoreSkill`；侧别技能（无 `dimension`）不评分 [N2]
  - 文件：`src/core/project-skills.ts`
  - 验证：维度技能输出 `score`；侧别技能 `score=null`
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：计数声明与实际不符

- [x] 2.3 [测试][单元][P0] 维度技能获评分、侧别技能不评分 [N2]
  - 文件：`test/project-skills.test.ts`
  - 验证：`npx vitest run test/project-skills.test.ts`
  - Spec Ref：skill-self-check / CLI 评分输出
  - Scenario Ref：默认输出不含评分表

## 3. CLI 输出（`src/commands/skills.ts`）

- [x] 3.1 [代码] 新增 `--score` 选项：输出逐维度评分表；`--json` 的 `validation` 已含评分字段 [N8]
  - 文件：`src/commands/skills.ts`
  - 验证：`iagent skills --score` 打印评分表；`--json` 含 `score` / `passed` / `defects`
  - Spec Ref：skill-self-check / CLI 评分输出
  - Scenario Ref：--score 输出评分表

- [x] 3.2 [代码] 文本渲染追加评分摘要（未达标维度列出缺陷数） [N8]
  - 文件：`src/core/project-skills.ts`（`renderSkillsText`）
  - 验证：未达标维度文本中出现「评分 N / 100」与缺陷数
  - Spec Ref：skill-self-check / CLI 评分输出
  - Scenario Ref：--score 输出评分表

- [x] 3.3 [测试][单元][P0] `--score` 与默认输出形态互不影响 [N8]
  - 文件：`test/skills-command.test.ts`
  - 验证：`npx vitest run test/skills-command.test.ts`
  - Spec Ref：skill-self-check / CLI 评分输出
  - Scenario Ref：默认输出不含评分表

- [x] 3.4 [测试][单元][P1] `--json` 形状含评分三字段且向后兼容 [N8]
  - 文件：`test/skills-command.test.ts`
  - 验证：同上
  - Spec Ref：skill-self-check / CLI 评分输出
  - Scenario Ref：--score 输出评分表

## 4. 蒸馏协议与模板

- [x] 4.1 [代码] `skill-distill.ts` 新增 `SKILL_DISTILL_SELFCHECK_RULE`（四项核验 + 90 阈值 + 评分口径） [N2]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：常量导出；`pnpm build` 通过
  - Spec Ref：project-skill-distillation / 蒸馏写入后自校验阶段
  - Scenario Ref：写入后执行自校验

- [x] 4.2 [代码] 新增 `SKILL_DISTILL_SELFCHECK_LOOP`（只重蒸馏失败维度、≤3 轮、保留最佳一轮） [N9]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：常量导出
  - Spec Ref：skill-self-check / 缺陷驱动的修复循环
  - Scenario Ref：只重蒸馏失败维度

- [x] 4.2.1 [代码] 修复循环协议写入「第 3 轮仍不达标即停止」语义与「部分维度未达标」分支 [N12]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：协议正文含停止条件、最佳一轮保留、部分维度重蒸馏语义
  - Spec Ref：skill-self-check / 缺陷驱动的修复循环
  - Scenario Ref：第 3 轮仍不达标

- [x] 4.2.2 [代码] 修复循环协议写入「只重蒸馏 <90 的维度，达标维度不触碰」 [N9]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：协议正文含「只重蒸馏失败维度」的明确表述
  - Spec Ref：project-skill-distillation / 阈值与修复循环
  - Scenario Ref：部分维度未达标

- [x] 4.3 [代码] 新增 `SKILL_DISTILL_SCORE_REPORT`（报告须含逐维度评分与缺陷） [N10]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：常量导出
  - Spec Ref：project-skill-distillation / 蒸馏报告含评分结论
  - Scenario Ref：报告含评分

- [x] 4.4 [代码] 三个模板插值新常量：`project-init.ts`（第 11 步）/ `frontend-skill-gen.ts` / `backend-skill-gen.ts` [N11]
  - 文件：`src/core/templates/workflows/project-init.ts`、`frontend-skill-gen.ts`、`backend-skill-gen.ts`
  - 验证：`pnpm build && pnpm generate:skills`；`npx vitest run test/skills-parity.test.ts`
  - Spec Ref：project-skill-distillation / 蒸馏写入后自校验阶段
  - Scenario Ref：C1-C6 通过但内容有缺陷

- [x] 4.5 [测试][单元][P0] 三模板均含新常量正文，且快照与源一致 [N11]
  - 文件：`test/skills-parity.test.ts`
  - 验证：`npx vitest run test/skills-parity.test.ts test/skills-snapshot.test.ts`
  - Spec Ref：project-skill-distillation / 蒸馏写入后自校验阶段
  - Scenario Ref：写入后执行自校验

- [x] 4.6 [测试][单元][P1] 技能主文件 ≤500 行预算未被突破 [N11]
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`npx vitest run test/skill-size-budget.test.ts`
  - Spec Ref：project-skill-distillation / 蒸馏报告含评分结论
  - Scenario Ref：报告含评分

- [x] 4.7 [代码] 修复循环的「全部维度达标即直通」分支写入协议正文 [N9]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：协议正文含「全部 ≥90 → 直通、不进循环」表述
  - Spec Ref：project-skill-distillation / 阈值与修复循环
  - Scenario Ref：全部维度达标

- [x] 4.8 [代码] 修复循环的「达轮次上限」分支写入协议正文（停止 + 保留最高分 + 报告标注） [N12]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：协议正文含轮次上限与最佳一轮保留语义
  - Spec Ref：project-skill-distillation / 阈值与修复循环
  - Scenario Ref：达轮次上限

- [x] 4.9 [代码] 报告协议追加「多轮修复后收敛」的记录格式（轮次 + 最终评分） [N13]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：协议正文含轮次记录要求
  - Spec Ref：project-skill-distillation / 蒸馏报告含评分结论
  - Scenario Ref：多轮修复后收敛

## 5. 真实项目验收（用 knowledge-hub 上一轮的错误作基准）

- [x] 5.1 [代码] 构造验收夹具：把上一轮 5 类真实错误固化为测试输入（services 17→20 / `retrieval.py:45-700` / `kind` 双重限制 / 中间件顺序 / 无 git 断言） [N2]
  - 文件：`test/skill-score.test.ts`
  - 验证：5 类错误各产生至少 1 条缺陷；正确写法不产生缺陷
  - Spec Ref：skill-self-check / 四项内容核验
  - Scenario Ref：计数声明与实际不符

- [x] 5.2 [测试][功能][P0] 端到端：在临时项目上跑完整评分，验证四类缺陷均被检出 [N7]
  - 文件：`test/skill-score.test.ts`
  - 验证：`npx vitest run test/skill-score.test.ts`
  - Spec Ref：skill-self-check / 评分与阈值判定
  - Scenario Ref：得分低于阈值

- [x] 5.3 [测试][单元][P2] 评估：纯文档类变更无需额外集成测试（依据：四项核验均为纯函数，已由单元测试覆盖） [N13]
  - 文件：无（判定留痕）
  - 验证：—
  - Spec Ref：skill-self-check / 无法确定性核验的项按跳过处理
  - Scenario Ref：负向断言缺少确定性判据


- [x] 4.10 [测试][单元][P0] 协议正文含「C1-C6 通过但内容有缺陷 → 进修复循环」 [N2]
  - 文件：`test/skills-parity.test.ts`
  - 验证：`npx vitest run test/skills-parity.test.ts`
  - Spec Ref：project-skill-distillation / 蒸馏写入后自校验阶段
  - Scenario Ref：C1-C6 通过但内容有缺陷

- [x] 4.11 [测试][单元][P0] 协议正文含「全部达标 → 直通不进循环」 [N9]
  - 文件：`test/skills-parity.test.ts`
  - 验证：同上
  - Spec Ref：project-skill-distillation / 阈值与修复循环
  - Scenario Ref：全部维度达标

- [x] 4.12 [测试][单元][P0] 协议正文含「只重蒸馏 <90 维度」 [N9]
  - 文件：`test/skills-parity.test.ts`
  - 验证：同上
  - Spec Ref：project-skill-distillation / 阈值与修复循环
  - Scenario Ref：部分维度未达标

- [x] 4.13 [测试][单元][P0] 协议正文含「达轮次上限即停止」 [N12]
  - 文件：`test/skills-parity.test.ts`
  - 验证：同上
  - Spec Ref：project-skill-distillation / 阈值与修复循环
  - Scenario Ref：达轮次上限

- [x] 4.14 [测试][单元][P1] 协议正文含「多轮修复后记录轮次与最终评分」 [N13]
  - 文件：`test/skills-parity.test.ts`
  - 验证：同上
  - Spec Ref：project-skill-distillation / 蒸馏报告含评分结论
  - Scenario Ref：多轮修复后收敛

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/project-skills.ts`（`describeSkill` / `validateProjectSkill`） | 1.8、2.1、2.2、3.2 |
| `src/commands/skills.ts`（`buildSkillsCommand`） | 3.1、3.3、3.4 |
| `src/core/templates/skill-distill.ts`（常量组） | 4.1、4.2、4.3 |
| `src/core/templates/workflows/project-init.ts` | 4.4、4.5 |
| `src/core/templates/workflows/frontend-skill-gen.ts` | 4.4、4.5 |
| `src/core/templates/workflows/backend-skill-gen.ts` | 4.4、4.5 |
| `src/core/templates/verify-checklist.ts`（`VERIFY_THRESHOLD`） | 1.1（只读复用） |
| `src/core/scan-ignore.ts`（`BUILTIN_IGNORED_DIR_NAMES`） | 1.4、1.6（只读复用） |
