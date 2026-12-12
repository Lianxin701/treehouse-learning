// 玩法：拖曳選答案 —— 把正確的卡片拖進虛線框（點一下也可以）。
// 題目格式：
// { "type": "choose",
//   "visual":   { "img": "apple", "groups": [2, 3], "op": "+" },   ← 圖片算式（可省略）
//               { "img": "apple", "groups": [5], "remove": 2 }     ← 拿走幾個（減法）
//   "equation": "2 + 3 = ?",      ← 問號的位置會變成放答案的框（可省略）
//   "options":  [ {"num": 4}, {"num": 5}, {"img": "circle"} ... ],
//   "answer":   1,                ← 正確答案是 options 的第幾個（從 0 開始）
//   "prompt": "...", "say": "..." }

import { h, esc, img, itemHTML, visualHTML, shuffle, shake } from '../ui.js';
import { makeDraggable } from '../drag.js';
import * as sound from '../sound.js';

export default function chooseGame(stage, q, ctx) {
  const dots = q.dots ?? ctx.age === '3-5';
  let locked = false;

  if (q.visual) stage.appendChild(h(visualHTML(q.visual)));

  const slotHTML = `<div class="slot${q.equation ? '' : ' big'}" data-drop="slot" aria-label="答案放這裡"><img class="hand" src="${img('ui-hand')}" alt=""></div>`;
  let slotHost;
  if (q.equation) {
    const [before, after = ''] = q.equation.split('?');
    slotHost = h(`<div class="equation">${before ? `<span>${esc(before)}</span>` : ''}${slotHTML}${after ? `<span>${esc(after)}</span>` : ''}</div>`);
  } else {
    slotHost = h(`<div class="slot-wrap">${slotHTML}</div>`);
  }
  stage.appendChild(slotHost);
  const slot = slotHost.querySelector('.slot');

  const opts = h('<div class="options"></div>');
  const correctItem = q.options[q.answer];
  const tiles = [];

  for (const item of shuffle(q.options)) {
    const t = h(`<div class="tile" tabindex="0" role="button">${itemHTML(item, { dots })}</div>`);
    const isRight = item === correctItem;
    const tryIt = () => {
      if (locked) return;
      if (isRight) {
        locked = true;
        tiles.forEach((x) => { x.dataset.locked = '1'; x.classList.remove('hint'); });
        slot.replaceChildren(t);
        sound.pop();
        ctx.correct();
      } else {
        shake(t);
        t.classList.add('out');
        t.dataset.locked = '1';
        const tries = ctx.wrong();
        if (tries >= 2) tiles.find((x) => x.dataset.right === '1')?.classList.add('hint');
      }
    };
    if (isRight) t.dataset.right = '1';
    makeDraggable(t, { onDrop: (zone) => { if (zone === slot) tryIt(); }, onTap: tryIt });
    tiles.push(t);
    opts.appendChild(t);
  }
  stage.appendChild(opts);
  return { destroy() { locked = true; } };
}
