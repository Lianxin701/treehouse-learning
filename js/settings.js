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
state.sets ??= [];    // 親子時間：爸爸媽媽出的題目組 [{ id, name, char, age, questions }]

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

/** 清除學習紀錄和難度（題目組不會刪掉） */
export function clearStats() { state.stats = {}; state.levels = {}; write(state); }
export const getLevels = () => ({ ...state.levels });

/* ---------- 親子時間：爸爸媽媽出的題目組 ---------- */
export const getSets = () => structuredClone(state.sets);
export const getSet = (id) => structuredClone(state.sets.find((x) => x.id === id) || null);
/** 新增或更新（用 id 判斷）；回傳 false 表示存不進去（例如容量滿了） */
export function saveSet(set) {
  const i = state.sets.findIndex((x) => x.id === set.id);
  if (i >= 0) state.sets[i] = set; else state.sets.push(set);
  return writeChecked();
}
export function deleteSet(id) { state.sets = state.sets.filter((x) => x.id !== id); write(state); }
function writeChecked() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
