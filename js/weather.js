// 天気のモデル。計算だけ（node でも動く）。x=東(km), y=北(km), 町は(0,0)。t=はじめからの時間
import { CFG as C } from './cfg.js?v=20261223a';
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const lerp = (a, b, k) => a + (b - a) * k;
const band = (a, b, c, d, v) => ss(a, b, v) * (1 - ss(c, d, v));

// 前線の形：低気圧の中心から南へ dy(km) のところでの、中心からの東西のずれ
export const WARM_OFF = 350, COLD_OFF = -300;
export const warmDx = dy => WARM_OFF * Math.pow(Math.max(0, dy) / C.lowY, .62);
export const coldDx = dy => COLD_OFF * Math.pow(Math.max(0, dy) / C.lowY, 1.45);
export const WARM_LEN = 430, COLD_LEN = 760;
export const lowX = t => C.speed * (t - C.tWarm) - WARM_OFF;   // 温暖前線は tWarm に町を通る
export const warmX = t => lowX(t) + WARM_OFF, coldX = t => lowX(t) + COLD_OFF;
export const highs = t => [{ x: lowX(t) + C.highAhead, y: C.highY }, { x: lowX(t) - C.highBehind, y: C.highY }];

export const T = { core: 15, rc: 170, k: 1.6, q: 1.7, L: 600, A: 5, Lw: 330 };   // 前線の気圧の谷（風向が 南東→南西→北西 と変わるように数値で決めた）
export function pressure(x, y, t) {
  const lx = lowX(t), dx = x - lx, dy = C.lowY - y;
  let p = 1012;
  for (const h of highs(t)) p += C.dHigh * Math.exp(-((x - h.x) ** 2 + (y - h.y) ** 2) / (2 * C.rHigh ** 2)) + 3 * Math.exp(-((x - h.x) ** 2 + (y - h.y) ** 2) / (2 * 260 ** 2));
  p -= C.dLow * Math.exp(-(dx * dx + dy * dy) / (2 * C.rLow ** 2)) + T.core * Math.exp(-(dx * dx + dy * dy) / (2 * T.rc ** 2));
  // 前線にそった気圧の谷（ここで等圧線が折れ、風向が急に変わる）
  const tp = ss(20, 240, dy) * (1 - ss(520, 1000, dy));
  if (tp > 0) {
    const a = dx - warmDx(dy), c = dx - coldDx(dy), w = warmDx(dy) - coldDx(dy);
    const s = a > 0 ? Math.exp(-a / T.Lw) : c > 0 ? 1 + T.k * Math.pow(-a / w, T.q) : (1 + T.k) * Math.exp(c / T.L);
    p -= T.A * tp * s;
  }
  return p;
}
// 風：低い気圧を左に見てふき、気圧の低いほうへ inflow 度だけかたむく（北半球）
const ca = Math.cos(C.inflow * Math.PI / 180), sa = Math.sin(C.inflow * Math.PI / 180);
export function wind(x, y, t, e = 12) {
  const gx = (pressure(x + e, y, t) - pressure(x - e, y, t)) / (2 * e), gy = (pressure(x, y + e, t) - pressure(x, y - e, t)) / (2 * e);
  // 気圧の低いほう(-g)を左に → 進む向き = -g を右へ90度。そこから左へ inflow 度
  const wx = -gy, wy = gx, k = 170;
  let u = k * (wx * ca - wy * sa), v = k * (wx * sa + wy * ca);
  // 中心のすぐ近くは、前線の谷でうずがゆがまないように、きれいなうずへなめらかにつなぐ（低=反時計回り吹き込み、高=時計回り吹き出し）
  const mix = (cx, cy, sg, R, sp) => {
    const rx = x - cx, ry = y - cy, r = Math.hypot(rx, ry), m = 1 - ss(R * .55, R, r); if (m <= 0) return;
    const q = sp * Math.min(1, r / (R * .5)) / (r + 1e-6), tu = sg * (-ry * ca - rx * sa) * q, tv = sg * (rx * ca - ry * sa) * q;
    u = lerp(u, tu, m); v = lerp(v, tv, m);
  };
  mix(lowX(t), C.lowY, 1, 270, 9); for (const h of highs(t)) mix(h.x, h.y, -1, 330, 3);
  return { u, v };
}
export const DIR8 = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
export const fromDeg = (u, v) => (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360;   // 風がふいてくる方位（北=0、時計回り）

// 雲：東西の位置 x での量(0〜1)。a=温暖前線の前(東)へ何km、b=寒冷前線の後ろ(西)へ何km
export function clouds(x, t) {
  const a = x - warmX(t), b = coldX(t) - x;
  return {
    ci: band(480, 640, 850, 980, a),          // 巻雲
    as: band(230, 340, 560, 680, a),          // 高層雲
    ns: band(-45, 25, 290, 390, a),           // 乱層雲
    cu: .55 * band(10, 60, 560, 640, -a) + .4 * band(120, 200, 330, 480, b),  // ふつうの積雲（晴れ間あり）
    cb: band(-85, -45, 80, 125, b),            // 積乱雲
  };
}
export function rain(x, t) {   // mm/時
  const a = x - warmX(t), b = coldX(t) - x;
  return 2.2 * band(-12, 25, 265, 310, a) + 24 * band(-8, 8, 58, 78, b);
}
export function temperature(x, t) {   // ℃（昼と夜の変化はふくめない）
  const a = x - warmX(t), b = coldX(t) - x;
  return 11 + 1 * ss(500, 100, a) + 8 * (1 - ss(-70, 45, a)) - 9 * ss(-8, 45, b) - 2.5 * ss(45, 500, b);
}
export function town(t) {
  const c = clouds(0, t), r = rain(0, t), w = wind(0, 0, t), sp = Math.hypot(w.u, w.v);
  const cover = clamp(Math.max(c.ci * .45, c.as * .97, c.ns * 1.4, c.cu * .75, c.cb * 1.6));
  const amount = Math.round(cover * 10);
  const main = r > 6 ? 'cb' : ['cb', 'ns', 'as', 'cu', 'ci'].map(k => [k, c[k] * ({ ci: .8, cu: 1.1 }[k] || 1)]).sort((p, q) => q[1] - p[1])[0];
  const kind = main === 'cb' ? 'cb' : main[1] > .12 ? main[0] : 'none';
  const wx = r > .25 ? (r > 6 ? 'heavy' : 'rain') : amount >= 9 ? 'cloudy' : amount >= 2 ? 'fair' : 'clear';
  const from = fromDeg(w.u, w.v), gust = c.cb * 1.6;
  const force = Math.max(1, Math.min(7, Math.round(sp / 2.1 + gust)));
  return { t, c, cover, amount, rain: r, temp: temperature(0, t), u: w.u, v: w.v, speed: sp, from, dir8: Math.round(from / 45) % 8, dir: DIR8[Math.round(from / 45) % 8], force, kind, wx, p: pressure(0, 0, t),
    phase: t < 5 ? 'high' : t < C.tWarm - 6 ? 'before' : t < C.tWarm ? 'warmrain' : t < C.tCold - .2 ? 'sector' : t < C.tCold + 1.6 ? 'coldrain' : 'after' };
}
