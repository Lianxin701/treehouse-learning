// 檢查程式出題（js/gen.js）：每一種題型出很多題，確認答案、選項、圖片、念法都沒問題。
//   node tools/check-gen.mjs
import { existsSync } from 'node:fs';
import { generate, listSkills, zhInt, zhNum, zhFrac } from '../js/gen.js';

const fails = [];
const bad = (msg, q) => { if (fails.length < 40) fails.push(`${msg}\n    ${JSON.stringify(q)}`); else fails.length++; };

// 中文念法
const NUMS = { 0: '零', 7: '七', 10: '十', 12: '十二', 20: '二十', 105: '一百零五', 110: '一百一十', 200: '兩百', 220: '兩百二十',
  1005: '一千零五', 1050: '一千零五十', 2000: '兩千', 1200: '一千兩百', 10000: '一萬', 20000: '兩萬', 10500: '一萬零五百', 12345: '一萬兩千三百四十五', '-7': '負七' };
for (const [n, s] of Object.entries(NUMS)) if (zhInt(Number(n)) !== s) fails.push(`zhInt(${n}) = ${zhInt(Number(n))}，應該是 ${s}`);
if (zhNum(3.14) !== '三點一四') fails.push('zhNum(3.14)');
if (zhFrac('1又4/9') !== '一又九分之四') fails.push('zhFrac');

const evalOp = (a, op, b) => ({ '+': a + b, '-': a - b, '×': a * b, '÷': a / b })[op];
const num = (s) => Number(s.replace(/[()]/g, ''));
const frac = (t) => { const m = /^(?:(\d+)又)?(\d+)\/(\d+)$/.exec(t); return m ? (+(m[1] || 0)) + m[2] / m[3] : Number(t); };
const imgs = (q) => JSON.stringify(q).match(/"img":"[^"]+"|"item":"[^"]+"/g) || [];
let total = 0;

for (const topic of ['math', 'logic', 'english']) {
  for (const age of ['3-5', '6-8', '9-10', '11-13']) {
    for (const { id, level } of listSkills(topic, age)) {
      for (let i = 0; i < 1500; i++) {
        const q = generate(topic, age, level, id);
        total++;
        if (q.level !== level || q.gen !== id) bad(`${topic}/${age} ${id}: level/gen`, q);
        for (const m of imgs(q)) { const f = m.split('"')[3]; if (!existsSync(`assets/img/${f}.svg`)) bad(`沒有圖片 ${f}`, q); }
        const sayText = typeof q.say === 'string' ? q.say : q.say.filter(([l]) => l === 'zh').map(([, t]) => t).join('');
        if (/\d/.test(sayText)) bad(`${topic}/${age} ${id}: 念的句子裡有阿拉伯數字`, q);
        if (q.type === 'count') { if (!(q.count >= 1 && q.count <= 10)) bad('count', q); continue; }
        if (q.type === 'match') {
          const keys = q.pairs.flat().map((x) => JSON.stringify(x));
          if (new Set(keys).size !== keys.length && topic !== 'english') bad('match 重複', q);
          if (new Set(q.pairs.map((p) => JSON.stringify(p[0]))).size !== q.pairs.length) bad('match 左邊重複', q);
          continue;
        }
        const keys = q.options.map((o) => JSON.stringify(o));
        if (new Set(keys).size !== keys.length) bad(`${topic}/${age} ${id}: 選項重複`, q);
        if (!(q.answer >= 0 && q.answer < q.options.length)) bad(`${topic}/${age} ${id}: answer 超出範圍`, q);
        if (q.options.length < 2 || q.options.length > 4) bad(`${topic}/${age} ${id}: 選項數量 ${q.options.length}`, q);
        if (age === '3-5' && q.options.length > 3) bad('小小班選項太多', q);
        const ans = q.options[q.answer];
        if (q.options.some((o) => o.num != null && (!Number.isFinite(o.num) || (o.num < 0 && !['neg', 'linear'].includes(id) && topic === 'math')))) bad(`${topic}/${age} ${id}: 怪數字`, q);
        // 算式題：真的算一次
        const m = /^(-?[\d.\/]+) ([+\-×÷]) \(?(-?[\d.\/]+)\)? = \?$/.exec(q.equation || '');
        if (m) {
          const a = m[1].includes('/') ? frac(m[1]) : num(m[1]);
          const b = m[3].includes('/') ? frac(m[3]) : num(m[3]);
          const want = evalOp(a, m[2], b);
          let got;
          if (ans.num != null) got = ans.num;
          else if (/餘/.test(ans.text)) { const [qq, r] = ans.text.split(' 餘 ').map(Number); got = qq + r / b; if (r >= b || r < 0) bad('餘數太大', q); }
          else got = frac(ans.text);
          if (Math.abs(got - want) > 1e-9) bad(`${topic}/${age} ${id}: 答案錯 ${got} ≠ ${want}`, q);
          // 錯誤選項不能也是對的
          q.options.forEach((o, i) => { if (i !== q.answer && o.text && !/餘/.test(o.text) && Math.abs(frac(o.text) - want) < 1e-9) bad('錯誤選項其實也對', q); });
        }
        // 找規律：答案要符合「最後幾項的規律」（等差、等比、差遞增、交錯、費氏、平方擇一）
        if (q.row && q.row.every((x) => x.blank || x.num != null)) {
          const t = q.row.filter((x) => !x.blank).map((x) => x.num).concat(ans.num);
          const d = t.slice(1).map((v, i) => v - t[i]);
          const r = t.slice(1).map((v, i) => v / t[i]);
          const ok = d.every((x) => x === d[0]) || r.every((x) => x === r[0]) ||
            d.slice(1).map((v, i) => v - d[i]).every((x) => x === 1) ||
            d.every((x, i) => x === d[i % 2]) ||
            t.slice(2).every((v, i) => v === t[i] + t[i + 1]) ||
            t.every((v) => Number.isInteger(Math.sqrt(v)) && Math.sqrt(v) === Math.sqrt(t[0]) + t.indexOf(v));
          if (!ok) bad(`${topic}/${age} ${id}: 規律對不上`, q);
          // 錯誤選項不能也符合同一個規律
        }
        if (q.row && q.row.some((x) => x.img)) {
          const seq = q.row.filter((x) => !x.blank).map((x) => x.img);
          const full = [...seq, ans.img];
          const ok = [2, 3, 4].some((p) => full.length >= p * 2 - 1 && full.every((v, i) => v === full[i % p]) && new Set(full.slice(0, p)).size > 1);
          if (!ok) bad('圖片規律對不上', q);
        }
        // 英文：答案文字一定要在選項裡只出現一次
        if (topic === 'english' && ans.text && q.options.filter((o) => o.text === ans.text).length !== 1) bad('英文答案重複', q);
      }
    }
  }
}
console.log(`出了 ${total} 題，${fails.length ? `${fails.length} 個問題` : '沒有問題'}`);
fails.forEach((f) => console.log(' - ' + f));
process.exit(fails.length ? 1 : 0);
