/* ==========================================================
   Variant B — "Wizard"
   Axis: SEQUENTIAL GUIDED FLOW.
   Creation is 4 steps with a persistent rail; the learning surface
   is plan-first (knowledge points + mastery), not chat-first.
   Motion story: step changes cross-fade with a blur bridge; the rail
   advances with a spring feel via CSS. Nothing animates from scale(0).
   ========================================================== */
import { esc, sliderRow, toggleRow, segmented, avatar, bindSlider, blurSwap, syncSlider } from './ui.js';
import {
  DIMS, TEACHING, TEMPLATES, PRESETS, LESSON,
  STAGE_OPTIONS, EXERCISE_OPTIONS, ERROR_OPTIONS,
} from './data.js';

const STYLE = `/* Wizard · 暖纸 × 暖石 × 深松绿 统一风格 */
.v-wiz { display: grid; grid-template-columns: 248px minmax(0, 1fr); gap: 26px; align-items: start; padding-top: 2px; color: #1c1917; }

.v-wiz .steps {
  position: sticky; top: 68px;
  padding: 18px 16px;
  border-radius: 18px;
  background: #faf9f6;
  border: 1px solid #ece8e0;
}
.v-wiz .step { display: flex; align-items: flex-start; gap: 12px; padding: 10px 4px; position: relative; }
.v-wiz .step-dot {
  width: 26px; height: 26px; border-radius: 50%; flex: none;
  display: grid; place-items: center; font-size: 12px; font-weight: 700;
  background: #ece8e0; color: #78736c;
  transition: background-color 180ms ease, color 180ms ease, box-shadow 180ms ease;
  position: relative; z-index: 1;
}
.v-wiz .step.is-done .step-dot { background: #e8f0ec; color: #2f4d41; }
.v-wiz .step.is-now .step-dot { background: #2f4d41; color: #ffffff; box-shadow: 0 0 0 3px #e8f0ec; }
.v-wiz .step-label { display: block; font-size: 14px; font-weight: 600; color: #8c877f; letter-spacing: -0.005em; transition: color 180ms ease; }
.v-wiz .step.is-done .step-label { color: #4a4741; }
.v-wiz .step.is-now .step-label { color: #1c1917; font-weight: 700; }
.v-wiz .step-sub { display: block; font-size: 12px; color: #9a948b; margin-top: 2px; line-height: 1.4; }
.v-wiz .step.is-now .step-sub { color: #6e6a64; }
.v-wiz .step-line { position: absolute; left: 16.5px; top: 38px; bottom: -6px; width: 1px; background: #e4e0d8; }
.v-wiz .step.is-done .step-line { background: rgba(47, 77, 65, 0.28); }
.v-wiz .step:last-child .step-line { display: none; }
.v-wiz .steps [data-preview-learn],
.v-wiz .steps [data-back] {
  margin-top: 14px !important; width: 100%; height: 34px !important;
  border-radius: 11px; border: 1px solid rgba(47, 77, 65, 0.2);
  background: #edf3f0; color: #2f4d41; font-size: 12.5px !important; font-weight: 600;
  display: inline-flex; align-items: center; justify-content: center;
}
.v-wiz .steps [data-preview-learn]:hover,
.v-wiz .steps [data-back]:hover { background: #e1ece6; }

.v-wiz .wiz-head { margin-bottom: 18px; padding-right: 40px; }
.v-wiz .wiz-title { margin: 0; font-size: 22px; font-weight: 800; color: #1c1917; letter-spacing: -0.02em; }
.v-wiz .wiz-sub { margin: 5px 0 0; font-size: 13.5px; color: #6e6a64; }

.v-wiz .wiz-body {
  padding: 0; background: transparent !important; border: 0 !important; box-shadow: none !important;
}
.v-wiz .wiz-foot {
  display: flex; align-items: center; gap: 10px;
  margin-top: 22px; padding-top: 16px; border-top: 1px solid #efede8;
}
.v-wiz .wiz-foot [data-prev] {
  height: 40px; padding: 0 16px; border-radius: 999px;
  background: #f5f3ee; border: 1px solid #e4e0d8; color: #4a4741; font-weight: 600;
}
.v-wiz .wiz-foot [data-prev]:hover:not(:disabled) { background: #eae6de; color: #1c1917; }
.v-wiz .wiz-foot [data-prev]:disabled { opacity: 0.42; cursor: default; }
.v-wiz .wiz-foot .btn.primary {
  height: 40px; padding: 0 22px; border-radius: 999px; border: 0;
  background: #2f4d41; color: #ffffff; font-size: 13.5px; font-weight: 600;
  box-shadow: 0 6px 16px rgba(47, 77, 65, 0.20);
}
.v-wiz .wiz-foot .btn.primary:hover { background: #243d33; }

.v-wiz .tpl-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.v-wiz .tpl {
  text-align: left; padding: 15px 16px; border-radius: 16px;
  border: 1px solid #e8e4dc; background: #faf9f6; cursor: pointer;
  display: flex; flex-direction: column; gap: 8px;
  transition: background-color 150ms ease, border-color 150ms ease, transform 140ms ease, box-shadow 150ms ease;
}
.v-wiz .tpl:hover { background: #f4f7f5; border-color: rgba(47, 77, 65, 0.45); transform: translateY(-1px); }
.v-wiz .tpl:active { transform: scale(0.985); }
.v-wiz .tpl.is-on {
  background: #ffffff; border-color: #2f4d41;
  box-shadow: 0 0 0 1.5px #2f4d41, 0 8px 22px rgba(47, 77, 65, 0.09);
}
.v-wiz .tpl-head { display: flex; align-items: center; justify-content: flex-start !important; gap: 10px; }
.v-wiz .tpl-mark {
  width: 28px; height: 28px; border-radius: 50%;
  display: grid; place-items: center;
  background: #e8f0ec; color: #2f4d41;
  font-size: 12.5px; font-weight: 700; flex: none;
}
.v-wiz .tpl.is-on .tpl-mark { background: #2f4d41; color: #ffffff; }
.v-wiz .tpl-name { font-size: 14.5px; font-weight: 700; color: #1c1917; margin-top: 0 !important; letter-spacing: -0.008em; }
.v-wiz .tpl-line { font-size: 12.5px; color: #6e6a64; line-height: 1.5; margin-top: 0; }

.v-wiz label > .small.muted { display: block; margin-bottom: 6px; font-size: 12.5px; font-weight: 600; color: #5c5851; }
.v-wiz .input {
  width: 100%; height: 40px; padding: 0 13px; border-radius: 12px;
  border: 1px solid #e4e0d8; background: #faf9f6; color: #1c1917;
  font-size: 13.5px; box-sizing: border-box;
  transition: border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease;
}
.v-wiz .input:focus { outline: none; background: #ffffff; border-color: #2f4d41; box-shadow: 0 0 0 3px rgba(47, 77, 65, 0.12); }

.v-wiz .dims2 { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 28px; }
.v-wiz .dims2 .dim { padding: 8px 0; }
.v-wiz .ice-fill { background: #2f4d41 !important; }
.v-wiz .ice-thumb { border-color: #2f4d41 !important; }
.v-wiz .field-label { display: block; font-size: 12.5px; color: #6e6a64; margin-bottom: 5px; }
.v-wiz .setting-row { display: grid; grid-template-columns: 96px 1fr; gap: 12px; align-items: center; min-height: 42px; }
.v-wiz .setting-row + .setting-row { border-top: 1px solid #efede8; }

.v-wiz .review-card {
  padding: 18px 20px; border-radius: 16px;
  background: #faf9f6; border: 1px solid #ece8e0;
}
.v-wiz .kv { display: grid; grid-template-columns: 88px 1fr; gap: 12px 16px; font-size: 13.5px; }
.v-wiz .kv dt { color: #78736c; font-weight: 500; }
.v-wiz .kv dd { margin: 0; color: #1c1917; font-weight: 500; }

/* 学习界面预览：统一松绿暖石色系 */
.v-wiz .learn { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 20px; align-items: start; }
.v-wiz .learn-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding-right: 36px; }
.v-wiz .goal { padding: 14px 16px; border-radius: 16px; background: #edf3f0; border: 1px solid rgba(47, 77, 65, 0.16); margin-bottom: 16px; }
.v-wiz .goal-k { font-size: 12px; font-weight: 700; color: #2f4d41; }
.v-wiz .goal-t { font-size: 14px; color: #1c1917; margin-top: 4px; }

.v-wiz .kp-list { padding: 2px 0; }
.v-wiz .kp { display: grid; grid-template-columns: 26px 1fr 100px; align-items: center; gap: 12px; padding: 12px 0; }
.v-wiz .kp + .kp { border-top: 1px solid #efede8; }
.v-wiz .kp-mark {
  width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center;
  font-size: 11px; font-weight: 700; background: #ece8e0; color: #6e6a64;
}
.v-wiz .kp.is-done .kp-mark { background: #e8f0ec; color: #2f4d41; }
.v-wiz .kp.is-doing .kp-mark { background: #2f4d41; color: #ffffff; }
.v-wiz .kp-name { font-size: 14px; font-weight: 600; color: #1c1917; }
.v-wiz .kp-sub { font-size: 12px; color: #78736c; }
.v-wiz .mastery { display: flex; align-items: center; gap: 8px; }
.v-wiz .bar { flex: 1; height: 5px; border-radius: 999px; background: #eae6de; overflow: hidden; }
.v-wiz .bar > i { display: block; height: 100%; border-radius: 999px; background: #2f4d41; transition: width 240ms ease; }
.v-wiz .mastery-num { font-size: 12px; font-variant-numeric: tabular-nums; color: #6e6a64; min-width: 28px; text-align: right; }

.v-wiz .side-card { padding: 14px 16px; border-radius: 16px; background: #faf9f6; border: 1px solid #ece8e0; }
.v-wiz .side-card + .side-card { margin-top: 12px; }
.v-wiz .side-title { font-size: 12.5px; font-weight: 700; color: #5c5851; margin-bottom: 8px; }
.v-wiz .side-item { padding: 8px 0; font-size: 13px; }
.v-wiz .side-item + .side-item { border-top: 1px solid #efede8; }
.v-wiz .side-item b { font-weight: 600; color: #1c1917; }
.v-wiz .side-item .why { color: #78736c; font-size: 12px; margin-top: 2px; }
.v-wiz .pill-due {
  display: inline-block; padding: 1px 7px; border-radius: 999px;
  background: #e8f0ec; color: #2f4d41; font-size: 11px; font-weight: 600; margin-left: 5px;
}
.v-wiz .start-teach { display: flex; gap: 8px; margin-top: 18px; }
.v-wiz .start-teach .btn.primary { background: #2f4d41; color: #ffffff; border: 0; border-radius: 999px; padding: 0 18px; height: 38px; font-weight: 600; }
`;

