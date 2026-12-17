import { has as hasArt, artUrl } from './art-manifest.js';
// Own one-colour SVG pictograms for card effects (emoji fonts differ between devices and some glyphs are missing).
// 24×24, filled with currentColor. Used by the "glyph", "medal" and "line" icon styles.
const P = {
  dmg: '<path d="M20.5 2.5 22 4 11.5 14.5l-2-2zM9 13.5l1.5 1.5-1.8 1.8 1.2 1.2-1.4 1.4-1.2-1.2L4.6 21 3 19.4l2.7-2.7-1.2-1.2 1.4-1.4 1.2 1.2z"/><path d="M8 3l2 6M4 7l5 3M3 12h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".75"/>',
  coins: '<path fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 3.2a6.3 6.3 0 1 0 0 12.6 6.3 6.3 0 0 0 0-12.6z"/><path d="M12 8.2l1.2 2.6 2.6 1.2-2.6 1.2L12 15.8l-1.2-2.6L8.2 12l2.6-1.2z"/>',
  heal: '<path d="M12 21.2S3 15.6 3 9.4A4.8 4.8 0 0 1 12 6.8a4.8 4.8 0 0 1 9 2.6c0 6.2-9 11.8-9 11.8z"/>',
  shield: '<path d="M12 2l8.5 3.2v6.3c0 5.2-3.6 9.3-8.5 10.5C7.1 20.8 3.5 16.7 3.5 11.5V5.2z"/>',
  draw: '<rect x="3" y="5" width="11" height="15" rx="1.6" transform="rotate(-12 8.5 12.5)" opacity=".55"/><rect x="9" y="4" width="11" height="15" rx="1.6" transform="rotate(8 14.5 11.5)"/>',
  curse: '<path d="M12 3c2.6 0 4.3 1.6 4.3 3.7 2.4.4 4.2 2.3 4.2 4.8 0 2.2-1.3 3.4-2.4 4.2.7 1.5.3 3.6-1.5 4.3-1.6.6-2.8-.2-3.4-1.1-.6.9-1.7 1.6-3.2 1.3-2-.4-2.7-2.3-2.2-3.9C6.4 15.6 3.5 14.6 3.5 11.7c0-2.6 2-4.4 4.3-4.8C8 4.7 9.6 3 12 3z"/><circle cx="20.5" cy="20" r="1.6"/><circle cx="3.8" cy="19" r="1.2"/>',
  hex: '<path fill-rule="evenodd" d="M1.5 12S5.5 4.8 12 4.8 22.5 12 22.5 12 18.5 19.2 12 19.2 1.5 12 1.5 12zm10.5-4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><circle cx="12" cy="12" r="1.8"/>',
  rot: '<path d="M12 2.5c4.7 0 8 3.2 8 7.4 0 2.6-1.3 4.4-3 5.4V19c0 1.1-.9 2-2 2H9c-1.1 0-2-.9-2-2v-3.7c-1.7-1-3-2.8-3-5.4 0-4.2 3.3-7.4 8-7.4z"/><circle cx="8.8" cy="10.5" r="2" fill="#000" opacity=".55"/><circle cx="15.2" cy="10.5" r="2" fill="#000" opacity=".55"/><path d="M10 17.5v2.5M12 17.5v2.5M14 17.5v2.5" stroke="#000" stroke-opacity=".5" stroke-width="1.2"/>',
  thorns: '<path d="M12 1.5l1.6 5.2 4.8-2.6-2.6 4.8 5.2 1.6-5.2 1.6 2.6 4.8-4.8-2.6-1.6 5.2-1.6-5.2-4.8 2.6 2.6-4.8L3 11.5l5.2-1.6-2.6-4.8 4.8 2.6z"/>',
  ward: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.6a7.4 7.4 0 1 0 0 14.8 7.4 7.4 0 0 0 0-14.8z"/><path d="M12 6.5l1.4 4.1 4.1 1.4-4.1 1.4-1.4 4.1-1.4-4.1L6.5 12l4.1-1.4z"/>',
  loot: '<path d="M9 2.5h6l-1.8 3.2C17.6 7 20 10.6 20 14.6 20 19 16.4 21.5 12 21.5S4 19 4 14.6c0-4 2.4-7.6 6.8-8.9z"/><path d="M8.5 6h7" stroke="#000" stroke-opacity=".45" stroke-width="1.4"/>',
  summon: '<path d="M5 21.5V10.5a7 7 0 0 1 14 0v11l-2.4-1.8-2.3 1.8-2.3-1.8-2.3 1.8-2.3-1.8z"/><circle cx="9.5" cy="10.5" r="1.5" fill="#000" opacity=".6"/><circle cx="14.5" cy="10.5" r="1.5" fill="#000" opacity=".6"/>',
  stash: '<path d="M2 9c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3.8-2 5-1v3c-1.2-1-2.5-1.5-5 1s-5 2.5-7.5 0-5-2.5-7.5 0z"/><path d="M2 15.5c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3.8-2 5-1v3c-1.2-1-2.5-1.5-5 1s-5 2.5-7.5 0-5-2.5-7.5 0z" opacity=".65"/>',
  power: '<path d="M13.5 1.5 4 13.5h6.5L9 22.5l10-12.5h-6.6z"/>',
  grow: '<path d="M12 22v-9" stroke="currentColor" stroke-width="2.4" fill="none"/><path d="M12 13c0-5 3-8 9-8 0 5.5-3.5 8-9 8zM12 15c0-4-2.5-6.5-8-6.5 0 4.5 3 6.5 8 6.5z"/>',
  steal: '<path d="M3 13c2-1 4-1 6 0l5-5c1-1 2.5 0 1.6 1.2L12.5 13H19c1.4 0 1.4 2 0 2h-7l-3 3H3z"/><circle cx="18" cy="6" r="3.5"/>',
  echo: '<path d="M12 4a8 8 0 0 1 7.7 6h2.6L18.5 15l-3.8-5h2.9A5.6 5.6 0 0 0 12 6.4a5.6 5.6 0 0 0-5.3 3.8L4.4 9.3A8 8 0 0 1 12 4zM4.3 14h-2.6L5.5 9l3.8 5H6.4a5.6 5.6 0 0 0 10.9 1.8l2.3.9A8 8 0 0 1 4.3 14z"/>',
  destroy: '<path d="M12.5 1.5c.8 3.6 6.5 5.6 6.5 12.1A7 7 0 0 1 5 13.6c0-3.2 2-5.4 3.2-6.4 0 2.2 1 3.4 2.3 3.6-.4-3.6.6-6.6 2-9.3z"/>',
  discount: '<path d="M2.5 12.5 12 3h8.5v8.5L11 21z"/><circle cx="16.5" cy="7.5" r="1.8" fill="#000" opacity=".55"/>',
  wild: '<path d="M12 12m0 0c0-1.1.9-2 2-2a3 3 0 0 1 0 6 5 5 0 0 1-5-5 7 7 0 0 1 7-7 9 9 0 0 1 9 9" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round"/>',
  exec: '<path d="M9 2h6l3 6-2 14H8L6 8z"/><path d="M12 7v8M9 10h6" stroke="#000" stroke-opacity=".55" stroke-width="1.8"/>',
  vamp: '<path d="M12 2.5c3 4.6 6.5 8 6.5 12a6.5 6.5 0 0 1-13 0c0-4 3.5-7.4 6.5-12z"/>',
  kill: '<path d="M12 2.5c5 0 8.5 3.4 8.5 7.8 0 2.7-1.4 4.6-3.2 5.6V19c0 1.2-1 2.2-2.2 2.2H8.9c-1.2 0-2.2-1-2.2-2.2v-3.1c-1.8-1-3.2-2.9-3.2-5.6C3.5 5.9 7 2.5 12 2.5z"/><circle cx="8.8" cy="10.8" r="2.1" fill="#000" opacity=".6"/><circle cx="15.2" cy="10.8" r="2.1" fill="#000" opacity=".6"/>',
  // targets
  t_choose: '<path fill-rule="evenodd" d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 2.6a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8z"/><circle cx="12" cy="12" r="2.6"/><path d="M12 0v5M12 19v5M0 12h5M19 12h5" stroke="currentColor" stroke-width="2"/>',
  t_all: '<circle cx="5" cy="8" r="3"/><circle cx="12" cy="6" r="3.3"/><circle cx="19" cy="8" r="3"/><path d="M0 19c0-4 2.5-6 5-6s5 2 5 6zM7 18c0-4.5 2.5-7 5-7s5 2.5 5 7zM14 19c0-4 2.5-6 5-6s5 2 5 6z"/>',
  t_neighbors: '<path d="M1 12l6-6v4h10V6l6 6-6 6v-4H7v4z"/>',
  t_strongest: '<path d="M3 18l2-11 4.5 5L12 4l2.5 8L19 7l2 11z"/>',
  t_weakest: '<path d="M12 21 3 9h6V3h6v6h6z"/>',
  t_self: '<circle cx="12" cy="7" r="4.5"/><path d="M3.5 22c0-5.5 3.8-8.5 8.5-8.5s8.5 3 8.5 8.5z"/>',
  ally: '<path d="M1.5 11 6 6.5l3 1.5 3-2 3 2 3-1.5 4.5 4.5-6 6.5c-1 1-2.4 1-3.2 0l-1.3-1.4-1.3 1.4c-.8 1-2.2 1-3.2 0z"/>',
  turn: '<path d="M6 2h12v3.5c0 2.6-2.2 4.6-4.2 6.5 2 1.9 4.2 3.9 4.2 6.5V22H6v-3.5c0-2.6 2.2-4.6 4.2-6.5C8.2 10.1 6 8.1 6 5.5z"/>',
  first: '<path d="M2 18h20v2H2z"/><path d="M5 17a7 7 0 0 1 14 0z"/><path d="M12 2v4M4.5 5.5l2.4 2.4M19.5 5.5l-2.4 2.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  last: '<path d="M14.5 2.5A9.5 9.5 0 1 0 21.5 15 7.5 7.5 0 0 1 14.5 2.5z"/>',
  chain: '<path fill-rule="evenodd" d="M8 7h4a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zm0 2.6a2.4 2.4 0 0 0 0 4.8h4a2.4 2.4 0 0 0 0-4.8z" transform="translate(-2.5 0)"/><path fill-rule="evenodd" d="M8 7h4a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zm0 2.6a2.4 2.4 0 0 0 0 4.8h4a2.4 2.4 0 0 0 0-4.8z" transform="translate(6.5 0)" opacity=".7"/>',
  held: '<path d="M8 2h8v3l-1.5 1.5V8c2.5 1 4 3.3 4 6.5V20a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-5.5C5.5 11.3 7 9 9.5 8V6.5L8 5z"/>',
  revenge: '<path d="M12 2l2.5 6 6.5.5-5 4.3 1.6 6.4L12 15.8 6.4 19.2 8 12.8 3 8.5l6.5-.5z" opacity=".35"/><path d="M5 9l5 2-5 2M19 9l-5 2 5 2" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  per: '<path d="M5 5l14 14M19 5 5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
};
P.others = P.t_all;
export function glyph(key, cls = '') {
  if (hasArt('icons', key)) return `<span class="gsvg gmask ${cls}" style="--m:url('${artUrl('icons', key)}')" aria-hidden="true"></span>`;
  const body = P[key];
  if (!body) return '';
  return `<svg class="gsvg ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;
}
export function raceGlyph(race, fallback) {
  return hasArt('races', race) ? `<span class="gsvg gmask race-mark" style="--m:url('${artUrl('races', race)}')" aria-hidden="true"></span>` : fallback;
}
export const TARGET_GLYPH = { choose: 't_choose', all: 't_all', others: 't_all', neighbors: 't_neighbors', strongest: 't_strongest', weakest: 't_weakest', self: 't_self' };
