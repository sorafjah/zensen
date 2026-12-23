import { CFG as C, VERSION } from './cfg.js?v=20261223a';
import { town, clamp, lerp } from './weather.js?v=20261223a';
import { R, plain, DIRR, CLOUD, WX } from './text.js?v=20261223a';
import { I, wxIcon, station, dial } from './icons.js?v=20261223a';
import { noiseTexture } from './noise.js?v=20261223a';
import { Stage } from './stage.js?v=20261223a';
import { Town } from './town.js?v=20261223a';
import { MapView } from './mapview.js?v=20261223a';
import { Section } from './section.js?v=20261223a';
import { Timeline } from './timeline.js?v=20261223a';
import { WATCH, TRY } from './watch.js?v=20261223a';
import { SETS } from './quiz.js?v=20261223a';
import { wake, play as snd, sfx, ambient } from './sfx.js?v=20261223a';
const $ = s => document.querySelector(s), body = document.body, side = $('#side'), menu = $('#menu');
const S = { t: 0, w: town(0), view: 'town', mode: 'menu', paused: true, hideNames: false, cloudOff: false, thunder: () => S.mode !== 'menu' && !S.paused && snd('thunder'), calm: matchMedia('(prefers-reduced-motion:reduce)').matches };
const stage = new Stage($('#stage')), tex = noiseTexture(); const mv = stage.add('map', new MapView(tex, stage)); stage.add('town', new Town(tex, stage)); stage.add('section', new Section(tex, stage));
stage.add('uzu', { get scene() { return mv.scene; }, camera: mv.camera, update: (d, s) => mv.update(d, s), drag: (x, y) => mv.drag(x, y), zoom: f => mv.zoom(f) });
const tl = new Timeline($('#tl'), (t, user) => { stopPlay(); setT(t); if (user) S.dragT = performance.now(); });
const VIEWS = [['town', '{町|まち}に{立|た}つ'], ['map', '{天気図|てんきず}'], ['section', '{断面|だんめん}'], ['uzu', '{空気|くうき}のうず']];
let auto = null, step = 0, token = 0;

