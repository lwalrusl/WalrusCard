// Race-themed backdrops for card portraits (drawn behind the character).
// Coordinates follow the card art viewBox: x -8..108, y -7..75 (ground ~ y 62).

const rnd = (seed) => { let h = seed >>> 0 || 1; return () => { h = (h * 1103515245 + 12345) >>> 0; return h / 4294967296; }; };

function sky(id, top, mid, bottom) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;
}
const RAYS = (c, o = .18) => `<g opacity="${o}" fill="${c}">${[-50, -25, 0, 25, 50].map((a) => `<path d="M50 -10 L${44 + a} 80 L${56 + a} 80 Z"/>`).join('')}</g>`;
const ground = (c, d = 'M-20 62 Q20 54 50 60 T120 58 V90 H-20Z') => `<path d="${d}" fill="${c}"/>`;

const SCENES = {
  human(r) {
    const tower = (x, h, c) => `<g fill="${c}"><rect x="${x}" y="${50 - h}" width="9" height="${h + 14}"/><path d="M${x - 2} ${50 - h} l6.5 -9 l6.5 9z"/><path d="M${x + 4.5} ${41 - h} v-6 l5 2 l-5 2" fill="#ef4444"/></g>`;
    return `<defs>${sky('sk-h', '#7dd3fc', '#bae6fd', '#e0f2fe')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-h)"/>
      <circle cx="${78 + r() * 14}" cy="8" r="9" fill="#fef9c3" opacity=".9"/>
      <g fill="#fff" opacity=".85"><ellipse cx="${10 + r() * 10}" cy="10" rx="12" ry="4"/><ellipse cx="${16 + r() * 10}" cy="7" rx="7" ry="4"/></g>
      <path d="M-20 52 Q15 40 45 50 T120 46 V90 H-20Z" fill="#86efac" opacity=".7"/>
      <g opacity=".55">${tower(-6, 18, '#94a3b8')}${tower(6, 12, '#94a3b8')}<rect x="-6" y="40" width="21" height="16" fill="#94a3b8"/>${tower(92, 16, '#94a3b8')}</g>
      ${ground('#4ade80')}`;
  },
  elf(r) {
    const tree = (x, s, c) => `<g fill="${c}"><rect x="${x - 1.5 * s}" y="${52 - 6 * s}" width="${3 * s}" height="${12 * s}" fill="#78350f" opacity=".6"/><circle cx="${x}" cy="${44 - 10 * s}" r="${9 * s}"/><circle cx="${x - 6 * s}" cy="${48 - 8 * s}" r="${6 * s}"/><circle cx="${x + 6 * s}" cy="${48 - 8 * s}" r="${6 * s}"/></g>`;
    return `<defs>${sky('sk-e', '#fef9c3', '#d9f99d', '#bbf7d0')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-e)"/>
      ${RAYS('#fef08a', .35)}
      <g opacity=".45">${tree(-2, 1.2, '#15803d')}${tree(104, 1.3, '#15803d')}${tree(20, .8, '#16a34a')}${tree(82, .9, '#16a34a')}</g>
      <g opacity=".8">${tree(-10, 1.5, '#166534')}${tree(112, 1.6, '#166534')}</g>
      ${[0, 1, 2, 3, 4].map(() => `<circle cx="${r() * 110 - 4}" cy="${r() * 40}" r="1.1" fill="#fef08a"/>`).join('')}
      ${ground('#4ade80')}<path d="M-20 66 Q30 60 60 66 T120 64 V90 H-20Z" fill="#22c55e"/>`;
  },
  orc(r) {
    return `<defs>${sky('sk-o', '#fb923c', '#fdba74', '#fecaca')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-o)"/>
      <circle cx="${20 + r() * 60}" cy="14" r="11" fill="#fef3c7" opacity=".55"/>
      <path d="M-20 50 L-4 26 L8 40 L22 18 L38 44 L52 30 L66 46 L80 22 L96 40 L108 28 L124 50 V90 H-20Z" fill="#9a3412" opacity=".45"/>
      <g opacity=".6" fill="#7c2d12"><path d="M-6 58 L4 40 L14 58 Z"/><path d="M90 58 L100 42 L110 58 Z"/><path d="M4 40 v-6 l5 2 l-5 2" fill="#dc2626"/></g>
      ${ground('#a16207', 'M-20 60 Q20 56 50 59 T120 57 V90 H-20Z')}<g fill="#78350f" opacity=".5"><circle cx="${10 + r() * 20}" cy="66" r="2"/><circle cx="${70 + r() * 20}" cy="64" r="1.6"/></g>`;
  },
  beast(r) {
    const tuft = (x) => `<path d="M${x} 62 q-2 -7 -4 -9 M${x} 62 q0 -8 1 -11 M${x} 62 q2 -6 5 -8" stroke="#65a30d" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
    return `<defs>${sky('sk-b', '#fdba74', '#fed7aa', '#fef3c7')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-b)"/>
      <circle cx="50" cy="40" r="26" fill="#fde68a" opacity=".55"/>
      <path d="M-20 50 Q20 42 50 48 T120 44 V90 H-20Z" fill="#bef264" opacity=".5"/>
      <g opacity=".5" fill="#713f12"><rect x="2" y="30" width="3" height="24"/><ellipse cx="3.5" cy="30" rx="13" ry="4" fill="#4d7c0f"/><rect x="94" y="34" width="2.5" height="20"/><ellipse cx="95" cy="34" rx="10" ry="3.5" fill="#4d7c0f"/></g>
      ${ground('#a3e635')}${[r() * 20 - 6, 30 + r() * 10, 84 + r() * 18].map(tuft).join('')}`;
  },
  dwarf(r) {
    const gem = (x, y, c) => `<path d="M${x} ${y} l3 -5 l3 5 l-3 6z" fill="${c}" stroke="#fff" stroke-width=".6" opacity=".85"/>`;
    return `<defs>${sky('sk-d', '#fcd34d', '#fde68a', '#fef3c7')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-d)"/>
      <path d="M-20 56 L4 14 L20 34 L34 8 L52 40 L68 16 L86 36 L100 12 L124 56 V90 H-20Z" fill="#a8a29e" opacity=".55"/>
      <g fill="#fff" opacity=".8"><path d="M34 8 l-5 8 l5 -2 l5 2z"/><path d="M100 12 l-5 8 l5 -2 l5 2z"/><path d="M4 14 l-4 7 l4 -2 l4 2z"/></g>
      <path d="M-20 60 L-6 44 L8 60 Z M92 60 L106 46 L120 60 Z" fill="#57534e" opacity=".55"/>
      ${gem(-2, 58, '#38bdf8')}${gem(100, 58, '#c084fc')}${gem(12 + r() * 6, 62, '#f472b6')}
      ${ground('#b45309', 'M-20 61 Q20 57 50 60 T120 58 V90 H-20Z')}`;
  },
  fey(r) {
    const shroom = (x, s, c) => `<g opacity=".55"><rect x="${x - 2 * s}" y="${60 - 14 * s}" width="${4 * s}" height="${14 * s}" fill="#fdf4ff"/><path d="M${x - 11 * s} ${60 - 13 * s} q${11 * s} ${-14 * s} ${22 * s} 0 z" fill="${c}"/><circle cx="${x - 3 * s}" cy="${60 - 17 * s}" r="${1.6 * s}" fill="#fff"/><circle cx="${x + 4 * s}" cy="${60 - 15 * s}" r="${1.2 * s}" fill="#fff"/></g>`;
    return `<defs>${sky('sk-f', '#a78bfa', '#e9d5ff', '#fbcfe8')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-f)"/>
      <circle cx="${80 + r() * 10}" cy="8" r="7" fill="#fdf4ff" opacity=".9"/><circle cx="${83 + r() * 10}" cy="6" r="6" fill="#c4b5fd" opacity=".9"/>
      ${[0, 1, 2, 3, 4, 5, 6].map(() => { const x = r() * 112 - 6, y = r() * 44; return `<path d="M${x} ${y - 2.2} L${x + .7} ${y - .7} L${x + 2.2} ${y} L${x + .7} ${y + .7} L${x} ${y + 2.2} L${x - .7} ${y + .7} L${x - 2.2} ${y} L${x - .7} ${y - .7}Z" fill="#fff" opacity=".9"/>`; }).join('')}
      ${shroom(-2, 1.3, '#f472b6')}${shroom(102, 1.2, '#c084fc')}
      ${ground('#86efac')}<path d="M-20 66 Q30 61 60 66 T120 64 V90 H-20Z" fill="#4ade80" opacity=".7"/>`;
  },
  sea(r) {
    return `<defs>${sky('sk-s', '#22d3ee', '#67e8f9', '#cffafe')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-s)"/>
      ${RAYS('#fff', .25)}
      <g fill="none" stroke="#fff" stroke-width="1.2" opacity=".5"><path d="M-10 18 q6 -3 12 0 t12 0"/><path d="M76 26 q6 -3 12 0 t12 0"/></g>
      ${[0, 1, 2, 3, 4].map(() => `<circle cx="${r() * 110 - 4}" cy="${r() * 50}" r="${1 + r() * 1.8}" fill="none" stroke="#fff" stroke-width=".8" opacity=".75"/>`).join('')}
      <g opacity=".55" stroke="#15803d" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M-2 62 q-4 -10 0 -18 q4 -8 0 -16"/><path d="M104 62 q4 -9 0 -17 q-4 -8 0 -14"/></g>
      <g opacity=".6"><path d="M90 62 q2 -10 6 -14 q-1 6 2 14z" fill="#fb7185"/></g>
      ${ground('#fde68a', 'M-20 62 Q20 58 50 61 T120 59 V90 H-20Z')}<g fill="#fbbf24" opacity=".6"><circle cx="${8 + r() * 10}" cy="66" r="1.2"/><circle cx="${74 + r() * 20}" cy="65" r="1"/></g>`;
  },
  neutral(r) {
    return `<defs>${sky('sk-n', '#c4b5fd', '#e9d5ff', '#fef3c7')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-n)"/>
      <g opacity=".3" fill="none" stroke="#fff" stroke-width="1.2"><circle cx="50" cy="36" r="30"/><circle cx="50" cy="36" r="24" stroke-dasharray="2 3"/></g>
      ${[0, 1, 2, 3, 4].map(() => `<circle cx="${r() * 110 - 4}" cy="${r() * 46}" r="1.2" fill="#fff" opacity=".9"/>`).join('')}
      <path d="M-20 54 Q20 46 50 52 T120 48 V90 H-20Z" fill="#a78bfa" opacity=".35"/>
      ${ground('#d6c3a0', 'M-20 62 Q20 58 50 61 T120 59 V90 H-20Z')}`;
  },
  event(r) {
    return `<defs>${sky('sk-v', '#0284c7', '#38bdf8', '#bae6fd')}</defs><rect x="-20" y="-20" width="140" height="120" fill="url(#sk-v)"/>
      <g fill="#fff" opacity=".8"><ellipse cx="${6 + r() * 10}" cy="8" rx="16" ry="5"/><ellipse cx="${90 + r() * 8}" cy="14" rx="14" ry="4.5"/></g>
      ${ground('#7dd3fc', 'M-20 62 Q20 56 50 60 T120 58 V90 H-20Z')}`;
  },
  curse(r) {
    return `<rect x="-20" y="-20" width="140" height="120" fill="#cbd5e1"/><path d="M-20 60 Q30 54 60 60 T120 58 V90 H-20Z" fill="#94a3b8"/>`;
  },
};

let uid = 0;
// Dark theme: every backdrop turns to dusk — a smoky veil over it and a dark vignette, the character stays lit.
const GRIM = typeof document === 'undefined' || document.documentElement.dataset.theme !== 'kids';
const DUSK = (n) => `<defs><radialGradient id="dv-${n}" cx=".5" cy=".55" r=".7"><stop offset=".35" stop-color="#0b0806" stop-opacity="0"/><stop offset="1" stop-color="#0b0806" stop-opacity=".85"/></radialGradient></defs>`
  + `<rect x="-20" y="-20" width="140" height="120" fill="#15110d" opacity=".55"/><rect x="-20" y="-20" width="140" height="120" fill="url(#dv-${n})"/>`;
export function sceneSVG(card, seed) {
  const n = ++uid;
  const key = card.type === 'event' ? 'event' : card.type === 'curse' ? 'curse' : card.race;
  const svg = (SCENES[key] || SCENES.neutral)(rnd(seed)).replace(/sk-([a-z])"/g, `sk-$1-${n}"`).replace(/url\(#sk-([a-z])\)/g, `url(#sk-$1-${n})`);
  return GRIM ? svg + DUSK(n) : svg;
}
