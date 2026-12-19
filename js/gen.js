// 用程式即時出題：數學、找規律、英文單字。
// 題目格式和 data/ 裡的題庫完全一樣，另外多一個 gen 欄位（題型代號），
// 用來記住孩子在哪一種題型答錯過，之後出「同一種題型的新題目」來複習。
//
//   hasGen("math", "6-8")            → 這一組有沒有程式出題
//   generate("math", "6-8", 2)       → 出一題難度 2 的題目
//   generate("math", "6-8", 2, "mul") → 指定題型
//
// 這個檔案在瀏覽器和 Node（tools/check-gen.mjs 檢查用）都能跑，不碰畫面。

/* ---------- 小工具 ---------- */
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));   // a 到 b 的整數
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const round2 = (x) => Math.round(x * 100) / 100;

/* ---------- 數字的中文念法（台灣習慣：兩百、兩千、兩萬） ---------- */
const D = '零一二三四五六七八九';
function under10000(n, leading) {
  const units = [[1000, '千'], [100, '百'], [10, '十']];
  let s = '';
  let zero = false;
  let started = false;
  for (const [u, name] of units) {
    const d = Math.floor(n / u) % 10;
    if (d) {
      if (zero) s += '零';
      zero = false;
      if (u === 10 && d === 1 && !started && leading) s += '十';
      else s += (d === 2 && u >= 100 ? '兩' : D[d]) + name;
      started = true;
    } else if (started) zero = true;
  }
  const d = n % 10;
  if (d) s += (zero ? '零' : '') + D[d];
  return s || '零';
}
export function zhInt(n) {
  if (n < 0) return '負' + zhInt(-n);
  if (n < 10000) return under10000(n, true);
  const hi = Math.floor(n / 10000);
  const lo = n % 10000;
  const hiS = hi === 2 ? '兩' : under10000(hi, true);
  if (!lo) return hiS + '萬';
  return hiS + '萬' + (lo < 1000 ? '零' : '') + under10000(lo, false);
}
/** 數量（後面接量詞時）：2 念「兩」，例如兩隻、兩公分 */
export const zhQty = (n) => (n === 2 ? '兩' : zhInt(n));
/** 任何數字 → 中文念法（小數念「點」） */
export function zhNum(x) {
  if (typeof x === 'string') return zhText(x);
  if (Number.isInteger(x)) return zhInt(x);
  const [i, f] = String(x).split('.');
  return (x < 0 && i === '-0' ? '負零' : zhInt(Number(i))) + '點' + [...f].map((c) => D[c]).join('');
}
/** 分數文字（3/4、1又2/5）→ 中文念法 */
export function zhFrac(t) {
  const m = /^(?:(\d+)又)?(\d+)\/(\d+)$/.exec(t);
  if (!m) return t;
  return (m[1] ? zhInt(+m[1]) + '又' : '') + zhInt(+m[3]) + '分之' + zhInt(+m[2]);
}
/** 一段文字裡的數字、分數都換成中文念法（給 say 用） */
export function zhText(s) {
  return String(s)
    .replace(/(\d+又)?\d+\/\d+/g, (m) => zhFrac(m))
    .replace(/-?\d+(\.\d+)?/g, (m) => zhNum(Number(m)));
}

/* ---------- 選項 ---------- */
/** 數字選項：答案 + 附近的錯誤答案（不重複、可以限制不能是負數） */
function numOptions(ans, count, near, { min = 0, spread = 3 } = {}) {
  const set = new Set([ans]);
  const cands = shuffled([...(near || []), ...Array.from({ length: spread * 2 }, (_, i) => ans + (i < spread ? -(i + 1) : i - spread + 1))]);
  for (const c of cands) {
    if (set.size >= count) break;
    if (c >= min && Number.isFinite(c)) set.add(round2(c));
  }
  let k = 1;
  while (set.size < count) { set.add(round2(ans + spread + k)); k += 1; }
  const list = shuffled([...set]);
  return { options: list.map((num) => ({ num })), answer: list.indexOf(ans) };
}
/** 文字選項 */
function textOptions(ans, wrongs, count = 4, extra = {}) {
  const uniq = [...new Set(wrongs.filter((w) => w !== ans))];
  const list = shuffled([ans, ...shuffled(uniq).slice(0, count - 1)]);
  return { options: list.map((text) => ({ text, ...extra })), answer: list.indexOf(ans) };
}

/* ---------- 數得出來的東西（量詞要對） ---------- */
const THINGS = [
  ['apple', '顆', '蘋果'], ['orange', '顆', '橘子'], ['strawberry', '顆', '草莓'], ['carrot', '根', '紅蘿蔔'],
  ['banana', '根', '香蕉'], ['grape', '串', '葡萄'], ['egg', '顆', '蛋'], ['star', '顆', '星星'],
  ['heart', '顆', '愛心'], ['candy', '顆', '糖果'], ['flower', '朵', '花'], ['leaf', '片', '葉子'],
  ['fish', '條', '魚'], ['chick', '隻', '小雞'], ['duck', '隻', '鴨子'], ['butterfly', '隻', '蝴蝶'],
  ['bee', '隻', '蜜蜂'], ['bird', '隻', '小鳥'], ['ant', '隻', '螞蟻'], ['book', '本', '書'],
];

