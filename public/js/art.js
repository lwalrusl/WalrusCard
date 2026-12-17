// Art layer. MVP: emoji on illustrated SVG backgrounds. Replaced by SVG characters later.
import { CARD_BY_ID, RACES } from '/shared/cards.js';
import { CARD_BACKS } from '/shared/cosmetics.js';
import { hasChar, charSVG, isObjectArt, avatarCharSVG, animal } from './chars.js';
import { parseAvatar, AV_COLORS, AV_HAIR } from '/shared/avatar.js';
import { sceneSVG } from './scenes.js';
import { grimArt, grimAvatar } from './grim.js';
import { has as hasArt, artUrl } from './art-manifest.js';
import { raceGlyph } from './glyphs.js';
import { h } from './util.js';

export const EMOJI = {
  coin: '🪙', wand: '🪄', candle: '🕯️', bundle: '👝', fizzle: '💨', wild: '🌀', blot: '🕸️',
  h_guard: '💂', h_trader: '🥧', h_knight: '🤺', h_priest: '😇', h_banker: '💰', h_paladin: '⚔️', h_market: '🎪', h_king: '🤴',
  e_archer: '🏹', e_herbalist: '🌿', e_ranger: '🧝', e_sniper: '🎯', e_grove: '🌳', e_moon: '🌙', e_owl: '🎻', e_ent: '🌲',
  o_bully: '👊', o_drummer: '🥁', o_brute: '💪', o_shaman: '🔥', o_chief: '👹', o_ram: '🐗', o_camp: '⛺', o_khan: '👺',
  b_wolf: '🐺', b_fox: '🦊', b_bear: '🐻', b_owl: '🦉', b_tiger: '🐯', b_hare: '🐰', b_pack: '🐾', b_lioness: '🦁',
  d_miner: '⛏️', d_shield: '🛡️', d_smith: '🔨', d_brewer: '🍄', d_forge: '🏭', d_cannon: '💣', d_golem: '🤖', d_king: '👑',
  f_prank: '🧚', f_firefly: '✨', f_witch: '🧙‍♀️', f_pollen: '🌸', f_dream: '💤', f_mushroom: '🍄', f_unicorn: '🦄', f_queen: '👸',
  n_potion: '🧪', n_fireball: '☄️', n_scroll: '📜', n_gold: '💰', n_mirror: '🪞', n_chest: '🧰', n_meteor: '🌠', n_cauldron: '🍲',
  n_dragon: '🐉', n_toad: '🐸', n_mill: '🌾',
  h_scout: '✉️', h_mage: '🧙', e_spirit: '🍂', e_druid: '🦌', o_goblin: '👺', o_warcry: '📯', b_squirrel: '🐿️', b_eagle: '🦅',
  d_rune: '🪨', d_tavern: '🫖', f_pixie: '🧚', f_bubble: '🎈', n_clover: '🍀', n_phoenix: '🔥',
  s_crab: '🦀', s_fish: '🐠', s_turtle: '🐢', s_octopus: '🐙', s_mermaid: '🧜', s_walrus: '🦭', s_lighthouse: '🗼', s_whale: '🐋', s_king: '🔱',
  o_berserk: '😤', o_warlord: '⚡', b_bat: '🦇', b_cub: '🐻', e_flute: '🪈', e_thorn: '🌵', h_thief: '🦹', h_captain: '🎖️', d_drill: '🔩', f_tickle: '🪶', f_mirror: '🪞', s_pirate: '🏴‍☠️', s_kraken: '🦑', n_rage: '🧪', n_hydra: '🐲',
  ev_firerain: '☄️', ev_frenzy: '📣',
  tk_imp: '😈', tk_cub: '🐺', tk_spirit: '👻', tk_skel: '💀',
  h_monk: '🧿', h_hunter: '🗡️', e_moss: '🍃', e_briar: '🥀', o_imps: '👿', o_executioner: '🪓', b_mother: '🐺', b_hedgehog: '🦔',
  d_gravedigger: '⚰️', d_ward: '🪬', f_rotwife: '🪲', f_spinner: '🕷️', s_drowned: '🧟', s_net: '🎣', n_bones: '🎲', n_amulet: '📿', n_ancestor: '🗿',
  x_upyr: '🧛', x_bannik: '🧖', x_navi: '🌫️', x_likho: '🌘', x_volkhv: '🔮', x_zmey: '🐍', x_vodyanoy: '🌀', x_chud: '🪨', x_vii: '👁️', x_koschei: '☠️', x_yaga: '🧹',
  bd_crow: '🐦‍⬛', bd_eagleowl: '🦉', bd_magpie: '🐦', bd_swan: '🦢', bd_gamayun: '🪶', bd_alkonost: '🕊️', bd_nest: '🪺', bd_sirin: '🦚', bd_strafil: '🦅',
  dd_ghoul: '🧟', dd_mourner: '😿', dd_bones: '🦴', dd_seer: '🕯️', dd_bell: '🔔', dd_barrow: '🪦', dd_rider: '🐎', dd_mara: '🌑', dd_lord: '⚰️',
  sp_adder: '🐍', sp_maiden: '👁️', sp_copper: '🪱', sp_skin: '🧣', sp_poloz: '🐉', sp_aspid: '🦎', sp_den: '🕳️', sp_basilisk: '🐊', sp_tugarin: '🐲',
  bd_lark: '🐤', bd_raven: '🐦‍⬛', dd_shade: '👤', dd_restless: '🧟‍♂️', sp_grass: '🐍', sp_egg: '🥚',
  n_mead: '🍯', h_avenger: '⚔️', b_wounded: '🩹', o_grudge: '😠', e_seed: '🌱', d_vault: '🗝️', f_wheel: '🧶', s_tide: '🌊', n_finale: '📯', n_omen: '🐓',
  ev_eclipse: '🌘', ev_flood: '🌊', ev_sabbath: '🧙', ev_lightning: '⚡', ev_sirin: '🎶', ev_storm: '⛈️', ev_famine: '🌾', ev_birds: '🕊️', ev_wind: '🌪️',
  ev_plague: '🦠', ev_caravan: '🛒', ev_dziady: '🕯️',
  ev_coinrain: '🪙', ev_sale: '🏷️', ev_sleep: '💤',
  ev_blizzard: '❄️', ev_harvest: '🎃', ev_quake: '🌋', ev_dragon: '🐲', ev_wizard: '🧙', ev_rain: '🌟',
};


