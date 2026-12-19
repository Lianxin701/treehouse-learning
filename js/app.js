// 主程式：主畫面 → 選模式 → 選年齡 → 選主題 → 開始玩

import { h, esc, img, shake } from './ui.js';
import { speak, stopSpeaking } from './speech.js';
import * as sound from './sound.js';
import { isMuted, setMuted } from './settings.js';
import { startSolo } from './solo.js';
import { showMultiSetup } from './multi-setup.js';
import { startDuel } from './duel.js';
import { showParentKids, parentGate, showParentAdmin, showSetEditor } from './parent.js';
import { setToTopic } from './sets.js';

const app = document.getElementById('app');
let config = null;          // data/topics.json
let current = null;         // 目前畫面的清理函式
const choice = { age: null, topic: null };
let editingId = null;       // 親子時間：正在編輯哪一組題目（null = 新的一組）

function mount(el, cleanup) {
  current?.();
  current = cleanup || null;
  app.replaceChildren(el);
  window.scrollTo(0, 0);
}

/* ---------- 靜音按鈕 ---------- */
const muteBtn = document.getElementById('mute');
function paintMute() {
  muteBtn.querySelector('img').src = img(isMuted() ? 'ui-sound-off' : 'ui-sound-on');
  muteBtn.setAttribute('aria-label', isMuted() ? '打開聲音' : '靜音');
  muteBtn.setAttribute('aria-pressed', String(isMuted()));
}
muteBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  if (isMuted()) stopSpeaking(); else sound.tap();
  paintMute();
});
paintMute();
window.addEventListener('mutechange', paintMute);

// iOS 等裝置：第一次碰觸畫面時喚醒音訊
window.addEventListener('pointerdown', sound.unlockAudio, { once: true });

/* ---------- 簡單的「上一頁」支援 ---------- */
function go(screen, push = true) {
  if (push) history.pushState({ screen }, '');
  ({
    home: showHome, age: showAge, topic: showTopics, year: showYear, sentence: showSentence, multi: showMulti,
    parent: showParent, 'parent-admin': showAdmin, 'parent-edit': showEditor,
  }[screen] || showHome)();
}
window.addEventListener('popstate', (e) => go(e.state?.screen || 'home', false));

function header(title, back) {
  const el = h(`
    <div class="screen-head">
      <button class="btn icon-btn" type="button" aria-label="上一頁"><img src="${img('ui-back')}" alt=""></button>
      <h2 class="screen-title">${esc(title)}</h2>
    </div>`);
  el.querySelector('button').addEventListener('click', () => { sound.tap(); back(); });
  return el;
}

function choiceCard({ title, sub, image, color, locked, onPick }) {
  const el = h(`
    <button class="card choice${locked ? ' locked' : ''}" type="button" style="${color ? `--c:${esc(color)}` : ''}">
      ${locked ? '<span class="soon">即將推出</span>' : ''}
      <img src="${img(image)}" alt="">
      <span>${esc(title)}</span>
      ${sub ? `<small>${esc(sub)}</small>` : ''}
    </button>`);
  el.addEventListener('click', () => {
    if (locked) {
      sound.wrong();
      shake(el);
      speak(`${title}還在準備中，下次再來玩喔`);
      return;
    }
    sound.tap();
    onPick();
  });
  return el;
}

/* ---------- 首頁：選模式 ---------- */
function showHome() {
  const s = h(`
    <section class="screen home">
      <div class="home-hero">
        <div class="friends">
          ${config.topics.map((t) => `<img src="${img(t.char)}" alt="">`).join('')}
        </div>
        <h1>小樹屋學習遊戲</h1>
        <p>一起玩、一起學！</p>
      </div>
      <div class="choice-grid"></div>
    </section>`);
  const grid = s.querySelector('.choice-grid');
  for (const m of config.modes) {
    grid.appendChild(choiceCard({
      title: m.name, sub: m.sub, image: m.img, color: m.color, locked: !m.ready,
      onPick: () => { speak(m.name); go({ multi: 'multi', parent: 'parent', sentence: 'sentence' }[m.id] || 'age'); },
    }));
  }
  mount(s);
}

/* ---------- 選年齡 ---------- */
function showAge() {
  if (!config) return;
  const s = h('<section class="screen"><div class="choice-grid"></div></section>');
  s.prepend(header('你幾歲呢？', () => history.back()));
  const grid = s.querySelector('.choice-grid');
  for (const a of config.ages) {
    grid.appendChild(choiceCard({
      title: a.name, sub: a.range, image: a.img, color: a.color,
      onPick: () => { choice.age = a; speak(`${a.name}，${a.range.replace('–', '到').replace(/\s/g, '')}`); go('topic'); },
    }));
  }
  mount(s);
  speak('你幾歲呢？');
}

/* ---------- 選主題 ---------- */
function showTopics() {
  if (!choice.age) return go('age', false);
  const s = h('<section class="screen"><div class="choice-grid topics"></div></section>');
  s.prepend(header('想玩什麼呢？', () => history.back()));
  const grid = s.querySelector('.choice-grid');
  for (const base of config.topics) {
    // 有些主題在不同年齡有不同的名稱（例如高年級的「注音國字」叫「國語」）
    const t = { ...base, ...(base.byAge?.[choice.age.id] || {}) };
    grid.appendChild(choiceCard({
      title: t.name, sub: t.sub, image: t.char, color: t.color, locked: !t.ready,
      onPick: () => { choice.topic = t; go('year'); },
    }));
  }
  mount(s);
  speak('想玩什麼呢？');
}

