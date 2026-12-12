// 只存在這台裝置瀏覽器裡（localStorage）的設定與學習紀錄，不上傳任何地方。

const KEY = 'treehouse.v1';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function write(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 隱私模式等情況，存不了就算了 */ }
}

let state = read();
state.stats ??= {};   // { 主題: { plays, answered, correct, last } }
state.levels ??= {};  // { "主題/年齡": 難度 }

export const isMuted = () => !!state.muted;
export function setMuted(v) { state.muted = !!v; write(state); }

export const getLevel = (topic, age) => state.levels[`${topic}/${age}`] || 1;
export function setLevel(topic, age, level) { state.levels[`${topic}/${age}`] = level; write(state); }

/** 每完成一輪呼叫一次 */
export function recordPlay(topic) {
  const s = (state.stats[topic] ??= { plays: 0, answered: 0, correct: 0, last: null });
  s.plays += 1;
  s.last = new Date().toISOString().slice(0, 10);
  write(state);
}
/** 每答完一題呼叫一次（firstTry：第一次就答對） */
export function recordAnswer(topic, firstTry) {
  const s = (state.stats[topic] ??= { plays: 0, answered: 0, correct: 0, last: null });
  s.answered += 1;
  if (firstTry) s.correct += 1;
  s.last = new Date().toISOString().slice(0, 10);
  write(state);
}
export const getStats = () => structuredClone(state.stats);