let step = 0;
const STEPS = [
  { t: '选个起点', s: '从模板开始，或空手建' },
  { t: '调性格', s: '12 个维度，拖到你满意' },
  { t: '定教法', s: '怎么讲、怎么练、怎么纠错' },
  { t: '确认', s: '看一眼编译结果' },
];

let state = {
  templateId: 'senior',
  name: '温柔学姐',
  emoji: '🌸',
  nickname: '同学',
  catchphrase: '来，我们一起看看',
  stage: '高中',
  exercise: '中',
  errorMode: '引导自检',
  dims: JSON.parse(JSON.stringify(DIMS)),
  teaching: JSON.parse(JSON.stringify(TEACHING)),
  learnMode: 'plan',
};

function applyPreset(id) {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) return;
  state.templateId = id;
  state.name = t.name;
  state.emoji = t.emoji;
  const p = PRESETS[id] || {};
  state.dims.forEach((d) => {
    if (p[d.key] != null) d.value = p[d.key];
  });
}

function renderSteps() {
  return STEPS.map(
    (s, i) => `
    <div class="step${i < step ? ' is-done' : ''}${i === step ? ' is-now' : ''}">
      <span class="step-dot">${i < step ? '✓' : i + 1}</span>
      <span>
        <span class="step-label">${esc(s.t)}</span>
        <span class="step-sub" style="display:block">${esc(s.s)}</span>
      </span>
      <span class="step-line"></span>
    </div>`
  ).join('');
}

