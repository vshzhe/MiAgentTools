## ADDED Requirements

### Requirement: git worktree 子命令

`iagent git` 命令组 SHALL 新增 `worktree` 子命令（支持 `--json`），参数与输出契约如下：

| 参数 | 说明 |
| :--- | :--- |
| `--create <name>` | 创建 / 复用 `.worktrees/<name>` 工作树与分支（幂等） |
| `--remove <name>` | 移除 worktree 并删除已合并分支 |
| `--merge <name>` | 将 worktree 分支合并回目标分支（先校验主工作区当前分支） |
| `--branch <branch>` | 指定工作分支名（缺省 `iagent/<name>`） |
| `--base <branch>` | 指定基分支（缺省当前分支） |
| `--into <branch>` | merge 的目标分支（缺省当前分支） |

- `--json` 输出 SHALL 为确定性 JSON：`{ action: 'created'|'reused'|'removed'|'skipped'|'failed', worktreePath?: string, branch?: string, baseBranch?: string, reason?: string, warnings?: string[] }`；merge 输出 `{ ok, merged, conflicts[], detail? }`
- `--create` 失败（非法名 / Git 不可用 / 分支不一致）SHALL 以非 0 退出码结束并给出 `reason`
- `--remove` 失败 SHALL 以非 0 退出码结束并给出 `reason`（技能按 WARN 处理，不阻断）
- `--merge` 冲突 / 分支漂移 SHALL 以非 0 退出码结束并输出 `conflicts[]` 或 `detail`，MUST NOT 自动 abort
- 既有 `status` / `init` / `branch` / `merge` 子命令契约 MUST NOT 改变

#### Scenario: worktree --create 输出契约

- **WHEN** 在 Git 仓库执行 `iagent git worktree --create worktree-branch-isolation --branch iagent/worktree-branch-isolation --json`
- **THEN** 输出 SHALL 含 `action: 'created'`、`worktreePath: '.worktrees/worktree-branch-isolation'`、`branch`、`baseBranch`，退出码 0

#### Scenario: worktree --merge 冲突输出契约

- **WHEN** 执行 `iagent git worktree --merge x --into main --json` 且产生冲突
- **THEN** 输出 SHALL 含 `ok: false`、`merged: false`、`conflicts: [<文件>]`，退出码非 0

#### Scenario: worktree --remove 输出契约

- **WHEN** 执行 `iagent git worktree --remove x --json` 且 worktree 干净、分支已合并
- **THEN** 输出 SHALL 含 `action: 'removed'`，退出码 0

### Requirement: 补全表同步（worktree）

`src/commands/completion.ts` 的 `IAGENT_COMMANDS` 表中 `git` 条目 SHALL 同步新增子命令与参数：`subcommands` 增 `worktree`，`flags` 增 `--branch` / `--base` / `--merge`。

#### Scenario: 补全覆盖 worktree 子命令

- **WHEN** 生成 bash / pwsh 补全脚本
- **THEN** 脚本 SHALL 含 `worktree` 子命令与 `--branch` / `--base` / `--merge` 参数
