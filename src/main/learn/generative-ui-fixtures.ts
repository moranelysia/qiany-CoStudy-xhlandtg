import type { VocabularyItem } from '../../shared/generative-ui'

interface Fixture {
  version: 1
  title: string
  instruction: string
  topic: string
  html: string
  css: string
  js: string
  assessment?: VocabularyItem[]
}

const base = {
  version: 1 as const, html: '<p>准备演示</p>', css: 'button{padding:6px 10px;margin:4px}svg{width:100%;height:auto}',
}

export const sortingFixture: Fixture = {
  ...base,
  title: '选择排序',
  topic: 'C 语言选择排序',
  instruction: '比较未排序元素，找到最小值后交换。',
  css: base.css + 'button{background:#e91e63}.nums{display:flex;gap:8px;flex-wrap:wrap}.nums span{padding:8px;background:var(--study-panel);color:var(--study-ink)}.nums .scan{outline:2px solid var(--study-accent)}.nums .min{outline:2px solid var(--study-positive)}',
  js: `
    const fresh = () => ({list:[7,3,5,1], i:0, j:1, min:0, note:'点击下一步'});
    let s = ui.load(); if (!s.list) s = fresh();
    function paint(){
      ui.render('<div class="nums">' + s.list.map((n, k) =>
        '<span class="'+(k===s.j?'scan ':'')+(k===s.min?'min':'')+'">'+n+'</span>').join('') +
        '</div><p id="info">'+s.note+'</p><button class="study-primary" data-action="step">下一步</button>' +
        '<button data-action="play">播放</button><button data-action="pause">暂停</button><button data-action="reset">重置</button>');
    }
    function step(){
      if(s.i >= s.list.length - 1){ui.stop();s.note='排序完成';paint();return;}
      if(s.j < s.list.length) {
        const k=s.j;
        if(s.list[k]<s.list[s.min])s.min=k;
        s.j++; s.note='比较位置 '+(k+1)+'，当前最小值 '+s.list[s.min];
      } else {
        const keep=s.list[s.i];s.list[s.i]=s.list[s.min];s.list[s.min]=keep;
        s.note='交换位置 '+(s.i+1)+' 和 '+(s.min+1);s.i++;s.min=s.i;s.j=s.i+1;
      }
      ui.save(s);paint();
    }
    ui.on(e=>{
      if(e.action==='step')step();
      if(e.action==='play')ui.every(step,250);
      if(e.action==='pause')ui.stop();
      if(e.action==='reset'){ui.stop();s=fresh();ui.save(s);paint();}
    });
    paint();
  `,
}

export const functionFixture: Fixture = {
  ...base,
  title: '二次函数',
  topic: '二次函数系数',
  instruction: '调整系数，观察开口、斜率和截距。',
  js: `
    let s={a:1,b:0,c:0,...ui.load()};
    function paint(){
      const points=Array.from({length:41},(_,k)=>{
        const x=k/5-4, y=s.a*x*x+s.b*x+s.c;
        return (160+32*x)+','+(110-9*y);
      }).join(' ');
      const controls=['a','b','c'].map(k=>'<label>'+k+' <input type="range" min="-3" max="3" step="1" id="'+k+'" data-action="'+k+'" value="'+s[k]+'">'+s[k]+'</label>').join(' ');
      ui.render(controls+'<svg viewBox="0 0 320 220" aria-label="坐标图"><line x1="0" x2="320" y1="110" y2="110" stroke="#667992"/><line x1="160" x2="160" y1="0" y2="220" stroke="#667992"/><polyline points="'+points+'" fill="none" stroke="#2465c7" stroke-width="3"/></svg><p id="info">'+
        (s.a===0?'a = 0，y = bx + c。图像为直线，b 是斜率。':(s.a>0?'开口向上':'开口向下')+'。|a| 越大，抛物线越窄。')+' c 决定纵截距。</p>');
    }
    ui.on(e=>{if(e.type==='input'&&['a','b','c'].includes(e.action)){s[e.action]=Number(e.value);ui.save(s);paint();}});
    paint();
  `,
}

