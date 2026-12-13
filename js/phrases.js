// 語音包共用的小工具（瀏覽器和錄音程式 tools/make-voices.mjs 都會用到，不能用到瀏覽器專屬的東西）

/** 一個聲音設定對應一個資料夾名稱，例如 zh-TW-YunJheNeural_p-5 */
export const voiceKey = (p) => p.voice + (p.pitch ? `_p${p.pitch.replace('%', '')}` : '');

/** 句子 → 檔名（FNV-1a 雜湊，和「英文小鎮」用的一樣） */
export function phraseHash(text) {
  let h = 0x811c9dc5;
  const s = String(text).trim();
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** say 可以是字串，或 [["zh","..."],["en","..."]] */
export function sayParts(say) {
  if (say == null) return [];
  if (typeof say === 'string') return [['zh', say]];
  return say.filter((p) => Array.isArray(p) && p.length >= 2).map((p) => [p[0], String(p[1])]);
}

/**
 * 遊戲裡所有會念出來的中文句子：data/voice-lines.json 的固定句子 + 每個題庫的題目和連連看的項目。
 * readJson(相對於網站根目錄的路徑) → 物件；listBanks() → 題庫路徑陣列
 */
export async function collectZh(readJson, listBanks) {
  const out = new Set();
  const add = (t) => { t = String(t ?? '').trim(); if (t) out.add(t); };
  const fixed = await readJson('data/voice-lines.json');
  (fixed.zh || []).forEach(add);
  for (const path of await listBanks()) {
    const bank = await readJson(path);
    for (const q of bank.questions || []) {
      for (const [lang, t] of sayParts(q.say ?? q.prompt)) if (lang === 'zh') add(t);
      for (const pair of q.pairs || []) for (const it of pair) if (it.say && it.sayLang === 'zh') add(it.say);
    }
  }
  return [...out];
}
