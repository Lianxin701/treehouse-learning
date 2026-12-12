// 多人模式的設定畫面：人數、玩法、每位玩家的角色和年齡、坐法、主題。

import { h, esc, img, shake } from './ui.js';
import { speak } from './speech.js';
import * as sound from './sound.js';

/** 每位玩家可以選的角色，每個角色有自己的顏色 */
export const CHARACTERS = [
  { char: 'bear',     name: '小熊',   color: '#e8944a', light: '#ffe6c7' },
  { char: 'bunny',    name: '小兔',   color: '#e0788c', light: '#fde1e6' },
  { char: 'turtle',   name: '小烏龜', color: '#5f9f54', light: '#dff0d6' },
  { char: 'owl',      name: '貓頭鷹', color: '#8270c4', light: '#e8e3f8' },
  { char: 'hedgehog', name: '小刺蝟', color: '#a0714a', light: '#f1e4d4' },
  { char: 'piggy',    name: '小豬',   color: '#d86f8f', light: '#fde3ea' },
];

const AGE_SHORT = { '3-5': '小小班', '6-8': '低年級', '9-10': '中年級' };

const prefersTouch = () => window.matchMedia('(pointer: coarse)').matches;

// 記住上一次的設定，再玩一次時不用重選
const last = {
  players: [{ c: 0, age: '6-8' }, { c: 1, age: '6-8' }],
  seat: null,
};

export function showMultiSetup({ config, mount, onBack, onStart, defaultAge }) {
  if (defaultAge && !last.touched) last.players.forEach((p) => { p.age = defaultAge; });
  if (!last.seat) last.seat = prefersTouch() ? 'face' : 'side';
  const players = last.players;

  const s = h(`
    <section class="screen setup">
      <div class="screen-head">
        <button class="btn icon-btn back" type="button" aria-label="上一頁"><img src="${img('ui-back')}" alt=""></button>
        <h2 class="screen-title">一起玩</h2>
      </div>

      <div class="setup-row">
        <span class="setup-label">幾個人？</span>
        <div class="seg">
          <button class="btn seg-btn on" type="button">2 人</button>
          <button class="btn seg-btn locked" type="button" data-soon="三個人">3 人</button>
          <button class="btn seg-btn locked" type="button" data-soon="四個人">4 人</button>
        </div>
      </div>
      <div class="setup-row">
        <span class="setup-label">怎麼玩？</span>
        <div class="seg">
          <button class="btn seg-btn on" type="button">比賽</button>
          <button class="btn seg-btn locked" type="button" data-soon="合作">合作</button>
        </div>
      </div>

      <div class="player-cards"></div>

      <div class="setup-row">
        <span class="setup-label">怎麼坐？</span>
        <div class="seg seat">
          <button class="btn seg-btn" type="button" data-seat="face"><img src="${img('ui-face')}" alt="">面對面</button>
          <button class="btn seg-btn" type="button" data-seat="side"><img src="${img('ui-side')}" alt="">坐旁邊</button>
        </div>
      </div>
      <p class="setup-hint">面對面：平板平放在中間，對面那一半會倒過來。坐旁邊：一起看電腦，可以用鍵盤（玩家 1 按 1–4，玩家 2 按 7–0）。</p>

      <div class="setup-row">
        <span class="setup-label">玩什麼？</span>
      </div>
      <div class="choice-grid topics-start"></div>
    </section>`);

  s.querySelector('.back').addEventListener('click', () => { sound.tap(); onBack(); });

  s.querySelectorAll('.seg-btn.locked').forEach((b) => b.addEventListener('click', () => {
    sound.wrong(); shake(b); speak(`${b.dataset.soon}的玩法還在準備中喔`);
  }));

  // 坐法
  const seatBtns = s.querySelectorAll('[data-seat]');
  const paintSeat = () => seatBtns.forEach((b) => b.classList.toggle('on', b.dataset.seat === last.seat));
  seatBtns.forEach((b) => b.addEventListener('click', () => {
    last.seat = b.dataset.seat; sound.tap(); paintSeat();
    speak(last.seat === 'face' ? '面對面坐' : '坐在旁邊');
  }));
  paintSeat();

  // 玩家卡片
  const cards = s.querySelector('.player-cards');
  players.forEach((p, i) => {
    const card = h(`
      <div class="card player-card">
        <div class="pc-title">玩家 ${i + 1}</div>
        <button class="pc-char" type="button" aria-label="換角色"><img alt=""><span class="pc-name"></span><small>點我換角色</small></button>
        <div class="seg ages">
          ${Object.entries(AGE_SHORT).map(([id, n]) => `<button class="btn seg-btn" type="button" data-age="${id}">${n}</button>`).join('')}
        </div>
      </div>`);
    const paint = () => {
      const c = CHARACTERS[p.c];
      card.style.setProperty('--pc', c.color);
      card.style.setProperty('--pl', c.light);
      card.querySelector('.pc-char img').src = img(c.char);
      card.querySelector('.pc-name').textContent = c.name;
      card.querySelectorAll('[data-age]').forEach((b) => b.classList.toggle('on', b.dataset.age === p.age));
    };
    card.querySelector('.pc-char').addEventListener('click', () => {
      // 換成下一個別人沒有用的角色
      let n = p.c;
      do { n = (n + 1) % CHARACTERS.length; } while (players.some((o) => o !== p && o.c === n));
      p.c = n; sound.pop(); paint();
      speak(CHARACTERS[n].name);
    });
    card.querySelectorAll('[data-age]').forEach((b) => b.addEventListener('click', () => {
      p.age = b.dataset.age; last.touched = true; sound.tap(); paint();
      speak(AGE_SHORT[p.age]);
    }));
    paint();
    cards.appendChild(card);
  });

  // 主題（只列出已經做好的）
  const grid = s.querySelector('.topics-start');
  for (const t of config.topics.filter((x) => x.ready)) {
    const b = h(`
      <button class="card choice" type="button" style="--c:${esc(t.color)}">
        <img src="${img(t.char)}" alt="">
        <span>${esc(t.name)}</span>
        <small>開始比賽</small>
      </button>`);
    b.addEventListener('click', () => {
      sound.tap();
      onStart({
        topic: t,
        seat: last.seat,
        players: players.map((p, i) => ({ ...CHARACTERS[p.c], age: p.age, index: i })),
      });
    });
    grid.appendChild(b);
  }

  mount(s);
  speak('一起玩！選好角色和年齡，再選要玩什麼');
}
