## 主规格同步排障手册（归档 Step 4 按需查阅）

### 诊断码 → 修复动作

| 诊断码 | 含义 | 修复动作 |
|---|---|---|
| `modified-not-found` | MODIFIED 的目标 requirement 不在主规格中 | 目标名写错或主规格确实没有该块。**MUST NOT 静默按 ADDED 追加** —— 要么修正为精确名，要么把该需求移到 `## ADDED Requirements` |
| `modified-scenario-drift` | MODIFIED 块丢了主规格已有场景（多重集比较） | 把主规格中缺失的场景补进 MODIFIED 块后重跑 |
| `added-near-miss` | ADDED 名与既有块仅大小写/空白不同 | 精确对齐头；若确为修改，改用 MODIFIED 并写精确名 |
| `removed-missing-near-miss` | REMOVED 名拼写与既有块近似但不精确 | 精确对齐头（不精确匹配不会执行删除） |
| `rename-*-near-miss` | RENAMED 的 FROM/TO 与既有块近似 | 精确对齐 FROM/TO |
| `conflict-*` | 跨段冲突（如同时 ADDED 与 MODIFIED 同名） | delta 自身矛盾，二选一后重写 |
| `dup-*` | 同一段内重复 requirement | 合并为一条 |
| `unpaired-rename` | FROM/TO 未成对 | 每条重命名写成紧邻的 `FROM:` + `TO:` 两行 |
| `target-structurally-invalid` | 主规格结构破损（混入 delta 头 / 头在段外 / 段内重名） | 先修主规格结构，再重跑 |
| `no-operations` | delta 未解析出任何操作 | 补 `## ADDED/MODIFIED/REMOVED/RENAMED Requirements` 段 |

### 通用原则

- **MUST NOT 手工编辑 `openspec/specs/`** 绕过内核（会绕过指纹复核与全量校验）；
- 修复的是 **delta**（变更目录内），不是主规格；
- 修复后重跑 `--dry-run` 预检，`ok=true` 再执行正式 sync；
- 超过 3 轮 → 走三出口（手动编辑 / 返回探索 / 查看差异），MUST NOT 跳过同步直接归档。

### capability 退休（`retire_capabilities`）

- 仅当 `.openspec.yaml` 写明 `retire_capabilities: true` 才允许删除**已清空**的主规格；
- 未声明时 `iagent spec retire` 只列候选、不删除（**MUST NOT 从 delta 形状推断授权**）；
- 主规格非空 → 内核拒绝（`skipped` 说明原因），MUST NOT 绕过内核手工 `rm`；
- 目标必须位于 `openspec/specs/` 内（含符号链接解析围栏），否则拒绝；
- 只删除 `<capability>/spec.md`，父目录保留。
