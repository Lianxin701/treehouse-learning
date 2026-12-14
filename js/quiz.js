// 把題庫裡各種玩法的題目，轉成多人比賽用的「選擇題」：
//   { prompt, say, visual?, show?, equation?, options: [...], answer }
// 這樣同一個題庫就能同時給單人模式和多人模式用，不用另外寫題目。

import { shuffle } from './ui.js';
import { getSeen, markSeen, questionKey } from './settings.js';
import { hasGen, generate } from './gen.js';

const MAX_OPTIONS = 4; // 多人模式每人最多 4 個按鍵

function trimOptions(options, answer) {
  if (options.length <= MAX_OPTIONS) return { options, answer };
  const right = options[answer];
  const others = shuffle(options.filter((o) => o !== right)).slice(0, MAX_OPTIONS - 1);
  const list = shuffle([right, ...others]);
  return { options: list, answer: list.indexOf(right) };
}

function fromChoose(q) {
  return { prompt: q.prompt, say: q.say ?? q.prompt, visual: q.visual, row: q.row, equation: q.equation, ...trimOptions(q.options, q.answer) };
}

function fromCount(q, age) {
  const n = q.count;
  const howMany = age === '3-5' ? 3 : 4;
  const near = [n - 2, n - 1, n + 1, n + 2, n + 3].filter((x) => x > 0);
  const picks = shuffle(near).slice(0, howMany - 1);
  const list = shuffle([n, ...picks]).map((x) => ({ num: x }));
  return {
    prompt: '數一數，有幾個？',
    say: '數一數，有幾個？',
    visual: { img: q.item, groups: [n] },
    options: list,
    answer: list.findIndex((o) => o.num === n),
  };
}

function fromMatch(q) {
  const pairs = shuffle(q.pairs);
  const [left, right] = pairs[0];
  const list = shuffle(pairs.slice(0, MAX_OPTIONS).map((p) => p[1]));
  const say = [['zh', '哪一個和它是一對？']];
  // 念出左邊的字可以幫忙，但如果答案就是同一個字（例如 cat → cat）就不念，免得直接說出答案
  if (left.say && left.say !== right.say) say.push([left.sayLang || 'en', left.say]);
  return { prompt: '哪一個和它是一對？', say, show: left, options: list, answer: list.indexOf(right) };
}

export function toQuiz(q, age) {
  if (q.type === 'choose') return fromChoose(q);
  if (q.type === 'count') return fromCount(q, age);
  if (q.type === 'match') return fromMatch(q);
  return null;
}

/**
 * 從題庫挑出一場比賽的題目：前面簡單、後面慢慢變難。
 * bank（可省略）：例如 "math/6-8"，會優先挑這台裝置最近沒出過的題目，並記下這次出了哪些。
 */
export function pickRound(questions, age, total = 10, bank = null) {
  questions = questions.filter((q) => q.type !== 'spell'); // 拼字題要依序點選，不適合同時搶答
  const seen = bank ? getSeen(bank) : new Map();
  const [topicId] = bank ? bank.split('/') : [];
  const canGen = bank && hasGen(topicId, age);
  const isSeen = (q) => seen.has(questionKey(q));
  // 同一難度裡：沒出過的排前面（順序打亂），出過的照「越久以前越前面」
  const fresh = (list) => {
    const withT = shuffle(list).map((q) => ({ q, t: seen.get(questionKey(q)) || 0 }));
    return withT.sort((a, b) => a.t - b.t).map((x) => x.q);
  };
  /** 程式出一題沒出過、這一場也還沒有的題目 */
  const genOne = (lv, chosen) => {
    for (let i = 0; i < 25; i++) {
      const g = generate(topicId, age, lv);
      const k = g && questionKey(g);
      if (g && !seen.has(k) && !chosen.some((c) => questionKey(c) === k)) return g;
    }
    return null;
  };
  const plan = [[1, Math.ceil(total * 0.4)], [2, Math.ceil(total * 0.3)], [3, total]];
  const chosen = [];
  for (const [lv, n] of plan) {
    const want = Math.min(n, total - chosen.length);
    const pool = fresh(questions.filter((q) => (q.level || 1) === lv));
    let got = 0;
    // 先放題庫裡沒出過的；能用程式出題的主題一半用程式出題，題庫用完了就全部程式出題
    for (const q of pool) {
      if (got >= want || isSeen(q)) break;
      if (canGen && got % 2 === 1) { const g = genOne(lv, chosen); if (g) { chosen.push(g); got++; continue; } }
      chosen.push(q); got++;
    }
    while (canGen && got < want) { const g = genOne(lv, chosen); if (!g) break; chosen.push(g); got++; }
    for (const q of pool) { if (got >= want) break; if (!chosen.includes(q)) { chosen.push(q); got++; } }
  }
  // 題目不夠就從全部再補
  for (const q of fresh(questions)) {
    if (chosen.length >= total) break;
    if (!chosen.includes(q)) chosen.push(q);
  }
  const picked = chosen.slice(0, total);
  if (bank) markSeen(bank, picked.map(questionKey));
  return picked.map((q) => toQuiz(q, age)).filter(Boolean);
}
