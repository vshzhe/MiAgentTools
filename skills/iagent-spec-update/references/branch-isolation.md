## worktree 分支隔离实现协议

**## 分支状态（handoff 包并列节，与六节并列、不计入六节）**：由**首个创建 worktree 的技能**在创建后立即写入，字段为 `branch` / `baseBranch` / `worktreePath` / `branchMode` / `createdAt`；`branchMode` 取值域为 `worktree` / `none`（旧值 `work-branch` 仅兼容读并记 WARN）。`worktreePath` 为相对项目根的 `.worktrees/<name>`（正斜杠归一化）。worktree 建立后流程内全部读写与命令 cwd MUST 以 `worktreePath` 为根；读取方**只读复用**，段缺失 / 字段缺失 / 旧 `work-branch` 时按 `branchMode=none` 继续并记 WARN，MUST NOT 猜测 worktree 路径或分支名。

### worktree 准入（apply / debug / update / propose）

**worktree 准入（Step 5.5 设计确认门之后、Step 6 批调度之前，强制）**

1. 运行 `iagent git status --json` 探测 Git 可用性与仓库状态：`installed=false` / `repoRoot` 缺失（非仓库）→ 置 `branchMode=none` 并记 WARN，在主工作区照常继续（行为与无 worktree 能力时一致）；`detached=true` → 置 `branchMode=none` 并记 WARN（detached HEAD 无法确定基分支），在主工作区照常继续
2. 可用 → 运行 `iagent git worktree --create <change-name> --branch iagent/<change-name> --json`（幂等：`created` / `reused` 均视为就绪；已存在 worktree（中断续跑 / 已在目标 worktree 内 / 空目录或失效注册已安全自愈）→ 复用同一 worktree，不重置不覆盖；主工作区存在未提交改动 MUST NOT 阻断；`failed` / 非法名 → MUST 把返回的 `code` / `reason` / `hint` 记入 WARN 并向用户展示，MUST NOT 只写 `branchMode=none` 而不输出原因，随后降级 `branchMode=none` 并继续；`branch-in-use` / `target-dir-exists` 等无法自愈的失败按 `hint` 提示手工处置）
3. 成功 → 把状态写入 handoff 包 `## 分支状态`（`branch` / `baseBranch` / `worktreePath` / `branchMode=worktree` / `createdAt`）；种子化 warnings 非空时记 WARN 并提示手工修复
4. worktree 就绪后，后续所有文件读写与命令 cwd MUST 以 `worktreePath` 为根，`.openspec-tmp/` 证据落在 worktree 内；工作根的解析优先取返回的 `worktreeAbsolutePath`，缺失时以 `repoRoot` + `worktreePath` 拼接，MUST NOT 直接相对当前 cwd 拼接 `worktreePath`

**MUST NOT 在主工作区 `git checkout` 切换分支**、**MUST NOT 自动 `git stash`**、**MUST NOT 覆盖既有同名 worktree / 分支**。`branchMode=none` 时保持主工作区既有行为。

### 实现期提交（apply）

**worktree 模式下的实现期提交**：`branchMode=worktree` 时，Step 10.5 的「只暂存不提交」升级为**精确提交到 worktree 内工作分支** —— 固定清单（`proposal.md` / `design.md` / `tasks.md` / `exploration.md` / `.openspec.yaml` / `specs/**/*.md`）+ 本次变更相关代码改动，逐条 `git add -- <具体路径>` 后 `git commit`（cwd=`worktreePath`；提交信息沿用 `iagent-commit` 规范，尾行 `提案: <change-name>`）；提交前展示拟暂存清单，失败记 WARN 不阻断。**MUST NOT 使用 `git add -A` / `git add .` / 目录通配**。该提交属**实现期隔离动作**（合并的前提），MUST NOT 表述为归档自动提交；`branchMode=none` 时保持原「只暂存不提交」。

### 验证后自动合并与移除（debug / spec-update）

读 `## 分支状态`，`branchMode=worktree` 才执行（`branchMode=none` 跳过合并与移除并记日志）。授权 = debug Phase 7 / spec-update 第 6 步 **验证 PASS**；回执带 `mergeAuthorized` / `mergeResult`，**MUST NOT 写 `## 已确认门`**（域外 id 触发 `invalid-receipt`）。`iagent git worktree --merge <name> --into <baseBranch> --json` → 成功 `iagent git worktree --remove <name> --json`（失败仅 WARN）；**冲突暂停列清单，MUST NOT abort**，冲突不构成验证失败；非冲突失败 WARN。不新增停点。全文见 `references/branch-isolation.md`。

### 数据种子化与工作根

创建 worktree 时自动从主工作区复制 `.iagent/` 与 `openspec/`（含未跟踪 / 被忽略内容），并为 `node_modules` / `.venv` 建立目录联接或符号链接（单项失败记 WARN 不阻断）。worktree 建立后流程内所有文件读写、命令 cwd 与 `.openspec-tmp/` 证据均以 `worktreePath` 为根。

### 非目标

**worktree 分支隔离的非目标（全流程一致）**：① **不覆盖 SVN 项目** —— 由 `iagent-svn-commit` 承担，分支语义不适用；② **不实现自动冲突解决** —— 冲突一律暂停由用户处置；③ **`spec-bulk-archive` 不纳入** —— 沿用整批一次提交，不做分支合并；④ **MUST NOT 自动 `git stash` / `git merge --abort` / `git reset --hard` / 丢弃产出**；⑤ **MUST NOT 在主工作区强制 `git checkout` 覆盖用户的分支切换**。
