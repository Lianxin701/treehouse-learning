// 親子時間（第 3 階段）
//  - 孩子看到的畫面：爸爸媽媽出好的題目組，點一組就開始玩（用單人練習的畫面）
//  - 家長專區（先答一題乘法，避免孩子誤闖）：
//      出題：自己寫題目（選答案、數一數），可以放圖片、標出正確答案
//      匯出／匯入：把題目組存成檔案，帶到另一台裝置
//      學習紀錄：各主題玩了幾次、第一次就答對的比例、目前難度
//      中文語音：選這台裝置上的中文聲音和速度（英文不受影響）
// 所有資料只存在這台裝置的瀏覽器（localStorage）。

import { h, esc, img, shake } from './ui.js';
import { speak, stopSpeaking, listZhVoices, hasRecordedZh, listPacks } from './speech.js';
import * as sound from './sound.js';
import { getSets, getSet, saveSet, deleteSet, getStats, getLevels, clearStats, missCounts, getVoicePref, setVoicePref } from './settings.js';
import { CHARACTERS } from './characters.js';
import {
  PICTURES, AGES, MAX_QUESTIONS, MAX_OPTIONS, pictureName,
  normalizeQuestion, normalizeSet, newId, setToTopic,
} from './sets.js';

let gatePassed = false; // 這次開網頁答對過一次就不用再答

function header(title, back) {
  const el = h(`
    <div class="screen-head">
      <button class="btn icon-btn" type="button" aria-label="上一頁"><img src="${img('ui-back')}" alt=""></button>
      <h2 class="screen-title">${esc(title)}</h2>
    </div>`);
  el.querySelector('button').addEventListener('click', () => { sound.tap(); back(); });
  return el;
}

/** 要按兩次才會執行的按鈕（刪除、清除用），不跳出瀏覽器的確認視窗 */
function twoStep(btn, label, confirmLabel, action) {
  let armed = false;
  let t = null;
  btn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      btn.textContent = confirmLabel;
      btn.classList.add('danger');
      t = setTimeout(() => { armed = false; btn.textContent = label; btn.classList.remove('danger'); }, 4000);
      return;
    }
    clearTimeout(t);
    action();
  });
}

/* ================= 孩子看到的畫面 ================= */
export function showParentKids({ mount, onBack, onPlay, onAdmin }) {
  const sets = getSets();
  const s = h(`
    <section class="screen parent-kids">
      <div class="choice-grid topics"></div>
      <div class="parent-foot">
        <button class="btn admin-btn" type="button"><img src="${img('ui-lock')}" alt="">家長專區：出題、看紀錄</button>
      </div>
    </section>`);
  s.prepend(header('親子時間', onBack));
  const grid = s.querySelector('.choice-grid');
  if (!sets.length) {
    grid.replaceWith(h(`
      <div class="card parent-empty">
        <img src="${img('mode-parent')}" alt="">
        <p>還沒有題目喔！</p>
        <small>請爸爸媽媽按下面的「家長專區」，幫你出幾題。</small>
      </div>`));
  }
  for (const set of sets) {
    const t = setToTopic(set);
    const b = h(`
      <button class="card choice" type="button" style="--c:${esc(t.color)}">
        <img src="${img(t.char)}" alt="">
        <span>${esc(set.name)}</span>
        <small>${esc(t.sub)}</small>
      </button>`);
    b.addEventListener('click', () => { sound.tap(); speak(set.name); onPlay(set); });
    grid.appendChild(b);
  }
  s.querySelector('.admin-btn').addEventListener('click', () => { sound.tap(); onAdmin(); });
  mount(s, stopSpeaking);
  speak(sets.length ? '親子時間！選一組爸爸媽媽出的題目' : '還沒有題目喔！請爸爸媽媽幫你出題');
}

