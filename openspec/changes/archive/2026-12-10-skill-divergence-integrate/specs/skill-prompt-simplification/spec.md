## ADDED Requirements

### Requirement: 跨模板重复表述的收敛

工作流技能套件的正文 SHALL 对以下跨模板重复表述收敛到单一源，MUST NOT 在各模板内各写一份副本：

| 重复表述 | 单一源 | 收敛方式 |
| :--- | :--- | :--- |
| 门白名单与 MUST NOT 确认清单 | `src/core/templates/prompt-gate.ts` 的 `renderGateWhitelistSection` | 插值引用 |
| 纸迹三项校验与硬约束声明 | 探索协议（`spec-explore` 的 `references/exploration-protocol.md`） | 下游只保留结论字段与指针 |
| 续跑契约与回执处置 | `src/core/host-orchestration/render.ts` 的 `renderContinuationContract` | 生成期注入 |
| D1-D10 + B1-B7 验证清单 | `src/core/templates/verify-checklist.ts` 的 `renderVerifyChecklist` | 插值引用 |
| 影响面五维推理镜头 | `src/core/templates/divergence.ts` | 插值引用 |

#### Scenario: 新增同类规则时只改一处

- **WHEN** 需要调整门白名单或验证清单措辞
- **THEN** 修改 SHALL 只发生在对应单一源模块，MUST NOT 逐模板手改副本

#### Scenario: 重复副本被识别并收敛

- **WHEN** 审阅生成后的技能正文
- **THEN** 同一硬约束 MUST NOT 在同一技能的主文件与 references 中重复成段出现，主文件 SHALL 以指针替代

### Requirement: 简化不得放松的约束清单

提示词简化 SHALL 只删除重复与合并同类门，MUST NOT 降低任何约束强度：

- 门白名单 5 类 MUST NOT 减少：需求澄清 / 功能流程图门 / 实现测试桥 / 归档桥 / 破坏性改动确认
- 破坏性改动确认门（`destructive-change`）MUST NOT 被跳过、豁免或改为可选
- D1-D10 维度编号、B1-B7 边界项与 90% 通过阈值 MUST NOT 改变
- 技能 `allowedTools` MUST NOT 扩大
- `MUST` / `MUST NOT` 语句 MUST NOT 降级为 `SHOULD` / 建议性表述
- 单一源约束（技能 ID 派生、指令引用、产物落点、版本判定、模板单一源）MUST NOT 弱化

#### Scenario: 简化后约束等价

- **WHEN** 审阅简化前后的技能正文
- **THEN** 每条原 `MUST` / `MUST NOT` 约束 SHALL 在简化后仍以同等强度存在或有单一源承载，MUST NOT 消失

#### Scenario: 门结构不变

- **WHEN** 审阅简化后的探索与工作流技能
- **THEN** 门数量、门出口与停点语义 SHALL 与简化前一致

### Requirement: 技能体积验收口径

技能主 SKILL.md SHALL 保持在行数与字符双预算内，且本变更涉及的技能正文 SHALL 相对简化前下降：

- 主文件 MUST ≤ 500 行且 ≤ 20000 字符（`test/skill-size-budget.test.ts` 守护）
- `spec-explore` / `spec-propose` / `workflow` / `auto-workflow` 四份主文件的行数与字符数 SHALL 均低于简化前基线
- 体积下降 MUST NOT 通过删除受保护约束达成（见「简化不得放松的约束清单」）

#### Scenario: 体积下降且预算不破

- **WHEN** 运行技能体积测试
- **THEN** 全部技能 SHALL 在双预算内，且四份核心技能主文件的统计值 SHALL 低于基线

#### Scenario: 快照与生成一致

- **WHEN** 运行 `pnpm build && pnpm generate:skills` 后执行 `pnpm test`
- **THEN** `skills/` 快照 SHALL 与模板生成结果一致（`test/skills-parity.test.ts` 通过）
