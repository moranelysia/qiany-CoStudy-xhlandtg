/**
 * 首页（v-home）：伴学仪表盘。
 *
 * 【排版参考】按用户给的第二张参考图（CoStudy）的**结构**来：
 *   顶部品牌 + 灵动岛（应用级导航）→ 大标语 + 右侧「待复习 / 开始学习」→
 *   四张指标卡 → 两栏：左边「今日学习计划 / 接下来要复习 / 最近学习记录」，
 *   右边「我的伴学角色 / 本周学习趋势 / 今日观察」。
 *
 * 【红线：不摆假数据】方案表里写明界面上不能有编出来的数字。所有数字来自：
 *   learnOverview（待复习 / 错题 / 知识点）、learnTopic（目标 / 科目）、
 *   会话列表与逐条消息的 at 时间戳（今日对话数、本周趋势、连续天数、最近记录）。
 *   拿不到就显示「—」或整块不显示；「今日观察」是**按真实计数拼的规则文案**，
 *   不是模型生成的黑箱结论。
 *
 * 纯 JS，不要在这里写 TS 类型注解。
 */

const CSS_ID = 'home-variant-style'

const CSS = `
.v-home { min-height: 100vh; box-sizing: border-box; padding: 62px clamp(24px, 2.6vw, 44px) 32px; font-size: 16.5px; }
.v-home.app { max-width: none; }
.v-home::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: #f5f4f0;
}
.v-home::after { display: none; }
.hm-shell { width: 100%; margin: 0 auto; display: grid; gap: 18px; position: relative; z-index: 1; }

/* ---------- 大标语 ---------- */
.hm-hero { display: grid; gap: 6px; padding: 4px 2px 2px; }
.hm-hero-row { display: flex; align-items: center; justify-content: space-between; gap: 24px; }
.hm-hero-l { min-width: 0; }
.hm-title {
  margin: 0;
  font-size: clamp(32px, 2.6vw, 44px);
  line-height: 1.15; font-weight: 800; letter-spacing: -0.03em;
  color: #0f172a;
  width: fit-content; max-width: 100%;
}
.hm-hero-r { display: flex; align-items: center; gap: 10px; flex: none; }
.hm-cta {
  display: inline-flex; align-items: center; gap: 9px;
  height: 48px; padding: 0 28px; border: 0; border-radius: 999px; cursor: pointer;
  font: inherit; font-size: 16.5px; font-weight: 600; color: #ffffff;
  background: #2f4d41;
  box-shadow: 0 1px 2px rgba(28, 25, 23, 0.08);
  transition: background-color 140ms ease, transform 100ms ease;
}
.hm-cta:hover { background: #243d33; }
.hm-cta svg { width: 17px; height: 17px; }
.hm-cta:active { transform: scale(0.98); }

/* ---------- 顶部五合一指标条 ---------- */
.hm-stats {
  display: flex; align-items: stretch;
  background: #ffffff;
  border: 1px solid #e8e5df;
  border-radius: 16px;
  box-shadow: 0 1px 2px rgba(28, 25, 23, 0.03);
  overflow: hidden;
}
.hm-stat {
  flex: 1 1 0; min-width: 0;
  display: flex; align-items: center; gap: 16px;
  padding: 20px 26px;
  background: transparent; border: 0; border-radius: 0; box-shadow: none;
  text-align: left; font: inherit; color: inherit;
  cursor: default; user-select: none;
}
.hm-stat:not([hidden]) ~ .hm-stat:not([hidden]) { border-left: 1px solid #f0ede8; }
.hm-stat-i {
  width: 46px; height: 46px; flex: none; border-radius: 999px; display: grid; place-items: center;
  background: #f5f3ee; color: #6e6a64;
}
.hm-stat-i svg { width: 22px; height: 22px; }
.hm-stat-k { display: block; font-size: 15.5px; font-weight: 600; color: #78736c; }
.hm-stat-v {
  display: block; margin-top: 4px;
  font-size: 32px; font-weight: 800; letter-spacing: -0.03em; color: #1c1917;
  font-variant-numeric: tabular-nums; line-height: 1.15;
}
.hm-stat-v small { font-size: 15.5px; font-weight: 500; color: #78736c; margin-left: 4px; }

/* ---------- 三行两列主网格（左右对齐） ---------- */
.hm-grid { display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr); gap: 18px; align-items: stretch; }

/* ---------- 卡片 ---------- */
.hm-card {
  background: #ffffff;
  border: 1px solid #e8e5df;
  border-radius: 16px;
  padding: 24px 28px;
  min-width: 0;
  display: flex; flex-direction: column;
  box-shadow: 0 1px 2px rgba(28, 25, 23, 0.03);
}
.hm-card-h { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 16px; }
.hm-card-t { display: inline-flex; align-items: center; gap: 9px; font-size: 20px; font-weight: 800; letter-spacing: -0.018em; color: #1c1917; }
.hm-card-t svg { width: 20px; height: 20px; color: #78736c; }

/* 今日学习计划 */
.hm-plan { display: flex; flex: 1; }
.hm-plan-b { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.hm-plan-k {
  display: inline-flex; align-items: center; width: fit-content;
  padding: 4px 12px; border-radius: 999px;
  background: #f3f1ec; color: #57534e;
  font-size: 14px; font-weight: 600;
}
.hm-plan-goal { display: flex; align-items: flex-start; gap: 9px; font-size: 19px; font-weight: 700; color: #1c1917; line-height: 1.45; }
.hm-plan-goal i { width: 6px; height: 6px; border-radius: 50%; background: #44403c; margin-top: 11px; flex: none; }
.hm-plan-d { font-size: 15.5px; color: #78736c; line-height: 1.6; }
.hm-progress-row { display: flex; align-items: center; gap: 14px; margin-top: auto; padding-top: 12px; }
.hm-progress { flex: 1; height: 6px; border-radius: 999px; background: #efede8; overflow: hidden; }
.hm-progress i { display: block; height: 100%; min-width: 6px; border-radius: 999px; background: #3f6354; transition: width 260ms ease; }
.hm-progress-n { font-size: 14.5px; color: #78736c; flex: none; font-variant-numeric: tabular-nums; display: inline-flex; align-items: center; gap: 9px; }
.hm-progress-n b { color: #1c1917; font-weight: 700; }

/* 我的伴学角色 */
.hm-role { display: flex; align-items: center; gap: 20px; flex: 1; }
.hm-role-ava {
  width: 80px; height: 80px; flex: none; border-radius: 999px; display: grid; place-items: center;
  font-size: 36px;
  background: #fdf2f4;
  border: 1px solid #f7e3e7;
}
.hm-role-ava svg { width: 48px; height: 48px; }
.hm-role-b { flex: 1; min-width: 0; }
.hm-role-n { font-size: 21px; font-weight: 800; letter-spacing: -0.02em; color: #1c1917; }
.hm-role-d {
  margin-top: 6px; font-size: 15.5px; line-height: 1.55; color: #78736c;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.hm-role-btn {
  margin-top: 14px; display: inline-flex; align-items: center; gap: 7px;
  padding: 9px 20px; border: 1px solid #dfdcd6; border-radius: 999px; cursor: pointer;
  font: inherit; font-size: 15px; font-weight: 600; color: #1c1917;
  background: #ffffff;
  transition: background-color 140ms ease, border-color 140ms ease;
}
.hm-role-btn:hover { background: #f8f7f4; border-color: #cfcbc2; }
.hm-role-btn svg { width: 15px; height: 15px; color: #57534e; }

/* 列表行（接下来要复习 / 最近学习记录） */
.hm-rowlist { display: grid; gap: 0; }
.hm-rowlist.has-rows { border: 1px solid #eeebe5; border-radius: 13px; overflow: hidden; }
.hm-row {
  display: flex; align-items: center; gap: 14px;
  padding: 15px 18px;
  background: #ffffff;
}
.hm-row + .hm-row { border-top: 1px solid #f3f1ec; }
.hm-row-i {
  width: 40px; height: 40px; flex: none; border-radius: 10px; display: grid; place-items: center;
  background: #f5f3ee; color: #6e6a64;
}
.hm-row-i svg { width: 19px; height: 19px; }
.hm-row-b { flex: 1; min-width: 0; }
.hm-row-n { font-size: 17px; font-weight: 700; color: #1c1917; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hm-row-s { font-size: 14.5px; color: #78736c; margin-top: 3px; }
.hm-tag {
  flex: none; padding: 5px 13px; border-radius: 999px; font-size: 14px; font-weight: 600;
  background: #f3f1ec; color: #57534e; border: 1px solid #e6e2da;
}
.hm-tag[data-tone='done'] { background: #edf3f0; color: #2f4d41; border-color: #d5e3dc; }
.hm-tag[data-tone='due'] { background: #faf5eb; color: #8c6a43; border-color: #ede2ce; }
.hm-row-btn {
  flex: none; padding: 7px 17px; border: 1px solid #dfdcd6; border-radius: 999px; cursor: pointer;
  font: inherit; font-size: 14.5px; font-weight: 600;
  background: #ffffff; color: #1c1917;
  transition: background-color 140ms ease, border-color 140ms ease;
}
.hm-row-btn:hover { background: #f8f7f4; border-color: #cfcbc2; }
.hm-empty { font-size: 15.5px; color: #78736c; padding: 6px 2px; line-height: 1.65; }

/* 本周学习趋势 */
.hm-chart { position: relative; flex: 1 1 auto; min-height: 170px; }
.hm-chart svg { display: block; width: 100%; height: 100%; overflow: visible; }
.hm-chart text { font-family: inherit; font-size: 14px; fill: #94a3b8; font-variant-numeric: tabular-nums; }
.hm-chart text[data-val] { font-size: 13.5px; font-weight: 600; fill: #3f6b5c; }
.hm-chart text[data-today-label] { fill: #334155; font-weight: 700; }
.hm-chart-foot {
  display: inline-flex; align-items: center; gap: 8px;
  margin-top: 10px; font-size: 14.5px; color: #78736c;
}
.hm-chart-dot { width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; flex: none; }

/* 今日观察 & 底部行 */
.hm-card-compact { min-height: 122px; }
.hm-observe { display: flex; gap: 10px; align-items: baseline; padding: 4px 0; }
.hm-observe-dot { width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; flex: none; transform: translateY(-2px); }
.hm-observe-t { font-size: 16px; line-height: 1.65; color: #334155; }
.hm-observe-t b { color: #1c1917; font-weight: 700; }

/* ---------- 响应式 ---------- */
@media (max-width: 1080px) {
  .hm-grid { grid-template-columns: minmax(0, 1fr); }
  .hm-stats { flex-wrap: wrap; }
  .hm-stat { flex: 1 1 33%; border-top: 1px solid #eef2f6; }
  .hm-stat:nth-child(-n+3) { border-top: 0; }
}
@media (max-width: 820px) {
  .v-home { padding: 56px 16px 28px; }
  .hm-hero-row { flex-direction: column; align-items: flex-start; gap: 14px; }
  .hm-stat { flex: 1 1 50%; }
}
@media (max-height: 860px) {
  .v-home { padding: 52px clamp(20px, 2.2vw, 36px) 22px; }
  .hm-shell, .hm-grid { gap: 14px; }
  .hm-title { font-size: clamp(27px, 2.2vw, 36px); }
  .hm-stat { padding: 14px 20px; }
  .hm-stat-i { width: 40px; height: 40px; }
  .hm-stat-i svg { width: 19px; height: 19px; }
  .hm-stat-k { font-size: 14px; }
  .hm-stat-v { font-size: 26px; }
  .hm-stat-v small { font-size: 14px; }
  .hm-card { padding: 18px 22px; }
  .hm-card-h { margin-bottom: 12px; }
  .hm-card-t { font-size: 18px; }
  .hm-plan-goal { font-size: 17px; }
  .hm-plan-d, .hm-role-d, .hm-empty, .hm-observe-t { font-size: 14.5px; }
  .hm-role-ava { width: 68px; height: 68px; }
  .hm-role-n { font-size: 18.5px; }
  .hm-row { padding: 12px 15px; }
  .hm-row-n { font-size: 15.5px; }
  .hm-row-s { font-size: 13.5px; }
  .hm-chart { min-height: 130px; }
  .hm-card-compact { min-height: 98px; }
}
`

