#!/usr/bin/env node
// 暫時的試音程式：把幾種注音念法錄下來比較（不會進正式音檔）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe'; fs.mkdirSync(out, { recursive: true });
const V = 'zh-TW-YunJheNeural';
const wrap = (inner, rate = '-8%') => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${V}"><prosody rate="${rate}" pitch="-5%">${inner}</prosody></voice></speak>`;
const ph = (p, c) => `<phoneme alphabet="sapi" ph="${p}">${c}</phoneme>`;
const items = {
  // 現在的念法
  'old-bo': wrap('玻'), 'old-de': wrap('得'), 'old-te': wrap('特'), 'old-le': wrap('勒'), 'old-ne': wrap('訥'),
  'old-fo': wrap('佛'), 'old-o': wrap('喔'), 'old-e': wrap('鵝'), 'old-yu': wrap('迂'), 'old-a': wrap('啊'),
  'old-sent': wrap('聽一聽，哪一個注音念「得」？'),
  // phoneme 有沒有效：同一個字給不同聲調
  'tone-de1': wrap(ph('ㄉㄜ', '得')), 'tone-de2': wrap(ph('ㄉㄜˊ', '得')), 'tone-de4': wrap(ph('ㄉㄜˋ', '得')),
  'tone-ma1': wrap(ph('ㄇㄚ', '馬')), 'tone-ma3': wrap(ph('ㄇㄚˇ', '馬')),
  // 新念法
  'new-bo': wrap(ph('ㄅㄛ', '玻'), '-20%'), 'new-de': wrap(ph('ㄉㄜ', '得'), '-20%'), 'new-te': wrap(ph('ㄊㄜ', '特'), '-20%'),
  'new-le': wrap(ph('ㄌㄜ', '勒'), '-20%'), 'new-ne': wrap(ph('ㄋㄜ', '訥'), '-20%'), 'new-fo': wrap(ph('ㄈㄛ', '佛'), '-20%'),
  'new-o': wrap(ph('ㄛ', '喔'), '-20%'), 'new-e': wrap(ph('ㄜ', '鵝'), '-20%'), 'new-yu': wrap(ph('ㄩ', '迂'), '-20%'),
  'new-a': wrap(ph('ㄚ', '啊'), '-20%'),
  'new-sent': wrap(`聽一聽，哪一個注音念<break time="300ms"/><prosody rate="-15%">${ph('ㄉㄜ', '得')}</prosody><break time="200ms"/>？`),
};
for (const [name, body] of Object.entries(items)) {
  const r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
    'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body });
  if (!r.ok) { console.log(name, r.status, await r.text()); continue; }
  fs.writeFileSync(`${out}/${name}.wav`, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((s) => setTimeout(s, 3200));
}
