## ADDED Requirements

### Requirement: ego lite 运行时检测

系统 SHALL 以 `ego-browser` 命令是否可用作为 ego lite 运行时是否就绪的判据（运行 `ego-browser --version`，退出码 0 视为可用）。

检测 SHALL 落 `src/core/dependencies.ts` 单一源，供 `iagent init` 的依赖报告与 `iagent_project_init` 的 Step 0.5 共同引用，MUST NOT 在技能正文或其它模块另立第二份检测规则。

`iagent init` 的依赖报告 SHALL 在既有 `codegraph CLI` / `codegraph MCP` 两行之后追加 ego lite 行，取值：

- `已就绪` —— `ego-browser` 可用；
- `未安装（由 project-init 引导）` —— 不可用且未跳过检测；
- `跳过` —— 传入 `--no-deps`。

`iagent init` MUST NOT 因 ego lite 缺失而安装、询问或失败；`--no-deps` MUST 同时跳过 ego lite 检测。

#### Scenario: 已安装时报告就绪

- **WHEN** `ego-browser --version` 返回 0 且执行 `iagent init`
- **THEN** 依赖报告 SHALL 显示 ego lite 一行「已就绪」，且不发起任何安装动作

#### Scenario: 未安装时报告未安装

- **WHEN** `ego-browser` 不可用且执行 `iagent init`
- **THEN** 依赖报告 SHALL 显示「未安装（由 project-init 引导）」，exit code 与既有行为一致，MUST NOT 出现交互式提问

#### Scenario: `--no-deps` 跳过

- **WHEN** 执行 `iagent init --no-deps`
- **THEN** ego lite 检测 SHALL 记为「跳过」，MUST NOT 执行 `ego-browser` 探测

### Requirement: project-init 的 ego lite 环境检查与安装确认门

`iagent_project_init` SHALL 在 Step 0（Git 环境检查）之后、Step 1（读取扫描基线）之前执行 **Step 0.5「ego lite 环境检查」**，全程**非阻断**：

1. 检测 `ego-browser` 可用性；
2. **已安装** → 运行运行时探针（`ego-browser nodejs` 执行一行 `console.log` 并检查输出），通过记「ego lite 已就绪」，失败记 WARN 并跳过；
3. **未安装** → 判定平台：
   - macOS / Windows → 呈现 ⛔ **安装确认门**（门白名单第 5 类 `destructive-change`，不可豁免）：展示**官方**下载地址与安装步骤（Windows：下载安装器并在 GUI 完成 onboarding；macOS：下载 dmg 安装），以及将执行的命令（如有）；
     - **确认** → 引导用户完成安装，安装后复检（含运行时探针）；仍不可用记 WARN 并跳过
     - **拒绝** → 跳过 ego 能力，记 WARN（含官方手动安装指引）
   - 其他平台（含 Linux）→ 记 WARN「ego lite 无该平台官方构建」，跳过
4. **报告口径**：在第 12 步摘要中呈现 ego lite 检查结果（已就绪 / 未安装已引导 / 用户拒绝 / 平台不支持 / 探针失败）。

MUST NOT 在未获确认时执行任何安装动作；MUST NOT 引用官方以外的下载来源；MUST NOT 因 ego lite 不可用而中断初始化主流程或影响后续步骤。

#### Scenario: 已安装且探针通过

- **WHEN** `ego-browser` 可用且运行时探针输出预期内容
- **THEN** 技能 SHALL 记录「ego lite 已就绪」并继续 Step 1，MUST NOT 呈现安装门

#### Scenario: 未安装且用户确认（Windows）

- **WHEN** `ego-browser` 不可用、平台为 Windows，用户在安装确认门确认
- **THEN** 技能 SHALL 展示官方安装器地址与 onboarding 步骤，引导用户完成后复检；复检通过记「已就绪」

#### Scenario: 未安装且用户拒绝

- **WHEN** 用户在安装确认门拒绝
- **THEN** 技能 MUST 跳过 ego 能力并记 WARN（含官方安装指引），初始化其余步骤照常完成

#### Scenario: 平台不支持

- **WHEN** 当前平台为 Linux 或其他无官方构建的平台
- **THEN** 技能 MUST 记 WARN 并跳过，MUST NOT 呈现安装确认门

#### Scenario: 复检失败

- **WHEN** 用户完成安装引导后 `ego-browser` 仍不可用或运行时探针失败
- **THEN** 技能 MUST 记 WARN（含排查建议）并跳过，MUST NOT 阻挡后续扫描与文档落盘