/* ---------- 選歲數（每個分類各自選，決定從哪個難度開始） ---------- */
function showYear() {
  if (!choice.age || !choice.topic) return go('age', false);
  const t = choice.topic;
  const s = h('<section class="screen"><div class="choice-grid"></div></section>');
  s.prepend(header('你幾歲呢？', () => history.back()));
  const grid = s.querySelector('.choice-grid');
  const years = choice.age.years;
  for (const y of years) {
    grid.appendChild(choiceCard({
      title: `${y} 歲`, image: choice.age.img, color: choice.age.color,
      onPick: () => { speak(`${y}歲`); play(t, y); },
    }));
  }
  mount(s);
  speak('你幾歲呢？');
}

/* ---------- 句子學習：選程度（初階 / 中階 / 高階），一關 15 題 ---------- */
const SENTENCE_TIERS = [
  { id: 'basic', name: '初階', sub: '句子附中文單字', img: 'sprout', color: '#e8f4dc' },
  { id: 'mid', name: '中階', sub: '只註解較難的字', img: 'sapling', color: '#fff1cf' },
  { id: 'high', name: '高階', sub: '全英文', img: 'big-tree', color: '#e3e6f7' },
];
function showSentence() {
  const s = h('<section class="screen"><div class="choice-grid"></div></section>');
  s.prepend(header('句子學習：選程度', () => history.back()));
  const grid = s.querySelector('.choice-grid');
  const topic = { id: 'sentence', name: '句子學習', char: 'bunny', charName: '小兔', color: '#e3f1e0' };
  for (const t of SENTENCE_TIERS) {
    grid.appendChild(choiceCard({
      title: t.name, sub: t.sub, image: t.img, color: t.color,
      onPick: () => {
        speak(t.name);
        mount(h('<section class="screen loading">準備中……</section>'));
        startSolo({ topic, age: { id: t.id }, round: 15, mount, onHome: goHome, onTopics: () => showSentence() });
      },
    }));
  }
  mount(s);
  speak('選一個程度');
}

/* ---------- 開始玩 ---------- */
function play(topic, year) {
  const loading = h('<section class="screen loading">準備中……</section>');
  mount(loading);
  startSolo({
    topic,
    age: choice.age,
    year,
    years: choice.age.years,
    nextAge: config.ages[config.ages.indexOf(choice.age) + 1]?.id || null,
    mount,
    onHome: goHome,
    onTopics: () => showTopics(),
  });
}

/* ---------- 多人：設定 → 比賽 ---------- */
function showMulti() {
  if (!config) return;
  showMultiSetup({
    config,
    mount,
    defaultAge: choice.age?.id,
    onBack: () => history.back(),
    onStart: (opts) => duel(opts),
  });
}

function duel(opts) {
  mount(h('<section class="screen loading">準備中……</section>'));
  startDuel({ ...opts, mount, onHome: goHome, onAgain: () => duel(opts) });
}

/* ---------- 親子時間：孩子選題目組；家長專區（出題、學習紀錄） ---------- */
function showParent() {
  if (!config) return;
  showParentKids({
    mount,
    onBack: () => history.back(),
    onPlay: (set) => playSet(set, showParent, '換一組'),
    onAdmin: () => parentGate({ host: app, onPass: () => go('parent-admin') }),
  });
}

function showAdmin() {
  if (!config) return;
  // 用「上一頁／下一頁」回到這裡時也要先過家長關卡
  parentGate({
    host: app,
    onCancel: () => history.back(),
    onPass: () => showParentAdmin({
      mount,
      config,
      onBack: () => history.back(),
      onPlay: (set) => playSet(set, showAdmin, '回家長專區'),
      onEdit: (id) => { editingId = id; go('parent-edit'); },
    }),
  });
}

function showEditor() {
  if (!config) return;
  parentGate({
    host: app,
    onCancel: () => history.back(),
    onPass: () => showSetEditor({ mount, setId: editingId, onDone: () => history.back() }),
  });
}

function playSet(set, back, backLabel) {
  mount(h('<section class="screen loading">準備中……</section>'));
  startSolo({
    topic: setToTopic(set),
    age: { id: set.age },
    questions: set.questions,
    mount,
    onHome: goHome,
    onTopics: back,
    onTopicsLabel: backLabel,
  });
}

function goHome() {
  stopSpeaking();
  history.replaceState({ screen: 'home' }, '');
  showHome();
}

/* ---------- 啟動 ---------- */
async function init() {
  try {
    config = await fetch('data/topics.json', { cache: 'no-cache' }).then((r) => r.json());
  } catch {
    app.replaceChildren(h('<section class="screen loading">載入失敗，請重新整理頁面試試看。</section>'));
    return;
  }
  history.replaceState({ screen: 'home' }, '');
  showHome();
}
init();
