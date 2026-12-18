// 多人比賽：同一台裝置分割畫面。
//  - 每個人答「自己年齡」的題目，同時出題，先答對的人得分
//    （年齡一樣的玩家拿到同一題）
//  - 答錯的人這一題暫停 2 秒（避免亂按），之後可以再試
//  - 共 10 題，最後顯示名次，每個人都會拿到一個鼓勵稱號
//  - 語音：每題自動念「年紀最小那位」的題目（大家年齡一樣就是共用的那題）；
//    中間的「再聽一次」重念這一段；年齡不同時，每人區塊另有自己的「聽」按鈕
//  - 觸控用 pointerdown，多位玩家同時按都會各自反應；電腦可用鍵盤
//  - 2–4 人：3、4 人時畫面切成上下兩排（面對面時上排倒過來）
//  - 合作（mode: 'coop'）：每個人答自己的題目，大家都答對了才換下一題；
//    沒有名次，第一次就答對會幫大家拿一顆星星，答錯兩次會提示正確答案

import { h, esc, img, itemHTML, speakBadge, bindSpeak, visualHTML, rowHTML, starBurst, wait } from './ui.js';
import { speak, stopSpeaking } from './speech.js';
import * as sound from './sound.js';
import { isMuted, setMuted } from './settings.js';
import { pickRound } from './quiz.js';

const ROUND = 10;
const LOCK_MS = 2000;
const AGE_ORDER = ['3-5', '6-8', '9-10', '11-13'];
/** 每位玩家的按鍵：玩家 1 用 1–4，玩家 2 用 7–0（之後的玩家 3、4 先預留） */
const KEYS = [['1', '2', '3', '4'], ['7', '8', '9', '0'], ['q', 'w', 'e', 'r'], ['u', 'i', 'o', 'p']];