function stepBody() {
  if (step === 0) {
    return `
      <div class="tpl-grid">
        ${TEMPLATES.slice(0, 6)
          .map(
            (t) => `
          <button class="tpl${t.id === state.templateId ? ' is-on' : ''}" data-tpl="${t.id}">
            <div class="tpl-head">
              <span class="tpl-mark">${esc([...t.name][0])}</span>
              <span class="tpl-name">${esc(t.name)}</span>
            </div>
            <div class="tpl-line">${esc(t.line)}</div>
          </button>`
          )
          .join('')}
      </div>
      <div style="margin-top:16px;display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label><span class="small muted">角色名</span><input class="input" data-in="name" value="${esc(state.name)}" /></label>
        <label><span class="small muted">怎么称呼你</span><input class="input" data-in="nickname" value="${esc(state.nickname)}" /></label>
      </div>`;
  }
  if (step === 1) {
    return `<div class="dims2">${state.dims.map((d) => sliderRow(d)).join('')}</div>`;
  }
  if (step === 2) {
    return `
      <div style="display:grid;gap:14px">
        <div class="dim" data-dim="explain">
          <div class="dim-head">
            <span class="dim-name">讲解比例</span>
            <span class="dim-poles small muted">纯提问 ↔ 纯讲解</span>
            <span class="dim-val" data-val>38</span>
          </div>
        <div class="ice-range">
          <div class="ice-track">
            <div class="ice-fill" data-fill style="width:38%"></div>
          </div>
          <div class="ice-thumb" data-thumb style="--pct:38%"></div>
          <input type="range" class="ice-input" min="0" max="100" value="38" style="--pct:38%" data-slider
                 aria-label="讲解比例" aria-valuenow="38" />
        </div>
        </div>
        <div style="display:grid;grid-template-columns:100px 1fr;gap:10px;align-items:center">
          <span class="small muted">学段</span><div data-stage></div>
        </div>
        <div style="display:grid;grid-template-columns:100px 1fr;gap:10px;align-items:center">
          <span class="small muted">出题频率</span><div data-exercise></div>
        </div>
        <div style="display:grid;grid-template-columns:100px 1fr;gap:10px;align-items:center">
          <span class="small muted">错误处理</span><div data-errormode></div>
        </div>
        <div style="border-top:1px solid var(--line);margin-top:4px;padding-top:8px" data-toggles>
          ${state.teaching.filter((t) => t.label).map(toggleRow).join('')}
        </div>
      </div>`;
  }
  return `
    <div class="review-card">
      <dl class="kv" style="margin:0">
        <dt>角色</dt><dd>${esc(state.emoji)} ${esc(state.name)}</dd>
        <dt>称呼你</dt><dd>${esc(state.nickname)}</dd>
        <dt>口头禅</dt><dd>${esc(state.catchphrase)}</dd>
        <dt>学段</dt><dd>${esc(state.stage)}</dd>
        <dt>教法</dt><dd>讲解 ${state.teaching.find((x) => x.key === 'explain').value}% · 练习${esc(state.exercise)} · ${esc(state.errorMode)}</dd>
        <dt>开关</dt><dd>${state.teaching.filter((t) => t.label && t.on).map((t) => esc(t.label)).join('、') || '全部关闭'}</dd>
      </dl>
    </div>
    <p class="small muted" style="margin:12px 0 0">
      保存后，这个角色会有自己独立的记忆与画像，跟其他角色互不干扰。
    </p>`;
}

