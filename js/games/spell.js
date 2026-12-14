// 玩法：拼字 —— 依序點選字母（英文）或注音符號，拼出正確答案。
// 題目格式：
// { "type": "spell", "lang": "en",
//   "word": "banana",                      ← 要拼的單字（英文）；注音題則是一串注音符號，例如 "ㄆㄧㄥˊㄍㄨㄛˇ"
//   "hint": { "img": "banana" },           ← 上面顯示的提示（圖片或文字，可省略）
//   "extra": 2,                            ← 多放幾個干擾的字母／符號（預設 2）
//   "prompt": "...", "say": "..." }
// 點到「下一個」該放的字才會放進格子；點錯會抖一下，錯兩次後會閃出正確的那一個。

import { h, esc, itemHTML, shuffle, shake } from '../ui.js';
import * as sound from '../sound.js';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const ZHUYIN = [...'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ', 'ˊ', 'ˇ', 'ˋ'];

export default function spellGame(stage, q, ctx) {
  const symbols = [...q.word];
  const pool = q.lang === 'zh' ? ZHUYIN : LETTERS;
  const extras = shuffle(pool.filter((c) => !symbols.includes(c))).slice(0, q.extra ?? 2);
  let next = 0;
  let locked = false;

  if (q.hint) stage.appendChild(h(`<div class="spell-hint">${itemHTML(q.hint)}</div>`));
  const row = h(`<div class="spell-slots" aria-label="拼出答案">${symbols.map(() => '<div class="slot spell-slot"></div>').join('')}</div>`);
  const slots = [...row.children];
  stage.appendChild(row);

  const opts = h('<div class="options spell-tiles"></div>');
  const tiles = [];
  for (const ch of shuffle([...symbols, ...extras])) {
    const t = h(`<div class="tile spell-tile${q.lang === 'zh' ? ' zh' : ''}" tabindex="0" role="button" aria-label="${esc(ch)}">${itemHTML({ text: ch })}</div>`);
    const press = () => {
      if (locked || t.dataset.used) return;
      if (ch === symbols[next]) {
        t.dataset.used = '1';
        t.classList.add('out');
        tiles.forEach((x) => x.classList.remove('hint'));
        slots[next].appendChild(h(`<div class="tile fixed">${itemHTML({ text: ch })}</div>`));
        next += 1;
        sound.pop();
        if (next === symbols.length) { locked = true; ctx.correct(); }
      } else {
        shake(t);
        const tries = ctx.wrong();
        if (tries >= 2) tiles.find((x) => !x.dataset.used && x.getAttribute('aria-label') === symbols[next])?.classList.add('hint');
      }
    };
    t.addEventListener('click', press);
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } });
    tiles.push(t);
    opts.appendChild(t);
  }
  stage.appendChild(opts);
  return { destroy() { locked = true; } };
}
