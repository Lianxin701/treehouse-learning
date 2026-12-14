#!/usr/bin/env node
// 暫時的試音程式：把幾種注音念法錄下來比較（不會進正式音檔）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe2'; fs.mkdirSync(out, { recursive: true });
const V = 'zh-TW-YunJheNeural';
const wrap = (inner, rate = '-8%') => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${V}"><prosody rate="${rate}" pitch="-5%">${inner}</prosody></voice></speak>`;
const ph = (p, c) => `<phoneme alphabet="sapi" ph="${p}">${c}</phoneme>`;
const wrapV = (voice, inner) => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${voice}"><prosody rate="-15%">${inner}</prosody></voice></speak>`;
const cont = (inner, c) => wrap(`<prosody contour="${c}">${inner}</prosody>`, '-15%');
const items = {
  'p2-bo-macron': wrap(ph('ㄅㄛˉ', '玻'), '-15%'),
  'p2-bo-chen': wrapV('zh-TW-HsiaoChenNeural', ph('ㄅㄛ', '玻')),
  'p2-bo-yu': wrapV('zh-TW-HsiaoYuNeural', ph('ㄅㄛ', '玻')),
  'p2-bo-cont': cont(ph('ㄅㄛ', '玻'), '(0%,-10%) (50%,+5%) (100%,+30%)'),
  'p2-de-cont': cont(ph('ㄉㄜ', '得'), '(0%,-10%) (50%,+5%) (100%,+30%)'),
  'p2-ba': wrap('八', '-15%'),
  'p2-raw-bo': wrap('ㄅ', '-15%'), 'p2-raw-de': wrap('ㄉ', '-15%'), 'p2-raw-o': wrap('ㄛ', '-15%'), 'p2-raw-yu': wrap('ㄩ', '-15%'),
  'p2-chant': wrap(['ㄅㄛ玻','ㄆㄛ坡','ㄇㄛ摸','ㄈㄛ佛'].map((x) => ph(x.slice(0, 2), x[2])).join('，'), '-15%'),
  'p2-bo-period': wrap(ph('ㄅㄛ', '玻') + '。', '-15%'),
  'p2-de-excl': wrap(ph('ㄉㄜ', '得') + '～', '-15%'),
};
for (const [name, body] of Object.entries(items)) {
  const r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
    'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body });
  if (!r.ok) { console.log(name, r.status, await r.text()); continue; }
  fs.writeFileSync(`${out}/${name}.wav`, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((s) => setTimeout(s, 3200));
}
