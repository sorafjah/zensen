import * as THREE from './three.js?v=20261223a';
// くり返せるノイズ。R=なめらか, G=もこもこ, B=細かい
export function noiseTexture(N = 256, seed = 7) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const H = new Float32Array(4096).map(() => rnd()), hash = (x, y, o) => H[(x * 73 + y * 179 + o * 911) & 4095];
  const val = (x, y, p, o) => { const xi = Math.floor(x), yi = Math.floor(y), f = x - xi, g = y - yi, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), X = (xi + 1) % p, Y = (yi + 1) % p; const a = hash(xi % p, yi % p, o), b = hash(X, yi % p, o), c = hash(xi % p, Y, o), d = hash(X, Y, o); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const wor = (x, y, p, o) => { const xi = Math.floor(x), yi = Math.floor(y); let m = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = (xi + i + p) % p, Y = (yi + j + p) % p, dx = xi + i + hash(X, Y, o) - x, dy = yi + j + hash(X, Y, o + 31) - y; m = Math.min(m, dx * dx + dy * dy); } return 1 - Math.min(1, Math.sqrt(m)); };
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0, b = 0, c = 0; const u = x / N, v = y / N;
    for (let o = 0, k = .5, p = 4; o < 5; o++, k *= .5, p *= 2) a += k * val(u * p, v * p, p, o);
    for (let o = 0, k = .56, p = 5; o < 3; o++, k *= .48, p *= 2) b += k * wor(u * p, v * p, p, o + 50);
    for (let o = 0, k = .5, p = 16; o < 4; o++, k *= .5, p *= 2) c += k * val(u * p, v * p, p, o + 90);
    const i = (y * N + x) * 4; d[i] = a * 262; d[i + 1] = Math.min(255, b * 270); d[i + 2] = c * 262; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
