## Context

`parseProjectConfig`（`src/core/project-config.ts:645`）用 `readListSection(raw, /^rules:/).filter(isSkillType)` 读取 `rules:`，非类型 id 的条目被静默丢弃。`RULE_FILE_NAMES`（`:395`）与 `ruleFileNameFor` / `ruleFileTypeFor`（`:425` / `:435`）已是类型→语义名的唯一真源，但解析链**未消费反查能力**，造成「文件名形态」的声明无法生效。

`ensureProjectConfig`（`:954`）在 created 分支写 `defaultConfigFileContent()`；exists 分支只转 `repairRuleFiles`（`:859`，仅维护 `rules/*.md` 文件），不触碰 `rules:` 段。`iagent update`（`src/commands/update.ts:169`）同样只调 `repairRuleFiles`。`iagent project-init` 技能（`src/core/templates/workflows/project-init.ts:176`）的步骤链为 0 Git → 1 基线 → … → 9 context → 10 规则蒸馏 → 11 技能蒸馏，无 config 对齐步骤。

段替换原语已具备且被 context / workflows / tools / skills 使用（`replaceConfigSectionInRaw:1037`、`replaceConfigSection:1087`、`findListSectionEnd:1105`），可复用于 `rules:`。

探索产出：`exploration.md`（D1-D6、流程基准节点 N1-N16、需求发散五维）。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/project-config.ts` | 配置解析 / 回写 / 规则文件维护的单一真源 | 新增 `normalizeRuleEntry` / `writeRulesToConfig` / `alignRulesInConfig`；`parseProjectConfig` 改归一化；`ResolvedProjectConfig` 加 `ruleWarnings`；默认模板注释补充 | 解析语义扩展若漏归一化会回退到静默丢弃（缓解：单测覆盖三形态） |
| `src/commands/update.ts` | `iagent update` 编排 | 在 `repairRuleFiles` 后接入 `alignRulesInConfig`，报告新增对齐明细 | 插入顺序错会让对齐读不到修复后的文件（缓解：与 init 同序，均在 config 读取前） |
| `src/commands/config.ts` | `config show` / `--set` | `runConfigShow` 追加 `ruleWarnings` 行 | 输出行新增可能影响快照测试（缓解：仅在非空时输出） |
| `src/core/templates/workflows/project-init.ts` | 初始化技能正文与指令派生的唯一源 | 新增 Step 10.5（对齐），编号顺延说明 | 正文行数预算（≤500）；改模板须 `pnpm build && pnpm generate:skills` |
| `src/core/templates/workflows/project-init.ts` + `skills/` | 静态快照 | 重新生成快照 | 不重生成会使 `test/skills-parity.test.ts` 失败 |
| `docs/*`、`README.md`、`AGENTS.md` | 用户文档 | 规则条目形态与保留契约表述更新 | 文档与代码再次漂移 |

## Goals / Non-Goals

**Goals**:
- `rules:` 的语义名写法不再被静默丢弃，且非法条目有 WARN 出口（D1）
- init / update / project-init 三路径对 `rules:` 做非破坏、幂等的对齐（D2 / D6）
- 默认模板与文档共同锚定类型 id 为 canonical，语义名作为等价写法（D3 / D4）
- 向后兼容：类型 id 行为、旧类型 id 拒绝、用户条目保留（D5）

**Non-Goals**:
- 不改 `workflows:` / `tools:` / `skills:` 的列表语义（同类场景判定为无需扩展）
- 不引入 YAML 依赖、不重新序列化 config.yaml
- 不改 `iagent generate --type` / `iagent rules --type` 的参数取值域
- 不负责旧类型 id 的迁移（归 `legacy-migration`）
- 不改变三层规则加载（`rule-selection.ts`）的判定算法

## Decisions

### D1: rules 条目归一化（canonical = 类型 id）
- **选择**: 新增 `normalizeRuleEntry(entry): SkillType | null` —— 先 `isSkillType(entry)`，否则若 `entry` 以 `.md` 结尾取 stem 再试 `isSkillType`，否则 `ruleFileTypeFor(entry.endsWith('.md') ? entry : `${entry}.md`)`。类型集合按首次出现去重（`Set` 保序）。
- **理由**: 复用既有反查单一源；类型 id 是 specs 既有契约；去重防两形态并存重复注入。
- **备选**: 以文件名为 canonical（否决：需改多处规格与 `generate --type` 心智）；双形态不归一化（否决：长期双轨漂移）。

### D2: 对齐原语与判定
- **选择**: `writeRulesToConfig(projectRoot, types: SkillType[])` 复用 `replaceConfigSection` + `findListSectionEnd`；`alignRulesInConfig(projectRoot)` 读取原文 → 归一化 → 求缺失管理型类型 → 缺失为空则返回 `unchanged`，否则在**原条目序列末尾**追加 `type` 形式并写回。
- **理由**: 与 context / workflows / tools 回写同构；逐行替换保注释与未知段；追加而非重排满足 D2 硬约束。
- **备选**: 全量重写为三类型（否决：删用户条目）；只在 `--force` 时对齐（否决：与自动更新诉求不符）。

### D3: 默认模板
- **选择**: `defaultConfigFileContent()` 的 rules 值保持 `impl` / `test` / `spec`，注释增加「也可写语义名（coding-rules / testing-rules），两者等价」。
- **理由**: 避免改变新装 config 字节契约；注释承担说明。
- **备选**: 改为语义名（否决：与 canonical 决策冲突）。

### D4: 文档与规格同步
- **选择**: `README.md` / `docs/getting-started.md` / `docs/project/security/安全规范.md` / `AGENTS.md` 更新形态说明；`iagent-rules-config` 的「config.yaml 已存在逐字保留」表述收窄为「除 `rules:` 段外逐字保留，rules 段仅做非破坏对齐」。
- **理由**: 消除文档与实现漂移；契约表述需与新行为一致。
- **备选**: 只改代码（否决：用户确认范围为四份文档）。

### D5: 兼容边界
- **选择**: 未知条目保留并 WARN；`tr_*` 视为非法条目（不归一化）；声明了但文件缺失的条目不被对齐删除。
- **理由**: 静默失败是最难排查的形态；删除用户声明属破坏。
- **备选**: 自动删除非法条目（否决：破坏用户文件）。

### D6: project-init 的 Step 10.5
- **选择**: 在 Step 10 之后新增「config rules 对齐」，用 `iagent rules --json` 的 config 源 `rules` 字段核对，缺失时按与 `writeRulesToConfig` 同源的规则追加；空操作时仅报告。非阻断。
- **理由**: 与 D-Q5「双挂点」历史模式一致（技能侧 + CLI 侧）；CLI 不可用时技能可等价改写（Read + Write）。
- **备选**: 仅 CLI 路径（否决：技能初始化路径仍留不一致；用户确认三处都对齐）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 归一化放宽后，用户误写恰好等于某映射外类型的 stem（如 `commit`）会被当作合法类型 | 这是既有 `ruleFileTypeFor` 契约（映射外回退名），非本次新增；文档写明 |
| config `rules:` 段被反复对齐导致注释错位 | 段替换只替换 `rules:` 头与其列表体，注释块独立于段外；幂等测试 + 字节断言 |
| `ResolvedProjectConfig` 新增必填字段破坏外部构造方 | 检索确认无外部构造（仅 `readProjectConfig` 内部构造），测试中如有构造需同步 |
| project-init 模板正文超 500 行预算 | Step 10.5 控制在 ~15 行，并下沉细节到 `references/` 或复用既有段落 |
| 生成快照与模板不一致 | 改动后执行 `pnpm build && pnpm generate:skills`，由 `skills-parity` 测试守护 |
