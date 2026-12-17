import { sceneSVG } from './scenes.js';
import { grimArt } from './grim.js';
// Procedural chibi characters in SVG. Scene is 100x75; character stands at bottom center.
// Everything is drawn with simple shapes so it scales and looks consistent.

// GRIM (the default "dark book" theme): narrow dark eyes, shadows under them instead of blush, no smiles,
// ashen skin and no faces on objects. <html data-theme="kids"> brings the old cheerful chibi faces back.
const GRIM = typeof document === 'undefined' || document.documentElement.dataset.theme !== 'kids';
const OUT = GRIM ? '#1a1210' : '#3b2f2f'; // outline
const SW = 1.4;
const HEAD_K = 0.74, HEAD_DY = -4; // grim: head scale around the chin, and how far it rises onto the taller body

const SKIN = GRIM ? {
  human: '#d6bfa3', elf: '#d3d4c0', orc: '#7d8a5c', dwarf: '#c7a687', fey: '#c9c2d2',
} : {
  human: '#f8cfa6', elf: '#fde3cc', orc: '#8fce5a', dwarf: '#f2bf96', fey: '#e9d5ff',
};

function grimEyes(cx, cy, opts) {
  const dx = opts.dx ?? 6.5, r = (opts.r ?? 3.4) * 0.95;
  const e = (x) => opts.closed
    ? `<path d="M${x - r} ${cy} q${r} ${r * 0.5} ${r * 2} 0" fill="none" stroke="${OUT}" stroke-width="1.3" stroke-linecap="round"/>`
    : `<path d="M${x - r} ${cy} q${r} ${-r * 0.8} ${r * 2} 0 q${-r} ${r * 0.6} ${-r * 2} 0z" fill="#120a08"/>`
      + `<circle cx="${x + 0.5}" cy="${cy - 0.3}" r="${(r * 0.2).toFixed(2)}" fill="${opts.color && opts.color !== '#2b1d1d' ? opts.color : '#cdb98e'}" opacity=".85"/>`
      + `<path d="M${x - r - 0.6} ${cy - 0.2} q${r + 0.6} ${-r * 1.05} ${r * 2 + 1.2} 0" fill="none" stroke="${OUT}" stroke-width="1.3" stroke-linecap="round"/>`;
  const brows = opts.angry
    ? `<path d="M${cx - dx - 3.5} ${cy - r - 2.8} l5.5 2.4" stroke="${OUT}" stroke-width="1.7" stroke-linecap="round"/><path d="M${cx + dx + 3.5} ${cy - r - 2.8} l-5.5 2.4" stroke="${OUT}" stroke-width="1.7" stroke-linecap="round"/>`
    : `<path d="M${cx - dx - 3.2} ${cy - r - 1.6} q3 -1.4 5.6 0.4" fill="none" stroke="${OUT}" stroke-width="1.4" stroke-linecap="round"/><path d="M${cx + dx + 3.2} ${cy - r - 1.6} q-3 -1.4 -5.6 0.4" fill="none" stroke="${OUT}" stroke-width="1.4" stroke-linecap="round"/>`;
  return e(cx - dx) + e(cx + dx) + brows;
}
function eyes(cx, cy, opts = {}) {
  if (GRIM) return grimEyes(cx, cy, opts);
  const dx = opts.dx ?? 6.5, r = opts.r ?? 3.4;
  const e = (x) => opts.closed
    ? `<path d="M${x - r} ${cy} q${r} ${r * 0.9} ${r * 2} 0" fill="none" stroke="${OUT}" stroke-width="1.3" stroke-linecap="round"/>`
    : `<ellipse cx="${x}" cy="${cy}" rx="${r * 0.85}" ry="${r}" fill="#fff" stroke="${OUT}" stroke-width="1"/>
       <circle cx="${x + 0.4}" cy="${cy + 0.6}" r="${r * 0.55}" fill="${opts.color || '#2b1d1d'}"/>
       <circle cx="${x + 1.1}" cy="${cy - 0.4}" r="${r * 0.22}" fill="#fff"/>`;
  const brows = opts.angry
    ? `<path d="M${cx - dx - 3} ${cy - r - 2.5} l5 2" stroke="${OUT}" stroke-width="1.4" stroke-linecap="round"/><path d="M${cx + dx + 3} ${cy - r - 2.5} l-5 2" stroke="${OUT}" stroke-width="1.4" stroke-linecap="round"/>`
    : '';
  return e(cx - dx) + e(cx + dx) + brows;
}
function blush(cx, cy, dx = 10) {
  // grim: tired shadows under the eyes instead of pink cheeks
  if (GRIM) { const ex = dx * 0.65; return `<path d="M${cx - ex - 3} ${cy - 3.2} q3 1.8 6 0 M${cx + ex - 3} ${cy - 3.2} q3 1.8 6 0" fill="none" stroke="#000" stroke-width=".9" opacity=".3"/>`; }
  return `<ellipse cx="${cx - dx}" cy="${cy}" rx="3" ry="1.8" fill="#ff8fa3" opacity=".55"/><ellipse cx="${cx + dx}" cy="${cy}" rx="3" ry="1.8" fill="#ff8fa3" opacity=".55"/>`;
}
function mouth(cx, cy, kind = 'smile') {
  if (GRIM && kind === 'grin') return `<path d="M${cx - 4} ${cy + 0.6} q4 1 8 -1.6" fill="none" stroke="${OUT}" stroke-width="1.2" stroke-linecap="round"/>`;
  if (GRIM && kind !== 'open' && kind !== 'o') return `<path d="M${cx - 2.8} ${cy + 0.8} q2.8 -0.9 5.6 0" fill="none" stroke="${OUT}" stroke-width="1.1" stroke-linecap="round"/>`;
  if (kind === 'open') return `<path d="M${cx - 3.5} ${cy} q3.5 5 7 0z" fill="#7f1d1d" stroke="${OUT}" stroke-width="1"/>`;
  if (kind === 'grin') return `<path d="M${cx - 5} ${cy - 1} q5 6 10 0z" fill="#fff" stroke="${OUT}" stroke-width="1.1"/>`;
  if (kind === 'o') return `<ellipse cx="${cx}" cy="${cy + 1}" rx="1.8" ry="2.2" fill="#7f1d1d" stroke="${OUT}" stroke-width=".9"/>`;
  return `<path d="M${cx - 3} ${cy} q3 3 6 0" fill="none" stroke="${OUT}" stroke-width="1.3" stroke-linecap="round"/>`;
}

// ---------- items (held at right hand ~ (66,52)) ----------
const ITEMS = {
  sword: `<g transform="translate(66 54) rotate(-35)"><rect x="-1.6" y="-26" width="3.2" height="22" rx="1" fill="#e5e7eb" stroke="${OUT}" stroke-width="1"/><rect x="-5" y="-5" width="10" height="2.6" rx="1" fill="#f59e0b" stroke="${OUT}" stroke-width="1"/><rect x="-1.3" y="-2.5" width="2.6" height="6" fill="#92400e" stroke="${OUT}" stroke-width="1"/></g>`,
  bow: `<g transform="translate(68 48)"><path d="M0 -16 q10 16 0 32" fill="none" stroke="#92400e" stroke-width="2.6" stroke-linecap="round"/><path d="M0 -16 v32" stroke="#e5e7eb" stroke-width=".9"/><path d="M-10 0 h14" stroke="${OUT}" stroke-width="1.2"/><path d="M4 0 l-3 -2 v4z" fill="#9ca3af"/></g>`,
  staff: (top = '#fde047') => `<g transform="translate(68 50)"><rect x="-1.3" y="-26" width="2.6" height="34" rx="1" fill="#a16207" stroke="${OUT}" stroke-width=".9"/><circle cx="0" cy="-28" r="4.5" fill="${top}" stroke="${OUT}" stroke-width="1"/><circle cx="-1.4" cy="-29.5" r="1.4" fill="#fff" opacity=".8"/></g>`,
  shield: (c = '#3b82f6') => `<g transform="translate(30 54)"><path d="M-9 -10 h18 v8 q0 10 -9 14 q-9 -4 -9 -14z" fill="${c}" stroke="${OUT}" stroke-width="1.3"/><path d="M0 -8 v18 M-7 -2 h14" stroke="#fde047" stroke-width="2"/></g>`,
  hammer: `<g transform="translate(67 52) rotate(-25)"><rect x="-1.4" y="-18" width="2.8" height="22" fill="#92400e" stroke="${OUT}" stroke-width=".9"/><rect x="-7" y="-24" width="14" height="8" rx="1.5" fill="#9ca3af" stroke="${OUT}" stroke-width="1.1"/></g>`,
  pickaxe: `<g transform="translate(67 52) rotate(-25)"><rect x="-1.4" y="-18" width="2.8" height="22" fill="#92400e" stroke="${OUT}" stroke-width=".9"/><path d="M-12 -18 q12 -9 24 0 q-12 -5 -24 0z" fill="#cbd5e1" stroke="${OUT}" stroke-width="1.1"/></g>`,
  axe: `<g transform="translate(67 52) rotate(-20)"><rect x="-1.4" y="-22" width="2.8" height="26" fill="#92400e" stroke="${OUT}" stroke-width=".9"/><path d="M1 -22 q11 2 11 9 q0 7 -11 7z" fill="#cbd5e1" stroke="${OUT}" stroke-width="1.1"/></g>`,
  club: `<g transform="translate(67 52) rotate(-25)"><path d="M-2 4 l-1 -16 q4 -14 9 -2 l-4 18z" fill="#a16207" stroke="${OUT}" stroke-width="1.1"/><circle cx="2" cy="-12" r="1" fill="${OUT}"/><circle cx="-0.5" cy="-6" r="1" fill="${OUT}"/></g>`,
  drum: `<g transform="translate(50 60)"><ellipse cx="0" cy="-4" rx="11" ry="3.5" fill="#fef3c7" stroke="${OUT}" stroke-width="1.1"/><path d="M-11 -4 v9 q11 6 22 0 v-9" fill="#dc2626" stroke="${OUT}" stroke-width="1.1"/><path d="M-11 0 l6 5 l6 -5 l6 5 l5 -4" fill="none" stroke="#fde047" stroke-width="1.2"/></g>`,
  pie: `<g transform="translate(66 52)"><ellipse cx="0" cy="0" rx="8" ry="3.5" fill="#fbbf24" stroke="${OUT}" stroke-width="1.1"/><path d="M-7 -1 q7 -7 14 0" fill="#f59e0b" stroke="${OUT}" stroke-width="1"/><path d="M-3 -4 v2 M0 -5 v2 M3 -4 v2" stroke="#92400e" stroke-width=".8"/></g>`,
  bag: `<g transform="translate(66 54)"><path d="M-7 -6 q-3 12 7 12 q10 0 7 -12z" fill="#d97706" stroke="${OUT}" stroke-width="1.1"/><path d="M-5 -7 h10" stroke="${OUT}" stroke-width="1.6"/><text x="0" y="4" font-size="7" text-anchor="middle" fill="#fef3c7" font-weight="900">$</text></g>`,
  lute: `<g transform="translate(64 54) rotate(-30)"><ellipse cx="0" cy="2" rx="6" ry="7" fill="#d97706" stroke="${OUT}" stroke-width="1.1"/><circle cx="0" cy="1" r="1.8" fill="#78350f"/><rect x="-1.2" y="-16" width="2.4" height="12" fill="#92400e" stroke="${OUT}" stroke-width=".8"/></g>`,
  mug: `<g transform="translate(66 52)"><rect x="-5" y="-6" width="10" height="11" rx="1.5" fill="#fbbf24" stroke="${OUT}" stroke-width="1.1"/><path d="M5 -3 q5 0 5 3 q0 3 -5 3" fill="none" stroke="${OUT}" stroke-width="1.3"/><ellipse cx="0" cy="-6.5" rx="5.5" ry="2" fill="#fff" stroke="${OUT}" stroke-width=".9"/></g>`,
  wand: `<g transform="translate(67 50) rotate(-30)"><rect x="-1" y="-14" width="2" height="16" fill="#7c3aed" stroke="${OUT}" stroke-width=".8"/><path d="M0 -21 l1.8 4 4.2 .4 -3.2 2.8 1 4.2 -3.8 -2.2 -3.8 2.2 1 -4.2 -3.2 -2.8 4.2 -.4z" fill="#fde047" stroke="${OUT}" stroke-width=".8"/></g>`,
  broom: `<g transform="translate(64 54) rotate(-40)"><rect x="-1" y="-22" width="2" height="24" fill="#92400e"/><path d="M-5 2 h10 l2 9 h-14z" fill="#fbbf24" stroke="${OUT}" stroke-width="1"/></g>`,
  basket: `<g transform="translate(66 56)"><path d="M-8 -3 h16 l-2 8 h-12z" fill="#d97706" stroke="${OUT}" stroke-width="1.1"/><path d="M-6 -3 q6 -10 12 0" fill="none" stroke="${OUT}" stroke-width="1.2"/><circle cx="-3" cy="-4" r="2.4" fill="#22c55e"/><circle cx="2" cy="-5" r="2.4" fill="#4ade80"/></g>`,
  book: `<g transform="translate(66 54)"><rect x="-7" y="-5" width="14" height="10" rx="1" fill="#2563eb" stroke="${OUT}" stroke-width="1.1"/><path d="M0 -5 v10" stroke="#fde047" stroke-width="1.2"/></g>`,
  none: '',
};
const item = (name, arg) => (typeof ITEMS[name] === 'function' ? ITEMS[name](arg) : ITEMS[name] || '');

