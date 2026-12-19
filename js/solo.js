// 單人練習：一輪 10 題，依表現自動調整難度（畫面上不顯示難度）。
//   連續答對 3 題 → 難一點；連續答錯 2 題 → 簡單一點。
//   「答對」指第一次就答對；答錯可以一直重試，第 2 次錯會出現提示。

import { h, esc, img, pick, shuffle, starBurst, praiseText, wait } from './ui.js';
import { speak, stopSpeaking } from './speech.js';
import * as sound from './sound.js';
import { getLevel, setLevel, recordAnswer, recordPlay, getSeen, markSeen, pickFresh, questionKey, dueReview, recordResult, tickQuestion, skillOf } from './settings.js';
import { wantsHints, hintHTML } from './hints.js';
import { hasGen, generate } from './gen.js';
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
  // 歲數：決定起始難度（組內第 n 個歲數 → 第 n 級），表現好可以一路往上，
  // 超過這一組的第 3 級就接下一組（nextAge）的第 1、2 級題目（記成第 4、5 級）。
  const years = opts.years || [];
  const yi = Math.max(0, years.indexOf(opts.year));
  const startLevel = years.length ? Math.min(yi + 1, 3) : 1;
  const floorLevel = Math.max(1, startLevel - 1);
  const levelKey = opts.year ? `${age.id}@${opts.year}` : age.id; // 進度分歲數記
  const nextAge = opts.nextAge || null;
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
  let allQ = bank.questions;
  if (!custom && nextAge) {
    try {
      const nb = await fetch(`data/${topic.id}/${nextAge}.json`, { cache: 'no-cache' }).then((r) => r.json());
      allQ = allQ.concat(nb.questions.filter((q) => (q.level || 1) <= 2).map((q) => ({ ...q, level: (q.level || 1) + 3, up: true })));
    } catch { /* 下一組載入失敗就只用這一組 */ }
  }
  const questions = allQ.filter((q) => GAMES[q.type]);
  if (!questions.length) {
    mount(h('<section class="screen loading">這一組還沒有題目喔。</section>'));
    return;
  }
  const ROUND = custom ? Math.min(questions.length, ROUND_MAX) : (opts.round || ROUND_MAX);
  const order = custom ? shuffle(questions) : null; // 自訂題目：每題都出到，順序打亂
  const levels = [...new Set(questions.map((q) => q.level || 1))].sort((a, b) => a - b);
  const minLv = custom ? levels[0] : Math.max(floorLevel, levels[0]);
  let level = custom ? levels[0] : Math.min(Math.max(getLevel(topic.id, levelKey, startLevel), minLv), levels[levels.length - 1]);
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
        <span class="review-tag" hidden>再練一次</span>
        <div class="prompt-text${age.id === '3-5' ? ' small' : ''}"></div>
        <button class="btn listen-btn" type="button"><img src="${img('ui-listen')}" alt=""><span>再聽一次</span></button>
      </div>
      <div class="stage"></div>
    </section>`);
  const stage = s.querySelector('.stage');
  const promptText = s.querySelector('.prompt-text');
  const reviewTag = s.querySelector('.review-tag');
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

  // 題庫：記住出過哪些題目（存在這台裝置），答對過的不再出；答錯的隔幾題再出來複習
  const bankKey = custom ? null : `${topic.id}/${age.id}`;
  const seen = bankKey ? getSeen(bankKey) : new Map();
  const canGen = !custom && hasGen(topic.id, age.id);
  // 第 4、5 級的題目來自下一組，程式出題也用下一組的
  const genFor = (lv) => (lv > 3 ? { a: nextAge, l: lv - 3 } : { a: age.id, l: lv });
  const reviewed = new Set(); // 這一輪已經複習過的（一輪裡同一題只複習一次）

  function genGen(lv, skill) {
    const { a, l } = genFor(lv);
    if (!a || !hasGen(topic.id, a)) return null;
    const g = generate(topic.id, a, l, skill);
    return g && lv > 3 ? { ...g, level: g.level + 3, up: true } : g;
  }

  /** 程式出一題這一組還沒出過的題目 */
  function freshGenerated(lv, skill = null) {
    for (let i = 0; i < 25; i++) {
      const g = genGen(lv, skill);
      if (g && !seen.has(questionKey(g))) return g;
    }
    return genGen(lv, skill);
  }

  /** 有要複習的題目就回傳 { q, reviewOf }；第 1 次複習出原題，之後出同題型的新題目 */
  function reviewQuestion() {
    if (!bankKey) return null;
    const due = dueReview(bankKey).filter((m) => !reviewed.has(m.k));
    if (!due.length) return null;
    // 每 3 題最多 1 題複習；如果要複習的很多，就多一點
    const slot = index % 3 === 2 || (due.length >= 4 && index % 2 === 1);
    if (!slot) return null;
    const m = due[0];
    reviewed.add(m.k);
    if (m.ok === 0) return { q: m.q, reviewOf: m.k };
    if (m.skill.startsWith('gen:') && canGen) {
      const g = freshGenerated(m.q.level || level, m.skill.slice(4));
      if (g) return { q: g, reviewOf: m.k };
    }
    const same = questions.filter((x) => skillOf(x) === m.skill && !seen.has(questionKey(x)));
    return { q: same.length ? pickFresh(same, seen) : m.q, reviewOf: m.k };
  }

  function nextQuestion() {
    if (order) return { q: order[index] };
    const r = reviewQuestion();
    if (r) return r;
    const atLevel = questions.filter((x) => (x.level || 1) === level);
    let pool = atLevel.filter((x) => !used.has(x));
    if (!pool.length) {
      atLevel.forEach((x) => used.delete(x));
      pool = atLevel;
    }
    const unseen = pool.filter((x) => !seen.has(questionKey(x)));
    // 能用程式出題的主題：題庫和程式出題輪流；題庫都玩過了就全部用程式出題
    if ((level > 3 ? hasGen(topic.id, nextAge) : canGen) && (!unseen.length || Math.random() < 0.5)) {
      const g = freshGenerated(level);
      if (g) return { q: g };
    }
    return { q: pickFresh(unseen.length ? unseen : pool, seen) };
  }

  function adjust(firstTry) {
    if (firstTry) {
      downStreak = 0;
      if (++upStreak >= 3) { upStreak = 0; level = levels[Math.min(levels.indexOf(level) + 1, levels.length - 1)]; }
    } else {
      upStreak = 0;
      if (++downStreak >= 2) { downStreak = 0; level = levels[Math.max(levels.indexOf(level) - 1, levels.indexOf(minLv))]; }
    }
    if (!custom) setLevel(topic.id, levelKey, level);
  }

  function show() {
    dots.forEach((d, i) => { d.className = i < index ? 'done' : i === index ? 'now' : ''; });
    const next = nextQuestion();
    q = next.q;
    const reviewOf = next.reviewOf || null;
    used.add(q);
    if (bankKey) {
      const k = questionKey(q);
      markSeen(bankKey, k);
      seen.set(k, seen.size + 1e6); // 這一輪裡也算「剛出過」
      tickQuestion(bankKey);
    }
    promptText.style.whiteSpace = '';
    if (!custom && wantsHints(topic.id, age.id)) promptText.innerHTML = hintHTML(q.prompt, q);
    else promptText.textContent = q.prompt;
    if (q.gloss?.length) {
      promptText.appendChild(h(`<span class="gloss">${q.gloss.map((g) => `<b>${esc(g.w)}</b> ${esc(g.zh)}`).join('　')}</span>`));
    }
    reviewTag.hidden = !reviewOf;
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
        if (bankKey) recordResult(bankKey, q, firstTry, reviewOf);
        if (!reviewOf) adjust(firstTry); // 複習題不影響難度
        sound.correct();
        starBurst();
        const p = pick(PRAISE);
        praiseText(p);
        animateChar('cheer');
        if (q.why) { // 答完說明原因（有 why 欄位的題目）
          promptText.style.whiteSpace = 'pre-line';
          promptText.textContent = q.why;
          speak(q.whySay ?? `${p}${q.why}`);
          await wait(Math.min(9000, 3000 + q.why.length * 160));
        } else {
          speak(p);
          await wait(1700);
        }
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