/* ====================== 數學 ====================== */
function countPic(max, nOpt, min = 1) {
  const [img, cls, name] = pickOne(THINGS);
  const n = ri(min, max);
  return {
    type: 'choose', visual: { img, groups: [n] },
    ...numOptions(n, nOpt, [n - 1, n + 1, n + 2], { min: 1, spread: 2 }),
    prompt: `有幾${cls}${name}？`, say: `數一數，有幾${cls}${name}？`,
  };
}
function addPic(maxSum, nOpt) {
  const [img] = pickOne(THINGS);
  const a = ri(1, maxSum - 1);
  const b = ri(1, maxSum - a);
  return {
    type: 'choose', visual: { img, groups: [a, b], op: '+' }, equation: `${a} + ${b} = ?`,
    ...numOptions(a + b, nOpt, [a + b - 1, a + b + 1], { min: 1, spread: 2 }),
    prompt: `${a} + ${b} = ?`, say: `${zhInt(a)}加${zhInt(b)}，等於多少？`,
  };
}
function subPic(max, nOpt) {
  const [img] = pickOne(THINGS);
  const a = ri(3, max);
  const b = ri(1, a - 1);
  return {
    type: 'choose', visual: { img, groups: [a], remove: b }, equation: `${a} - ${b} = ?`,
    ...numOptions(a - b, nOpt, [a - b - 1, a - b + 1], { min: 0, spread: 2 }),
    prompt: `${a} - ${b} = ?`, say: `${zhInt(a)}減${zhInt(b)}，等於多少？`,
  };
}
function countDrag(min, max) {
  const [item, cls, name] = pickOne(THINGS.filter((t) => !['grape', 'leaf'].includes(t[0])));
  const n = ri(min, max);
  return { type: 'count', item, count: n, prompt: `把 ${n} ${cls}${name}放進籃子`, say: `請把${zhQty(n)}${cls}${name}，放進籃子裡` };
}
function nextNum(max, nOpt, before = false) {
  const n = ri(before ? 2 : 1, max);
  const ans = before ? n - 1 : n + 1;
  return {
    type: 'choose', ...numOptions(ans, nOpt, [n, ans + (before ? -1 : 1)], { min: 0, spread: 2 }),
    prompt: `${n} 的${before ? '前' : '下'}一個數是多少？`, say: `${zhInt(n)}的${before ? '前' : '下'}一個數，是多少？`,
  };
}
function eq(a, op, b, ans, near, opts = {}) {
  const sym = { '+': '+', '-': '-', '×': '×', '÷': '÷' }[op];
  const word = { '+': '加', '-': '減', '×': '乘以', '÷': '除以' }[op];
  return {
    type: 'choose', equation: `${a} ${sym} ${b} = ?`,
    ...numOptions(ans, opts.n || 4, near, { min: opts.min ?? 0, spread: opts.spread ?? 3 }),
    prompt: `${a} ${sym} ${b} = ?`, say: `${zhNum(a)}${word}${zhNum(b)}，等於多少？`,
  };
}
const add = (maxA, maxB, { carry = null, n = 4, minA = 1 } = {}) => {
  for (;;) {
    const a = ri(minA, maxA);
    const b = ri(1, maxB);
    const c = (a % 10) + (b % 10) >= 10;
    if (carry === null || carry === c) return eq(a, '+', b, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1], { n });
  }
};
const sub = (maxA, { borrow = null, n = 4, minA = 2 } = {}) => {
  for (;;) {
    const a = ri(minA, maxA);
    const b = ri(1, a - 1);
    const c = a % 10 < b % 10;
    if (borrow === null || borrow === c) return eq(a, '-', b, a - b, [a - b + 10, a - b - 10, a - b + 1, a - b - 1], { n });
  }
};
const mulTable = (lo = 2, hi = 9) => {
  const a = ri(lo, hi);
  const b = ri(2, 9);
  return eq(a, '×', b, a * b, [a * (b + 1), a * (b - 1), a * b + 1, a * b - 1, (a + 1) * b]);
};
const divTable = () => {
  const b = ri(2, 9);
  const q = ri(2, 9);
  return eq(b * q, '÷', b, q, [q + 1, q - 1, q + 2, b]);
};

const BUY = [['鉛筆', '枝'], ['橡皮擦', '個'], ['筆記本', '本'], ['蘋果', '顆'], ['麵包', '個'], ['貼紙', '張'], ['氣球', '個'], ['果汁', '瓶']];
const NAMES = ['小明', '小美', '阿傑', '小華', '安安', '小宇', '芳芳', '大雄'];

