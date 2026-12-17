// Visual theme: the dark "black book" look (default) or the old cheerful one ("kids").
// The choice is read by js/theme-boot.js in <head> before anything renders (chars.js reads it on import),
// so switching needs a page reload.
import { gemIcon, ls } from './util.js';
import { glyph } from './glyphs.js';
import { chestSVG } from './art.js';
import { RACES } from '/shared/cards.js';

export const isKids = () => document.documentElement.dataset.theme === 'kids';

// Dark theme: race colours become old pigments (they tint card frames, chips and filters).
// Patched once at load, before anything is drawn; the kids theme keeps the bright ones.
const DARK_RACE = { human: '#4a5a70', elf: '#46613c', orc: '#7e2a20', beast: '#80502c', dwarf: '#75602e', fey: '#634468', sea: '#2f5d66', bird: '#3e5674', dead: '#55535e', serpent: '#56622c', neutral: '#5e5850' };
if (!isKids()) for (const [k, c] of Object.entries(DARK_RACE)) if (RACES[k]) RACES[k].color = c;

export function setTheme(kids) {
  ls('zv_theme', kids ? 'kids' : null);
  location.reload();
}

// Reuse the game's signs wherever UI text uses their corresponding symbols.
const UI_SIGNS = new Map([
  ['coins', 'монеты', '🪙💰'], ['star', 'звезда', '⭐🌟★✨✴🌠'], ['crown', 'корона', '👑'],
  ['heal', 'здоровье', '❤'], ['shield', 'щит', '🛡'], ['dmg', 'урон', '💥'], ['dmg', 'бой', '⚔'],
  ['draw', 'карты', '🃏🎴'], ['ally', 'союз', '🤝'], ['turn', 'время', '⏳⏰'],
  ['first', 'зачин', '🌅'], ['last', 'луна', '🌑🌒🌘🌙'], ['chain', 'цепь', '🔗'],
  ['revenge', 'месть', '😠'], ['power', 'сила', '💪⚡'], ['grow', 'рост', '📈🌿'],
  ['destroy', 'огонь', '🔥'], ['ward', 'оберег', '🧿🪬'], ['thorns', 'шипы', '🌵'],
  ['rot', 'гниль', '🦠'], ['hex', 'сглаз', '👁🔮'], ['steal', 'кража', '🫳'],
  ['curse', 'порча', '🫧🕸'], ['stash', 'запас', '🌊'], ['wild', 'дикая магия', '🌀'],
  ['vamp', 'кровь', '💖🩸'], ['kill', 'нокаут', '💀☠🥊'], ['exec', 'добивание', '⚰'],
  ['echo', 'повтор', '🔁🔄'], ['summon', 'призыв', '👻'], ['discount', 'скидка', '🏷'],
  ['loot', 'лавка', '🛒🛍'], ['t_choose', 'цель', '🎯'], ['t_all', 'все игроки', '👥'],
  ['t_strongest', 'самый здоровый', '🔝'], ['t_weakest', 'самый слабый', '🔻'],
  ['t_neighbors', 'соседи', '↔'], ['t_self', 'себе', '🙂'], ['chest', 'подарок', '🎁'], ['gem', 'кристаллы', '💎'],
].flatMap(([key, label, symbols]) => [...symbols].map((symbol) => [symbol, { key, label }])));
const UI_TOKEN = new RegExp(`([${[...UI_SIGNS.keys()].join('')}]\\uFE0F?)`, 'u');
const VS16 = /\uFE0F/g;

function makeSign({ key, label }) {
  if (key === 'gem') return gemIcon();
  const icon = document.createElement('span');
  icon.className = `ui-icon ui-icon--${key}`;
  icon.setAttribute('role', 'img');
  icon.setAttribute('aria-label', label);
  if (key === 'chest') icon.innerHTML = chestSVG();
  else if (key !== 'star' && key !== 'crown') icon.innerHTML = glyph(key);
  return icon;
}

function paintText(node) {
  const data = node.data;
  if (!UI_TOKEN.test(data) && (isKids() || !data.includes('\uFE0F'))) return;
  if (!node.parentElement || node.parentElement.closest('script, style, svg, textarea, select, [contenteditable], [data-raw-text]')) return;
  const parts = data.split(UI_TOKEN);
  if (parts.length === 1) { node.data = data.replace(VS16, ''); return; }
  const fragment = document.createDocumentFragment();
  for (const [i, part] of parts.entries()) {
    if (!part) continue;
    fragment.append(i % 2 ? makeSign(UI_SIGNS.get(part.replace(VS16, ''))) : isKids() ? part : part.replace(VS16, ''));
  }
  node.replaceWith(fragment);
}

export function paintUiIcons(node) {
  if (node.nodeType === Node.TEXT_NODE) { paintText(node); return; }
  if (node.nodeType !== Node.ELEMENT_NODE || !node.firstChild) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text;) {
    const next = walker.nextNode();
    paintText(text);
    text = next;
  }
}

export function initMonoEmoji() {
  paintUiIcons(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') paintUiIcons(m.target);
      else for (const n of m.addedNodes) if (n.isConnected) paintUiIcons(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
