# Tasks: lessons-out-of-iagent

## 1. 路径常量与读写

- [x] 1.1 [代码] 教训库落点常量改为 `docs/lessons`
  - 文件：`src/core/lessons.ts`
  - 验证：`LESSONS_DIR_NAME === 'docs/lessons'`；`lessonFilePath` 返回 `docs/lessons/<topic>.md`
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：新增教训写入新落点

- [x] 1.2 [代码] `readLessonStore` 增加过渡期读取回退
  - 文件：`src/core/lessons.ts`
  - 验证：`docs/lessons/` 缺失某 topic 时回退读 `.iagent/lessons/` 并记 WARN；新位置优先
  - Spec Ref：lesson-loading-contract / 过渡期读取回退
  - Scenario Ref：未迁移的旧教训仍可读

- [x] 1.3 [代码] `appendLesson` 惰性创建改到 `docs/lessons/`
  - 文件：`src/core/lessons.ts`
  - 验证：目录不存在时只建 `docs/lessons/`，不碰 `.iagent/` 其它内容
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：新增教训写入新落点

## 2. 一次性迁移

- [x] 2.1 [代码] 新增 `migrateLessonsToDocs(projectRoot)`
  - 文件：`src/core/lessons.ts`
  - 验证：逐 topic 复制后删源；冲突不覆盖 + WARN；失败保留源 + WARN；幂等
  - Spec Ref：lesson-loading-contract / 教训库一次性迁移
  - Scenario Ref：逐 topic 迁移

- [x] 2.2 [代码] `init` 调用迁移（配置读取之前）
  - 文件：`src/commands/init.ts`
  - 验证：迁移在最前，早于既有旧装机迁移之后的配置读取
  - Spec Ref：lesson-loading-contract / 教训库一次性迁移
  - Scenario Ref：逐 topic 迁移

- [x] 2.3 [代码] `update` 调用迁移（配置读取之前）
  - 文件：`src/commands/update.ts`
  - 验证：同上
  - Spec Ref：lesson-loading-contract / 教训库一次性迁移
  - Scenario Ref：幂等

## 3. 协议与文档表述

- [x] 3.1 [代码] `rule-loading-protocol.ts` 路径表述改为 `docs/lessons/`
  - 文件：`src/core/templates/rule-loading-protocol.ts`
  - 验证：正文不再含 `.iagent/lessons/`
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：规则三层不受影响

- [x] 3.2 [代码] `lessons-protocol.ts` 检查并按需更新路径表述
  - 文件：`src/core/templates/lessons-protocol.ts`
  - 验证：正文无 `.iagent/lessons/` 残留
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：规则三层不受影响

- [x] 3.3 [使用说明] `AGENTS.md` 规则 12 路径表述同步
  - 文件：`AGENTS.md`
  - 产出：`AGENTS.md`
  - 验证：`pnpm test -- test/doc-anchors.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：规则三层不受影响

## 4. 测试

- [x] 4.1 [测试][单元][P0] 落点断言：`add` 写入 `docs/lessons/` 且 `path` 字段正确
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：新增教训写入新落点

- [x] 4.2 [测试][单元][P0] 迁移逐 topic 搬运且内容逐字不变
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库一次性迁移
  - Scenario Ref：逐 topic 迁移

- [x] 4.3 [测试][单元][P0] 迁移冲突不覆盖并记 WARN
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库一次性迁移
  - Scenario Ref：目标已存在不覆盖

- [x] 4.4 [测试][单元][P1] 迁移幂等（源不存在时零写入）
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库一次性迁移
  - Scenario Ref：幂等

- [x] 4.5 [测试][单元][P1] 迁移失败保留源文件且不抛错
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库一次性迁移
  - Scenario Ref：迁移失败不阻断

- [x] 4.6 [测试][单元][P0] 读取回退：旧位置独有 topic 可读且记 WARN
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 过渡期读取回退
  - Scenario Ref：未迁移的旧教训仍可读

- [x] 4.7 [测试][单元][P1] 新位置优先且不合并两侧
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 过渡期读取回退
  - Scenario Ref：新位置优先

- [x] 4.8 [测试][单元][P1] `iagent rules --json` 形状不变（不含教训库）
  - 文件：`test/lessons-protocol.test.ts`
  - 验证：`pnpm test -- test/lessons-protocol.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：规则三层不受影响

- [x] 4.9 [测试][功能][P1] `docs/lessons/` 未被 gitignore 命中
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- test/lessons.test.ts`
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：落点可入库

## 5. 快照

- [x] 5.1 [代码] `pnpm build && pnpm generate:skills` 重生成快照
  - 文件：`skills/**`
  - 验证：`test/skills-parity.test.ts`、`test/skill-size-budget.test.ts` 通过
  - Spec Ref：lesson-loading-contract / 教训库落点与入库性
  - Scenario Ref：规则三层不受影响

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/lessons.ts` | 1.1、1.2、1.3、2.1 |
| `src/commands/init.ts` | 2.2 |
| `src/commands/update.ts` | 2.3 |
| `src/core/templates/rule-loading-protocol.ts` | 3.1 |
| `src/core/templates/lessons-protocol.ts` | 3.2 |
| `AGENTS.md` | 3.3 |
| `test/lessons.test.ts` | 4.1-4.7、4.9 |
| `test/lessons-protocol.test.ts` | 4.8 |
| `skills/**` | 5.1 |