function wordAddSub(max) {
  const [img, cls, name] = pickOne(THINGS.filter((t) => ['bird', 'fish', 'duck', 'chick', 'butterfly', 'bee'].includes(t[0])));
  const a = ri(2, max - 1);
  if (Math.random() < 0.5) {
    const b = ri(1, max - a);
    const place = { bird: '樹上', fish: '池塘裡', duck: '池塘裡', chick: '院子裡', butterfly: '花園裡', bee: '花園裡' }[img];
    const come = img === 'fish' ? '游來' : img === 'chick' || img === 'duck' ? '走來' : '飛來';
    return {
      type: 'choose', ...numOptions(a + b, 4, [a + b - 1, a + b + 1, a, b], { min: 1 }),
      prompt: `${place}有 ${a} ${cls}${name}，又${come} ${b} ${cls}，現在有幾${cls}？`,
      say: `${place}有${zhQty(a)}${cls}${name}，又${come}${zhQty(b)}${cls}，現在一共有幾${cls}？`,
    };
  }
  const [thing, cl] = pickOne([['糖果', '顆'], ['貼紙', '張'], ['餅乾', '片'], ['氣球', '個']]);
  const total = ri(3, max);
  const b = ri(1, total - 1);
  const who = pickOne(NAMES);
  return {
    type: 'choose', ...numOptions(total - b, 4, [total - b - 1, total - b + 1, total + b], { min: 0 }),
    prompt: `${who}有 ${total} ${cl}${thing}，送給朋友 ${b} ${cl}，還剩幾${cl}？`,
    say: `${who}有${zhQty(total)}${cl}${thing}，送給朋友${zhQty(b)}${cl}，還剩下幾${cl}？`,
  };
}
function money(maxPrice, maxQty) {
  const [thing, cl] = pickOne(BUY);
  const p = ri(2, maxPrice);
  const k = ri(2, maxQty);
  return {
    type: 'choose', ...numOptions(p * k, 4, [p * (k + 1), p * (k - 1), p + k, p * k + 10], { min: 1 }),
    prompt: `一${cl}${thing} ${p} 元，買 ${k} ${cl}要幾元？`,
    say: `一${cl}${thing}${zhQty(p)}元，買${zhQty(k)}${cl}，一共要幾元？`,
  };
}
function compareBig(max, nOpt = 4) {
  const set = new Set();
  while (set.size < nOpt) set.add(ri(10, max));
  const list = shuffled([...set]);
  const big = Math.max(...list);
  const small = Math.random() < 0.5;
  const ans = small ? Math.min(...list) : big;
  return {
    type: 'choose', options: list.map((num) => ({ num })), answer: list.indexOf(ans),
    prompt: `哪一個數最${small ? '小' : '大'}？`, say: `這幾個數裡面，哪一個最${small ? '小' : '大'}？`,
  };
}
function divRem() {
  const b = ri(3, 9);
  const q = ri(3, 12);
  const r = ri(1, b - 1);
  const a = b * q + r;
  const ans = `${q} 餘 ${r}`;
  return {
    type: 'choose', equation: `${a} ÷ ${b} = ?`,
    ...textOptions(ans, [`${q + 1} 餘 ${r}`, `${q} 餘 ${r + 1 < b ? r + 1 : r - 1}`, `${q - 1} 餘 ${r + b}`, `${q} 餘 0`]),
    prompt: `${a} ÷ ${b} = ?`, say: `${zhInt(a)}除以${zhInt(b)}，商是多少，餘數是多少？`,
  };
}
function rect(kind) {
  const w = ri(2, 15);
  let l = ri(2, 15);
  if (l === w) l += 1;
  const ans = kind === 'area' ? w * l : 2 * (w + l);
  const other = kind === 'area' ? 2 * (w + l) : w * l;
  return {
    type: 'choose', ...numOptions(ans, 4, [other, w + l, ans + 2, ans - 2].filter((x) => x !== ans), { min: 1 }),
    prompt: `長 ${l} 公分、寬 ${w} 公分的長方形，${kind === 'area' ? '面積是幾平方公分' : '周長是幾公分'}？`,
    say: `長${zhQty(l)}公分、寬${zhQty(w)}公分的長方形，${kind === 'area' ? '面積是幾平方公分' : '周長是幾公分'}？`,
  };
}
function fracSameDen() {
  const d = ri(3, 12);
  const a = ri(1, d - 2);
  const b = ri(1, d - 1 - a);
  const ans = `${a + b}/${d}`;
  return {
    type: 'choose', equation: `${a}/${d} + ${b}/${d} = ?`,
    ...textOptions(ans, [`${a + b}/${d + d}`, `${a * b}/${d}`, `${a + b + 1}/${d}`, `${Math.abs(a - b) || a + b + 2}/${d}`]),
    prompt: `${a}/${d} + ${b}/${d} = ?`, say: `${zhFrac(`${a}/${d}`)}加${zhFrac(`${b}/${d}`)}，等於多少？`,
  };
}
const fracText = (n, d) => {
  const g = gcd(n, d);
  n /= g; d /= g;
  if (d === 1) return String(n);
  if (n > d) return `${Math.floor(n / d)}又${n % d}/${d}`;
  return `${n}/${d}`;
};
function fracUnlike() {
  for (;;) {
    const b = ri(2, 6);
    const d = ri(2, 8);
    if (b === d) continue;
    const a = ri(1, b - 1);
    const c = ri(1, d - 1);
    if (gcd(a, b) !== 1 || gcd(c, d) !== 1) continue;
    const ans = fracText(a * d + c * b, b * d);
    const wrongs = [fracText(a + c, b + d), fracText(a * d + c * b + 1, b * d), fracText(a * c, b * d), fracText(a + c, Math.max(b, d))];
    if (wrongs.includes(ans)) continue;
    return {
      type: 'choose', equation: `${a}/${b} + ${c}/${d} = ?`, ...textOptions(ans, wrongs),
      prompt: `${a}/${b} + ${c}/${d} = ?`, say: `${zhFrac(`${a}/${b}`)}加${zhFrac(`${c}/${d}`)}，等於多少？`,
    };
  }
}
function simplify() {
  for (;;) {
    const d = ri(3, 12);
    const n = ri(1, d - 1);
    if (gcd(n, d) !== 1) continue;
    const k = ri(2, 6);
    const ans = `${n}/${d}`;
    const wrongs = [`${n * k}/${d}`, `${n}/${d * k}`, `${n + 1}/${d}`, `${n}/${d + 1}`, `${Math.max(1, n - 1)}/${d}`];
    return {
      type: 'choose', ...textOptions(ans, wrongs.filter((w) => w !== ans)),
      prompt: `${n * k}/${d * k} 化成最簡分數是多少？`, say: `${zhFrac(`${n * k}/${d * k}`)}，化成最簡分數是多少？`,
    };
  }
}
function decimals() {
  const a = ri(11, 99) / 10;
  const b = ri(11, 99) / 10;
  if (Math.random() < 0.5) return eq(a, '+', b, round2(a + b), [round2(a + b + 1), round2(a + b - 0.1), round2(a + b + 0.1), round2(a + b - 1)], { spread: 0 });
  const [x, y] = a >= b ? [a, b] : [b, a];
  return eq(x, '-', y, round2(x - y), [round2(x - y + 1), round2(x - y + 0.1), round2(x - y - 0.1), round2(x + y)], { spread: 0 });
}
function percentOf() {
  const p = pickOne([10, 20, 25, 50, 75, 5, 40]);
  const base = pickOne([20, 40, 60, 80, 100, 120, 200, 400, 500]);
  const ans = (base * p) / 100;
  if (!Number.isInteger(ans)) return percentOf();
  return {
    type: 'choose', ...numOptions(ans, 4, [base - ans, ans * 2, ans + 10, p].filter((x) => x !== ans && x > 0), { min: 1 }),
    prompt: `${base} 的 ${p}% 是多少？`, say: `${zhInt(base)}的百分之${zhInt(p)}，是多少？`,
  };
}
function discount() {
  const z = pickOne([9, 8, 7, 6, 5, 75, 85]);
  const price = pickOne([100, 200, 300, 400, 500, 600, 800, 1000, 1200]);
  const rate = z > 10 ? z / 100 : z / 10;
  const ans = Math.round(price * rate);
  const label = z > 10 ? `${Math.floor(z / 10)}${z % 10}` : `${z}`;
  const zhLabel = z > 10 ? zhInt(Math.floor(z / 10)) + zhInt(z % 10) : zhInt(z);
  return {
    type: 'choose', ...numOptions(ans, 4, [price - ans, price, ans + 10, ans - 10].filter((x) => x > 0 && x !== ans), { min: 1 }),
    prompt: `原價 ${price} 元的玩具打 ${label} 折，要付幾元？`, say: `原價${zhQty(price)}元的玩具打${zhLabel}折，要付幾元？`,
  };
}
function ratio() {
  for (;;) {
    const a = ri(1, 9);
    const b = ri(1, 9);
    if (a === b || gcd(a, b) !== 1) continue;
    const k = ri(2, 8);
    const ans = `${a}:${b}`;
    return {
      type: 'choose', ...textOptions(ans, [`${b}:${a}`, `${a * k}:${b}`, `${a + 1}:${b}`, `${a}:${b + 1}`]),
      prompt: `${a * k}:${b * k} 化成最簡整數比是多少？`, say: `${zhInt(a * k)}比${zhInt(b * k)}，化成最簡單的整數比，是多少？`,
    };
  }
}
function negAdd() {
  const a = ri(-15, 15) || 3;
  const b = ri(-15, -1);
  const ans = a + b;
  const show = (x) => (x < 0 ? `(${x})` : `${x}`);
  return {
    type: 'choose', equation: `${a} + ${show(b)} = ?`,
    ...numOptions(ans, 4, [a - b, -ans, ans + 1, ans - 1].filter((x) => x !== ans), { min: -99 }),
    prompt: `${a} + ${show(b)} = ?`, say: `${zhInt(a)}加上${zhInt(b)}，等於多少？`,
  };
}
function circle() {
  const r = ri(1, 10);
  const area = Math.random() < 0.5;
  const A = round2(3.14 * r * r);
  const C = round2(2 * 3.14 * r);
  const ans = area ? A : C;
  const wr = area ? [C, round2(3.14 * r), round2(3.14 * 2 * r * 2 * r)] : [A, round2(3.14 * r), round2(4 * 3.14 * r)];
  return {
    type: 'choose', ...numOptions(ans, 4, wr.filter((x) => x !== ans), { min: 0, spread: 0 }),
    prompt: `半徑 ${r} 公分的圓，${area ? '面積是幾平方公分' : '圓周長是幾公分'}？（圓周率用 3.14）`,
    say: `半徑${zhQty(r)}公分的圓，${area ? '面積是幾平方公分' : '圓周長是幾公分'}？圓周率用三點一四。`,
  };
}
function linear() {
  const a = ri(2, 9);
  const x = ri(1, 12);
  const b = ri(1, 30);
  const minus = Math.random() < 0.4 && a * x > b;
  const c = minus ? a * x - b : a * x + b;
  const lhs = `${a}x ${minus ? '-' : '+'} ${b} = ${c}`;
  return {
    type: 'choose', ...numOptions(x, 4, [x + 1, x - 1, -x, x + 2].filter((v) => v !== x), { min: -99 }),
    prompt: `${lhs}，x = ?`, say: `${zhInt(a)}x${minus ? '減' : '加'}${zhInt(b)}，等於${zhInt(c)}，x是多少？`,
  };
}
function average() {
  const k = ri(3, 5);
  const avg = ri(50, 95);
  for (;;) {
    const xs = Array.from({ length: k - 1 }, () => avg + ri(-15, 15));
    const last = avg * k - xs.reduce((s, v) => s + v, 0);
    if (last < 30 || last > 100) continue;
    xs.push(last);
    return {
      type: 'choose', ...numOptions(avg, 4, [avg + 1, avg - 1, avg + 2, avg - 2], { min: 0 }),
      prompt: `${k} 次考試分數是 ${xs.join('、')}，平均幾分？`,
      say: `${zhInt(k)}次考試的分數是${xs.map(zhInt).join('、')}，平均是幾分？`,
    };
  }
}
function speed() {
  const v = pickOne([4, 5, 6, 12, 15, 40, 50, 60, 80]);
  const t = ri(2, 6);
  const d = v * t;
  const kind = ri(0, 2);
  if (kind === 0) {
    return {
      type: 'choose', ...numOptions(d, 4, [v + t, d + v, d - v], { min: 1 }),
      prompt: `每小時走 ${v} 公里，${t} 小時走幾公里？`, say: `每小時走${zhQty(v)}公里，${zhQty(t)}小時可以走幾公里？`,
    };
  }
  if (kind === 1) {
    return {
      type: 'choose', ...numOptions(v, 4, [d - t, v + t, v * 2].filter((x) => x !== v), { min: 1 }),
      prompt: `${t} 小時走了 ${d} 公里，平均每小時走幾公里？`, say: `${zhQty(t)}小時走了${zhQty(d)}公里，平均每小時走幾公里？`,
    };
  }
  return {
    type: 'choose', ...numOptions(t, 4, [t + 1, t - 1, t + 2], { min: 1 }),
    prompt: `每小時走 ${v} 公里，${d} 公里要走幾小時？`, say: `每小時走${zhQty(v)}公里，${zhQty(d)}公里要走幾小時？`,
  };
}
function mul2x1() { const a = ri(12, 99); const b = ri(2, 9); return eq(a, '×', b, a * b, [a * b + 10, a * b - 10, a * (b + 1), a * b + b]); }
function mul2x2() { const a = ri(11, 49); const b = ri(11, 29); return eq(a, '×', b, a * b, [a * b + 10, a * b - 10, a * (b + 1), a * b + 100]); }
function div3x1() { const b = ri(2, 9); const q = ri(12, 99); return eq(b * q, '÷', b, q, [q + 1, q - 1, q + 10, q - 10]); }

