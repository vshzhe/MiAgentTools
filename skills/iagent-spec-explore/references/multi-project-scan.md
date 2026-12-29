### 1.2.1.5 多项目 CodeGraph 扫描（条件触发 — 检测到其他项目路径时执行）

**⚠️ 条件触发：仅当探索上下文含其他项目路径时执行**

1.2.1 基础扫描（当前项目）之后，系统 MUST 检查探索上下文是否含其他项目的路径（如用户指定的 `--project-path`、自动迁移的 SOURCE_PROJECT/TARGET_PROJECT，或对话中确认的路径）。

**检测到其他项目路径时**：

1. 对每个其他项目路径**按 CodeGraph 主通道探测**（MUST NOT 用 `.codegraph/` 目录存在性判定可用性）：
   - 直接以 `projectPath` 切换并调用主通道 `codegraph_explore` 一次广查询；成功即视为该项目可用
   - 查询失败 / busy / 锁冲突 / 超时 → 记录 WARN「其他项目 <path> CodeGraph 不可用 — 降级到 Glob/Grep」，仅对该项目降级到 Glob/Grep
   - 宿主暴露的 `codegraph_files` / `codegraph_search` / `codegraph_context` 仅在需要时追加使用；缺失不判不可用

2. **由主 agent 对所有检测到的项目串行扫描**：
   - 在单一主上下文内**串行**扫描全部检测到的项目；MUST NOT 为每个项目路径各开一个子代理（避免 N 次重复冷启动）
   - 主 agent SHALL 对每个项目以 `projectPath` 切换到该项目路径并调用主通道 `codegraph_explore` 一次广查询（获取文件结构、符号与上下文）
   - 宿主同时暴露 `codegraph_files` / `codegraph_search` / `codegraph_context` 时 MAY 追加使用；缺失时 MUST NOT 记为索引不可用，MUST NOT 反复调用缺失工具
   - 限制扫描深度：`maxDepth: 3`、`maxNodes: 20`（工具支持时），避免结果过多
   - 扫描过程 MUST NOT 修改任何文件

   - **扫描收束**：扫描完所有项目后 MUST 立即停止并返回发现 —— MUST NOT 进入 plan 模式 / 设计模式 / 提出后续步骤 / 建议实现；扫描的唯一产出是按项目分组的结构化发现；流程推进只由编排器掌握
   - **MUST 只做增量查询**：扫描 MUST 只覆盖 1.2.1 基础扫描未覆盖的部分；MUST NOT 重新推导当前项目探索文件中已有的信息
   - 每个项目施加 120s 预算（超预算 → 该项目按 WARN 降级到 Glob/Grep）

3. **按项目降级（项目粒度）**：
   - 某项目 CodeGraph 未初始化、其扫描失败或超出 120s 预算时：**只有该项目**按 WARN 日志降级到 Glob/Grep —— 其他项目照常扫描
   - 单个项目失败 MUST NOT 影响其他项目
   - 某其他项目路径与当前项目路径相同时，主 agent SHALL 跳过该项目
   - 运行时无法访问其他项目索引时：全部项目按 WARN 日志降级到 Glob/Grep

4. 把结果**合并**进 exploration.md：
   - 写入 `## Codebase Findings > ### Other Project Findings` 子段
   - 结果加项目路径前缀，便于归属清晰
   - 结果含：发现的文件、识别出的符号与调用链

5. **未检测到其他项目路径时**：
   - 不触发跨项目扫描
   - 按既有 1.2.2 流程不变继续

**降级（回退）**：跨项目扫描失败、扫描超时，或目标项目未初始化 CodeGraph 时：
- 按 WARN 记录具体失败原因
- 该项目降级到 Glob/Grep
- 不重试失败的扫描
- 该降级不影响当前项目的扫描结果

**强制检查点**：
- 系统 MUST 在 1.2.1 基础扫描完成后执行本检查
- 存在其他项目路径时，系统 MUST 尝试跨项目扫描（含降级路径）
- 进入 1.2.2 之前 MUST 把结果写入 exploration.md
- 本检查 MUST NOT 阻塞主流程 —— 失败时优雅降级

