# Tasks: project-init-skill-consistency

## 1. 对账内核（纯函数 + 目录扫描）
- [x] 1.1 [代码] 新增 `scanSkillFiles(projectRoot)`：扫描 `.iagent/skills/` 顶层 `*.md`，返回文件名主干，排除 `README.md`
  - 文件：`src/core/project-skills.ts`
  - 验证：与 1.4 同批实现并通过单测
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：排除 README 等非技能文件

- [x] 1.2 [代码] 新增 `auditSkillDeclarations(groups, files)` 纯函数：双向求差输出 `{ missing, undeclared }`
  - 文件：`src/core/project-skills.ts`
  - 验证：与 1.5 / 1.6 / 1.7 同批实现并通过单测
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：声明缺失文件

- [x] 1.3 [代码] `collectProjectSkills` 输出新增 `declarationAudit`（全量计算，与筛选无关）
  - 文件：`src/core/project-skills.ts`
  - 验证：`--json` 输出含该字段；筛选态仍为全量（与 3.9 同批）
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：宿主目录命中不算缺失

- [x] 1.4 [测试][单元][P0] `scanSkillFiles`：目录不存在 / 含 README / 多文件
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：排除 README 等非技能文件

- [x] 1.5 [测试][单元][P0] `auditSkillDeclarations`：声明多 / 文件多 / 两侧一致
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：两侧一致

- [x] 1.6 [测试][单元][P1] 文件存在但未声明时进 `undeclared` 且不进 `missing`
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：文件未声明

- [x] 1.7 [测试][单元][P1] 无 `skills:` 段且 `.iagent/skills/` 不存在 → 双空、退出码 0
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：无 skills 配置与空目录

- [x] 1.8 [测试][单元][P1] 对账只读：执行对账前后 config 与技能文件内容不变
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：对账只读

- [x] 1.9 [测试][单元][P1] 未声明不自动登记：存在 undeclared 时 config 不被改写
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：未声明不自动登记

- [x] 1.10 [测试][单元][P1] 缺失不自动移除：仅执行 `iagent skills`（不带 `--prune`）时声明保持原样
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：缺失不自动移除

- [x] 1.11 [测试][单元][P0] `auditSkillDeclarations`：声明条目无对应文件时进 `missing`
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账 / 声明缺失文件

- [x] 1.12 [测试][单元][P1] 宿主目录命中不算缺失：`.iagent/skills/x.md` 缺失但 `.claude/skills/x/SKILL.md` 存在时 `x` 不进 `missing`
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账 / 宿主目录命中不算缺失

- [x] 1.13 [测试][单元][P1] `--json` 输出含 `declarationAudit`，且 `groups` / `coverage` 形状不变
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-config / 声明对账输出与受守护移除命令
  - Scenario Ref：输出声明对账

## 2. 配置写回：受守护移除

- [x] 2.1 [代码] 新增 `removeSkillFromConfig(projectRoot, names)`：逐条删除条目行，保留组头与其余行
  - 文件：`src/core/project-config.ts`
  - 验证：与 2.2 / 2.3 / 2.4 同批实现并通过单测
  - Spec Ref：project-skill-config / skills 段声明条目的受守护移除
  - Scenario Ref：移除单条声明

- [x] 2.2 [测试][单元][P0] 移除单条：其余条目、注释与未知段逐字保留
  - 文件：`test/project-config-skills.test.ts`
  - 验证：`pnpm test -- test/project-config-skills.test.ts`
  - Spec Ref：project-skill-config / skills 段声明条目的受守护移除
  - Scenario Ref：移除单条声明

- [x] 2.3 [测试][单元][P1] 组因移除变空时保留组头
  - 文件：`test/project-config-skills.test.ts`
  - 验证：`pnpm test -- test/project-config-skills.test.ts`
  - Spec Ref：project-skill-config / skills 段声明条目的受守护移除
  - Scenario Ref：移除后组为空时保留组头

