// 親子時間：爸爸媽媽出的「題目組」。
// 題目組存在 localStorage（settings.js），格式和題庫一樣，所以單人練習和「一起玩」都能直接用：
//   { id, name, char, age, questions: [ { type: "choose" | "count", ... } ] }
// 匯入的檔案不可信任，一律經過 normalizeSet() 只留下認得的欄位。

import { CHARACTERS } from './characters.js';

/** 出題時可以選的圖片（assets/img 裡的插圖），name 用來自動產生題目文字 */
export const PICTURES = [
  { id: 'apple', name: '蘋果' }, { id: 'banana', name: '香蕉' }, { id: 'grape', name: '葡萄' },
  { id: 'orange', name: '橘子' }, { id: 'strawberry', name: '草莓' }, { id: 'carrot', name: '紅蘿蔔' },
  { id: 'cat', name: '貓咪' }, { id: 'dog', name: '小狗' }, { id: 'fish', name: '魚' },
  { id: 'chick', name: '小雞' }, { id: 'duck', name: '鴨子' }, { id: 'elephant', name: '大象' },
  { id: 'frog', name: '青蛙' },
  { id: 'circle', name: '圓形' }, { id: 'square', name: '正方形' }, { id: 'triangle', name: '三角形' },
  { id: 'rectangle', name: '長方形' }, { id: 'oval', name: '橢圓形' }, { id: 'diamond', name: '菱形' },
  { id: 'star', name: '星星' }, { id: 'heart', name: '愛心' },
];
const PICTURE_IDS = new Set(PICTURES.map((p) => p.id));
export const pictureName = (id) => PICTURES.find((p) => p.id === id)?.name || '';

export const AGES = { '3-5': '小小班', '6-8': '低年級', '9-10': '中年級', '11-13': '高年級' };
export const MAX_QUESTIONS = 30;
export const MAX_OPTIONS = 4;
const MAX_TEXT = 60;

const str = (v, max = MAX_TEXT) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** 文字選項：純數字 → 數字卡；英文 → 英文字體，點到會念英文 */
export function textItem(raw) {
  const t = str(raw, 20);
  if (!t) return null;
  if (/^\d{1,4}$/.test(t)) return { num: Number(t) };
  if (/^[A-Za-z][A-Za-z .'-]*$/.test(t)) return { text: t, lang: 'en', say: t };
  return { text: t };
}

function normalizeItem(o) {
  if (!o || typeof o !== 'object') return null;
  if (typeof o.img === 'string' && PICTURE_IDS.has(o.img)) return { img: o.img, say: pictureName(o.img), sayLang: 'zh' };
  if (Number.isInteger(o.num) && o.num >= 0 && o.num <= 9999) return { num: o.num };
  if (typeof o.text === 'string') return textItem(o.text);
  return null;
}

/** 檢查一題；不合格回傳 null */
export function normalizeQuestion(q) {
  if (!q || typeof q !== 'object') return null;
  if (q.type === 'count') {
    const count = int(q.count, 1, 10);
    if (!PICTURE_IDS.has(q.item) || !count) return null;
    const prompt = str(q.prompt) || `把 ${count} 個${pictureName(q.item)}放進籃子`;
    return { level: 1, type: 'count', item: q.item, count, prompt };
  }
  if (q.type === 'choose') {
    const prompt = str(q.prompt);
    const options = (Array.isArray(q.options) ? q.options : []).slice(0, MAX_OPTIONS).map(normalizeItem);
    const answer = int(q.answer, 0, options.length - 1);
    if (!prompt || options.length < 2 || options.some((o) => !o) || answer == null) return null;
    const out = { level: 1, type: 'choose', prompt, options, answer };
    const v = q.visual;
    if (v && PICTURE_IDS.has(v.img) && Array.isArray(v.groups) && int(v.groups[0], 1, 10)) {
      out.visual = { img: v.img, groups: [v.groups[0]] };
    }
    return out;
  }
  return null;
}

export function normalizeSet(s) {
  if (!s || typeof s !== 'object') return null;
  const name = str(s.name, 20);
  const questions = (Array.isArray(s.questions) ? s.questions : []).slice(0, MAX_QUESTIONS)
    .map(normalizeQuestion).filter(Boolean);
  if (!name || !questions.length) return null;
  return {
    id: typeof s.id === 'string' && /^[\w-]{1,40}$/.test(s.id) ? s.id : newId(),
    name,
    char: CHARACTERS.some((c) => c.char === s.char) ? s.char : 'bear',
    age: AGES[s.age] ? s.age : '6-8',
    questions,
  };
}

export const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 把題目組變成「主題」的樣子，給單人練習和一起玩用 */
export function setToTopic(set) {
  const c = CHARACTERS.find((x) => x.char === set.char) || CHARACTERS[0];
  return {
    id: 'parent', name: set.name, sub: `${set.questions.length} 題`,
    char: c.char, charName: c.name, color: c.light,
    questions: set.questions,
  };
}
