// 語音：
//  1. 先找事先用 BreezyVoice 產生好的音檔（assets/audio/manifest.json 列出每句話對應的檔案）
//  2. 找不到音檔，就用瀏覽器內建的語音（中文優先找台灣國語 zh-TW）
// 音檔怎麼產生：見 README「產生語音音檔」與 tools/breezyvoice_kaggle.py。

import { isMuted } from './settings.js';
import { ac } from './sound.js';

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

function pickVoice(lang) {
  if (!voices.length) loadVoices();
  const by = (test) => voices.find((v) => test(v.lang.replace('_', '-').toLowerCase(), v));
  if (lang === 'en') {
    return by((l) => l === 'en-us') || by((l) => l === 'en-gb') || by((l) => l.startsWith('en'));
  }
  return (
    by((l) => l === 'zh-tw') ||
    by((l, v) => l.startsWith('zh') && /taiwan|台灣|臺灣/i.test(v.name)) ||
    by((l) => l === 'cmn-hant-tw') ||
    by((l) => l.startsWith('zh') || l.startsWith('cmn'))
  );
}

function synthSay(lang, text) {
  if (!synth) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.lang = v ? v.lang : (lang === 'en' ? 'en-US' : 'zh-TW');
    u.rate = lang === 'en' ? 0.8 : 0.9;
    u.pitch = 1.1;
    const t = setTimeout(resolve, 8000); // 有些瀏覽器不會觸發 onend
    u.onend = u.onerror = () => { clearTimeout(t); resolve(); };
    synth.speak(u);
  });
}

/* ---------- 對外的介面 ---------- */
let gen = 0;                 // 每次打斷就 +1，舊的排程就會自己停下來
let chain = Promise.resolve();

async function playParts(parts, g) {
  await ready;
  for (const [lang, raw] of parts) {
    const text = String(raw ?? '').trim();
    if (!text || g !== gen || isMuted()) return;
    const key = `${lang}|${text}`;
    const file = manifest[key];
    if (file) {
      try {
        const buf = await loadBuffer(file);
        if (g !== gen || isMuted()) return;
        await playBuffer(buf);
        continue;
      } catch { /* 音檔壞了就用瀏覽器語音 */ }
    } else {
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
