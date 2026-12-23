// 音はすべて Web Audio で合成する
let ac = null, out = null, rainG, rainF, windG, windF; export const sfx = { on: true };
export function wake() {
  try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination); loops(); } if (ac.state !== 'running') ac.resume(); } catch (e) { ac = null; }
}
const nbuf = len => { const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; };
function loops() { const b = nbuf(3), mk = (type, f, q) => { const s = ac.createBufferSource(), x = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.loop = true; x.type = type; x.frequency.value = f; x.Q.value = q; g.gain.value = 0; s.connect(x).connect(g).connect(out); s.start(); return [g, x]; }; [rainG, rainF] = mk('highpass', 1800, .3); [windG, windF] = mk('bandpass', 320, .9); }
export function ambient(rain, force, on) { // 町にいるときだけ、雨と風の音
  if (!ac || !rainG) return; const t = ac.currentTime, k = on && sfx.on ? 1 : 0, heavy = rain > 6; rainG.gain.setTargetAtTime(k * (rain < .25 ? 0 : heavy ? .3 : .07), t, .35); rainF.frequency.setTargetAtTime(heavy ? 900 : 2400, t, .4); windG.gain.setTargetAtTime(k * Math.max(0, force - 1) * .035, t, .5); windF.frequency.setTargetAtTime(240 + force * 45 + Math.sin(t * .9) * 40, t, .4);
}
function tone(f, t, len, vol, type = 'sine', f2) { const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + len); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + .008); g.gain.exponentialRampToValueAtTime(.0001, s + len); o.connect(g).connect(out); o.start(s); o.stop(s + len + .02); }
const S = {
  tap: () => tone(640, 0, .08, .18, 'triangle'), view: () => tone(480, 0, .14, .16, 'triangle', 720), good: () => [659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .08, .4, .18, 'triangle')), hmm: () => { tone(440, 0, .2, .16); tone(392, .16, .3, .16); }, end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .12, .45, .18, 'triangle')),
  thunder: () => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), w = ac.currentTime + .5; s.buffer = nbuf(2.4); f.type = 'lowpass'; f.frequency.setValueAtTime(260, w); f.frequency.exponentialRampToValueAtTime(60, w + 2.2); g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(.5, w + .12); g.gain.exponentialRampToValueAtTime(.001, w + 2.3); s.connect(f).connect(g).connect(out); s.start(w); },
};
export function play(k) { if (!sfx.on || !ac || ac.state !== 'running') return; try { S[k](); } catch (e) { /* 音が出なくても続ける */ } }