- [x] 2.4 [测试][单元][P1] 移除未声明名称：文件内容不变（幂等）
  - 文件：`test/project-config-skills.test.ts`
  - 验证：`pnpm test -- test/project-config-skills.test.ts`
  - Spec Ref：project-skill-config / skills 段声明条目的受守护移除
  - Scenario Ref：移除未声明名称幂等

## 3. CLI：`--prune` 与 `declarationAudit`

- [x] 3.1 [代码] `iagent skills` 新增 `--prune <names>`：白名单守护 + 整体拒绝
  - 文件：`src/commands/skills.ts`
  - 验证：与 3.3-3.7 同批实现并通过单测
  - Spec Ref：project-skill-declaration-audit / 受守护的声明移除命令
  - Scenario Ref：拒绝移除有效声明

- [x] 3.2 [代码] `--json` 输出 `declarationAudit`；文本模式新增「声明对账」段
  - 文件：`src/commands/skills.ts`
  - 验证：与 3.8 / 3.9 同批实现并通过单测
  - Spec Ref：project-skill-config / 声明对账输出与受守护移除命令
  - Scenario Ref：输出声明对账

- [x] 3.3 [测试][功能][P0] `--prune` 成功移除缺失声明，其余配置行不变
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-declaration-audit / 受守护的声明移除命令
  - Scenario Ref：移除残留声明

- [x] 3.4 [测试][功能][P0] `--prune` 拒绝有效声明（存在文件）
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-declaration-audit / 受守护的声明移除命令
  - Scenario Ref：拒绝移除有效声明

- [x] 3.5 [测试][功能][P0] `--prune` 拒绝未声明名称
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-declaration-audit / 受守护的声明移除命令
  - Scenario Ref：拒绝移除未声明名称

- [x] 3.6 [测试][功能][P0] `--prune` 混合批次整体拒绝、不写盘
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-declaration-audit / 受守护的声明移除命令
  - Scenario Ref：混合批次整体拒绝

- [x] 3.7 [测试][功能][P1] `--prune` 二次执行同一名称因「未声明」拒绝
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-declaration-audit / 受守护的声明移除命令
  - Scenario Ref：project-skill-declaration-audit / 受守护的声明移除命令 / 幂等

- [x] 3.8 [测试][功能][P1] 文本模式呈现「声明对账」段
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-config / 声明对账输出与受守护移除命令
  - Scenario Ref：文本模式呈现对账段

- [x] 3.9 [测试][功能][P1] `--dimension` 筛选态 `declarationAudit` 仍按全量计算
  - 文件：`test/skills-command.test.ts`
  - 验证：`pnpm test -- test/skills-command.test.ts`
  - Spec Ref：project-skill-config / 声明对账输出与受守护移除命令
  - Scenario Ref：按维度筛选仍保持全量对账

## 4. doctor 双向漂移

- [x] 4.1 [代码] 新增 `skill-declaration-drift` warning（undeclared 方向），复用 `declarationAudit`
  - 文件：`src/core/doctor.ts`
  - 验证：与 4.2-4.4 同批实现并通过单测
  - Spec Ref：doctor-health-check / 只读体检报告双向声明漂移
  - Scenario Ref：报告未声明文件

- [x] 4.2 [测试][单元][P1] doctor 三态：仅 missing / 仅 undeclared / 无漂移
  - 文件：`test/doctor.test.ts`
  - 验证：`pnpm test -- test/doctor.test.ts`
  - Spec Ref：doctor-health-check / 只读体检报告双向声明漂移
  - Scenario Ref：无漂移时不报告

- [x] 4.3 [测试][单元][P1] doctor 检出漂移后不修改任何文件
  - 文件：`test/doctor.test.ts`
  - 验证：`pnpm test -- test/doctor.test.ts`
  - Spec Ref：doctor-health-check / 只读体检报告双向声明漂移
  - Scenario Ref：只报不修

