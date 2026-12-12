import { verifyReleaseCompatibility } from './release-compat-selftest'
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserWindow } from 'electron'

const fence = '\x60\x60\x60'
const wrap = (card: object): string => fence + 'costudy-quiz\n' + JSON.stringify(card) + '\n' + fence

export async function runQuizSelfTest(win: BrowserWindow): Promise<void> {
  await verifyReleaseCompatibility()
  const quiz = {
    question: '方程 $x^2-7x+12=0$ 的两个根是什么？',
    options: ['3 和 4', '2 和 6', '−3 和 −4', '1 和 12'],
    correctIndex: 0,
    explanation: '拆成 $(x-3)(x-4)$，回代也可以确认。',
    ignored: '<tool_call>get_current_time</tool_call>',
  }
  const followUp = {
    ...quiz,
    question: '方程 $x^2-9x+20=0$ 的两个根是什么？',
    options: ['4 和 5', '2 和 10', '−4 和 −5', '1 和 20'],
    explanation: '拆成 $(x-4)(x-5)$。两个因式中至少有一个等于零。',
  }
  const requests: Array<{ text: string; guide: boolean; followup: boolean }> = []
  const server = createServer((req, res) => {
    let body = ''
    req.setEncoding('utf8')
    req.on('data', (part: string) => { body += part })
    req.on('end', () => {
      const { messages, stream } = JSON.parse(body) as { messages: Array<{ content: string }>; stream?: boolean }
      const text = messages.at(-1)?.content ?? ''
      const followup = messages[0].content.includes('【测验讲解】')
      requests.push({ text, followup, guide: messages[0].content.includes('costudy-quiz') })
      const output = followup ? '接着讲解刚才的作答。' : text.includes('坏格式')
        ? wrap({ answer: 1 })
        : text.includes('普通代码')
          ? fence + 'js\nconst n = 1;\n' + fence + '\n' + fence + '`md\n' + wrap({ ...quiz, ignored: '' }) + '\n' + fence + '`'
          : wrap(messages.some((message) => message.content.includes(quiz.question)) ? followUp : quiz)
      if (stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: output.slice(0, 17) } }] }) + '\n\n')
        res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: output.slice(17) }, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n')
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: output }, finish_reason: 'stop' }] }))
      }
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('无法启动本地测试模型')
  process.env.COSTUDY_LLM_BASE_URL = 'http://127.0.0.1:' + address.port
  process.env.COSTUDY_LLM_MODEL = 'mock-quiz'
  process.env.COSTUDY_LLM_API_KEY = 'local-test-placeholder'
  try {
    const result = await win.webContents.executeJavaScript('(async () => {' + ANSWER_FLOW + '})()')
    if (requests.length !== 7 || requests.filter((request) => request.followup).length !== 2 ||
      !requests.every((request) => request.guide)) {
      throw new Error('首次提交应各接续一次，重试和恢复历史不得重复讲解，测试请求：' + JSON.stringify(requests))
    }
    const screenshotDir = process.env.COSTUDY_UI_SHOT_DIR
    if (screenshotDir) {
      const image = await win.webContents.capturePage()
      writeFileSync(join(screenshotDir, 'quiz-review.png'), image.toPNG())
    }
    console.log('[QUIZTEST] ' + JSON.stringify(result))
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

const ANSWER_FLOW = String.raw`
const api = window.costudy;
const q = (selector) => document.querySelector(selector);
const check = (condition, message) => { if (!condition) throw new Error(message); };
const wait = async (predicate) => {
  for (let i = 0; i < 160; i++) {
    const value = predicate();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  throw new Error('Timed out at ' + String(predicate).slice(0, 160));
};
const switchTo = async (view) => {
  q('[data-ob-skip]')?.click();
  window.__costudySetActive(view);
  await wait(() => view === 2 ? q('.learn-thread') : !q('.learn-thread'));
  q('[data-ob-skip]')?.click();
};
const send = async (text) => {
  const input = await wait(() => q('.dock input.input:enabled'));
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  q('.dock .send').click();
  return input;
};

await switchTo(2);
await api.profileSetEnabled(false);
const session = await api.sessionEnsure();
for (const phase of ['goal', 'probe', 'breakdown', 'teach', 'check']) {
  check((await api.sessionAdvance(session.id, phase)).ok, 'Failed to set test phase ' + phase);
}
window.dispatchEvent(new Event('costudy:session-updated'));
check(!q('[data-learn-practice], [data-learn-quiz]'), 'Manual quiz buttons should be absent');
const input = await send('给我一道同类题，我想自己试试。');
input.value = '保持草稿';
input.dispatchEvent(new Event('input', { bubbles: true }));

const first = await wait(() => q('.learn-quiz[data-quiz-pending]'));
check(first.querySelectorAll('input[type=radio]').length === 4, 'Missing options');
check(first.querySelector('.quiz-explanation').hidden && !first.textContent.includes('回代'), 'Leaked the solution');
check(first.querySelector('button').disabled && first.querySelector('.katex'), 'Submission guard or formula missing');
check(!q('.learn-thread').innerText.includes('correctIndex'), 'JSON leaked into visible thread');
const firstId = first.dataset.quizId;
check(!(await api.learnQuizAnswer(session.id, { quizId: firstId, optionIndex: 8 })).ok, 'Invalid option accepted');
check(!(await api.learnQuizAnswer('wrong-session', { quizId: firstId, optionIndex: 2 })).ok, 'Wrong session accepted');
first.querySelector('input[value="2"]').click();
first.querySelector('button').click();
await wait(() => q('.learn-quiz[data-quiz-state=wrong]'));
check(first.querySelector('[data-result=correct] input').value === '0', 'Incorrect answer key revealed');
check(!first.querySelector('.quiz-explanation').hidden, 'Missing explanation');
check(input.value === '保持草稿', 'Quiz changed composer draft');
check((await api.sessionEnsure()).phase === 'teach', 'Wrong response did not return to teaching');
check((await api.learnQuizAnswer(session.id, { quizId: firstId, optionIndex: 2 })).ok, 'Retry was not idempotent');
check(!(await api.learnQuizAnswer(session.id, { quizId: firstId, optionIndex: 0 })).ok, 'Answer can be overwritten');
const history = await api.sessionMessages(session.id);
check(history.filter(item => item.quizAnswer?.quizId === firstId).length === 1, 'Duplicate answers persisted');
await wait(() => q('.learn-thread').textContent.includes('接着讲解刚才的作答。'));
check((await api.sessionMessages(session.id)).filter(item => item.role === 'user').length === 2, 'Automatic explanation added a duplicate user turn');

await switchTo(3);
await switchTo(2);
const restored = await wait(() => q('.learn-quiz[data-quiz-state=wrong]'));
check(restored.querySelector('input[value="2"]').checked && restored.querySelector('fieldset').disabled, 'History did not restore answer');
check((await api.sessionAdvance(session.id,'check')).ok, 'Failed to re-enter check phase');
window.dispatchEvent(new Event('costudy:session-updated'));
await send('换一道同类题。');
const next = await wait(() => q('.learn-quiz[data-quiz-pending]'));
check(next.textContent.includes('4 和 5'), 'Next turn did not receive the previous question as context');
next.querySelector('input[value="0"]').click();
next.querySelector('button').click();
await wait(() => q('.learn-quiz[data-quiz-state=correct]'));
await wait(() => q('.learn-thread').textContent.split('接着讲解刚才的作答。').length === 3);
check((await api.sessionEnsure()).phase === 'wrap', 'Correct response did not complete the assessment');
const malformed = await api.learnReply({ sessionId: session.id, text: '坏格式' });
check(malformed.ok && !malformed.quiz && malformed.reply.includes('没生成完整'), 'Malformed widget had no fallback');
const ordinary = await api.learnReply({ sessionId: session.id, text: '普通代码' });
check(ordinary.ok && !ordinary.quiz && ordinary.reply.includes('const n = 1'), 'Normal fenced code was changed');
await send('我想自己选一个答案，给我一道题。');
await wait(() => q('.learn-quiz[data-quiz-pending]'));
const currentInput = q('.dock input.input');
currentInput.value = '';
currentInput.dispatchEvent(new Event('input', { bubbles: true }));
await new Promise(resolve => setTimeout(resolve, 300));
q('#toasts')?.replaceChildren();
return { answerHidden: true, formula: true, wrongAndCorrect: true, idempotent: true, restore: true, fallback: true, plainCode: true, draft: true };
`
