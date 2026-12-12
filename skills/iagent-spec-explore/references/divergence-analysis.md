## 影响面推理镜头协议

### 五维定义

| 维度 | 追问 |
| :--- | :--- |
| 直接影响 | 需求字面涉及的功能与文件有哪些？ |
| 间接影响 | 哪些共享工具 / 数据模型 / 配置 / 公共组件 / 既有调用方会被牵动？ |
| 契约影响 | API / CLI / 事件 / DB schema / 文件格式是否变化？向后兼容性如何？ |
| 同类场景 | 同一模式还有哪些调用点？同类功能是否需要同步改动？ |
| 非功能影响 | 性能 / 并发 / 权限 / 可观测性 / 多语言与多平台是否受影响？ |

### 结论落点（三选一，不得新建容器）

- `## Decisions` —— 决策型结论（选了哪条路、为什么）
- `## 边界场景` —— 非功能与边界结论（故障 / 超时 / 并发 / 权限）
- `### Impact Analysis` —— 符号级影响（文件 / 调用方 / 测试面）

### 证据与留痕

- 每条 MUST 带证据位置：`文件:行` 或 类.方法；**新建**项标 `[新建]` 并写明预期产物；**推断**项标 `[推断]`
- 无法追溯证据且非新建/推断的条目 MUST NOT 进入容器
- 某维度确认无影响时**不必留痕占位** —— 不要求写 `无`，也不要求该维度出现在产物中

### 嵌入位置（探索阶段）

| 步骤 | 五维如何参与 |
| :--- | :--- |
| grill L4（跨决策一致性） | 每次确认决策后，用「间接 / 契约 / 同类」三问检查该决策是否牵动共享工具、对外契约、同类调用点；发现即记入 `## Decisions` 或 `## Pending` |
| grill L5（边界场景） | 用「非功能」一问构造边界场景（故障 / 超时 / 并发 / 权限 / 多平台），结论记入 `## 边界场景` |
| 1.5.5 功能流程图 | 节点清单的「证据位置」列天然承载「直接影响」；流程图与推理结论同一轮呈现 |
| 1.2.1 CodeGraph 扫描 | 基础扫描结果直接填充 `## Pending > For Phase 2 Impact Analysis`，作为直接影响与间接影响的证据源 |

**门预算不变**：探索阶段仍只有 1 个流程级阻塞门（flow-final-confirmation）。

### 下游承接

| 消费方 | 承接形态 |
| :--- | :--- |
| `iagent-spec-propose` | proposal `## Impact` 下的 `### Impact Analysis` 符号级表与 `### 直接影响的文件`；MUST NOT 另产独立承接表 |
| `iagent-workflow` / `iagent-auto-workflow` Phase 2.0 | 五维归集：**一次广查询 + 分维归集**，MUST NOT 逐维调 CodeGraph；CodeGraph 不可用 / busy 耗尽 → Grep 估算 + WARN，不阻塞提案 |
| `iagent-debug` 2.2.3.5 | 分级信号 (d)「需求面扩展」：受影响模块超出原需求声明面时倾向深度路径，证据源为 proposal `### Impact Analysis` |
| `iagent-spec-verify-proposal` D2/D3 | 影响范围一致性检查以 `### Impact Analysis` 为证据源 |
| `readiness.ts` | 第 5 判定 `divergence`（label「影响承接」）：proposal `## Impact` 下存在非占位承接内容（纯确定性，无 AI 语义判定） |

### 就绪门判定口径

- 新变更（`created >= 2026-11-22`）缺承接 → `fail`（`impact-handoff-missing`，`valid=false`）
- 存量变更 → `skipped` + WARN（`impact-handoff-missing-legacy`，不阻断）
- `skip_specs` / 历史 JSON-only → 按既有豁免口径（proposal 或 specs 缺失时 `skipped`）
- **不再读取 `exploration.md`**，也不校验 `## 需求发散` 段（存量旧段静默忽略）
