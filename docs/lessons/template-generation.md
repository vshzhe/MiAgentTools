## L-1 模板字符串内的 Markdown 反引号必须转义
- **症状**：pnpm build 报 TS1005 ',' expected；报错行指向模板正文里的 Markdown 表格
- **根因**：模板正文用 TS 模板字符串书写，正文里的反引号（U+0060）未做转义（缺反斜杠前缀），提前终止了模板字符串字面量
- **正确做法**：在 Template.instructions 里书写正文反引号时统一加反斜杠前缀转义（涵盖 Markdown 表格、行内代码与代码块围栏三种场景）
- **证据**：src/core/templates/workflows/spec-archive.ts:335
- **适用范围**：spec, impl | src/core/templates/**
- **发现于**：archive-docs-sync
- **状态**：active
