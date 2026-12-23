// 調整値はすべてここ
export const VERSION = 'v20261223a';
export const CFG = {
  hours: 48, speed: 50,          // 48時間ぶん。低気圧は時速50kmで東へ
  lowY: 300,                     // 低気圧の中心は、町の300km北を通る
  tWarm: 22, tCold: 35,          // 町を前線が通る時刻（時間）
  highAhead: 1650, highBehind: 1500, highY: 40, // 移動性高気圧の位置（低気圧の中心から）
  dLow: 15, dHigh: 13, rLow: 560, rHigh: 640,    // 気圧（hPa）と大きさ（km）
  inflow: 43,                    // 風が等圧線を横切る角度（度）
  play: 1.35, playSlow: .55,     // 自動で進む速さ（時間/秒）。寒冷前線の前後はゆっくり
  maxDpr: 2,
};