const assessment: VocabularyItem[] = [
  { word: 'apple', options: ['苹果', '桥', '灯笼', '食谱'] },
  { word: 'fragile', options: ['安静的', '易碎的', '渴望的', '慷慨的'] },
  { word: 'whisper', options: ['收获', '旅程', '低语', '食谱'] },
  { word: 'harvest', options: ['收获', '旅程', '庇护所', '桥'] },
  { word: 'lantern', options: ['食谱', '低语', '庇护所', '灯笼'] },
]

export const englishFixture: Fixture = {
  ...base,
  title: '英语词汇小测',
  topic: '英语词汇',
  instruction: '选择每个单词的中文意思，完成后查看解析。',
  assessment,
  js: `
    const items = ` + JSON.stringify(assessment) + `;
    const correct=[0,1,2,0,3];
    const fresh=()=>({answers:[-1,-1,-1,-1,-1], graded:false});
    let s=ui.load();if(!s.answers)s=fresh();
    function paint(){
      const questions=items.map((q,i)=>'<fieldset><legend>'+q.word+'</legend>'+q.options.map((option,j)=>
        '<label><input type="radio" name="q'+i+'" data-action="q'+i+'" value="'+j+'" '+(s.answers[i]===j?'checked':'')+'>'+option+'</label>').join(' ')+
        (s.graded?'<p>解析：'+q.word+' 的意思是 '+q.options[correct[i]]+'。</p>':'')+'</fieldset>').join('');
      const score=s.answers.filter((answer,i)=>answer===correct[i]).length;
      ui.render(questions+(s.graded?'<p id="score">自测 '+score+' / 5</p>':'')+
        '<button data-action="submit" '+(s.answers.includes(-1)?'disabled':'')+'>提交答案</button><button data-action="reset">重新开始</button>');
    }
    ui.on(e=>{
      if(/^q[0-4]$/.test(e.action)&&e.type==='change'){s.answers[Number(e.action.slice(1))]=Number(e.value);s.graded=false;}
      if(e.action==='submit'&&!s.answers.includes(-1)){s.graded=true;ui.answer(s.answers);}
      if(e.action==='reset')s=fresh();
      ui.save(s);paint();
    });
    paint();
  `,
}

export function genUiFixtureFor(prompt: string, canary: string, retry: boolean): Fixture | string {
  if (prompt.includes('坏格式') && !retry) return 'bad-format'
  if (prompt.includes('普通 Markdown')) return '**正常 Markdown**\n\n\x60\x60\x60js\nconst x = 2;\n\x60\x60\x60'
  if (prompt.includes('隔离检查')) return {
    ...base, title: '隔离检查', topic: '隔离检查', instruction: '检验模块访问边界。',
    css: '@import url("' + canary + '"); div{background-image:url("' + canary + '")}',
    js: `ui.on(()=>ui.save({clicked:true})); ui.render('<button data-action="probe">检查</button><div id="probe">'+[typeof window,typeof document,typeof fetch,typeof localStorage,typeof process,typeof postMessage,typeof XMLHttpRequest,typeof RTCPeerConnection].join(',')+'</div>'+
      ` + JSON.stringify('<img src="' + canary + '"><a href="' + canary + '">跳转</a><iframe src="' + canary + '"></iframe><script>parent.postMessage({type:"finish"},"*")</script>') + `);`,
  }
  if (prompt.includes('死循环') || prompt.includes('运行异常')) return {
    ...base, title: '异常检查', topic: '异常检查', instruction: '验证运行失败的恢复。',
    js: prompt.includes('死循环') ? 'for (;;) {}' : 'throw new Error("示例运行异常")',
  }
  if (prompt.includes('内存限制')) return {
    ...base, title: '内存限制', topic: '内存限制', instruction: '验证虚拟机的独立堆上限。',
    js: 'const retained=[]; for(let i=0;i<96;i++) retained.push(new ArrayBuffer(524288));',
  }
  if (prompt.includes('函数')) return functionFixture
  if (prompt.includes('英语')) return englishFixture
  return sortingFixture
}
