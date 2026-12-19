#!/usr/bin/env node
// 暫時：37 個注音符號用新晨晨（Dragon）念（不合併）
import fs from 'node:fs';
import { ZHUYIN } from '../js/phrases.js';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe7'; fs.mkdirSync(out, { recursive: true });
const PH = { ㄅ: 'ㄅㄜ', ㄆ: 'ㄆㄜ', ㄇ: 'ㄇㄜ', ㄈ: 'ㄈㄜ' }; // 其他照 ZHUYIN 的念法
const V = 'zh-TW-HsiaoChen:DragonLatestNeural';
for (const [i, [s, z]] of Object.entries(ZHUYIN).entries()) {
  const name = `${out}/${String(i).padStart(2, '0')}.wav`; let r;
  const body = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${V}"><prosody rate="-25%"><phoneme alphabet="sapi" ph="${PH[s] || z.ph}">${z.char}</phoneme></prosody></voice></speak>`;
  for (let t = 0; t < 5; t++) {
    r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
      'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body });
    if (r.status !== 429) break; await new Promise((x) => setTimeout(x, 10000));
  }
  if (!r.ok) { console.log('FAIL', s, r.status, await r.text()); continue; }
  fs.writeFileSync(name, Buffer.from(await r.arrayBuffer())); console.log('ok', s);
  await new Promise((x) => setTimeout(x, 3100));
}
