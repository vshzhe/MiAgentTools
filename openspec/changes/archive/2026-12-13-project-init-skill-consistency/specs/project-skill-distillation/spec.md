## MODIFIED Requirements

### Requirement: 技能蒸馏步骤与触发顺序

`iagent_project_init` 第 11 步 SHALL 由「两侧蒸馏」改为**项目类型驱动的维度覆盖**流程，固定顺序 SHALL 为：

1. 读取扫描基线（v3；含 `projectType` 与 `signals.languages`）
2. 取用项目类型判定结论（基线已有则复用；缺失则调用 `project-type.ts` 的判定并记 WARN）
3. 由 `resolveCoverage(projectType)` 取得维度覆盖矩阵
4. 按 `owner` 分派：`frontend` → `iagent_frontend_skill_gen`、`service` → `iagent_backend_skill_gen`、其余 6 维度 → 本步内联
5. 逐维度执行「证据采集 → 生成候选 → C1-C6 自检 → 已存在处理 → 写入」
6. 单点串行注册到 `skills:` 角色组（`frontend` / `backend` / `project`），写回为**逐条追加 / 逐条删除**语义
7. 声明对账与逐份确认（读取 `declarationAudit`；`missing` 逐份确认移除或保留，`undeclared` 仅报告）
8. 落盘 `.iagent/skill-coverage.json`
9. 汇总报告

第 11 步 MUST 保持其在「五类文档 → AGENTS.md → context → 规则蒸馏 → config rules 对齐 → 技能蒸馏」中的末位顺序。

#### Scenario: 按执行者分派维度

- **WHEN** 覆盖矩阵判定 `frontend` 与 `service` 均适用且 `testing` 适用
- **THEN** `frontend` SHALL 委派 `iagent_frontend_skill_gen`
- **AND** `service` SHALL 委派 `iagent_backend_skill_gen`
- **AND** `testing` SHALL 由第 11 步内联生成

#### Scenario: 每维度恰好一个执行者

- **WHEN** 某维度被分派
- **THEN** MUST NOT 出现两个执行者写同一维度文件
- **AND** 写入前 SHALL 校验目标路径未被本次其他执行者占用

#### Scenario: 维持末位顺序

- **WHEN** 执行 project-init
- **THEN** 技能蒸馏 SHALL 在 config rules 对齐之后执行
- **AND** MUST NOT 提前到五类文档或 context 回写之前

#### Scenario: 在规则蒸馏之后触发

- **WHEN** 技能已完成五类文档落盘、`AGENTS.md` 处理、`context` 回写与规则蒸馏
- **THEN** 技能 SHALL 执行技能蒸馏步骤并产出对应技能文档（存在证据时）

#### Scenario: 写入失败不阻断

- **WHEN** `.iagent/skills/` 目录不可写导致技能文件写入失败
- **THEN** 技能 SHALL 记 WARN 并完成其余初始化步骤，MUST NOT 使初始化失败

## ADDED Requirements

### Requirement: 项目初始化步骤内的声明对账与逐份确认

`project-init` 第 11 步 SHALL 在注册完成之后、覆盖清单落盘之前执行声明对账：

1. 读取 `iagent skills --json` 的 `declarationAudit`
2. `missing` 非空时逐份呈现（角色 + 名称 + 文件不存在），取得选择：「移除声明」/「保留」
3. 用户选择「移除」→ 调用 `iagent skills --prune <name>`；失败记 WARN 并继续
4. 用户选择「保留」→ 声明不动，记 WARN 并写明保留理由
5. `undeclared` 非空时仅报告，MUST NOT 自动登记到 config

该子步骤 MUST NOT 删除或改写任何技能文件；全部跳过时流程正常结束。

#### Scenario: 注册之后对账、清单之前
- **WHEN** 第 11 步完成全部维度的注册
- **THEN** 声明对账 SHALL 在注册之后执行
- **AND** 覆盖清单落盘 SHALL 在对账之后执行

#### Scenario: 逐份确认后移除
- **WHEN** 第 11 步对账发现 2 条缺失声明且用户逐份确认移除
- **THEN** 系统 SHALL 调用 `--prune` 移除这 2 条声明
- **AND** 报告 SHALL 记录移除结果

#### Scenario: 用户选择保留
- **WHEN** 用户对缺失声明选择「保留」
- **THEN** 声明 SHALL 保持不变
- **AND** 报告 SHALL 记 WARN 并说明保留理由

#### Scenario: 未声明文件只报告
- **WHEN** 对账发现 `undeclared` 非空
- **THEN** 报告 SHALL 列出这些文件
- **AND** MUST NOT 自动写入 `skills:` 段

#### Scenario: 对账读取失败非阻断
- **WHEN** `iagent skills --json` 执行失败
- **THEN** 第 11 步 SHALL 记 WARN 并继续后续步骤，MUST NOT 中断初始化

### Requirement: 注册与移除的逐条写回语义

技能文档生成成功后 SHALL 注册到 `.iagent/config.yaml` 的 `skills:` 段。注册与移除 MUST 均采用**逐条追加 / 逐条移除**语义，写回 MUST 走逐行段替换并保留其余行逐字不变（MUST NOT 以整段替换的方式丢弃未参与本次操作的既有条目）。

「存量侧别技能 MUST NOT 删除或改写」的禁令 SHALL 仅约束**技能文件**（`.iagent/skills/*.md`）；`skills:` 段中的**声明条目** SHALL 按声明对账结论逐份确认处置，MUST NOT 被该禁令解读为「声明永不可移除」。

注册失败或移除失败 SHALL 记 WARN 并继续，MUST NOT 回滚已生成的技能文件。

#### Scenario: 逐条追加不丢弃既有条目
- **WHEN** 蒸馏生成 `testing.md` 且 `skills:` 段已有 `backend` 组的其它条目
- **THEN** 配置 SHALL 只在 `project` 组追加 `testing`
- **AND** `backend` 组条目、注释与未知段 SHALL 逐字保留

#### Scenario: 逐条移除不重排既有条目
- **WHEN** 从 `skills:` 段移除一条缺失声明
- **THEN** 其余条目 SHALL 保持原有顺序
- **AND** 段外内容 SHALL 逐字保留

#### Scenario: 声明可移除而文件不可删除
- **WHEN** 某条声明解析为文件缺失且用户确认移除
- **THEN** 声明条目 SHALL 被移除
- **AND** 任何已存在的技能文件 MUST NOT 被删除或改写