/* ---- learning surface (plan-first) ---- */
function learnSurface(root) {
  const pct = (v) => Math.round(v * 100);
  root.innerHTML = `
  <div class="app v-wiz">
    <aside class="steps">
      ${renderSteps()}
      <button class="btn ghost" style="margin-top:14px;height:28px;font-size:12px" data-back>← 返回角色</button>
    </aside>
    <main class="wiz-main">
      <div class="learn-head">
        ${avatar(state.name, state.emoji, 38)}
        <div style="flex:1">
          <h1>${esc(LESSON.course)}</h1>
          <div class="small muted">${esc(state.name)} · ${esc(state.stage)} · 本次约 35 分钟</div>
        </div>
        <button class="btn" data-profile>学习者画像</button>
      </div>

      <div class="learn">
        <div>
          <div class="goal">
            <div class="goal-k">今天的目标</div>
            <div class="goal-t">${esc(LESSON.goal)}</div>
          </div>

          <section class="card" style="padding:6px 18px 12px">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0 4px">
              <span style="font-size:13px;font-weight:600">知识点进度</span>
              <span class="small muted">4 个点 · 已完成 1 个</span>
            </div>
            <div class="kp-list">
              ${LESSON.points
                .map(
                  (k, i) => `
                <div class="kp ${k.state === 'done' ? 'is-done' : k.state === 'doing' ? 'is-doing' : ''}">
                  <span class="kp-mark">${k.state === 'done' ? '✓' : i + 1}</span>
                  <span>
                    <span class="kp-name">${esc(k.name)}</span>
                    <span class="kp-sub" style="display:block">${
                      k.state === 'done' ? '已掌握' : k.state === 'doing' ? '进行中 · 你自己讲一遍就算过' : '还没开始'
                    }</span>
                  </span>
                  <span class="mastery">
                    <span class="bar"><i style="width:${pct(k.mastery)}%"></i></span>
                    <span class="mastery-num">${pct(k.mastery)}%</span>
                  </span>
                </div>`
                )
                .join('')}
            </div>
          </section>

          <div class="start-teach">
            <button class="btn primary" data-start>从「${esc(LESSON.points[1].name)}」开始</button>
            <button class="btn" data-skip>先做两道题测一下</button>
          </div>
        </div>

        <aside>
          <div class="side-card card">
            <div class="side-title">今天该复习</div>
            ${LESSON.review
              .map(
                (r) => `<div class="side-item"><b>${esc(r.text)}</b><span class="pill-due">${esc(r.due)}</span>
                  <div class="why">因为上次在「${esc(r.point)}」卡住过</div></div>`
              )
              .join('')}
          </div>

          <div class="side-card card">
            <div class="side-title">你的高频错误</div>
            ${LESSON.errors
              .map(
                (e) => `<div class="side-item"><b>${esc(e.text)}</b>
                  <div class="why">${esc(e.point)} · ${esc(e.when)} · 出现 ${e.repeat} 次</div></div>`
              )
              .join('')}
          </div>

          <div class="side-card card">
            <div class="side-title">学习者画像</div>
            <div class="side-item"><div class="why">${esc(LESSON.profile.habit)}</div></div>
            <div class="side-item"><div class="why"><b>强项 · </b>${esc(LESSON.profile.strength)}</div></div>
            <div class="side-item"><div class="why"><b>薄弱 · </b>${esc(LESSON.profile.weakness)}</div></div>
          </div>
        </aside>
      </div>
    </main>
  </div>`;

  root.querySelectorAll('[data-start],[data-skip],[data-profile],[data-back]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.hasAttribute('data-back')) {
        state.learnMode = 'wizard';
        render(root);
        return;
      }
      window.__toast?.(b.textContent.trim());
    })
  );
}

