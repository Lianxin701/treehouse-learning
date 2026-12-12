// 玩法：拖曳數數 —— 把正確數量的東西拖進籃子，再按「好了」。
// 題目格式：
// { "type": "count", "item": "apple", "count": 3,
//   "start": 0,   ← 籃子裡一開始就有幾個（可省略）
//   "extra": 2,   ← 旁邊多放幾個當干擾（可省略）
//   "prompt": "...", "say": "..." }

import { h, img, itemHTML, shake, zhNum } from '../ui.js';
import { makeDraggable } from '../drag.js';
import { speak } from '../speech.js';
import * as sound from '../sound.js';

export default function countGame(stage, q, ctx) {
  const start = q.start || 0;
  const extra = q.extra ?? (ctx.age === '3-5' ? 2 : 3);
  const movable = Math.max(q.count - start, 0) + extra;

  const board = h(`
    <div class="count-board">
      <div class="pile" data-drop="pile" aria-label="這裡的東西"></div>
      <div class="basket" data-drop="basket" aria-label="籃子"></div>
    </div>`);
  const actions = h(`
    <div class="count-actions">
      <button class="btn good done-btn" type="button"><img src="${img('ui-check')}" alt="">好了</button>
    </div>`);
  const pile = board.querySelector('.pile');
  const basket = board.querySelector('.basket');
  const tileHTML = itemHTML({ img: q.item });
  let locked = false;

  for (let i = 0; i < start; i++) {
    basket.appendChild(h(`<div class="tile fixed" data-locked="1">${tileHTML}</div>`));
  }

  const inBasket = () => basket.querySelectorAll('.tile').length;

  function moveTo(tile, place) {
    if (locked || tile.parentElement === place) return;
    place.appendChild(tile);
    sound.pop();
    if (place === basket) speak(zhNum(inBasket())); // 邊放邊數：一、二、三……
  }

  for (let i = 0; i < movable; i++) {
    const t = h(`<div class="tile" tabindex="0" role="button" aria-label="拿起來">${tileHTML}</div>`);
    pile.appendChild(t);
    makeDraggable(t, {
      onDrop: (zone) => {
        if (zone === basket) moveTo(t, basket);
        else if (zone === pile) moveTo(t, pile);
      },
      onTap: () => moveTo(t, t.parentElement === pile ? basket : pile),
    });
  }

  actions.querySelector('button').addEventListener('click', () => {
    if (locked) return;
    const n = inBasket();
    if (n === q.count) {
      locked = true;
      board.querySelectorAll('.tile').forEach((t) => { t.dataset.locked = '1'; });
      ctx.correct();
      return;
    }
    shake(basket);
    const tries = ctx.wrong();
    if (tries >= 2) {
      // 分成兩段固定的句子，才能事先錄成音檔（見 data/voice-lines.json）
      speak([['zh', `籃子裡現在有${zhNum(n, true)}個`], ['zh', `我們要${zhNum(q.count, true)}個喔`]], { interrupt: false });
    }
  });

  stage.append(board, actions);
  return { destroy() { locked = true; } };
}
