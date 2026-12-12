// 音效：用 Web Audio 即時合成，不需要音檔、載入快。
// 之後若想換成 assets/sounds/ 裡的音檔，只要改這個檔案。

import { isMuted } from './settings.js';

let ctx;
/** 共用的 AudioContext（語音音檔也用它播放） */
export function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', vol = 0.18, slideTo } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

const play = (fn) => { if (!isMuted()) fn(); };

/** 答對：開心的上行小鈴聲 */
export const correct = () => play(() => {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.35, { type: 'triangle', vol: 0.16 }));
});
/** 答錯：溫和、低低的「嗯？」 */
export const wrong = () => play(() => {
  tone(330, 0, 0.22, { type: 'sine', vol: 0.14, slideTo: 290 });
  tone(294, 0.2, 0.3, { type: 'sine', vol: 0.12, slideTo: 262 });
});
/** 放下東西的「啵」 */
export const pop = () => play(() => tone(600, 0, 0.12, { type: 'sine', vol: 0.12, slideTo: 900 }));
/** 輕輕點一下 */
export const tap = () => play(() => tone(880, 0, 0.06, { type: 'triangle', vol: 0.06 }));
/** 完成一輪 */
export const fanfare = () => play(() => {
  [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.4, { type: 'triangle', vol: 0.14 }));
});

/** 第一次使用者互動時喚醒音訊（iOS 需要） */
export function unlockAudio() { ac(); }