// ---------- hats / hair ----------
function hat(kind, cx, top, c) {
  switch (kind) {
    case 'helmet': return `<path d="M${cx - 17} ${top + 10} q0 -14 17 -14 q17 0 17 14z" fill="${c || '#cbd5e1'}" stroke="${OUT}" stroke-width="${SW}"/><rect x="${cx - 18}" y="${top + 8}" width="36" height="4" rx="2" fill="${c || '#94a3b8'}" stroke="${OUT}" stroke-width="1"/>`;
    case 'plume': return hat('helmet', cx, top, c) + `<path d="M${cx} ${top - 4} q4 -10 12 -8 q-6 2 -8 10z" fill="#ef4444" stroke="${OUT}" stroke-width="1"/>`;
    case 'crown': return `<path d="M${cx - 12} ${top + 4} l0 -10 l6 5 l6 -8 l6 8 l6 -5 l0 10z" fill="#fbbf24" stroke="${OUT}" stroke-width="${SW}"/><circle cx="${cx}" cy="${top - 1}" r="1.8" fill="#ef4444"/>`;
    case 'witch': return `<path d="M${cx - 20} ${top + 7} q20 -6 40 0 l-3 2 h-34z" fill="${c || '#6d28d9'}" stroke="${OUT}" stroke-width="${SW}"/><path d="M${cx - 11} ${top + 5} l9 -24 q3 -2 4 2 l9 22z" fill="${c || '#6d28d9'}" stroke="${OUT}" stroke-width="${SW}"/><rect x="${cx - 10}" y="${top + 1}" width="20" height="3" fill="#fde047"/>`;
    case 'hood': return `<path d="M${cx - 19} ${top + 22} q-2 -26 19 -27 q21 1 19 27 q-4 -12 -19 -13 q-15 1 -19 13z" fill="${c || '#15803d'}" stroke="${OUT}" stroke-width="${SW}"/>`;
    case 'tophat': return `<rect x="${cx - 9}" y="${top - 12}" width="18" height="15" rx="1.5" fill="#1f2937" stroke="${OUT}" stroke-width="${SW}"/><rect x="${cx - 15}" y="${top + 2}" width="30" height="3.5" rx="1.5" fill="#1f2937" stroke="${OUT}" stroke-width="1"/><rect x="${cx - 9}" y="${top - 2}" width="18" height="2.5" fill="#dc2626"/>`;
    case 'kerchief': return `<path d="M${cx - 17} ${top + 10} q1 -15 17 -15 q16 0 17 15 q-17 -6 -34 0z" fill="${c || '#ef4444'}" stroke="${OUT}" stroke-width="${SW}"/><circle cx="${cx - 7}" cy="${top + 1}" r="1.4" fill="#fff"/><circle cx="${cx + 5}" cy="${top}" r="1.4" fill="#fff"/><circle cx="${cx + 11}" cy="${top + 5}" r="1.4" fill="#fff"/>`;
    case 'horns': return `<path d="M${cx - 14} ${top + 4} q-10 -6 -8 -16 q4 8 12 10z" fill="#f5f5f4" stroke="${OUT}" stroke-width="1.1"/><path d="M${cx + 14} ${top + 4} q10 -6 8 -16 q-4 8 -12 10z" fill="#f5f5f4" stroke="${OUT}" stroke-width="1.1"/>` + hat('helmet', cx, top + 2, c || '#78716c');
    case 'feathers': return `<path d="M${cx - 14} ${top + 6} h28" stroke="#dc2626" stroke-width="3"/>${[-10, -4, 2, 8].map((dx, i) => `<path d="M${cx + dx} ${top + 5} q${i % 2 ? 3 : -3} -12 ${i % 2 ? 1 : -1} -16 q4 6 3 16z" fill="${['#f59e0b', '#22c55e', '#3b82f6', '#ef4444'][i]}" stroke="${OUT}" stroke-width=".8"/>`).join('')}`;
    case 'flowers': return [-12, -5, 3, 11].map((dx, i) => `<circle cx="${cx + dx}" cy="${top + 4 - (i % 2) * 2}" r="3.3" fill="${['#f472b6', '#fde047', '#a78bfa', '#fb7185'][i]}" stroke="${OUT}" stroke-width=".8"/><circle cx="${cx + dx}" cy="${top + 4 - (i % 2) * 2}" r="1.1" fill="#fff"/>`).join('');
    case 'lamp': return hat('helmet', cx, top, '#facc15') + `<circle cx="${cx}" cy="${top + 2}" r="3.2" fill="#fff7c2" stroke="${OUT}" stroke-width="1"/><path d="M${cx - 4} ${top - 2} l-8 -8 M${cx + 4} ${top - 2} l8 -8 M${cx} ${top - 3} v-9" stroke="#fde047" stroke-width="1.3" opacity=".8"/>`;
    case 'mushroom': return `<path d="M${cx - 19} ${top + 8} q1 -19 19 -19 q18 0 19 19z" fill="#ef4444" stroke="${OUT}" stroke-width="${SW}"/><circle cx="${cx - 8}" cy="${top - 2}" r="2.6" fill="#fff"/><circle cx="${cx + 6}" cy="${top - 5}" r="2" fill="#fff"/><circle cx="${cx + 11}" cy="${top + 3}" r="2.2" fill="#fff"/>`;
    case 'nightcap': return `<path d="M${cx - 16} ${top + 8} q4 -18 20 -14 q12 4 16 18 q-2 2 -4 0 q-4 -10 -10 -10 q8 6 -2 6z" fill="${c || '#6366f1'}" stroke="${OUT}" stroke-width="${SW}"/><circle cx="${cx + 18}" cy="${top + 13}" r="3" fill="#fff" stroke="${OUT}" stroke-width=".8"/>`;
    case 'halo': return `<ellipse cx="${cx}" cy="${top - 4}" rx="11" ry="3" fill="none" stroke="#fde047" stroke-width="2.4"/>`;
    default: return '';
  }
}

function hair(style, cx, cy, r, c) {
  switch (style) {
    case 'short': return `<path d="M${cx - r} ${cy - 2} q0 -${r + 2} ${r} -${r + 2} q${r} 0 ${r} ${r + 2} q-6 -6 -10 -3 q-4 -4 -10 0 q-4 -3 -${r - 10} 3z" fill="${c}" stroke="${OUT}" stroke-width="${SW}"/>`;
    case 'long': return `<path d="M${cx - r - 1} ${cy + 10} q-3 -${r + 14} ${r + 1} -${r + 13} q${r + 4} -1 ${r + 1} ${r + 13} q-3 -12 -6 -16 q-6 4 -${r + 2} 0 q-4 6 -6 16z" fill="${c}" stroke="${OUT}" stroke-width="${SW}"/>`;
    case 'bun': return `<circle cx="${cx}" cy="${cy - r - 2}" r="6" fill="${c}" stroke="${OUT}" stroke-width="${SW}"/>` + hair('short', cx, cy, r, c);
    case 'mohawk': return `<path d="M${cx - 4} ${cy - r + 2} q4 -14 8 0z" fill="${c}" stroke="${OUT}" stroke-width="1.1"/>`;
    default: return '';
  }
}

