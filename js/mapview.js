import * as THREE from './three.js?v=20261223a';
import { Ribbons } from './ribbons.js?v=20261223a';
import { mergeGeo, M, rng, soft } from './stage.js?v=20261223a';
import { COAST } from './coast.js?v=20261223a';
import { CFG as C } from './cfg.js?v=20261223a';
import { lowX, highs, pressure, wind, warmDx, coldDx, WARM_LEN, COLD_LEN, lerp, clamp, ss } from './weather.js?v=20261223a';
const K = 100, LY = C.lowY / K, tv = new THREE.Vector3(), HT = 6;   // 1=100km。東=x, 北=-z。高さは大きく見せている
const CLOUD = `
uniform sampler2D tex; uniform float uLx,uT,uO; varying vec2 vP;
float band(float a,float b,float c,float d,float v){return smoothstep(a,b,v)*(1.-smoothstep(c,d,v));}
void main(){ float x=(vP.x-uLx)*100., dy=${C.lowY.toFixed(1)}-vP.y*100.; vec2 q=vec2(x,dy)*.0016; float n=texture2D(tex,q*.8+uT*.0008).r, g=texture2D(tex,q*2.1+uT*.0012).g; float ang=n*90.-45.;
  float d=max(dy,0.); float w=350.*pow(d/300.,.62), c=-300.*pow(d/300.,1.45);
  float a=x-w, b=c-x; float up=smoothstep(0.,-120.,dy); float r=length(vec2(x*.8,dy)); float north=1.-smoothstep(230.,430.,r+ang); float endW=1.-smoothstep(420.,760.,d+ang), endC=1.-smoothstep(640.,860.,d+ang);
  float nearN=1.-smoothstep(260.,620.,-dy+ang);
  float ns=max(band(-40.,20.,280.,390.,a+ang)*endW*nearN, north*up);
  float as=max(band(220.,330.,550.,680.,a+ang)*endW*nearN, (1.-smoothstep(400.,620.,r+ang))*up*.8);
  float ci=band(470.,620.,840.,985.,a+ang)*endW*nearN*(.45+.55*smoothstep(.35,.6,texture2D(tex,vec2(q.x*2.2+q.y*2.2,q.y*.7-q.x*.7)).r));
  float cb=band(-55.,-5.,80.,125.,b+ang*.35)*endC*smoothstep(0.,90.,d);
  float cu=(band(20.,80.,420.,560.,-a)*step(b,0.)*.5*step(0.,dy)+band(150.,220.,420.,650.,b)*.4*endC)*smoothstep(.55,.72,g)*smoothstep(0.,160.,d);
  float k=max(max(max(ns*.96,as*.72),max(ci*.42,cb)),cu); k*=.82+.3*g; vec3 col=mix(vec3(1.),vec3(.80,.84,.89),ns*(.35+.6*(1.-g))); col=mix(col,vec3(.70,.75,.83),cb*(1.-g)*1.1);
  // 雨の範囲は青いななめ線
  float rw=max(band(-12.,10.,280.,306.,a)*(1.-smoothstep(400.,440.,d))*step(0.,dy), step(dy,min(0.,x*.55))*(1.-smoothstep(275.,300.,r))), rc=band(-6.,2.,68.,80.,b)*(1.-smoothstep(690.,740.,d))*smoothstep(10.,60.,d); float R=clamp(max(rw,rc),0.,1.);
  float s=abs(fract((vP.x+vP.y)*1.55)-.5)*2.; float aa=fwidth((vP.x+vP.y)*1.55)*2.; float h=smoothstep(.62-aa,.62+aa,s)*R; k=min(k,1.)*uO; col=mix(col,vec3(.13,.40,.75),h*.85); k=max(k,h*uO);
  gl_FragColor=vec4(col,k); }`;
