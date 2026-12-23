import * as THREE from './three.js?v=20261223a';
// 空気の動きを見せる「しっぽのある矢印」。先が三角なので、色が見分けにくくても向きがわかる
const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3();
export class Ribbons {
  constructor(n, pts, { width = .08, head = 2.4, step = 1 / 24, opacity = .9, depthTest = true } = {}) {
    Object.assign(this, { n, pts, width, head, step, opacity });
    this.h = new Float32Array(n * pts * 3); this.acc = 0; this.life = new Float32Array(n); this.col = Array.from({ length: n }, () => new THREE.Color('#fff')); this.fade = new Float32Array(n).fill(1); this.len = new Uint8Array(n);
    const V = pts * 2 + 3, g = this.geo = new THREE.BufferGeometry(); this.V = V;
    this.pos = new Float32Array(n * V * 3); this.c = new Float32Array(n * V * 4); const ix = [];
    for (let i = 0; i < n; i++) { const o = i * V; for (let k = 0; k < pts - 1; k++) { const q = o + k * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } const q = o + pts * 2; ix.push(q, q + 1, q + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, toneMapped: false })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
  reset(i, x, y, z) { for (let k = 0; k < this.pts; k++) { const o = (i * this.pts + k) * 3; this.h[o] = x; this.h[o + 1] = y; this.h[o + 2] = z; } this.len[i] = 1; }
  get(i, out) { const o = i * this.pts * 3; return out.set(this.h[o], this.h[o + 1], this.h[o + 2]); }
  tick(dt) { this.acc += dt; this.shift = this.acc >= this.step; if (this.shift) this.acc %= this.step; }
  move(i, x, y, z) {
    const o = i * this.pts * 3; if (this.shift) { this.h.copyWithin(o + 3, o, o + (this.pts - 1) * 3); if (this.len[i] < this.pts) this.len[i]++; } this.h[o] = x; this.h[o + 1] = y; this.h[o + 2] = z;
  }
  draw(cam) {
    const { n, pts, V, h, pos, c } = this; cam.getWorldPosition(v); const cp = v.clone();
    for (let i = 0; i < n; i++) {
      const o = i * pts * 3, col = this.col[i], f = this.fade[i] * this.opacity;
      for (let k = 0; k < pts; k++) {
        a.fromArray(h, o + k * 3); b.fromArray(h, o + Math.min(pts - 1, k + 1) * 3); if (k === pts - 1) { b.copy(a); a.fromArray(h, o + (k - 1) * 3); d.subVectors(a, b); a.copy(b); } else d.subVectors(a, b);
        v.subVectors(cp, a); s.crossVectors(d, v); const L = s.length(); if (L > 1e-7) s.multiplyScalar(1 / L); else s.set(0, 0, 0);
        const w = this.width * (1 - k / pts) * .5 + this.width * .06, q = (i * V + k * 2) * 3, e = (i * V + k * 2) * 4;
        pos[q] = a.x + s.x * w; pos[q + 1] = a.y + s.y * w; pos[q + 2] = a.z + s.z * w; pos[q + 3] = a.x - s.x * w; pos[q + 4] = a.y - s.y * w; pos[q + 5] = a.z - s.z * w;
        const al = f * Math.pow(1 - k / (pts - 1), 1.2); for (let j = 0; j < 2; j++) { c[e + j * 4] = col.r; c[e + j * 4 + 1] = col.g; c[e + j * 4 + 2] = col.b; c[e + j * 4 + 3] = al; }
        if (k === 0) {
          const D = d.length(), hw = this.width * this.head * .5, hl = this.width * this.head * 1.15, p = (i * V + pts * 2) * 3, z = (i * V + pts * 2) * 4; if (D > 1e-7) d.multiplyScalar(hl / D);
          pos[p] = a.x + s.x * hw; pos[p + 1] = a.y + s.y * hw; pos[p + 2] = a.z + s.z * hw; pos[p + 3] = a.x - s.x * hw; pos[p + 4] = a.y - s.y * hw; pos[p + 5] = a.z - s.z * hw; pos[p + 6] = a.x + d.x; pos[p + 7] = a.y + d.y; pos[p + 8] = a.z + d.z;
          for (let j = 0; j < 3; j++) { c[z + j * 4] = col.r; c[z + j * 4 + 1] = col.g; c[z + j * 4 + 2] = col.b; c[z + j * 4 + 3] = D > 1e-7 ? f : 0; }
        }
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}