/* ====================== 找規律 ====================== */
const PAT_IMGS = ['apple', 'banana', 'star', 'heart', 'fish', 'duck', 'flower', 'leaf', 'sun', 'moon', 'cat', 'dog', 'chick', 'circle', 'triangle', 'square'];
function imgPattern(kind) {
  const units = { AB: [0, 1], AAB: [0, 0, 1], ABB: [0, 1, 1], ABC: [0, 1, 2], AABB: [0, 0, 1, 1] }[kind];
  const imgs = shuffled(PAT_IMGS).slice(0, 4);
  const len = Math.min(8, Math.max(5, units.length * 2 + ri(1, units.length)));
  const seq = Array.from({ length: len }, (_, i) => imgs[units[i % units.length]]);
  const ans = seq.pop();
  const choices = [...new Set([ans, ...imgs.slice(0, Math.max(...units) + 1), imgs[3]])].slice(0, 3);
  const list = shuffled(choices);
  return {
    type: 'choose', row: [...seq.map((img) => ({ img })), { blank: true }],
    options: list.map((img) => ({ img })), answer: list.indexOf(ans),
    prompt: '接下來是哪一個？', say: '看一看規律，接下來應該是哪一個？',
    why: `圖案是一組一組重複出現的，照著順序排下去，接下來就是這一個。`,
  };
}
function numSeq(terms, near, why) {
  const ans = terms.pop();
  return {
    type: 'choose', row: [...terms.map((num) => ({ num })), { blank: true }],
    ...numOptions(ans, 4, near.filter((x) => x !== ans), { min: -999 }),
    prompt: '找規律，問號是多少？', say: '找一找規律，問號應該是多少？',
    why: why ? why(ans) : undefined,
  };
}
function arith(maxStart, steps, down = false) {
  const d = pickOne(steps);
  const n = ri(4, 6);
  const start = down ? ri(d * n, d * n + maxStart) : ri(1, maxStart);
  const t = Array.from({ length: n }, (_, i) => start + (down ? -d : d) * i);
  const last = t[t.length - 1];
  return numSeq(t, [last + 1, last - 1, last + (down ? d : -d), last + 2 * (down ? -1 : 1)], (a) => `每一個數都${down ? '減' : '加'} ${d}，所以 ${last + (down ? d : -d)} ${down ? '減' : '加'} ${d} 就是 ${a}。`);
}
function geom() {
  const r = pickOne([2, 3]);
  const start = ri(1, r === 2 ? 6 : 4);
  const n = 5;
  const t = Array.from({ length: n }, (_, i) => start * r ** i);
  const last = t[t.length - 1];
  return numSeq(t, [last + t[n - 2], last - 1, last + 1, t[n - 2] * (r + 1)], (a) => `每一個數都是前一個的 ${r} 倍，所以 ${t[n - 2]} 乘 ${r} 就是 ${a}。`);
}
function growDiff() {
  const start = ri(1, 10);
  const d0 = ri(1, 3);
  const t = [start];
  for (let i = 0; i < 5; i++) t.push(t[i] + d0 + i);
  const last = t[t.length - 1];
  const prev = t[t.length - 2];
  return numSeq(t, [prev + (prev - t[t.length - 3]), last + 1, last - 1, last + 2], (a) => `每次加的數越來越多，這次要加 ${a - prev}，所以 ${prev} 加 ${a - prev} 就是 ${a}。`);
}
function altSteps() {
  const a = ri(1, 5);
  const b = ri(1, 5) + (a === 3 ? 1 : 0);
  const t = [ri(1, 10)];
  for (let i = 0; i < 6; i++) t.push(t[i] + (i % 2 ? b : a));
  const last = t[t.length - 1];
  const prev = t[t.length - 2];
  return numSeq(t, [prev + (last - prev === a ? b : a), last + 1, last - 1, last + 2], (x) => `一次加 ${a}、一次加 ${b}，輪流著加。這次輪到加 ${x - prev}，所以是 ${x}。`);
}
function fibLike() {
  const t = [ri(1, 4), ri(1, 5)];
  for (let i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]);
  const last = t[t.length - 1];
  return numSeq(t, [last + 1, last - 1, 2 * t[t.length - 2], last + 2], (a) => `每一個數，都是前面兩個數加起來。${t[t.length - 2]} 加 ${t[t.length - 1]} 就是 ${a}。`);
}
function squares() {
  const s = ri(1, 4);
  const t = Array.from({ length: 5 }, (_, i) => (s + i) ** 2);
  const last = t[t.length - 1];
  return numSeq(t, [last + 1, last - 1, t[3] + 2 * (s + 3), last + 2], (a) => `這些都是平方數，${s + 4} 乘 ${s + 4} 就是 ${a}。`);
}