// ---------- full characters ----------
function humanoid(o) {
  const cx = 50, cy = o.big ? 30 : 32, r = o.big ? 17 : 15.5;
  const skin = o.skin || SKIN[o.race] || SKIN.human;
  const outfit = o.outfit || '#3b82f6';
  let s = '';
  // wings behind
  if (o.wings) s += `<g opacity=".85"><ellipse cx="${cx - 17}" cy="50" rx="13" ry="8" transform="rotate(-30 ${cx - 17} 50)" fill="#c7d2fe" stroke="${OUT}" stroke-width="1"/><ellipse cx="${cx + 17}" cy="50" rx="13" ry="8" transform="rotate(30 ${cx + 17} 50)" fill="#c7d2fe" stroke="${OUT}" stroke-width="1"/></g>`;
  if (o.cape) s += `<path d="M${cx - 14} 46 q-6 20 -4 29 h36 q2 -9 -4 -29z" fill="${o.cape}" stroke="${OUT}" stroke-width="${SW}"/>`;
  // grim proportions: the head shrinks around the chin and sits on a taller body (no big-headed chibi)
  const headT = GRIM ? `<g transform="translate(0 ${HEAD_DY}) translate(${cx} ${cy + r}) scale(${HEAD_K}) translate(${-cx} ${-(cy + r)})">` : '';
  if (o.hat === 'hood') s += headT + `<path d="M${cx - 19} 40 q-2 -26 19 -27 q21 1 19 27z" fill="${o.hatColor || '#15803d'}" stroke="${OUT}" stroke-width="${SW}"/>` + (GRIM ? '</g>' : '');
  // body
  const bw = o.wide ? 17 : 13;
  const bt = GRIM ? 43 : 51; // top of the body (shoulders)
  s += `<path d="M${cx - bw} 75 q-1 ${bt - 73} ${bw} ${bt - 75} q${bw + 1} 2 ${bw} ${75 - bt}z" fill="${outfit}" stroke="${OUT}" stroke-width="${SW}"/>`;
  s += `<path d="M${cx + 2} ${bt + 1} q${bw - 2} 3 ${bw - 1} ${74 - bt} h-${bw - 2} z" fill="#000" opacity=".1"/><path d="M${cx - bw + 3} 72 q0 -14 ${bw - 4} -18" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="${GRIM ? 0.12 : 0.3}"/>`;
  if (o.belt) s += `<rect x="${cx - bw + 1}" y="64" width="${bw * 2 - 2}" height="3" fill="#78350f"/><rect x="${cx - 2}" y="63.5" width="4" height="4" fill="#fde047" stroke="${OUT}" stroke-width=".6"/>`;
  if (o.apron) s += `<path d="M${cx - 8} 56 h16 v19 h-16z" fill="#e7e5e4" stroke="${OUT}" stroke-width="1"/>`;
  // arms
  s += `<circle cx="${cx - bw - 1}" cy="60" r="4" fill="${skin}" stroke="${OUT}" stroke-width="1.1"/><circle cx="${cx + bw + 2}" cy="56" r="4" fill="${skin}" stroke="${OUT}" stroke-width="1.1"/>`;
  // ears behind head
  const headStart = s.length;
  if (o.ears === 'pointy') s += `<path d="M${cx - r + 1} ${cy} l-11 -7 l9 12z" fill="${skin}" stroke="${OUT}" stroke-width="1.1"/><path d="M${cx + r - 1} ${cy} l11 -7 l-9 12z" fill="${skin}" stroke="${OUT}" stroke-width="1.1"/>`;
  if (o.ears === 'round' || o.ears === 'orc') s += `<circle cx="${cx - r}" cy="${cy + 2}" r="4" fill="${skin}" stroke="${OUT}" stroke-width="1.1"/><circle cx="${cx + r}" cy="${cy + 2}" r="4" fill="${skin}" stroke="${OUT}" stroke-width="1.1"/>`;
  if (o.hairBack) s += `<path d="M${cx - r - 2} ${cy + 16} q-2 -20 ${r + 2} -22 q${r + 4} 2 ${r + 2} 22z" fill="${o.hairBack}" stroke="${OUT}" stroke-width="${SW}"/>`;
  // head
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${skin}" stroke="${OUT}" stroke-width="${SW}"/>`;
  // soft cel shading: shadow on the lower right of the face, highlight on the upper left
  s += `<path d="M${cx + r * 0.95} ${cy + r * 0.25} A${r} ${r} 0 0 1 ${cx - r * 0.3} ${cy + r * 0.95} A${r * 1.15} ${r * 1.15} 0 0 0 ${cx + r * 0.95} ${cy + r * 0.25}z" fill="#000" opacity=".09"/>`;
  s += `<ellipse cx="${cx - r * 0.42}" cy="${cy - r * 0.5}" rx="${r * 0.32}" ry="${r * 0.18}" transform="rotate(-35 ${cx - r * 0.42} ${cy - r * 0.5})" fill="#fff" opacity="${GRIM ? 0.12 : 0.35}"/>`;
  s += hair(o.hair, cx, cy, r, o.hairColor || '#7c4a1e');
  s += eyes(cx, cy + 1, { angry: o.angry, closed: o.sleepy, color: o.eyeColor });
  s += blush(cx, cy + 6);
  if (o.beard) s += `<path d="M${cx - r + 2} ${cy + 4} q${r - 2} ${r + 14} ${r * 2 - 4} 0 q-4 5 -${r - 2} 5 q-${r - 6} 0 -${r - 2} -5z" fill="${o.beard}" stroke="${OUT}" stroke-width="${SW}"/><path d="M${cx - 4} ${cy + 8} ${GRIM ? 'q4 -0.6 8 0' : 'q4 3 8 0'}" fill="none" stroke="${OUT}" stroke-width="1.2"/>`;
  else s += mouth(cx, cy + 8, o.mouth);
  if (o.tusks) s += `<path d="M${cx - 5} ${cy + 9} l1 -4 l1.6 4z M${cx + 3.4} ${cy + 9} l1 -4 l1.6 4z" fill="#fff" stroke="${OUT}" stroke-width=".8"/>`;
  if (o.glasses) s += `<circle cx="${cx - 6.5}" cy="${cy + 1}" r="4.4" fill="none" stroke="${OUT}" stroke-width="1.1"/><circle cx="${cx + 6.5}" cy="${cy + 1}" r="4.4" fill="none" stroke="${OUT}" stroke-width="1.1"/><path d="M${cx - 2} ${cy + 1} h4" stroke="${OUT}" stroke-width="1.1"/>`;
  if (o.antennae) s += `<path d="M${cx - 5} ${cy - r + 1} q-4 -10 -8 -12 M${cx + 5} ${cy - r + 1} q4 -10 8 -12" fill="none" stroke="${OUT}" stroke-width="1.1"/><circle cx="${cx - 13}" cy="${cy - r - 11}" r="2.4" fill="#fde047" stroke="${OUT}" stroke-width=".8"/><circle cx="${cx + 13}" cy="${cy - r - 11}" r="2.4" fill="#fde047" stroke="${OUT}" stroke-width=".8"/>`;
  if (o.hat && o.hat !== 'hood') s += hat(o.hat, cx, cy - r - 1, o.hatColor);
  if (o.hat === 'hood') s += `<path d="M${cx - 17} ${cy - 2} q2 -${r + 3} 17 -${r + 3} q15 0 17 ${r + 3} q-6 -9 -17 -9 q-11 0 -17 9z" fill="${o.hatColor || '#15803d'}" stroke="${OUT}" stroke-width="${SW}"/>`;
  if (GRIM) s = s.slice(0, headStart) + headT + s.slice(headStart) + '</g>';
  if (o.shield) s += item('shield', o.shield);
  s += item(o.item, o.itemArg);
  if (o.glow) s += `<circle cx="${cx}" cy="40" r="34" fill="url(#glow)" opacity=".5"/>`;
  return s;
}

const ANIMALS = {
  wolf: { fur: '#9ca3af', muzzle: '#e5e7eb', ears: 'pointy', nose: '#1f2937' },
  fox: { fur: '#f97316', muzzle: '#fff7ed', ears: 'pointy', nose: '#1f2937' },
  bear: { fur: '#a16207', muzzle: '#fde68a', ears: 'round', nose: '#3b2f2f' },
  tiger: { fur: '#fb923c', muzzle: '#fff', ears: 'round', nose: '#be123c', stripes: true },
  hare: { fur: '#e7e5e4', muzzle: '#fff', ears: 'long', nose: '#f472b6' },
  lion: { fur: '#fbbf24', muzzle: '#fef3c7', ears: 'round', nose: '#7c2d12', mane: '#c2410c' },
  owl: { fur: '#a78bfa', muzzle: '#ede9fe', ears: 'tufts', beak: true },
  eagle: { fur: '#92400e', muzzle: '#fff', ears: 'none', beak: true },
  squirrel: { fur: '#ea580c', muzzle: '#fed7aa', ears: 'tufts', nose: '#3b2f2f', tail: '#c2410c' },
  boar: { fur: '#a8a29e', muzzle: '#fecdd3', ears: 'pointy', nose: '#fda4af', snout: true, tusks: true },
};
function animal(kind, o = {}) {
  const a = ANIMALS[kind];
  const cx = 50, cy = 33, r = 16;
  let s = '';
  const outfit = o.outfit || null;
  // body
  s += `<path d="M${cx - 14} 75 q-1 -22 14 -24 q15 2 14 24z" fill="${outfit || a.fur}" stroke="${OUT}" stroke-width="${SW}"/>`;
  if (!outfit) s += `<ellipse cx="${cx}" cy="67" rx="8" ry="8" fill="${a.muzzle}" opacity=".9"/>`;
  s += `<circle cx="${cx - 15}" cy="60" r="4.2" fill="${a.fur}" stroke="${OUT}" stroke-width="1.1"/><circle cx="${cx + 16}" cy="56" r="4.2" fill="${a.fur}" stroke="${OUT}" stroke-width="1.1"/>`;
  if (a.tail) s += `<path d="M${cx + 10} 72 q22 -6 16 -30 q-4 -10 -12 -4 q8 10 -8 30z" fill="${a.tail}" stroke="${OUT}" stroke-width="${SW}"/>`;
  if (a.mane) s += `<circle cx="${cx}" cy="${cy + 1}" r="${r + 7}" fill="${a.mane}" stroke="${OUT}" stroke-width="${SW}"/>`;
  // ears
  if (a.ears === 'pointy') s += `<path d="M${cx - 13} ${cy - 8} l-3 -15 l12 8z" fill="${a.fur}" stroke="${OUT}" stroke-width="1.2"/><path d="M${cx + 13} ${cy - 8} l3 -15 l-12 8z" fill="${a.fur}" stroke="${OUT}" stroke-width="1.2"/><path d="M${cx - 12} ${cy - 10} l-1.5 -8 l6 4z M${cx + 12} ${cy - 10} l1.5 -8 l-6 4z" fill="#fda4af"/>`;
  if (a.ears === 'round') s += `<circle cx="${cx - 12}" cy="${cy - 12}" r="6" fill="${a.fur}" stroke="${OUT}" stroke-width="1.2"/><circle cx="${cx + 12}" cy="${cy - 12}" r="6" fill="${a.fur}" stroke="${OUT}" stroke-width="1.2"/><circle cx="${cx - 12}" cy="${cy - 12}" r="3" fill="${a.muzzle}"/><circle cx="${cx + 12}" cy="${cy - 12}" r="3" fill="${a.muzzle}"/>`;
  if (a.ears === 'long') s += `<ellipse cx="${cx - 7}" cy="${cy - 22}" rx="4.5" ry="13" fill="${a.fur}" stroke="${OUT}" stroke-width="1.2" transform="rotate(-10 ${cx - 7} ${cy - 22})"/><ellipse cx="${cx + 7}" cy="${cy - 22}" rx="4.5" ry="13" fill="${a.fur}" stroke="${OUT}" stroke-width="1.2" transform="rotate(12 ${cx + 7} ${cy - 22})"/><ellipse cx="${cx - 7}" cy="${cy - 22}" rx="2" ry="9" fill="#fbcfe8" transform="rotate(-10 ${cx - 7} ${cy - 22})"/><ellipse cx="${cx + 7}" cy="${cy - 22}" rx="2" ry="9" fill="#fbcfe8" transform="rotate(12 ${cx + 7} ${cy - 22})"/>`;
  if (a.ears === 'tufts') s += `<path d="M${cx - 12} ${cy - 10} l-5 -10 l10 5z M${cx + 12} ${cy - 10} l5 -10 l-10 5z" fill="${a.fur}" stroke="${OUT}" stroke-width="1.2"/>`;
  // head
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${a.fur}" stroke="${OUT}" stroke-width="${SW}"/>`;
  s += `<path d="M${cx + r * 0.95} ${cy + r * 0.25} A${r} ${r} 0 0 1 ${cx - r * 0.3} ${cy + r * 0.95} A${r * 1.15} ${r * 1.15} 0 0 0 ${cx + r * 0.95} ${cy + r * 0.25}z" fill="#000" opacity=".1"/><ellipse cx="${cx - r * 0.45}" cy="${cy - r * 0.55}" rx="${r * 0.3}" ry="${r * 0.16}" transform="rotate(-35 ${cx - r * 0.45} ${cy - r * 0.55})" fill="#fff" opacity=".35"/>`;
  if (a.stripes) s += `<path d="M${cx} ${cy - r} v6 M${cx - 6} ${cy - r + 1} l1 5 M${cx + 6} ${cy - r + 1} l-1 5 M${cx - r} ${cy} h5 M${cx + r} ${cy} h-5" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/>`;
  if (kind === 'eagle') {
    s += `<path d="M${cx - r} ${cy + 2} q${r} -${r + 10} ${r * 2} 0 q-4 -6 -${r} -7 q-${r - 4} 1 -${r} 7z" fill="#fff" stroke="${OUT}" stroke-width="1"/>`;
    s += eyes(cx, cy, { r: 3.4, angry: true });
    s += `<path d="M${cx - 4} ${cy + 4} h8 q0 6 -4 8 q-4 -2 -4 -8z" fill="#f59e0b" stroke="${OUT}" stroke-width="1"/>`;
  } else if (kind === 'owl') {
    s += `<circle cx="${cx - 6.5}" cy="${cy}" r="6.5" fill="${a.muzzle}"/><circle cx="${cx + 6.5}" cy="${cy}" r="6.5" fill="${a.muzzle}"/>`;
    s += eyes(cx, cy, { r: 4 });
    s += `<path d="M${cx - 2.5} ${cy + 5} h5 l-2.5 4z" fill="#f59e0b" stroke="${OUT}" stroke-width=".9"/>`;
  } else {
    s += `<ellipse cx="${cx}" cy="${cy + 7}" rx="${a.snout ? 8 : 9}" ry="${a.snout ? 5.5 : 6.5}" fill="${a.muzzle}" stroke="${a.snout ? OUT : 'none'}" stroke-width="1"/>`;
    s += eyes(cx, cy - 1, { r: 3.2, angry: o.angry });
    if (a.snout) s += `<circle cx="${cx - 2.4}" cy="${cy + 7}" r="1.3" fill="#9f1239"/><circle cx="${cx + 2.4}" cy="${cy + 7}" r="1.3" fill="#9f1239"/>`;
    else s += `<path d="M${cx - 2.6} ${cy + 4} h5.2 l-2.6 3z" fill="${a.nose}"/>` + mouth(cx, cy + 9, o.mouth);
    if (a.tusks) s += `<path d="M${cx - 8} ${cy + 9} q-2 -5 1 -7 l1 5z M${cx + 8} ${cy + 9} q2 -5 -1 -7 l-1 5z" fill="#fff" stroke="${OUT}" stroke-width=".8"/>`;
    s += blush(cx, cy + 5, 11);
  }
  if (o.hat) s += hat(o.hat, cx, cy - r - 1, o.hatColor);
  if (o.shield) s += item('shield', o.shield);
  s += item(o.item, o.itemArg);
  return s;
}

