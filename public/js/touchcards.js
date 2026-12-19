// Touch control (phones, tablets): a short tap on a card opens its details; dragging it onto a zone acts
// (shop: drag down onto your bag to buy; book: drag onto the «Сыграю» page to play).
// Mouse keeps the old behaviour: click buys / plays, right click shows details.
let suppressClickUntil = 0;
let lastTouch = 0;
// the click the browser sends after a touch must not buy / play the card a second time
document.addEventListener('click', (e) => {
  if (Date.now() < suppressClickUntil && e.target.closest?.('.card[data-touch]')) { e.preventDefault(); e.stopPropagation(); }
}, true);

export const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

const inside = (r, x, y, pad = 0) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;

// el: the card; onTap: show details; zone(): the drop target element; onDrop: act; canDrag: whether it can act now;
// label: what the drop zone says while dragging
export function touchCard(el, { onTap, zone, onDrop, canDrag = true, label = '', pad = 24, direction }) {
  const draggable = () => typeof canDrag === 'function' ? canDrag() : canDrag;
  el.dataset.touch = '1';
  // Android long press fires contextmenu: details are already opened by the tap, don't open them twice
  el.addEventListener('contextmenu', (e) => { if (Date.now() - lastTouch < 1500) { e.preventDefault(); e.stopImmediatePropagation(); } });
  // The book keeps its original drag behavior. In the shop only a downward
  // drag owns the card; an upward swipe scrolls the shelf.
  const downward = direction === 'down';
  const downDrag = (dx, dy) => dy > 0 && Math.abs(dx) <= dy * 1.5;
  let tsx = 0, tsy = 0, owned = null;
  let scrollBox = null, scrollStart = 0;
  el.addEventListener('touchstart', (t) => { if (t.touches.length === 1) { tsx = t.touches[0].clientX; tsy = t.touches[0].clientY; owned = null;
      scrollBox = downward && !globalThis.CSS?.supports?.('touch-action', 'pan-down') ? el.closest('.stall-zone') : null;
      scrollStart = scrollBox?.scrollTop ?? 0; } }, { passive: true });
  el.addEventListener('touchmove', (t) => {
    if (!draggable() || t.touches.length !== 1) return;
    if (owned === null) {
      const dx = t.touches[0].clientX - tsx, dy = t.touches[0].clientY - tsy;
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) { if (!downward && t.cancelable) t.preventDefault(); return; }
      owned = downward ? downDrag(dx, dy) : !(Math.abs(dx) > Math.abs(dy) * 1.5);
    }
    if (!owned && scrollBox) scrollBox.scrollTop = scrollStart - (t.touches[0].clientY - tsy);
    if ((owned || scrollBox) && t.cancelable) t.preventDefault();
  }, { passive: false });
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    lastTouch = Date.now();
    const sx = e.clientX, sy = e.clientY;
    let ghost = null, zoneEl = null, tag = null, over = false, cancelled = false, ghostScale = 1;
    const start = () => {
      const r = el.getBoundingClientRect();
      ghost = el.cloneNode(true);
      ghost.removeAttribute('data-uid');
      ghost.classList.add('touch-ghost');
      Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      // shrink around the finger so the card doesn't cover the drop zone and its label
      ghost.style.transformOrigin = `${sx - r.left}px ${sy - r.top}px`;
      ghostScale = Math.min(1, 110 / r.width);
      document.body.append(ghost);
      el.classList.add('touch-src');
      zoneEl = zone?.() || null;
      if (zoneEl) {
        zoneEl.classList.add('drop-zone');
        // the label is a separate fixed element: pseudo-elements of the zones are taken by their own decorations
        const zr = zoneEl.getBoundingClientRect();
        tag = document.createElement('div');
        tag.className = 'drop-label';
        tag.textContent = typeof label === 'function' ? label() : label;
        tag.style.left = (zr.left + zr.width / 2) + 'px';
        tag.style.top = (zr.top > 60 ? zr.top - 46 : zr.top + 8) + 'px';
        document.body.append(tag);
      }
      document.body.classList.add('touch-dragging');
    };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!ghost) {
        if (cancelled || Math.hypot(dx, dy) < 12) return;
        if (downward && !downDrag(dx, dy)) { cancelled = true; return; }
        if (!draggable()) { cancelled = true; return; }
        start();
      }
      ev.preventDefault();
      ghost.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-8, Math.min(8, dx / 12))}deg) scale(${ghostScale})`;
      over = !!zoneEl && inside(zoneEl.getBoundingClientRect(), ev.clientX, ev.clientY, pad);
      zoneEl?.classList.toggle('drop-over', over);
      ghost.classList.toggle('will-drop', over);
      tag?.classList.toggle('over', over);
    };
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      suppressClickUntil = Date.now() + 450;
      if (!ghost) {
        if (ev.type === 'pointerup' && !cancelled) onTap?.();
        return;
      }
      el.classList.remove('touch-src');
      if (zoneEl) zoneEl.classList.remove('drop-zone', 'drop-over');
      tag?.remove();
      document.body.classList.remove('touch-dragging');
      const g = ghost;
      const dropped = downward
        ? !!zoneEl && inside(zoneEl.getBoundingClientRect(), ev.clientX, ev.clientY, pad)
        : over;
      if (dropped && ev.type === 'pointerup') { g.remove(); onDrop?.(); return; }
      // not dropped on the zone: the card slides back
      g.classList.add('back');
      g.style.transform = 'none';
      setTimeout(() => g.remove(), 220);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
  return el;
}