/* ================= 家長關卡 ================= */
/** 先答一題乘法才能進家長專區；答對（或這次已經答對過）就呼叫 onPass */
export function parentGate({ host, onPass, onCancel }) {
  if (gatePassed) { onPass(); return; }
  const a = 12 + Math.floor(Math.random() * 8);
  const b = 3 + Math.floor(Math.random() * 7);
  const dlg = h(`
    <div class="parent-gate" role="dialog" aria-modal="true" aria-labelledby="gate-title">
      <form class="card">
        <h3 id="gate-title">家長專區</h3>
        <p>請爸爸媽媽回答：</p>
        <label class="gate-q"><span>${a} × ${b} =</span>
          <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="答案"></label>
        <p class="gate-msg" aria-live="polite"></p>
        <div class="row">
          <button class="btn good" type="submit">進入</button>
          <button class="btn cancel" type="button">取消</button>
        </div>
      </form>
    </div>`);
  const input = dlg.querySelector('input');
  dlg.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (Number(input.value.trim()) === a * b) {
      gatePassed = true;
      sound.tap();
      dlg.remove();
      onPass();
    } else {
      sound.wrong();
      shake(dlg.querySelector('.card'));
      dlg.querySelector('.gate-msg').textContent = '答案不對喔，再試一次。';
      input.select();
    }
  });
  dlg.querySelector('.cancel').addEventListener('click', () => { sound.tap(); dlg.remove(); onCancel?.(); });
  host.appendChild(dlg);
  stopSpeaking();
  input.focus();
}

