# ADR-0006：技能文件与配置声明的边界

- **状态**：Accepted
- **日期**：2026-12-13
- **相关变更**：`project-init-skill-consistency`

## 背景

`iagent` 的「存量侧别技能 MUST NOT 删除或改写」是一条长期有效的保护规则，写下它的动机是保护用户在维度化改造（ADR-0005）之前生成的 `<side>-design.md` / `<side>-implement.md` **文件**。

实际运行中，该禁令被执行方（技能模板 + 人工编辑）连带套用到了 `.iagent/config.yaml` 的 `skills:` **声明条目**上。结果是：维度化之后已不存在对应文件的 `backend-design` / `backend-implement` 声明长期滞留，`iagent doctor` 每次报 2 条 warning，而没有人认为可以移除它们。

同时，`project-init` 第 11 步只实现了「追加登记」，没有对称的移除路径；对账（声明集 ↔ 磁盘集）在两个方向上都不存在。

## 决策

「存量侧别技能 MUST NOT 删除或改写」**只约束技能文件**（`.iagent/skills/*.md` 与宿主技能目录中的同名产物），**不约束** `.iagent/config.yaml` 的 `skills:` 声明条目。

声明条目的处置遵循：

1. **默认保留**：系统 MUST NOT 自动移除任何声明。
2. **逐份确认**：仅在 `project-init` 第 11 步的声明对账环节，对解析为 `exists=false` 的声明逐条向用户呈现「移除 / 保留」。
3. **受守护的移除**：`iagent skills --prune <names>` 只接受缺失声明的名称；有效声明或未声明名称 → 整批拒绝、非零退出、不写盘。
4. **写回保真**：移除走逐行段替换，`skills:` 段外的注释、空行与未知配置段逐字保留。
5. **不自动登记**：目录中存在但未声明的文件仅报告（`declarationAudit.undeclared` + doctor warning），不做自动补声明。

## 理由

- **语义准确性**：文件是用户资产，删除不可逆；配置声明是可重建的元数据，移除可逆（重新生成即恢复）。用同一句禁令覆盖两者是范畴错误。
- **可操作性**：不区分两者时，残留声明永远无法清理，`doctor` 的告警失去信号价值（长期告警 = 背景噪声）。
- **安全性**：即使澄清了边界，移除仍受「逐份确认 + 白名单守护 + 整体拒绝」三重约束，不会演变为自动清理。

## 备选方案

| 方案 | 否决理由 |
| :--- | :--- |
| 保持现状（声明永不可移除） | 残留声明无法收敛，告警失去意义；用户已明确要求一致性 |
| 自动移除全部缺失声明 | 违反「破坏性改动先暂停并确认」；用户可能有意保留「待创建」条目 |
| 自动登记未声明文件 | 改变了技能的加载面，可能把用户实验性文件纳入正式技能集合 |
| 把该边界写进规格正文而不立 ADR | 规格会随变更演进被改写，而这条边界是长期语义契约 |

## 影响

- `project-init` 第 11 步新增声明对账子步骤（11.9）。
- `src/core/project-skills.ts` 新增 `scanSkillFiles` / `auditSkillDeclarations`。
- `src/core/project-config.ts` 新增 `removeSkillFromConfig`。
- `iagent skills` 新增 `--prune` 与 `declarationAudit` 增量字段。
- `iagent doctor` 新增 `skill-declaration-drift` warning。
- 本机 `.iagent/config.yaml` 经确认移除 `backend-design` / `backend-implement` 两条声明（技能文件本就不存在，未涉及文件删除）。