export async function startDuel({ topic, players, seat, mode = 'race', mount, onHome, onAgain }) {
  const coop = mode === 'coop';
  // 每個年齡各挑一組 10 題；同年齡的玩家共用同一組（年齡依小到大排，ages[0] 是最小的）
  const ages = AGE_ORDER.filter((a) => players.some((p) => p.age === a));
  const rounds = new Map();
  try {
    if (topic.questions) {
      // 親子時間的自訂題目：不分年齡，大家答同一組
      const shared = pickRound(topic.questions, ages[0], ROUND);
      ages.forEach((a) => rounds.set(a, shared));
    } else {
      await Promise.all(ages.map(async (a) => {
        const bank = await fetch(`data/${topic.id}/${a}.json`, { cache: 'no-cache' }).then((r) => r.json());
        rounds.set(a, pickRound(bank.questions, a, ROUND, `${topic.id}/${a}`));
      }));
    }
  } catch {
    mount(h('<section class="screen loading">題目載入失敗，請重新整理頁面試試看。</section>'));
    return;
  }
  const total = Math.min(...[...rounds.values()].map((r) => r.length));
  const mixed = ages.length > 1 && !topic.questions; // 年齡不同、題目也不同
  const showKeys = window.matchMedia('(hover: hover)').matches || seat === 'side';

  let alive = true;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (alive) fn(); }, ms); timers.add(t); };

  const ps = players.map((p, i) => ({
    ...p, i, score: 0, wrong: 0, times: [], lockedUntil: 0, zone: null, q: null, done: false, tries: 0,
  }));
  /** 念某位玩家的題目；年齡不同時先說是誰的題目 */
  const sayFor = (p) => {
    const say = typeof p.q.say === 'string' ? [['zh', p.q.say]] : p.q.say;
    const same = ps.filter((o) => o.age === p.age).map((o) => o.name).join('和');
    return mixed ? [['zh', `${same}的題目：`], ...say] : say;
  };
  const youngest = () => ps.find((p) => p.age === ages[0]);

  const root = h(`<section class="duel seat-${seat} players-${ps.length}${ps.length > 2 ? ' many' : ''}${coop ? ' coop' : ''}"></section>`);
  ps.forEach((p) => {
    p.zone = h(`
      <div class="zone p${p.i}" style="--pc:${esc(p.color)};--pl:${esc(p.light)}">
        <div class="zone-inner">
          <div class="zone-head">
            <img class="zone-char" src="${img(p.char)}" alt="">
            <span class="zone-name">${esc(p.name)}</span>
            ${mixed ? `<button class="btn zone-listen" type="button" aria-label="聽我的題目"><img src="${img('ui-listen')}" alt=""><span>聽</span></button>` : ''}
            <span class="zone-score" aria-label="分數"><img src="${img('star')}" alt=""><b>0</b></span>
          </div>
          <div class="zone-body"></div>
        </div>
        <div class="zone-lock" hidden><span>等一下下⋯</span><i></i></div>
        <div class="zone-done" hidden><img src="${img('ui-check')}" alt=""><span>答對了！</span><small>等等好朋友</small></div>
      </div>`);
    p.zone.querySelector('.zone-listen')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (p.q) speak(sayFor(p));
    });
    root.appendChild(p.zone);
  });
  const center = h(`
    <div class="duel-center">
      <button class="btn icon-btn d-home" type="button" aria-label="離開比賽"><img src="${img('ui-home')}" alt=""></button>
      <button class="btn d-listen" type="button"><img src="${img('ui-listen')}" alt=""><span>再聽一次</span></button>
      <span class="d-count">1/${total}</span>
      ${coop ? `<span class="d-team" aria-label="大家的星星"><img src="${img('star')}" alt=""><b>0</b></span>` : ''}
      <button class="btn icon-btn d-mute" type="button" aria-label="靜音"><img alt=""></button>
    </div>`);
  root.insertBefore(center, ps[1].zone);
  let teamStars = 0;

  document.body.classList.add('duel-mode');
  const onKey = (e) => handleKey(e);
  const cleanup = () => {
    alive = false;
    timers.forEach(clearTimeout);
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('duel-mode');
    window.dispatchEvent(new Event('mutechange'));
    stopSpeaking();
  };
  mount(root, cleanup);
  document.addEventListener('keydown', onKey);

  /* ---- 中間的按鈕 ---- */
  const muteImg = center.querySelector('.d-mute img');
  const paintMute = () => { muteImg.src = img(isMuted() ? 'ui-sound-off' : 'ui-sound-on'); };
  paintMute();
  center.querySelector('.d-mute').addEventListener('click', () => {
    setMuted(!isMuted()); if (isMuted()) stopSpeaking(); else sound.tap(); paintMute();
  });
  let playing = false; // 正在出題中（倒數和結算時是 false）
  // 自動念＆「再聽一次」：念年紀最小那位的題目
  const sayMain = () => { if (playing) speak(sayFor(youngest())); };
  center.querySelector('.d-listen').addEventListener('click', sayMain);
  center.querySelector('.d-home').addEventListener('click', () => {
    sound.tap();
    const dlg = h(`
      <div class="duel-dialog">
        <div class="card">
          <p>要離開比賽嗎？</p>
          <div class="row">
            <button class="btn good stay" type="button">繼續玩</button>
            <button class="btn leave" type="button">離開</button>
          </div>
        </div>
      </div>`);
    dlg.querySelector('.stay').addEventListener('click', () => { sound.tap(); dlg.remove(); });
    dlg.querySelector('.leave').addEventListener('click', () => { sound.tap(); onHome(); });
    root.appendChild(dlg);
  });

  /* ---- 一題 ---- */
  let qi = 0;
  let solved = false;
  let shownAt = 0;

  function questionHTML(p) {
    const q = p.q;
    const showDots = p.age === '3-5';
    let visual = '';
    if (q.show) visual = `<div class="show-item${q.show.letter ? ' letter' : ''}${q.show.lang === 'en' ? ' en' : ''}">${itemHTML(q.show)}</div>`;
    else if (q.visual) visual = visualHTML(q.visual);
    if (q.row) visual += rowHTML(q.row);
    const eq = q.equation
      ? `<div class="zone-eq">${esc(q.equation).replace('?', '<b class="qbox">?</b>')}</div>` : '';
    const opts = q.options.map((o, k) => `
      <button class="opt${o.lang === 'en' ? ' en' : ''}${o.letter ? ' letter' : ''}" type="button" data-k="${k}">
        ${itemHTML(o, { dots: showDots })}${speakBadge(o)}
        ${showKeys ? `<kbd>${KEYS[p.i][k].toUpperCase()}</kbd>` : ''}
      </button>`).join('');
    return `
      <div class="zone-prompt${showDots ? ' small' : ''}">${esc(q.prompt)}</div>
      <div class="zone-visual">${visual}${eq}</div>
      <div class="zone-options n${q.options.length}">${opts}</div>`;
  }

  function showQuestion() {
    playing = true;
    solved = false;
    shownAt = performance.now();
    center.querySelector('.d-count').textContent = `${qi + 1}/${total}`;
    ps.forEach((p) => {
      p.q = rounds.get(p.age)[qi];
      p.lockedUntil = 0;
      p.done = false;
      p.tries = 0;
      p.zone.querySelector('.zone-lock').hidden = true;
      p.zone.querySelector('.zone-done').hidden = true;
      const body = p.zone.querySelector('.zone-body');
      body.innerHTML = questionHTML(p);
      bindSpeak(body);
      body.querySelectorAll('.opt').forEach((b) => {
        // pointerdown：手指一碰就算，多根手指同時按也能各自反應
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); answer(p, +b.dataset.k); });
        b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); answer(p, +b.dataset.k); } });
      });
    });
    sayMain();
  }

  function answer(p, k) {
    if (!alive || solved || !playing || p.done) return;
    const now = performance.now();
    if (now < p.lockedUntil) return;
    const btn = p.zone.querySelector(`.opt[data-k="${k}"]`);
    if (!btn || btn.classList.contains('out')) return;

    if (coop) { answerCoop(p, k, btn, now); return; }

    if (k === p.q.answer) {
      solved = true;
      p.score += 1;
      p.times.push(now - shownAt);
      p.zone.querySelector('.zone-score b').textContent = p.score;
      sound.correct();
      starBurst(10, p.zone);
      p.zone.classList.add('win');
      ps.forEach((o) => {
        o.zone.querySelector(`.opt[data-k="${o.q.answer}"]`)?.classList.add('right');
        o.zone.querySelector('.zone-lock').hidden = true;
        if (o !== p) o.zone.classList.add('lose');
      });
      speak(`${p.name}答對了！`);
      later(() => {
        ps.forEach((o) => o.zone.classList.remove('win', 'lose'));
        qi += 1;
        if (qi >= total) finish(); else showQuestion();
      }, 2200);
    } else {
      p.wrong += 1;
      sound.wrong();
      btn.classList.add('out');
      p.lockedUntil = now + LOCK_MS;
      const lock = p.zone.querySelector('.zone-lock');
      lock.hidden = false;
      const bar = lock.querySelector('i');
      bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
      later(() => { if (!solved) lock.hidden = true; }, LOCK_MS);
    }
  }

  /** 合作：每個人都要答對自己的題目；第一次就答對幫大家拿一顆星星 */
  function answerCoop(p, k, btn, now) {
    if (k === p.q.answer) {
      p.done = true;
      p.times.push(now - shownAt);
      btn.classList.add('right');
      if (p.tries === 0) {
        p.score += 1;
        teamStars += 1;
        center.querySelector('.d-team b').textContent = teamStars;
        p.zone.querySelector('.zone-score b').textContent = p.score;
      }
      sound.correct();
      starBurst(8, p.zone);
      p.zone.classList.add('win');
      const waiting = ps.some((o) => !o.done);
      const done = p.zone.querySelector('.zone-done');
      done.querySelector('small').hidden = !waiting;
      later(() => { if (p.done) done.hidden = false; }, 500);
      if (waiting) { speak(`${p.name}答對了！`); return; }
      solved = true;
      speak('大家都答對了！');
      later(() => {
        ps.forEach((o) => o.zone.classList.remove('win'));
        qi += 1;
        if (qi >= total) finish(); else showQuestion();
      }, 2000);
    } else {
      p.wrong += 1;
      p.tries += 1;
      sound.wrong();
      btn.classList.add('out');
      // 錯兩次：輕輕提示正確答案（合作不比快，只要短暫停一下避免亂按）
      if (p.tries >= 2) p.zone.querySelector(`.opt[data-k="${p.q.answer}"]`)?.classList.add('nudge');
      p.lockedUntil = now + 1000;
    }
  }

  function handleKey(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    ps.forEach((p) => {
      const k = KEYS[p.i].indexOf(key);
      if (k >= 0 && playing && k < p.q.options.length) { e.preventDefault(); answer(p, k); }
    });
  }

  /* ---- 結算：名次＋每個人都有鼓勵 ---- */
  function awards() {
    const avg = (p) => (p.times.length ? p.times.reduce((a, b) => a + b, 0) / p.times.length : Infinity);
    const list = [
      { name: '最快手', text: '你的手好快！', score: (p) => (p.times.length ? -avg(p) : -Infinity) },
      { name: '最細心', text: '你看得好仔細！', score: (p) => -p.wrong },
      { name: '最勇敢', text: '你一直勇敢地試！', score: (p) => p.score + p.wrong },
      { name: '好夥伴', text: '跟你一起玩好開心！', score: () => 0 },
    ];
    const got = new Map();
    for (const a of list) {
      const free = ps.filter((p) => !got.has(p));
      if (!free.length) break;
      free.sort((x, y) => a.score(y) - a.score(x));
      got.set(free[0], a);
    }
    ps.forEach((p) => { if (!got.has(p)) got.set(p, list[list.length - 1]); });
    return got;
  }

  function finish() {
    playing = false;
    if (coop) { finishCoop(); return; }
    const got = awards();
    const sorted = [...ps].sort((a, b) => b.score - a.score);
    const rankOf = (p) => 1 + sorted.filter((o) => o.score > p.score).length;
    const top = sorted.filter((p) => rankOf(p) === 1);

    sound.fanfare();
    ps.forEach((p) => {
      const r = rankOf(p);
      const a = got.get(p);
      p.zone.querySelector('.zone-lock').hidden = true;
      p.zone.querySelector('.zone-body').innerHTML = `
        <div class="zone-result">
          <div class="rank r${r}">第 ${r} 名</div>
          <div class="award"><img src="${img(r === 1 ? 'star' : 'heart')}" alt="">${esc(a.name)}</div>
          <p>${esc(a.text)}</p>
          <p class="got">答對 ${p.score} 題</p>
        </div>`;
      p.zone.querySelector('.zone-char').classList.add('cheer');
      starBurst(8, p.zone);
    });
    center.innerHTML = `
      <button class="btn primary d-again" type="button"><img src="${img('ui-again')}" alt="">再玩</button>
      <button class="btn d-home2" type="button"><img src="${img('ui-home')}" alt="">首頁</button>`;
    center.querySelector('.d-again').addEventListener('click', () => { sound.tap(); onAgain(); });
    center.querySelector('.d-home2').addEventListener('click', () => { sound.tap(); onHome(); });

    // 拆成固定的短句，才能事先錄成音檔（見 data/voice-lines.json）
    const parts = [['zh', '比賽結束！']];
    if (top.length === ps.length) parts.push(['zh', '平手！']);
    else top.forEach((p) => parts.push(['zh', `${p.name}得到第一名！`]));
    ps.forEach((p) => parts.push(['zh', `${p.name}是${got.get(p).name}`]));
    parts.push(['zh', '大家都好棒！']);
    speak(parts);
  }

  function finishCoop() {
    const got = awards();
    sound.fanfare();
    ps.forEach((p) => {
      const a = got.get(p);
      p.zone.querySelector('.zone-lock').hidden = true;
      p.zone.querySelector('.zone-done').hidden = true;
      p.zone.querySelector('.zone-body').innerHTML = `
        <div class="zone-result">
          <div class="rank r1">一起完成了！</div>
          <div class="award"><img src="${img('heart')}" alt="">${esc(a.name)}</div>
          <p>${esc(a.text)}</p>
          <p class="got">幫大家拿到 ${p.score} 顆星星</p>
        </div>`;
      p.zone.querySelector('.zone-char').classList.add('cheer');
      starBurst(8, p.zone);
    });
    center.innerHTML = `
      <span class="d-team big" aria-label="大家的星星"><img src="${img('star')}" alt=""><b>${teamStars}</b></span>
      <button class="btn primary d-again" type="button"><img src="${img('ui-again')}" alt="">再玩</button>
      <button class="btn d-home2" type="button"><img src="${img('ui-home')}" alt="">首頁</button>`;
    center.querySelector('.d-again').addEventListener('click', () => { sound.tap(); onAgain(); });
    center.querySelector('.d-home2').addEventListener('click', () => { sound.tap(); onHome(); });
    const parts = [['zh', '一起完成了！'], ['zh', `大家一共拿到${teamStars}顆星星`]];
    ps.forEach((p) => parts.push(['zh', `${p.name}是${got.get(p).name}`]));
    parts.push(['zh', '大家都好棒！']);
    speak(parts);
  }

  /* ---- 開場倒數 ---- */
  const cd = h('<div class="countdown" aria-hidden="true"></div>');
  root.appendChild(cd);
  for (const t of ['3', '2', '1']) {
    cd.innerHTML = `<b>${t}</b>`;
    sound.tap();
    await wait(700);
    if (!alive) return;
  }
  cd.innerHTML = '<b class="go">開始！</b>';
  sound.pop();
  await wait(500);
  if (!alive) return;
  cd.remove();
  showQuestion();
}
