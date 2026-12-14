#!/usr/bin/env node
// 暫時的試音程式：只錄ㄅ、ㄆ的幾種念法給家長聽（不會進正式音檔）
import fs from 'node:fs';
const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const out = 'assets/audio/probe5'; fs.mkdirSync(out, { recursive: true });
const base = `https://${REGION}.tts.speech.microsoft.com/cognitiveservices`;
// 這個資源有哪些台灣國語聲音
const vl = await fetch(`${base}/voices/list`, { headers: { 'Ocp-Apim-Subscription-Key': KEY } });
if (vl.ok) console.log('VOICES', (await vl.json()).filter((v) => /zh-TW|zh-CN-.*Taiwan/.test(v.Locale) || v.Locale === 'zh-TW').map((v) => v.ShortName).join(','));
const sp = (voice, inner, rate = '-25%', extra = '') => `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW"><voice name="${voice}"><prosody rate="${rate}"${extra}>${inner}</prosody></voice></speak>`;
const Y = 'zh-TW-YunJheNeural', C = 'zh-TW-HsiaoChenNeural', D = 'zh-TW-HsiaoChen:DragonLatestNeural';
const ph = (p, c, a = 'sapi') => `<phoneme alphabet="${a}" ph="${p}">${c}</phoneme>`;
const S = { b: { p: 'ㄅㄛ', c: '玻', c2: '波', ipa: 'pwo', sym: 'ㄅ' }, p: { p: 'ㄆㄛ', c: '坡', c2: '潑', ipa: 'pʰwo', sym: 'ㄆ' } };
const V = {
  '1-now': (s) => sp(Y, ph(S[s].p, S[s].c), '-15%', ' pitch="-5%"'),
  '2-slow': (s) => sp(Y, ph(S[s].p, S[s].c), '-25%'),
  '3-neutral': (s) => sp(Y, ph(S[s].p + '˙', S[s].c), '-25%'),
  '4-char2': (s) => sp(Y, ph(S[s].p, S[s].c2), '-25%'),
  '5-plainchar': (s) => sp(Y, S[s].c2, '-25%'),
  '6-ipa': (s) => sp(Y, ph(S[s].ipa, S[s].c, 'ipa'), '-25%'),
  '7-slower': (s) => sp(Y, ph(S[s].p, S[s].c), '-40%'),
  '8-chen': (s) => sp(C, ph(S[s].p, S[s].c), '-25%'),
  'a-dragon': (s) => sp(D, ph(S[s].p, S[s].c), '-25%'),
  'b-dragon-plain': (s) => sp(D, S[s].c2, '-25%'),
  '9-word': (s) => sp(Y, `${ph(S[s].p, S[s].c)}<break time="400ms"/>${S[s].c}璃`.replace('璃', s === 'b' ? '璃' : '浪'), '-20%'),
};
for (const s of Object.keys(S)) for (const [k, f] of Object.entries(V)) {
  const name = `${out}/${S[s].sym}-${k}.wav`;
  if (fs.existsSync(name)) continue;
  let r;
  for (let t = 0; t < 5; t++) { r = await fetch(`${base}/v1`, { method: 'POST', headers: {
    'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'voice-probe' }, body: f(s) });
    if (r.status !== 429) break; await new Promise((x) => setTimeout(x, 10000)); }
  if (!r.ok) { console.log('FAIL', name, r.status, await r.text()); continue; }
  fs.writeFileSync(name, Buffer.from(await r.arrayBuffer())); console.log('ok', name);
  await new Promise((x) => setTimeout(x, 3100));
}
