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

/**
 * 注音符號單獨念出來時的念法（照台灣老師教的念法：ㄅ念ㄅㄜ、ㄉ念ㄉㄜ、ㄓ直接念ㄓ……，都念第一聲）。
 * 題目的 say 裡可以直接寫注音符號，例如 "ㄅ" 或 "哪一個注音念「ㄅ」？"：
 *   錄音（tools/make-voices.mjs）會用 ph 指定 Azure 的念法；
 *   沒有音檔、改用裝置語音時，換成 char 這個同音字來念。
 */
export const ZHUYIN = {
  ㄅ: { ph: 'ㄅㄜ', char: '玻' }, ㄆ: { ph: 'ㄆㄜ', char: '坡' }, ㄇ: { ph: 'ㄇㄜ', char: '摸' }, ㄈ: { ph: 'ㄈㄜ', char: '佛' },
  ㄉ: { ph: 'ㄉㄜ', char: '得' }, ㄊ: { ph: 'ㄊㄜ', char: '特' }, ㄋ: { ph: 'ㄋㄜ', char: '訥' }, ㄌ: { ph: 'ㄌㄜ', char: '勒' },
  ㄍ: { ph: 'ㄍㄜ', char: '哥' }, ㄎ: { ph: 'ㄎㄜ', char: '科' }, ㄏ: { ph: 'ㄏㄜ', char: '喝' },
  ㄐ: { ph: 'ㄐㄧ', char: '基' }, ㄑ: { ph: 'ㄑㄧ', char: '欺' }, ㄒ: { ph: 'ㄒㄧ', char: '希' },
  ㄓ: { ph: 'ㄓ', char: '知' }, ㄔ: { ph: 'ㄔ', char: '吃' }, ㄕ: { ph: 'ㄕ', char: '詩' }, ㄖ: { ph: 'ㄖ', char: '日' },
  ㄗ: { ph: 'ㄗ', char: '資' }, ㄘ: { ph: 'ㄘ', char: '雌' }, ㄙ: { ph: 'ㄙ', char: '思' },
  ㄚ: { ph: 'ㄚ', char: '啊' }, ㄛ: { ph: 'ㄛ', char: '喔' }, ㄜ: { ph: 'ㄜ', char: '鵝' }, ㄝ: { ph: 'ㄝ', char: '耶' },
  ㄞ: { ph: 'ㄞ', char: '哀' }, ㄟ: { ph: 'ㄟ', char: '欸' }, ㄠ: { ph: 'ㄠ', char: '凹' }, ㄡ: { ph: 'ㄡ', char: '歐' },
  ㄢ: { ph: 'ㄢ', char: '安' }, ㄣ: { ph: 'ㄜㄣˉ', char: '恩' }, ㄤ: { ph: 'ㄤ', char: '骯' }, ㄥ: { ph: 'ㄥ', char: '亨' },
  ㄦ: { ph: 'ㄦ', char: '兒' }, ㄧ: { ph: 'ㄧ', char: '衣' }, ㄨ: { ph: 'ㄨ', char: '屋' }, ㄩ: { ph: 'ㄩ', char: '迂' },
};
const ZHUYIN_RE = new RegExp(`[${Object.keys(ZHUYIN).join('')}]`, 'g');

/** 裝置語音不會念注音符號，先換成同音字 */
export const zhuyinToChars = (text) => String(text).replace(ZHUYIN_RE, (s) => ZHUYIN[s].char);
