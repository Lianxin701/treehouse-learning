// 畫面小工具：建立元素、畫出題目裡的「項目」、答對的星星動畫。

import { sayEn } from './speech.js';

export const img = (name) => `assets/img/${name}.svg`;

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 從 HTML 字串建立元素 */
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 0–10 的中文數字。measure=true 時用在「幾個」前面（2 念成「兩」） */
export const zhNum = (n, measure = false) =>
  (measure && n === 2 ? '兩' : ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'][n]) ?? String(n);

export const pick =(arr) => arr[Math.floor(Math.random() * arr.length)];

/**
 * 把題庫裡的一個「項目」變成 HTML。項目可以是：
 *   { "img": "cat" }            圖片（assets/img/cat.svg）
 *   { "num": 3 }                數字（小小班會在下面加點點）
 *   { "text": "cat" }           文字（"lang": "en" 會用英文字體）
 *   { "letter": "A" }           字母
 *   { "color": "#e5533d" }      色塊
 */
export function itemHTML(item, { dots = false } = {}) {
  if (item.img) return `<img src="${img(esc(item.img))}" alt="${esc(item.alt || item.say || '')}" draggable="false">`;
  if (item.num != null) {
    if (!dots || item.num > 10) return `<span>${esc(item.num)}</span>`;
    return `<span class="num"><span>${esc(item.num)}</span><span class="dots">${'<b></b>'.repeat(item.num)}</span></span>`;
  }
  if (item.color) return `<span class="swatch" style="background:${esc(item.color)}" aria-label="${esc(item.say || '')}"></span>`;
  if (item.letter) return `<span>${esc(item.letter)}</span>`;
  const text = String(item.text ?? '');
  // 比較長的中文（例如「先洗手」）字小一點，免得卡片撐太大
  const len = [...text].length;
  return `<span${len > 6 ? ' class="txt-xl"' : len > 3 ? ' class="txt-l"' : ''}>${esc(text)}</span>`;
}

/** 找規律用的一排東西：{ "blank": true } 的位置畫成問號框（比賽畫面用） */
export function rowHTML(row) {
  return `<div class="seq small">${row.map((it) => (it.blank ? '<b class="qbox">?</b>' : `<div class="seq-item">${itemHTML(it)}</div>`)).join('')}</div>`;
}

/** 用圖片表示算式：{ img, groups: [2, 3], op: "+" }，或 { img, groups: [5], remove: 2 } */
export function visualHTML(v) {
  const groups = v.groups || [1];
  const parts = groups.map((n, gi) => {
    const isLast = gi === groups.length - 1;
    const imgs = Array.from({ length: n }, (_, i) => {
      const gone = v.remove && isLast && i >= n - v.remove;
      return `<img src="${img(esc(v.img))}" alt=""${gone ? ' class="gone"' : ''}>`;
    }).join('');
    return `<div class="group">${imgs}</div>`;
  });
  return `<div class="visual" aria-hidden="true">${parts.join(`<span class="op">${esc(v.op || '+')}</span>`)}</div>`;
}

/** 答對時從畫面中間噴出星星（傳入 host 就只在那個區塊裡噴） */
export function starBurst(count = 10, host = null) {
  const layer = h(`<div class="burst${host ? ' local' : ''}" aria-hidden="true"></div>`);
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const d = 140 + Math.random() * 160;
    const s = h(`<img src="${img(i % 3 ? 'star' : 'heart')}" alt="">`);
    s.style.setProperty('--x', `${Math.cos(a) * d}px`);
    s.style.setProperty('--y', `${Math.sin(a) * d}px`);
    s.style.setProperty('--r', `${Math.random() * 300 - 150}deg`);
    s.style.animationDelay = `${Math.random() * 0.12}s`;
    layer.appendChild(s);
  }
  (host || document.body).appendChild(layer);
  setTimeout(() => layer.remove(), 1300);
}

export function praiseText(text) {
  const p = h(`<div class="praise" aria-hidden="true">${esc(text)}</div>`);
  document.body.appendChild(p);
  setTimeout(() => p.remove(), 1250);
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 讓元素抖一下（答錯時的溫和提示） */
export function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

/** 英文選項角落的 🔊：只念出來、不算作答，可以重複聽 */
export function speakBadge(item) {
  if (item.lang !== 'en') return '';
  return `<span class="say-btn" role="button" tabindex="0" aria-label="聽念法" data-say="${esc(item.say || item.text)}">🔊</span>`;
}

/** 讓選項裡的 🔊 可以點（不會觸發作答或拖曳） */
export function bindSpeak(root) {
  root.querySelectorAll('.say-btn').forEach((b) => {
    const go = (e) => { e.preventDefault(); e.stopPropagation(); sayEn(b.dataset.say); };
    b.addEventListener('pointerdown', go);
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') go(e); });
  });
}
