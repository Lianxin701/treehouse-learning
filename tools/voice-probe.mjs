#!/usr/bin/env node
// 暫時的試音程式：每個注音符號錄幾種念法，給家長挑（不會進正式音檔）
import fs from 'node:fs';
import { ZHUYIN } from '../js/phrases.js';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe4'; fs.mkdirSync(out, { recursive: true });
const sp = (voice, inner, extra = '') => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${voice}"><prosody rate="-15%"${extra}>${inner}</prosody></voice></speak>`;
const ph = (s) => `<phoneme alphabet="sapi" ph="${ZHUYIN[s].ph}">${ZHUYIN[s].char}</phoneme>`;
const V = {
  plain: (s) => sp('zh-TW-YunJheNeural', ph(s), ' pitch="-5%"'),
  chain: (s) => sp('zh-TW-YunJheNeural', `${ph(s)}<break time="700ms"/>${ph(s)}`, ' pitch="-5%"'),
  chen: (s) => sp('zh-TW-HsiaoChenNeural', ph(s)),
  yu: (s) => sp('zh-TW-HsiaoYuNeural', ph(s)),
};
for (const [i, s] of Object.keys(ZHUYIN).entries()) for (const [k, f] of Object.entries(V)) {
  const name = `${out}/${i.toString().padStart(2, '0')}-${k}.wav`;
  if (fs.existsSync(name)) continue;
  const r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: {
    'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body: f(s) });
  if (!r.ok) { console.log(name, r.status, await r.text()); await new Promise((x) => setTimeout(x, 8000)); continue; }
  fs.writeFileSync(name, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((x) => setTimeout(x, 3100));
}