function setT(t) { S.t = clamp(t, 0, C.hours); S.w = town(S.t); tl.set(S.t); }
function setView(v, f) {
  const ch = S.view !== v; S.view = v; if (f) S.focus = f; if (v === 'map' || v === 'uzu') { const go = () => { mv.setMode(v); if (v === 'uzu') mv.setFocus(S.focus || 'low'); }; if (stage.cur && (stage.cur.name === v)) { if (f) { mv.setFocus(f); mv.snap = ch; } } else setTimeout(go, stage.cur ? 195 : 0); }
  stage.show(v); if (v === 'uzu') S[S.focus === 'high' ? 'seenHigh' : 'seenLow'] = true; $('#tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); focBar();
}
function focBar() { const el = $('#foc'), on = S.view === 'uzu' && S.mode === 'try'; el.hidden = !on; if (!on) return; el.innerHTML = [['low', '{低気圧|ていきあつ}'], ['high', '{高気圧|こうきあつ}']].map(([k, n]) => `<button data-f="${k}" aria-pressed="${(S.focus || 'low') === k}">${R(n)}</button>`).join(''); el.querySelectorAll('button').forEach(b => b.onclick = () => { snd('view'); setView('uzu', b.dataset.f); }); }
$('#tabs').innerHTML = VIEWS.map(([v, n]) => `<button data-v="${v}">${I[v]}<span>${R(n)}</span></button>`).join(''); $('#tabs').querySelectorAll('button').forEach(b => b.onclick = () => { snd('view'); setView(b.dataset.v); });
const now = h => { $('#now span').innerHTML = R(h); };
function layout(o) { $('#toast').classList.remove('on'); body.className = [S.mode === 'menu' || S.mode === 'qmenu' ? 'menu' : '', o.tabs ? 'tabs' : '', o.tl ? 'tl' : '', S.mode === 'quiz' ? 'quiz' : '', S.mode === 'watch' ? 'watch' : '', rubyOn ? '' : 'norb'].join(' ').trim(); body.dataset.mode = S.mode; tl.lock = !!o.lock; stage.stamp = (stage.stamp || 0) + 1; stage.topPad = o.tabs ? $('#tabs').offsetHeight + 14 : 6; stage.resize(); }
let toastT; function toast(h, ms = 3200) { const t = $('#toast'); t.innerHTML = R(h); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

// ── 時間を進める ──
function playTo(to, sec, done) { const from = S.t; auto = { from, to, sec: sec || 0, k: 0, done }; ppIcon(); }
function stopPlay() { if (auto) { auto = null; ppIcon(); } }
function ppIcon() { const on = !!auto; $('#pp').innerHTML = (on ? I.pause : I.play) + `<small>${R(on ? '{止|と}める' : '{進|すす}める')}</small>`; }
$('#pp').onclick = () => { snd('tap'); if (auto) return stopPlay(); if (S.t >= C.hours - .01) setT(0); playTo(C.hours); };

// ── 町の記録（読みとり） ──
const READ = () => `<div class="read"><div class="rb wxb"><h4>${R('{天気|てんき}')}</h4><div class="ic" id="r-ic"></div><p id="r-wx"></p><p class="sub" id="r-cl"></p></div>
<div class="rb"><h4>${R('{気温|きおん}')}</h4><p class="num"><b id="r-t"></b><small>℃</small></p><div class="thermo"><i id="r-tb"></i></div></div>
<div class="rb"><h4>${R('{風|かぜ}')}</h4><div class="ic" id="r-d"></div><p id="r-dir"></p><p class="sub" id="r-f"></p></div>
<div class="rb sym"><h4>${R('{天気図|てんきず}の{記号|きごう}')}</h4><div class="ic" id="r-s"></div></div></div>`;
let rk = {}; function read() {
  if (!$('#r-ic')) return; const w = S.w, put = (id, k, f) => { if (rk[id] !== k || !$('#' + id).innerHTML) { rk[id] = k; $('#' + id).innerHTML = f(); } };
  put('r-ic', w.wx, () => wxIcon(w.wx)); put('r-wx', w.wx, () => R(WX[w.wx])); const h = S.hideNames; put('r-cl', w.kind + h, () => h ? '' : R(CLOUD[w.kind])); put('r-t', w.temp.toFixed(0), () => w.temp.toFixed(0)); $('#r-tb').style.width = clamp((w.temp - 0) / 25) * 100 + '%';
  put('r-d', Math.round(w.from / 4), () => dial(w)); put('r-dir', w.dir8, () => R(DIRR[w.dir8] + 'の{風|かぜ}')); put('r-f', w.force, () => R('{風力|ふうりょく}') + w.force); put('r-s', w.dir8 + '-' + w.force + w.wx, () => station(w));
}

// ── 見るだけ ──
function startWatch(i = 0) { S.mode = 'watch'; S.hideNames = false; step = i; menu.hidden = true; side.innerHTML = `<div class="steps">${WATCH.map(() => '<i></i>').join('')}</div><div class="box cap" id="cap"></div><div class="wbtn"><button id="wp">${I.prev}<span>${R('{前|まえ}へ')}</span></button><button id="ws" class="pp"></button><button id="wn">${I.next}<span>つぎへ</span></button></div>${READ()}`; rk = {}; $('#wp').onclick = () => { snd('tap'); runStep(Math.max(0, step - 1)); }; $('#wn').onclick = () => { snd('tap'); step + 1 < WATCH.length ? runStep(step + 1) : endWatch(); }; $('#ws').onclick = () => { snd('tap'); if (S.wend) return runStep(0); S.wstop = !S.wstop; wsIcon(); }; layout({ tl: true, lock: true }); runStep(step); }
const wsIcon = () => { $('#ws').innerHTML = (S.wstop ? I.play : I.pause) + `<span>${R(S.wend ? 'はじめから' : S.wstop ? '{再生|さいせい}' : '{止|と}める')}</span>`; };
function runStep(i) { const q = WATCH[i], me = ++token; step = i; S.wstop = S.wend = false; S.after = 0; S.nx = false; side.querySelectorAll('.steps i').forEach((e, k) => e.classList.toggle('on', k <= i)); $('#cap').innerHTML = R(q.cap); now(q.now); wsIcon(); $('#wp').disabled = i === 0; tl.reset(Math.max(q.t[0], i ? 0 : 0)); setView(q.v, q.f || S.focus); if (q.v === 'town') stage.views.town.look(0, .13); setTimeout(() => { if (me !== token) return; setT(q.t[0]); playTo(q.t[1], q.s, () => { S.after = 2.2; }); }, stage.cur ? 200 : 0); side.scrollTop = 0; }
function endWatch() { token++; stopPlay(); S.wend = S.wstop = true; S.after = 0; wsIcon(); now('{見終|みお}わりました'); $('#cap').innerHTML = R('{低気圧|ていきあつ}が {通|とお}ると、{天気|てんき}は {晴|は}れ → {弱|よわ}い{雨|あめ} → {晴|は}れ{間|ま} → {強|つよ}い{雨|あめ} → {晴|は}れ と {変|か}わる。') + `<button class="btn" id="wgo">${R('さわって{試|ため}す')}</button>`; $('#wgo').onclick = () => { snd('tap'); startTry(); }; snd('end'); }

// ── さわって試す ──
let ti = 0; function startTry() { token++; S.mode = 'try'; S.hideNames = false; S.seenLow = S.seenHigh = false; menu.hidden = true; ti = 0; stopPlay(); tl.reset(0); setT(0); S.focus = 'low'; side.innerHTML = `<div class="box mis" id="mis"></div>${READ()}`; rk = {}; layout({ tabs: true, tl: true }); setView('town'); stage.views.town.look(0, .13); mission(); }
function mission() { const m = TRY[ti]; S.hold = 0; now(m.h); const el = $('#mis'); el.innerHTML = m.free ? `<p class="cnt">${R('ぜんぶ できました')}</p><button class="btn line" id="mz">${R('もう{一度|いちど} はじめから')}</button>` : `<p class="cnt">${R('やること')} <b>${ti + 1}</b> / ${TRY.length - 1}</p><div class="dots">${TRY.slice(0, -1).map((_, i) => `<i class="${i < ti ? 'ok' : i === ti ? 'now' : ''}"></i>`).join('')}</div><button class="btn line" id="mz">つぎへ</button>`; $('#mz').onclick = () => { snd('tap'); if (m.free) return startTry(); ti++; mission(); }; hint(m); }
function hint(m) { document.querySelectorAll('.hint').forEach(e => e.classList.remove('hint')); if (m.hint === 'tl') $('.tl-k').classList.add('hint'); else if (m.hint) $(`#tabs [data-v=${m.hint}]`).classList.add('hint'); if (m.need && S.view !== m.need) $(`#tabs [data-v=${m.need}]`).classList.add('hint'); }

// ── 問題 ──
let qz = null; function quizMenu() { token++; stopPlay(); S.mode = 'qmenu'; S.hideNames = false; menu.hidden = false; menu.innerHTML = `<h1 class="h2">${R('どの{問題|もんだい}に する？')}</h1><div class="cards">${SETS.map((s, i) => `<button class="card" data-i="${i}"><img alt="" src="${thumb[['map', 'sec', 'low'][i]]}"><strong>${R(s.name)}</strong><small>${R(s.sub)}</small><em>${s.n}${R('{問|もん}')}</em></button>`).join('')}</div>`; menu.querySelectorAll('.card').forEach(b => b.onclick = () => { snd('tap'); startQuiz(+b.dataset.i); }); now('{問題|もんだい}の{種類|しゅるい}を {選|えら}ぶ'); layout({}); idle(); }
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
function startQuiz(si) { const set = SETS[si]; const pick = shuf(set.q.map((_, i) => i)).slice(0, set.n); if (set.tl) pick.sort((a, b) => a - b); qz = { si, set, list: pick.map(i => set.q[i]), i: 0, res: [] }; S.mode = 'quiz'; menu.hidden = true; ask(); }
function ask() {
  const z = qz, q = z.list[z.i], me = ++token; stopPlay(); S.hideNames = true; z.sel = null; z.done = false; z.ord = shuf(q.o.map((_, i) => i)); layout({ tl: z.set.tl, lock: true }); tl.hideFronts = !z.set.tl; tl.reset(q.t); now(z.set.tl ? '{天気図|てんきず}を {見|み}て、{予想|よそう}する' : '{画面|がめん}を {見|み}て、{答|こた}えを {選|えら}ぶ');
  // 天気図の問題では、前線や高・低の名前は見せる
  S.hideNames = q.v !== 'map'; side.innerHTML = `${dots()}<div class="box qq">${R(q.q)}</div><div class="opts ${q.two ? 'two' : ''}">${z.ord.map((k, n) => `<button class="opt" data-k="${k}">${q.o[k].i ? `<span class="oi">${q.o[k].i}</span>` : `<span class="on">${n + 1}</span>`}<span>${R(q.o[k].t)}${q.o[k].s ? `<small>${R(q.o[k].s)}</small>` : ''}</span></button>`).join('')}</div><div id="qr"></div>`; side.scrollTop = 0; setT(q.t); setView(q.v, q.f); setTimeout(() => { if (me === token) { setT(q.t); if (q.v === 'town') stage.views.town.look(0, .13); } }, 210);
  side.querySelectorAll('.opt').forEach(b => b.onclick = () => choose(+b.dataset.k));
}
const dots = () => `<div class="dots big">${qz.list.map((_, i) => `<i class="${i < qz.res.length ? (qz.res[i] ? 'ok' : 'ng') : i === qz.i ? 'now' : ''}">${i < qz.res.length ? (qz.res[i] ? '○' : '・') : i + 1}</i>`).join('')}</div>`;
function choose(k) {
  const z = qz, q = z.list[z.i]; if (z.done) return; z.done = true; z.sel = k; snd('tap'); side.querySelectorAll('.opt').forEach(b => { b.disabled = true; b.classList.toggle('sel', +b.dataset.k === k); }); const me = token;
  if (q.to) { now('{時間|じかん}を {進|すす}めて、{確|たし}かめる'); $('#qr').innerHTML = `<div class="box wait">${R('{予想|よそう}した とおりに なるかな？')}</div>`; $('#qr').scrollIntoView({ block: 'nearest' }); setView(q.av); setTimeout(() => { if (me !== token) return; stage.views.town.look(0, .13); playTo(q.to, Math.max(5, (q.to - q.t) * .95), () => setTimeout(() => me === token && verdict(), 700)); }, 260); }
  else { if (q.av) setView(q.av, q.af); S.hideNames = false; setTimeout(() => me === token && verdict(), q.av ? 900 : 250); }
}
function verdict() {
  const z = qz, q = z.list[z.i], ok = z.sel === 0; S.hideNames = false; tl.hideFronts = false; tl.dirty = true; z.res.push(ok); snd(ok ? 'good' : 'hmm'); side.querySelector('.dots').outerHTML = dots(); side.querySelectorAll('.opt').forEach(b => { b.classList.toggle('ans', +b.dataset.k === 0); b.classList.toggle('dim', +b.dataset.k !== 0); }); now(ok ? '{当|あ}たり！ わけを {確|たし}かめる' : '{答|こた}えと わけを {確|たし}かめる');
  const last = z.i + 1 >= z.list.length; $('#qr').innerHTML = `<div class="box res ${ok ? 'ok' : 'ng'}"><h3>${ok ? R('○ {当|あ}たり') : R('{答|こた}え：' + q.o[0].t)}</h3><p>${R(q.a)}</p></div><button class="btn" id="qn">${last ? R('{結果|けっか}を {見|み}る') : R('つぎの{問題|もんだい}')}</button>`; $('#qn').onclick = () => { snd('tap'); if (last) return result(); z.i++; ask(); }; setTimeout(() => $('#qn')?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 60);
}
function result() { token++; const n = qz.res.filter(Boolean).length, all = qz.list.length; now('{結果|けっか}を {見|み}る'); snd('end'); side.innerHTML = `${dots()}<div class="box fin"><p>${R('{当|あ}たった{数|かず}')}</p><p class="score">${n}<small> / ${all}</small></p><p>${R(n === all ? 'ぜんぶ {当|あ}たりました！' : n >= all / 2 ? 'よく {見|み}て {考|かんが}えられました。' : '「{見|み}るだけ」で もう{一度|いちど} {確|たし}かめよう。')}</p></div><button class="btn" id="qa">${R('もう{一度|いちど}')}</button><button class="btn line" id="qm">${R('ほかの{問題|もんだい}')}</button>`; $('#qa').onclick = () => { snd('tap'); startQuiz(qz.si); }; $('#qm').onclick = () => { snd('tap'); quizMenu(); }; }

// ── 入り口 ──
function mainMenu() { token++; stopPlay(); S.mode = 'menu'; S.hideNames = true; menu.hidden = false; menu.innerHTML = `<div class="title"><h1>${R('{低気圧|ていきあつ}と{前線|ぜんせん}が{通|とお}る{町|まち}')}</h1><p>${R('{低気圧|ていきあつ}が {通|とお}ると、{町|まち}の{天気|てんき}は どう{変|か}わる？')}</p></div><div class="cards big3">
<button class="card" data-m="watch"><img alt="" src="${thumb.rain}"><strong>${R('{見|み}るだけ')}</strong><small>${R('{説明|せつめい}つきで {進|すす}む')}</small></button><button class="card" data-m="try"><img alt="" src="${thumb.map}"><strong>${R('さわって{試|ため}す')}</strong><small>${R('{時間|じかん}を {自分|じぶん}で {動|うご}かす')}</small></button><button class="card" data-m="quiz"><img alt="" src="${thumb.cb}"><strong>${R('{問題|もんだい}')}</strong><small>${R('{天気|てんき}を {予想|よそう}して {当|あ}てる')}</small></button></div><p class="fine">${R('{昼|ひる}と{夜|よる}の {気温|きおん}の{変化|へんか}は はぶいています。{断面|だんめん}の {高|たか}さは、{大|おお}きく えがいています。')}</p>`;
  menu.querySelectorAll('.card').forEach(b => b.onclick = () => { snd('tap'); ({ watch: startWatch, try: startTry, quiz: quizMenu })[b.dataset.m](b.dataset.m === 'watch' ? 0 : undefined); }); now('{入|い}り{口|ぐち}を {選|えら}ぶ'); layout({}); idle(); }
function idle() { S.hideNames = true; tl.hideFronts = false; setView('town'); stage.views.town.look(0, .3); setT(5); }

// ── 説明 ──
let pg = 0; const PAGES = () => [
  `<h2>${R('{低気圧|ていきあつ}と {前線|ぜんせん}が {通|とお}ると、{町|まち}の{天気|てんき}は どう{変|か}わる？')}</h2><div class="tri arrow"><div><img alt="" src="${thumb.fine}">${R('{晴|は}れ')}</div><div><img alt="" src="${thumb.rain}">${R('{弱|よわ}い{雨|あめ}')}</div><div><img alt="" src="${thumb.cb}">${R('{強|つよ}い{雨|あめ}')}</div></div>`,
  `<h2>${R('4つの{見方|みかた}で {確|たし}かめる')}</h2><div class="tri four"><div><img alt="" src="${thumb.ci}">${R('{町|まち}に{立|た}つ')}</div><div><img alt="" src="${thumb.map}">${R('{天気図|てんきず}')}</div><div><img alt="" src="${thumb.sec}">${R('{断面|だんめん}')}</div><div><img alt="" src="${thumb.low}">${R('{空気|くうき}のうず')}</div></div>`,
  `<h2>${R('{時間|じかん}の つまみを {動|うご}かす')}</h2><div class="demo"><div class="dg"><span class="l">${wxIcon('clear')}</span><span>${wxIcon('fair')}</span><span>${wxIcon('rain')}</span><span>${wxIcon('fair')}</span><span>${wxIcon('heavy')}</span><span>${wxIcon('clear')}</span><i class="dk"><u>${I.hand}</u></i></div></div><p>${R('{右|みぎ}へ {動|うご}かすと、{時間|じかん}が {進|すす}む。{町|まち}の{記録|きろく}も かかれていく。')}</p>`,
  `<h2>${R('{画面|がめん}を なぞると、{見|み}る{向|む}きが {変|か}わる')}</h2><div class="demo look"><img alt="" src="${thumb.fine}"><i class="lk">${I.hand}</i></div><div class="keys"><span><b>${R('ふりがな')}</b><u>${R('{出|だ}す・{消|け}す')}</u></span><span>${I.snd}<u>${R('{音|おと}を {消|け}す')}</u></span><span>${I.help}<u>${R('この{説明|せつめい}')}</u></span></div>`];
function intro(i = 0) { pg = i; S.paused = true; const P = PAGES(), el = $('#intro'), last = i === P.length - 1; el.hidden = false; el.innerHTML = `<div class="sheet"><div class="in">${P[i]}</div><div class="pg">${P.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div class="foot">${i ? `<button class="btn line" id="ib">${R('{前|まえ}へ')}</button>` : ''}${last ? '' : `<button class="btn line" id="is">${R('とばす')}</button>`}<button class="btn" id="in">${last ? 'はじめる' : 'つぎへ'}</button></div></div>`; const close = () => { wake(); el.hidden = true; S.paused = false; snd('tap'); }; if ($('#ib')) $('#ib').onclick = () => { wake(); snd('tap'); intro(i - 1); }; if ($('#is')) $('#is').onclick = close; $('#in').onclick = () => { wake(); if (last) return close(); snd('tap'); intro(i + 1); }; }

// ── 上のバー ──
let rubyOn = true; $('#back').innerHTML = I.home; $('#help').innerHTML = I.help; const mu = () => { $('#mute').innerHTML = sfx.on ? I.snd : I.mute; $('#mute').classList.toggle('off', !sfx.on); $('#mute').setAttribute('aria-label', sfx.on ? '音を消す' : '音を出す'); }; mu(); const rb = () => { body.classList.toggle('norb', !rubyOn); $('#ruby').setAttribute('aria-pressed', rubyOn); $('#ruby em').textContent = rubyOn ? 'あり' : 'なし'; stage.stamp = (stage.stamp || 0) + 1; }; rb();
$('#ruby').onclick = () => { snd('tap'); rubyOn = !rubyOn; rb(); }; $('#mute').onclick = () => { sfx.on = !sfx.on; mu(); wake(); snd('tap'); }; $('#help').onclick = () => { snd('tap'); intro(0); }; $('#back').onclick = () => { snd('tap'); S.mode === 'quiz' ? quizMenu() : mainMenu(); };
addEventListener('keydown', e => { if (e.code === 'Escape' && !$('#intro').hidden) return $('#is')?.click() ?? $('#in').click(); if (!$('#intro').hidden || S.mode !== 'try') return; const k = { ArrowRight: .5, ArrowLeft: -.5 }[e.key]; if (k) { stopPlay(); setT(S.t + k * (e.shiftKey ? 6 : 1)); e.preventDefault(); } else if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { $('#pp').click(); e.preventDefault(); } else if ('1234'.includes(e.key)) setView(VIEWS[e.key - 1][0]); });
// 拡大・スクロールを防ぐ
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.scroll')) e.preventDefault(); }, { passive: false }); let lt = 0; document.addEventListener('touchend', e => { const n = Date.now(); if (n - lt < 300 && !e.target.closest('button')) e.preventDefault(); lt = n; }, { passive: false }); document.addEventListener('pointerdown', () => { if (!S.paused) wake(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) ambient(0, 0, false); });

// ── 動かす ──
function tick(dt) {
  if (!S.paused) {
    if (auto && !(S.mode === 'watch' && S.wstop)) { const a = auto; if (a.sec) { a.k = Math.min(1, a.k + dt / a.sec); setT(lerp(a.from, a.to, a.k)); if (a.k >= 1) { auto = null; ppIcon(); a.done?.(); } } else { const slow = S.t > C.tCold - 2 && S.t < C.tCold + 2.4; setT(S.t + dt * (slow ? C.playSlow : C.play)); if (S.t >= a.to) { auto = null; ppIcon(); a.done?.(); } } }
    if (S.mode === 'watch' && S.after > 0 && !S.wstop) { S.after -= dt; if (S.after <= 0) step + 1 < WATCH.length ? runStep(step + 1) : endWatch(); }
    if (S.mode === 'try') { const m = TRY[ti]; if (!m.free) { S.hold = m.ok(S) && !tl.held && !(auto && !m.hold && ti > 1) ? S.hold + dt : 0; if (S.hold > (m.hold || .7)) { snd('good'); toast('○ ' + (m.msg || 'できました。'), 4200); ti++; mission(); } } }
    if (S.mode === 'menu' || S.mode === 'qmenu') { S.idle = (S.idle || 0) + dt; setT(5.5 + 2.2 * Math.sin(S.idle * .07)); }
  }
  stage.frame(S.paused ? 0 : dt, S); tl.draw(); read(); ambient(S.w.rain, S.w.force, !S.paused && S.view === 'town' && !document.hidden && S.mode !== 'menu' && S.mode !== 'qmenu');
}
const thumb = {}; function makeThumbs() { // 説明やボタンの絵は、実際の3D画面からその場で作る
  const W = 480, H = 320, r = stage.r; r.setPixelRatio(1); r.setSize(W, H); stage.w = W; stage.h = H; const go = (k, v, t, o = {}) => { const V = stage.views[v]; if (v === 'map' || v === 'uzu') { mv.setMode(v); mv.focus = o.f || 'low'; } V.camera.aspect = W / H; V.fit?.(W, H); V.camera.updateProjectionMatrix(); if (o.p != null) V.pitch = o.p; const s = { t, w: town(t), hideNames: true, calm: true }; for (let i = 0; i < 44; i++) V.update(.05, s); r.render(V.scene, V.camera); thumb[k] = r.domElement.toDataURL('image/jpeg', .86); };
  go('fine', 'town', 1.5); go('ci', 'town', 7.2, { p: .2 }); go('rain', 'town', 19, { p: .08 }); go('cb', 'town', 36, { p: .08 }); go('map', 'map', 20); go('sec', 'section', 20); go('low', 'uzu', 24); stage.views.town.pitch = .13; mv.warmed = false;
}
let last = 0, manual = false, slowT = 0, slowN = 0; // 重い端末では、画質を少しずつ下げて動きを守る
 function loop(n) { requestAnimationFrame(loop); if (manual) return; const raw = (n - last) / 1000 || 0, dt = Math.min(1 / 30, raw); last = n; tick(dt); if (!S.paused && raw < .5) { slowT += raw; slowN++; if (slowT > 2.5) { if (slowT / slowN > .03) { const d = stage.dpr || Math.min(C.maxDpr, devicePixelRatio || 1); if (d > 1) { stage.dpr = Math.max(1, d * .8); stage.resize(); } } slowT = slowN = 0; } } }
makeThumbs(); setT(5); ppIcon(); $('#ver').textContent = VERSION; setView('town'); mainMenu(); stage.resize(); tick(1 / 60); intro(0); $('#boot').remove(); requestAnimationFrame(loop);
document.fonts?.ready.then(() => { stage.stamp = (stage.stamp || 0) + 1; });
// テスト用：雲や雨は天気モデル（weather.js の数値）で動く
window.__game = { state: S, stage, camera: () => stage.cur.camera, entities: stage.labels, get frames() { return stage.frames; }, api: { manual: v => { manual = v; }, tick: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n - 1; i++) { S.quiet = true; tickOnly(dt); } tick(dt); }, get: () => ({ mode: S.mode, view: S.view, t: S.t, w: S.w, step, ti, quiz: qz && { i: qz.i, res: qz.res, done: qz.done } }), setT, setView, menu: mainMenu, watch: startWatch, tryIt: startTry, quizMenu, quiz: startQuiz, choose, intro, close: () => { $('#intro').hidden = true; S.paused = false; }, seen: v => { tl.reset(v); }, plain } };
function tickOnly(dt) { const f = stage.r.render; stage.r.render = () => { }; tick(dt); stage.r.render = f; }