function ent() {
  return `<path d="M42 75 q2 -20 -2 -30 h20 q-4 10 -2 30z" fill="#92400e" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M42 62 l-12 -8 M58 60 l13 -9" stroke="#92400e" stroke-width="4" stroke-linecap="round"/>
    <circle cx="50" cy="26" r="21" fill="#16a34a" stroke="${OUT}" stroke-width="${SW}"/><circle cx="34" cy="34" r="12" fill="#22c55e" stroke="${OUT}" stroke-width="${SW}"/><circle cx="66" cy="34" r="12" fill="#22c55e" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="44" cy="16" r="2" fill="#f472b6"/><circle cx="60" cy="22" r="2" fill="#fde047"/><circle cx="38" cy="30" r="2" fill="#f472b6"/>
    ${eyes(50, 52, { r: 3 })}<path d="${GRIM ? 'M46 60 q4 -1 8 0' : 'M46 59 q4 3 8 0'}" fill="none" stroke="${OUT}" stroke-width="1.3" stroke-linecap="round"/>`;
}

// card id -> drawing
const CHARS = {
  wand: null,
  h_guard: () => humanoid({ race: 'human', outfit: '#3b82f6', hat: 'helmet', hair: 'short', shield: '#2563eb', item: 'none', belt: true }),
  h_trader: () => humanoid({ race: 'human', outfit: '#f472b6', hat: 'kerchief', hairBack: '#a16207', item: 'pie', apron: true, mouth: 'open' }),
  h_knight: () => humanoid({ race: 'human', outfit: '#60a5fa', hat: 'plume', item: 'sword', belt: true, mouth: 'grin' }),
  h_priest: () => humanoid({ race: 'human', outfit: '#fef9c3', hat: 'halo', hair: 'long', hairColor: '#fbbf24', item: 'staff', itemArg: '#fde047' }),
  h_banker: () => humanoid({ race: 'human', outfit: '#1e3a8a', hat: 'tophat', glasses: true, item: 'bag', belt: true, wide: true }),
  h_paladin: () => humanoid({ race: 'human', outfit: '#fbbf24', hat: 'helmet', hatColor: '#fde68a', item: 'sword', shield: '#f59e0b', cape: '#dc2626', mouth: 'grin' }),
  h_king: () => humanoid({ race: 'human', outfit: '#7c3aed', hat: 'crown', beard: '#e5e7eb', cape: '#dc2626', item: 'staff', itemArg: '#f472b6', big: true, wide: true }),
  e_archer: () => humanoid({ race: 'elf', ears: 'pointy', outfit: '#22c55e', hat: 'hood', hatColor: '#15803d', item: 'bow' }),
  e_herbalist: () => humanoid({ race: 'elf', ears: 'pointy', outfit: '#86efac', hat: 'flowers', hairBack: '#f59e0b', hair: 'long', hairColor: '#f59e0b', item: 'basket' }),
  e_ranger: () => humanoid({ race: 'elf', ears: 'pointy', outfit: '#166534', hat: 'hood', hatColor: '#4d7c0f', item: 'bow', belt: true }),
  e_owl: () => humanoid({ race: 'elf', ears: 'pointy', outfit: '#0ea5e9', hair: 'long', hairColor: '#fde68a', hairBack: '#fde68a', item: 'lute', mouth: 'open' }),
  e_moon: () => humanoid({ race: 'elf', ears: 'pointy', outfit: '#4338ca', hair: 'long', hairColor: '#e0e7ff', hairBack: '#e0e7ff', item: 'staff', itemArg: '#c7d2fe', cape: '#1e1b4b' }),
  e_ent: ent,
  o_bully: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#78716c', hair: 'mohawk', hairColor: '#1f2937', tusks: true, angry: true, mouth: 'grin', item: 'none' }),
  o_drummer: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#a16207', hat: 'feathers', tusks: true, item: 'drum', mouth: 'open' }),
  o_brute: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#57534e', tusks: true, angry: true, item: 'club', wide: true, big: true, belt: true }),
  o_shaman: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#b45309', hat: 'feathers', tusks: true, item: 'staff', itemArg: '#f97316' }),
  o_chief: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#7f1d1d', hat: 'horns', tusks: true, angry: true, item: 'axe', cape: '#1f2937', wide: true }),
  o_ram: () => animal('boar', { angry: true }),
  o_khan: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#991b1b', hat: 'crown', tusks: true, angry: true, item: 'axe', cape: '#fbbf24', big: true, wide: true, mouth: 'grin' }),
  b_wolf: () => animal('wolf', { mouth: 'open' }),
  b_fox: () => animal('fox', { outfit: '#16a34a', item: 'bag' }),
  b_bear: () => animal('bear', { shield: '#a16207', item: 'none' }),
  b_owl: () => animal('owl', { item: 'book' }),
  b_tiger: () => animal('tiger', { angry: true, item: 'sword' }),
  b_hare: () => animal('hare', { outfit: '#0ea5e9', item: 'bag' }),
  b_lioness: () => animal('lion', { hat: 'crown', outfit: '#b91c1c' }),
  d_miner: () => humanoid({ race: 'dwarf', hat: 'lamp', beard: '#ea580c', outfit: '#78716c', item: 'pickaxe', wide: true }),
  d_shield: () => humanoid({ race: 'dwarf', hat: 'helmet', beard: '#a16207', outfit: '#a16207', shield: '#78716c', item: 'hammer', wide: true }),
  d_smith: () => humanoid({ race: 'dwarf', beard: '#1f2937', hair: 'short', hairColor: '#1f2937', outfit: '#b45309', apron: true, item: 'hammer', wide: true }),
  d_brewer: () => humanoid({ race: 'dwarf', hat: 'mushroom', beard: '#fde68a', outfit: '#16a34a', item: 'mug', wide: true }),
  d_king: () => humanoid({ race: 'dwarf', hat: 'crown', beard: '#f8fafc', outfit: '#7c3aed', cape: '#1d4ed8', item: 'hammer', wide: true, big: true }),
  f_prank: () => humanoid({ race: 'fey', wings: true, antennae: true, outfit: '#f472b6', hair: 'bun', hairColor: '#a855f7', item: 'wand', mouth: 'grin' }),
  f_firefly: () => humanoid({ race: 'fey', wings: true, antennae: true, outfit: '#fde047', hair: 'short', hairColor: '#facc15', item: 'none', glow: true, mouth: 'open' }),
  f_witch: () => humanoid({ race: 'fey', hat: 'witch', outfit: '#7c3aed', hairBack: '#1f2937', hair: 'long', hairColor: '#1f2937', item: 'broom', mouth: 'grin' }),
  f_dream: () => humanoid({ race: 'fey', wings: true, hat: 'nightcap', outfit: '#818cf8', hair: 'long', hairColor: '#c4b5fd', hairBack: '#c4b5fd', sleepy: true, item: 'staff', itemArg: '#fef08a' }),
  h_scout: () => humanoid({ race: 'human', outfit: '#0284c7', hat: 'kerchief', hatColor: '#f59e0b', hair: 'short', item: 'bag', belt: true, mouth: 'open' }),
  h_mage: () => humanoid({ race: 'human', outfit: '#1d4ed8', hat: 'witch', hatColor: '#1e40af', beard: '#e5e7eb', item: 'staff', itemArg: '#38bdf8' }),
  e_druid: () => humanoid({ race: 'elf', ears: 'pointy', outfit: '#65a30d', hat: 'hood', hatColor: '#78350f', item: 'staff', itemArg: '#86efac', cape: '#3f6212' }),
  o_goblin: () => humanoid({ race: 'orc', ears: 'pointy', skin: '#a3e635', outfit: '#a16207', item: 'bag', mouth: 'grin' }),
  b_squirrel: () => animal('squirrel', { item: 'none', shield: '#fbbf24' }),
  b_eagle: () => animal('eagle', { item: 'none' }),
  f_pixie: () => humanoid({ race: 'fey', wings: true, antennae: true, outfit: '#22d3ee', hair: 'bun', hairColor: '#f472b6', item: 'bag', mouth: 'grin' }),
  o_berserk: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#b91c1c', hair: 'mohawk', hairColor: '#f97316', tusks: true, angry: true, mouth: 'grin', item: 'axe', belt: true }),
  o_warlord: () => humanoid({ race: 'orc', ears: 'orc', outfit: '#1e3a8a', hat: 'horns', tusks: true, angry: true, item: 'club', cape: '#facc15', wide: true, big: true, mouth: 'grin' }),
  b_cub: () => animal('bear', { item: 'none' }),
  e_flute: () => humanoid({ race: 'elf', ears: 'pointy', outfit: '#a855f7', hat: 'flowers', hair: 'long', hairColor: '#fca5a5', hairBack: '#fca5a5', item: 'lute', mouth: 'open' }),
  h_thief: () => humanoid({ race: 'human', outfit: '#334155', hat: 'hood', hatColor: '#1f2937', item: 'bag', mouth: 'grin', belt: true }),
  h_captain: () => humanoid({ race: 'human', outfit: '#1d4ed8', hat: 'plume', item: 'sword', shield: '#fbbf24', cape: '#b91c1c', mouth: 'grin', wide: true }),
  f_tickle: () => humanoid({ race: 'fey', wings: true, outfit: '#f472b6', hair: 'long', hairColor: '#a78bfa', hairBack: '#a78bfa', item: 'wand', mouth: 'grin' }),
  f_mirror: () => humanoid({ race: 'fey', wings: true, hat: 'halo', outfit: '#67e8f9', hair: 'long', hairColor: '#e0f2fe', hairBack: '#e0f2fe', item: 'wand', mouth: 'open' }),
  s_pirate: () => humanoid({ race: 'human', outfit: '#0e7490', hat: 'kerchief', hatColor: '#dc2626', beard: '#78350f', item: 'sword', belt: true, mouth: 'grin' }),
  f_queen: () => humanoid({ race: 'fey', wings: true, hat: 'crown', outfit: '#d946ef', hair: 'long', hairColor: '#f9a8d4', hairBack: '#f9a8d4', cape: '#7e22ce', item: 'wand', big: true }),
};


