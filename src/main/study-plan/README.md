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
| `src/renderer/src/study-plan/panel.ts` | 伴学页可收起与展开的计划栏、原文摘录与阶段总结 |

## 宿主最小接线点（仅 4 处，方便审查与合入）

1. **`src/main/index.ts`**：
   - 调用 `registerStudyPlanIpc({ ... })` 注册 `plan:*` IPC；
   - 在 `runLearnReply` 系统提示词中追加 `buildStudyPlanPromptBlock(config.dataDir, text)`。
2. **`src/preload/index.ts` & `src/renderer/src/env.d.ts`**：
   - 暴露 `window.costudy.studyPlan.*` 桥接方法与类型声明。
3. **`src/renderer/src/main.ts`**：
   - 调用 `installStudyPlanUi()`。
4. **`src/renderer/src/app/home.js`**：
   - 首页「添加资料」打开导入弹窗。「今日学习计划」卡片读取 `studyPlan.active()` 同步展示当前教材方案进度。

## 渲染与文件导入

- 伴学视图挂载时创建侧栏。方案变更时更新当前进度，并保留侧栏的滚动位置。
- 桌面版收起侧栏后，可从聊天区右侧的「展开学习计划」恢复。窄窗口在输入框左侧的学习计划抽屉查看。
- 拖入文件时由 preload 从浏览器 File 对象获取本地路径，主进程校验发送窗口与绝对路径后解析。