- [x] 4.4 [测试][单元][P2] 对账不可得时记 info 并继续，整体 `ok` 不受影响
  - 文件：`test/doctor.test.ts`
  - 验证：`pnpm test -- test/doctor.test.ts`
  - Spec Ref：doctor-health-check / 只读体检报告双向声明漂移
  - Scenario Ref：doctor-health-check / 只读体检报告双向声明漂移 / 对账基础设施失败

- [x] 4.5 [测试][单元][P0] doctor 报告 `undeclared` 方向的 `skill-declaration-drift`
  - 文件：`test/doctor.test.ts`
  - 验证：`pnpm test -- test/doctor.test.ts`
  - Spec Ref：doctor-health-check / 只读体检报告双向声明漂移
  - Scenario Ref：报告未声明文件

## 5. 模板与规格正文

- [x] 5.1 [代码] `project-init` 第 11 步 11.6 措辞修正 + 新增 11.9 声明对账子步骤
  - 文件：`src/core/templates/workflows/project-init.ts`
  - 验证：与 5.3-5.7 同批实现并通过测试
  - Spec Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认
  - Scenario Ref：注册之后对账、清单之前

- [x] 5.2 [代码] `SKILL_DISTILL_EXISTING_HANDLING` 补充「禁令约束文件、不约束声明」
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：三个消费模板快照含该句（与 5.16 同批）
  - Spec Ref：project-skill-distillation / 注册与移除的逐条写回语义
  - Scenario Ref：声明可移除而文件不可删除

- [x] 5.3 [测试][功能][P0] 模板正文：11.7 子步骤与「注册之后 / 清单之前」顺序
  - 文件：`test/project-init-declaration-audit-template.test.ts`
  - 验证：`pnpm test -- test/project-init-declaration-audit-template.test.ts`
  - Spec Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认
  - Scenario Ref：注册之后对账、清单之前

- [x] 5.4 [测试][功能][P0] 模板正文：逐份确认「移除 / 保留」两种处置
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认
  - Scenario Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认 / 逐份确认后移除

- [x] 5.5 [测试][功能][P1] 模板正文：用户选择保留时记 WARN 并写明理由
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认
  - Scenario Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认 / 用户选择保留

- [x] 5.6 [测试][功能][P1] 模板正文：未声明文件仅报告、不登记
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认
  - Scenario Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认 / 未声明文件只报告

- [x] 5.7 [测试][功能][P1] 模板正文：对账读取失败记 WARN 且不中断
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认
  - Scenario Ref：project-skill-distillation / 项目初始化步骤内的声明对账与逐份确认 / 对账读取失败非阻断

- [x] 5.8 [测试][功能][P1] 模板正文：按 owner 分派维度（frontend / service / 其余内联）
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：按执行者分派维度

- [x] 5.9 [测试][功能][P1] 模板正文：每维度恰好一个执行者
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：每维度恰好一个执行者

- [x] 5.10 [测试][功能][P2] 模板正文：第 11 步保持末位顺序
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：维持末位顺序

- [x] 5.11 [测试][功能][P2] 模板正文：技能蒸馏在规则蒸馏之后触发
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：在规则蒸馏之后触发

- [x] 5.12 [测试][功能][P2] 模板正文：写入失败记 WARN 且不使初始化失败
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：写入失败不阻断

- [x] 5.13 [测试][功能][P2] 模板正文：自动注册到对应角色组、其余行逐字保留
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 注册与移除的逐条写回语义
  - Scenario Ref：逐条追加不丢弃既有条目

- [x] 5.14 [测试][功能][P2] 模板正文：重复执行不产生重复条目
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 注册与移除的逐条写回语义
  - Scenario Ref：逐条移除不重排既有条目