/* ================= 家長專區 ================= */
export function showParentAdmin({ mount, config, onBack, onPlay, onEdit }) {
  const s = h(`
    <section class="screen parent-admin">
      <div class="panel card">
        <h3>我出的題目</h3>
        <p class="hint">孩子在「親子時間」會看到這些題目組，在「一起玩」也可以拿來比賽。</p>
        <ul class="set-list"></ul>
        <div class="row">
          <button class="btn primary new-set" type="button">＋ 新增一組題目</button>
          <button class="btn export" type="button">匯出成檔案</button>
          <label class="btn import">從檔案匯入<input type="file" accept=".json,application/json" hidden></label>
        </div>
        <p class="io-msg hint" aria-live="polite"></p>
      </div>
      <div class="panel card">
        <h3>學習紀錄</h3>
        <p class="hint">只算這台裝置。「第一次就答對」是沒有重試就答對的比例。</p>
        <div class="stats"></div>
        <div class="row"><button class="btn clear-stats" type="button">清除學習紀錄</button></div>
      </div>
      <div class="panel card voice-panel">
        <h3>中文語音</h3>
        <p class="hint">可以選「聲音角色」（和英文小鎮一樣的阿克老師、晨晨老師……），或這台裝置自己的中文聲音，按「試聽」聽聽看。英文的聲音不會改變。只影響這台裝置。</p>
        <div class="row voice-row">
          <label class="field"><span>聲音</span><select class="voice-select"></select></label>
          <label class="field"><span>速度</span><select class="rate-select">
            <option value="0.75">慢一點</option><option value="0.9">剛剛好</option><option value="1.05">快一點</option>
          </select></label>
          <button class="btn primary voice-try" type="button"><img src="${img('ui-listen')}" alt="" width="32" height="32">試聽</button>
        </div>
        <p class="hint voice-msg"></p>
      </div>
    </section>`);
  s.prepend(header('家長專區', onBack));
  const list = s.querySelector('.set-list');
  const ioMsg = s.querySelector('.io-msg');

  function paintSets() {
    const sets = getSets();
    list.replaceChildren();
    s.querySelector('.export').disabled = !sets.length;
    if (!sets.length) list.appendChild(h('<li class="hint">還沒有題目組。按「新增一組題目」開始出題吧！</li>'));
    for (const set of sets) {
      const c = CHARACTERS.find((x) => x.char === set.char) || CHARACTERS[0];
      const li = h(`
        <li class="set-row" style="--pl:${esc(c.light)}">
          <img src="${img(c.char)}" alt="">
          <div class="set-info"><b>${esc(set.name)}</b><small>${set.questions.length} 題・${esc(AGES[set.age])}</small></div>
          <div class="set-actions">
            <button class="btn play" type="button">試玩</button>
            <button class="btn edit" type="button">編輯</button>
            <button class="btn del" type="button">刪除</button>
          </div>
        </li>`);
      li.querySelector('.play').addEventListener('click', () => { sound.tap(); onPlay(set); });
      li.querySelector('.edit').addEventListener('click', () => { sound.tap(); onEdit(set.id); });
      twoStep(li.querySelector('.del'), '刪除', '確定刪除？', () => { deleteSet(set.id); paintSets(); });
      list.appendChild(li);
    }
  }

  s.querySelector('.new-set').addEventListener('click', () => { sound.tap(); onEdit(null); });

  // 匯出：下載一個 JSON 檔
  s.querySelector('.export').addEventListener('click', () => {
    const data = { app: 'treehouse-learning', kind: 'question-sets', version: 1, sets: getSets() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `treehouse-questions-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ioMsg.textContent = '已經下載題目檔，可以傳到另一台裝置再匯入。';
  });

  // 匯入：讀檔案、檢查每一題，名字一樣的題目組會另外存一份
  const fileInput = s.querySelector('.import input');
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > 512 * 1024) { ioMsg.textContent = '檔案太大了，不像是小樹屋的題目檔。'; return; }
    let data;
    try { data = JSON.parse(await file.text()); } catch { ioMsg.textContent = '讀不懂這個檔案，請選匯出的 .json 題目檔。'; return; }
    const raw = Array.isArray(data?.sets) ? data.sets : Array.isArray(data) ? data : [data];
    const existing = new Set(getSets().map((x) => x.id));
    let ok = 0;
    for (const r of raw.slice(0, 50)) {
      const set = normalizeSet(r);
      if (!set) continue;
      if (existing.has(set.id)) set.id = newId();
      existing.add(set.id);
      if (saveSet(set)) ok += 1;
    }
    const skipped = raw.length - ok;
    ioMsg.textContent = ok
      ? `匯入了 ${ok} 組題目。${skipped > 0 ? `有 ${skipped} 組格式不對，沒有匯入。` : ''}`
      : '這個檔案裡沒有可以用的題目組。';
    paintSets();
  });

  // 學習紀錄
  const statsBox = s.querySelector('.stats');
  function paintStats() {
    const stats = getStats();
    const levels = getLevels();
    const miss = missCounts();
    const topics = [
      ...config.topics.filter((t) => t.ready),
      { id: 'parent', name: '爸爸媽媽出的題', char: 'mode-parent' },
    ];
    const rows = topics.map((t) => {
      const st = stats[t.id];
      const lv = Object.keys(levels)
        .filter((k) => k.startsWith(`${t.id}/`))
        .map((k) => { const [a, y] = k.slice(t.id.length + 1).split('@'); return `${AGES[a] || a}${y ? ` ${y}歲` : ''} 第${levels[k]}級`; }).join('、');
      if (!st) return `<tr><th scope="row"><img src="${img(t.char)}" alt="">${esc(t.name)}</th><td colspan="5" class="none">還沒玩過</td></tr>`;
      const review = Object.keys(AGES).map((a) => miss[`${t.id}/${a}`] || 0).reduce((x, y) => x + y, 0);
      const pct = st.answered ? Math.round((st.correct / st.answered) * 100) : 0;
      return `
        <tr>
          <th scope="row"><img src="${img(t.char)}" alt="">${esc(t.name)}</th>
          <td data-label="玩完幾輪">${st.plays}</td>
          <td data-label="第一次就答對"><span class="bar"><i style="width:${pct}%"></i></span>${pct}%<small>（${st.correct}/${st.answered} 題）</small></td>
          <td data-label="目前難度">${esc(lv || '—')}</td>
          <td data-label="等著複習">${review ? `${review} 題` : '—'}</td>
          <td data-label="最近一次">${esc(st.last || '—')}</td>
        </tr>`;
    }).join('');
    statsBox.replaceChildren(h(`
      <table class="stats-table">
        <thead><tr><th>主題</th><th>玩完幾輪</th><th>第一次就答對</th><th>目前難度</th><th>等著複習</th><th>最近一次</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`));
  }
  const clearBtn = s.querySelector('.clear-stats');
  twoStep(clearBtn, '清除學習紀錄', '確定清除？（題目不會刪掉）', () => {
    clearStats();
    clearBtn.textContent = '清除學習紀錄';
    clearBtn.classList.remove('danger');
    paintStats();
  });

  /* ---- 中文語音 ---- */
  const vSel = s.querySelector('.voice-select');
  const rSel = s.querySelector('.rate-select');
  const vMsg = s.querySelector('.voice-msg');
  async function paintVoices() {
    const pref = getVoicePref();
    const list = listZhVoices();
    const recorded = await hasRecordedZh();
    const packList = await listPacks();
    const defP = packList[0]; // 預設角色排第一個（阿克老師）
    vSel.replaceChildren();
    vSel.appendChild(new Option(recorded ? '自動（用錄好的語音檔）' : defP?.recorded ? `自動（${defP.name}）` : '自動（挑最自然的聲音）', 'auto'));
    if (packList.length) {
      const g = document.createElement('optgroup');
      g.label = '聲音角色';
      packList.forEach((p) => g.appendChild(new Option(`${p.name}（${p.desc}）${p.recorded ? '' : '・還沒錄好'}`, `pack:${p.id}`)));
      vSel.appendChild(g);
    }
    if (list.length) {
      const g = document.createElement('optgroup');
      g.label = '這台裝置的聲音';
      list.forEach((v) => g.appendChild(new Option(`${v.name}${/tw|taiwan|台灣|臺灣/i.test(v.lang + v.name) ? '' : '（非台灣腔）'}`, v.voiceURI)));
      vSel.appendChild(g);
    }
    const values = [...vSel.options].map((o) => o.value);
    vSel.value = values.includes(pref.zhVoice) ? pref.zhVoice : 'auto';
    rSel.value = String([0.75, 0.9, 1.05].reduce((a, b) => (Math.abs(b - pref.zhRate) < Math.abs(a - pref.zhRate) ? b : a)));
    const notReady = packList.filter((p) => !p.recorded).map((p) => p.name);
    vMsg.textContent = [
      notReady.length ? `「${notReady.join('、')}」的音檔還沒錄好，選了會先用這台裝置的聲音念（錄音方法見 README）。` : '',
      '速度只影響這台裝置的聲音。',
      list.length ? '想要更自然的裝置聲音：電腦用 Edge 瀏覽器有「Natural」聲音；iPhone／iPad 到「設定 → 輔助使用 → 朗讀內容 → 聲音 → 中文（台灣）」下載「美佳（增強版）」。' : '這台裝置找不到國語聲音，可以到系統設定的「文字轉語音」下載中文（台灣）語音。',
    ].filter(Boolean).join('');
  }
  vSel.addEventListener('change', () => { setVoicePref({ zhVoice: vSel.value }); });
  rSel.addEventListener('change', () => { setVoicePref({ zhRate: +rSel.value }); });
  s.querySelector('.voice-try').addEventListener('click', () => {
    sound.tap();
    speak('你好！我們一起來玩吧。三加二，等於多少？');
  });
  paintVoices();
  // 有些瀏覽器的聲音清單要等一下才會出現
  window.speechSynthesis?.addEventListener?.('voiceschanged', paintVoices, { once: true });

  paintSets();
  paintStats();
  mount(s, stopSpeaking);
  stopSpeaking();
}

/* ================= 出題（編輯一組題目） ================= */

/** 存起來的題目 → 編輯中的樣子 */
function toDraft(q) {
  if (q.type === 'count') return { type: 'count', prompt: q.prompt, item: q.item, count: q.count, options: blankOptions(), answer: 0 };
  return {
    type: 'choose',
    prompt: q.prompt,
    pic: q.visual?.img || '',
    picCount: q.visual?.groups?.[0] || 1,
    options: q.options.map((o) => (o.img ? { kind: 'img', img: o.img, text: '' } : { kind: 'text', text: String(o.num ?? o.text ?? ''), img: '' })),
    answer: q.answer,
    item: 'apple', count: 3,
  };
}
const blankOptions = () => [{ kind: 'text', text: '', img: '' }, { kind: 'text', text: '', img: '' }, { kind: 'text', text: '', img: '' }];
const blankQuestion = () => ({ type: 'choose', prompt: '', pic: '', picCount: 1, options: blankOptions(), answer: 0, item: 'apple', count: 3 });

/** 編輯中的題目 → 存起來的格式；回傳 { q } 或 { error } */
function fromDraft(d) {
  if (d.type === 'count') {
    if (!d.item) return { error: '請選一張圖片。' };
    return { q: normalizeQuestion({ type: 'count', item: d.item, count: d.count, prompt: d.prompt }) };
  }
  if (!d.prompt.trim()) return { error: '請寫題目。' };
  const filled = d.options.map((o, i) => ({ o, i })).filter(({ o }) => (o.kind === 'img' ? o.img : o.text.trim()));
  if (filled.length < 2) return { error: '至少要有 2 個答案選項。' };
  const answer = filled.findIndex(({ i }) => i === d.answer);
  if (answer < 0) return { error: '請按 ✓ 標出正確答案（正確答案不能是空的）。' };
  const options = filled.map(({ o }) => (o.kind === 'img' ? { img: o.img } : { text: o.text }));
  const q = normalizeQuestion({
    type: 'choose', prompt: d.prompt, options, answer,
    visual: d.pic ? { img: d.pic, groups: [d.picCount] } : undefined,
  });
  return q ? { q } : { error: '這一題有地方沒填好。' };
}

/** 選圖片的小視窗 */
function pickPicture(host, current, onPick) {
  const dlg = h(`
    <div class="parent-gate pic-picker" role="dialog" aria-modal="true" aria-label="選一張圖片">
      <div class="card">
        <h3>選一張圖片</h3>
        <div class="pic-grid">
          ${PICTURES.map((p) => `
            <button class="pic${p.id === current ? ' on' : ''}" type="button" data-id="${p.id}">
              <img src="${img(p.id)}" alt=""><small>${esc(p.name)}</small>
            </button>`).join('')}
        </div>
        <div class="row"><button class="btn cancel" type="button">取消</button></div>
      </div>
    </div>`);
  dlg.querySelectorAll('.pic').forEach((b) => b.addEventListener('click', () => {
    sound.pop(); dlg.remove(); onPick(b.dataset.id);
  }));
  dlg.querySelector('.cancel').addEventListener('click', () => { sound.tap(); dlg.remove(); });
  host.appendChild(dlg);
  dlg.querySelector('.pic.on, .pic')?.focus();
}

const countSelect = (cls, value) => `
  <select class="${cls}">${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}"${i + 1 === value ? ' selected' : ''}>${i + 1}</option>`).join('')}</select>`;

export function showSetEditor({ mount, setId, onDone }) {
  const saved = setId ? getSet(setId) : null;
  const draft = saved
    ? { id: saved.id, name: saved.name, char: saved.char, age: saved.age, questions: saved.questions.map(toDraft) }
    : { id: newId(), name: '', char: 'bear', age: '6-8', questions: [blankQuestion()] };

  const s = h(`
    <section class="screen parent-admin set-editor">
      <form class="panel card set-meta" novalidate>
        <label class="field"><span>題目組的名字</span>
          <input class="set-name" type="text" maxlength="20" placeholder="例如：家裡的水果、今天學的英文"></label>
        <div class="field"><span>帶領的小動物</span><div class="seg chars"></div></div>
        <div class="field"><span>給幾歲玩</span><div class="seg ages"></div>
          <small class="hint">小小班的數字選項下面會加點點，幫忙數。</small></div>
      </form>
      <ol class="q-list"></ol>
      <div class="row">
        <button class="btn add-q" type="button">＋ 再加一題</button>
      </div>
      <p class="save-msg" aria-live="polite"></p>
      <div class="row editor-foot">
        <button class="btn good save" type="button"><img src="${img('ui-check')}" alt="">儲存</button>
        <button class="btn cancel" type="button">取消</button>
      </div>
    </section>`);
  s.prepend(header(saved ? '編輯題目' : '出新的題目', onDone));

  // 名字、角色、年齡
  const nameInput = s.querySelector('.set-name');
  nameInput.value = draft.name;
  nameInput.addEventListener('input', () => { draft.name = nameInput.value; nameInput.classList.remove('bad'); });
  const chars = s.querySelector('.chars');
  for (const c of CHARACTERS) {
    const b = h(`<button class="btn seg-btn char-btn" type="button" aria-label="${esc(c.name)}"><img src="${img(c.char)}" alt=""></button>`);
    b.addEventListener('click', () => { draft.char = c.char; sound.tap(); paintMeta(); });
    b.dataset.char = c.char;
    chars.appendChild(b);
  }
  const ages = s.querySelector('.ages');
  for (const [id, n] of Object.entries(AGES)) {
    const b = h(`<button class="btn seg-btn" type="button">${esc(n)}</button>`);
    b.dataset.age = id;
    b.addEventListener('click', () => { draft.age = id; sound.tap(); paintMeta(); });
    ages.appendChild(b);
  }
  function paintMeta() {
    chars.querySelectorAll('[data-char]').forEach((b) => b.classList.toggle('on', b.dataset.char === draft.char));
    ages.querySelectorAll('[data-age]').forEach((b) => b.classList.toggle('on', b.dataset.age === draft.age));
  }
  paintMeta();

  // 題目
  const list = s.querySelector('.q-list');
  const addBtn = s.querySelector('.add-q');

  function picButton(id, label) {
    return id
      ? `<img src="${img(id)}" alt=""><span>${esc(pictureName(id))}</span>`
      : `<span class="plus">＋</span><span>${esc(label)}</span>`;
  }

  function renderQuestions() {
    list.replaceChildren();
    draft.questions.forEach((d, qi) => list.appendChild(questionCard(d, qi)));
    addBtn.disabled = draft.questions.length >= MAX_QUESTIONS;
  }

  function questionCard(d, qi) {
    const n = draft.questions.length;
    const li = h(`
      <li class="card q-card">
        <div class="q-head">
          <b>第 ${qi + 1} 題</b>
          <div class="seg q-type">
            <button class="btn seg-btn" type="button" data-type="choose">選答案</button>
            <button class="btn seg-btn" type="button" data-type="count">數一數</button>
          </div>
          <div class="q-tools">
            <button class="btn icon-btn up" type="button" aria-label="往上移"${qi === 0 ? ' disabled' : ''}>↑</button>
            <button class="btn icon-btn down" type="button" aria-label="往下移"${qi === n - 1 ? ' disabled' : ''}>↓</button>
            <button class="btn icon-btn remove" type="button" aria-label="刪除這一題"${n === 1 ? ' disabled' : ''}>✕</button>
          </div>
        </div>
        <div class="q-body"></div>
        <p class="q-error" aria-live="polite"></p>
      </li>`);
    li.querySelectorAll('[data-type]').forEach((b) => {
      b.classList.toggle('on', b.dataset.type === d.type);
      b.addEventListener('click', () => { d.type = b.dataset.type; sound.tap(); renderQuestions(); });
    });
    li.querySelector('.up').addEventListener('click', () => { move(qi, -1); });
    li.querySelector('.down').addEventListener('click', () => { move(qi, 1); });
    li.querySelector('.remove').addEventListener('click', () => { draft.questions.splice(qi, 1); sound.tap(); renderQuestions(); });

    const body = li.querySelector('.q-body');
    if (d.type === 'count') {
      body.append(h(`
        <div class="q-count">
          <p class="hint">孩子要把幾個東西拖進籃子裡。</p>
          <div class="field-row">
            <button class="pic-btn" type="button">${picButton(d.item, '選圖片')}</button>
            <label class="field inline"><span>要幾個</span>${countSelect('count', d.count)}</label>
          </div>
          <label class="field"><span>題目（會念出來，可不填）</span>
            <input class="prompt" type="text" maxlength="60"></label>
        </div>`));
      const prompt = body.querySelector('.prompt');
      const auto = () => `把 ${d.count} 個${pictureName(d.item)}放進籃子`;
      prompt.placeholder = auto();
      prompt.value = d.prompt && d.prompt !== auto() ? d.prompt : '';
      prompt.addEventListener('input', () => { d.prompt = prompt.value; });
      body.querySelector('.count').addEventListener('change', (e) => { d.count = Number(e.target.value); prompt.placeholder = auto(); });
      body.querySelector('.pic-btn').addEventListener('click', () => pickPicture(s, d.item, (id) => { d.item = id; renderQuestions(); }));
      return li;
    }

    body.append(h(`
      <div class="q-choose">
        <label class="field"><span>題目（會念出來）</span>
          <input class="prompt" type="text" maxlength="60" placeholder="例如：哪一個是紅色的水果？"></label>
        <div class="field"><span>題目旁邊的圖片（可不放）</span>
          <div class="field-row">
            <button class="pic-btn" type="button">${picButton(d.pic, '放一張圖')}</button>
            ${d.pic ? `<label class="field inline"><span>放幾個</span>${countSelect('pic-count', d.picCount)}</label>
              <button class="btn small no-pic" type="button">不放圖</button>` : ''}
          </div>
        </div>
        <div class="field"><span>答案選項（按 ✓ 標出正確答案）</span>
          <ul class="opt-list"></ul>
          <small class="hint">可以寫數字、中文或英文單字（英文會用英文念）；也可以換成圖片。</small>
        </div>
      </div>`));
    const prompt = body.querySelector('.prompt');
    prompt.value = d.prompt;
    prompt.addEventListener('input', () => { d.prompt = prompt.value; });
    body.querySelector('.pic-btn').addEventListener('click', () => pickPicture(s, d.pic, (id) => { d.pic = id; renderQuestions(); }));
    body.querySelector('.pic-count')?.addEventListener('change', (e) => { d.picCount = Number(e.target.value); });
    body.querySelector('.no-pic')?.addEventListener('click', () => { d.pic = ''; sound.tap(); renderQuestions(); });

    const optList = body.querySelector('.opt-list');
    d.options.forEach((o, oi) => {
      const row = h(`
        <li class="opt-row${d.answer === oi ? ' right' : ''}">
          <button class="btn icon-btn mark" type="button" aria-pressed="${d.answer === oi}" aria-label="這是正確答案">✓</button>
          ${o.kind === 'img'
            ? `<button class="pic-btn small" type="button">${picButton(o.img, '選圖片')}</button>`
            : `<input class="opt-text" type="text" maxlength="20" aria-label="選項 ${oi + 1}" placeholder="選項 ${oi + 1}">`}
          <button class="btn small kind" type="button">${o.kind === 'img' ? '改成文字' : '改成圖片'}</button>
          <button class="btn icon-btn small del-opt" type="button" aria-label="刪除這個選項"${d.options.length <= 2 ? ' disabled' : ''}>✕</button>
        </li>`);
      row.querySelector('.mark').addEventListener('click', () => { d.answer = oi; sound.pop(); renderQuestions(); });
      const text = row.querySelector('.opt-text');
      if (text) { text.value = o.text; text.addEventListener('input', () => { o.text = text.value; }); }
      row.querySelector('.pic-btn')?.addEventListener('click', () => pickPicture(s, o.img, (id) => { o.img = id; renderQuestions(); }));
      row.querySelector('.kind').addEventListener('click', () => { o.kind = o.kind === 'img' ? 'text' : 'img'; sound.tap(); renderQuestions(); });
      row.querySelector('.del-opt').addEventListener('click', () => {
        d.options.splice(oi, 1);
        if (d.answer === oi) d.answer = 0; else if (d.answer > oi) d.answer -= 1;
        sound.tap(); renderQuestions();
      });
      optList.appendChild(row);
    });
    if (d.options.length < MAX_OPTIONS) {
      const add = h('<li><button class="btn small add-opt" type="button">＋ 加一個選項</button></li>');
      add.querySelector('button').addEventListener('click', () => { d.options.push({ kind: 'text', text: '', img: '' }); sound.tap(); renderQuestions(); });
      optList.appendChild(add);
    }
    return li;
  }

  function move(qi, dir) {
    const [q] = draft.questions.splice(qi, 1);
    draft.questions.splice(qi + dir, 0, q);
    sound.tap();
    renderQuestions();
  }

  addBtn.addEventListener('click', () => {
    if (draft.questions.length >= MAX_QUESTIONS) return;
    draft.questions.push(blankQuestion());
    sound.tap();
    renderQuestions();
    list.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    list.lastElementChild?.querySelector('input')?.focus({ preventScroll: true });
  });

  // 儲存：先檢查每一題
  const msg = s.querySelector('.save-msg');
  s.querySelector('.save').addEventListener('click', () => {
    const name = draft.name.trim();
    let firstBad = null;
    if (!name) { firstBad = nameInput; nameInput.classList.add('bad'); } else nameInput.classList.remove('bad');
    const cards = [...list.children];
    const questions = draft.questions.map((d, i) => {
      const r = fromDraft(d);
      const err = cards[i]?.querySelector('.q-error');
      if (err) err.textContent = r.error || '';
      cards[i]?.classList.toggle('bad', !!r.error);
      if (r.error && !firstBad) firstBad = cards[i];
      return r.q;
    });
    if (firstBad) {
      sound.wrong();
      msg.textContent = name ? '有題目還沒填好，請看紅色的地方。' : '請幫這組題目取個名字。';
      firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const set = normalizeSet({ id: draft.id, name, char: draft.char, age: draft.age, questions });
    if (!set || !saveSet(set)) {
      sound.wrong();
      msg.textContent = '存不進去，可能是瀏覽器的儲存空間滿了，或開了無痕模式。';
      return;
    }
    sound.correct();
    onDone();
  });
  s.querySelector('.cancel').addEventListener('click', () => { sound.tap(); onDone(); });

  renderQuestions();
  mount(s, stopSpeaking);
  stopSpeaking();
  if (!saved) nameInput.focus();
}