// ---------- cute objects (starter cards & common items) ----------
function face(cx, cy, opts = {}) {
  if (GRIM) return ''; // objects have no faces in the dark book
  return eyes(cx, cy, { r: opts.r || 3, dx: opts.dx || 5.5, closed: opts.closed }) + mouth(cx, cy + 6, opts.mouth || 'smile') + blush(cx, cy + 4, opts.bdx || 8);
}
const OBJ = {
  coin: () => `<g><ellipse cx="50" cy="44" rx="22" ry="22" fill="#f59e0b" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="48" cy="42" rx="19" ry="19" fill="#fcd34d" stroke="#d97706" stroke-width="1.2"/>
    <path d="M36 30 q6 -6 14 -6" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/>
    ${face(48, 40)}</g>
    <path d="M18 22 l2 4 4 1 -4 2 -2 4 -2 -4 -4 -2 4 -1z M80 58 l1.5 3 3 .8 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -.8z" fill="#fff"/>`,
  wand: () => `<g transform="rotate(-28 50 45)"><rect x="47" y="34" width="6" height="40" rx="2.5" fill="#7c3aed" stroke="${OUT}" stroke-width="${SW}"/>
    <rect x="47" y="64" width="6" height="8" rx="2" fill="#fde047" stroke="${OUT}" stroke-width="1"/></g>
    <path d="M44 10 l4.5 9.5 10.5 1.2 -7.8 7.2 2.2 10.4 -9.4 -5.4 -9.4 5.4 2.2 -10.4 -7.8 -7.2 10.5 -1.2z" fill="#fde047" stroke="${OUT}" stroke-width="${SW}"/>
    ${face(44, 22, { r: 2.3, dx: 3.8, bdx: 6 })}
    <circle cx="70" cy="18" r="2.4" fill="#f472b6"/><circle cx="22" cy="30" r="2" fill="#38bdf8"/><circle cx="74" cy="40" r="1.6" fill="#fde047"/>`,
  fizzle: () => `<g><circle cx="38" cy="46" r="13" fill="#e5e7eb" stroke="${OUT}" stroke-width="${SW}"/><circle cx="54" cy="40" r="16" fill="#f3f4f6" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="66" cy="50" r="11" fill="#e5e7eb" stroke="${OUT}" stroke-width="${SW}"/><rect x="36" y="46" width="32" height="12" fill="#f3f4f6"/>
    <path d="M30 58 h42" stroke="${OUT}" stroke-width="${SW}" stroke-linecap="round"/>
    ${GRIM ? '' : `${eyes(52, 44, { r: 2.6, dx: 5, closed: true })}<path d="M48 52 q4 -3 8 0" fill="none" stroke="${OUT}" stroke-width="1.3" stroke-linecap="round"/>`}
    <path d="M76 30 q4 -4 0 -8 M82 36 q5 -5 0 -10" fill="none" stroke="#9ca3af" stroke-width="1.6" stroke-linecap="round"/></g>`,
  wild: () => `<g><path d="M50 44 m-4 0 a4 4 0 1 1 8 0 a8 8 0 1 1 -16 0 a12 12 0 1 1 24 0 a16 16 0 1 1 -32 0 a20 20 0 1 1 40 0" fill="none" stroke="#6366f1" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M50 44 m-4 0 a4 4 0 1 1 8 0 a8 8 0 1 1 -16 0 a12 12 0 1 1 24 0 a16 16 0 1 1 -32 0 a20 20 0 1 1 40 0" fill="none" stroke="#a5b4fc" stroke-width="1.6" stroke-linecap="round"/>
    ${GRIM ? '' : `${eyes(50, 40, { r: 3, dx: 6 })}<path d="M46 48 q4 4 8 0" fill="none" stroke="${OUT}" stroke-width="1.3" stroke-linecap="round"/>`}</g>
    <path d="M16 18 l2 4 4 1 -4 2 -2 4 -2 -4 -4 -2 4 -1z M84 20 l1.5 3 3 .8 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -.8z" fill="#fde047"/>`,
  blot: () => `<path d="M50 20 q10 -2 12 8 q10 -4 12 6 q8 6 0 14 q6 10 -6 12 q-4 10 -14 6 q-8 8 -16 0 q-12 2 -12 -8 q-10 -4 -4 -14 q-6 -10 6 -14 q4 -12 22 -10z" fill="#475569" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="22" cy="60" r="3.5" fill="#475569"/><circle cx="80" cy="26" r="3" fill="#475569"/><circle cx="78" cy="64" r="2.4" fill="#475569"/>
    ${GRIM ? '' : `${eyes(50, 40, { r: 3.6, dx: 7 })}<path d="M44 50 q3 -3 6 0 q3 3 6 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`}`,
  n_potion: () => `<path d="M44 16 h12 v12 q14 6 14 22 q0 18 -20 18 q-20 0 -20 -18 q0 -16 14 -22z" fill="#fecaca" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M32 48 q18 6 36 0 q0 18 -18 18 q-18 0 -18 -18z" fill="#ef4444"/>
    <rect x="42" y="12" width="16" height="6" rx="2" fill="#a16207" stroke="${OUT}" stroke-width="1.1"/>
    ${face(50, 50, { r: 2.6, dx: 5 })}<circle cx="40" cy="36" r="3" fill="#fff" opacity=".8"/>`,
  n_chest: () => `<rect x="24" y="36" width="52" height="32" rx="4" fill="#b45309" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M24 38 q0 -18 26 -18 q26 0 26 18z" fill="#d97706" stroke="${OUT}" stroke-width="${SW}"/>
    <rect x="24" y="36" width="52" height="5" fill="#fbbf24" stroke="${OUT}" stroke-width="1"/>
    <rect x="45" y="34" width="10" height="12" rx="2" fill="#fde047" stroke="${OUT}" stroke-width="1.1"/>
    ${face(50, 54, { r: 2.6, dx: 8, mouth: 'grin' })}
    <circle cx="32" cy="22" r="3" fill="#fde047"/><circle cx="68" cy="20" r="2.6" fill="#fde047"/>`,
  n_scroll: () => `<rect x="28" y="22" width="44" height="44" fill="#fef3c7" stroke="${OUT}" stroke-width="${SW}"/>
    <rect x="24" y="16" width="52" height="8" rx="4" fill="#d97706" stroke="${OUT}" stroke-width="1.2"/><rect x="24" y="62" width="52" height="8" rx="4" fill="#d97706" stroke="${OUT}" stroke-width="1.2"/>
    ${face(50, 38, { r: 2.8, dx: 7 })}<path d="M36 56 h28" stroke="#a16207" stroke-width="1.4" stroke-dasharray="3 2"/>`,
  n_gold: () => `<path d="M34 34 q-10 34 16 34 q26 0 16 -34z" fill="#d97706" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M38 34 q12 -8 24 0" fill="#b45309" stroke="${OUT}" stroke-width="1.2"/><path d="M40 30 l-6 -8 M60 30 l6 -8" stroke="${OUT}" stroke-width="1.2"/>
    ${face(50, 50, { r: 2.8, dx: 7, mouth: 'open' })}
    <circle cx="28" cy="64" r="5" fill="#fcd34d" stroke="${OUT}" stroke-width="1"/><circle cx="72" cy="66" r="5" fill="#fcd34d" stroke="${OUT}" stroke-width="1"/>`,
};

