#!/usr/bin/env node
/*
 * 用 Azure 語音服務，把遊戲裡所有中文句子錄成 mp3（data/voicepacks.json 的每個聲音角色各一份）。
 * 和「英文小鎮」用同一組 Azure 台灣國語聲音（阿克老師、晨晨老師……）。
 * 已經錄過的會跳過，所以可以重複執行（新增題目後再跑一次就會補錄）。
 *
 * 需要環境變數：
 *   AZURE_SPEECH_KEY     Azure 語音資源的金鑰
 *   AZURE_SPEECH_REGION  Azure 語音資源的區域，例如 eastasia
 *   VOICE_PACKS          （可省略）只錄這些角色，例如 "ke,chen"；省略 = 全部
 *
 * 本機執行：AZURE_SPEECH_KEY=... AZURE_SPEECH_REGION=eastasia node tools/make-voices.mjs
 * 只看會錄哪些句子：node tools/make-voices.mjs --list
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { voiceKey, phraseHash, collectZh, ZHUYIN } from '../js/phrases.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets', 'audio', 'packs');
const readJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const listBanks = async () => fs.readdirSync(path.join(root, 'data'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => fs.readdirSync(path.join(root, 'data', d.name)).filter((f) => f.endsWith('.json')).map((f) => `data/${d.name}/${f}`))
  .sort();

const texts = await collectZh(readJson, listBanks);
const { packs } = await readJson('data/voicepacks.json');
const only = (process.env.VOICE_PACKS || '').split(',').map((s) => s.trim()).filter(Boolean);
const jobs = new Map(); // 同一個聲音設定只錄一次
for (const p of packs) {
  if (only.length && !only.includes(p.id)) continue;
  const key = voiceKey(p);
  if (!jobs.has(key)) jobs.set(key, { key, p });
}

if (process.argv.includes('--list')) {
  for (const j of jobs.values()) console.log(`${j.key}: ${texts.length} 句`);
  console.log(`每個聲音約 ${texts.join('').length} 個字元`);
  process.exit(0);
}

const esc = (s) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
// 注音符號改用新晨晨（Dragon）念，是 xin 一個一個聽過、挑出來的做法：
//   ㄉㄌㄐㄚㄝㄦ 念慢一點並把尾音壓低（不然尾音會飄起來）；其他符號念慢一點就好。
//   ㄣ 單獨點到時，用 assets/audio/zhuyin/ㄣ.mp3（把「ㄜㄣ」前面的ㄜ剪掉）；ㄥ 還沒找到合適的念法。
const DRAGON = 'zh-TW-HsiaoChen:DragonLatestNeural';
const FALL = '(0%,+0%) (50%,-10%) (100%,-30%)';
const LOW_TAIL = new Set([...'ㄉㄌㄐㄚㄝㄦ']);
const zhuyinSound = (sym) => {
  const z = ZHUYIN[sym];
  const inner = `<phoneme alphabet="sapi" ph="${z.ph}">${z.char}</phoneme>`;
  return LOW_TAIL.has(sym) ? `<prosody rate="-35%" contour="${FALL}">${inner}</prosody>` : `<prosody rate="-25%">${inner}</prosody>`;
};
const SYMS = Object.keys(ZHUYIN).join('');
const SYM_IN_SENTENCE = new RegExp(`「([${SYMS}])」`, 'g');
const hasZhuyin = (text) => !!ZHUYIN[text] || new RegExp(`「[${SYMS}]」`).test(text);
function zhBody(text) {
  if (ZHUYIN[text]) return zhuyinSound(text);
  return esc(text).replace(SYM_IN_SENTENCE, (_, sym) => `<break time="300ms"/>${zhuyinSound(sym)}<break time="150ms"/>`);
}
const ssml = (p, text) => hasZhuyin(text)
  ? `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${DRAGON}">${zhBody(text)}</voice></speak>`
  : `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${p.voice}"><prosody rate="-8%"${p.pitch ? ` pitch="${p.pitch}"` : ''}>${esc(text)}</prosody></voice></speak>`;

if (process.argv.includes('--ssml')) { // 看某句會送出什麼 SSML：node tools/make-voices.mjs --ssml 'ㄅ'
  const p = packs.find((x) => x.id === (only[0] || 'ke'));
  console.log(ssml(p, process.argv[process.argv.indexOf('--ssml') + 1]));
  process.exit(0);
}

const KEY = process.env.AZURE_SPEECH_KEY;
const REGION = process.env.AZURE_SPEECH_REGION;
if (!KEY || !REGION) {
  console.error('請先設定 AZURE_SPEECH_KEY 和 AZURE_SPEECH_REGION');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = `https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;
async function synth(p, text) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': KEY,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'treehouse-learning-voice-maker',
      },
      body: ssml(p, text),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get('retry-after')) * 1000 || 5000 * attempt;
      console.log(`  忙碌中（${res.status}），${wait / 1000} 秒後重試`);
      await sleep(wait);
      continue;
    }
    throw new Error(`Azure 回應 ${res.status}：${await res.text()}`);
  }
  throw new Error('重試太多次，請稍後再執行');
}

function writeManifest() {
  const out = {};
  if (fs.existsSync(outDir)) {
    for (const d of fs.readdirSync(outDir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const files = fs.readdirSync(path.join(outDir, d.name)).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort();
      if (files.length) out[d.name] = files;
    }
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ version: 1, files: out }) + '\n');
}

// 免費方案每分鐘最多約 20 次，所以每次間隔 3.2 秒；GitHub Actions 一次最多跑約 5.5 小時，時間到就先存起來，下次接著錄
const GAP = Number(process.env.VOICE_GAP_MS || 3200);
const STOP_AT = Date.now() + Number(process.env.VOICE_MAX_MINUTES || 320) * 60000;
let made = 0, skipped = 0, stopped = false;
for (const { key, p } of jobs.values()) {
  const dir = path.join(outDir, key);
  fs.mkdirSync(dir, { recursive: true });
  console.log(`\n▶ ${p.name}（${key}，${texts.length} 句）`);
  for (const text of texts) {
    const file = path.join(dir, phraseHash(text) + '.mp3');
    if (fs.existsSync(file) && fs.statSync(file).size > 0) { skipped++; continue; }
    if (Date.now() > STOP_AT) { stopped = true; break; }
    fs.writeFileSync(file, await synth(p, text));
    made++;
    if (made % 50 === 0) { console.log(`  已錄 ${made} 句`); writeManifest(); }
    await sleep(GAP);
  }
  writeManifest();
  if (stopped) break;
}
writeManifest();
console.log(`\n完成：新錄 ${made} 句，已存在 ${skipped} 句${stopped ? '。時間快到了，還沒錄完，請再執行一次「錄製中文語音」接著錄。' : ''}`);
