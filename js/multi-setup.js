// 多人模式的設定畫面：人數、玩法、每位玩家的角色和年齡、坐法、主題。

import { h, esc, img } from './ui.js';
import { speak } from './speech.js';
import * as sound from './sound.js';
import { CHARACTERS } from './characters.js';
import { getSets } from './settings.js';
import { setToTopic } from './sets.js';

export { CHARACTERS };

const AGE_SHORT = { '3-5': '小小班', '6-8': '低年級', '9-10': '中年級', '11-13': '高年級' };

const prefersTouch = () => window.matchMedia('(pointer: coarse)').matches;

// 記住上一次的設定，再玩一次時不用重選
const last = {
  count: 2,          // 幾個人：2–4
  mode: 'race',      // race 比賽／coop 合作
  players: [{ c: 0, age: '6-8' }, { c: 1, age: '6-8' }, { c: 2, age: '6-8' }, { c: 3, age: '6-8' }],
  seat: null,
};
const KEY_HINT = ['1–4', '7–0', 'Q W E R', 'U I O P'];
const ZH_COUNT = { 2: '兩個人', 3: '三個人', 4: '四個人' };

export function showMultiSetup({ config, mount, onBack, onStart, defaultAge }) {
  if (defaultAge && !last.touched) last.players.forEach((p) => { p.age = defaultAge; });
  if (!last.seat) last.seat = prefersTouch() ? 'face' : 'side';
  const players = last.players;
  const active = () => players.slice(0, last.count);

  const s = h(`
    <section class="screen setup">
      <div class="screen-head">
        <button class="btn icon-btn back" type="button" aria-label="上一頁"><img src="${img('ui-back')}" alt=""></button>
        <h2 class="screen-title">一起玩</h2>
      </div>

      <div class="setup-row">
        <span class="setup-label">幾個人？</span>
        <div class="seg count">
          <button class="btn seg-btn" type="button" data-count="2">2 人</button>
          <button class="btn seg-btn" type="button" data-count="3">3 人</button>
          <button class="btn seg-btn" type="button" data-count="4">4 人</button>
        </div>
      </div>
      <div class="setup-row">
        <span class="setup-label">怎麼玩？</span>
        <div class="seg mode">
          <button class="btn seg-btn" type="button" data-mode="race">比賽</button>
          <button class="btn seg-btn" type="button" data-mode="coop">合作</button>
        </div>
      </div>
      <p class="setup-hint mode-hint"></p>

      <div class="player-cards"></div>

      <div class="setup-row">
        <span class="setup-label">怎麼坐？</span>
        <div class="seg seat">
          <button class="btn seg-btn" type="button" data-seat="face"><img src="${img('ui-face')}" alt="">面對面</button>
          <button class="btn seg-btn" type="button" data-seat="side"><img src="${img('ui-side')}" alt="">坐旁邊</button>
        </div>
      </div>
      <p class="setup-hint seat-hint"></p>

      <div class="setup-row">
        <span class="setup-label">玩什麼？</span>
      </div>
      <div class="choice-grid topics-start"></div>
    </section>`);

  s.querySelector('.back').addEventListener('click', () => { sound.tap(); onBack(); });

  // 人數
  const countBtns = s.querySelectorAll('[data-count]');
  const paintCount = () => {
    countBtns.forEach((b) => b.classList.toggle('on', +b.dataset.count === last.count));
    const keys = active().map((p, i) => `玩家 ${i + 1} 按 ${KEY_HINT[i]}`).join('、');
    s.querySelector('.seat-hint').textContent = last.count > 2
      ? `面對面：平板平放在中間，兩邊各坐 ${last.count === 3 ? '1–2' : '2'} 人，對面那一排會倒過來。坐旁邊：一起看螢幕，可以用鍵盤（${keys}）。`
      : `面對面：平板平放在中間，對面那一半會倒過來。坐旁邊：一起看電腦，可以用鍵盤（${keys}）。`;
  };
  countBtns.forEach((b) => b.addEventListener('click', () => {
    last.count = +b.dataset.count; sound.tap();
    // 新加入的玩家不要和別人撞角色
    active().forEach((p, i) => {
      if (active().some((o, j) => j < i && o.c === p.c)) {
        let n = 0;
        while (active().some((o) => o !== p && o.c === n)) n += 1;
        p.c = n;
      }
    });
    paintCount(); paintCards();
    speak(ZH_COUNT[last.count]);
  }));

  // 比賽／合作
  const modeBtns = s.querySelectorAll('[data-mode]');
  const paintMode = () => {
    modeBtns.forEach((b) => b.classList.toggle('on', b.dataset.mode === last.mode));
    s.querySelector('.mode-hint').textContent = last.mode === 'coop'
      ? '合作：每個人答自己的題目，大家都答對了才換下一題，一起收集星星。'
      : '比賽：同時出題，先答對的人得分。';
  };
  modeBtns.forEach((b) => b.addEventListener('click', () => {
    last.mode = b.dataset.mode; sound.tap(); paintMode();
    speak(last.mode === 'coop' ? '合作' : '比賽');
  }));
  paintMode();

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
  function paintCards() {
    cards.replaceChildren();
    cards.dataset.n = last.count;
    active().forEach((p, i) => {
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
        do { n = (n + 1) % CHARACTERS.length; } while (active().some((o) => o !== p && o.c === n));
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
  }
  paintCards();
  paintCount();

  // 主題（只列出已經做好的）
  const grid = s.querySelector('.topics-start');
  // 親子時間裡爸爸媽媽出的題目組也可以拿來比賽
  for (const t of [...config.topics.filter((x) => x.ready), ...getSets().map(setToTopic)]) {
    const b = h(`
      <button class="card choice" type="button" style="--c:${esc(t.color)}">
        <img src="${img(t.char)}" alt="">
        <span>${esc(t.name)}</span>
        <small>${t.questions ? `${esc(t.sub)}・爸爸媽媽出的題` : '開始'}</small>
      </button>`);
    b.addEventListener('click', () => {
      sound.tap();
      onStart({
        topic: t,
        seat: last.seat,
        mode: last.mode,
        players: active().map((p, i) => ({ ...CHARACTERS[p.c], age: p.age, index: i })),
      });
    });
    grid.appendChild(b);
  }

  mount(s);
  speak('一起玩！選好角色和年齡，再選要玩什麼');
}
