// 識字少的小朋友：在題目的關鍵字旁邊放小圖示（只用在小小班的生活常識、自然常識）。
// 關鍵詞 → 圖檔（assets/img/hint/*.webp，或既有的 assets/img/*.svg）。想加新詞，加在 HINTS 就好。
import { esc } from './ui.js';

const HINTS = {
  洗手: 'hint/wash-hands.webp', 吃飯: 'hint/eat.webp', 睡覺: 'hint/sleep.webp', 喝: 'hint/drink.webp',
  上學: 'hint/school.webp', 生日: 'hint/birthday.webp', 蛀牙: 'hint/cavity.webp', 冰箱: 'hint/fridge.webp',
  冬天: 'hint/cold.webp', 冷: 'hint/cold.webp', 燙: 'hint/hot.webp', 熱: 'hint/hot.webp', 健康: 'hint/healthy.webp',
  眼睛: 'hint/eye.webp', 鼻子: 'hint/nose.webp', 嘴巴: 'hint/mouth.webp', 耳朵: 'hint/ear.webp',
  手: 'hint/hand.webp', 四隻腳: 'hint/four-legs.webp', 腳: 'hint/foot.webp', 游泳: 'hint/swim.webp',
  飛: 'hint/fly.webp', 羽毛: 'hint/feather.webp', 鱗片: 'hint/scales.webp', 蟲: 'hint/bug.webp',
  吃草: 'hint/graze.webp', 草: 'hint/grass.webp', 土: 'hint/soil.webp', 巢: 'hint/nest.webp', 殼: 'hint/shell.webp',
  翅膀: 'hint/wings.webp', '水(?!果)': 'hint/water.webp', 搬食物: 'hint/ants.webp', 晚上: 'hint/night.webp',
  早上: 'hint/sunrise.webp', 生蛋: 'hint/lay-egg.webp', 雪: 'hint/snow.webp', 蜜: 'hint/nectar.webp',
  // 既有的圖
  下雨: 'rain.svg', 雨: 'rain.svg', 傘: 'umbrella.svg', 太陽: 'sun.svg', 月亮: 'moon.svg', 星星: 'star.svg',
  雲: 'cloud.svg', 刷牙: 'toothbrush.svg', 紅綠燈: 'traffic-light.svg',
};
const FILES = Object.entries(HINTS).sort((a, b) => b[0].length - a[0].length);
const RE = new RegExp(FILES.map(([k]) => `(${k})`).join('|'), 'g');
const MAX = 3; // 一題最多放幾個，避免畫面太擠

export const wantsHints = (topicId, ageId) => ageId === '3-5' && (topicId === 'life' || topicId === 'nature');

/** 回傳 HTML：關鍵字後面接小圖示（同一個圖一題只放一次；不會洩漏答案） */
export function hintHTML(text, q) {
  // 圖示若剛好就是這題的某個選項圖（等於洩漏答案），就不放
  const used = new Set((q?.options || []).map((o) => o.img && `${o.img}.svg`).filter(Boolean));
  let n = 0;
  let out = '';
  let last = 0;
  for (const m of text.matchAll(RE)) {
    const k = m.findIndex((g, i) => i > 0 && g !== undefined) - 1;
    const file = FILES[k][1];
    if (used.has(file) || n >= MAX) continue;
    used.add(file); n++;
    const end = m.index + m[0].length;
    out += esc(text.slice(last, end)) + `<img class="hint-ico" src="assets/img/${file}" alt="" draggable="false">`;
    last = end;
  }
  return out + esc(text.slice(last));
}
