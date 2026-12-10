# CoStudy 伴学 · 功能整合交接单（分支 `feat/ux-billing-role-progress`）

- **基线版本**：`origin/main` (`22faf22`, tag `v1.0.28`)
- **目标分支**：`feat/ux-billing-role-progress`（未触碰 `main`，供审查、排版与打包 `CoStudy-Desktop-Setup.exe`）
- **本地验证说明**：全部 9 项交互与视觉改动已在本机 Electron 桌面运行环境（`v1.0.28`）逐项验证并通过，再以模块化 TypeScript/JS 源码形式干净移植到本分支；由于本机未安装全局 `node`/`pnpm`/`tsc`/`makensis`，请在打包机上执行 `pnpm run typecheck && pnpm run build` 后打包 Windows 安装包。

---

## 本次模块化改动清单（共 9 项）

### 1. 角色工坊精简与「＋ 新建角色」入口重排
- `src/renderer/src/card-editor.ts`：角色卡头部操作区仅保留「保存」按钮（移除新建 / 复制 / 删除 / 导入 / 导出冗余入口）。
- `src/renderer/src/app/studio.js`：移除左侧「模板起步」区块及相关渲染/事件。
- `src/renderer/src/mode-home.ts`：
  - 恢复角色工坊右上角深松绿胶囊按钮 `＋ 新建角色`（`.mh-entry-top`）。
  - 「怎么造这个角色？」弹层仅保留左列两张卡片（「自己调参数」「让 AI 写」），统一暖纸/暖石/深松绿/浅粉灰配色，去除底部提示语，修复向导弹层 `.mh-wizard > .mh-close` 右上角绝对定位。

### 2. 角色工坊全字段自动保存与持久化修复
- `src/main/character.ts`、`src/main/index.ts`（`cards:get` / `applyCardPatch`）：持久化 `ageRating`、`stage`、`exercise`、`errorMode`、`explain`（讲解比例）及 12 维滑条。
- `src/renderer/src/card-editor.ts`：为角色工坊全部表单项接入防抖自动保存（输入 `450ms`、滑条 `220ms`、下拉/分段 `80ms`），失焦、切换角色、切换页面（`disposePage`）与 `beforeunload` 前立即落盘；无卡时自动新建首张卡并激活；无须重挂表单即可同步左侧卡名与灵动岛当前角色名；避免使用可能被遮蔽的 `CSS.escape`。
- `src/renderer/src/cards-ui.ts`、`src/renderer/src/main.ts`：使用 `window.__ceHydrating` 防止切卡回填误触发脏保存；修复 `[data-in="nickname"]` 回填并补全桌面端 `catchphrase` / `stage` / `exercise` / `errorMode` / `explain` 回填。

### 3. 记忆库迁移至左上角「设置」菜单
- `src/renderer/src/learn-ui.ts`：移除伴学页底部 dock 的圆形「忆」按钮。
- `src/renderer/src/account-ui.ts`：在左上角「设置」菜单新增「记忆库」入口，直接调用 `openMemoryLibrary()`。

### 4. 按角色隔离会话上下文 + 轻量切换选择 + 中立进度交接
- **新增模块**：
  - `src/shared/role-switch.ts`：`RoleSwitchMode` / `RoleSwitchInfo` / `RoleSwitchResult` 共享类型。
  - `src/renderer/src/role-switch-ui.ts`：轻量切换选择弹窗（恢复上次对话 / 带着当前学习进度新开对话 / 开启全新对话）与可折叠 `.rs-handoff-banner` 样式；注册 `window.__costudySwitchRole`（按用户要求，伴学页头部不显示「切换角色 ▾」按钮，角色切换从角色工坊触发）。
- `src/main/cards.ts`：公开 `CardStore.activeId()`。
- `src/main/learn/session-store.ts`：`SessionMeta` 增加 `cardId` / `handoffBrief` / `handoffFromName`，新增 `bindSessionCard`、`findLatestSessionForCard`、`ensureSessionForCard`。
- `src/main/learn/retrieval.ts`：`searchSessions` 支持按 `cardId` 过滤跨会话 BM25 召回，防止其他角色语气污染。
- `src/main/index.ts`：新增 `buildNeutralHandoff` 与 IPC `session:role-switch-info`、`session:switch-role`；`session:ensure` 改为 `ensureSessionForCard`；`completeLearnReply` 按 `session.cardId` 锁定角色卡并注入客观进度交接摘要。
- `src/renderer/src/learn-ui.ts`：注册 `window.__costudyResetCompanionView`，在 `renderHistory` 顶部渲染客观进度交接折叠条。

### 5. 核心弹窗视觉统一（暖纸 `#f5f4f0` × 暖石 `#faf9f6` × 深松绿 `#2f4d41`）
- `src/renderer/src/memory-ui.ts`：暖石统计胶囊、深松绿检索按钮与筛选激活态、卡片化记忆列表与虚线空态。
- `src/renderer/src/app/wizard.js`：暖石左侧步骤卡、修复 `.tpl-head` 头像与标题左对齐间距、深松绿选中态与主按钮。
- `src/renderer/src/m3-ui.ts`：「跟 AI 聊出来」暖石对话舞台、居中提示胶囊、深松绿发送键、统一可聚焦资料输入卡片。