function hash(s) { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) | 0; return Math.abs(x); }

// Magic aura behind legendary (gold) and epic (violet) characters.
function rarityAura(d, seed) {
  const kids = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'kids';
  const c = d.rarity === 'legendary' ? (kids ? ['#fde047', '#fff7ae'] : ['#b8361f', '#ffb070']) : d.rarity === 'epic' ? (kids ? ['#c084fc', '#f5d0fe'] : ['#5e4f80', '#cfc6e6']) : null;
  if (!c) return '';
  const n = ++artN;
  const sparks = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2 + (seed % 7) / 7, rr = 30 + ((seed >> i) % 6);
    const x = 50 + Math.cos(a) * rr, y = 36 + Math.sin(a) * rr * 0.7;
    return `<path d="M${x} ${y - 3} L${x + 0.9} ${y - 0.9} L${x + 3} ${y} L${x + 0.9} ${y + 0.9} L${x} ${y + 3} L${x - 0.9} ${y + 0.9} L${x - 3} ${y} L${x - 0.9} ${y - 0.9}Z" fill="${c[1]}" opacity=".9"/>`;
  }).join('');
  return `<radialGradient id="aura${n}"><stop offset="0" stop-color="${c[1]}" stop-opacity=".95"/><stop offset=".5" stop-color="${c[0]}" stop-opacity=".45"/><stop offset="1" stop-color="${c[0]}" stop-opacity="0"/></radialGradient><ellipse cx="50" cy="40" rx="40" ry="34" fill="url(#aura${n})"/>${sparks}`;
}

// Wider framing for big creatures whose wings/branches would be cropped.
const ART_VIEW = { n_dragon: '-14 -16 128 92', ev_dragon: '-14 -10 128 92', n_phoenix: '-10 -14 120 88' };

let artN = 0;
const KIDS = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'kids';
const warmedCardArt = new Map();

export function warmCardArt(cards) {
  for (const { id } of cards) {
    if (warmedCardArt.has(id) || !hasArt('cards', id)) continue;
    const img = new Image();
    img.fetchPriority = 'low';
    img.src = artUrl('cards', id);
    warmedCardArt.set(id, img);
    if (warmedCardArt.size > 24) warmedCardArt.delete(warmedCardArt.keys().next().value);
    img.decode().catch(() => { if (warmedCardArt.get(id) === img) warmedCardArt.delete(id); });
  }
}

