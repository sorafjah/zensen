import { CFG as C } from './cfg.js?v=20261223a';
import { town, clamp } from './weather.js?v=20261223a';
import { R } from './text.js?v=20261223a';
import { wxIcon, frontIcon } from './icons.js?v=20261223a';
// 時間のつまみ＝町の記録グラフ。進めたところまで記録がかかれる
export class Timeline {
  constructor(el, onSet) {
    this.el = el; this.t = 0; this.seen = 0; this.lock = false; this.data = []; for (let i = 0; i <= C.hours * 4; i++) this.data.push(town(i / 4));
    el.innerHTML = `<div class="tl-l"><span>${R('{天気|てんき}')}</span><span>${R('{気温|きおん}')}</span><span>${R('{雨|あめ}')}</span></div><div class="tl-g"><canvas></canvas><div class="tl-w"></div><div class="tl-f"></div><div class="tl-x"></div><div class="tl-k" role="slider" tabindex="0" aria-label="時間" aria-valuemin="0" aria-valuemax="${C.hours}"><b></b><i></i></div></div>`;
    this.g = el.querySelector('.tl-g'); this.cv = el.querySelector('canvas'); this.k = el.querySelector('.tl-k'); this.b = this.k.querySelector('b'); this.w = el.querySelector('.tl-w'); this.f = el.querySelector('.tl-f');
    this.ic = []; for (let h = 0; h <= 48; h += 4) { const s = document.createElement('span'); s.innerHTML = wxIcon(town(h === 36 ? 35.8 : h).wx); s.style.left = h / C.hours * 100 + '%'; this.w.append(s); this.ic.push([h, s]); }
    this.fr = [[C.tWarm, false], [C.tCold, true]].map(([t, cold]) => { const s = document.createElement('span'); s.className = cold ? 'cold' : 'warm'; s.innerHTML = `<em>${frontIcon(cold)}${R(cold ? '{寒冷前線|かんれいぜんせん}' : '{温暖前線|おんだんぜんせん}')}</em>`; s.style.left = t / C.hours * 100 + '%'; this.f.append(s); return [t, s]; });
    el.querySelector('.tl-x').innerHTML = Array.from({ length: 9 }, (_, i) => `<span style="left:${i * 12.5}%">${i * 6}${i === 8 ? '<small>時間</small>' : ''}</span>`).join('');
    const set = e => { const r = this.g.getBoundingClientRect(); onSet(clamp((e.clientX - r.left) / r.width) * C.hours, true); }; let down = false;
    this.g.addEventListener('pointerdown', e => { if (this.lock) return; down = true; this.held = true; this.g.setPointerCapture(e.pointerId); set(e); }); this.g.addEventListener('pointermove', e => down && set(e)); const up = () => { down = false; this.held = false; }; this.g.addEventListener('pointerup', up); this.g.addEventListener('pointercancel', up);
    new ResizeObserver(() => { this.dirty = true; }).observe(this.g);
  }
  reset(seen = 0) { this.seen = seen; this.dirty = true; }
  set(t) { this.seen = Math.max(this.seen, t); if (t !== this.t || this.dirty) { this.t = t; this.dirty = true; } }
  draw() {
    if (!this.dirty) return; this.dirty = false; const W = this.g.clientWidth, H = this.g.clientHeight; if (!W || !H) return; const d = Math.min(2, devicePixelRatio || 1); if (this.cv.width !== Math.round(W * d) || this.cv.height !== Math.round(H * d)) { this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); } const g = this.cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const cs = getComputedStyle(this.el), n = k => parseFloat(cs.getPropertyValue(k)), y1 = n('--r1') * H, y2 = n('--r2') * H, y3 = n('--r3') * H, X = t => t / C.hours * W, sx = X(this.seen);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, y3); g.fillStyle = '#e3ecf3'; g.fillRect(sx, 0, W - sx, y3); g.save(); g.beginPath(); g.rect(sx, 0, W - sx, y3); g.clip(); g.strokeStyle = '#d3e0ea'; g.lineWidth = 3; for (let x = -H; x < W; x += 14) { g.beginPath(); g.moveTo(x, y3); g.lineTo(x + y3, 0); g.stroke(); } g.restore();
    g.strokeStyle = '#cddbe6'; g.lineWidth = 1; for (let h = 0; h <= 48; h += 6) { g.beginPath(); g.moveTo(X(h), 0); g.lineTo(X(h), y3); g.stroke(); } for (const y of [y1, y2]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.save(); g.beginPath(); g.rect(0, 0, sx, H); g.clip(); const D = this.data, Y = T => y2 - 5 - (T - 6) / 16 * (y2 - y1 - 10);
    g.fillStyle = '#2f73d3'; for (const s of D) if (s.rain > .15) { const h = Math.min(1, .3 + s.rain / 34) * (y3 - y2 - 2); g.fillRect(X(s.t) - W / 384 - .3, y3 - h, W / 192 + .6, h); }
    g.strokeStyle = '#d9480f'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); D.forEach((s, i) => g[i ? 'lineTo' : 'moveTo'](X(s.t), Y(s.temp))); g.stroke(); g.restore();
    g.fillStyle = '#d9480f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(X(this.t), Y(town(this.t).temp), 5.5, 0, 7); g.fill(); g.stroke();
    for (const [h, s] of this.ic) s.style.visibility = h <= this.seen + .01 ? 'visible' : 'hidden'; for (const [t, s] of this.fr) s.hidden = this.seen < t || !!this.hideFronts; this.k.style.left = this.t / C.hours * 100 + '%'; const q = String(Math.round(this.t)); if (this.b.textContent !== q) { this.b.textContent = q; this.k.setAttribute('aria-valuenow', q); }
  }
}
