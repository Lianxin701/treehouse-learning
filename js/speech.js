// 語音：
//  1. 先找事先用 BreezyVoice 產生好的音檔（assets/audio/manifest.json 列出每句話對應的檔案）
//  2. 找不到音檔，就用瀏覽器內建的語音（中文優先找台灣國語 zh-TW、比較自然的聲音）
//  中文另外有「聲音角色」（Azure 預錄的阿克老師、晨晨老師……，tools/make-voices.mjs 錄製）。
//  家長專區可以選聲音角色或這台裝置的某個中文聲音，和速度；英文不受影響。
// 音檔怎麼產生：見 README「產生語音音檔」與 tools/breezyvoice_kaggle.py。

import { isMuted, getVoicePref } from './settings.js';
import { ac } from './sound.js';
import { voiceKey, phraseHash, zhuyinToChars, ZHUYIN } from './phrases.js';

/* ---------- 事先錄好的音檔 ---------- */
let manifest = {};          // { "zh|好棒！": "3f2a9c1b0d4e.mp3", ... }
const langsWithAudio = new Set();
const ready = fetch('assets/audio/manifest.json', { cache: 'no-cache' })
  .then((r) => (r.ok ? r.json() : {}))
  .then((m) => {
    manifest = m.files || {};
    Object.keys(manifest).forEach((k) => langsWithAudio.add(k.split('|')[0]));
  })
  .catch(() => {});

/* ---------- 中文聲音角色（Azure 預錄：阿克老師、晨晨老師……，見 data/voicepacks.json） ---------- */
let packs = [];             // [{ id, name, desc, voice, pitch }]
let defaultPack = null;
let packFiles = {};         // { 聲音資料夾: Set(檔名) }
const packsReady = Promise.all([
  fetch('data/voicepacks.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})),
  fetch('assets/audio/packs/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})),
]).then(([cfg, man]) => {
  packs = cfg.packs || [];
  defaultPack = cfg.default || null;
  packFiles = Object.fromEntries(Object.entries(man.files || {}).map(([k, v]) => [k, new Set(v)]));
}).catch(() => {});

/** 聲音角色清單，加上錄好了幾句（家長專區用） */
export async function listPacks() {
  await packsReady;
  return packs.map((p) => ({ ...p, recorded: packFiles[voiceKey(p)]?.size || 0 }));
}
/** 這句話在某個聲音角色有沒有錄好的音檔 → 路徑 */
function packFile(id, text) {
  const p = packs.find((x) => x.id === id);
  if (!p) return null;
  const key = voiceKey(p);
  const h = phraseHash(text);
  return packFiles[key]?.has(h) ? `packs/${key}/${h}.mp3` : null;
}

const buffers = new Map();  // 檔名 → Promise<AudioBuffer>
function loadBuffer(file) {
  if (!buffers.has(file)) {
    const ctx = ac();
    const p = fetch(`assets/audio/${file}`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)));
    p.catch(() => buffers.delete(file));
    buffers.set(file, p);
  }
  return buffers.get(file);
}

let source = null;
function playBuffer(buf) {
  return new Promise((resolve) => {
    const ctx = ac();
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.connect(ctx.destination);
    s.onended = () => { if (source === s) source = null; resolve(); };
    source = s;
    s.start();
  });
}

const warned = new Set();
function warnMissing(key) {
  // 只有在這個語言已經有音檔時才提示（代表是漏掉的句子）
  if (warned.has(key) || !langsWithAudio.has(key.split('|')[0])) return;
  warned.add(key);
  console.info(`[語音] 這句沒有音檔，改用瀏覽器語音：${key}（可加進 data/voice-lines.json 再重新產生）`);
}

/* ---------- 瀏覽器內建語音（備用） ---------- */
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
let voices = [];
function loadVoices() { if (synth) voices = synth.getVoices(); }
loadVoices();
if (synth && 'onvoiceschanged' in synth) synth.addEventListener('voiceschanged', loadVoices);

// 粵語（香港）的聲音念起來不是國語，不能拿來用
const isMandarin = (v) => {
  const l = v.lang.replace('_', '-').toLowerCase();
  return (l.startsWith('zh') || l.startsWith('cmn')) && !/hk|yue|mo$/.test(l) && !/粵|廣東|cantonese/i.test(v.name);
};
/** 中文聲音的分數：台灣國語、比較自然的（Natural／Online／Google／增強版）優先 */
function zhScore(v) {
  const l = v.lang.replace('_', '-').toLowerCase();
  let n = 0;
  if (l === 'zh-tw' || l === 'cmn-hant-tw' || /taiwan|台灣|臺灣/i.test(v.name)) n += 100;
  if (/natural|neural|online|google|premium|enhanced|增強|優化/i.test(v.name)) n += 50;
  if (/compact|精簡/i.test(v.name)) n -= 30;
  if (!v.localService) n += 5; // 線上聲音通常比較自然
  return n;
}
/** 這台裝置上的國語聲音，比較好的排前面（家長專區用） */
export function listZhVoices() {
  if (!voices.length) loadVoices();
  return voices.filter(isMandarin).sort((a, b) => zhScore(b) - zhScore(a));
}
/** 有沒有事先錄好的中文音檔 */
export async function hasRecordedZh() { await ready; return langsWithAudio.has('zh'); }

