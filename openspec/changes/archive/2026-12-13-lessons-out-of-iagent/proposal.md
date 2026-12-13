## Why

教训库当前落在 `.iagent/lessons/<topic>.md`（`src/core/lessons.ts:24` 的 `LESSONS_SUBDIR` / `:27` 的 `LESSONS_DIR_NAME`）。而 `.gitignore:19` 的 `.iagent/` 整目录忽略规则使这些文件**无法入库**：

```
.gitignore:19:.iagent/    .iagent/lessons/spec-sync.md
```

后果是团队协作下教训只在本机生效 —— 同一类坑每个人都要重新踩一遍，而教训库恰恰是「跨会话、跨人」沉淀运行期经验的设计。

本次会话实测印证：补录 4 条教训（MODIFIED 场景漂移、模板反引号转义、正则假阳性、步骤编号撞号）后 `git status` 显示**无可提交内容**，全部被忽略。

## What Changes

- **教训库落点迁至 `docs/lessons/<topic>.md`**：`docs/` 已被仓库纳管（`git ls-files docs` 有 8 份文档），无需改 `.gitignore`。
- **新增一次性迁移**：`migrateLessonsToDocs(projectRoot)` 把 `.iagent/lessons/*.md` 逐 topic 迁到 `docs/lessons/`；目标已存在时**保留两侧并记 WARN**（MUST NOT 覆盖用户文件）。
- **读取回退（过渡期）**：`docs/lessons/` 中缺失的 topic，若 `.iagent/lessons/` 存在同名文件则仍可读，并记 WARN 提示迁移。避免用户未跑 `init` / `update` 时教训静默消失。
- **迁移内置于 `init` / `update`**：与既有旧装机迁移同一位置（配置读取前），避免被 reconcile 误判。
- **文档与协议同步**：`AGENTS.md` 规则 12、`src/core/templates/rule-loading-protocol.ts:96`、`src/core/templates/lessons-protocol.ts` 的路径表述统一改为 `docs/lessons/`。

破坏性变更：**路径变更**（`.iagent/lessons/` → `docs/lessons/`）。已通过「自动迁移 + 读取回退」对冲；`iagent lessons` 命令的选项与输出形状不变。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `lesson-loading-contract`: 教训库落点由 `.iagent/lessons/` 改为 `docs/lessons/`，并新增迁移与读取回退要求。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `LESSONS_DIR_NAME` | `src/core/lessons.ts:27` | `commands/lessons.ts:136/138`（文本渲染）、`lessons.ts` 内部 | `test/lessons.test.ts`、`test/lessons-command.test.ts` | 由 `.iagent/lessons` 改为 `docs/lessons` |
| `LESSONS_SUBDIR` | `src/core/lessons.ts:24` | 仅本模块 | 同上 | 改为 `docs` 相关常量或直接内联 |
| `lessonFilePath` | `src/core/lessons.ts:161` | `appendLesson` | `test/lessons.test.ts` | 落点改为 `docs/lessons/` |
| `readLessonStore` | `src/core/lessons.ts:402` | `selectLessons` / `verifyLessons` / `commands/lessons.ts` | `test/lessons.test.ts`、`test/lessons-command.test.ts` | 增加 legacy 回退与 WARN |
| `appendLesson` | `src/core/lessons.ts:476` | `commands/lessons.ts` | 同上 | 惰性创建改到 `docs/lessons/` |
| `migrateLessonsToDocs`（新增） | `src/core/lessons.ts` | `commands/init.ts`、`commands/update.ts` | 新增测试 | 逐 topic 迁移，冲突不覆盖 + WARN |
| `rule-loading-protocol.ts` | `src/core/templates/rule-loading-protocol.ts:96` | 12 个技能模板正文 | `test/rule-loading-contract.test.ts` | 路径表述改为 `docs/lessons/` |
| `lessons-protocol.ts` | `src/core/templates/lessons-protocol.ts` | 4 个接入技能 | `test/lessons-protocol.test.ts` | 检查是否含路径表述并按需更新 |

### 直接影响的文件

- `src/core/lessons.ts`: 落点常量、`lessonFilePath`、`readLessonStore`、`appendLesson`，新增 `migrateLessonsToDocs`
- `src/commands/init.ts` / `src/commands/update.ts`: 调用迁移
- `src/core/templates/rule-loading-protocol.ts`: 路径表述
- `test/lessons.test.ts` / `test/lessons-command.test.ts`: 路径断言与回退用例
- `AGENTS.md`: 规则 12 的路径表述
- `skills/**`: `pnpm build && pnpm generate:skills` 重生成

### 向后兼容

- **已存在的教训**：由 `migrateLessonsToDocs` 自动迁移；迁移失败或冲突时两侧并存并记 WARN，MUST NOT 丢数据。
- **未跑迁移的用户**：读取回退保证 `.iagent/lessons/` 的教训仍可读（带 WARN 提示）。
- **CLI 契约不变**：`iagent lessons add|list|verify` 的选项、`--json` 字段形状不变；`path` 字段值变为 `docs/lessons/<topic>.md`。
- **`.gitignore` 无需改**：`docs/` 已纳管（`docs/project/`、`docs/agent-contract.md` 等均在库中）。
