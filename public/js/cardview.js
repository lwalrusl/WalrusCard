import { CARD_BY_ID, RACES, RARITIES, TYPES } from '/shared/cards.js';
import { cardLines, GLOSSARY, fxText, plural } from '/shared/text.js';
import { glyph, raceGlyph, TARGET_GLYPH } from './glyphs.js';
import { cardArt, EMOJI } from './art.js';
import { cardFamilies, FAMILY_COLOR } from '/shared/families.js';
import { SKIN_VARIANTS } from '/shared/cosmetics.js';
import { has as hasArt, artUrl } from './art-manifest.js';
import { h, modal } from './util.js';

const EVENT_COL = ['#0284c7', '#e0f2fe'];
const CURSE_COL = ['#475569', '#cbd5e1'];
const NEUTRAL_COL = ['#9a7650', '#f5ecd9'];

// Render a card element. opts: {uid, skin, cost (effective), cls, onclick, badges[]}
// Layout: coin gem top-left, arched art, name ribbon over the art,
// rarity gem, parchment text box, type plate at the bottom, star medallion for points.
// The picture tells what the card does: aura in the colour of its main effect family + a big sign (shared/families.js).
function artSign(d) {
  const [main, second] = cardFamilies(d);
  if (!main) return null;
  return h('div', { class: `art-sign fx-${main}`, style: { '--fxc': FAMILY_COLOR[main], '--fxc2': FAMILY_COLOR[second] || FAMILY_COLOR[main] } },
    h('span', { class: 'as-main', html: glyph(main) }),
    second ? h('span', { class: 'as-second', html: glyph(second) }) : null);
}

export function setCardSkin(el, skin) {
  const variant = skin?.split(':')[1];
  if (Object.hasOwn(SKIN_VARIANTS, variant)) el.dataset.finish = variant;
  else delete el.dataset.finish;
}

export function cardEl(id, opts = {}) {
  const d = CARD_BY_ID[id];
  const L = cardLines(d);
  const race = RACES[d.race];
  const textLen = [...L.fx, ...L.ally, ...L.turn, ...L.first, ...L.last, ...L.chain, ...L.held].join(' ').length + (L.ally.length ? 12 : 0) + (L.turn.length ? 14 : 0) + ['first', 'last', 'chain', 'held'].filter((k) => L[k].length).length * 12;
  const density = textLen > 78 ? 'dense2' : textLen > 58 ? 'dense' : '';
  const nameLen = d.name.length;
  const nameCls = nameLen > 17 ? 'n-xl' : nameLen > 12 ? 'n-l' : '';
  const [col, light] = d.type === 'event' ? EVENT_COL : d.type === 'curse' ? CURSE_COL : d.race === 'neutral' ? NEUTRAL_COL : [race.color, race.light];
  const el = h('div', {
    class: `card r-${d.rarity} race-${d.race} t-${d.type} ${opts.gold ? 'golden' : ''} ${opts.cls || ''}`,
    'data-uid': opts.uid || null, 'data-id': id,
    style: { '--race': col, '--race-l': light, '--rar': RARITIES[d.rarity].color, ...(opts.style || {}) },
    onclick: opts.onclick || null,
  },
  cardArt(id, opts.lazyArt),
  d.type === 'curse' || opts.textMode ? null : artSign(d),
  h('div', { class: `card-name ${nameCls}` }, h('span', {}, d.name)),
  h('div', { class: 'rar-gem', title: RARITIES[d.rarity].name }),
  d.type === 'event' || opts.textMode
    ? h('div', { class: `card-text ${density}` },
      L.fx.map((t) => h('div', { class: 'fx', title: termHint(t), html: fmtFx(t) })),
      L.turn.length ? h('div', { class: 'turn', title: GLOSSARY['Место'], html: '<b>⏳ Каждый раунд: </b>' + fmtFx(L.turn.join(', ')) }) : null,
      ORDER_ROWS.map(([k, ico, , name]) => (L[k].length ? h('div', { class: 'ally ord', title: GLOSSARY[name], html: `<b>${ico} ${name}: </b>` + fmtFx(L[k].join(', ')) }) : null)),
      L.ally.length ? h('div', { class: 'ally', title: GLOSSARY['Союз'], html: '<b>🤝 Союз: </b>' + fmtFx(L.ally.join(', ')) }) : null,
      !L.fx.length && !L.ally.length && !L.turn.length && d.flavor ? h('div', { class: 'flavor' }, d.flavor) : null)
    : iconText(d, opts),
  h('div', { class: 'card-type', title: d.race !== 'neutral' ? race.name : TYPES[d.type] },
    h('span', { class: 'ct-ico', html: d.type === 'place' ? '🏠' : raceGlyph(d.race, race.icon) }), ' ',
    h('span', { class: 'ct-name' }, d.type === 'place' ? 'Место' : d.race !== 'neutral' && d.type !== 'event' && d.type !== 'curse' ? race.name : TYPES[d.type])),
  d.type !== 'event' && d.type !== 'curse' ? h('div', { class: 'race-badge', title: race.name }, hasArt('races', d.race) ? h('b', { class: 'gmask rb-img', style: { '--m': `url('${artUrl('races', d.race)}')` } }) : h('span', {}, race.icon)) : null,
  // price is not printed on the card: it is shown only on the shop's «Купить · N» button (and in the zoom details)
  atkBadge(d, opts),
  d.vp ? h('div', { class: `vp ${d.vp < 0 ? 'neg' : ''}`, title: d.vp < 0 ? 'Минус звезда в конце игры' : `Звёзды в конце игры: ${d.vp}` }, h('span', {}, d.vp > 0 ? String(d.vp) : '−1')) : null,
  opts.gold ? h('div', { class: 'gold-tag', title: 'Золотая карта: все числа ×2' }, '⭐×2') : null,
  opts.bonus ? h('div', { class: 'grow-tag', title: `Карта выросла: +${opts.bonus} 💥` }, `📈+${opts.bonus}`) : null,
  ...(opts.badges || []),
  );
  setCardSkin(el, opts.skin);
  return el;
}

