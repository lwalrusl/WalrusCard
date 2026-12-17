import { paintUiIcons } from './theme.js';

// Any element with a title gets a styled hint.
export function initTooltips() {
  if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
  const tip = document.getElementById('tooltip');
  if (!tip) return;
  let cur = null, watch = null;
  const hide = () => { tip.classList.add('hidden'); cur = null; clearInterval(watch); watch = null; };
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('[title], [data-tip]');
    if (!el || el === cur) return;
    if (el.hasAttribute('title')) { const t = el.getAttribute('title'); el.removeAttribute('title'); if (t) el.dataset.tip = t; }
    const text = el.dataset.tip;
    if (!text) return;
    cur = el;
    // the game re-renders often: drop the tip if its element disappeared (checked only while a tip is shown)
    if (!watch) watch = setInterval(() => { if (cur && !cur.isConnected) hide(); }, 250);
    tip.textContent = text;
    paintUiIcons(tip);
    tip.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 8;
    if (y < 4) y = r.bottom + 8;
    x = Math.max(6, Math.min(innerWidth - tw - 6, x));
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  });
  document.addEventListener('mouseout', (e) => { if (cur && (!e.relatedTarget || !cur.contains(e.relatedTarget))) hide(); });
  document.addEventListener('pointerdown', hide, true);
  window.addEventListener('scroll', hide, true);
}