### 6. 联网参考资料默认折叠卡片
- `src/renderer/src/learn-ui.ts`、`src/renderer/src/app/companion.js`：将伴学回复下方的平铺 `.src-list` 改为默认折叠的 `<details class="src-fold">`（「联网参考资料 · N 条」），展开后展示暖石卡片与 2 行截断的深松绿外链。

### 7. 费用账单模块（真实 Token 计费 + 单价自定义）
- **新增模块**：
  - `src/shared/billing.ts`：账单与单价共享类型。
  - `src/main/billing/ledger.ts`：落盘至 `<dataDir>/账单/明细.jsonl` 与 `<dataDir>/账单/单价配置.json`，内置主流模型人民币/百万 Token 单价预设、缓存命中省钱统计、自定义单价与字符估算兜底。
  - `src/renderer/src/billing-ui.ts`：费用账单弹窗（累计/今日/本月 KPI 卡、近 7 天柱状趋势图、按模型统计与行内调价表单、最近调用明细、两段式清空）。
- `src/shared/chat-stream.ts`、`src/main/llm/client.ts`、`src/main/llm/tools-loop.ts`：流式请求携带 `stream_options: { include_usage: true }`（对 400/415/422/501 自动降级回退），完整捕获 `[DONE]` 前尾包 `usage` 并记账。
- `src/main/index.ts`、`src/preload/index.ts`、`src/renderer/src/env.d.ts`、`src/renderer/src/account-ui.ts`：注册 `billing:summary` / `billing:save-rate` / `billing:reset-rate` / `billing:clear` IPC，在左上角「设置」菜单显示「账单」项与实时 `¥` 徽标。

### 8. 实时学习计划进度监测、诚实学习报告与「开始提升」联动
- `src/shared/study-plan.ts`：`StageKeyPoint`、`StagePointEvaluation`、`StageSummary`、`StudyPlanCompleteResult` 扩展真实进度、对话轮次、做题数/正确率、提升方案、鼓励语与 `boostAction`（均为向后兼容的可选字段）。
- `src/main/study-plan/store.ts`：
  - 新增 `computeKeyPointProgress`、`calcStageProgress`、`trackStudyPlanProgress`；取消未学知识点默认的 `0.25/0.65/0.8` 虚高，未学严格为 `0%`；纯对话未做题封顶 `45%`，做题正确率低于 `75%` 封顶 `82%`；仅当阶段内全部知识点达到 `100%` 才自动完成阶段。
  - 取消手动勾选完成权限（`toggleStageKeyPoint` 保持只读兼容）。
  - 总体进度（右栏与首页 `src/renderer/src/app/home.js`）按全方案所有阶段的全部知识点真实进度求平均。
- `src/main/study-plan/summary.ts`：严格锁定各知识点真实百分比；`< 100%` 输出具体提升方案与 `boostAction`；`= 100%` 不再生成提升方案，只给鼓励语；绝不强制标记未满 100% 的阶段为完成。
- `src/main/index.ts`：在 `learn:quiz-answer` 与 `completeLearnReply` 中接入 `trackStudyPlanProgress`。
- `src/renderer/src/study-plan-panel.ts`：移除知识点复选框与「完成本阶段并生成总结」，每个知识点下方展示进度条、百分比胶囊与真实学习依据；改为「生成当前学习报告」+「查看上次学习报告」；报告内未满 100% 知识点配备「开始提升 →」按钮，点击后通过 `window.__costudySendMessage` 自动在伴学区按方案教学或出题。

### 9. 互动题卡「提交答案」自动发送所选选项推进学习
- `src/renderer/src/learn-ui.ts`：在 `submitQuiz` 成功提交作答后自动发送 `我选了X选项`（如 `我选了C选项`），驱动伴学角色立即接续讲解与引导；暴露 `window.__costudySendMessage`。
- `src/renderer/src/app/companion.js`：选中选项与「提交答案」按钮配色统一为深松绿（`#2f4d41`）。

---

## 新增 IPC 通道一览
| 通道名 | 用途 |
|---|---|
| `billing:summary` | 读取累计/今日/本月花费、近 7 天趋势、按模型统计与最近调用明细 |
| `billing:save-rate` | 保存指定模型的自定义输入 / 缓存 / 输出单价并重算账单 |
| `billing:reset-rate` | 恢复指定模型的内置默认单价 |
| `billing:clear` | 清空本地账单流水（`账单/明细.jsonl`） |
| `session:role-switch-info` | 查询当前角色与目标角色的会话历史状态，决定是否弹出切换选择 |
| `session:switch-role` | 按 `resume` / `handoff` / `fresh` 切换角色并隔离上下文 |

---

## 打包机验收建议
```bash
git fetch origin
git checkout feat/ux-billing-role-progress
pnpm install
pnpm run typecheck
pnpm run build
# 确认无报错后按现有 release 流程生成 CoStudy-Desktop-Setup.exe 并合入 main
```