function pickVoice(lang) {
  if (!voices.length) loadVoices();
  if (lang === 'en') {
    const by = (test) => voices.find((v) => test(v.lang.replace('_', '-').toLowerCase(), v));
    return by((l) => l === 'en-us') || by((l) => l === 'en-gb') || by((l) => l.startsWith('en'));
  }
  const { zhVoice } = getVoicePref();
  const list = listZhVoices();
  return list.find((v) => v.voiceURI === zhVoice) || packDeviceVoice(zhVoice, list) || list[0];
}

/**
 * 聲音角色還沒錄好時，找這台裝置上同一個聲音來念。
 * 例如 Edge 瀏覽器有「Microsoft YunJhe Online (Natural)」，就是阿克老師用的同一個聲音。
 */
function packDeviceVoice(zhVoice, list) {
  const id = zhVoice.startsWith('pack:') ? zhVoice.slice(5) : zhVoice === 'auto' ? defaultPack : null;
  const p = id && packs.find((x) => x.id === id);
  const m = p && /^[a-z]{2}-[A-Z]{2}-(\w+?)Neural$/.exec(p.voice || '');
  if (!m) return null;
  const name = m[1].toLowerCase();
  return list.find((v) => v.name.toLowerCase().replace(/\s/g, '').includes(name)) || null;
}

function synthSay(lang, text) {
  if (!synth) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(lang === 'zh' ? zhuyinToChars(text) : text);
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.lang = v ? v.lang : (lang === 'en' ? 'en-US' : 'zh-TW');
    u.rate = lang === 'en' ? 0.8 : getVoicePref().zhRate;
    u.pitch = lang === 'en' ? 1.1 : 1.05;
    const t = setTimeout(resolve, 8000 + text.length * 250); // 有些瀏覽器不會觸發 onend
    u.onend = u.onerror = () => { clearTimeout(t); resolve(); };
    synth.speak(u);
  });
}

/* ---------- 對外的介面 ---------- */
let gen = 0;                 // 每次打斷就 +1，舊的排程就會自己停下來
let chain = Promise.resolve();

/**
 * 中文要播哪個音檔：
 *   家長選了聲音角色（pack:阿克老師…）→ 那個角色錄好的音檔
 *   自動 → BreezyVoice 音檔（有的話）→ 預設角色（阿克老師）錄好的音檔
 *   家長選了這台裝置的某個聲音 → 不用音檔
 * 找不到音檔就用瀏覽器語音念。
 */
function zhFile(text) {
  const { zhVoice } = getVoicePref();
  if (zhVoice.startsWith('pack:')) return packFile(zhVoice.slice(5), text);
  if (zhVoice !== 'auto') return null;
  return manifest[`zh|${text}`] || (defaultPack && packFile(defaultPack, text)) || null;
}

async function playParts(parts, g) {
  await ready;
  await packsReady;
  for (const [lang, raw] of parts) {
    const text = String(raw ?? '').trim();
    if (!text || g !== gen || isMuted()) return;
    // 真人錄的單一注音符號（assets/audio/zhuyin/ㄅ.mp3）優先；沒有這個檔就走原本的流程
    if (lang === 'zh' && ZHUYIN[text]) {
      try {
        const buf = await loadBuffer(`zhuyin/${text}.mp3`);
        if (g !== gen || isMuted()) return;
        await playBuffer(buf);
        continue;
      } catch { /* 沒有真人錄音 */ }
    }
    const key = `${lang}|${text}`;
    const file = lang === 'zh' ? zhFile(text) : manifest[key];
    if (file) {
      try {
        const buf = await loadBuffer(file);
        if (g !== gen || isMuted()) return;
        await playBuffer(buf);
        continue;
      } catch { /* 音檔壞了就用瀏覽器語音 */ }
    } else if (lang !== 'zh' || getVoicePref().zhVoice === 'auto') {
      warnMissing(key);
    }
    if (g !== gen) return;
    await synthSay(lang, text);
  }
}

/**
 * 念出文字。parts 可以是：
 *   "中文句子"
 *   [["zh", "找一找"], ["en", "cat"]]   ← 中英混合，或好幾段依序念
 * interrupt=false 時接在目前正在念的後面。
 * 回傳一個 Promise，念完時 resolve。
 */
export function speak(parts, { interrupt = true } = {}) {
  if (isMuted() || parts == null) return Promise.resolve();
  if (typeof parts === 'string') parts = [['zh', parts]];
  if (interrupt) stopSpeaking();
  const g = gen;
  chain = chain.then(() => playParts(parts, g));
  return chain;
}

export function stopSpeaking() {
  gen += 1;
  chain = Promise.resolve();
  if (source) { try { source.stop(); } catch { /* 已經停了 */ } source = null; }
  if (synth) synth.cancel();
}

/** 念一個英文單字 */
export const sayEn = (text) => speak([['en', text]]);