export function cardArt(id, lazy = false) {
  if (!hasArt('cards', id)) return h('div', { class: 'card-art', html: cardArtSVG(id) });
  const picture = h('div', { class: 'card-art' },
    h('span', { class: 'art-placeholder', 'aria-hidden': 'true' }, EMOJI[id] || RACES[CARD_BY_ID[id].race].icon));
  picture.append(h('img', { class: 'art-img', alt: '', draggable: 'false', loading: lazy ? 'lazy' : 'eager',
    onload: () => picture.querySelector('.art-placeholder')?.remove(),
    onerror: () => { picture.innerHTML = cardArtSVG(id); }, src: artUrl('cards', id) }));
  return picture;
}

function cardArtSVG(id) {
  const d = CARD_BY_ID[id];
  const seed = hash(id);
  return grimArt(`<svg viewBox="${ART_VIEW[id] || (hasChar(id) && !isObjectArt(id) ? (KIDS() ? "-2 -12 104 76" : "6 2 88 62") : "-8 -7 116 82")}" preserveAspectRatio="xMidYM${hasChar(id) && !isObjectArt(id) ? 'in' : 'id'} slice" xmlns="http://www.w3.org/2000/svg">
    ${sceneSVG(d, seed)}
    ${rarityAura(d, seed)}
    ${hasChar(id)
    ? `<filter id="cs${++artN}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.4" stdDeviation="1" flood-color="#1b0f05" flood-opacity=".35"/></filter><ellipse cx="50" cy="73" rx="26" ry="4.5" fill="#000" opacity=".22"/><g filter="url(#cs${artN})"><radialGradient id="glow${artN}"><stop offset="0" stop-color="#fef08a"/><stop offset="1" stop-color="#fef08a" stop-opacity="0"/></radialGradient><g class="art-char">${charSVG(id).replace(/url\(#glow\)/g, `url(#glow${artN})`)}</g></g>`
    : `<ellipse cx="50" cy="64" rx="22" ry="4" fill="#000" opacity=".2"/><text x="50" y="52" font-size="40" text-anchor="middle" class="art-emoji">${EMOJI[id] || '❔'}</text>`}
  </svg>`);
}

const AV = {
  a1: ['🦭', '#bae6fd'], a2: ['🐱', '#fde68a'], a3: ['🐸', '#bbf7d0'], a4: ['🦊', '#fed7aa'], a5: ['🐻', '#e7cfb4'], a6: ['🦉', '#ddd6fe'],
  a7: ['🐧', '#cbd5e1'], a8: ['🐲', '#86efac'], a9: ['🦄', '#fbcfe8'], a10: ['🤖', '#a5f3fc'], a11: ['👻', '#e9d5ff'], a12: ['😼', '#fcd34d'], a13: ['🦭', '#fbbf24'], a14: ['🦄', '#c4b5fd'],
};
const AV_ANIMAL = { a4: 'fox', a5: 'bear', a6: 'owl' };
export function avatarSVG(code) {
  const a = parseAvatar(code);
  if (!a) return '';
  return grimAvatar(`<svg viewBox="${KIDS() ? '18 -4 64 64' : '24 6 52 52'}" xmlns="http://www.w3.org/2000/svg">${avatarCharSVG(a, AV_COLORS, AV_HAIR)}</svg>`);
}

export function avatarHTML(id, size = 48) {
  const a = parseAvatar(id);
  if (a) return `<div class="avatar custom" style="--s:${size}px;--av:${AV_COLORS[a.outfit]};background:${AV_COLORS[a.outfit]}33">${avatarSVG(id)}</div>`;
  const [e, bg] = AV[id] || AV.a1;
  const kind = AV_ANIMAL[id];
  if (kind) return `<div class="avatar custom" style="--s:${size}px;--av:${bg};background:${bg}">${grimAvatar(`<svg viewBox="24 6 52 52" xmlns="http://www.w3.org/2000/svg">${animal(kind, { item: 'none' })}</svg>`)}</div>`;
  return `<div class="avatar" style="--s:${size}px;--av:${bg};background:${bg}"><span>${e}</span></div>`;
}

export function casterHTML(id) {
  const custom = parseAvatar(id);
  const kind = AV_ANIMAL[id];
  if (custom || kind) {
    const body = custom ? avatarCharSVG(custom, AV_COLORS, AV_HAIR) : animal(kind, { item: 'none' });
    return grimAvatar(`<svg viewBox="14 -10 72 88" aria-hidden="true">${body}</svg>`);
  }
  const [face, color] = AV[id] || AV.a1;
  return `<span class="caster-cloak" style="--caster-color:${color}" aria-hidden="true"><span>${face}</span></span>`;
}

const BACK_EMBLEM = { back1: '🌙', back2: '🌲', back3: '🔥', back4: '🌊', back5: '🩸', back6: '👑', back7: '✴️', back8: '🏆', back9: '🌠', back10: '🐉' };

export function cardBackHTML(id) {
  const b = CARD_BACKS.find((x) => x.id === id) || CARD_BACKS[0];
  const [c1, c2, c3] = b.colors;
  const emblem = b.id === 'back2' ? raceGlyph('elf', BACK_EMBLEM.back2) : BACK_EMBLEM[b.id] || '✦';
  return `<div class="card-back ${b.id} ${b.rainbow ? 'rainbow' : ''}" style="--c1:${c1};--c2:${c2};--c3:${c3}"><div class="cb-inner"><span>${emblem}</span></div></div>`;
}

export function raceIcon(race) { return RACES[race]?.icon || '✨'; }

// Cartoon treasure chest (closed or open with glow).
export function chestSVG(open = false) {
  const O = '#3b2410';
  const lid = open
    ? `<g transform="translate(0 -6) rotate(-18 14 40)"><path d="M10 40 Q10 18 50 18 Q90 18 90 40 Z" fill="#a0522d" stroke="${O}" stroke-width="3"/><path d="M30 19 V40 M70 19 V40" stroke="#f2c14e" stroke-width="6"/><path d="M30 19 V40 M70 19 V40" stroke="${O}" stroke-width="1" opacity=".4"/></g>`
    : `<path d="M10 42 Q10 18 50 18 Q90 18 90 42 Z" fill="#a0522d" stroke="${O}" stroke-width="3"/><path d="M14 30 Q50 22 86 30" stroke="#c46a3a" stroke-width="3" fill="none"/><path d="M30 19 V42 M70 19 V42" stroke="#f2c14e" stroke-width="6"/>`;
  return `<svg viewBox="0 0 100 90" xmlns="http://www.w3.org/2000/svg">
    ${open ? `<defs><radialGradient id="cglow"><stop offset="0" stop-color="#fff7ae"/><stop offset=".5" stop-color="#fde047" stop-opacity=".7"/><stop offset="1" stop-color="#fde047" stop-opacity="0"/></radialGradient></defs><ellipse cx="50" cy="38" rx="48" ry="34" fill="url(#cglow)"/>` : ''}
    <ellipse cx="50" cy="84" rx="40" ry="5" fill="#000" opacity=".25"/>
    <rect x="10" y="40" width="80" height="40" rx="5" fill="#8b4513" stroke="${O}" stroke-width="3"/>
    <path d="M12 52 H88 M12 66 H88" stroke="#6b3410" stroke-width="2" opacity=".6"/>
    <path d="M30 40 V80 M70 40 V80" stroke="#f2c14e" stroke-width="6"/><path d="M30 40 V80 M70 40 V80" stroke="${O}" stroke-width="1" opacity=".35"/>
    <rect x="10" y="40" width="80" height="6" fill="#f2c14e" stroke="${O}" stroke-width="2"/>
    ${open ? '<g><circle cx="38" cy="38" r="5" fill="#fcd34d" stroke="#92400e" stroke-width="1.5"/><circle cx="50" cy="34" r="5.5" fill="#fcd34d" stroke="#92400e" stroke-width="1.5"/><circle cx="62" cy="38" r="5" fill="#fcd34d" stroke="#92400e" stroke-width="1.5"/><path d="M44 30 l4 -7 l4 7 l-4 5z" fill="#60a5fa" stroke="#1e3a8a" stroke-width="1.2"/></g>' : ''}
    ${lid}
    <rect x="42" y="${open ? 44 : 36}" width="16" height="16" rx="3" fill="#fcd34d" stroke="${O}" stroke-width="2.5"/><circle cx="50" cy="${open ? 50 : 42}" r="2.5" fill="${O}"/><rect x="49" y="${open ? 51 : 43}" width="2" height="5" fill="${O}"/>
    <path d="M20 46 q3 -3 6 0" stroke="#fff" stroke-width="2" fill="none" opacity=".5"/>
  </svg>`;
}

