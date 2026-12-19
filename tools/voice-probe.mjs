#!/usr/bin/env node
// 暫時：ㄉㄌㄐㄚㄝㄦㄣㄥ 的修正念法（不合併）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe8'; fs.mkdirSync(out, { recursive: true });
const V = 'zh-TW-HsiaoChen:DragonLatestNeural';
const S = { ㄉ: ['ㄉㄜ', '得'], ㄌ: ['ㄌㄜ', '勒'], ㄐ: ['ㄐㄧ', '基'], ㄚ: ['ㄚ', '啊'], ㄝ: ['ㄝ', '耶'], ㄦ: ['ㄦ', '兒'], ㄣ: ['ㄣ', '恩'], ㄥ: ['ㄥ', '亨'] };
const FALL = '(0%,+0%) (60%,+0%) (100%,-20%)';
const wrap = (rate, inner, contour) => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${V}"><prosody rate="${rate}"${contour ? ` contour="${contour}"` : ''}>${inner}</prosody></voice></speak>`;
const ph = (p, c) => `<phoneme alphabet="sapi" ph="${p}">${c}</phoneme>`;
const VAR = {
  a: (p, c) => wrap('-25%', ph(p, c), FALL),
  b: (p, c) => wrap('-25%', c),
  c: (p, c) => wrap('-35%', ph(p, c), '(0%,+0%) (50%,-10%) (100%,-30%)'),
};
for (const [s, [p, c]] of Object.entries(S)) for (const [k, f] of Object.entries(VAR)) {
  const name = `${out}/${s}-${k}.wav`; let r;
  for (let t = 0; t < 5; t++) {
    r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
      'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body: f(p, c) });
    if (r.status !== 429) break; await new Promise((x) => setTimeout(x, 10000));
  }
  if (!r.ok) { console.log('FAIL', name, r.status, await r.text()); continue; }
  fs.writeFileSync(name, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((x) => setTimeout(x, 3100));
}