export function frontGeo(cold, sym = true) { // 前線の記号つきの帯（中心=原点）
  const P = [], n = 60, len = cold ? COLD_LEN : WARM_LEN, f = cold ? coldDx : warmDx; for (let i = 0; i <= n; i++) { const dy = len * Math.pow(i / n, 1.3); P.push(new THREE.Vector2(f(dy) / K, -dy / K)); }
  let L = 0; const S = [0]; for (let i = 1; i < P.length; i++) S.push(L += P[i].distanceTo(P[i - 1])); const at = s => { let i = 1; while (i < P.length - 1 && S[i] < s) i++; const k = (s - S[i - 1]) / (S[i] - S[i - 1]); return P[i - 1].clone().lerp(P[i], k); };
  const pos = [], tri = (a, b, c) => { for (const q of [a, b, c]) pos.push(q.x, 0, -q.y); }, w = .1, nm = s => { const a = at(Math.max(0, s - .06)), b = at(Math.min(L, s + .06)), t = b.sub(a).normalize(); return new THREE.Vector2(-t.y, t.x); }; // 進む側（東）を向く法線
  let pa, pb; for (let i = 0; i <= 90; i++) { const s = L * i / 90, p = at(s), m = nm(s), a = p.clone().addScaledVector(m, w), b = p.clone().addScaledVector(m, -w); if (i) { tri(pa, pb, a); tri(pb, b, a); } pa = a; pb = b; }
  if (sym) { const step = cold ? .92 : .98, r = .34; for (let s = .62; s < L - .3; s += step) { const p = at(s), a = at(s - r), b = at(s + r), m = nm(s); if (cold) tri(a, p.clone().addScaledVector(m, .62), b); else { const c = a.clone().add(b).multiplyScalar(.5), t = b.clone().sub(a).normalize(); let q = null; for (let i = 0; i <= 18; i++) { const g = i / 18 * Math.PI, e = c.clone().addScaledVector(t, -Math.cos(g) * r * 1.05).addScaledVector(m, Math.sin(g) * r * 1.2); if (q) tri(c, q, e); q = e; } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); return g;
}
const RED = '#e0362c', BLUE = '#1f5fd0';
export class MapView {
  constructor(tex, stage) {
    this.stage = stage; const S = this.scene = new THREE.Scene(); S.background = new THREE.Color('#cbe4f2'); S.fog = new THREE.Fog('#cbe4f2', 45, 95); this.camera = new THREE.PerspectiveCamera(32, 1, .5, 300); this.uz = 0; this.goalU = 0; this.focus = 'low'; this.yaw = 0; this.dp = 0; this.zm = 1; this.time = 0; this.c = new THREE.Vector3();
    S.add(new THREE.HemisphereLight('#ffffff', '#8fb1c4', 1.9)); const d = new THREE.DirectionalLight('#fff3dd', 1.9); d.position.set(-8, 16, 8); S.add(d);
    // 海・緯線経線
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); const gr = g.createRadialGradient(256, 256, 40, 256, 256, 256); gr.addColorStop(0, '#8cc6e6'); gr.addColorStop(1, '#a9d2ea'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ct })); sea.position.y = -.12; S.add(sea);
    const gl = []; for (let lon = 110; lon <= 165; lon += 10) { const x = (lon - 136.3) * .9005; gl.push(x, 0, -24, x, 0, 20); } for (let lat = 20; lat <= 55; lat += 10) { const z = -(lat - 35.2) * 1.113; gl.push(-27, 0, z, 30, 0, z); } const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3)); S.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .4 })));
    const land = COAST.map(r => [new THREE.ExtrudeGeometry(new THREE.Shape(r.map(p => new THREE.Vector2(...p))), { depth: .14, bevelEnabled: false }).rotateX(-Math.PI / 2), '#cfe0ac', M(0, -.1, 0)]); S.add(new THREE.Mesh(mergeGeo(land), new THREE.MeshLambertMaterial({ vertexColors: true })));
    const cl = []; for (const r of COAST) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (Math.abs(p[0] - q[0]) > 3 || Math.abs(p[1] - q[1]) > 3) return; cl.push(p[0], .05, -p[1], q[0], .05, -q[1]); }); const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cl, 3)); S.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: '#6f8a57' })));
    // 雲と雨
    this.cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tex: { value: tex }, uLx: { value: 0 }, uT: { value: 0 }, uO: { value: .9 } }, vertexShader: 'varying vec2 vP; void main(){ vP=vec2(position.x,-position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: CLOUD }); const cp = new THREE.Mesh(new THREE.PlaneGeometry(56, 44).rotateX(-Math.PI / 2), this.cm); cp.position.y = .08; cp.renderOrder = 1; S.add(cp); this.cloudPlane = cp;
    // 等圧線
    this.MAX = 9000; this.ig = new THREE.BufferGeometry(); this.ip = new Float32Array(this.MAX * 18); this.ig.setAttribute('position', new THREE.BufferAttribute(this.ip, 3).setUsage(THREE.DynamicDrawUsage)); this.iso = new THREE.Mesh(this.ig, new THREE.MeshBasicMaterial({ color: '#26415f', transparent: true, opacity: .82, depthWrite: false, side: THREE.DoubleSide })); this.iso.frustumCulled = false; this.iso.renderOrder = 2; S.add(this.iso);
    this.plabs = [0, 1, 2, 3].map(() => stage.label('map', '', 'hpa')); this.plabs.forEach(l => l.free = true);
    // 前線
    this.fg = new THREE.Group(); const fm = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, depthWrite: false, transparent: true }); const wf = new THREE.Mesh(frontGeo(false), fm(RED)), cf = new THREE.Mesh(frontGeo(true), fm(BLUE)); wf.renderOrder = cf.renderOrder = 4; this.fg.add(wf, cf); this.fg.position.set(0, .16, -LY); S.add(this.fg);
    this.lw = stage.label('map', '{温暖前線|おんだんぜんせん}', 'warm'); this.lc = stage.label('map', '{寒冷前線|かんれいぜんせん}', 'cold');
    this.low = stage.label('map', '{低|てい}', 'big low'); this.hi = [0, 1].map(() => stage.label('map', '{高|こう}', 'big high'));
    // 進む向き
    const ar = new THREE.Shape([[0, -.16], [2, -.16], [2, -.46], [2.8, 0], [2, .46], [2, .16], [0, .16]].map(p => new THREE.Vector2(...p))); this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(ar).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })); this.arrow.renderOrder = 5; S.add(this.arrow); this.larrow = stage.label('map', '{西|にし}から{東|ひがし}へ', 'plain');
    // 町
    const pin = new THREE.Mesh(mergeGeo([[new THREE.ConeGeometry(.22, .75, 20).rotateX(Math.PI), '#f2a900', M(0, .5, 0)], [new THREE.SphereGeometry(.27, 20, 14), '#f2a900', M(0, .92, 0)], [new THREE.SphereGeometry(.12, 12, 8), '#ffffff', M(0, 1.04, .2)]]), new THREE.MeshLambertMaterial({ vertexColors: true })); pin.renderOrder = 6; S.add(pin); this.pin = pin; pin.scale.setScalar(1.35); this.ltown = stage.label('map', '{町|まち}', 'town', [0, .3, .65]);
    // 断面の位置
    const dl = []; for (let x = -13; x < 13; x += .55) dl.push([new THREE.BoxGeometry(.32, .02, .07), '#c2410c', M(x, .2, 0)]); this.sec = new THREE.Mesh(mergeGeo(dl), new THREE.MeshBasicMaterial({ vertexColors: true })); this.sec.visible = false; S.add(this.sec); this.lsec = stage.label('map', 'ここを{切|き}ると{断面|だんめん}', 'sec', [7.5, .2, .55]);
    // 空気の粒
    const N = this.N = 380; this.rib = new Ribbons(N, 18, { width: .17, head: 2.3, step: 1 / 22, opacity: .95 }); S.add(this.rib.mesh);
    // うず用の雲（低気圧の上）
    const r = rng(3), g0 = soft(new THREE.IcosahedronGeometry(1, 3), .45), pm = new THREE.MeshLambertMaterial({ color: '#dfe5ec' }), n = 210; this.puff = new THREE.InstancedMesh(g0, pm, n); for (let i = 0; i < n; i++) { const arm = i % 2 * Math.PI, k = i / n, a = arm - k * 4.2 + (r() - .5) * .7, R0 = 1.1 + k * 3.6 + (r() - .5) * .8, s = (.42 + r() * .42) * (1.15 - k * .5); this.puff.setMatrixAt(i, M(Math.cos(a) * R0, HT * .97 + r() * .7 - k * .5, -Math.sin(a) * R0, 0, 0, 0, [s * 1.3, s * .7, s * 1.3])); } S.add(this.puff);
    // うず用の札と大きな矢印
    const mkA = (dir, c) => { const G = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 2.6, 20), new THREE.MeshLambertMaterial({ color: c })), b = new THREE.Mesh(new THREE.ConeGeometry(.85, 1.3, 24), a.material); b.position.y = 1.9; G.add(a, b); if (dir < 0) G.rotation.x = Math.PI; S.add(G); return G; }; this.upA = mkA(1, '#ff8a2a'); this.dnA = mkA(-1, '#3d7be0');
    const L = (h, c) => stage.label('uzu', h, c); this.uL = { low: L('{低気圧|ていきあつ}', 'big2 low'), up: L('{上昇気流|じょうしょうきりゅう}', 'up'), ccw: L('{反時計回|はんとけいまわ}りに ふきこむ', 'plain'), cl: L('{雲|くも}ができる', 'plain') }; this.uH = { high: L('{高気圧|こうきあつ}', 'big2 high'), dn: L('{下降気流|かこうきりゅう}', 'dn'), cw: L('{時計回|とけいまわ}りに ふきだす', 'plain'), cl: L('{雲|くも}ができにくい', 'plain') }; this.utown = stage.label('uzu', '{町|まち}', 'town', [0, .3, .65]);
    this.lastT = -1; this.mode = 'map';
  }
  setMode(m) { this.mode = m; this.goalU = m === 'uzu' ? 1 : 0; this.uz = this.goalU; this.yaw = 0; this.dp = 0; this.zm = 1; this.rib.life.fill(0); this.snap = true; this.lastT = -1; }
  setFocus(f) { if (this.focus !== f) { this.focus = f; this.rib.life.fill(0); this.yaw = 0; } }
  drag(dx, dy) { this.yaw = clamp(this.yaw - dx * .005, this.mode === 'uzu' ? -9 : -.5, this.mode === 'uzu' ? 9 : .5); this.dp = clamp(this.dp + dy * .004, this.mode === 'uzu' ? -.35 : -.5, this.mode === 'uzu' ? .75 : .25); this.touched = true; }
  zoom(f) { this.zm = clamp(this.zm * f, .55, 1.5); }
  hpos(t) { const h = highs(t); return this.focus === 'high' ? h.reduce((a, b) => Math.abs(a.x + (a === h[0] ? 0 : 0)) <= Math.abs(b.x) ? a : b) : h[0]; }
  isobars(t) {
    const x0 = -26, x1 = 28, y0 = -20, y1 = 23, s = .75, nx = Math.round((x1 - x0) / s), ny = Math.round((y1 - y0) / s), P = this.P ??= new Float32Array((nx + 1) * (ny + 1)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P[j * (nx + 1) + i] = pressure((x0 + i * s) * K, (y0 + j * s) * K, t);
    let n = 0; const o = this.ip, seg = (ax, ay, bx, by, w) => { if (n >= this.MAX) return; const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy); if (L < 1e-5) return; const ex = dx / L * w * .5, ey = dy / L * w * .5; ax -= ex; ay -= ey; bx += ex; by += ey; const px = -dy / L * w, py = dx / L * w, q = n * 18; [ax + px, ay + py, ax - px, ay - py, bx + px, by + py, bx + px, by + py, ax - px, ay - py, bx - px, by - py].forEach((v, i) => { const k = i >> 1; if (i % 2) o[q + k * 3 + 2] = -v; else { o[q + k * 3] = v; o[q + k * 3 + 1] = .13; } }); n++; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = P[j * (nx + 1) + i], b = P[j * (nx + 1) + i + 1], c = P[(j + 1) * (nx + 1) + i + 1], d = P[(j + 1) * (nx + 1) + i], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d), X = x0 + i * s, Y = y0 + j * s;
      for (let l = Math.ceil(lo / 4) * 4; l < hi; l += 4) { const e = []; const f = (p, q) => (l - p) / (q - p); if ((a < l) !== (b < l)) e.push([X + f(a, b) * s, Y]); if ((b < l) !== (c < l)) e.push([X + s, Y + f(b, c) * s]); if ((d < l) !== (c < l)) e.push([X + f(d, c) * s, Y + s]); if ((a < l) !== (d < l)) e.push([X, Y + f(a, d) * s]); const w = l % 20 === 0 ? .062 : .026; if (e.length === 2) seg(...e[0], ...e[1], w); else if (e.length === 4) { seg(...e[0], ...e[1], w); seg(...e[2], ...e[3], w); } }
    }
    this.ig.setDrawRange(0, n * 6); this.ig.attributes.position.needsUpdate = true;
    const lx = lowX(t), put = (l, val, x, y, on = true) => { l.on = on && this.mode === 'map'; this.stage.set(l, String(val)); l.p.set(x / K, .15, -y / K); };
    const find = (v, x, ya, yb) => { for (let y = ya; Math.abs(y - yb) > 9; y += Math.sign(yb - ya) * 8) if ((pressure(x, y, t) - v) * (pressure(x, y + Math.sign(yb - ya) * 8, t) - v) <= 0) return y; return null; };
    [[1000, lx, 320, 1500], [1008, lx, 320, 1700], [1020, highs(t)[0].x, 40, 1200], [1020, highs(t)[1].x, 40, 1200]].forEach(([v, x, a, b], i) => { const y = find(v, x, a, b); put(this.plabs[i], v, x, y ?? 0, y !== null); });
  }
  enter() { this.snap = true; }
  spawn(i, t) {
    const rb = this.rib, uz = this.mode === 'uzu', lx = lowX(t) / K; let x, z, y = .25, kind = 0; const q = Math.random(), a = Math.random() * 6.283;
    if (!uz) { x = this.c.x + (Math.random() - .5) * 30; z = -2 + (Math.random() - .5) * 20; }
    else if (this.focus === 'low') { const R0 = 2.5 + Math.sqrt(q) * 7.5; x = lx + Math.cos(a) * R0; z = -LY + Math.sin(a) * R0; }
    else { const h = this.hpos(t), top = i % 5 > 2, R0 = top ? Math.sqrt(q) * 3 : 1 + q * 6; x = h.x / K + Math.cos(a) * R0; z = -h.y / K + Math.sin(a) * R0; if (top) y = HT * (.55 + Math.random() * .5); }
    rb.reset(i, x, y, z); this.L ??= []; this.L[i] = uz ? (this.focus === 'high' ? 7 : 4.5) + Math.random() * 3 : 2.4 + Math.random() * 2; rb.life[i] = this.first ? Math.random() * this.L[i] : this.L[i];
  }
  particles(dt, t) {
    const rb = this.rib, uz = this.mode === 'uzu', lx = lowX(t) / K, h = this.hpos(t), hx = h.x / K, hz = -h.y / K; rb.tick(dt); this.first = !this.warmed; this.warmed = true;
    const N = uz ? (this.focus === 'high' ? 250 : 330) : (this.windOn ? 260 : 0); rb.geo.setDrawRange(0, N * ((rb.pts - 1) * 6 + 3)); if (!N) return; rb.width = uz ? .17 : .13;
    for (let i = 0; i < N; i++) {
      rb.life[i] -= dt; if (rb.life[i] <= 0) this.spawn(i, t); rb.get(i, tv); let vx = 0, vy = 0, vz = 0, out = false; const y01 = clamp((tv.y - .25) / HT);
      const w = wind(tv.x * K, -tv.z * K, t), g = (uz ? .42 : .3) * (1 - ss(.05, .35, y01)); const sp = Math.hypot(w.u, w.v), sc = (sp > 9 ? 9 / sp : 1) * (uz && this.focus === 'high' ? 1.9 : 1); vx = w.u * g * sc; vz = -w.v * g * sc;
      if (uz) {
        const lo = this.focus === 'low', cx = lo ? lx : hx, cz = lo ? -LY : hz, rx = tv.x - cx, rz = tv.z - cz, r = Math.hypot(rx, rz) + 1e-4, sg = lo ? 1 : -1; // 上から見た反時計回り（北=-z）: 接線=(rz,-rx)
        const col = lo ? 1 - ss(1.5, 2.7, r) : 1 - ss(3.2, 5.2, r), up = ss(.03, .3, y01), sw = (lo ? 2.6 : 1.5) * Math.min(1, r / 1.2);
        if (lo) { vy = 2.1 * col * (1 - ss(.86, 1, y01)); const rad = y01 < .7 ? -.25 : 1.9 * ss(.7, 1, y01); vx += up * (rz / r * sg * sw + rx / r * rad); vz += up * (-rx / r * sg * sw + rz / r * rad); if (y01 > .7 && r > 4.6) rb.life[i] = Math.min(rb.life[i], .5); }
        else { vy = y01 > .002 ? -1.7 * Math.max(col, .5) : 0; const rad = y01 > .5 ? -.3 * Math.min(1, r / 2) : .1; vx += up * (rz / r * sg * sw + rx / r * rad); vz += up * (-rx / r * sg * sw + rz / r * rad); }
        const c = rb.col[i]; if (y01 < .06) c.set('#ffffff'); else c.set(lo ? '#ff9a3c' : '#2f6fe0');
      } else rb.col[i].set('#143a63');
      if (Math.abs(tv.x - this.c.x) > 26) rb.life[i] = 0; if (uz && y01 < .05) { const dy = LY + tv.z; if (dy > .9 && Math.abs(tv.x - lx - coldDx(dy * K) / K) < .3) rb.life[i] = Math.min(rb.life[i], .35); } rb.move(i, tv.x + vx * dt, Math.max(.25, tv.y + vy * dt), tv.z + vz * dt); const a = rb.life[i] / this.L[i]; rb.fade[i] = Math.min(1, (1 - a) * 6, a * 5);
    } rb.draw(this.camera);
  }
  update(dt, S) {
    const t = S.t, uz = this.mode === 'uzu', lx = lowX(t) / K; this.time += dt; const h = this.hpos(t), hx = h.x / K, hz = -h.y / K, high = uz && this.focus === 'high';
    if (Math.abs(t - this.lastT) > .02) { this.isobars(t); this.lastT = t; }
    const U = this.cm.uniforms; U.uLx.value = lx; U.uT.value = this.time; U.uO.value = uz ? .55 : S.cloudOff ? 0 : .92; this.cloudPlane.visible = !S.cloudOff || uz; this.fg.position.x = lx; this.iso.material.opacity = uz ? .3 : .85;
    this.low.p.set(lx - .2, .3, -LY + .75); this.low.on = true; highs(t).forEach((q, i) => this.hi[i].p.set(q.x / K, .3, -q.y / K)); this.lw.p.set(lx + 6.4, .2, -LY + 4.9); this.lc.p.set(lx - 7.2, .2, -LY + 5.6); this.lw.on = this.lc.on = !S.hideNames; this.arrow.position.set(lx + 1.1, .2, -LY - 3.5); this.larrow.p.set(lx + 2.4, .2, -LY - 4.4); this.arrow.visible = !uz && !S.hideNames; this.larrow.on = this.arrow.visible;
    this.sec.visible = !uz && !!S.showSection; this.lsec.on = this.sec.visible;
    this.puff.visible = uz; this.puff.position.set(lx, 0, -LY); this.puff.rotation.y = this.time * .16; 
    this.upA.visible = uz && !high; this.dnA.visible = high; const bob = (this.time * .5) % 1; this.upA.position.set(lx, 1.7 + bob * .9, -LY); this.dnA.position.set(hx, 3.4 - bob * .9, hz);
    const l = this.uL, H = this.uH, on = !S.hideNames; for (const k in l) l[k].on = !high && on; for (const k in H) H[k].on = high && on; l.low.on = !high; H.high.on = high; if (S.hideNames) { l.low.on = H.high.on = false; } l.low.p.set(lx, .3, -LY + 1.3); l.up.p.set(lx + 2.9, 3.4, -LY); l.cl.p.set(lx + 1, HT + .9, -LY); l.ccw.p.set(lx - 4.6, .2, -LY + 3.9); H.high.p.set(hx, .3, hz + 1.3); H.dn.p.set(hx + 2.9, 4.6, hz); H.cl.p.set(hx, HT + .9, hz); H.cw.p.set(hx - 4.6, .2, hz + 3.9);
    // カメラ
    const a = this.camera.aspect, W = uz ? 19 : 27, H0 = uz ? 14 : 17, fov = this.camera.fov * Math.PI / 360, dist = Math.max(H0 / 2 / Math.tan(fov), W / 2 / Math.tan(fov) / a) * this.zm; const gx = uz ? (high ? hx : lx) : clamp(lx * .42, -5.5, 5), gz = uz ? (high ? hz : -LY) : -1.3, gy = uz ? 2.7 : 0;
    const k = this.snap ? 1 : 1 - Math.exp(-dt * 5); this.snap = false; this.c.x = lerp(this.c.x, gx, k); this.c.y = lerp(this.c.y, gy, k); this.c.z = lerp(this.c.z, gz, k); const p = clamp((uz ? (high ? .5 : .44) : 1.24) + this.dp, .15, 1.5); this.camera.position.set(this.c.x + Math.sin(this.yaw) * Math.cos(p) * dist, this.c.y + Math.sin(p) * dist, this.c.z + Math.cos(this.yaw) * Math.cos(p) * dist); this.camera.lookAt(this.c); this.scene.fog.near = dist * (uz ? .98 : 1.25); this.scene.fog.far = dist * (uz ? 1.55 : 2.6); this.camera.updateMatrixWorld();
    this.particles(dt, t);
  }
}