// Bottom-left corner (like an attack value): how hard the card hits an enemy, if it attacks at all.
const ATK_TO = { choose: 'выбранному врагу', all: 'каждому врагу', others: 'каждому врагу', neighbors: 'соседям', strongest: 'самому здоровому', weakest: 'самому слабому' };
export function attackOf(d, mult = 1, bonus = 0) {
  const hits = [...d.fx, ...d.turn].filter((e) => ['dmg', 'dmgPerRace', 'dmgPerCard'].includes(e.op) && e.to !== 'self');
  if (!hits.length) return null;
  const main = hits.reduce((a, b) => ((b.n || 0) > (a.n || 0) ? b : a));
  return { n: (main.n || 0) * mult + bonus, per: main.op !== 'dmg', to: main.to };
}
function atkBadge(d, opts) {
  if (['basic', 'event', 'curse'].includes(d.type) && d.id !== 'wand') return null;
  const a = attackOf(d, opts.gold ? 2 : 1, opts.bonus || 0);
  if (!a) return null;
  return h('div', { class: `atk ${a.per ? 'per' : ''}`, title: `Урон ${ATK_TO[a.to] || ''}${a.per ? ' (за каждую карту)' : ''}` }, h('span', {}, a.per ? `${a.n}×` : String(a.n)));
}

// Card text with emphasised numbers: "3 💥" -> <span class="n">3</span> 💥 (text comes from shared/text.js).
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function fmtFx(t) {
  return esc(t).replace(/([+−-]?\d+)/g, '<span class="n">$1</span>');
}

function termHint(t) {
  for (const k of ['Щит', 'Сглаз', 'Порч', 'уничтожить']) {
    if (t.includes(k)) {
      if (k === 'Порч') return GLOSSARY['Порча'];
      if (k === 'уничтожить') return 'Уничтоженная карта навсегда уходит из твоей колоды — так колода становится сильнее.';
      return GLOSSARY[k];
    }
  }
  return null;
}