// ---------- places (scenes) ----------
const ground = (c = '#86efac') => `<path d="M0 60 Q50 52 100 60 V75 H0Z" fill="${c}" stroke="${OUT}" stroke-width="1"/>`;
const PLACES = {
  h_market: () => `${ground()}
    <path d="M22 60 V34 H78 V60" fill="#fff7ed" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M16 36 L50 12 L84 36 Z" fill="#ef4444" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M50 12 L38 36 M50 12 L62 36 M50 12 L26 36 M50 12 L74 36" stroke="#fff" stroke-width="3"/>
    <path d="M50 12 V4 l8 3 -8 3" fill="#fde047" stroke="${OUT}" stroke-width="1"/>
    <rect x="30" y="44" width="40" height="8" rx="2" fill="#d97706" stroke="${OUT}" stroke-width="1.1"/>
    <circle cx="36" cy="43" r="3" fill="#ef4444"/><circle cx="44" cy="42" r="3" fill="#fbbf24"/><circle cx="56" cy="43" r="3" fill="#22c55e"/><circle cx="64" cy="42" r="3" fill="#f472b6"/>`,
  e_grove: () => `${ground('#4ade80')}
    ${[[22, 44, 14], [50, 36, 18], [78, 44, 14]].map(([x, y, r]) => `<rect x="${x - 3}" y="${y}" width="6" height="${60 - y}" fill="#92400e" stroke="${OUT}" stroke-width="1"/><circle cx="${x}" cy="${y}" r="${r}" fill="#16a34a" stroke="${OUT}" stroke-width="${SW}"/><circle cx="${x - r / 3}" cy="${y - r / 3}" r="${r / 3}" fill="#22c55e"/>`).join('')}
    ${GRIM ? '' : `${eyes(50, 38, { r: 2.6, dx: 5, closed: true })}<path d="M47 44 q3 2 6 0" fill="none" stroke="${OUT}" stroke-width="1.2"/>`}
    <circle cx="34" cy="22" r="1.8" fill="#fde047"/><circle cx="68" cy="18" r="1.8" fill="#fde047"/><circle cx="86" cy="28" r="1.5" fill="#fde047"/>`,
  o_camp: () => `${ground('#bef264')}
    <path d="M12 60 L34 22 L56 60 Z" fill="#b45309" stroke="${OUT}" stroke-width="${SW}"/><path d="M34 22 L28 60 H40 Z" fill="#78350f"/>
    <path d="M34 22 l-4 -8 M34 22 l5 -9" stroke="${OUT}" stroke-width="1.4"/>
    <path d="M62 60 l8 -6 l8 6 M64 58 l12 -2" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <path d="M70 52 q-8 -10 0 -20 q2 8 6 4 q4 10 -6 16z" fill="#f97316" stroke="${OUT}" stroke-width="1.1"/><path d="M70 50 q-3 -6 0 -10 q3 5 0 10z" fill="#fde047"/>`,
  d_forge: () => `${ground('#d6d3d1')}
    <path d="M18 60 V30 q0 -10 14 -10 h36 q14 0 14 10 V60z" fill="#a8a29e" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M30 28 h4 M44 24 h6 M62 30 h5 M24 42 h5 M72 44 h4" stroke="#78716c" stroke-width="2"/>
    <path d="M36 60 V44 q14 -12 28 0 V60z" fill="#7c2d12" stroke="${OUT}" stroke-width="1.2"/>
    <path d="M42 60 q-2 -10 8 -14 q-2 6 4 6 q4 4 0 8z" fill="#f97316"/><path d="M46 60 q0 -6 4 -8 q0 4 3 4 q0 3 -2 4z" fill="#fde047"/>
    <rect x="64" y="10" width="10" height="14" fill="#78716c" stroke="${OUT}" stroke-width="1.1"/>
    <circle cx="72" cy="6" r="3" fill="#e5e7eb" opacity=".8"/><circle cx="78" cy="2" r="2.4" fill="#e5e7eb" opacity=".6"/>`,
  f_mushroom: () => `${ground('#a7f3d0')}
    ${[[20, 54, 9, '#ef4444'], [38, 50, 11, '#a855f7'], [62, 50, 11, '#ef4444'], [80, 54, 9, '#a855f7'], [50, 58, 7, '#f472b6']].map(([x, y, r, c]) => `<rect x="${x - r / 3}" y="${y}" width="${r / 1.5}" height="${r * 0.9}" rx="2" fill="#fef3c7" stroke="${OUT}" stroke-width="1"/><path d="M${x - r} ${y + 1} q0 -${r * 1.3} ${r} -${r * 1.3} q${r} 0 ${r} ${r * 1.3}z" fill="${c}" stroke="${OUT}" stroke-width="1.2"/><circle cx="${x - r / 3}" cy="${y - r / 2}" r="${r / 5}" fill="#fff"/><circle cx="${x + r / 3}" cy="${y - r / 4}" r="${r / 6}" fill="#fff"/>`).join('')}
    <path d="M30 22 l1.5 3 3 .6 -2.2 2 .6 3 -2.9 -1.5 -2.9 1.5 .6 -3 -2.2 -2 3 -.6z M66 16 l1.2 2.4 2.4 .5 -1.8 1.6 .5 2.4 -2.3 -1.2 -2.3 1.2 .5 -2.4 -1.8 -1.6 2.4 -.5z" fill="#fde047"/>`,
  n_mill: () => `${ground('#fde68a')}
    <path d="M38 60 L42 26 H58 L62 60 Z" fill="#fef3c7" stroke="${OUT}" stroke-width="${SW}"/><path d="M40 26 L50 16 L60 26 Z" fill="#dc2626" stroke="${OUT}" stroke-width="${SW}"/>
    <rect x="46" y="48" width="8" height="12" rx="3" fill="#92400e" stroke="${OUT}" stroke-width="1"/>
    <g transform="translate(50 28)">${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a + 20})"><rect x="-2" y="-26" width="4" height="24" fill="#92400e" stroke="${OUT}" stroke-width=".8"/><rect x="2" y="-26" width="8" height="18" fill="#fff" stroke="${OUT}" stroke-width=".8"/></g>`).join('')}<circle r="3" fill="#fbbf24" stroke="${OUT}" stroke-width="1"/></g>
    ${eyes(50, 38, { r: 2.2, dx: 4 })}`,
  d_tavern: () => `${ground('#d9f99d')}
    <ellipse cx="50" cy="44" rx="26" ry="18" fill="#fca5a5" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M76 40 q14 -2 12 -14" fill="none" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/><path d="M24 36 q-12 2 -8 16" fill="none" stroke="#fca5a5" stroke-width="6" stroke-linecap="round"/>
    <path d="M30 28 q20 -14 40 0" fill="#ef4444" stroke="${OUT}" stroke-width="${SW}"/><circle cx="50" cy="18" r="3.5" fill="#fbbf24" stroke="${OUT}" stroke-width="1"/>
    <rect x="44" y="46" width="12" height="14" rx="5" fill="#92400e" stroke="${OUT}" stroke-width="1.1"/>
    <rect x="32" y="38" width="8" height="7" rx="1.5" fill="#fef9c3" stroke="${OUT}" stroke-width="1"/><rect x="60" y="38" width="8" height="7" rx="1.5" fill="#fef9c3" stroke="${OUT}" stroke-width="1"/>
    <path d="M84 20 q-3 -4 0 -8 M90 22 q-3 -5 0 -10" fill="none" stroke="#e5e7eb" stroke-width="2" stroke-linecap="round"/>`,
};

// ---------- big creatures ----------
const BEASTS = {
  n_dragon: () => `
    <path d="M30 40 q-22 -14 -24 -30 q12 6 18 2 q2 10 14 16z" fill="#4ade80" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M70 40 q22 -14 24 -30 q-12 6 -18 2 q-2 10 -14 16z" fill="#4ade80" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M66 70 q20 0 22 -14 q2 -6 6 -4 q-2 -6 -8 0 q-4 12 -20 10z" fill="#22c55e" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="50" cy="60" rx="20" ry="16" fill="#22c55e" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="50" cy="63" rx="11" ry="10" fill="#fef08a" stroke="${OUT}" stroke-width="1"/>
    <path d="M44 58 h12 M43 63 h14 M44 68 h12" stroke="#eab308" stroke-width="1"/>
    <path d="M38 20 l-6 -10 l10 6z M62 20 l6 -10 l-10 6z" fill="#fde68a" stroke="${OUT}" stroke-width="1.1"/>
    <circle cx="50" cy="30" r="16" fill="#22c55e" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="50" cy="38" rx="10" ry="6" fill="#86efac" stroke="${OUT}" stroke-width="1"/>
    <circle cx="46" cy="37" r="1.2" fill="${OUT}"/><circle cx="54" cy="37" r="1.2" fill="${OUT}"/>
    ${eyes(50, 27, { r: 3.4, dx: 6.5 })}${blush(50, 33, 11)}
    <path d="M60 40 q8 2 12 -2 q-2 6 -10 6" fill="#f97316" stroke="${OUT}" stroke-width=".8"/>`,
  n_toad: () => `
    <ellipse cx="50" cy="60" rx="26" ry="14" fill="#65a30d" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="50" cy="64" rx="16" ry="8" fill="#ecfccb" stroke="${OUT}" stroke-width="1"/>
    <ellipse cx="50" cy="44" rx="24" ry="16" fill="#84cc16" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="38" cy="30" r="8" fill="#84cc16" stroke="${OUT}" stroke-width="${SW}"/><circle cx="62" cy="30" r="8" fill="#84cc16" stroke="${OUT}" stroke-width="${SW}"/>
    ${eyes(50, 30, { r: 4.2, dx: 12 })}
    <path d="${GRIM ? 'M36 50 q14 -3 28 0' : 'M36 48 q14 10 28 0'}" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/>${blush(50, 44, 16)}
    ${hat('crown', 50, 12)}
    <circle cx="30" cy="48" r="1.6" fill="#4d7c0f"/><circle cx="70" cy="50" r="1.6" fill="#4d7c0f"/>`,
  f_unicorn: () => `
    <path d="M30 75 v-14 M40 75 v-12 M60 75 v-12 M70 75 v-14" stroke="${OUT}" stroke-width="6" stroke-linecap="round"/>
    <path d="M30 75 v-14 M40 75 v-12 M60 75 v-12 M70 75 v-14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="50" cy="58" rx="24" ry="12" fill="#fff" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M74 54 q12 -2 10 12 q-6 -6 -10 -4z" fill="#f472b6" stroke="${OUT}" stroke-width="1"/>
    <path d="M40 54 q-6 -20 6 -30 l14 4 q4 16 -6 26z" fill="#fff" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="46" cy="30" rx="13" ry="11" fill="#fff" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="38" cy="35" rx="7" ry="5" fill="#fce7f3" stroke="${OUT}" stroke-width="1"/>
    <path d="M50 20 l4 -16 l3 17z" fill="#fde047" stroke="${OUT}" stroke-width="1.1"/>
    <path d="M56 22 q10 4 8 16 q6 -2 6 8 q4 -2 2 8" fill="none" stroke="#a855f7" stroke-width="4" stroke-linecap="round"/>
    <path d="M58 24 q8 6 6 14 q4 0 4 8" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
    <path d="M54 24 q4 4 4 10" fill="none" stroke="#f472b6" stroke-width="3" stroke-linecap="round"/>
    ${eyes(46, 28, { r: 2.8, dx: 4 })}<circle cx="36" cy="35" r="1" fill="${OUT}"/>${blush(44, 34, 7)}`,
  d_golem: () => `
    <rect x="30" y="44" width="40" height="30" rx="6" fill="#a8a29e" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="50" cy="58" r="7" fill="#fbbf24" stroke="${OUT}" stroke-width="1.2"/><circle cx="50" cy="58" r="3" fill="#fef3c7"/>
    <rect x="18" y="48" width="12" height="20" rx="5" fill="#78716c" stroke="${OUT}" stroke-width="1.2"/><rect x="70" y="48" width="12" height="20" rx="5" fill="#78716c" stroke="${OUT}" stroke-width="1.2"/>
    <rect x="32" y="16" width="36" height="28" rx="8" fill="#d6d3d1" stroke="${OUT}" stroke-width="${SW}"/>
    <rect x="37" y="23" width="26" height="12" rx="5" fill="#1e3a8a"/>
    <circle cx="44" cy="29" r="3" fill="#67e8f9"/><circle cx="56" cy="29" r="3" fill="#67e8f9"/>
    <path d="M46 39 h8" stroke="${OUT}" stroke-width="1.5" stroke-linecap="round"/>
    <rect x="47" y="8" width="6" height="8" fill="#78716c" stroke="${OUT}" stroke-width="1"/>
    <circle cx="52" cy="4" r="3" fill="#e5e7eb" opacity=".8"/><circle cx="58" cy="1" r="2.4" fill="#e5e7eb" opacity=".6"/>`,
  n_phoenix: () => `
    <path d="M50 74 q-6 -10 0 -18 q6 8 0 18z M42 74 q-10 -8 -6 -18 q8 6 6 18z M58 74 q10 -8 6 -18 q-8 6 -6 18z" fill="#f97316" stroke="${OUT}" stroke-width="1"/>
    <path d="M36 46 q-26 -10 -28 -30 q14 10 22 8 q-2 10 10 14z" fill="#fb923c" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M64 46 q26 -10 28 -30 q-14 10 -22 8 q2 10 -10 14z" fill="#fb923c" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M18 24 q6 4 12 4 M82 24 q-6 4 -12 4" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="50" cy="52" rx="14" ry="12" fill="#f97316" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="50" cy="55" rx="8" ry="7" fill="#fde047"/>
    <circle cx="50" cy="32" r="12" fill="#fb923c" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M44 22 q2 -12 6 -14 q0 8 4 4 q2 6 -2 10z" fill="#ef4444" stroke="${OUT}" stroke-width="1"/>
    ${eyes(50, 31, { r: 2.8, dx: 5 })}
    <path d="M47 36 h6 l-3 4z" fill="#fde047" stroke="${OUT}" stroke-width=".9"/>`,
};

// ---------- spells, artifacts, events ----------
const star = (x, y, r, c = '#fde047') => `<path d="M${x} ${y - r} l${r * 0.29} ${r * 0.6} ${r * 0.66} ${r * 0.1} -${r * 0.48} ${r * 0.46} ${r * 0.12} ${r * 0.66} -${r * 0.59} -${r * 0.32} -${r * 0.59} ${r * 0.32} ${r * 0.12} -${r * 0.66} -${r * 0.48} -${r * 0.46} ${r * 0.66} -${r * 0.1}z" fill="${c}" stroke="${OUT}" stroke-width=".9"/>`;
const SPELLS = {
  n_fireball: () => `<path d="M22 62 q10 -30 30 -36 q-6 10 4 10 q18 4 14 24 q-4 16 -24 16 q-16 0 -24 -14z" fill="#f97316" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M32 60 q4 -16 18 -22 q-2 8 6 8 q8 4 6 14 q-4 8 -14 8 q-10 0 -16 -8z" fill="#fde047"/>
    ${face(50, 52, { r: 2.8, dx: 6, mouth: 'grin' })}<path d="M70 20 l6 -6 M78 30 l8 -2 M62 14 l2 -8" stroke="#f97316" stroke-width="2.4" stroke-linecap="round"/>`,
  n_meteor: () => `${[[24, 22, 7], [52, 14, 6], [78, 26, 8], [36, 46, 5], [66, 50, 6]].map(([x, y, r]) => `<path d="M${x} ${y} l-${r * 2} -${r * 1.4}" stroke="#fde68a" stroke-width="${r * 0.7}" stroke-linecap="round" opacity=".7"/>${star(x, y, r)}`).join('')}
    ${eyes(78, 26, { r: 1.6, dx: 2.6 })}`,
  e_sniper: () => `${[16, 12, 8, 4].map((r, i) => `<circle cx="56" cy="40" r="${r * 1.4}" fill="${i % 2 ? '#fff' : '#ef4444'}" stroke="${OUT}" stroke-width="1.1"/>`).join('')}
    <path d="M10 64 L54 41" stroke="#92400e" stroke-width="3" stroke-linecap="round"/><path d="M52 38 l6 3 -5 4z" fill="#9ca3af" stroke="${OUT}" stroke-width=".9"/>
    <path d="M10 64 l-4 -6 M10 64 l-6 2 M14 62 l-4 -6 M14 62 l-6 2" stroke="#22c55e" stroke-width="2.2" stroke-linecap="round"/>`,
  f_pollen: () => `${[[30, 46, '#f472b6'], [52, 36, '#a78bfa'], [72, 50, '#fde047']].map(([x, y, c]) => `${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="${x}" cy="${y - 7}" rx="4.5" ry="7" fill="${c}" stroke="${OUT}" stroke-width=".9" transform="rotate(${a} ${x} ${y})"/>`).join('')}<circle cx="${x}" cy="${y}" r="4.5" fill="#fbbf24" stroke="${OUT}" stroke-width="1"/>`).join('')}
    ${[[20, 20], [44, 14], [66, 18], [84, 30], [40, 64], [62, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#fde047"/>`).join('')}${eyes(52, 36, { r: 1.4, dx: 2 })}`,
  b_pack: () => `${[[26, 56, -20], [44, 40, -10], [62, 54, 10], [78, 36, 20]].map(([x, y, a]) => `<g transform="rotate(${a} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="7" ry="6" fill="#9a3412" stroke="${OUT}" stroke-width="1"/>${[-6, -2, 2, 6].map((dx, i) => `<circle cx="${x + dx}" cy="${y - 8 - (i === 1 || i === 2 ? 2 : 0)}" r="2.4" fill="#9a3412" stroke="${OUT}" stroke-width=".8"/>`).join('')}</g>`).join('')}`,
  o_warcry: () => `<path d="M20 52 q20 -2 40 -18 l6 22 q-22 -2 -42 4z" fill="#d97706" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="63" cy="45" rx="5" ry="12" fill="#92400e" stroke="${OUT}" stroke-width="1.2" transform="rotate(-15 63 45)"/>
    <path d="M24 50 l-4 4 M30 50 l2 4" stroke="#78350f" stroke-width="1.5"/>
    ${[10, 18, 26].map((r) => `<path d="M${72 + r * 0.3} ${32 - r * 0.3} q${r * 0.6} ${r * 0.5} 0 ${r * 1.2}" fill="none" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>`).join('')}`,
  f_bubble: () => `<circle cx="50" cy="40" r="24" fill="#e0f2fe" stroke="${OUT}" stroke-width="${SW}" opacity=".9"/>
    <circle cx="50" cy="40" r="24" fill="url(#glow)" opacity=".4"/>
    <path d="M36 26 q6 -6 14 -6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${face(50, 40, { r: 3, dx: 6.5, mouth: 'o' })}<circle cx="22" cy="62" r="5" fill="#e0f2fe" stroke="${OUT}" stroke-width="1"/><circle cx="80" cy="18" r="4" fill="#e0f2fe" stroke="${OUT}" stroke-width="1"/>`,
  e_spirit: () => `${[[30, 30, 20, '#f97316'], [60, 22, -30, '#fbbf24'], [70, 50, 40, '#dc2626'], [36, 56, -10, '#eab308']].map(([x, y, a, c]) => `<path d="M${x} ${y - 10} q10 10 0 20 q-10 -10 0 -20z" fill="${c}" stroke="${OUT}" stroke-width="1" transform="rotate(${a} ${x} ${y})"/>`).join('')}
    <path d="M24 44 q26 -18 52 0" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 4" opacity=".9"/>
    <circle cx="50" cy="42" r="10" fill="#fef3c7" stroke="${OUT}" stroke-width="1.1" opacity=".95"/>${eyes(50, 41, { r: 1.8, dx: 3.4, closed: true })}`,
  n_mirror: () => `<ellipse cx="50" cy="38" rx="20" ry="26" fill="#f59e0b" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="50" cy="38" rx="15" ry="21" fill="#bae6fd" stroke="${OUT}" stroke-width="1.1"/>
    <path d="M40 26 q4 -8 12 -8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>
    <rect x="46" y="62" width="8" height="10" rx="2" fill="#d97706" stroke="${OUT}" stroke-width="1"/>
    ${face(50, 38, { r: 2.6, dx: 5 })}${star(20, 18, 4)}${star(80, 22, 3)}`,
  d_cannon: () => `<rect x="26" y="30" width="44" height="18" rx="9" fill="#475569" stroke="${OUT}" stroke-width="${SW}" transform="rotate(-18 48 39)"/>
    <ellipse cx="70" cy="30" rx="5" ry="9" fill="#1f2937" stroke="${OUT}" stroke-width="1.1" transform="rotate(-18 70 30)"/>
    <circle cx="36" cy="56" r="11" fill="#92400e" stroke="${OUT}" stroke-width="${SW}"/><circle cx="36" cy="56" r="3" fill="#fbbf24"/>
    <path d="M36 45 v22 M25 56 h22" stroke="#78350f" stroke-width="1.5"/>
    <circle cx="86" cy="16" r="6" fill="#1f2937" stroke="${OUT}" stroke-width="1"/>${eyes(50, 37, { r: 2, dx: 4 })}`,
  n_cauldron: () => `<path d="M24 36 h52 q0 30 -26 30 q-26 0 -26 -30z" fill="#374151" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="50" cy="36" rx="27" ry="6" fill="#4ade80" stroke="${OUT}" stroke-width="1.2"/>
    <circle cx="40" cy="30" r="4" fill="#86efac" stroke="${OUT}" stroke-width=".8"/><circle cx="56" cy="24" r="5" fill="#86efac" stroke="${OUT}" stroke-width=".8"/><circle cx="64" cy="14" r="3" fill="#86efac" stroke="${OUT}" stroke-width=".8"/>
    <path d="M30 66 l-4 8 M70 66 l4 8" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>
    ${face(50, 50, { r: 2.6, dx: 7, mouth: 'grin' })}`,
  d_rune: () => `<path d="M28 66 q-6 -26 8 -42 q14 -10 28 0 q14 16 8 42z" fill="#a8a29e" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M44 30 v26 M44 36 l10 -6 M44 44 l10 -6" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
    <path d="M44 30 v26 M44 36 l10 -6 M44 44 l10 -6" stroke="#e0f2fe" stroke-width="1" stroke-linecap="round"/>
    <circle cx="20" cy="30" r="2" fill="#38bdf8"/><circle cx="80" cy="36" r="2.4" fill="#38bdf8"/>`,
  n_clover: () => `${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a + 45} 50 38)"><circle cx="43" cy="31" r="9" fill="#22c55e" stroke="${OUT}" stroke-width="1.1"/><circle cx="50" cy="26" r="9" fill="#22c55e" stroke="${OUT}" stroke-width="1.1"/></g>`).join('')}
    <circle cx="50" cy="38" r="7" fill="#16a34a"/><path d="M50 46 q2 14 -6 24" stroke="#15803d" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${eyes(50, 37, { r: 1.8, dx: 3 })}${star(80, 16, 4)}`,
  ev_blizzard: () => `<ellipse cx="50" cy="26" rx="30" ry="14" fill="#e0f2fe" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="34" cy="22" r="10" fill="#e0f2fe" stroke="${OUT}" stroke-width="${SW}"/><circle cx="62" cy="18" r="12" fill="#e0f2fe" stroke="${OUT}" stroke-width="${SW}"/><rect x="26" y="22" width="48" height="16" fill="#e0f2fe"/>
    ${face(50, 26, { r: 2.4, dx: 6, mouth: 'o' })}
    ${[[26, 52], [44, 60], [62, 50], [78, 62], [34, 70]].map(([x, y]) => `<path d="M${x} ${y - 5} v10 M${x - 5} ${y} h10 M${x - 3.5} ${y - 3.5} l7 7 M${x + 3.5} ${y - 3.5} l-7 7" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>`).join('')}`,
  ev_harvest: () => `<ellipse cx="50" cy="48" rx="24" ry="18" fill="#f97316" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M38 32 q-4 16 0 32 M50 30 v36 M62 32 q4 16 0 32" fill="none" stroke="#c2410c" stroke-width="1.5"/>
    <path d="M50 30 q2 -10 8 -12" stroke="#15803d" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M54 24 q10 -6 14 2 q-8 2 -14 -2z" fill="#22c55e" stroke="${OUT}" stroke-width=".9"/>
    ${face(50, 46, { r: 2.8, dx: 8, mouth: 'grin' })}`,
  ev_quake: () => `<path d="M0 40 H100 V75 H0Z" fill="#a16207" stroke="${OUT}" stroke-width="1"/>
    <path d="M50 40 l-6 10 l8 6 l-6 10 l4 9" fill="none" stroke="${OUT}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M20 40 l4 8 l-3 6 M80 40 l-4 7 l4 6" fill="none" stroke="${OUT}" stroke-width="1.8"/>
    <rect x="12" y="22" width="12" height="18" rx="2" fill="#fbbf24" stroke="${OUT}" stroke-width="1.1" transform="rotate(-12 18 31)"/>
    <rect x="70" y="18" width="16" height="22" rx="2" fill="#f472b6" stroke="${OUT}" stroke-width="1.1" transform="rotate(10 78 29)"/>
    <path d="M30 18 q4 -4 0 -8 M40 22 q4 -4 0 -8 M58 16 q4 -4 0 -8" fill="none" stroke="#78716c" stroke-width="1.5" stroke-linecap="round"/>`,
  ev_dragon: () => `<g transform="translate(0 -4)">${BEASTS_REF.dragon()}</g>`,
  ev_wizard: () => humanoid({ race: 'human', outfit: '#1d4ed8', hat: 'witch', hatColor: '#1e3a8a', beard: '#f8fafc', item: 'staff', itemArg: '#fde047', cape: '#7c3aed' }),
  ev_rain: () => `${[[20, 16, 5], [40, 30, 7], [62, 14, 6], [82, 34, 5], [30, 54, 6], [52, 58, 8], [74, 60, 5]].map(([x, y, r]) => star(x, y, r)).join('')}${eyes(52, 58, { r: 1.8, dx: 3 })}`,
};
const BEASTS_REF = { dragon: () => BEASTS.n_dragon() };

// ---------- Морской народ ----------
const waves = `<path d="M0 64 q8 -5 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 V75 H0Z" fill="#38bdf8" stroke="${OUT}" stroke-width="1" opacity=".85"/>`;
const SEA = {
  s_crab: () => `<path d="M22 44 q-10 -14 2 -22 q0 10 8 10 z" fill="#ef4444" stroke="${OUT}" stroke-width="${SW}"/><path d="M78 44 q10 -14 -2 -22 q0 10 -8 10 z" fill="#ef4444" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M30 60 l-10 8 M34 63 l-6 10 M70 60 l10 8 M66 63 l6 10" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="50" cy="54" rx="22" ry="14" fill="#f87171" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M42 42 v-10 M58 42 v-10" stroke="${OUT}" stroke-width="2"/><circle cx="42" cy="30" r="5" fill="#fff" stroke="${OUT}" stroke-width="1"/><circle cx="58" cy="30" r="5" fill="#fff" stroke="${OUT}" stroke-width="1"/>
    <circle cx="43" cy="31" r="2.4" fill="${OUT}"/><circle cx="59" cy="31" r="2.4" fill="${OUT}"/>${mouth(50, 56, 'grin')}${blush(50, 54, 12)}${item('shield', '#0891b2')}`,
  s_fish: () => `${waves}<path d="M70 40 l18 -12 v24z" fill="#f97316" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="48" cy="40" rx="24" ry="16" fill="#fb923c" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M44 26 q8 -10 16 0" fill="#fdba74" stroke="${OUT}" stroke-width="1"/><path d="M52 34 q4 6 0 12 M60 34 q4 6 0 12" fill="none" stroke="#c2410c" stroke-width="1.4"/>
    ${eyes(36, 38, { r: 3.4, dx: 0.01 })}${mouth(30, 46, 'o')}<circle cx="24" cy="22" r="3" fill="#e0f2fe" stroke="${OUT}" stroke-width=".8"/><circle cx="18" cy="12" r="2" fill="#e0f2fe" stroke="${OUT}" stroke-width=".8"/>`,
  s_turtle: () => `${waves}<ellipse cx="30" cy="56" rx="6" ry="4" fill="#86efac" stroke="${OUT}" stroke-width="1"/><ellipse cx="66" cy="58" rx="6" ry="4" fill="#86efac" stroke="${OUT}" stroke-width="1"/>
    <path d="M24 52 q0 -26 28 -26 q26 0 26 26z" fill="#16a34a" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M36 50 l6 -14 h16 l6 14 M42 36 l-4 -6 M58 36 l4 -6" fill="none" stroke="#14532d" stroke-width="1.6"/>
    <circle cx="80" cy="44" r="10" fill="#86efac" stroke="${OUT}" stroke-width="${SW}"/>${eyes(80, 42, { r: 2.4, dx: 4, closed: true })}${mouth(80, 47)}
    ${hat('halo', 80, 34)}`,
  s_octopus: () => `${waves}${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${30 + i * 8} 50 q${i % 2 ? 6 : -6} 14 ${i % 2 ? -2 : 2} 22" fill="none" stroke="#a855f7" stroke-width="5" stroke-linecap="round"/>`).join('')}
    <ellipse cx="50" cy="34" rx="22" ry="20" fill="#c084fc" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="40" cy="22" r="3" fill="#e9d5ff"/><circle cx="62" cy="20" r="2.4" fill="#e9d5ff"/>
    ${eyes(50, 34, { r: 3.6, dx: 7 })}${mouth(50, 42, 'grin')}${blush(50, 39, 12)}
    <circle cx="18" cy="26" r="4" fill="#fde047" stroke="${OUT}" stroke-width=".9"/><circle cx="82" cy="22" r="4" fill="#f472b6" stroke="${OUT}" stroke-width=".9"/><circle cx="86" cy="40" r="3.4" fill="#38bdf8" stroke="${OUT}" stroke-width=".9"/>`,
  s_mermaid: () => `${waves}<path d="M40 56 q-4 14 10 16 q14 0 18 -10 q4 6 12 4 q-4 -8 -12 -10 q-6 4 -16 0z" fill="#14b8a6" stroke="${OUT}" stroke-width="${SW}"/>
    ` + humanoid({ race: 'human', skin: '#fde3cc', outfit: '#f472b6', hair: 'long', hairColor: '#f97316', hairBack: '#f97316', hat: 'flowers', item: 'none', mouth: 'open' }).replace(/<path d="M\d+(\.\d+)? 75 q-1 -22[^>]*\/>/, '') ,
  s_walrus: () => `${waves}<path d="M24 75 q-2 -26 26 -28 q28 2 26 28z" fill="#a16207" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="26" cy="64" rx="8" ry="5" fill="#92400e" stroke="${OUT}" stroke-width="1.1" transform="rotate(-20 26 64)"/><ellipse cx="74" cy="64" rx="8" ry="5" fill="#92400e" stroke="${OUT}" stroke-width="1.1" transform="rotate(20 74 64)"/>
    <circle cx="50" cy="32" r="18" fill="#b45309" stroke="${OUT}" stroke-width="${SW}"/>
    ${eyes(50, 27, { r: 3, dx: 7, angry: true })}
    <ellipse cx="44" cy="38" rx="7" ry="5.5" fill="#fde68a" stroke="${OUT}" stroke-width="1"/><ellipse cx="56" cy="38" rx="7" ry="5.5" fill="#fde68a" stroke="${OUT}" stroke-width="1"/>
    <ellipse cx="50" cy="34" rx="3" ry="2" fill="#3b2f2f"/>
    <path d="M45 42 q-1 10 2 16 q2 -8 1 -16z M55 42 q1 10 -2 16 q-2 -8 -1 -16z" fill="#fff" stroke="${OUT}" stroke-width="1"/>
    <path d="M38 37 h-8 M38 40 h-7 M62 37 h8 M62 40 h7" stroke="${OUT}" stroke-width=".8"/>${item('shield', '#0891b2')}`,
  s_lighthouse: () => `${waves}<path d="M40 64 L44 22 H56 L60 64 Z" fill="#fff" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M42 50 h16 M43 36 h14" stroke="#ef4444" stroke-width="6"/>
    <rect x="42" y="14" width="16" height="9" rx="2" fill="#fde047" stroke="${OUT}" stroke-width="1.2"/><path d="M40 14 l10 -8 l10 8z" fill="#ef4444" stroke="${OUT}" stroke-width="1.2"/>
    <path d="M58 18 l34 -10 v20z M42 18 l-34 -10 v20z" fill="#fef08a" opacity=".55"/>
    ${eyes(50, 18, { r: 1.8, dx: 3.4 })}<rect x="47" y="54" width="6" height="10" rx="2" fill="#0891b2" stroke="${OUT}" stroke-width="1"/>`,
  s_whale: () => `${waves}<path d="M80 38 q12 -14 16 -6 q-6 2 -8 8 q8 2 4 8 q-6 -2 -12 -4z" fill="#3b82f6" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M14 46 q0 -24 34 -24 q32 0 34 20 q-2 18 -34 18 q-34 0 -34 -14z" fill="#60a5fa" stroke="${OUT}" stroke-width="${SW}"/>
    <path d="M16 50 q32 12 64 -2 q-4 12 -32 12 q-28 0 -32 -10z" fill="#dbeafe" stroke="${OUT}" stroke-width="1"/>
    ${eyes(32, 38, { r: 3, dx: 0.01 })}${mouth(28, 47)}${blush(32, 43, 0.01)}
    <path d="M44 22 q-2 -10 -8 -14 M44 22 q2 -10 8 -14 M44 22 v-14" stroke="#7dd3fc" stroke-width="2.4" stroke-linecap="round"/>`,
  s_king: () => `${waves}<path d="M24 75 q-2 -26 26 -28 q28 2 26 28z" fill="#1d4ed8" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="50" cy="34" r="17" fill="#a16207" stroke="${OUT}" stroke-width="${SW}"/>
    ${eyes(50, 30, { r: 3, dx: 7 })}
    <ellipse cx="44" cy="40" rx="7" ry="5" fill="#fde68a" stroke="${OUT}" stroke-width="1"/><ellipse cx="56" cy="40" rx="7" ry="5" fill="#fde68a" stroke="${OUT}" stroke-width="1"/>
    <path d="M45 44 q-1 9 2 14 q2 -7 1 -14z M55 44 q1 9 -2 14 q-2 -7 -1 -14z" fill="#fff" stroke="${OUT}" stroke-width="1"/>
    ${hat('crown', 50, 16)}
    <g transform="translate(74 40)"><rect x="-1.4" y="-6" width="2.8" height="36" fill="#f59e0b" stroke="${OUT}" stroke-width=".9"/><path d="M-8 -6 v-10 M0 -6 v-14 M8 -6 v-10 M-8 -6 h16" stroke="#f59e0b" stroke-width="2.8" stroke-linecap="round"/></g>`,
};

const EVENTS2 = {
  ev_coinrain: () => `<ellipse cx="50" cy="20" rx="28" ry="11" fill="#e0f2fe" stroke="${OUT}" stroke-width="${SW}"/><circle cx="36" cy="16" r="9" fill="#e0f2fe" stroke="${OUT}" stroke-width="${SW}"/><circle cx="62" cy="13" r="10" fill="#e0f2fe" stroke="${OUT}" stroke-width="${SW}"/><rect x="28" y="16" width="44" height="12" fill="#e0f2fe"/>
    ${face(50, 18, { r: 2.2, dx: 6, mouth: 'grin' })}
    ${[[24, 42], [40, 54], [56, 44], [72, 56], [34, 68], [62, 68], [80, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fcd34d" stroke="#b45309" stroke-width="1.2"/><path d="M${x - 2} ${y - 2} q2 -2 4 0" stroke="#fff" stroke-width="1" fill="none"/>`).join('')}`,
  ev_sale: () => `<path d="M24 22 h36 l18 18 l-28 28 l-26 -26z" fill="#f472b6" stroke="${OUT}" stroke-width="${SW}" transform="rotate(-8 50 44)"/>
    <circle cx="34" cy="30" r="4" fill="#fff" stroke="${OUT}" stroke-width="1"/>
    <text x="52" y="52" font-size="16" font-weight="900" text-anchor="middle" fill="#fff" stroke="${OUT}" stroke-width=".8" transform="rotate(-8 50 44)">−2</text>
    ${eyes(54, 36, { r: 2, dx: 4 })}`,
  ev_sleep: () => `<path d="M30 30 q20 -24 40 0 q-6 -6 -20 -6 q-14 0 -20 6z" fill="#fde047" stroke="${OUT}" stroke-width="${SW}"/>
    <circle cx="50" cy="44" r="18" fill="#c7d2fe" stroke="${OUT}" stroke-width="${SW}"/>
    ${eyes(50, 42, { r: 3, dx: 7, closed: true })}<ellipse cx="50" cy="52" rx="3" ry="2" fill="#6366f1"/>
    <text x="74" y="28" font-size="11" font-weight="900" fill="#6366f1">z</text><text x="80" y="18" font-size="14" font-weight="900" fill="#6366f1">Z</text><text x="86" y="8" font-size="9" font-weight="900" fill="#6366f1">z</text>`,
};

Object.assign(CHARS, OBJ, PLACES, BEASTS, SPELLS, SEA, EVENTS2);
export const isObjectArt = (id) => id in OBJ || id in PLACES || (id in SPELLS && id !== 'ev_wizard') || id in EVENTS2 || ['s_fish', 's_turtle', 's_octopus', 's_lighthouse', 's_whale', 's_crab'].includes(id);
export function hasChar(id) { return !!CHARS[id]; }

// Hero portraits
const HERO_ART = {
  tank: () => humanoid({ race: 'dwarf', hat: 'horns', beard: '#ea580c', outfit: '#78716c', shield: '#64748b', item: 'hammer', wide: true, big: true }),
  merchant: () => humanoid({ race: 'human', hat: 'kerchief', hatColor: '#f59e0b', hairBack: '#7c4a1e', outfit: '#16a34a', item: 'bag', mouth: 'grin', apron: true }),
  archer: () => humanoid({ race: 'elf', ears: 'pointy', hat: 'hood', hatColor: '#b91c1c', outfit: '#7f1d1d', item: 'bow', belt: true }),
  healer: () => humanoid({ race: 'elf', ears: 'pointy', hat: 'flowers', hair: 'long', hairColor: '#fde68a', hairBack: '#fde68a', outfit: '#f0fdf4', item: 'staff', itemArg: '#86efac' }),
  alchemist: () => humanoid({ race: 'dwarf', hat: 'mushroom', beard: '#a3a3a3', glasses: true, outfit: '#7c3aed', item: 'mug', wide: true }),
  friend: () => humanoid({ race: 'fey', wings: true, hat: 'crown', outfit: '#f472b6', hair: 'bun', hairColor: '#60a5fa', item: 'wand', mouth: 'grin' }),
};
export function heroSVG(id) {
  const f = HERO_ART[id];
  if (!f) return '';
  const race = { tank: 'dwarf', merchant: 'human', archer: 'elf', healer: 'fey', alchemist: 'dwarf', friend: 'beast' }[id] || 'neutral';
  return grimArt(`<svg viewBox="-8 -10 116 85" preserveAspectRatio="xMidYMin slice" xmlns="http://www.w3.org/2000/svg">${sceneSVG({ race, type: 'creature' }, id.length * 977)}<ellipse cx="50" cy="73" rx="26" ry="4.5" fill="#000" opacity=".22"/>${f()}</svg>`);
}

// Avatar constructor render (full figure; caller crops to the head)
const ANIMAL_KINDS = ['wolf', 'fox', 'bear', 'tiger', 'hare', 'lion', 'owl', 'squirrel'];
export function avatarCharSVG(a, colors, hairs) {
  const outfit = colors[a.outfit], hairC = hairs[a.hair];
  const hatArg = a.hat === 'none' ? undefined : a.hat;
  if (ANIMAL_KINDS.includes(a.kind)) return animal(a.kind, { outfit, hat: hatArg, hatColor: outfit, item: 'none' });
  const base = { race: a.kind, outfit, hat: hatArg, hatColor: outfit, hairColor: hairC, item: 'none' };
  if (a.kind === 'elf') Object.assign(base, { ears: 'pointy', hair: 'long', hairBack: hairC });
  if (a.kind === 'orc') Object.assign(base, { ears: 'orc', tusks: true, hair: 'mohawk', mouth: 'grin' });
  if (a.kind === 'dwarf') Object.assign(base, { beard: hairC, wide: true });
  if (a.kind === 'fey') Object.assign(base, { wings: true, antennae: !hatArg, hair: 'bun' });
  if (a.kind === 'human') Object.assign(base, { hair: 'short' });
  return humanoid(base);
}
export function charSVG(id) { return CHARS[id] ? CHARS[id]() : ''; }

// Avatar portraits reuse the generator (head-and-shoulders crop)
const AVATAR_CHARS = {
  a1: () => animal('owl'),
};
export { AVATAR_CHARS, animal, humanoid };
