#!/usr/bin/env node
// 暫時的試音程式：把幾種注音念法錄下來比較（不會進正式音檔）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe3'; fs.mkdirSync(out, { recursive: true });
const V = 'zh-TW-YunJheNeural';
const wrap = (inner, rate = '-8%') => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${V}"><prosody rate="${rate}" pitch="-5%">${inner}</prosody></voice></speak>`;
const ph = (p, c) => `<phoneme alphabet="sapi" ph="${p}">${c}</phoneme>`;
const wrapV = (voice, inner) => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${voice}"><prosody rate="-15%">${inner}</prosody></voice></speak>`;
const cont = (inner, c) => wrap(`<prosody contour="${c}">${inner}</prosody>`, '-15%');
const syl = { bo: ['ㄅㄛ', '玻'], de: ['ㄉㄜ', '得'], te: ['ㄊㄜ', '特'], fo: ['ㄈㄛ', '佛'], o: ['ㄛ', '喔'], e: ['ㄜ', '鵝'], a: ['ㄚ', '啊'], yi: ['ㄧ', '衣'] };
const C = { c1: '(0%,+0%) (60%,+10%) (100%,+40%)', c2: '(0%,-5%) (30%,+5%) (60%,+20%) (100%,+60%)', c3: '(0%,+0%) (100%,+80%)' };
const items = {};
for (const [k, [p, c]] of Object.entries(syl)) for (const [ck, cv] of Object.entries(C)) items[`p3-${k}-${ck}`] = cont(ph(p, c), cv);
items['p3-sent-c2'] = wrap(`聽一聽，哪一個注音念<break time="300ms"/><prosody rate="-10%" contour="${C.c2}">${ph('ㄉㄜ', '得')}</prosody><break time="150ms"/>？`);

for (const [name, body] of Object.entries(items)) {
  const r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
    'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body });
  if (!r.ok) { console.log(name, r.status, await r.text()); continue; }
  fs.writeFileSync(`${out}/${name}.wav`, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((s) => setTimeout(s, 3100));
}