/* ====================== 英文 ====================== */
// 有圖片的單字：[圖片, 英文, 中文]
const PIC_WORDS = [
  ['apple', 'apple', '蘋果'], ['banana', 'banana', '香蕉'], ['carrot', 'carrot', '紅蘿蔔'], ['cat', 'cat', '貓'],
  ['dog', 'dog', '狗'], ['duck', 'duck', '鴨子'], ['elephant', 'elephant', '大象'], ['fish', 'fish', '魚'],
  ['frog', 'frog', '青蛙'], ['grape', 'grapes', '葡萄'], ['orange', 'orange', '橘子'], ['strawberry', 'strawberry', '草莓'],
  ['bear', 'bear', '熊'], ['bunny', 'rabbit', '兔子'], ['chick', 'chick', '小雞'], ['bird', 'bird', '鳥'],
  ['bee', 'bee', '蜜蜂'], ['butterfly', 'butterfly', '蝴蝶'], ['ant', 'ant', '螞蟻'], ['cow', 'cow', '牛'],
  ['egg', 'egg', '蛋'], ['milk', 'milk', '牛奶'], ['book', 'book', '書'], ['flower', 'flower', '花'],
  ['leaf', 'leaf', '葉子'], ['sun', 'sun', '太陽'], ['moon', 'moon', '月亮'], ['star', 'star', '星星'],
  ['cloud', 'cloud', '雲'], ['tree', 'tree', '樹'], ['heart', 'heart', '愛心'], ['candy', 'candy', '糖果'],
  ['icecream', 'ice cream', '冰淇淋'], ['umbrella', 'umbrella', '雨傘'], ['owl', 'owl', '貓頭鷹'], ['turtle', 'turtle', '烏龜'],
  ['piggy', 'pig', '豬'], ['snowflake', 'snow', '雪'], ['fire', 'fire', '火'], ['toothbrush', 'toothbrush', '牙刷'],
];
// 沒有圖片的單字（9 歲以上）：[英文, 中文]
const WORDS_A = [
  ['red', '紅色'], ['blue', '藍色'], ['green', '綠色'], ['yellow', '黃色'], ['black', '黑色'], ['white', '白色'],
  ['one', '一'], ['two', '二'], ['three', '三'], ['four', '四'], ['five', '五'], ['six', '六'], ['seven', '七'],
  ['eight', '八'], ['nine', '九'], ['ten', '十'], ['mother', '媽媽'], ['father', '爸爸'], ['brother', '哥哥、弟弟'],
  ['sister', '姊姊、妹妹'], ['teacher', '老師'], ['student', '學生'], ['friend', '朋友'], ['school', '學校'],
  ['house', '房子'], ['door', '門'], ['window', '窗戶'], ['table', '桌子'], ['chair', '椅子'], ['bed', '床'],
  ['pen', '原子筆'], ['pencil', '鉛筆'], ['eraser', '橡皮擦'], ['ruler', '尺'], ['bag', '書包'], ['ball', '球'],
  ['car', '汽車'], ['bus', '公車'], ['bike', '腳踏車'], ['water', '水'], ['rice', '米飯'], ['bread', '麵包'],
  ['cake', '蛋糕'], ['juice', '果汁'], ['eye', '眼睛'], ['ear', '耳朵'], ['nose', '鼻子'], ['mouth', '嘴巴'],
  ['hand', '手'], ['foot', '腳'], ['head', '頭'], ['big', '大的'], ['small', '小的'], ['happy', '快樂的'],
  ['sad', '難過的'], ['hot', '熱的'], ['cold', '冷的'], ['run', '跑'], ['jump', '跳'], ['swim', '游泳'],
  ['eat', '吃'], ['drink', '喝'], ['sing', '唱歌'], ['dance', '跳舞'], ['read', '閱讀'], ['write', '寫'],
];
const WORDS_B = [
  ['Monday', '星期一'], ['Tuesday', '星期二'], ['Wednesday', '星期三'], ['Thursday', '星期四'], ['Friday', '星期五'],
  ['Saturday', '星期六'], ['Sunday', '星期日'], ['January', '一月'], ['February', '二月'], ['March', '三月'],
  ['April', '四月'], ['May', '五月'], ['June', '六月'], ['July', '七月'], ['August', '八月'], ['September', '九月'],
  ['October', '十月'], ['November', '十一月'], ['December', '十二月'], ['spring', '春天'], ['summer', '夏天'],
  ['autumn', '秋天'], ['winter', '冬天'], ['library', '圖書館'], ['hospital', '醫院'], ['park', '公園'],
  ['supermarket', '超市'], ['restaurant', '餐廳'], ['zoo', '動物園'], ['station', '車站'], ['kitchen', '廚房'],
  ['bathroom', '浴室'], ['bedroom', '臥室'], ['breakfast', '早餐'], ['lunch', '午餐'], ['dinner', '晚餐'],
  ['doctor', '醫生'], ['nurse', '護理師'], ['police officer', '警察'], ['farmer', '農夫'], ['cook', '廚師'],
  ['driver', '司機'], ['weather', '天氣'], ['sunny', '晴朗的'], ['rainy', '下雨的'], ['windy', '颳風的'],
  ['cloudy', '多雲的'], ['tired', '累的'], ['hungry', '餓的'], ['thirsty', '口渴的'], ['angry', '生氣的'],
  ['beautiful', '美麗的'], ['difficult', '困難的'], ['easy', '簡單的'], ['important', '重要的'], ['different', '不同的'],
  ['dangerous', '危險的'], ['delicious', '好吃的'], ['expensive', '昂貴的'], ['cheap', '便宜的'], ['quiet', '安靜的'],
  ['always', '總是'], ['usually', '通常'], ['sometimes', '有時候'], ['never', '從不'], ['yesterday', '昨天'],
  ['tomorrow', '明天'], ['because', '因為'], ['question', '問題'], ['answer', '答案'], ['homework', '回家作業'],
  ['vegetable', '蔬菜'], ['fruit', '水果'], ['country', '國家'], ['mountain', '山'], ['river', '河流'], ['island', '島嶼'],
];
// 不規則動詞：[原形, 過去式]
const IRREG = [
  ['go', 'went'], ['eat', 'ate'], ['see', 'saw'], ['come', 'came'], ['take', 'took'], ['make', 'made'],
  ['get', 'got'], ['give', 'gave'], ['have', 'had'], ['do', 'did'], ['buy', 'bought'], ['drink', 'drank'],
  ['run', 'ran'], ['swim', 'swam'], ['sing', 'sang'], ['write', 'wrote'], ['read', 'read'], ['sit', 'sat'],
  ['sleep', 'slept'], ['tell', 'told'], ['think', 'thought'], ['teach', 'taught'], ['find', 'found'], ['fly', 'flew'],
];
const REG_PAST = (v) => (v.endsWith('e') ? v + 'd' : v + 'ed');
const enOpt = (w) => ({ text: w, lang: 'en', say: w });

