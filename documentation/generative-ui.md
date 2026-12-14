# 生成式教学界面

CoStudy 使用 Electron、TypeScript、原生 DOM 和 electron-vite。桌面端伴学对话由主进程请求兼容 OpenAI 的模型接口，支持流式预览和 MCP 工具循环，会话保存为 JSONL。GitHub Pages 网页版通过 `docs/bridge.js` 请求模型，以浏览器存储保存会话。两端共用聊天渲染、Markdown、KaTeX 和交互卡片。原有单选卡与本地实验插件继续走各自的路径。

## 使用方式

直接对搭子描述想做的实验，例如「生成一个可以逐步演示选择排序过程的交互界面」。搭子会根据问题判断是否需要演示，回复可同时包含说明文字和交互模块。「暂停并收起」保存模块使用 `ui.save` 提交的状态并停止运行。「重新开始」从初始化数据重来。「重新生成」根据原问题发起新的一轮模型请求。

### 对照实验

展开演示下方的「对照实验」，调整参数后保存 A，再改变一个量并保存 B。点击「切回 A」或「切回 B」会在新的隔离环境中恢复所选状态，替换当前未保存的操作。每张演示保留两组，可覆盖，收起和重新开始均保留。测验不提供此功能。

恢复依赖模块正确使用 `ui.save` 和 `ui.load`。操作记录最多展示最近八个控件的采样值或点击次数，并非全部变量的实时读数。桌面端紧接演示追问「对比两组，为什么不同」时，搭子可参考两组操作。宿主只提供校验后的控件摘要，不把实验存档原文发送给模型，不据此计分。

桌面端保存两组后，可在 A、B 下分别填写观察结果，点「请搭子提问」发到当前对话。观察文字未发送前只留在当前界面，覆盖对应存档会清空该组输入。搭子会根据两组操作和观察提问，学生给出预测后可跟着提示验证。多项条件同时变化时，先固定其他量再试。观察和预测不计入成绩。

## 生成与运行

1. 模型根据问题选用普通 Markdown、单选卡或交互模块。`costudy-ui` 围栏里是一个版本化 JSON 对象，模块可自行编写 HTML、CSS 和 JavaScript。流式预览先展示正文，等完整回复返回后才解析和校验模块。
2. 宿主分配模块 ID，限制代码和状态长度，并将代码与消息一起保存。未闭合或无效的协议会显示可重试的卡片。普通代码块继续按 Markdown 处理。
3. 用户启动卡片后，宿主按需加载 QuickJS 的 WebAssembly 构建，在独立 Worker 线程运行模型 JavaScript。模型只能使用提供的 `ui` API。模型生成的页面片段交给不共享宿主来源的 iframe 渲染。
4. 画框把控件的 `data-action`、操作类型和短值交给 Worker。运算、重画、暂停和重置在本地进行。模块用 `ui.save` 保存必要状态，重新打开时可恢复。滚动期间保留正在运行的模块，切走会话或收起时停止。
5. 学习记录使用宿主时钟，记录主题、开始时间、完成时间、累计运行时长和宿主「重新开始」次数。通用演示可手动标记完成。词汇测验把首次作答送到宿主确认，使用独立固定词库评分，后续练习保留首次成绩。模型自报的耗时和成绩不会写入正式记录。

## 模块协议

版本 1 的必需字段为 `version`（数字 `1`）、`title`、`instruction`、`topic`、`html`、`css` 和 `js`。可选 `data` 是 JSON 对象。可选 `assessment` 是五条经过核验的词汇题，每条有一个 `word` 和四个不同的 `options`。模块 ID 由宿主生成。模块评估类型与运行接口版本可以分别扩展。

| API | 作用 |
| --- | --- |
| `ui.on(handler)` | 接收 `click`、`input`、`change`，包含 `action` 和 `value` |
| `ui.render(html)` | 更新允许的 HTML 与 SVG 元素 |
| `ui.load()` / `ui.save(record)` | 读写该模块的初始化数据与持久状态 |
| `ui.every(handler, ms)` / `ui.stop()` | 启停单个有频率上限的计时器 |
| `ui.answer(answers)` | 将五个从 0 开始编号的选项送入宿主核对，提交前需要用户确认 |

## 安全边界

整套小测使用 `costudy-quiz-set` 数据协议。题目数量和格式通过校验后，应用统一渲染选项、提交和解析。生成题的分数显示为自测结果。生成演示若调用了沙箱缺少的浏览器接口，可点「重新生成」发送带针对性修复要求的请求。