// Keyword boxes explaining the terms used on a card.
export function keywordBoxes(id) {
  const d = CARD_BY_ID[id];
  const L = cardLines(d);
  const text = Object.values(L).flat().join(' ') + ' ' + (d.flavor || '');
  const keys = [];
  if (L.ally.length) keys.push('Союз');
  for (const [k, , , name] of ORDER_ROWS) if (L[k].length) keys.push(name);
  if ([...d.fx].some((e) => e.revenge)) keys.push('Месть');
  if (d.type === 'place' || L.turn.length) keys.push('Место');
  for (const k of ['Щит', 'Сглаз', 'Порч', 'Запас', 'Нокаут', 'Гниль', 'Шипы', 'Оберег', 'Призыв', 'Добыча', 'Добивание']) if (text.includes(k)) keys.push(k === 'Порч' ? 'Порча' : k);
  for (const e of [...d.fx, ...d.ally, ...d.turn, ...ORDER_ROWS.flatMap(([k]) => d[k] || [])]) {
    if (e.op === 'draw' || e.op === 'drawAll') keys.push('Добор');
    if (e.op === 'summon' && CARD_BY_ID[e.id]) keys.push('tok:' + e.id);
  }
  const boxes = [...new Set(keys)].map((k) => {
    if (k.startsWith('tok:')) { const t = CARD_BY_ID[k.slice(4)]; return h('div', { class: 'kw-box' }, h('b', {}, `${EMOJI[t.id] || ''} ${t.name}`), h('span', {}, cardLines(t).fx.join(', ') + '. Исчезает после раунда.')); }
    return h('div', { class: 'kw-box' }, h('b', {}, k), h('span', {}, GLOSSARY[k]));
  });
  // the card itself shows pictograms; here is the same in words
  const said = [...L.fx, ...L.turn.map((t) => '⏳ Каждый раунд: ' + t), ...L.ally.map((t) => '🤝 Союз: ' + t)];
  if (said.length && d.type !== 'event') boxes.unshift(h('div', { class: 'kw-box what' }, h('b', {}, 'Что делает'), said.map((t) => h('span', { class: 'kw-line' }, t))));
  if (text.includes('уничтож')) boxes.push(h('div', { class: 'kw-box' }, h('b', {}, 'Уничтожить'), h('span', {}, 'Карта навсегда уходит из колоды. Избавляйся от «Пустышек» и «Порчи» — колода станет сильнее!')));
  if (d.vp > 0) boxes.push(h('div', { class: 'kw-box' }, h('b', {}, `⭐ ${d.vp}`), h('span', {}, 'Столько звёзд карта принесёт в конце игры. Побеждает тот, у кого больше звёзд.')));
  return boxes;
}

// The zoomed card: the card exactly as on the table (same icons, same look) and a sheet that explains every
// icon in words — each line starts with the very chip that is printed on the card.
export function zoomCardModal(id, opts = {}) {
  const d = CARD_BY_ID[id];
  const race = RACES[d.race];
  const a = attackOf(d, opts.gold ? 2 : 1, opts.bonus || 0);
  const bonus = opts.bonus || 0, mult = opts.gold ? 2 : 1;
  const stat = (icoHTML, val, label, cls = '') => h('div', { class: `zs ${cls}` }, h('i', { html: icoHTML }), h('b', {}, val), h('small', {}, label));
  const line = (e, duringResolution = false) => h('div', { class: 'zw' }, h('span', { class: 'zw-ic', html: fxIconHTML(e, d.race, bonus, mult) }), h('span', { class: 'zw-t' }, fxText(e, d.race, duringResolution)));
  const group = (gk, name, list) => (list.length ? h('div', { class: 'zw-group' }, h('div', { class: 'zw-head' }, h('span', { class: 'zg', html: glyph(gk) }), name), list.map((e) => line(e, gk === 'last'))) : null);
  const rows = [
    ...d.fx.map((e) => line(e)),
    group('turn', 'Каждый раунд', d.turn),
    ...ORDER_ROWS.map(([k, , gk, name]) => group(gk, name, d[k] || [])),
    group('ally', 'Союз', d.ally),
  ].filter(Boolean);
  const kws = keywordBoxes(id).filter((b) => !b.classList.contains('what') && !b.firstChild.textContent.startsWith('⭐'));
  const sheet = h('div', { class: 'zoom-sheet' },
    h('div', { class: 'zh' }, h('b', { class: 'zh-name' }, d.name),
      h('div', { class: 'zh-tags' },
        h('span', { class: 'zt race', style: { '--race': race.color } }, d.race === 'neutral' ? TYPES[d.type] : race.name),
        d.race !== 'neutral' ? h('span', { class: 'zt' }, TYPES[d.type]) : null,
        h('span', { class: `zt rar r-${d.rarity}` }, RARITIES[d.rarity].name),
        d.night > 1 ? h('span', { class: 'zt night' }, `с ${d.night}-й ночи`) : null,
        d.token ? h('span', { class: 'zt' }, 'Призванная') : null)),
    h('div', { class: 'zstats' },
      !['basic', 'event', 'curse'].includes(d.type) ? stat(glyph('coins'), String(opts.cost ?? d.cost), 'цена', 'zs-cost') : null,
      a ? stat(glyph('dmg'), a.per ? `${a.n}×` : String(a.n), 'урон', 'zs-atk') : null,
      stat('★', String(d.vp), 'звёзд', d.vp < 0 ? 'zs-neg' : '')),
    rows.length ? h('div', { class: 'zwhat' }, rows) : null,
    h('div', { class: 'kw-list' }, kws),
    d.flavor ? h('p', { class: 'zflavor' }, d.flavor) : null);
  return modal(h('div', { class: 'zoom' }, h('div', { class: 'zoom-row' },
    cardEl(id, { cls: 'big', skin: opts.skin, gold: opts.gold, bonus: opts.bonus, cost: opts.cost }), sheet)), { cls: 'zoom-modal' });
}