- [x] 5.15 [测试][功能][P2] 模板正文：注册失败不回滚已生成文件
  - 文件：`test/project-skill-templates.test.ts`
  - 验证：`pnpm test -- test/project-skill-templates.test.ts`
  - Spec Ref：project-skill-distillation / 注册与移除的逐条写回语义
  - Scenario Ref：声明可移除而文件不可删除

- [x] 5.16 [代码] 快照重生成 `pnpm build && pnpm generate:skills`，并由 parity 测试守护
  - 文件：`skills/**`
  - 验证：`test/skills-parity.test.ts` 通过
  - Spec Ref：project-skill-distillation / 注册与移除的逐条写回语义
  - Scenario Ref：声明可移除而文件不可删除

- [x] 5.17 [测试][功能][P1] 蒸馏协议常量补充「禁令约束文件、不约束声明」后，三个消费模板均含该边界
  - 文件：`test/skill-gen-templates.test.ts`
  - 验证：`pnpm test -- test/skill-gen-templates.test.ts`
  - Spec Ref：project-skill-distillation / 注册与移除的逐条写回语义
  - Scenario Ref：声明可移除而文件不可删除

## 6. 既有完整性校验回归、本机收敛与文档

- [x] 6.1 [测试][单元][P2] 完整性校验回归：完整技能
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：对账只读

- [x] 6.2 [测试][单元][P2] 完整性校验回归：缺章节
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：未声明不自动登记

- [x] 6.3 [测试][单元][P2] 完整性校验回归：含占位符
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：缺失不自动移除

- [x] 6.4 [测试][单元][P2] 完整性校验回归：不存在条目 validation 为 null
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：对账只读

- [x] 6.5 [测试][单元][P2] 完整性校验回归：分阶段章节要求
  - 文件：`test/project-skills.test.ts`
  - 验证：`pnpm test -- test/project-skills.test.ts`
  - Spec Ref：project-skill-declaration-audit / 声明漂移的非阻断处置约束
  - Scenario Ref：未声明不自动登记

- [x] 6.6 [代码] 本机现状收敛：执行 `iagent skills --prune backend-design` 与 `--prune backend-implement`
  - 文件：`.iagent/config.yaml`
  - 验证：`iagent doctor --json` 的 skills 区 0 warning；`declarationAudit` 双空
  - Spec Ref：project-skill-declaration-audit / 受守护的声明移除命令
  - Scenario Ref：移除残留声明

- [x] 6.7 [使用说明] 新增 ADR-0006：技能文件与配置声明的边界
  - 文件：`openspec/docs/adr/0006-skill-file-declaration-boundary.md`
  - 产出：`openspec/docs/adr/0006-skill-file-declaration-boundary.md`
  - 验证：人工复核三条件
  - Spec Ref：project-skill-distillation / 注册与移除的逐条写回语义
  - Scenario Ref：声明可移除而文件不可删除

- [x] 6.8 [使用说明] 更新 `docs/project/modules/模块与功能点.md` 相关条目
  - 文件：`docs/project/modules/模块与功能点.md`
  - 产出：`docs/project/modules/模块与功能点.md`
  - 验证：`pnpm test -- test/doc-anchors.test.ts` 通过
  - Spec Ref：project-skill-declaration-audit / 声明集与磁盘集确定性对账
  - Scenario Ref：两侧一致

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/project-skills.ts` | 1.1、1.2、1.3 |
| `src/core/project-config.ts` | 2.1 |
| `src/commands/skills.ts` | 3.1、3.2 |
| `src/core/doctor.ts` | 4.1 |
| `src/core/templates/workflows/project-init.ts` | 5.1 |
| `src/core/templates/skill-distill.ts` | 5.2、5.17 |
| `skills/**` | 5.16 |
| `.iagent/config.yaml`（本机收敛） | 6.6 |
| `openspec/docs/adr/0006-skill-file-declaration-boundary.md` | 6.7 |
| `docs/project/modules/模块与功能点.md` | 6.8 |
