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

/* ---------- 中文語音（家長專區可以換） ----------
 * zhVoice: 'auto' = 有事先錄好的音檔就用音檔，沒有就自動挑這台裝置最自然的中文聲音
 *          其他字串 = 這台裝置上某個中文聲音的 voiceURI（一律用它，不用音檔）
 * zhRate:  念的速度（0.7–1.2） */
export const getVoicePref = () => ({ zhVoice: state.zhVoice || 'auto', zhRate: state.zhRate || 0.9 });
export function setVoicePref({ zhVoice, zhRate }) {
  if (zhVoice !== undefined) state.zhVoice = zhVoice;
  if (zhRate !== undefined) state.zhRate = zhRate;
  write(state);
}
export function setMuted(v) { state.muted = !!v; write(state); }

export const getLevel = (topic, age, dflt = 1) => state.levels[`${topic}/${age}`] || dflt;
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
export function clearStats() { state.stats = {}; state.levels = {}; state.seen = {}; state.miss = {}; state.qn = {}; write(state); }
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

/* ---------- 最近出過的題目（避免重複玩時一直遇到一樣的題目） ---------- */
// state.seen = { "主題/年齡": [題目代號, ...] }，越後面越新；每組最多記 RECENT_MAX 題。
state.seen ??= {};
const RECENT_MAX = 3000; // 答對過的題目要很久以後才會再出現

/** 題目的代號：用題目內容算出來的短字串（題庫改了內容就當成新題目） */
export function questionKey(q) {
  const s = JSON.stringify(q);
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = ((a << 5) + a + c) | 0;
    b = ((b << 5) + b) ^ c;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** 回傳 Map：題目代號 → 新舊順序（數字越大越近期出過） */
export function getSeen(bank) {
  const list = state.seen[bank] || [];
  return new Map(list.map((k, i) => [k, i + 1]));
}
export function markSeen(bank, keys) {
  const set = new Set(Array.isArray(keys) ? keys : [keys]);
  const list = (state.seen[bank] || []).filter((k) => !set.has(k));
  list.push(...set);
  state.seen[bank] = list.slice(-RECENT_MAX);
  write(state);
}

/**
 * 從 pool 挑一題：優先挑「從來沒出過」的；全都出過了就挑「最久以前出過」的那幾題之一。
 * seen 是 getSeen() 的結果。
 */
export function pickFresh(pool, seen, keyOf = questionKey) {
  if (!pool.length) return null;
  const scored = pool.map((q) => ({ q, t: seen.get(keyOf(q)) || 0 }));
  const unseen = scored.filter((x) => x.t === 0);
  if (unseen.length) return unseen[Math.floor(Math.random() * unseen.length)].q;
  scored.sort((x, y) => x.t - y.t);
  const oldest = scored.slice(0, Math.max(1, Math.ceil(scored.length / 3)));
  return oldest[Math.floor(Math.random() * oldest.length)].q;
}

/* ---------- 錯題複習 ----------
 * 答錯過（第一次沒答對）的題目會記下來，隔幾題之後再出一次：
 *   第 1 次複習：原本那一題
 *   之後的複習：同一種題型的新題目（程式出題的題型），或題庫裡同一種題型、還沒玩過的題目
 * 複習時連續 2 次第一次就答對，就算學會了，不再複習。
 * state.miss = { "主題/年齡": [{ k: 題目代號, q: 題目, skill: 題型, ok: 複習答對幾次, at: 第幾題時記的 }] }
 * state.qn   = { "主題/年齡": 這一組一共出過幾題 }（用來算「隔幾題」）
 */
state.miss ??= {};
state.qn ??= {};
const MISS_MAX = 60;     // 每組最多記 60 題
const REVIEW_GAP = 3;    // 答錯後至少隔 3 題再複習
const REVIEW_DONE = 2;   // 複習答對 2 次就算學會

/** 題目屬於哪一種題型：程式出題用 gen；題庫題目用「去掉數字和引號內容的題目文字」 */
export function skillOf(q) {
  if (q.gen) return `gen:${q.gen}`;
  const p = String(q.prompt || '').replace(/「[^」]*」|（[^）]*）|\([^)]*\)/g, '「」').replace(/[\d.]+/g, '#');
  return `${q.type}:${p}`;
}

/** 這一組又出了一題（回傳目前是第幾題） */
export function tickQuestion(bank) {
  state.qn[bank] = (state.qn[bank] || 0) + 1;
  write(state);
  return state.qn[bank];
}

/** 這一組有幾題等著複習（家長專區用） */
export const missCount = (bank) => (state.miss[bank] || []).length;
export const missCounts = () => Object.fromEntries(Object.entries(state.miss).map(([b, l]) => [b, l.length]));

/** 現在可以複習的題目（隔夠久了），最早答錯的排前面 */
export function dueReview(bank) {
  const now = state.qn[bank] || 0;
  return structuredClone((state.miss[bank] || []).filter((m) => now - m.at >= REVIEW_GAP));
}

/**
 * 每答完一題呼叫一次。
 * reviewOf：這一題是在複習哪一筆（dueReview 回傳的 k），不是複習就省略。
 */
export function recordResult(bank, q, firstTry, reviewOf = null) {
  const list = (state.miss[bank] ??= []);
  const now = state.qn[bank] || 0;
  const k = reviewOf || questionKey(q);
  const m = list.find((x) => x.k === k);
  if (!firstTry) {
    if (m) { m.ok = 0; m.at = now; }
    else list.push({ k, q, skill: skillOf(q), ok: 0, at: now });
    if (list.length > MISS_MAX) list.splice(0, list.length - MISS_MAX);
  } else if (m) {
    m.ok += 1;
    m.at = now;
    if (m.ok >= REVIEW_DONE) list.splice(list.indexOf(m), 1);
  }
  write(state);
}
