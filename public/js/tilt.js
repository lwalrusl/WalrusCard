// 3D tilt + glare for cards the player inspects (zoom, collection, chest, hand hover on desktop).
// Not on cards the player clicks to buy/play (shop, book): a 3D-tilted card moves its edge out from under the cursor,
// the hover drops, the tilt resets, the hover comes back — the card jitters and is hard to click.
const SEL = '.zoom .card, .coll-item .card, .chest-card .card, .auth-fan .card';
let active = null;

function reset(el) {
  if (!el) return;
  el.style.removeProperty('--tx'); el.style.removeProperty('--ty');
  el.style.removeProperty('--gx'); el.style.removeProperty('--gy');
  el.classList.remove('tilting');
}

export function initTilt() {
  if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest && e.target.closest(SEL);
    if (active && active !== el) { reset(active); active = null; }
    if (!el) return;
    active = el;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.classList.add('tilting');
    el.style.setProperty('--tx', ((px - .5) * 18).toFixed(2) + 'deg');
    el.style.setProperty('--ty', ((.5 - py) * 18).toFixed(2) + 'deg');
    el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
    el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
  }, { passive: true });
  document.addEventListener('pointerleave', () => { reset(active); active = null; });
}
