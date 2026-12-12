## ADDED Requirements

### Requirement: 四项内容核验

自校验 SHALL 在技能产物已写入磁盘后，对产物内容与项目实际做四类**确定性**核验，全部为纯函数、可单测、无 AI 判分参与：

1. **计数声明核对**：抽取正文中「`N` + 量词 + 名词」形式的数量断言，按同行反引号内的路径或 glob 定位作用域，实际枚举后比对。
2. **锚点内容核对**：取规则行内的标识符 token，与锚点所指行的实际内容做包含判定。
3. **覆盖矩阵一致性**：维度技能集合与覆盖复核的 `expected` 集比对。
4. **负向断言反向核实**：对「MUST NOT 假定 X」类断言，核验 X 在源码中确实不存在。

核验 SHALL 只读取产物的既有结构，MUST NOT 修改产物。

（D1）

#### Scenario: 计数声明与实际不符

- **WHEN** 产物写「`apps/server/kbhub/services/`（17 个文件）」，而该目录实际有 20 个 `.py` 文件（排除 `__init__.py`）
- **THEN** 计数核对 SHALL 判该条为缺陷，缺陷项记录声称值、实际值与作用域路径
- **AND** 该缺陷计入评分分母并降低得分

#### Scenario: 计数声明无法定位作用域

- **WHEN** 产物写「31 张表」但同行与相邻行都没有可定位的路径或 glob
- **THEN** 该条 SHALL 记为 `skipped`，MUST NOT 计入评分分母
- **AND** MUST NOT 因无法核验判为缺陷

#### Scenario: 锚点行号偏移导致内容不匹配

- **WHEN** 产物写「未分类哨兵 `UNCATEGORIZED = "__none__"`（证据：`page.tsx:15`）」，而第 15 行的实际内容是 `const PAGE_SIZE = 50;`（真实内容在第 14 行）
- **THEN** 锚点内容核对 SHALL 判该条为缺陷，因为规则行内的标识符 token `UNCATEGORIZED` 与第 15 行内容无重叠

#### Scenario: 中文摘要不参与锚点内容匹配

- **WHEN** 规则行的中文描述与锚点行代码措辞完全不同，但标识符 token 命中
- **THEN** 该条 SHALL 判为通过，MUST NOT 因中文表述差异判缺陷

#### Scenario: 覆盖矩阵存在缺失维度

- **WHEN** 项目类型判定某维度 `applicable`，但磁盘上没有声明该维度的技能文件
- **THEN** 覆盖矩阵一致性核对 SHALL 判该条为缺陷并列出缺失维度 id

#### Scenario: 项目类型未知

- **WHEN** 项目类型判定为 `unknown`
- **THEN** 覆盖矩阵一致性核对 SHALL 记 `skipped` 并附 WARN，其余三项照常执行

### Requirement: 负向断言反向核实的依赖目录排除

负向断言核实 SHALL 在排除依赖目录与缓存目录后检索源码，MUST NOT 因依赖包内存在同名符号而误判断言失效。

排除集 SHALL 复用预扫描的内置忽略目录清单（`BUILTIN_IGNORED_DIR_NAMES`），并额外包含 `.venv` / `site-packages` / `__pycache__`。

（D6）

#### Scenario: 依赖包内的同名符号不导致误判

- **WHEN** 产物断言「MUST NOT 假定存在重试框架」（本项目无 tenacity），而 `apps/codegraph/.venv/Lib/site-packages/filelock/_api.py` 内含 `backoff` 字样
- **THEN** 负向核实 SHALL 判该断言成立，因为依赖目录已被排除

#### Scenario: 项目源码中确实存在被否定的事物

- **WHEN** 产物断言「MUST NOT 假定存在重试框架」，而项目源码（非依赖目录）中存在 `import tenacity`
- **THEN** 负向核实 SHALL 判该断言为缺陷

### Requirement: 评分与阈值判定

自校验 SHALL 为每份维度技能计算 0-100 的确定性评分，评分公式为**等权**：`score = 通过项数 / 参与项数 × 100`，`skipped` 项 MUST NOT 计入分母。

通过阈值 SHALL 为 **90**，且 MUST 复用 `verify-checklist.ts` 的 `VERIFY_THRESHOLD` 数值语义（MUST NOT 另立第二个数字）。

（D2 / D5）

#### Scenario: 得分达到阈值

- **WHEN** 某维度技能参与核验 20 项，通过 18 项
- **THEN** 评分 SHALL 为 90，判定为达标
- **AND** 该维度 MUST NOT 进入修复循环

#### Scenario: 得分低于阈值

- **WHEN** 某维度技能参与核验 20 项，通过 16 项
- **THEN** 评分 SHALL 为 80，判定为未达标
- **AND** 缺陷清单 SHALL 列出 4 个失败项的具体内容

#### Scenario: 全部检查项被跳过

- **WHEN** 所有检查项均因无法确定性核验而记 `skipped`
- **THEN** 评分结果 SHALL 为「无法评估」，MUST NOT 报 100 分
- **AND** 该维度 MUST NOT 被判为达标

### Requirement: 缺陷驱动的修复循环

评分低于阈值时，工作流 SHALL 产出逐维度缺陷清单，并**只重蒸馏失败维度**，MUST NOT 重蒸馏得分已达标的维度。

修复循环上限 SHALL 为 **3 轮**；达上限仍低于阈值时 MUST 停止循环、保留得分最高的一轮产物并报告。

（D4 / D8）

#### Scenario: 只重蒸馏失败维度

- **WHEN** 8 份维度技能中 2 份低于阈值、6 份达标
- **THEN** 下一轮 SHALL 只重蒸馏那 2 份
- **AND** MUST NOT 触碰那 6 份已达标的产物

#### Scenario: 第 3 轮仍不达标

- **WHEN** 同一维度连续 3 轮评分均低于 90
- **THEN** 循环 SHALL 停止
- **AND** SHALL 保留三轮中得分最高的一份产物并报告该维度仍未达标

### Requirement: CLI 评分输出

`iagent skills` SHALL 提供 `--score` 选项输出逐维度评分表；`--json` 输出的 `validation` 对象 SHALL 含评分与缺陷字段。

新增字段 SHALL 为**增量扩展**，既有消费方只读 `groups` 与既有 `validation` 字段时行为不变。

（D3）

#### Scenario: 默认输出不含评分表

- **WHEN** 执行 `iagent skills` 且不带 `--score`
- **THEN** 输出 SHALL 保持既有形态，MUST NOT 追加评分表

#### Scenario: --score 输出评分表

- **WHEN** 执行 `iagent skills --score --json`
- **THEN** 每个维度技能的 `validation` SHALL 含 `score`、`passed`、`defects` 字段
- **AND** 缺陷项 SHALL 包含检查类型、声称值 / 实际值与证据位置

### Requirement: 无法确定性核验的项按跳过处理

任何无法通过确定性手段核验的检查项 SHALL 记为 `skipped` 并附跳过理由，MUST NOT 判为缺陷、MUST NOT 计入评分分母。

（D9）

#### Scenario: 计数声明缺少作用域线索

- **WHEN** 数量断言附近没有可定位的路径或 glob
- **THEN** 该条 SHALL 记为 `skipped` 并附理由「无法定位计数作用域」

#### Scenario: 负向断言缺少确定性判据

- **WHEN** 「MUST NOT 假定 X」中的 X 无字符串或依赖层面的确定性判据
- **THEN** 该条 SHALL 记为 `skipped` 并附理由「无确定性判据」
