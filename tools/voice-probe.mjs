#!/usr/bin/env node
// 暫時：ㄅㄆㄇ 念成「ㄜ」的試音（不合併）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe6'; fs.mkdirSync(out, { recursive: true });
const sp = (voice, inner, rate = '-25%') => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${voice}"><prosody rate="${rate}">${inner}</prosody></voice></speak>`;
const ph = (p, c) => `<phoneme alphabet="sapi" ph="${p}">${c}</phoneme>`;
const S = { 'ㄅ': ['ㄅㄜ', '得'], 'ㄆ': ['ㄆㄜ', '特'], 'ㄇ': ['ㄇㄜ', '勒'] };
const V = { yun: 'zh-TW-YunJheNeural', dragon: 'zh-TW-HsiaoChen:DragonLatestNeural' };
for (const [s, [p, c]] of Object.entries(S)) for (const [k, v] of Object.entries(V)) {
  const name = `${out}/${s}-${k}.wav`; let r;
  for (let t = 0; t < 5; t++) {
    r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
      'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body: sp(v, ph(p, c)) });
    if (r.status !== 429) break; await new Promise((x) => setTimeout(x, 10000));
  }
  if (!r.ok) { console.log('FAIL', name, r.status, await r.text()); continue; }
  fs.writeFileSync(name, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((x) => setTimeout(x, 3100));
}
