// 玩法：配對連連看 —— 從左邊拉一條線到右邊配對的那一個（或先點一個、再點另一個）。
// 題目格式：
// { "type": "match",
//   "pairs": [
//     [ {"img": "cat", "say": "cat"}, {"text": "cat", "lang": "en", "say": "cat"} ],
//     [ {"letter": "A", "say": "A"},  {"letter": "a", "say": "a"} ]
//   ],
//   "prompt": "...", "say": "..." }
// 項目上的 "say" 會在點到時念出來（預設英文；"sayLang": "zh" 改念中文）。

import { h, itemHTML, shuffle, shake } from '../ui.js';
import { speak } from '../speech.js';
import * as sound from '../sound.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export default function matchGame(stage, q, ctx) {
  const board = h(`
    <div class="match-board">
      <svg class="match-lines" aria-hidden="true"></svg>
      <div class="match-col left"></div>
      <div class="match-col right"></div>
    </div>`);
  const svg = board.querySelector('svg');
  const cols = { left: board.querySelector('.left'), right: board.querySelector('.right') };
  const nodes = [];
  const done = []; // 已配對好的 [左, 右]
  let selected = null;
  let locked = false;

  const say = (item) => { if (item.say) speak([[item.sayLang || 'en', item.say]]); };

  function makeNode(item, side, pairId) {
    const cls = item.letter ? ' letter' : item.lang === 'en' ? ' en' : '';
    const n = h(`<div class="node${cls}" tabindex="0" role="button">${itemHTML(item)}</div>`);
    n._item = item; n._side = side; n._pair = pairId;
    nodes.push(n);
    return n;
  }

  const pairs = q.pairs.map((p, i) => ({ l: p[0], r: p[1], i }));
  shuffle(pairs).forEach((p) => cols.left.appendChild(makeNode(p.l, 'left', p.i)));
  shuffle(pairs).forEach((p) => cols.right.appendChild(makeNode(p.r, 'right', p.i)));

  /* ---- 線 ---- */
  function anchor(n) {
    const b = board.getBoundingClientRect();
    const r = n.getBoundingClientRect();
    return { x: (n._side === 'left' ? r.right + 3 : r.left - 3) - b.left, y: r.top + r.height / 2 - b.top };
  }
  function line(cls, a, bxy) {
    const l = document.createElementNS(SVG_NS, 'line');
    l.setAttribute('class', cls);
    set(l, a, bxy);
    svg.appendChild(l);
    return l;
  }
  function set(l, a, b) {
    l.setAttribute('x1', a.x); l.setAttribute('y1', a.y);
    l.setAttribute('x2', b.x); l.setAttribute('y2', b.y);
  }
  function redraw() {
    svg.querySelectorAll('.ok').forEach((l) => l.remove());
    done.forEach(([a, b]) => line('ok', anchor(a), anchor(b)));
  }
  const ro = new ResizeObserver(redraw);
  ro.observe(board);

  function select(n) {
    selected?.classList.remove('selected');
    selected = n;
    n?.classList.add('selected');
  }

  function tryPair(a, b) {
    if (locked || a._matched || b._matched) return;
    if (a._side === b._side) { select(b); return; }
    select(null);
    const [L, R] = a._side === 'left' ? [a, b] : [b, a];
    if (L._pair === R._pair) {
      L._matched = R._matched = true;
      L.classList.add('matched'); R.classList.add('matched');
      done.push([L, R]);
      line('ok', anchor(L), anchor(R));
      sound.pop();
      say(R._item.say ? R._item : L._item);
      if (done.length === pairs.length) { locked = true; setTimeout(() => ctx.correct(), 500); }
    } else {
      const bad = line('bad', anchor(L), anchor(R));
      setTimeout(() => bad.remove(), 600);
      shake(L); shake(R);
      const tries = ctx.wrong();
      if (tries >= 2) {
        const partner = nodes.find((n) => n !== a && n._pair === a._pair);
        partner.classList.add('hint');
        setTimeout(() => partner.classList.remove('hint'), 2500);
      }
    }
  }

  /* ---- 手指 / 滑鼠：拉線或點選 ---- */
  for (const n of nodes) {
    let drag = null;
    n.addEventListener('pointerdown', (e) => {
      if (locked || n._matched || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { n.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器 */ }
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, live: null };
      say(n._item);
    });
    n.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 10) return;
      const b = board.getBoundingClientRect();
      const end = { x: e.clientX - b.left, y: e.clientY - b.top };
      if (!drag.live) { drag.live = line('live', anchor(n), end); n.classList.add('selected'); }
      else set(drag.live, anchor(n), end);
    });
    const finish = (e, cancelled) => {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = !!drag.live;
      drag.live?.remove();
      drag = null;
      if (cancelled) { if (selected !== n) n.classList.remove('selected'); return; }
      if (moved) {
        if (selected !== n) n.classList.remove('selected');
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.node');
        if (target && target !== n && nodes.includes(target)) tryPair(n, target);
        return;
      }
      // 點一下
      if (selected === n) select(null);
      else if (selected && selected._side !== n._side) tryPair(selected, n);
      else select(n);
    };
    n.addEventListener('pointerup', (e) => finish(e, false));
    n.addEventListener('pointercancel', (e) => finish(e, true));
    n.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (n._matched || locked) return;
      say(n._item);
      if (selected && selected !== n && selected._side !== n._side) tryPair(selected, n);
      else select(selected === n ? null : n);
    });
  }

  stage.appendChild(board);
  return { destroy() { locked = true; ro.disconnect(); } };
}