function listenPick(n) {
  const words = shuffled(PIC_WORDS).slice(0, n);
  const [img, en] = words[0];
  const list = shuffled(words);
  return {
    type: 'choose', options: list.map(([i]) => ({ img: i })), answer: list.findIndex(([i]) => i === img),
    prompt: '聽一聽，是哪一個？', say: [['zh', '聽一聽，哪一個是'], ['en', en]],
  };
}
function whatIsThis(n) {
  const words = shuffled(PIC_WORDS).slice(0, n);
  const [img, en] = words[0];
  const list = shuffled(words.map((w) => w[1]));
  return {
    type: 'choose', visual: { img, groups: [1] }, options: list.map(enOpt), answer: list.indexOf(en),
    prompt: '這是什麼？', say: '這是什麼？選出正確的英文',
  };
}
function caseMatch() {
  const letters = shuffled([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']).slice(0, 4);
  return {
    type: 'match', prompt: '大寫字母和小寫字母連起來', say: '把大寫字母，和小寫字母連起來',
    pairs: letters.map((L) => [{ letter: L, say: L }, { letter: L.toLowerCase(), say: L.toLowerCase() }]),
  };
}
function picWordMatch() {
  const words = shuffled(PIC_WORDS).slice(0, 4);
  return {
    type: 'match', prompt: '圖片和英文單字連起來', say: '把圖片，和英文單字連起來',
    pairs: words.map(([img, en]) => [{ img, say: en }, { text: en, lang: 'en', say: en }]),
  };
}
function zhToEn(bank) {
  const words = shuffled(bank).slice(0, 4);
  const [en, zh] = words[0];
  const list = shuffled(words.map((w) => w[0]));
  return {
    type: 'choose', options: list.map(enOpt), answer: list.indexOf(en),
    prompt: `「${zh}」的英文是哪一個？`, say: `${zh}，英文是哪一個？`,
  };
}
function enToZh(bank) {
  const words = shuffled(bank).slice(0, 4);
  const [en, zh] = words[0];
  const list = shuffled(words.map((w) => w[1]));
  return {
    type: 'choose', options: list.map((text) => ({ text })), answer: list.indexOf(zh),
    prompt: `「${en}」是什麼意思？`, say: [['zh', '這個英文是什麼意思？'], ['en', en]],
  };
}
function pastTense() {
  const [v, past] = pickOne(IRREG);
  const wrongs = [REG_PAST(v), v + 's', v + 'ing', past + 'ed'].filter((w) => w !== past);
  const { options, answer } = textOptions(past, wrongs, 4);
  return {
    type: 'choose', options: options.map((o) => enOpt(o.text)), answer,
    prompt: `「${v}」的過去式是哪一個？`, say: [['en', v], ['zh', '的過去式，是哪一個？']],
  };
}

/* ====================== 題型清單 ====================== */
// [題型代號, 難度, 出題函式]
const SKILLS = {
  'math/3-5': [
    ['count5', 1, () => countPic(5, 2)], ['next5', 1, () => nextNum(5, 2)],
    ['count10', 2, () => countPic(10, 3, 4)], ['add5', 2, () => addPic(5, 3)], ['drag', 2, () => countDrag(2, 6)],
    ['add10', 3, () => addPic(10, 3)], ['sub10', 3, () => subPic(10, 3)], ['next10', 3, () => nextNum(10, 3)], ['drag10', 3, () => countDrag(5, 10)],
  ],
  'math/6-8': [
    ['add20', 1, () => add(10, 10, { carry: null })], ['sub20', 1, () => sub(20)], ['next100', 1, () => nextNum(99, 4, Math.random() < 0.5)],
    ['add2d', 2, () => add(89, 9, { carry: false })], ['sub2d', 2, () => sub(99, { borrow: false, minA: 20 })], ['word', 2, () => wordAddSub(20)], ['compare', 2, () => compareBig(100)],
    ['mul', 3, () => mulTable(2, 9)], ['add2dc', 3, () => add(79, 29, { carry: true })], ['sub2db', 3, () => sub(99, { borrow: true, minA: 21 })], ['money', 3, () => money(10, 5)],
  ],
  'math/9-10': [
    ['add3d', 1, () => add(899, 99, { minA: 100 })], ['sub3d', 1, () => sub(999, { minA: 100 })], ['mul', 1, () => mulTable(2, 9)], ['div', 1, divTable],
    ['mul2x1', 2, mul2x1], ['div3x1', 2, div3x1], ['divrem', 2, divRem], ['perim', 2, () => rect('perim')], ['money', 2, () => money(50, 9)],
    ['mul2x2', 3, mul2x2], ['area', 3, () => rect('area')], ['fracsame', 3, fracSameDen], ['compare', 3, () => compareBig(9999)],
  ],
  'math/11-13': [
    ['decimal', 1, decimals], ['percent', 1, percentOf], ['simplify', 1, simplify], ['mul2x2', 1, mul2x2],
    ['fracadd', 2, fracUnlike], ['ratio', 2, ratio], ['neg', 2, negAdd], ['circle', 2, circle], ['discount', 2, discount],
    ['linear', 3, linear], ['average', 3, average], ['speed', 3, speed],
  ],
  'logic/3-5': [
    ['patAB', 1, () => imgPattern('AB')], ['patAAB', 2, () => imgPattern(pickOne(['AAB', 'ABB']))], ['patABC', 3, () => imgPattern(pickOne(['ABC', 'AABB']))],
  ],
  'logic/6-8': [
    ['patimg', 1, () => imgPattern(pickOne(['ABB', 'ABC', 'AABB']))], ['sequp', 2, () => arith(20, [1, 2, 3, 5, 10])],
    ['seqdown', 3, () => arith(20, [2, 3, 5, 10], true)], ['sequp3', 3, () => arith(30, [3, 4, 5, 10])],
  ],
  'logic/9-10': [
    ['sequp', 1, () => arith(50, [3, 4, 6, 7, 9, 11, 25])], ['seqdown', 1, () => arith(30, [4, 6, 7, 8, 9, 15], true)],
    ['geom', 2, geom], ['grow', 2, growDiff], ['alt', 3, altSteps], ['grow3', 3, growDiff],
  ],
  'logic/11-13': [
    ['sequp', 1, () => arith(100, [7, 8, 12, 13, 15, 25])], ['geom', 2, geom], ['grow', 2, growDiff],
    ['alt', 2, altSteps], ['fib', 3, fibLike], ['square', 3, squares],
  ],
  'english/3-5': [
    ['listen2', 1, () => listenPick(2)], ['listen3', 2, () => listenPick(3)], ['case', 3, caseMatch],
  ],
  'english/6-8': [
    ['what3', 1, () => whatIsThis(3)], ['listen4', 1, () => listenPick(4)], ['picmatch', 2, picWordMatch], ['case', 2, caseMatch], ['what4', 3, () => whatIsThis(4)],
  ],
  'english/9-10': [
    ['what4', 1, () => whatIsThis(4)], ['picmatch', 1, picWordMatch], ['zh2en', 2, () => zhToEn(WORDS_A)], ['en2zh', 3, () => enToZh(WORDS_A)],
  ],
  'english/11-13': [
    ['zh2en', 1, () => zhToEn(WORDS_A)], ['zh2enB', 2, () => zhToEn(WORDS_B)], ['en2zhB', 2, () => enToZh(WORDS_B)], ['past', 3, pastTense],
  ],
};

export const hasGen = (topic, age) => !!SKILLS[`${topic}/${age}`];
/** 這一組有哪些題型（檢查用） */
export const listSkills = (topic, age) => (SKILLS[`${topic}/${age}`] || []).map(([id, level]) => ({ id, level }));

/**
 * 出一題。skill 有給就出那一種；沒給就從這個難度的題型裡隨機挑。
 * 找不到題型回傳 null。
 */
export function generate(topic, age, level, skill = null) {
  const list = SKILLS[`${topic}/${age}`];
  if (!list) return null;
  let cands = skill ? list.filter((s) => s[0] === skill) : list.filter((s) => s[1] === level);
  if (!cands.length) cands = list.filter((s) => s[1] === Math.min(level, Math.max(...list.map((x) => x[1]))));
  if (!cands.length) return null;
  const [id, lv, fn] = pickOne(cands);
  const q = fn();
  return { level: lv, ...q, gen: id };
}
