import * as THREE from './three.js?v=20261223a';
import { CFG } from './cfg.js?v=20261223a';
import { R } from './text.js?v=20261223a';
const v = new THREE.Vector3();
// 3Dの描画・指の操作・3Dの中の文字札をまとめる
export class Stage {
  constructor(el) {
    this.el = el; const r = this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.localClippingEnabled = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
    el.prepend(r.domElement); this.lab = document.createElement('div'); this.lab.className = 'labs'; r.domElement.after(this.lab);
    this.veil = document.createElement('div'); this.veil.className = 'veil'; this.lab.after(this.veil);
    this.views = {}; this.cur = null; this.labels = []; this.frames = 0; this.showLabels = true;
    new ResizeObserver(() => this.resize()).observe(el); this.input();
  }
  add(name, view) { this.views[name] = view; view.name = name; return view; }
  label(view, html, cls = '', p = [0, 0, 0]) { const e = document.createElement('div'); e.className = 'lab ' + cls; e.innerHTML = R(html); e.hidden = true; this.lab.append(e); const l = { e, view, p: new THREE.Vector3(...p), on: true, html }; this.labels.push(l); return l; }
  set(l, html) { if (l.html !== html) { l.html = html; l.e.innerHTML = R(html); } }
  show(name, fade = true) { if (this.cur?.name === name) return; const go = () => { this.cur?.leave?.(); this.cur = this.views[name]; this.cur.enter?.(); this.resize(); this.veil.classList.remove('on'); }; if (!this.cur || !fade || document.hidden) return go(); this.next = name; this.veil.classList.add('on'); clearTimeout(this.vt); this.vt = setTimeout(go, 200); }
  resize() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.w = w; this.h = h; const dpr = Math.min(CFG.maxDpr, devicePixelRatio || 1); this.r.setPixelRatio(this.dpr || dpr); this.r.setSize(w, h); for (const k in this.views) { const c = this.views[k].camera; c.aspect = w / h; this.views[k].fit?.(w, h); c.updateProjectionMatrix(); } if (this.cur && this.frames) this.r.render(this.cur.scene, this.cur.camera); }
  input() {
    const el = this.r.domElement, P = new Map(); let pd = 0;
    el.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch (_) { } pd = 0; this.onTouch?.(); });
    el.addEventListener('pointermove', e => { const q = P.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY; if (P.size === 1) this.cur?.drag?.(dx, dy); else if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) this.cur?.zoom?.(pd / d); pd = d; } });
    const up = e => { P.delete(e.pointerId); pd = 0; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); this.cur?.zoom?.(Math.exp(e.deltaY * .001)); }, { passive: false });
  }
  frame(dt, S) {
    const c = this.cur; if (!c) return; c.update(dt, S); this.r.render(c.scene, c.camera); this.frames++;
    const placed = [];
    for (const l of this.labels) {
      let on = this.showLabels && l.on && l.view === c.name; if (on) { v.copy(l.p).project(c.camera); on = v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.05; }
      if (l.e.hidden === on) l.e.hidden = !on; if (!on) continue;
      if (!l.w || l.stamp !== this.stamp + l.html) { l.w = l.e.offsetWidth; l.hh = l.e.offsetHeight; l.stamp = this.stamp + l.html; }
      let x = (v.x * .5 + .5) * this.w, y = (-v.y * .5 + .5) * this.h; if (l.free && (x < l.w / 2 || x > this.w - l.w / 2 || y < l.hh / 2 + (this.topPad || 4))) { l.e.hidden = true; continue; } x = Math.min(this.w - l.w / 2 - 4, Math.max(l.w / 2 + 4, x)); y = Math.min(this.h - l.hh / 2 - 4, Math.max(l.hh / 2 + (this.topPad || 4), y));
      // 札どうしが重なったら、下へずらす
      for (let k = 0; k < 6; k++) { const hit = placed.find(p => Math.abs(p[0] - x) < (p[2] + l.w) / 2 + 2 && Math.abs(p[1] - y) < (p[3] + l.hh) / 2 + 1); if (!hit) break; y = hit[1] + (hit[3] + l.hh) / 2 + 2; }
      placed.push([x, y, l.w, l.hh]); l.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    }
  }
}
export const mergeGeo = list => { // 色つきの部品をひとつのメッシュにまとめる
  let n = 0; const gs = list.map(([g, c, m]) => { g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); n += g.attributes.position.count; return [g, new THREE.Color(c)]; });
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), k = new Float32Array(n * 3); let o = 0;
  for (const [g, c] of gs) { p.set(g.attributes.position.array, o * 3); q.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.attributes.position.count; i++) { k[(o + i) * 3] = c.r; k[(o + i) * 3 + 1] = c.g; k[(o + i) * 3 + 2] = c.b; } o += g.attributes.position.count; }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.BufferAttribute(q, 3)); G.setAttribute('color', new THREE.BufferAttribute(k, 3)); return G;
};
const E = new THREE.Euler(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
export const M = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : ONE.clone().multiplyScalar(s));
export const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// 雲用：影のつきかたをやわらかくする
export const soft = (g, k) => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const x = n.getX(i) * (1 - k), y = n.getY(i) * (1 - k) + k, z = n.getZ(i) * (1 - k), L = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / L, y / L, z / L); } return g; };
