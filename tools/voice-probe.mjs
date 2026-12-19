#!/usr/bin/env node
// 暫時：ㄣㄥ 念平音（第一聲，不降不升）的試音（不合併）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe11'; fs.mkdirSync(out, { recursive: true });
const V = 'zh-TW-HsiaoChen:DragonLatestNeural';
const W = (inner, rate = '-30%') => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${V}"><prosody rate="${rate}">${inner}</prosody></voice></speak>`;
const ph = (p, c) => `<phoneme alphabet="sapi" ph="${p}">${c}</phoneme>`;
const ipa = (p, c) => `<phoneme alphabet="ipa" ph="${p}">${c}</phoneme>`;
const VAR = {
  n: { 1: () => W(ph('ㄣˉ', '蒽')), 2: () => W(ph('ㄣˉ', '嗯')), 3: () => W(ph('ㄣ', '恩'), '-20%'), 4: () => W(ph('ㄣˉ', '恩'), '-45%') },
  g: { 1: () => W(ph('ㄥˉ', '嗯')), 2: () => W(ph('ㄥˉ', '鞥'), '-20%'), 3: () => W(ipa('ŋ', '嗯')), 4: () => W(ph('ㄥˉ', '哼'), '-45%') },
};
for (const [s, vs] of Object.entries(VAR)) for (const [k, f] of Object.entries(vs)) {
  const name = `${out}/${s}-${k}.wav`; let r;
  for (let t = 0; t < 5; t++) {
    r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
      'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body: f() });
    if (r.status !== 429) break; await new Promise((x) => setTimeout(x, 10000));
  }
  if (!r.ok) { console.log('FAIL', name, r.status, await r.text()); continue; }
  fs.writeFileSync(name, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((x) => setTimeout(x, 3100));
}
