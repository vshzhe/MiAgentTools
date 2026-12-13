## L-1 MODIFIED 块必须包含主规格的全部场景
- **症状**：iagent spec sync 报 modified-scenario-drift，提示 MODIFIED 块有 3 个场景而主规格有 6 个
- **根因**：delta spec 的 MODIFIED 块是整块替换语义，写成只含变更后的场景会静默丢弃主规格中未重述的既有场景；场景比较是多重集而非子集
- **正确做法**：写 MODIFIED 块前先读主规格对应 Requirement 的全部 Scenario，逐条保留并按变更调整；新增场景另起 ADDED Requirement 而不是塞进 MODIFIED
- **证据**：src/core/spec/specs-apply.ts:937
- **适用范围**：spec | openspec/changes/**/specs/**
- **发现于**：archive-docs-sync / doctor-docs-drift
- **状态**：active
