// 單人練習：一輪 10 題，依表現自動調整難度（畫面上不顯示難度）。
//   連續答對 3 題 → 難一點；連續答錯 2 題 → 簡單一點。
//   「答對」指第一次就答對；答錯可以一直重試，第 2 次錯會出現提示。

import { h, esc, img, pick, shuffle, starBurst, praiseText, wait } from './ui.js';
import { speak, stopSpeaking } from './speech.js';
import * as sound from './sound.js';
import { getLevel, setLevel, recordAnswer, recordPlay, getSeen, markSeen, pickFresh, questionKey } from './settings.js';
import countGame from './games/count.js';
import chooseGame from './games/choose.js';
import matchGame from './games/match.js';

const GAMES = { count: countGame, choose: chooseGame, match: matchGame };
const ROUND_MAX = 10;
const PRAISE = ['好棒！', '答對了！', '你真厲害！', '太棒了！', '好聰明！', '做得好！'];

/**
 * questions（可省略）：直接給題目（親子時間的自訂題目），不從 data/ 讀，也不記住難度；
 *   這時一輪的題數 = 題目數（最多 10 題），依序出題。
 */
export async function startSolo(opts) {
  const { topic, age, mount, onHome, onTopics, onTopicsLabel } = opts;
  const custom = Array.isArray(opts.questions);
  let bank;
  if (custom) {
    bank = { questions: opts.questions };
  } else {
    try {
      bank = await fetch(`data/${topic.id}/${age.id}.json`, { cache: 'no-cache' }).then((r) => r.json());
    } catch {
      mount(h('<section class="screen loading">題目載入失敗，請重新整理頁面試試看。</section>'));
      return;
    }
  }
  const questions = bank.questions.filter((q) => GAMES[q.type]);
  if (!questions.length) {
    mount(h('<section class="screen loading">這一組還沒有題目喔。</section>'));
    return;
  }
  const ROUND = custom ? Math.min(questions.length, ROUND_MAX) : ROUND_MAX;
  const order = custom ? shuffle(questions) : null; // 自訂題目：每題都出到，順序打亂
  const levels = [...new Set(questions.map((q) => q.level || 1))].sort((a, b) => a - b);
  let level = custom ? levels[0] : Math.min(Math.max(getLevel(topic.id, age.id), levels[0]), levels[levels.length - 1]);
  let upStreak = 0;
  let downStreak = 0;
  const used = new Set();
  let index = 0;
  let game = null;
  let alive = true;

  const s = h(`
    <section class="screen play" style="--c:${esc(topic.color)}">
      <div class="play-top">
        <button class="btn icon-btn home" type="button" aria-label="回首頁"><img src="${img('ui-home')}" alt=""></button>
        <img class="guide-char" src="${img(topic.char)}" alt="${esc(topic.charName || '')}">
        <div class="progress" aria-label="進度">${'<i></i>'.repeat(ROUND)}</div>
      </div>
      <div class="prompt card">
        <div class="prompt-text${age.id === '3-5' ? ' small' : ''}"></div>
        <button class="btn listen-btn" type="button"><img src="${img('ui-listen')}" alt=""><span>再聽一次</span></button>
      </div>
      <div class="stage"></div>
    </section>`);
  const stage = s.querySelector('.stage');
  const promptText = s.querySelector('.prompt-text');
  const char = s.querySelector('.guide-char');
  const dots = [...s.querySelectorAll('.progress i')];

  const cleanup = () => { alive = false; game?.destroy?.(); stopSpeaking(); };
  mount(s, cleanup);

  s.querySelector('.home').addEventListener('click', () => { sound.tap(); onHome(); });
  let q = null;
  const sayPrompt = () => speak(q.say ?? q.prompt);
  s.querySelector('.listen-btn').addEventListener('click', sayPrompt);

  function animateChar(cls) {
    char.classList.remove('cheer', 'hmm');
    void char.offsetWidth;
    char.classList.add(cls);
  }

  // 題庫：記住最近出過哪些題目（存在這台裝置），下次優先出沒玩過的
  const bankKey = custom ? null : `${topic.id}/${age.id}`;
  const seen = bankKey ? getSeen(bankKey) : new Map();

  function nextQuestion() {
    if (order) return order[index];
    const atLevel = questions.filter((x) => (x.level || 1) === level);
    let pool = atLevel.filter((x) => !used.has(x));
    if (!pool.length) {
      atLevel.forEach((x) => used.delete(x));
      pool = atLevel;
    }
    return pickFresh(pool, seen);
  }

  function adjust(firstTry) {
    if (firstTry) {
      downStreak = 0;
      if (++upStreak >= 3) { upStreak = 0; level = levels[Math.min(levels.indexOf(level) + 1, levels.length - 1)]; }
    } else {
      upStreak = 0;
      if (++downStreak >= 2) { downStreak = 0; level = levels[Math.max(levels.indexOf(level) - 1, 0)]; }
    }
    if (!custom) setLevel(topic.id, age.id, level);
  }

  function show() {
    dots.forEach((d, i) => { d.className = i < index ? 'done' : i === index ? 'now' : ''; });
    q = nextQuestion();
    used.add(q);
    if (bankKey) {
      const k = questionKey(q);
      markSeen(bankKey, k);
      seen.set(k, seen.size + 1e6); // 這一輪裡也算「剛出過」
    }
    promptText.textContent = q.prompt;
    let attempts = 0;
    let finished = false;

    const ctx = {
      age: age.id,
      /** 遊戲判定答對時呼叫 */
      async correct() {
        if (finished || !alive) return;
        finished = true;
        const firstTry = attempts === 0;
        recordAnswer(topic.id, firstTry);
        adjust(firstTry);
        sound.correct();
        starBurst();
        const p = pick(PRAISE);
        praiseText(p);
        animateChar('cheer');
        speak(p);
        await wait(1700);
        if (!alive) return;
        game?.destroy?.();
        index += 1;
        if (index >= ROUND) finish(); else show();
      },
      /** 遊戲判定答錯時呼叫；回傳目前錯了幾次（遊戲可以在第 2 次時給提示） */
      wrong() {
        if (finished) return attempts;
        attempts += 1;
        sound.wrong();
        animateChar('hmm');
        speak('再試一次');
        return attempts;
      },
      speakPrompt: sayPrompt,
    };

    stage.replaceChildren();
    game = GAMES[q.type](stage, q, ctx) || null;
    setTimeout(() => { if (alive && !finished) sayPrompt(); }, 350);
  }

  function finish() {
    recordPlay(topic.id);
    sound.fanfare();
    starBurst(16);
    const f = h(`
      <section class="screen finish">
        <img class="hero" src="${img(topic.char)}" alt="">
        <h2>全部完成了！</h2>
        <p>你好認真，${esc(topic.charName || '')}覺得你好棒！</p>
        <div class="row">
          <button class="btn primary again" type="button"><img src="${img('ui-again')}" alt="" width="40" height="40">再玩一次</button>
          <button class="btn topics" type="button"><img src="${img('ui-grid')}" alt="" width="40" height="40">${esc(onTopicsLabel || '換一個')}</button>
          <button class="btn home" type="button"><img src="${img('ui-home')}" alt="" width="40" height="40">回首頁</button>
        </div>
      </section>`);
    mount(f, () => stopSpeaking());
    speak(`全部完成了！你好認真，${topic.charName || ''}覺得你好棒！`);
    f.querySelector('.again').addEventListener('click', () => { sound.tap(); startSolo(opts); });
    f.querySelector('.topics').addEventListener('click', () => { sound.tap(); onTopics(); });
    f.querySelector('.home').addEventListener('click', () => { sound.tap(); onHome(); });
  }

  show();
}
