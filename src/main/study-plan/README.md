# Study Plan 模块（类 DeepTutor 教材驱动伴学与阶段总结）

本模块将「教材上传解析 → 分阶段学习方案（Mastery Path）→ 伴学实时进度与后续路线 → 阶段完成自动总结」封装为独立内聚模块，方便主仓库审查、排版调整与统一打包。

## 目录结构

| 路径 | 职责 |
| --- | --- |
| `src/shared/study-plan.ts` | 跨进程共享类型（`StudyPlan` / `StudyStage` / `StageSummary` / IPC 契约） |
| `src/main/study-plan/index.ts` | 主进程唯一对外入口：`registerStudyPlanIpc(deps)` + `buildStudyPlanPromptBlock` |
| `src/main/study-plan/parser.ts` | 零 Python 依赖多格式解析（PDF / DOCX / PPTX / MD / TXT）与 BM25 原文片段召回 |
| `src/main/study-plan/store.ts` | `<dataDir>/学习方案/` 本地持久化、多方案切换、进度统计与上下文提示词拼装 |
| `src/main/study-plan/generator.ts` | DeepTutor 风格分阶段方案生成（含 JSON 容错与无 API Key 章节拆解兜底） |
| `src/main/study-plan/summary.ts` | 阶段学习总结生成，并自动同步 `points.ts`（间隔复习）与 `memory/store.ts`（长期记忆） |
| `src/renderer/src/study-plan/index.ts` | 渲染端唯一对外入口：`installStudyPlanUi()` + `openStudyPlanDialog()` |
| `src/renderer/src/study-plan/dialog.ts` | 「添加学习资料 → 大纲预览微调 → 确认启用」两步弹窗 |
| `src/renderer/src/study-plan/panel.ts` | 伴学页右上角「添加资料」按钮、右侧可收起进度/后续计划栏、原文摘录弹窗与阶段总结卡片 |

## 宿主最小接线点（仅 4 处，方便审查与合入）

1. **`src/main/index.ts`**：
   - 调用 `registerStudyPlanIpc({ ... })` 注册 `plan:*` IPC；
   - 在 `runLearnReply` 系统提示词中追加 `buildStudyPlanPromptBlock(config.dataDir, text)`。
2. **`src/preload/index.ts` & `src/renderer/src/env.d.ts`**：
   - 暴露 `window.costudy.studyPlan.*` 桥接方法与类型声明。
3. **`src/renderer/src/main.ts`**：
   - 调用 `installStudyPlanUi()`。
4. **`src/renderer/src/app/home.js`**：
   - 首页「今日学习计划」卡片读取 `studyPlan.active()` 同步展示当前教材方案进度。

## 本次模块化提交的关键修复

- **修复右侧计划栏按钮无法点击交互的问题**：之前 `MutationObserver` 会被 `.sp-rail` 自身 `innerHTML` 更新触发死循环重建；现已过滤自有 DOM 变更、增加 `isPainting` 锁与状态签名（`currentRenderSig`）按需更新，保留滚动位置，并对 `.sp-rail` 及其子元素显式设置 `-webkit-app-region: no-drag !important`。
- **修复中文序号重复前缀**：大模型输出「第一阶段：…」时不再重复拼接「第 1 阶段：」。
- **保留上游 `d0f5e64` 严格类型清理**：已合入上游对 `buildSummaryInnerHtml` 未使用参数的移除，未改动 `docs/`、构建产物与其它模块。