export function cardTooltipHTML(id) {
  const d = CARD_BY_ID[id];
  return `${d.name}`;
}

// ---------- icon text: big numbers + pictograms instead of sentences ----------
const TGT = { choose: '🎯', all: '👥', others: '👥', strongest: '🔝', weakest: '🔻', neighbors: '↔️', self: '🙂' };
const TGT_NAME = { choose: 'выбранному врагу', all: 'всем врагам', others: 'всем врагам', strongest: 'самому здоровому врагу', weakest: 'самому слабому', neighbors: 'соседям', self: 'себе' };
const TW = { choose: 'врагу', all: 'всем', others: 'всем', neighbors: 'соседям', strongest: 'сильнейшему', weakest: 'слабейшему', self: 'себе' };
// Plate and medal layouts share the same glyphs and can present different labels.
// The chosen icon style (body class is-plate / is-glyph / is-medal / is-line) decides what is visible.
function chip(ico, n, to, cls = '', g = '', word = '') {
  const tgtE = to ? (TGT[to] || to) : '';
  const tgtG = to && TARGET_GLYPH[to] ? glyph(TARGET_GLYPH[to]) : '';
  const mark = g && g !== 'per' ? glyph(g) || ico : ico;
  return `<span class="ic ${cls}${g ? ' op-' + g : ''}"><i>${mark}</i>${g ? `<span class="gl">${glyph(g)}</span>` : ''}${n != null ? `<b>${n}</b>` : ''}`
    + `${tgtE ? `<u>${tgtG || tgtE}</u>` : ''}${tgtG ? `<span class="tg">${tgtG}</span>` : ''}${word ? `<em>${word}</em>` : ''}</span>`;
}
const pl = (n, a, b, c) => plural(Math.abs(parseInt(n, 10) || 0), a, b, c);
export function fxIconHTML(e, race, bonus = 0, mult = 1) {
  const n = (e.n || 0) * mult + (['dmg', 'dmgPerRace', 'dmgPerCard'].includes(e.op) && e.to !== 'self' ? bonus : 0);
  const rIco = raceGlyph(race, RACES[race]?.icon || '');
  const tw = (to) => TW[to] || '';
  switch (e.op) {
    case 'coins': return chip('🪙', '+' + n, null, 'gold', 'coins', pl(n, 'монета', 'монеты', 'монет'));
    case 'draw': return chip('🃏', '+' + n, null, 'blue', 'draw', pl(n, 'карта', 'карты', 'карт') + ' в след. раунде');
    case 'heal': return chip('❤️', '+' + n, e.to || null, 'green', 'heal', 'лечение');
    case 'shield': return chip('🛡️', n, null, 'steel', 'shield', 'щит');
    case 'dmg': {
      let h = chip('💥', n, e.to, e.to === 'self' ? 'self' : 'red', 'dmg', 'урон ' + tw(e.to));
      if (e.vamp) h += chip('💖', null, null, 'pink', 'vamp', 'лечит тебя');
      if (e.exec) h += chip('⚰️', '×2', null, 'kill', 'exec', 'если ≤10 ❤️');
      if (e.revenge) h += chip('😠', '+' + e.revenge, null, 'kill', 'revenge', 'если ранен');
      if (e.onKill) h += chip('☠️', null, null, 'kill', 'kill', 'нокаут →') + e.onKill.map((x) => fxIconHTML(x, race, 0, mult)).join('');
      return h;
    }
    case 'dmgPerRace': return chip('💥', n, e.to, 'red', 'dmg', 'урон ' + tw(e.to)) + chip(rIco, null, null, 'per', 'per', `за каждую карту расы`);
    case 'dmgPerCard': return chip('💥', n, e.to, 'red', 'dmg', 'урон ' + tw(e.to)) + chip('🃏', null, null, 'per', 'per', 'за каждую твою карту');
    case 'coinsPerRace': return chip('🪙', '+' + n, null, 'gold', 'coins', 'монет') + chip(rIco, null, null, 'per', 'per', 'за каждую карту расы');
    case 'destroy': return chip('🔥', null, null, 'orange', 'destroy', 'сжечь карту');
    case 'curse': return chip('🫧', null, e.to || 'choose', 'violet', 'curse', 'порча ' + tw(e.to || 'choose'));
    case 'hex': return chip('🔮', null, e.to || 'choose', 'violet', 'hex', 'сглаз ' + tw(e.to || 'choose'));
    case 'discount': return chip('🏷️', '−' + n, null, 'gold', 'discount', 'скидка');
    case 'stash': return chip('🌊', '+' + n, null, 'sea', 'stash', 'в запас');
    case 'gainWild': return chip('🌀', '+1', null, 'blue', 'wild', 'дикая магия');
    case 'power': return chip('💪', '+' + n, null, 'red', 'power', 'сила');
    case 'echo': return chip('🔁', null, null, 'violet', 'echo', 'повтор прошлой');
    case 'steal': return chip('💰', n, e.to || 'choose', 'gold', 'steal', 'украсть');
    case 'grow': return chip('📈', '+' + n, null, 'green', 'grow', 'растёт');
    case 'rot': return chip('🦠', n, e.to || 'choose', 'rot', 'rot', 'гниль ' + tw(e.to || 'choose'));
    case 'thorns': return chip('🌵', n, null, 'steel', 'thorns', 'шипы');
    case 'ward': return chip('🧿', n, null, 'blue', 'ward', 'оберег');
    case 'loot': return chip('🛒', '+' + n, null, 'gold', 'loot', 'из лавки');
    case 'summon': return chip(EMOJI[e.id] || '👻', '+1', null, 'violet', 'summon', CARD_BY_ID[e.id]?.name || 'призыв');
    default: return extraIconHTML(e, n, chip) || `<span class="ic">${e.op}</span>`;
  }
}
// hook for ops added later (filled in below the main switch)
let extraIconHTML = () => null;
export function setExtraIcons(fn) { extraIconHTML = fn; }
const ORDER_ROWS = [['first', '🌅', 'first', 'Зачин'], ['chain', '🔗', 'chain', 'Цепь'], ['last', '🌘', 'last', 'Развязка'], ['held', '⏳', 'held', 'Выдержка']];
function iconText(d, opts) {
  const bonus = opts.bonus || 0, mult = opts.gold ? 2 : 1;
  const row = (list, duringResolution = false) => list.map((e) => `<span class="fx-i" title="${esc(fxText(e, d.race, duringResolution))}">${fxIconHTML(e, d.race, bonus, mult)}</span>`).join('');
  const parts = [];
  if (d.fx.length) parts.push(h('div', { class: 'ic-row', html: row(d.fx) }));
  if (d.turn.length) parts.push(h('div', { class: 'ic-row turn', title: 'Место: срабатывает каждый раунд', html: `<span class="ic-lbl">${glyph('turn')}<em>Каждый раунд</em></span>` + row(d.turn) }));
  for (const [k, , gk, name] of ORDER_ROWS) if (d[k]?.length) parts.push(h('div', { class: `ic-row ord ord-${k}`, title: GLOSSARY[name], html: `<span class="ic-lbl"><span class="ord-symbol">${glyph(gk)}</span><em>${name}</em></span>` + row(d[k], k === 'last') }));
  if (d.ally.length) parts.push(h('div', { class: 'ic-row ally', title: GLOSSARY['Союз'], html: `<span class="ic-lbl">${glyph('ally')}<em>Союз</em></span>` + row(d.ally) }));
  if (!parts.length) parts.push(h('div', { class: 'flavor' }, d.flavor || '—'));
  const lines = cardLines(d);
  const chips = d.fx.length + d.ally.length + d.turn.length + ORDER_ROWS.reduce((n, [k]) => n + (d[k]?.length || 0), 0) + d.fx.filter((e) => e.onKill || e.vamp || e.exec || e.revenge).length;
  return h('div', { class: `card-text icons ${parts.length >= 3 || chips >= 4 ? 'ic-dense' : ''}`, title: [...lines.fx, ...lines.turn.map((t) => '⏳ ' + t), ...ORDER_ROWS.flatMap(([k, , , name]) => lines[k].map((t) => name + ': ' + t)), ...lines.ally.map((t) => '🤝 Союз: ' + t)].join('\n') }, parts);
}
