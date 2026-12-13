## Context

教训库当前落在 `.iagent/lessons/`（`src/core/lessons.ts:24/27`），被 `.gitignore:19` 的 `.iagent/` 整目录忽略。

`docs/` 已被仓库纳管（`docs/project/`、`docs/agent-contract.md`、`docs/migration-guide.md` 等 8 份文档在库中），且 `git check-ignore docs/lessons/x.md` 返回未忽略 —— 直接放 `docs/lessons/` 即可入库，**无需改 `.gitignore`**。

本次会话实测：补录 4 条教训后 `git status` 为空，全部被忽略。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/lessons.ts` | 教训库内核（路径 / 读写 / 筛选 / 健康度） | 落点改为 `docs/lessons/`；新增迁移函数与读取回退 | 中：路径是写入面，迁移必须不丢数据 |
| `src/commands/init.ts` / `update.ts` | 装机入口 | 调用迁移（必须在配置读取前） | 中：顺序错了会被 reconcile 误判 |
| `src/core/templates/rule-loading-protocol.ts` | 规则三层加载细则（12 模板引用） | 路径表述改为 `docs/lessons/` | 低：纯文本替换 |
| `AGENTS.md` | 仓库守则（规则 12） | 路径表述同步 | 低 |

## Goals / Non-Goals

**Goals**:
- 教训库文件可入库，团队共享。
- 既有本机教训自动迁移，不丢数据。
- CLI 契约保持不变。

**Non-Goals**:
- 不改 `.gitignore`（`docs/` 已纳管，无需改）。
- 不改教训条目的字段结构、状态机、指纹算法。
- 不改 `iagent lessons` 的命令选项与 `--json` 字段形状。
- 不把教训并入规则三层（`always` / `phase` / `onDemand`）—— 该禁令不变。

## Decisions

### D1: 落点选 `docs/lessons/`
- **选择**：`docs/lessons/<topic>.md`。
- **理由**：`docs/` 已纳管且 `docs/lessons/` 未被任何忽略规则覆盖（实测 `git check-ignore` 无命中）；语义上也贴合「项目知识文档」家族。
- **备选**：① `openspec/specs/<cap>/lessons.md` —— 与既有 `explorations.md` 记忆机制撞概念；② 改 `.gitignore` 局部放行 `.iagent/lessons/` —— 需改造规则链（父目录排除时 `!` 不生效），风险高于收益；③ 仓库根 `lessons/` —— 与 `skills/`、`scripts/` 并列但语义模糊。

### D2: 自动迁移内置于 `init` / `update`
- **选择**：新增 `migrateLessonsToDocs(projectRoot)`，在 `init` / `update` 的**配置读取之前**调用。
- **理由**：与既有旧装机迁移同一位置与同一纪律（必须最先执行，否则旧路径产物会被 reconcile 误判为孤立）。
- **备选**：独立 CLI 命令（用户不会主动跑）；不迁移只靠读取回退（文件永远留在忽略目录里）。

### D3: 迁移冲突不覆盖
- **选择**：目标 `docs/lessons/<topic>.md` 已存在时，**保留两侧**并记 WARN（列出 topic 与两侧路径）。
- **理由**：迁移是数据搬运，不是合并；静默覆盖会丢用户手写内容。合并语义需要按条目指纹去重，属独立能力，不在本次范围。
- **备选**：按条目合并（范围膨胀）；覆盖（丢数据）。

### D4: 读取回退（过渡期）
- **选择**：`readLessonStore` 在 `docs/lessons/` 缺失某 topic 时，回退读 `.iagent/lessons/` 同名文件，并记 WARN 提示运行 `iagent update` 迁移。
- **理由**：用户可能不立即跑 `init` / `update`；没有回退会让既有教训**静默消失**（比"读旧位置"更糟）。
- **备选**：只读新位置（静默丢数据）；只读旧位置（新写法读不到）。

### D5: 迁移函数放在 `lessons.ts`，不新建模块
- **选择**：`migrateLessonsToDocs` 与既有内核同文件。
- **理由**：迁移只操作教训库自身路径，依赖 `lessonFilePath` / `parseLessonFile` / `renderLessonEntry` 等本模块私有能力；新建模块反而要导出内部实现。
- **备选**：新建 `lesson-migration.ts`（与 `legacy-migration.ts` 并列）—— 该模块针对的是**配置与产物**迁移，教训库迁移粒度小，不值得独立。

### D6: 迁移只搬文件，不改内容
- **选择**：整文件 `copyFile` + 删除源，MUST NOT 重新序列化条目。
- **理由**：保持文件逐字不变，避免解析-渲染往返引入格式差异（与「配置保真搬运」同一纪律）。
- **备选**：解析后重新渲染（可能改格式）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 迁移丢数据 | D3 冲突不覆盖 + 先复制后删源 + 失败记 WARN 保留源 |
| 用户不跑 init/update 导致读不到旧教训 | D4 读取回退 |
| 迁移顺序错被 reconcile 误判 | D2 固定在配置读取之前（与既有旧装机迁移同位置） |
| `docs/lessons/` 被未来 ignore 规则波及 | 规格中声明该路径为教纳入库面；`test/lessons.test.ts` 断言落点 |
| 团队共享后教训库膨胀 | 既有 `MAX_LIST_ITEMS=50`、`OVERSIZED_TOPIC_THRESHOLD=200` 与 `verify` 的 `oversized-topic` 告警不变 |
| 迁移在 `update` 中对已迁移用户反复执行 | 幂等：源目录不存在时直接返回；目标已存在时不覆盖 |