function ensureStyle() {
  if (document.getElementById(CSS_ID)) return
  const el = document.createElement('style')
  el.id = CSS_ID
  el.textContent = CSS
  document.head.appendChild(el)
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  )
}

const S = (inner) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  inner +
  '</svg>'

const ICON = {
  arrow: S('<path d="M5 12h13M13 6l6 6-6 6"/>'),
  chat: S('<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/>'),
  calendar: S('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
  clock: S('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 3h5M12 3v2"/>'),
  refresh: S('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/>'),
  books: S('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H11v16H6.5A2.5 2.5 0 0 0 4 22.5z"/><path d="M13 4h4.5A2.5 2.5 0 0 1 20 6.5v13a2.5 2.5 0 0 0-2.5-2.5H13z"/>'),
  flame: S('<path d="M12 3s5 4.2 5 9a5 5 0 0 1-10 0c0-2 1-3.4 2-4.5.4 1.6 1.3 2.5 2.2 2.5 1.1 0 1.6-1.1 1.3-2.6C12.3 5.6 12 4.3 12 3z"/>'),
  chart: S('<path d="M4 19V9M10 19V5M16 19v-6M22 19H2"/>'),
  list: S('<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
  sparkle: S('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 16l.9 2.1L21 19l-2.1.9L18 22l-.9-2.1L15 19l2.1-.9z"/>'),
  user: S('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6"/>'),
  sakura:
    '<svg viewBox="0 0 48 48" width="42" height="42" fill="none" aria-hidden="true">' +
    '<g fill="#f6bcc3" stroke="#e48b97" stroke-width="1.2">' +
    '<path d="M24 23c-4.5-6.5-5-14 0-17 5 3 4.5 10.5 0 17z"/>' +
    '<path d="M25 23.5c4.5-6.5 12-9 16.5-4.5-.8 5.8-8 8.2-16.5 4.5z"/>' +
    '<path d="M24.8 24.8c7.5 1.5 13 7 10.5 13-5.8 1-10.5-4.8-10.5-13z"/>' +
    '<path d="M23.2 24.8c0 8.2-4.7 14-10.5 13-2.5-6 3-11.5 10.5-13z"/>' +
    '<path d="M23 23.5c-8.5 3.7-15.7 1.3-16.5-4.5 4.5-4.5 12-2 16.5 4.5z"/>' +
    '</g><circle cx="24" cy="24" r="3.2" fill="#e58a96"/><circle cx="24" cy="24" r="1.4" fill="#fff5f6"/></svg>',
}

function setActiveIndex(i) {
  const setActive = window.__costudySetActive
  if (typeof setActive !== 'function') {
    window.__toast?.('切换界面失败（入口未就绪）')
    return false
  }
  setActive(i)
  return true
}

function openLearn() {
  setActiveIndex(2)
}

function openOverview() {
  const open = window.__costudyOpenOverview
  if (typeof open === 'function') open()
  else window.__toast?.('学情浮层还没就绪')
}

function readAccountNickname() {
  try {
    const raw = window.localStorage.getItem('costudy.account.v1')
    if (!raw) return ''
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed.name === 'string' ? parsed.name.trim() : ''
  } catch {
    return ''
  }
}

export function mount(stage) {
  ensureStyle()
  const web = document.documentElement.dataset.platform === 'web'

  stage.innerHTML = `
  <div class="app v-home">
    <div class="hm-shell">
      <header class="hm-hero">
        <div class="hm-hero-row">
          <div class="hm-hero-l">
            <h1 class="hm-title" data-hm-title data-hm-hi>欢迎回来，今天也一起进步</h1>
          </div>
          <div class="hm-hero-r">
            <!-- 「今日待复习」胶囊已按需求移除，右上角只留「开始学习」 -->
            <button class="hm-cta" type="button" data-hm-start>开始学习${ICON.arrow}</button>
          </div>
      </header>

      <section class="hm-stats">
        <div class="hm-stat">
          <span class="hm-stat-i">${ICON.chat}</span>
          <span><span class="hm-stat-k">${web ? '今日问答' : '今日对话'}</span><span class="hm-stat-v" data-hm-today>— <small>${web ? '轮' : '条'}</small></span></span>
        </div>
        <div class="hm-stat" ${web ? 'hidden' : ''}>
          <span class="hm-stat-i">${ICON.refresh}</span>
          <span><span class="hm-stat-k">待复习</span><span class="hm-stat-v" data-hm-due>— <small>条</small></span></span>
        </div>
        <div class="hm-stat" ${web ? 'hidden' : ''}>
          <span class="hm-stat-i">${ICON.books}</span>
          <span><span class="hm-stat-k">知识点</span><span class="hm-stat-v" data-hm-points>— <small>个</small></span></span>
        </div>
        <div class="hm-stat">
          <span class="hm-stat-i">${ICON.flame}</span>
          <span><span class="hm-stat-k">连续学习</span><span class="hm-stat-v" data-hm-streak>— <small>天</small></span></span>
        </div>
        <div class="hm-stat">
          <span class="hm-stat-i">${ICON.clock}</span>
          <span><span class="hm-stat-k">今日学习</span><span class="hm-stat-v" data-hm-minutes>— <small>分</small></span></span>
        </div>
      </section>

      <div class="hm-grid">
        <section class="hm-card">
          <div class="hm-card-h">
            <span class="hm-card-t">${ICON.calendar}${web ? '当前学习目标' : '今日学习计划'}</span>
          </div>
          <div class="hm-plan">
            <div class="hm-plan-b">
              ${web ? '' : '<div class="hm-plan-k">当前学习目标</div>'}
              <div class="hm-plan-goal"><i></i><span data-hm-goal>还没定</span></div>
              <div class="hm-plan-d" data-hm-plan-note>进学习页说一句想学什么，目标就会定下来。</div>
              <div class="hm-progress-row" ${web ? 'hidden' : ''}>
                <span class="hm-progress"><i data-hm-progress style="width:0%"></i></span>
                <span class="hm-progress-n" data-hm-progress-n><b>0%</b> 还没开始</span>
              </div>
            </div>
          </div>
        </section>

        <section class="hm-card">
          <div class="hm-card-h">
            <span class="hm-card-t">${ICON.user}我的伴学角色</span>
          </div>
          <div class="hm-role">
            <div class="hm-role-ava" data-hm-emoji>${ICON.sakura}</div>
            <div class="hm-role-b">
              <div class="hm-role-n" data-hm-name>—</div>
              <div class="hm-role-d" data-hm-role-d>—</div>
              <button class="hm-role-btn" type="button" data-hm-role>角色工坊${ICON.arrow}</button>
            </div>
          </div>
        </section>

        <section class="hm-card" ${web ? 'hidden' : ''}>
          <div class="hm-card-h">
            <span class="hm-card-t">${ICON.refresh}接下来要复习</span>
          </div>
          <div class="hm-rowlist" data-hm-due-list>
            <div class="hm-empty">还没有到期的知识点。</div>
          </div>
        </section>

        <section class="hm-card">
          <div class="hm-card-h">
            <span class="hm-card-t">${ICON.chart}本周学习趋势</span>
          </div>
          <div class="hm-chart" data-hm-chart></div>
          <div class="hm-chart-foot" data-hm-chart-foot style="display:none"></div>
        </section>

        <section class="hm-card hm-card-compact">
          <div class="hm-card-h">
            <span class="hm-card-t">${ICON.list}最近学习记录</span>
          </div>
          <div class="hm-rowlist" data-hm-recent>
            <div class="hm-empty">还没有学习记录。</div>
          </div>
        </section>

        <section class="hm-card hm-card-compact">
          <div class="hm-card-h"><span class="hm-card-t">${ICON.sparkle}今日观察</span></div>
          <div class="hm-observe">
            <i class="hm-observe-dot"></i>
            <div class="hm-observe-t" data-hm-observe>正在看今天的数据…</div>
          </div>
        </section>
      </div>
    </div>
  </div>`

  const on = (sel, fn) => stage.querySelector(sel)?.addEventListener('click', fn)
  // 指标卡（今日对话/待复习/知识点/连续学习/今日学习）不接点击：它们是展示，不是入口
  on('[data-hm-start]', openLearn)
  on('[data-hm-role]', () => setActiveIndex(0))
  on('[data-hm-profile]', openOverview)
  on('[data-hm-profile4]', openOverview)
  on('[data-hm-profile5]', openOverview)
  on('[data-hm-profile6]', openOverview)
  on('[data-hm-profile7]', openOverview)

  const lifecycle = new AbortController()
  const syncGreeting = () => {
    const el = stage.querySelector('[data-hm-title]')
    if (el) el.textContent = '欢迎回来，' + (readAccountNickname() || '同学') + '，今天也一起进步'
  }
  syncGreeting()
  window.addEventListener('costudy:account-changed', syncGreeting, { signal: lifecycle.signal })
  void fill(stage, lifecycle.signal)
  return () => lifecycle.abort()
}

/** 把 ISO 时间转成本地日期键 YYYY-MM-DD（会话里的 at 是 UTC，直接切字符串会差一天） */
function dayKey(d) {
  const t = d instanceof Date ? d : new Date(d)
  if (isNaN(t.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate())
}

/** 把一个时间戳说成「今天 / 昨天 / 10 月 29 日」 */
function relativeDay(ts) {
  const d = new Date(ts)
  if (isNaN(d.getTime())) return '—'
  const today = dayKey(new Date())
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const k = dayKey(d)
  if (k === today) return '今天'
  if (k === dayKey(y)) return '昨天'
  return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日'
}

/**
 * 今日累计学习时长（分钟）：把今天的消息时间戳按段落合并 —— 相邻两条间隔 ≤10 分钟算同一段，
 * 单段最多计 90 分钟（防止"开着窗口挂一天"被算成学习）。
 * 只统计"有活动的时间窗"，不是"最后一个减第一个"，这样中间去吃个饭不会算进去。
 */
function calcMinutes(list) {
  if (!list || !list.length) return 0
  const ts = list.slice().sort((a, b) => a - b)
  const GAP = 10 * 60 * 1000
  const CAP = 90 * 60 * 1000
  let total = 0
  let start = ts[0]
  let prev = ts[0]
  for (let i = 1; i < ts.length; i += 1) {
    if (ts[i] - prev > GAP) {
      total += Math.min(CAP, prev - start)
      start = ts[i]
    }
    prev = ts[i]
  }
  total += Math.min(CAP, prev - start)
  return Math.round(total / 60000)
}

/** 连续学习天数：从今天（今天还没学就从昨天）往回数，遇到空白天就断 */
function calcStreak(byDay) {
  const d = new Date()
  if (!byDay[dayKey(d)]) d.setDate(d.getDate() - 1)
  let n = 0
  for (let i = 0; i < 400; i += 1) {
    if (!byDay[dayKey(d)]) break
    n += 1
    d.setDate(d.getDate() - 1)
  }
  return n
}

async function loadStats() {
  const api = window.costudy
  const out = { byDay: {}, total: 0, days: 0, today: 0, lastAt: 0, sessions: [], streak: 0 }
  if (!api?.sessionList || !api?.sessionMessages) return out
  let list = []
  try {
    list = (await api.sessionList()) || []
  } catch {
    return out
  }
  // 最近 3 条留作"最近学习记录"，其余只用来算每天条数
  out.sessions = list.slice(0, 3).map((s) => ({
    title: String(s.title || '新会话'),
    count: Number(s.count || 0),
    updatedAt: s.updatedAt || '',
    phase: String(s.phase || ''),
  }))
  /**
   * 每天多少条 —— 交给主进程数（`src/main/learn/daily-stats.ts`）。
   *
   * 以前这里自己扫最近 8 条会话，有两个毛病：
   *   1. 清空对话只是把 jsonl 挪进 `会话/已删除/`，扫在线会话就整周归零 ——
   *      用户看到的不是"我清空了聊天"，而是"我这周没学习"；
   *   2. 扫到"今天的消息"那一行引用了从没声明过的 todayTs，
   *      直接抛 ReferenceError，整个 stats 回退成默认值（四张卡 + 曲线全 0）。
   *      只要今天说过一句话就会中招。
   * 新口径：在线会话 + 已删除备份，去重后按天计数。
   */
  const todayTs = []
  let daily = null
  try {
    daily = api.statsDaily ? await api.statsDaily() : null
  } catch {
    daily = null
  }
  if (daily && daily.byDay) {
    out.byDay = daily.byDay
    out.total = Number(daily.total) || 0
    out.days = Number(daily.days) || 0
    if (Array.isArray(daily.todayTs)) {
      for (const t of daily.todayTs) if (Number.isFinite(t)) todayTs.push(t)
    }
  } else {
    // 老接口兜底（正常不会走到）：至少别让整块变空
    for (const s of list.slice(0, 8)) {
      let msgs = []
      try {
        msgs = (await api.sessionMessages(s.id)) || []
      } catch {
        continue
      }
      const todayKey = dayKey(new Date())
      for (const m of msgs) {
        const k = dayKey(m.at)
        if (!k) continue
        out.byDay[k] = (out.byDay[k] || 0) + 1
        out.total += 1
        const t = new Date(m.at).getTime()
        if (Number.isNaN(t)) continue
        if (t > (out.lastAt || 0)) out.lastAt = t
        if (k === todayKey) todayTs.push(t)
      }
    }
    out.days = Object.keys(out.byDay).length
  }
  // 优先用真实计时（伴学页每秒探一次累加的），没有记录时才用消息间隔推算
  out.inferredMinutes = calcMinutes(todayTs)
  let tracked = 0
  try {
    const st = await (api && api.studyToday ? api.studyToday() : Promise.resolve(null))
    if (st && Number.isFinite(Number(st.minutes))) tracked = Number(st.minutes)
  } catch {
    /* 拿不到就用推算值 */
  }
  out.trackedMinutes = tracked
  out.todayMinutes = Math.max(tracked, out.inferredMinutes)
  out.today = out.byDay[dayKey(new Date())] || 0
  out.streak = calcStreak(out.byDay)
  return out
}

const PHASE_CN = {
  opening: '开场',
  goal: '目标确认',
  probe: '学情探测',
  breakdown: '知识点拆解',
  teach: '逐点教学',
  check: '阶段检验',
  wrap: '收尾',
}
const PHASE_ORDER = ['opening', 'goal', 'probe', 'breakdown', 'teach', 'check', 'wrap']

async function fill(stage, signal) {
  const api = window.costudy
  const web = document.documentElement.dataset.platform === 'web'
  if (!api) {
    console.log('[DIAG]' + JSON.stringify({ stage: 'home-fill-skip', why: 'no-api' }))
    return
  }
  let ov = null
  let topic = null
  let webCard = null
  let activePlan = null
  let stats = { byDay: {}, total: 0, days: 0, today: 0, lastAt: 0, sessions: [], streak: 0 }
  try {
    const r = await Promise.allSettled([
      api.learnOverview ? api.learnOverview() : Promise.resolve(null),
      api.learnTopic ? api.learnTopic() : Promise.resolve(null),
      loadStats(),
      web && api.activeCard ? api.activeCard() : Promise.resolve(null),
      api.studyPlan && api.studyPlan.active ? api.studyPlan.active() : Promise.resolve(null),
    ])
    if (r[0].status === 'fulfilled') ov = r[0].value
    if (r[1].status === 'fulfilled') topic = r[1].value
    if (r[2].status === 'fulfilled' && r[2].value) stats = r[2].value
    if (r[3].status === 'fulfilled') webCard = r[3].value
    if (r[4].status === 'fulfilled') activePlan = r[4].value
  } catch {
    /* 全部拿不到就走占位 */
  }
  if (signal.aborted || !stage.isConnected) {
    console.log('[DIAG]' + JSON.stringify({ stage: 'home-fill-skip', why: 'detached' }))
    return
  }

  const card = webCard ?? (ov && ov.card) ?? null
  const counts = (ov && ov.profile && ov.profile.counts) || null
  const address = readAccountNickname() || '同学'
  const phase = String((ov && ov.session && ov.session.phase) || '')

  /* ---------- 标语 ---------- */
  // 一句话：「欢迎回来，{称呼}，今天也一起进步」。
  // 称呼与左上角昵称联动：未输入昵称（显示「设置」）时默认显示「同学」，输入昵称后实时显示对应昵称。
  const title = stage.querySelector('[data-hm-title]')
  const chip = stage.querySelector('[data-hm-chip]')
  if (title) title.textContent = '欢迎回来，' + address + '，今天也一起进步'
  if (chip) chip.textContent = counts ? '今日待复习 ' + counts.dueToday + ' 条' : '今日待复习 —'

  /* ---------- 四张指标卡 ---------- */
  const setNum = (sel, v) => {
    const el = stage.querySelector(sel)
    if (!el) return
    const unit = el.querySelector('small')
    el.textContent = (v === null || v === undefined ? '—' : String(v)) + ' '
    if (unit) el.appendChild(unit)
  }
  setNum('[data-hm-today]', stats.today)
  setNum('[data-hm-due]', counts ? counts.dueToday : null)
  setNum('[data-hm-points]', counts ? counts.points : null)
  setNum('[data-hm-minutes]', stats.todayMinutes || 0)
  setNum('[data-hm-streak]', stats.streak || 0)

  /* ---------- 今日学习计划 ---------- */
  // 数据源优先级：用户自己声明的「学习主题」> 会话 goal。
  // 不用 session.goal 优先：latestSession() 会拿会话标题兜底，而标题是第一条用户消息，
  // 直接显示就成了"目标：我想先试试判别式"。
  const topicGoal = String((topic && topic.goal) || '').trim()
  const course = String((topic && topic.course) || '').trim()
  const rawGoal = String((ov && ov.session && ov.session.goal) || '').trim()
  const PLACEHOLDER_GOALS = ['新会话', '开场', '开场白', '会话']
  const sessionGoal =
    phase && phase !== 'opening' && rawGoal && !PLACEHOLDER_GOALS.includes(rawGoal) ? rawGoal : ''
  const goal = topicGoal || course || sessionGoal
  const goalEl = stage.querySelector('[data-hm-goal]')
  const note = stage.querySelector('[data-hm-plan-note]')
  const due = (ov && ov.due) || []
  const weak = (ov && ov.profile && ov.profile.weakPoints) || []
  const prog = stage.querySelector('[data-hm-progress]')
  const progN = stage.querySelector('[data-hm-progress-n]')

  if (activePlan && Array.isArray(activePlan.stages) && activePlan.stages.length) {
    const curSt = activePlan.stages[activePlan.activeStageIndex] || activePlan.stages[0]
    const completedCnt = activePlan.stages.filter((s) => s.status === 'completed').length
    let totalPts = 0
    let donePts = 0
    for (const s of activePlan.stages) {
      const kps = Array.isArray(s.keyPoints) ? s.keyPoints : []
      totalPts += kps.length
      if (s.status === 'completed') donePts += kps.length
      else donePts += kps.filter((k) => k.done).length
    }
    const pct = totalPts > 0 ? Math.round((donePts / totalPts) * 100) : Math.round((completedCnt / activePlan.stages.length) * 100)
    if (goalEl) goalEl.textContent = activePlan.title + ' · ' + curSt.title
    if (note) note.textContent = curSt.goal || '在伴学页右侧可查看全部后续阶段与阶段总结。'
    if (prog) prog.style.width = pct + '%'
    if (progN) progN.innerHTML = '<b>' + pct + '%</b> 已完成 ' + completedCnt + '/' + activePlan.stages.length + ' 阶段'
  } else {
    if (goalEl) goalEl.textContent = goal || '还没定 —— 进学习页说一句想学什么'
    if (note) {
      if (due.length) {
        note.textContent = '有 ' + due.length + ' 个知识点到期，先复习再往下学，记得更牢。'
      } else if (weak.length && weak[0].name) {
        note.textContent = '最薄弱的是「' + weak[0].name + '」，可以今天就攻它。'
      } else {
        note.textContent = web ? '可以在伴学页更改课程和学习目标。' : '进学习页说一句想学什么，我会按你的进度安排今天的内容。'
      }
    }
    const phaseIdx = PHASE_ORDER.indexOf(phase)
    if (phaseIdx >= 0) {
      const pct = Math.round(((phaseIdx + 1) / PHASE_ORDER.length) * 100)
      if (prog) prog.style.width = pct + '%'
      if (progN) progN.innerHTML = '<b>' + pct + '%</b> ' + esc(PHASE_CN[phase]) + ' ' + (phaseIdx + 1) + '/' + PHASE_ORDER.length
    } else {
      if (prog) prog.style.width = '0%'
      if (progN) progN.innerHTML = '<b>0%</b> 还没开始'
    }
  }

  /* ---------- 接下来要复习 ---------- */
  // 没有到期的条目时，退回到「最薄弱的知识点」—— 都是真实数据，
  // 比摆一句"还没有"有用得多（那张卡也不会空成一条）。
  const dueHost = stage.querySelector('[data-hm-due-list]')
  if (dueHost) {
    const rows = due.length
      ? due.slice(0, 3).map((d) => ({
          name: d.name,
          sub: (d.subject ? d.subject + ' · ' : '') + '掌握度 ' + Math.round((d.mastery || 0) * 100) + '%',
          tag: '待复习',
          tone: 'due',
          btn: '开始复习',
        }))
      : weak.slice(0, 3).map((w) => ({
          name: w.name,
          sub: '掌握度 ' + Math.round((w.mastery || 0) * 100) + '%',
          tag: '最薄弱',
          tone: 'due',
          btn: '去练一下',
        }))
    dueHost.classList.toggle('has-rows', rows.length > 0)
    dueHost.innerHTML = rows.length
      ? rows
          .map(
            (r) =>
              '<div class="hm-row"><span class="hm-row-i">' + ICON.books + '</span>' +
              '<div class="hm-row-b"><div class="hm-row-n">' + esc(r.name) + '</div>' +
              '<div class="hm-row-s">' + esc(r.sub) + '</div></div>' +
              '<span class="hm-tag" data-tone="' + r.tone + '">' + r.tag + '</span>' +
              '<button class="hm-row-btn" type="button" data-hm-review>' + r.btn + '</button></div>',
          )
          .join('')
      : '<div class="hm-empty">还没有到期的知识点，也还没有记下薄弱点 —— 学起来就有了。</div>'
    dueHost.querySelectorAll('[data-hm-review]').forEach((b) => b.addEventListener('click', openLearn))
  }

  /* ---------- 最近学习记录 ---------- */
  const recentHost = stage.querySelector('[data-hm-recent]')
  if (recentHost) {
    const rows = (stats.sessions || []).filter((s) => s.count > 0)
    recentHost.classList.toggle('has-rows', rows.length > 0)
    recentHost.innerHTML = rows.length
      ? rows
          .map(
            (s) =>
              '<div class="hm-row"><span class="hm-row-i">' + ICON.list + '</span>' +
              '<div class="hm-row-b"><div class="hm-row-n">' + esc(s.title) + '</div>' +
              '<div class="hm-row-s">' + esc(relativeDay(s.updatedAt)) + ' · ' + s.count + (web ? ' 轮问答' : ' 条对话') + '</div></div>' +
              '<span class="hm-tag" data-tone="done">' + esc(PHASE_CN[s.phase] || '记录') + '</span></div>',
          )
          .join('')
      : '<div class="hm-empty">还没有学习记录 —— 进学习页开个头。</div>'
  }

  /* ---------- 我的伴学角色 ---------- */
  const emojiEl = stage.querySelector('[data-hm-emoji]')
  const nameEl = stage.querySelector('[data-hm-name]')
  const roleD = stage.querySelector('[data-hm-role-d]')
  if (emojiEl) {
    const em = String((card && card.emoji) || '').trim()
    if (em && em !== '✧' && em !== '🌸') emojiEl.textContent = em
    else emojiEl.innerHTML = ICON.sakura
  }
  if (nameEl) nameEl.textContent = (card && card.name) || '还没有角色卡'
  if (roleD) {
    const p = String((card && card.personality) || '').trim()
    roleD.textContent = p ? p.slice(0, 40) : '在角色工坊里设定性格、教法与称呼'
  }

  /* ---------- 本周学习趋势（曲线） ---------- */
  drawWeek(stage, stats, signal)

  /* ---------- 今日观察（真实计数拼的规则文案，不是模型结论） ---------- */
  const observe = stage.querySelector('[data-hm-observe]')
  if (observe) {
    const bits = []
    if (stats.total === 0) {
      bits.push('还没有对话记录 —— 说说你今天想弄懂什么，观察就会从这里开始。')
    } else {
      bits.push('已完成 <b>' + stats.total + '</b>' + (web ? ' 轮问答' : ' 条对话') + '，覆盖 <b>' + (stats.days || 0) + '</b> 天。')
      if (counts && counts.dueToday > 0) {
        bits.push('今天有 <b>' + counts.dueToday + '</b> 个知识点到期，先复习再学新的效率最高。')
      } else if (!web) {
        bits.push('今天没有到期的复习，可以放心往前走。')
      }
      if (counts && counts.openMistakes > 0) {
        bits.push('还有 <b>' + counts.openMistakes + '</b> 道错题没纠正，别让它们一直挂着。')
      }
    }
    observe.innerHTML = bits.join(' ')
  }
}

function drawWeek(stage, stats, signal) {
  const host = stage.querySelector('[data-hm-chart]')
  if (!host) return
  const days = []
  const now = new Date()
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    days.push({ d, key: dayKey(d), n: stats.byDay[dayKey(d)] || 0, today: i === 0 })
  }
  // 参考图是「周一…周日」，所以用带"周"的星期名
  const CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

  /* 曲线分布（不是柱状图）。
     为什么自己算坐标而不用固定 viewBox：
       preserveAspectRatio="none" 会把线宽横向拉扁，卡片一变宽线就粗细不均；
       所以要按容器的实际像素画，并在 resize 后重画一次。 */
  let width = 0
  let height = 0
  const paint = () => {
    if (signal.aborted || !host.isConnected) return
    const W = Math.max(220, Math.round(host.clientWidth))
    const H = Math.max(72, Math.round(host.clientHeight))
    if (W === width && H === height) return
    width = W
    height = H
    const padL = 16
    const padR = 16
    const padT = 22
    const padB = 26
    const iw = Math.max(1, W - padL - padR)
    const ih = Math.max(1, H - padT - padB)
    const max = Math.max(1, ...days.map((x) => x.n))
    const baseY = padT + ih

    const pts = days.map((x, i) => ({
      x: padL + (iw * i) / (days.length - 1),
      // 全 0 的那天贴底但抬 1.5px：正好压在轴线上会看不清线在哪
      y: x.n === 0 ? baseY - 1.5 : padT + ih - (x.n / max) * ih * 0.9,
      n: x.n,
      key: x.key,
      label: CN[x.d.getDay()],
      today: x.today,
    }))

    const line = smoothPath(pts)
    const area =
      line + ' L ' + pts[pts.length - 1].x.toFixed(1) + ' ' + baseY.toFixed(1) +
      ' L ' + pts[0].x.toFixed(1) + ' ' + baseY.toFixed(1) + ' Z'

    const gridLines = [0.25, 0.5, 0.75]
      .map((f) => {
        const y = (padT + ih * f).toFixed(1)
        return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#f1f5f9" stroke-width="1"/>'
      })
      .join('')
    const dots = pts
      .map(
        (p) =>
          '<circle data-dot cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' +
          (p.today ? 3.8 : 3) + '" fill="' + (p.today ? '#3f6b5c' : '#ffffff') +
          '" stroke="#3f6b5c" stroke-width="1.8"><title>' + esc(p.key + '：' + p.n + ' 条') + '</title></circle>',
      )
      .join('')
    const vals = pts
      .filter((p) => p.n > 0)
      .map(
        (p) =>
          '<text data-val x="' + p.x.toFixed(1) + '" y="' + (p.y - 9).toFixed(1) + '" text-anchor="middle">' +
          p.n + '</text>',
      )
      .join('')
    const labels = pts
      .map(
        (p) =>
          '<text' + (p.today ? ' data-today-label' : '') + ' x="' + p.x.toFixed(1) + '" y="' +
          (baseY + 20).toFixed(1) + '" text-anchor="middle">' + p.label + '</text>',
      )
      .join('')

    host.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="最近 7 天对话分布">' +
      '<defs><linearGradient id="hm-week-fill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#3f6b5c" stop-opacity="0.20"/>' +
      '<stop offset="100%" stop-color="#3f6b5c" stop-opacity="0.01"/></linearGradient></defs>' +
      gridLines +
      '<line x1="' + padL + '" y1="' + baseY + '" x2="' + (W - padR) + '" y2="' + baseY +
      '" stroke="#e2e8f0" stroke-width="1"/>' +
      '<path d="' + area + '" fill="url(#hm-week-fill)"/>' +
      '<path data-line d="' + line + '" fill="none" stroke="#3f6b5c" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round"/>' +
      dots + vals + labels + '</svg>'
  }

  paint()
  // 卡片宽度变了（窗口缩放 / 最大化）要重画，否则线会被拉变形
  const observer = new ResizeObserver(paint)
  observer.observe(host)
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })

  const sum = days.reduce((a, b) => a + b.n, 0)
  const foot = stage.querySelector('[data-hm-chart-foot]')
  if (foot) {
    if (sum > 0) {
      foot.style.display = ''
      foot.innerHTML = '<i class="hm-chart-dot"></i>最近 7 天一共 ' + sum + ' 条对话'
    } else {
      foot.style.display = 'none'
    }
  }
}

/**
 * Catmull-Rom → 三次贝塞尔，得到一条穿过所有数据点的平滑曲线。
 * tension 0.5 时最"顺"，再大曲线会在两点之间甩出去（0 值那天被顶起来，很假）。
 */
function smoothPath(pts) {
  if (!pts.length) return ''
  if (pts.length === 1) return 'M ' + pts[0].x + ' ' + pts[0].y
  const t = 0.5
  let d = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1)
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] || p2
    const c1x = p1.x + ((p2.x - p0.x) / 6) * t * 2
    const c1y = p1.y + ((p2.y - p0.y) / 6) * t * 2
    const c2x = p2.x - ((p3.x - p1.x) / 6) * t * 2
    const c2y = p2.y - ((p3.y - p1.y) / 6) * t * 2
    d +=
      ' C ' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) +
      ', ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) +
      ', ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1)
  }
  return d
}
