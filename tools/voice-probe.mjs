#!/usr/bin/env node
// 暫時：ㄣㄥ 的修正念法（不合併）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe9'; fs.mkdirSync(out, { recursive: true });
const V = 'zh-TW-HsiaoChen:DragonLatestNeural';
const W = (inner) => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${V}"><prosody rate="-35%" contour="(0%,+0%) (50%,-10%) (100%,-30%)">${inner}</prosody></voice></speak>`;
const ph = (a, p, c) => `<phoneme alphabet="${a}" ph="${p}">${c}</phoneme>`;
const S = { n: { c: '恩', sapi: 'ㄜㄣ', ipa: 'ən', alt: '嗯' }, g: { c: '亨', sapi: 'ㄜㄥ', ipa: 'əŋ', alt: '哼' } };
const VAR = {
  w: (s) => W(ph('sapi', s.sapi, s.c)),
  x: (s) => W(ph('ipa', s.ipa, s.c)),
  y: (s) => W(s.alt),
  z: (s) => W(ph('ipa', s.ipa, s.c).replace('ən', 'ə˥n').replace('əŋ', 'ə˥ŋ')),
};
for (const [k0, s] of Object.entries(S)) for (const [k, f] of Object.entries(VAR)) {
  const name = `${out}/${k0}-${k}.wav`; let r;
  for (let t = 0; t < 5; t++) {
    r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
      'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body: f(s) });
    if (r.status !== 429) break; await new Promise((x) => setTimeout(x, 10000));
  }
  if (!r.ok) { console.log('FAIL', name, r.status, await r.text()); continue; }
  fs.writeFileSync(name, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((x) => setTimeout(x, 3100));
}
