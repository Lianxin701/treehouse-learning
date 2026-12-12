// 通用拖曳：用 Pointer Events，滑鼠、觸控、觸控筆都能用。
// 每個元素各自追蹤自己的手指（pointerId），所以多點觸控時互不干擾（多人模式會用到）。
// 輕點（沒有拖動）會觸發 onTap，讓還不會拖曳的小小孩用點的也能玩。

const MOVE_THRESHOLD = 8;

/**
 * @param {HTMLElement} el 可拖曳的元素
 * @param {object} opt
 * @param {(zone: HTMLElement|null) => void} opt.onDrop 放開時呼叫，zone 是放到的區域（沒有就是 null）
 * @param {() => void} [opt.onTap] 只點一下時呼叫
 * @param {() => void} [opt.onStart] 開始拖曳時呼叫
 * @param {string} [opt.zones] 放置區的 CSS 選擇器
 */
export function makeDraggable(el, { onDrop, onTap, onStart, zones = '[data-drop]' }) {
  let active = null; // { id, x0, y0, clone, dragging, over }

  const zoneAt = (x, y) => {
    const hit = document.elementFromPoint(x, y);
    return hit ? hit.closest(zones) : null;
  };

  const setOver = (zone) => {
    if (active.over === zone) return;
    active.over?.classList.remove('over');
    zone?.classList.add('over');
    active.over = zone;
  };

  const cleanup = () => {
    if (!active) return;
    active.clone?.remove();
    active.over?.classList.remove('over');
    el.classList.remove('ghost');
    active = null;
  };

  el.addEventListener('pointerdown', (e) => {
    if (active || el.dataset.locked === '1') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器 */ }
    active = { id: e.pointerId, x0: e.clientX, y0: e.clientY, clone: null, dragging: false, over: null };
  });

  el.addEventListener('pointermove', (e) => {
    if (!active || e.pointerId !== active.id) return;
    if (!active.dragging) {
      if (Math.hypot(e.clientX - active.x0, e.clientY - active.y0) < MOVE_THRESHOLD) return;
      active.dragging = true;
      const r = el.getBoundingClientRect();
      const c = el.cloneNode(true);
      c.classList.add('drag-clone');
      c.style.width = `${r.width}px`;
      c.style.height = `${r.height}px`;
      document.body.appendChild(c);
      active.clone = c;
      el.classList.add('ghost');
      onStart?.();
    }
    active.clone.style.left = `${e.clientX}px`;
    active.clone.style.top = `${e.clientY}px`;
    setOver(zoneAt(e.clientX, e.clientY));
  });

  const end = (e, cancelled) => {
    if (!active || e.pointerId !== active.id) return;
    const { dragging } = active;
    const zone = dragging && !cancelled ? zoneAt(e.clientX, e.clientY) : null;
    cleanup();
    if (cancelled) return;
    if (dragging) onDrop(zone);
    else onTap?.();
  };
  el.addEventListener('pointerup', (e) => end(e, false));
  el.addEventListener('pointercancel', (e) => end(e, true));

  // 鍵盤：Enter / 空白鍵 等於點一下
  el.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && el.dataset.locked !== '1') { e.preventDefault(); onTap?.(); }
  });
}
