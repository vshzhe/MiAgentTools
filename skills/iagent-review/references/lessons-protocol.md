**教训加载（规则基线之后执行，非阻断）**

规则基线建立后、进入实质工作之前，按本技能类型拉取相关教训：

- 执行 `iagent lessons list --json --type <本技能类型> [--scope <本阶段相关路径 glob>]`（单次最多 50 条，超出置 `truncated`）
- **按证据强度分级使用**：
  - **必读**：`status=active` 且 `evidence` 非空 → MUST 读取并在执行中遵守
  - **参考**：`status=active` 但 `evidence` 为空 → MAY 读取，MUST NOT 作为硬约束引用
  - **排除**：`待合并` / `superseded` → 默认不返回；确需查阅时显式传 `--include-inactive`
- **声明**：在读取声明中列出加载结果；回执可选字段 `lessonsRead` 填本次加载的教训 id
- **禁止**：MUST NOT 在技能启动期全量读取整个教训库；MUST NOT 把教训并入规则三层（`always` / `phase` / `onDemand`）
- **失败**：读取失败 → 记 WARN 并声明「教训未读」，MUST NOT 伪装为已读

**阶段收尾自评（教训沉淀，非阻断）**

收尾前回顾本阶段是否出现失败、重试或修复；**触发信号**：见本技能主文件「阶段收尾自评」段的触发信号。

- **判定为有教训** → 组装条目并执行 **一次** `iagent lessons add`（传 `--topic` / `--title` / `--symptom` / `--root-cause` / `--fix` / `--evidence` / `--applies` / `--scope` / `--found-in`）：
  - `标题`：一句话概括该坑；`根因`：真正原因（非表象）；`正确做法`：下次该怎么做（祈使句）
  - `证据`：`文件:行` 或命令输出片段；确实无法追溯时留空（该条只作参考，不进必读集合）
  - `适用范围`：技能类型标签（如 `spec,impl`）+ 可选路径 glob（如 `src/core/templates/**`）
  - `发现于`：`<change-name> / <阶段> / YYYY-MM-DD`
  - 同指纹（标题 + 根因）已被记录时命令返回 `duplicate`（no-op）；内容不同时旧条目标「待合并」，**MUST NOT 覆盖或删除旧条目**
- **判定为无教训** → 直接继续收尾，MUST NOT 写入空条目、MUST NOT 请求用户确认
- **失败处置** → 写入 / 读取失败、目录不可建、无写权限一律只记 WARN 并在收尾摘要说明，**MUST NOT 阻断收尾或归档**