- 模型脚本在 QuickJS 虚拟机中只获得自己的初始化对象、状态和控件事件。没有浏览器 DOM、Cookie、Web Storage、Node、Electron IPC、Fetch、WebSocket 或设备能力。
- 画框的 `sandbox` 仅授予 `allow-scripts`，只运行随应用构建的引导脚本。它接收经过限长的 HTML 与 CSS，按元素和属性允许列表重建 DOM，并用 CSP 阻止外链、脚本、远程资源和嵌套页面。宿主用 `MessageChannel` 交换有限消息，握手校验父窗口，后续校验模块 ID、随机令牌、类型和大小。模型脚本接触不到传输端口。
- 同时只运行一个模块。HTML、CSS、JS 和状态分别限制为 24,000、6,000、18,000 和 3,000 字符。画框最高 620 CSS 像素并支持内部滚动。WebAssembly 线性内存硬上限为 32 MiB，单次解释器运行预算约 85 ms，计时器间隔至少 120 ms。宿主监控启动、响应和心跳，停用时终止 Worker 并关闭端口。一次连续演示最长 12 分钟，之后可继续。 [QuickJS WebAssembly 配置](https://github.com/justjake/quickjs-emscripten/blob/main/doc/quickjs-emscripten-core/interfaces/CustomizeVariantOptions.md#wasmmemory)
- Worker 与 Chromium 仍依赖浏览器引擎和 WASM 库的隔离能力，未建立独立操作系统进程的硬内存或 CPU 配额。CSS、DOM 及底层浏览器仍可能产生资源压力，应及时更新运行时版本。
- 这一版支持 SVG 和常用表单控件。尚未开放 Canvas 指令、完整 DOM API、在线依赖或模型自定义评分器。普通模块的解析属于练习反馈，只有通过固定词库核验的英语题可记录本地得分。浏览器本地记录不用于正式考试；桌面练习记录位于学习数据的 `交互练习/`，目前还未汇总进已有 HTML 学习报告。

## 代码位置

桌面和网页版的生成请求共用 [交互界面 Skill](../src/shared/skills/costudy-learning-ui/SKILL.md)。应用统一设置嵌入卡片的宽度、画框上限、原生控件和亮暗主题。图表对比在窄屏纵向排列，各卡按自己的内容确定高度。模型仍按课程内容组织图形、步骤和操作逻辑。

| 路径 | 内容 |
| --- | --- |
| `src/shared/genui-protocol.ts`、`src/shared/generative-ui.ts` | 模型提示、围栏解析、限额、交互协议、评分和记录状态转换 |
| `src/main/index.ts`、`src/main/llm/tools-loop.ts`、`src/main/learn/quiz.ts`、`src/main/learn/session-store.ts`、`src/main/outbox.ts` | 桌面请求、流式上限、协议分流、会话保存和失败重试 |
| `src/main/learn/activity-record.ts`、`src/preload/index.ts`、`src/renderer/src/env.d.ts` | 宿主记录校验、落盘与受限 API |
| `src/renderer/src/learn-ui.ts`、`src/renderer/src/app/companion.js`、`src/renderer/src/assets.d.ts`、`src/renderer/src/genui/` | 聊天入口、卡片、画框、样式和 Worker |
| `docs/app.html`、`docs/bridge.js`、`docs/build.json`、`docs/assets/` | 网页适配层和 GitHub Pages 静态构建 |
| `src/main/learn/generative-ui-fixtures.ts`、`src/main/learn/generative-ui-selftest.ts` | 隔离环境的模拟模型与端到端验收 |

## 本地启动与验证

在 Windows 的仓库根目录运行以下命令。

```powershell
pnpm install --frozen-lockfile
pnpm exec install-electron
pnpm run typecheck
pnpm run build
.\run.cmd --genuitest
```

自检在临时会话目录运行一个仅监听本机的模拟模型，覆盖真实聊天入口、流式返回、模块启动、历史恢复、异常和模型失败。测试包含选择排序最终顺序、二次函数三系数及线性边界、五题英语评分及首次作答锁定、普通 Markdown、网络探针、宿主访问、死循环、内存限制和 390px 网页窗口。模拟响应是测试夹具，实际使用时由用户配置的模型编写新模块。

网页预览可运行 `python -m http.server 8899 --bind 127.0.0.1 --directory docs`。在浏览器打开 `http://127.0.0.1:8899/app.html`。网页功能需要 HTTPS 或 localhost，并要求模型服务允许浏览器跨域访问。修改共享渲染端后按[开发维护指南](development.md#预览与更新网页)同步静态资源。

## 国赛前续做

用将要上台使用的模型和现场网络把三道题各生成几次，记录成功率、首次可交互耗时和错误类型。选定一组合格模块作为彩排会话，预先保存在本机。下一步把已确认的学习事件带进报告，并用多种分辨率和长时间连续操作检查内存、滚动和投影可读性。
