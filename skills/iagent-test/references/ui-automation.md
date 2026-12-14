## UI 自动操作层协议

> 主 SKILL 1.4 已给出触发条件与边界；本文件是判定表、探测命令、证据模板与 blocked 原因清单的全文。

### U1. 触发判定表

按顺序判定，任一不满足即记录不执行结论并停止（MUST NOT 静默跳过）：

| # | 条件 | 探测方式 | 不满足时的记录 |
|---|---|---|---|
| 1 | 项目为 web 前端形态 | 读 `.iagent/scan-baseline.json` 的 `projectType`，取值 `frontend-app` / `web-fullstack` / `legacy-web` | `not-applicable` + 形态依据 |
| 2 | 显式启用 | `.iagent/config.yaml` 的 `testGate.uiVerification` 为 true，或 tasks.md 含 `[UI测试]` 任务 | 「UI 层未启用（可配置 testGate.uiVerification 开启）」 |
| 3 | 运行时可用 | `ego-browser --version` 退出码 0 | `blocked` +「ego-browser 未安装」+ 指向 project-init Step 0.5 |
| 4 | 应用可访问 | dev server 已在配置声明的地址可访问，或项目给出了启动命令 | `blocked` +「应用不可访问」+ 已尝试的地址/命令 |

### U2. 运行时准备（三步，顺序固定）

1. **探测**：`ego-browser --version`。失败 → 转 U5 的 blocked 记录。
2. **取指南**：`ego-browser skill`。输出以 `[ego-browser:skill] end of guide` 结尾才算完整；缺失说明被截断，落盘到临时文件分次读取。
3. **按指南执行**：指南给出当前安装版本对应的工具集与调用形态。**MUST 以指南为准**，MUST NOT 依赖本文件或主 SKILL 的记忆。

`ego-browser skill` 报未知命令 → 安装版本过旧：记 WARN，询问用户后按官方 `references/install.md` 指引升级（`ego-browser upgrade`）；升级失败保持 `blocked`。

### U3. 场景设计（沿用小节口径）

UI 层不新增场景设计方法，仍用 BCDE 四象限，但**断言对象换为页面可见结果**：

| 场景类型 | UI 层示例 |
|---|---|
| Basic | 填全合法字段并提交 → 出现成功提示且列表新增一行 |
| Boundary | 必填项留空提交 → 出现字段级错误提示且不产生新行 |
| Design | 重复提交同一表单 → 只生成一条记录（幂等可见结果） |
| Exception | 后端返回 5xx（mock 或不可达） → 页面出现错误态（非白屏、非静默成功） |

UI 四状态口径（Loading → Empty → Error → Data）在页面级同样适用：断言 MUST 覆盖被测页面实际具备的状态。

### U4. 证据模板

写入 `test-report.md` 的「UI 自动操作层」小节，逐行一条：

```markdown
### UI 自动操作层

- 触发条件：形态=web-fullstack、开关=config、运行时=ego-browser 2.x、应用=http://localhost:5173
- 结论：pass | fail | blocked

| 步骤 | 操作 | 预期 | 实际 | 证据 |
| :--- | :--- | :--- | :--- | :--- |
| U1 | 打开 /login | 出现登录表单 | 出现用户名与密码输入框 | snapshot: u1-login.txt |
| U2 | 填入合法账号并提交 | 跳转 /dashboard 且出现欢迎文案 | URL=/dashboard，欢迎文案存在 | snapshot: u2-dashboard.txt |
| U3 | 提交空表单 | 出现「用户名必填」 | 出现该提示 | snapshot: u3-empty.txt |
```

证据列填快照 / 截图引用；MUST NOT 粘贴含凭据的页面内容。

### U5. blocked 原因清单（固定取值）

环境类原因 MUST 取下列固定表述之一（便于汇总与排查），并附一条具体排查指向：

| 原因 | 固定表述 | 排查指向 |
|---|---|---|
| 运行时缺失 | `blocked: ego-browser 未安装` | 运行 iagent 的 project-init 技能 Step 0.5，或按 lite.ego.app 官方步骤安装 |
| 平台不支持 | `blocked: 平台不支持（ego lite 仅 macOS / Windows）` | 换用支持的平台，或将 UI 验证留在本地执行 |
| 应用不可访问 | `blocked: 应用不可访问` | 启动 dev server 并确认地址与端口 |
| 需人工登录 | `blocked: 需人工登录` | 在 ego lite 中手动完成登录后重跑 |
| 版本过旧 | `blocked: ego-browser 版本过旧` | 按官方指引运行 ego-browser upgrade |

断言失败 **不是** blocked：环境就绪但页面结果不符时记 `fail`，计入测试门范围内失败。

### U6. 运行命令与隔离

- UI 层 MUST 使用**独立命令与独立产物目录**（如 `tests/ui/` 与 `pnpm test:ui`），MUST NOT 并入单元测试命令；
- 单元测试套件 MUST NOT 因 UI 层缺失而失败；反之 UI 层失败不影响单元测试结论的统计；
- UI 证据与单元测试证据在测试报告中分节呈现，`**summary**:` 行只反映单元 / 功能级用例。

### U7. 边界（重申）

- MUST NOT 自动清除 Cookie / 缓存 / 站点存储：部分清除会波及整个浏览器 profile，残留状态导致的断言失败应记 `fail` 并交用户决定；
- MUST NOT 写凭据 / Token / 用户数据到制品或证据；需要登录态时只用用户已在 ego lite 中建立的会话；
- MUST NOT 生成独立可复跑测试脚本：本层形态是 agent 驱动 + 逐条证据。