function render(root) {
  if (state.learnMode === 'plan') {
    learnSurface(root);
    return;
  }

  const canNext = step < 3;
  const body = stepBody();

  root.innerHTML = `
  <div class="nav">
    <div class="nav-inner">
      <span class="avatar" style="--sz:26px">${state.emoji}</span>
      <span class="nav-title">新建角色</span>
      <span class="nav-sub">第 ${step + 1} / 4 步</span>
      <span class="nav-spacer"></span>
      <button class="btn sm" data-preview-learn>预览学习界面</button>
    </div>
  </div>
  <div class="app v-wiz">
    <aside class="steps">
      ${renderSteps()}
      <button class="btn ghost sm" style="margin-top:14px" data-preview-learn>预览学习界面 →</button>
    </aside>
    <main class="wiz-main">
      <div class="wiz-head">
        
        <h1 class="wiz-title">${esc(STEPS[step].t)}</h1>
        <p class="wiz-sub">${esc(STEPS[step].s)}</p>
      </div>
      <section class="card wiz-body blur-bridge" data-wizbody>${body}</section>
      <div class="wiz-foot">
        <button class="btn ghost" data-prev ${step === 0 ? 'disabled' : ''}>← 上一步</button>
        <span style="flex:1"></span>
        ${canNext ? '<button class="btn primary" data-next>下一步 →</button>' : '<button class="btn primary" data-done>保存并开始学习</button>'}
      </div>
    </main>
  </div>`;

  // bind step-specific controls
  if (step === 0) {
    root.querySelectorAll('[data-tpl]').forEach((btn) =>
      btn.addEventListener('click', () => {
        applyPreset(btn.dataset.tpl);
        render(root);
      })
    );
    root.querySelectorAll('[data-in]').forEach((el) =>
      el.addEventListener('input', () => {
        state[el.dataset.in] = el.value;
      })
    );
  }
  if (step === 1) {
    state.dims.forEach((d) => {
      bindSlider(root, d.key, (k, v) => {
        const t = state.dims.find((x) => x.key === k);
        if (t) t.value = v;
      });
    });
  }
  if (step === 2) {
    const exp = root.querySelector('[data-dim="explain"] [data-slider]');
    exp.addEventListener('input', () => {
      const v = Number(exp.value);
      syncSlider(root, 'explain', v);
      state.teaching.find((x) => x.key === 'explain').value = v;
    });
    root.querySelector('[data-stage]').innerHTML = segmented('stage', STAGE_OPTIONS, state.stage, '学段');
    root.querySelector('[data-exercise]').innerHTML = segmented('exercise', EXERCISE_OPTIONS, state.exercise, '出题频率');
    root.querySelector('[data-errormode]').innerHTML = segmented('error', ERROR_OPTIONS, state.errorMode, '错误处理');
    root.querySelectorAll('[data-segmented]').forEach((seg) => {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-value]');
        if (!b) return;
        seg.querySelectorAll('[data-value]').forEach((x) => {
          x.classList.toggle('is-on', x === b);
          x.setAttribute('aria-checked', String(x === b));
        });
        const n = seg.dataset.segmented;
        if (n === 'stage') state.stage = b.dataset.value;
        if (n === 'exercise') state.exercise = b.dataset.value;
        if (n === 'error') state.errorMode = b.dataset.value;
      });
    });
    root.querySelectorAll('[data-toggle]').forEach((row) => {
      const input = row.querySelector('[data-switch]');
      input.addEventListener('change', () => {
        const t = state.teaching.find((x) => x.key === row.dataset.toggle);
        if (t) t.on = input.checked;
      });
    });
  }

  root.querySelector('[data-prev]')?.addEventListener('click', () => {
    if (step === 0) return;
    blurSwap(root.querySelector('[data-wizbody]'), () => {
      step -= 1;
      render(root);
    });
  });
  root.querySelector('[data-next]')?.addEventListener('click', () => {
    // 就地弹层（mode-home 里的「自己调参数」）里不做模糊过渡：
    // blurSwap 会先糊 170ms 再换内容，在对话框里看就是"点一下整块糊掉再恢复"，很跳。
    // 整页变体里保持原样 —— 那是整屏切换，过渡反而有用。
    if (root.closest('.mh-wizard')) {
      step += 1;
      render(root);
      return;
    }
    blurSwap(root.querySelector('[data-wizbody]'), () => {
      step += 1;
      render(root);
    });
  });
  root.querySelector('[data-done]')?.addEventListener('click', () => {
    // 这里以前有三个坑：
    //   1) 没有角色卡时直接 return —— 点「保存并开始学习」等于什么都没发生
    //   2) 有卡时是**覆盖当前卡** —— 用户新建一个角色，上一个就被改掉了
    //   3) 就算有卡，也只存了 name / address，12 维、口头禅、emoji 全丢了
    // 现在：每次都新建一张（绝不覆盖/删除已有角色），
    // 再把向导里调过的所有东西写进这张新卡，并把它设为当前角色。
    void (async () => {
      const api = window.costudy
      if (!api?.cards) { window.__toast?.('角色卡接口不可用'); return }

      const created = await api.cards.create(state.name || '新角色')
      if (!created) { window.__toast?.('新建角色卡失败'); return }
      const target = created
      // 设为当前：之后切到伴学时用的就是这张新卡，而不是上一张
      await api.cards.setActive(target.id)

      const dims = {}
      state.dims.forEach((d) => { dims[d.key] = d.value })

      const patch = {
        name: state.name,
        emoji: state.emoji,
        address: state.nickname,
        catchphrase: state.catchphrase,
        dims,
      }

      // 教法（讲解比例 / 出题频率 / 错误处理 / 开关）在卡模型里没有独立字段，
      // 写进「每轮提醒」才能真正生效 —— 只在那个字段还空着时写，绝不覆盖已有内容。
      try {
        const detail = await api.cards.get(target.id)
        const reminder = String(detail?.postHistoryInstructions ?? '').trim()
        if (!reminder) {
          const explain = state.teaching.find((x) => x.key === 'explain')
          const on = state.teaching.filter((t) => t.label && t.on).map((t) => t.label)
          patch.postHistoryInstructions =
            '教法：讲解 ' + (explain ? explain.value : 50) + '%、练习' + state.exercise +
            '、错误处理「' + state.errorMode + '」' +
            (on.length ? '；开启：' + on.join('、') : '；开关全部关闭') + '。'
        }
      } catch (e) {
        /* 拿不到详情就不写这一项，不影响主流程 */
      }

      const res = await api.cards.save(target.id, patch)
      if (!res.ok) {
        window.__toast?.('保存失败：' + (res.error ?? '未知原因'))
        return
      }
      window.dispatchEvent(new CustomEvent('costudy:card-changed'))
      window.__toast?.('「' + state.name + '」已保存，开始学习')
      window.__costudySetActive?.(2)
      window.setTimeout(() => window.__costudyEnterLearn?.(), 320)
    })()
  });
  root.querySelector('[data-preview-learn]')?.addEventListener('click', () => {
    state.learnMode = 'plan';
    render(root);
  });
}

export function mount(root) {
  const styleEl = document.createElement('style');
  styleEl.textContent = STYLE;
  document.head.appendChild(styleEl);

  step = 0;
  state.learnMode = 'wizard';
  applyPreset('senior');
  render(root);
}

