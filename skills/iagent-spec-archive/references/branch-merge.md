## 归档合并与移除协议

**## 分支状态（handoff 包并列节，与六节并列、不计入六节）**：由**首个创建 worktree 的技能**在创建后立即写入，字段为 `branch` / `baseBranch` / `worktreePath` / `branchMode` / `createdAt`；`branchMode` 取值域为 `worktree` / `none`（旧值 `work-branch` 仅兼容读并记 WARN）。`worktreePath` 为相对项目根的 `.worktrees/<name>`（正斜杠归一化）。worktree 建立后流程内全部读写与命令 cwd MUST 以 `worktreePath` 为根；读取方**只读复用**，段缺失 / 字段缺失 / 旧 `work-branch` 时按 `branchMode=none` 继续并记 WARN，MUST NOT 猜测 worktree 路径或分支名。

### 归档合并与移除步骤

读 `## 分支状态`；缺失或 `branchMode≠worktree` → 跳过合并与移除并记日志（旧 `work-branch` 记 WARN 后跳过）。否则**默认自动合并**（不再呈现合并确认门）：`iagent git worktree --merge <name> --into <baseBranch> --json`（内部先校验主工作区当前分支 === `baseBranch`，不一致暂停报告、MUST NOT 强制 `git checkout`）→ 成功 `iagent git worktree --remove <name> --json`（`git worktree remove` + `git branch -d`，失败仅 WARN + 残留路径）→ 推送确认门照常。**用户显式指令优先**（拒绝合并 → 保留 worktree 与分支；指定目标分支 → 按指定；要求保留 → 不移除）。**冲突 / 主工作区脏导致失败** → 暂停列清单，MUST NOT 自动 `git stash` / `git merge --abort` / `git reset --hard` / 丢弃产出。**合并失败 MUST NOT 回滚归档**、MUST NOT 改写 `openspec/changes/archive/**`。

### 非目标

**worktree 分支隔离的非目标（全流程一致）**：① **不覆盖 SVN 项目** —— 由 `iagent-svn-commit` 承担，分支语义不适用；② **不实现自动冲突解决** —— 冲突一律暂停由用户处置；③ **`spec-bulk-archive` 不纳入** —— 沿用整批一次提交，不做分支合并；④ **MUST NOT 自动 `git stash` / `git merge --abort` / `git reset --hard` / 丢弃产出**；⑤ **MUST NOT 在主工作区强制 `git checkout` 覆盖用户的分支切换**。
