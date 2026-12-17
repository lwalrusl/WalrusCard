// «Экономия заряда» (lite mode): the page stops all endless decorative loops, so a phone's GPU can rest
// between moves instead of drawing 60 frames a second forever. Gameplay effects (flying cards, hits, sparks) stay.
// html.lite is set before the first paint by theme-boot.js; this module owns the setting and the auto probe.
// zv_lite: 'on' | 'off' | absent = auto (on for touch devices, weak CPUs, data saver, reduced motion, slow frames).
import { ls } from './util.js';

const root = document.documentElement;
export const LITE_MODES = [['auto', 'Авто'], ['on', 'Включена'], ['off', 'Выключена']];
export const litePref = () => { const v = ls('zv_lite'); return v === 'on' || v === 'off' ? v : 'auto'; };
export const isLite = () => root.classList.contains('lite');

// the same rule as in theme-boot.js (kept in sync by hand: that file must stay a tiny classic script)
export function autoLite() {
  const mm = (q) => window.matchMedia && matchMedia(q).matches;
  return mm('(pointer: coarse)') || mm('(prefers-reduced-motion: reduce)')
    || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || !!navigator.connection?.saveData;
}
export function setLitePref(v) {
  ls('zv_lite', v === 'auto' ? null : v);
  root.classList.toggle('lite', v === 'on' || (v === 'auto' && (autoLite() || slowFrames)));
}

// Auto mode on a desktop: if the page cannot hold ~40 fps for a few seconds, it is a weak machine (or an iPhone in
// low-power mode, which caps at 30) — switch to lite for this visit. Runs once, only while the page is visible.
let slowFrames = false;
export function probeFrames() {
  if (litePref() !== 'auto' || isLite()) return;
  let n = 0, t0 = 0, hiddenDuring = false;
  const onVis = () => { hiddenDuring = true; };
  document.addEventListener('visibilitychange', onVis, { once: true });
  const f = (t) => {
    if (!t0) t0 = t;
    n++;
    if (t - t0 < 3000) return requestAnimationFrame(f);
    document.removeEventListener('visibilitychange', onVis);
    const fps = (n - 1) / ((t - t0) / 1000);
    if (!hiddenDuring && fps < 40) { slowFrames = true; root.classList.add('lite'); }
  };
  setTimeout(() => !document.hidden && requestAnimationFrame(f), 4000); // let the first screen settle first
}
