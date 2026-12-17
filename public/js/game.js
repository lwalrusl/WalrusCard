import { h, $, $$, toast, modal, confirmDialog } from './util.js';
import { proverb } from './lore.js';
import { grimArt } from './grim.js';
import { store, send } from './api.js';
import { cardEl, keywordBoxes, zoomCardModal } from './cardview.js';
import { raceGlyph } from './glyphs.js';
import { avatarHTML, casterHTML, cardArt, cardBackHTML, warmCardArt } from './art.js';
import { casterModelHTML } from './caster-model.js';
import { CARD_BY_ID, RACES, CARDS } from '/shared/cards.js';
import { cardLines, plural } from '/shared/text.js';
const CARDS_BY_NAME = Object.fromEntries(CARDS.map((c) => [c.name, c]));
import { sound, music } from './sound.js';
import { HERO_BY_ID } from '/shared/heroes.js';
import { updateTips, hideTip } from './tutorial.js';
import * as FX from './fx.js';
import { humanoid } from './chars.js';
import { openMenu } from './menu.js';
import { iconsShown, toggleIcons } from './looks.js';
import { touchCard, coarse } from './touchcards.js';

let lastFx = 0;
let warnedTurn = null;
let lastCoins = 0;
let prevRects = {};
let lastRoundBanner = null;
let clockSkew = 0;
let timerIv = null, timerKey = '';
let eventClose = null;
const pendingEvents = [];
const EMOTES = ['😏', '😮', '😠', '👍', '💀', '😢', '🤝', '🔥'];
const PHRASES = ['Доброй ночи.', 'Сильный ход.', 'Вот же нечистая…', 'Так тебе и надо.', 'Удачи у костра.', 'Благодарю.', 'Ну, держись.', 'Достойная игра.'];

const meId = () => 'u' + store.user.id;

function skinFor(player, cardId) { return player?.skins?.[cardId] || null; }

// ---------- derived helpers ----------
const SPECTATOR = { id: '__spectator__', hand: [], queue: [], shop: [], playedRaces: [], owned: {}, coins: 0, stash: 0, discount: 0, ready: true };
const coinOf = (d, op) => d.fx.filter((e) => e.op === op).reduce((s, e) => s + e.n, 0);
function analyze(g) {
  const me = g.players.find((p) => p.id === meId()) || SPECTATOR;
  const playing = g.phase === 'playing';
  const prep = playing && g.stage === 'prep';
  const myTurn = prep && me !== SPECTATOR && !me.ready && !g.pending; // may act in prep
  const myChoice = !!(g.pending && !g.pending.waiting);
  const hand = me.hand || [];
  const queue = me.queue || [];
  const race = (c) => CARD_BY_ID[c.id].race;
  const count = (list, r) => list.filter((c) => race(c) === r).length;
  // Союз hints: queued cards whose ally will trigger, hand cards that would trigger it
  const allyInfo = {};
  for (const c of hand) {
    const d = CARD_BY_ID[c.id];
    if (d.race === 'neutral') continue;
    const inQueue = count(queue, d.race) > 0;
    if (inQueue && (d.ally.length || queue.some((q) => race(q) === d.race && CARD_BY_ID[q.id].ally.length))) allyInfo[c.uid] = 'ready';
    else if (d.ally.length && count(hand, d.race) > 1) allyInfo[c.uid] = 'possible';
  }
  const queueAlly = {};
  for (const c of queue) { const d = CARD_BY_ID[c.id]; if (d.race !== 'neutral' && d.ally.length && count(queue, d.race) > 1) queueAlly[c.uid] = true; }
  // coins the queued cards will bring next round
  let planned = 0;
  for (const c of queue) {
    const d = CARD_BY_ID[c.id];
    planned += coinOf(d, 'coins');
    if (d.fx.some((e) => e.op === 'coinsPerRace')) planned += count(queue, d.race);
    if (queueAlly[c.uid]) planned += d.ally.filter((e) => e.op === 'coins').reduce((s, e) => s + e.n, 0) + (me.hero === 'friend' ? 2 : 0);
  }
  for (const c of me.perms || []) for (const e of CARD_BY_ID[c.id].turn) if (e.op === 'coins') planned += e.n;
  if (g.crown === me.id) planned += 1;
  const ownedRace = {};
  for (const [id, n] of Object.entries(me.owned || {})) { const d = CARD_BY_ID[id]; if (d.race !== 'neutral' && d.rarity !== 'starter') ownedRace[d.race] = (ownedRace[d.race] || 0) + n; }
  const wallet = (me.coins || 0) + (me.stash || 0);
  return { me, prep, myTurn, myChoice, allyInfo, queueAlly, planned, ownedRace, wallet };
}

function effCost(g, me, id) {
  const d = CARD_BY_ID[id];
  const hero = me.hero === 'merchant' && d.rarity === 'legendary' ? 2 : 0;
  return Math.max(d.cost > 0 ? 1 : 0, d.cost - hero - (me.discount || 0));
}
const nameOf = (g, pid) => g.players.find((p) => p.id === pid)?.name || '';

// ---------- main render ----------
// First person on the arena. The screen depends on what I am doing right now:
//   shop   — a merchant's cart rolls up with the cards
//   play   — I open my spell book and pick the spells for this round
//   circle — the book is put away: I see my opponents across the arena, cards and spells fly
let prevPileTop = null;
let busyPicking = false;
let screenCache = { key: null, node: null };
let enterAt = { screen: null, t: 0 };
let shopExit = null;
const ENTER_MS = { shop: 1500, play: 1400, circle: 1200 };
const pendingFly = new Map(); // uid -> { rect, id, t }: a picked spell flies from the left page to its place on the right
const seenShop = new Set();
function screenOf(g, A) {
  if (A.me === SPECTATOR || g.phase !== 'playing') return 'circle';
  if (g.stage === 'prep' && !A.me.ready) return A.me.step === 'play' ? 'play' : 'shop';
  return 'circle';
}
// Shop and book only need rebuilding when something on them changed (bots acting must not restart animations).
function screenKey(g, A) {
  const me = A.me;
  const orderKey = (A.screen === 'shop' || A.screen === 'play')
    ? [g.order, g.players.map(p => [p.id, p.avatar, p.name, p.hp, p.step, p.shield, p.score])] : null;
  if (A.screen === 'shop') return 'shop:' + JSON.stringify([g.round, g.night, me.shop, me.legend, me.coins, me.stash, me.discount, me.frozen, me.deckCount, me.discardCount, me.discardTop, me.score, me.hp, me.shield, g.marketDeckCount, me.owned, me.canGold, me.power, g.income, me.rot, me.ward, me.hexed, orderKey]);
  if (A.screen === 'circle') return 'circle:' + JSON.stringify([g.phase, g.stage, g.round, g.current, g.first, g.crown, g.pile, me.queue, me.nextCoins,
    g.players.map((p) => [p.id, p.name, p.avatar, p.cardBack, p.hp, p.shield, p.power, p.queueCount, p.playedRaces, p.ready, p.step, p.perms, p.hexed, p.stash, p.bumps, p.kills, p.hero, p.score, p.rot, p.thorns, p.ward])]);
  if (A.screen === 'play') return 'play:' + JSON.stringify([g.round, me.hand, me.queue, me.perms, me.hp, me.shield, me.deckCount, me.discardCount, me.score, me.rot, me.ward, me.discardTop, A.wallet, me.hexed, orderKey]);
  return null;
}
export function renderGame(app) {
  const g = store.game;
  if (!g) return;
  clockSkew = (g.now || Date.now()) - Date.now();
  const A = analyze(g);
  A.screen = screenOf(g, A);
  // the game root stays in the page: re-inserting elements would restart every CSS animation (jerks and blinking)
  let root = app.querySelector(':scope > .game.v3');
  const prevScreen = root?.dataset.screen;
  if (shopExit) {
    if (A.screen === 'play') return;
    shopExit.remove();
    shopExit = null;
  }
  if (prevScreen === 'shop' && A.screen === 'play') {
    const oldScreen = root.querySelector(':scope > .screen');
    shopExit = exitScreen(oldScreen, 'shop', (layer) => {
      if (shopExit !== layer) return;
      shopExit = null;
      if (root.isConnected) renderGame(app);
    });
    if (shopExit) { hideTip(); return; }
  }
  prevRects = {};
  for (const el of document.querySelectorAll('.game .card[data-uid]')) prevRects[el.dataset.uid] = el.getBoundingClientRect();
  const key = screenKey(g, A);
  let screen, fresh = true;
  if (key && screenCache.key === key && screenCache.node && prevScreen === A.screen) { screen = screenCache.node; fresh = false; }
  else {
    screen = A.screen === 'shop' ? shopScreen(g, A) : A.screen === 'play' ? playScreen(g, A) : circleScreen(g, A);
    if (A.screen === 'shop' && prevScreen === 'shop') {
      const currentShop = root.querySelector(':scope > .shop-screen');
      if (currentShop) screen = patchShop(currentShop, screen);
    }
    screenCache = { key, node: screen };
  }
  if (prevScreen !== A.screen) {
    const oldScreen = root?.querySelector(':scope > .screen');
    if (prevScreen && oldScreen && oldScreen !== screen) exitScreen(oldScreen, prevScreen);
    enterAt = { screen: A.screen, t: Date.now() };
    if (A.screen === 'shop') seenShop.clear();
    if (prevScreen === 'shop') merchantLine = '';
  }
  if (!root) { root = h('div', {}, atmosphere()); app.replaceChildren(root); }
  const keep = ['punch', 'cheer', 'quake', 'slowmo'].filter((c) => root.classList.contains(c)).join(' ');
  root.className = `game v3 screen-${A.screen} stage-${g.stage} ${A.myTurn ? 'my-turn' : ''} ${g.final ? 'final' : ''} ${g.round >= 3 ? 'r-late' : ''} ${keep}`;
  root.style.setProperty('--rage', Math.min(4, (g.rage || 0)));
  root.dataset.screen = A.screen;
  const tk = topKey(g, A);
  if (root._topKey !== tk) {
    const nt = topBar(g, A);
    const ot = root.querySelector(':scope > .g-top');
    if (ot) ot.replaceWith(nt); else root.prepend(nt);
    root._topKey = tk;
  }
  const cur = root.querySelector(':scope > .screen');
  const bookScroll = fresh && cur && prevScreen === 'play' && A.screen === 'play'
    ? [...cur.querySelectorAll('.book-hand, .book-chosen')].map((page) => [page.scrollLeft, page.scrollTop]) : null;
  if (cur !== screen) { cur?.remove(); root.append(screen); }
  if (A.screen === 'shop') warmCardArt(A.me.hand);
  if (fresh) {
    // keep the entrance animation going smoothly even if the screen is rebuilt in the middle of it
    const el = Date.now() - enterAt.t;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (enterAt.screen === A.screen && el < ENTER_MS[A.screen] && !reducedMotion && g.stage !== 'resolve') {
      screen.classList.add('entering');
      screen.style.setProperty('--ed', -el + 'ms');
      setTimeout(() => screen.classList.remove('entering'), ENTER_MS[A.screen] - el);
    }
    bindZoom(screen);
    // new cards in the cart (after a refresh) flip in; the ones that came with the cart don't
    const entering = screen.classList.contains('entering');
    let k = 0;
    for (const c of screen.querySelectorAll('.shop-card[data-uid]')) {
      if (!seenShop.has(c.dataset.uid) && !entering && !reducedMotion && seenShop.size) { c.classList.add('flip-in'); c.style.animationDelay = (k++ * 70) + 'ms'; if (k < 4) sound.play('flip'); }
      seenShop.add(c.dataset.uid);
    }
    fitBoxes(screen);
    bookScroll?.forEach(([left, top], i) => { fitted[i].scrollLeft = left; fitted[i].scrollTop = top; });
    landSpells(screen);
    dealNew(screen, g);
  }
  animatePile(root, g);
  processFx(g, root);
  const cv = root.querySelector('.coin-val');
  if (fresh && cv && cv.dataset.from !== cv.dataset.to) countUp(cv, +cv.dataset.from, +cv.dataset.to);
  startTimer(g, A);
  if (g.phase === 'ended') { hideTip(); showResults(g); }
  else {
    closeResultDeck?.();
    if (A.screen === 'circle') hideTip();
    else if (A.me !== SPECTATOR) setTimeout(() => {
      if (root.dataset.screen === A.screen && store.game === g) updateTips(g, A);
    }, 350);
  }
}
// Light and air over the arena: slow sun rays, drifting dust, a warm haze near the sand.
function atmosphere() {
  const motes = Array.from({ length: 14 }, (_, i) => h('i', { style: {
    left: ((i * 61) % 100) + '%', '--d': 9 + ((i * 7) % 9) + 's', '--delay': -((i * 13) % 17) + 's', '--s': 2 + (i % 4) + 'px', '--sx': ((i % 5) - 2) * 30 + 'px' } }));
  return h('div', { class: 'atmo', 'aria-hidden': 'true' }, h('div', { class: 'atmo-arena', html: arenaLifeSVG() }), h('div', { class: 'atmo-rays' }), h('div', { class: 'atmo-haze' }), h('div', { class: 'atmo-motes' }, motes));
}
// Living parts of the arena drawn over img/arena.svg in the same coordinates (1600×1000, anchored like the
// background: centred, bottom, cover): fans jumping in the stands.
function arenaLifeSVG() {
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const W = 1600;
  const arcY = (x, base, depth) => { const t = (x - W / 2) / (W / 2); return base + depth * t * t; };
  const shirts = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#eab308', '#84cc16'];
  const skins = ['#fde0c2', '#f1c27d', '#c68642', '#8d5524', '#ffd9b3', '#a7f3d0', '#bfdbfe'];
  if (document.documentElement.dataset.theme !== 'kids') return nightLifeSVG(rnd);
  let fans = '';
  for (let i = 0; i < 46; i++) {
    const row = Math.floor(rnd() * 4);
    const x = 30 + rnd() * (W - 60);
    const y = arcY(x, 190 + row * 42, 140 - row * 8) - 2;
    if (y > 370) continue; // the front rows hide behind the arena wall
    const r = 9 + row * 0.8;
    const c = shirts[Math.floor(rnd() * shirts.length)], sk = skins[Math.floor(rnd() * skins.length)];
    const arm = rnd() < 0.5;
    const flag = !arm && rnd() < 0.35 ? shirts[Math.floor(rnd() * shirts.length)] : null;
    fans += `<g class="fan" style="--fd:${(0.5 + rnd() * 0.6).toFixed(2)}s;--fdl:-${(rnd() * 2).toFixed(2)}s;--fj:${(3 + rnd() * 5).toFixed(1)}px">`
      + `<rect x="${(x - r * 0.9).toFixed(1)}" y="${(y + r * 0.6).toFixed(1)}" width="${(r * 1.8).toFixed(1)}" height="${(r * 1.6).toFixed(1)}" rx="${(r * 0.6).toFixed(1)}" fill="${c}"/>`
      + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${sk}"/>`
      + `<circle cx="${(x - r * 0.35).toFixed(1)}" cy="${(y - r * 0.1).toFixed(1)}" r="${(r * 0.12).toFixed(1)}" fill="#2b1a0e"/><circle cx="${(x + r * 0.35).toFixed(1)}" cy="${(y - r * 0.1).toFixed(1)}" r="${(r * 0.12).toFixed(1)}" fill="#2b1a0e"/>`
      + (arm ? `<path class="fan-arm" d="M${(x + r * 0.8).toFixed(1)} ${(y + r).toFixed(1)} l${(r * 0.5).toFixed(1)} -${(r * 1.6).toFixed(1)}" stroke="${sk}" stroke-width="${(r * 0.5).toFixed(1)}" stroke-linecap="round"/>` : '')
      + (flag ? `<path class="fan-arm" d="M${(x - r * 0.9).toFixed(1)} ${(y + r).toFixed(1)} l-${(r * 0.3).toFixed(1)} -${(r * 2.4).toFixed(1)}" stroke="#5b3a1c" stroke-width="2"/><path class="fan-flag" d="M${(x - r * 1.2).toFixed(1)} ${(y - r * 1.4).toFixed(1)} l-${(r * 1.6).toFixed(1)} ${(r * 0.4).toFixed(1)} l${(r * 1.5).toFixed(1)} ${(r * 0.5).toFixed(1)}z" fill="${flag}"/>` : '')
      + '</g>';
  }
  return `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
    <g class="fans">${fans}</g></svg>`;
}
// Dark theme: eyes blinking in the spruce forest.
function nightLifeSVG(rnd) {
  const W = 1600;
  let eyes = '';
  for (let i = 0; i < 16; i++) {
    let x = 40 + rnd() * (W - 80);
    if (x > 600 && x < 1000) x += x < 800 ? -260 : 260; // nobody watches from the middle of the clearing
    const y = 330 + rnd() * 120 + 40 * ((x - W / 2) / (W / 2)) ** 2;
    const r = 2 + rnd() * 1.6, gap = r * 3.2;
    const col = rnd() < 0.7 ? '#e0a040' : '#c2402f';
    eyes += `<g class="eye" style="--ed:${(3 + rnd() * 6).toFixed(1)}s;--edl:-${(rnd() * 9).toFixed(1)}s">`
      + `<circle cx="${(x - gap / 2).toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}"/><circle cx="${(x + gap / 2).toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}"/></g>`;
  }
  return `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
    <g class="eyes">${eyes}</g></svg>`;
}
function topKey(g, A) {
  return JSON.stringify([A.screen, g.phase, g.stage, g.round, g.rage, g.final, g.night, g.first, g.current, g.marketDeckCount, g.bumpsLeft, store.room?.watchers, store.room?.code, A.me.id, A.me.step,
    g.players.map((p) => [p.id, p.avatar, p.hp, p.shield, p.power, p.score, p.step, p.ready, p.name])]);
}
const zoomBound = new WeakSet();
function bindZoom(node) {
  // right click / long press on any card = zoom to read it
  node.querySelectorAll('.card[data-id]').forEach((el) => {
    if (zoomBound.has(el)) return;
    zoomBound.add(el);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); zoomCard(el.dataset.id); });
    let t = null;
    if (el.dataset.touch) return; // touch-controlled cards: tap already shows details
    el.addEventListener('touchstart', () => { t = setTimeout(() => { t = 'done'; zoomCard(el.dataset.id); }, 550); }, { passive: true });
    el.addEventListener('touchend', (e) => { if (t === 'done') e.preventDefault(); else clearTimeout(t); t = null; });
    el.addEventListener('touchmove', () => { clearTimeout(t); t = null; }, { passive: true });
  });
}
// The old screen leaves with its own little scene: the cart rolls away, the book closes and drops.
function exitScreen(node, which, onDone) {
  if (!node || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const r = node.getBoundingClientRect();
  const duration = which === 'shop' ? 320 : 1100;
  const layer = h('div', { class: `screen-exit exit-${which}`, inert: true,
    style: { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', '--exit-duration': duration + 'ms' } });
  node.classList.remove('entering');
  layer.append(node);
  document.body.append(layer);
  if (which === 'shop') sound.play('whoosh');
  setTimeout(() => { layer.remove(); onDone?.(layer); }, duration);
  return layer;
}
// A shortened hint opens up when tapped.
document.addEventListener('click', (e) => { const hl = e.target.closest?.('.game .screen > .hint-line'); if (hl) hl.classList.toggle('open'); });
// Animation classes must not replay when the mouse leaves a card (that looked like the card vanished and spun).
document.addEventListener('animationend', (e) => {
  const t = e.target;
  if (t.classList && ['flipIn', 'dealIn', 'popIn', 'spellIn'].includes(e.animationName)) { t.classList.remove('flip-in', 'deal-in', 'pop-in', 'spell-in'); t.style.animationDelay = ''; }
});

const STEPS = [['shop', '🛒', 'Лавка'], ['play', '🎴', 'Карты'], ['resolve', '⚔️', 'Розыгрыш']];
function phaseSteps(g, A) {
  const cur = g.phase !== 'playing' ? null : g.stage === 'resolve' ? 'resolve' : A.me === SPECTATOR ? null : A.me.step === 'shop' ? 'shop' : 'play';
  const idx = STEPS.findIndex((s) => s[0] === cur);
  return h('div', { class: 'phase-steps', title: 'Раунд: лавка → подготовка карт → розыгрыш. Все готовятся одновременно.' },
    STEPS.map(([id, ico, name], i) => h('div', { class: `ps ${i === idx ? 'on' : ''} ${idx > i ? 'done' : ''}`, title: name, 'aria-label': name, 'aria-current': i === idx ? 'step' : null },
      h('span', { class: 'ps-ico' }, idx > i ? '✓' : ico), h('span', { class: 'ps-name' }, name))));
}

const STEP_ICON = { shop: '🛒', play: '🎴', ready: '✅' };
const STEP_TEXT = { shop: 'в лавке', play: 'готовит карты', ready: 'готов' };
function playersStrip(g, A) {
  // The server already rotates order so the first caster is at the head of the array.
  return h('div', { class: 'p-strip', role: 'list', 'aria-label': 'Порядок игроков в этом раунде' }, (g.order || []).map((pid, idx) => {
    const p = g.players.find((x) => x.id === pid);
    if (!p) return null;
    const st = g.phase !== 'playing' ? '' : g.stage === 'prep' ? STEP_ICON[p.step] || '' : g.current === p.id ? '⚔️' : '';
    return h('div', { class: `ps-mini ${p.id === A.me.id ? 'me' : ''} ${g.current === p.id ? 'current' : ''}`, 'data-mini': p.id, role: 'listitem',
      title: `${idx + 1}. ${p.id === A.me.id ? 'Ты' : p.name}: ❤️ ${p.hp}${p.shield ? ' 🛡️' + p.shield : ''} · ⭐ ${p.score}${g.stage === 'prep' && STEP_TEXT[p.step] ? ' · ' + STEP_TEXT[p.step] : ''}` },
    h('div', { class: 'av-wrap', html: avatarHTML(p.avatar, 30) }),
    st ? h('i', { class: 'm-step' }, st) : null,
    h('b', { class: `m-hp ${p.hp <= 6 ? 'low' : ''}` }, p.hp));
  }));
}
function prepOrder(g, A) { return h('div', { class: 'book-context prep-order' }, playersStrip(g, A)); }

// Everything secondary (sound, music, effects, log, rules, exit, room info) lives behind one "Меню" button.
// The menu is a modal outside the game root: arena re-renders never swallow its clicks.
function gameMenu(g, A) {
  sound.play('click');
  const room = store.room;
  openMenu({
    title: 'Меню',
    info: [
      ['Комната', room?.code || '—', 'Код комнаты'],
      ['Первый в раунде', g.first === A.me.id ? 'ты' : nameOf(g, g.first), 'Карты раунда начинают разыгрываться с этого игрока'],
      ['Колода лавки', String(g.marketDeckCount), 'При пустой колоде обновление лавки сразу начинает новую ночь'],
      ['Шрамов осталось', String(Math.max(0, g.bumpsLeft)), 'Когда кончатся — конец игры'],
      g.night > 1 ? ['Ночь', String(g.night), 'Сколько раз торговец уже привозил новый товар'] : null,
      room?.watchers ? ['Зрители', String(room.watchers)] : null,
    ].filter(Boolean),
    items: [
      { ico: '📜', text: 'Журнал и эмоции', onclick: () => logModal(g) },
      { ico: '❔', text: 'Правила', onclick: () => import('./rules.js').then((m) => m.rulesModal()) },
      { ico: '🚪', text: 'Выйти из игры', danger: true, onclick: async () => {
        if (g.phase === 'playing' && !(await confirmDialog('Выйти из игры? Твоё место займёт бот.', 'Выйти', 'Остаться'))) return;
        leaveToMenu();
      } },
    ],
  });
}
// Top-bar switch: show / hide the ability icons on cards (the picture then fills the card; hover still shows them)
function iconsBtn() {
  const b = h('button', { class: `btn menu-btn icons-btn ${iconsShown() ? 'on' : ''}`, 'aria-pressed': String(iconsShown()) },
    h('span', { class: 'ib-ico' }, '◈'), h('span', { class: 'ib-cap' }, 'Значки'));
  const sync = () => {
    const on = iconsShown();
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Значки на картах показаны — нажми, чтобы скрыть (останутся только рисунки)' : 'Значки скрыты — нажми, чтобы показать. С мышкой они видны при наведении на карту';
  };
  b.onclick = () => { toggleIcons(); sync(); };
  sync();
  return b;
}
function shopRaces(g, A) {
  const races = g.races || [];
  modal(h('div', { class: 'shop-race-detail' },
    h('h3', {}, 'Расы этой партии'),
    h('p', {}, races.length ? 'Только эти расы встречаются в лавке.' : 'Список пока недоступен.'),
    races.map(r => h('div', { class: 'rm-chip', style: { '--race': RACES[r].color }, title: RACES[r].desc },
      h('i', { html: raceGlyph(r, RACES[r].icon) }), h('b', {}, RACES[r].name),
      A.ownedRace[r] ? h('small', {}, '×' + A.ownedRace[r]) : null))));
}
function topBar(g, A) {
  return h('div', { class: 'g-top match-top' },
    h('div', { class: 'chip round-chip', title: `Раунд ${g.round} из ${g.maxRounds || '?'}${(g.night || 1) > 1 ? ` · ночь ${g.night}` : ''}. На рассвете (последний раунд) игра кончается` },
      h('span', { class: 'rc-word' }, 'Раунд '), h('b', {}, g.round), g.maxRounds ? h('small', { class: 'rc-max' }, '/' + g.maxRounds) : null),
    g.phase === 'ended' ? h('div', { class: 'turn-banner' }, '🏁 Игра окончена') : phaseSteps(g, A),
    g.rage ? h('div', { class: 'chip rage-chip', title: `Гнев капища: все атаки бьют на +${g.rage} сильнее. Растёт каждые 3 раунда${g.final ? '. Финальный раунд: +2' : ''}` }, `${g.final ? '🏁 ' : ''}🔥 +${g.rage}`) : null,
    h('div', { class: 'timer', title: 'Время' }, h('div', { class: 'timer-fill' }, h('i', { class: 'fuse-spark' }))),
    h('div', { class: 'grow' }),
    iconsBtn(),
    h('button', { type: 'button', class: 'btn menu-btn shop-info-btn', 'aria-label': 'Расы этой партии',
      title: 'Расы этой партии', onclick: () => { const cur = store.game || g; shopRaces(cur, analyze(cur)); },
    }, shopSigil('info')),
    h('button', { class: 'btn menu-btn', title: 'Звук, музыка, правила, выход', 'aria-label': 'Меню', onclick: () => gameMenu(store.game || g, analyze(store.game || g)) },
      h('span', { class: 'burger' }, h('i'), h('i'), h('i')), h('span', { class: 'menu-cap' }, 'Меню')),
  );
}
// Remove every game overlay (called when leaving the game screen)
export function cleanupGame() {
  hideTip();
  clearInterval(timerIv); timerKey = '';
  shopExit = null;
  pendingEvents.length = 0;
  eventClose?.(true);
  eventClose = null;
  closeResultDeck?.();
  lastFx = 0;
  document.querySelectorAll('.screen-exit, .results-wrap, .float, .big-banner, .fly-card, .fly-play, .caster-flight, .emote-bubble, .phrase-bubble, #fx-layer').forEach((x) => x.remove());
  document.querySelectorAll('.modal-wrap.picker').forEach((x) => x.remove());
  FX.ambient(false);
  FX.aimOff();
  document.querySelectorAll('.hurt-vignette').forEach((x) => x.remove());
  resultsShownFor = null;
  prevPileTop = null;
  fitBoxes();
  pendingFly.clear();
  screenCache = { key: null, node: null };
  document.querySelector('.game.v3')?.remove();
}

function leaveToMenu() {
  cleanupGame();
  send('room:leave');
  store.room = null; store.game = null;
  window.dispatchEvent(new Event('zv:home'));
}

const lastPct = {};
const SHIELD_HINT = 'Щит: поглощает урон до конца следующего раунда';
function hpBar(p) {
  const pct = Math.max(0, Math.min(100, (p.hp / (p.maxHp || 25)) * 100));
  const cls = p.hp <= 6 ? 'low' : p.hp <= 12 ? 'mid' : '';
  // a pale "ghost" of the lost health stays for a moment and then drains away
  const was = lastPct[p.id];
  lastPct[p.id] = pct;
  const ghost = h('div', { class: 'hp-ghost', style: { width: (was != null && was > pct ? was : pct) + '%' } });
  if (was != null && was > pct) setTimeout(() => { ghost.classList.add('drain'); ghost.style.width = pct + '%'; }, 420);
  return h('div', { class: 'hp' },
    ghost,
    h('div', { class: `hp-fill ${cls}`, style: { width: pct + '%' } }),
    h('span', {}, `❤️ ${p.hp}`),
    p.shield ? h('div', { class: 'shield-badge', title: SHIELD_HINT }, `🛡️${p.shield}`) : null);
}

const lastHp = {};
function countUp(el, from, to) {
  const t0 = performance.now(), dur = 380;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = Math.round(from + (to - from) * k);
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function heartGem(p) {
  const changed = lastHp[p.id] != null && lastHp[p.id] !== p.hp;
  const cls = changed ? (p.hp < lastHp[p.id] ? 'hurt' : 'healed') : '';
  lastHp[p.id] = p.hp;
  return [
    h('div', { class: `hp-gem ${p.hp <= 6 ? 'low' : ''} ${cls}`, title: `Здоровье: ${p.hp}` }, h('span', {}, p.hp)),
  ];
}

function playerBadges(g, p) {
  const hero = HERO_BY_ID[p.hero];
  return h('div', { class: 'badges' },
    g.first === p.id ? h('span', { class: 'badge first', title: 'Первый в этом раунде: его карты разыгрываются первыми' }, '🚩') : null,
    hero ? h('span', { class: 'badge hero', title: `${hero.name}: ${hero.desc}` }, hero.icon) : null,
    g.crown === p.id ? h('span', { class: 'badge crown', title: 'Корона: +1 🪙 каждый раунд' }, '👑') : null,
    p.power ? h('span', { class: 'badge power', title: `Сила ${p.power}: все атаки сильнее на ${p.power}. Пропадает при нокауте` }, `💪${p.power}`) : null,
    p.hexed ? h('span', { class: 'badge', title: 'Под сглазом: сбросит карту в начале следующего раунда' }, '🔮') : null,
    p.rot ? h('span', { class: 'badge rot', title: `Гниль ${p.rot}: в начале раунда −${p.rot} ❤️ мимо щита, потом гниль слабеет` }, `🦠${p.rot}`) : null,
    p.thorns ? h('span', { class: 'badge', title: `Шипы ${p.thorns}: ударивший получит ${p.thorns} урона (до конца раунда)` }, `🌵${p.thorns}`) : null,
    p.ward ? h('span', { class: 'badge', title: `Оберег ${p.ward}: отведёт столько Порч, Сглазов или Гнилей` }, `🧿${p.ward}`) : null,
    p.stash ? h('span', { class: 'badge stash', title: `Запас (копилка): ${p.stash} 🪙. Не сгорает, тратится, когда не хватает монет` }, `🌊${p.stash}`) : null,
    p.bumps ? h('span', { class: 'badge', title: `Шрамы (−2 ⭐ каждый)` }, `🩸${p.bumps}`) : null,
    p.kills ? h('span', { class: 'badge', title: 'Нокауты' }, `🥊${p.kills}`) : null,
  );
}

function mePiles(me) {
  const hasDiscard = Boolean(CARD_BY_ID[me.discardTop]);
  const slot = (kind, label, title, action, art) => h('button', {
    type: 'button', class: 'pile ' + kind, title, onclick: action,
  }, h('span', { class: 'pile-thumb' + (art ? '' : ' empty'), 'aria-hidden': 'true' }, art || shopSigil('pile')), h('span', {}, label));
  return h('div', { class: 'me-piles' },
    slot('deck-pile', `Колода ${me.deckCount}`, 'Твоя колода — посмотреть карты', () => deckModal(me),
      me.deckCount ? h('div', { class: 'pile-deck-art', html: cardBackHTML(me.cardBack) }) : null),
    slot('discard-pile', `Сброс ${me.discardCount}`, 'Сброс: сюда попадают купленные карты', () => discardModal(me),
      hasDiscard ? cardArt(me.discardTop, true) : null));
}

// ---------- 2. PLAY (my hand and my field) ----------
function needsOf(g, me, c) {
  const d = CARD_BY_ID[c.id];
  // the same lists the server checks (engine choiceNeeds): Зачин / Развязка / Цепь / Выдержка may aim too
  const all = [...d.fx, ...d.ally, ...d.first, ...d.last, ...d.chain, ...d.held, ...d.fx.flatMap((e) => e.onKill || [])];
  const foes = g.players.filter((p) => p.id !== me.id);
  const target = all.some((e) => e.to === 'choose') && foes.length > 1 ? foes : null;
  const nd = d.fx.filter((e) => e.op === 'destroy').length;
  const opts = nd ? [...(me.hand || []).filter((x) => x.uid !== c.uid).map((x) => ({ ...x, from: 'hand' })), ...(me.discardList || []).map((x) => ({ ...x, from: 'discard' }))] : [];
  return { target, allyOnly: !!target && !d.fx.some((e) => e.to === 'choose'), destroy: nd && opts.length ? { n: Math.min(nd, opts.length), options: opts } : null };
}

function pickerModal(content) {
  let closeFn;
  const p = new Promise((res) => {
    closeFn = modal(content(res, () => closeFn(true)), { cls: 'picker-modal', onClose: () => res(undefined) });
  });
  document.querySelector('#modal-root .modal-wrap:last-child')?.classList.add('picker');
  return p.finally(() => closeFn(true));
}
function pickTarget(g, me, c, need, progress) {
  const d = CARD_BY_ID[c.id];
  const verb = d.fx.some((e) => e.op === 'curse') ? 'Кого испортить?' : d.fx.some((e) => e.op === 'hex') && !d.fx.some((e) => e.op === 'dmg') ? 'Кого сглазить?' : 'Кого атакует заклинание?';
  return pickerModal((res) => h('div', { class: 'picker' },
    progress ? h('div', { class: 'pk-progress' }, progress) : null,
    h('h3', {}, '🎯 ', verb),
    need.allyOnly ? h('p', { class: 'muted' }, 'Цель нужна для особого условия карты (Союз, Зачин, Развязка…) — если оно сработает, ударит сюда.') : h('p', { class: 'muted' }, 'Удар случится во время розыгрыша. Выбранную карту уже не вернуть в руку!'),
    h('div', { class: 'pk-row' },
      h('div', { class: 'pk-card' }, cardEl(c.id, { cls: 'pk-c', skin: skinFor(me, c.id), gold: c.g, bonus: c.b })),
      h('div', { class: 'pk-arrow' }, '➜'),
      h('div', { class: 'pk-targets' }, need.target.map((p) => h('button', { class: 'pk-target', onclick: () => { sound.play('click'); res(p.id); } },
        h('div', { class: 'av-wrap', html: avatarHTML(p.avatar, 64) }),
        h('b', {}, p.name, p.isBot ? ' 🤖' : ''),
        hpBar(p),
        h('small', {}, `⭐ ${p.score}${g.crown === p.id ? ' · 👑' : ''}`))))),
    h('button', { class: 'btn', onclick: () => res(undefined) }, '← Не играть эту карту')));
}
function pickDestroy(g, me, c, need, progress) {
  const chosen = new Set();
  const rank = (id) => ({ blot: 0, fizzle: 1, coin: 2 }[id] ?? 5);
  return pickerModal((res) => {
    const ok = h('button', { class: 'btn btn-primary' }, 'Готово');
    const upd = () => { ok.textContent = chosen.size ? `🔥 Уничтожить (${chosen.size})` : 'Ничего не уничтожать'; };
    ok.onclick = () => res([...chosen]);
    upd();
    return h('div', { class: 'picker destroy-modal' },
      progress ? h('div', { class: 'pk-progress' }, progress) : null,
      h('h3', {}, `🔥 «${CARD_BY_ID[c.id].name}»: выбери ${need.destroy.n > 1 ? `до ${need.destroy.n} карт` : 'карту'}, чтобы уничтожить`),
      h('p', { class: 'muted' }, 'Уничтоженная карта навсегда уходит из колоды. Лучше всего сжигать «Пустышки» и «Порчу».'),
      h('div', { class: 'cards-row wrap' }, [...need.destroy.options].sort((a, b) => rank(a.id) - rank(b.id)).map((o) => {
        const el = cardEl(o.id, { uid: o.uid, cls: `small ${rank(o.id) < 2 ? 'suggest' : ''}` });
        el.onclick = () => {
          if (chosen.has(o.uid)) chosen.delete(o.uid);
          else { if (chosen.size >= need.destroy.n) return; chosen.add(o.uid); sound.play('click'); }
          el.classList.toggle('picked', chosen.has(o.uid)); upd();
        };
        return h('div', { class: 'destroy-opt' }, el, h('small', {}, o.from === 'hand' ? 'из руки' : 'из сброса'));
      })),
      h('div', { class: 'row gap center pk-actions' }, ok, h('button', { class: 'btn', onclick: () => res(undefined) }, '← Не играть')));
  });
}
// Pick a card: make its choices right away, then it flies to my field. Returns false if cancelled.
async function playCard(g, me, c, el, progress, skip = new Set()) {
  const need = needsOf(g, me, c);
  const a = { type: 'play', uid: c.uid };
  if (need.target) {
    const t = await pickTarget(g, me, c, need, progress);
    if (!t) return false;
    a.target = t;
  }
  if (need.destroy) {
    need.destroy.options = need.destroy.options.filter((o) => !skip.has(o.uid));
    if (need.destroy.options.length) {
      const list = await pickDestroy(g, me, c, need, progress);
      if (!list) return false;
      a.destroy = list;
      list.forEach((u) => skip.add(u));
    }
  }
  sound.play('play');
  const live = el?.isConnected ? el : document.querySelector(`.book-hand .card[data-uid="${c.uid}"]`);
  if (live) {
    const rect = live.getBoundingClientRect();
    pendingFly.set(c.uid, { x: rect.left, y: rect.top, width: live.offsetWidth, id: c.id, t: Date.now() });
  }
  send('game:action', a);
  return true;
}
async function playAllFlow(g, me) {
  if (busyPicking) return;
  busyPicking = true;
  try {
    const skip = new Set();
    let k = 0;
    // Summoned tokens can join the hand: wait for the server and look at the hand again.
    for (let guard = 0; guard < 40; guard++) {
      const g2 = store.game;
      const cur = g2?.players.find((p) => p.id === me.id);
      if (!cur || cur.ready || g2.stage !== 'prep') break;
      const left = (cur.hand || []).filter((c) => !skip.has(c.uid) && castable(g2, cur, c)).sort((x, y) => pri(x) - pri(y));
      if (!left.length) break;
      const c = left[0];
      k++;
      const ok = await playCard(g2, cur, c, null, `Карта ${k} · осталось ${left.length}`, skip);
      if (!ok) break;
      skip.add(c.uid);
      await waitHandUpdate(c.uid);
    }
  } finally { busyPicking = false; }
}
// resolves when the server confirmed the picked card left the hand (or after a short timeout)
function waitHandUpdate(uid) {
  return new Promise((res) => {
    const t0 = Date.now();
    const tick = () => {
      const cur = store.game?.players.find((p) => p.id === meId());
      if (!cur || !(cur.hand || []).some((c) => c.uid === uid) || Date.now() - t0 > 1500) return setTimeout(res, 90);
      setTimeout(tick, 40);
    };
    tick();
  });
}
function pri(c) {
  const d = CARD_BY_ID[c.id];
  if (d.type === 'place') return 0;
  if (!d.fx.length) return 9;
  if (d.fx.some((e) => e.op === 'draw')) return 1;
  if (d.fx.some((e) => e.op === 'destroy')) return 8;
  return 3;
}

// My corner of the screen: portrait, health, purse, piles.
function prepHud(g, A) {
  const me = A.me;
  const stat = (icon, value, label, cls = '') => h('span', { class: 'shop-stat ' + cls, title: label },
    shopSigil(icon), h('b', {}, value));
  const from = lastCoins;
  lastCoins = A.wallet;
  const walletTitle = `Монеты: ${A.wallet}${me.stash ? ` · в копилке: ${me.stash}` : ''}${me.discount ? ` · скидка: ${me.discount}` : ''}`;
  return h('div', { class: 'hud prep-hud', 'data-pid': me.id },
    h('button', { type: 'button', class: 'portrait prep-avatar', title: 'Герой и эффекты',
      'aria-label': 'Герой и эффекты', onclick: () => casterDetails(me.id),
    }, h('span', { class: 'av-wrap', html: avatarHTML(me.avatar, 46) })),
    h('div', { class: 'shop-hud-main' },
      h('div', { class: 'shop-stats', 'aria-label': 'Здоровье, монеты и звёзды' },
        stat('heart', me.hp, 'Здоровье: ' + me.hp, me.hp <= 6 ? 'low' : 'health'),
        h('span', { class: 'shop-stat money', title: walletTitle },
          shopSigil('coin'), h('b', { class: 'coin-val', 'data-from': from, 'data-to': A.wallet }, A.wallet)),
        stat('star', me.score, 'Звёзды: ' + me.score, 'score'),
        me.shield ? stat('shield', me.shield, SHIELD_HINT, 'shop-shield') : null,
        me.rot ? stat('rot', me.rot, `Гниль: ${me.rot} урона в начале раунда`, 'prep-effect') : null,
        me.hexed ? stat('hex', '', 'Сглаз: сброс карты в начале следующего раунда', 'prep-effect') : null)),
    mePiles(me));
}

// ---------- 1. SHOP: the merchant's cart ----------
function cheapestBuy(g, me) {
  const costs = [...(me.shop || []), me.legend].filter(Boolean).map((c) => effCost(g, me, c.id));
  costs.push(effCost(g, me, 'wild'));
  return Math.min(...costs);
}
// The merchant who brings the cart: a little figure with a speech bubble.
const MERCHANT_SVG = grimArt(`<svg viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg" overflow="visible"><ellipse cx="50" cy="76" rx="24" ry="4" fill="#000" opacity=".3"/>${humanoid({ race: 'human', hat: 'hood', hatColor: '#3a2e26', hairBack: '#2a211a', outfit: '#4a3a2c', item: 'bag', mouth: 'grin', apron: false, beard: '#5a4a3a' })}</svg>`);
const SAY = {
  hello: ['Заговоры, кости, травы. Смотри.', 'Тише. Товар не любит шума.', 'Чего ищешь, колдун?', 'Ночью цены честнее.'],
  buy: ['Добрый выбор.', 'Береги. Оно кусается.', 'Ещё что-нибудь?', 'Сильная вещь. Не продешевил.', 'Серебро звенит — дело ладится.'],
  gold: ['Золотая. Редкая удача.', 'Такую не каждую ночь найдёшь.'],
  legend: ['Легенда. Назад не приму.', 'Это лучшее, что у меня есть.'],
  refresh: ['Есть и другое.', 'Вот, из-под полы.', 'Глянь сюда.'],
  poor: ['Серебра маловато…', 'Без монет не отдам.'],
  freeze: ['Отложу. Никому не скажу.', 'Придержу до следующей ночи.'],
};
let merchantLine = '';
const pickSay = (k) => SAY[k][Math.floor(Math.random() * SAY[k].length)];
function merchantSay(k) {
  merchantLine = pickSay(k);
  const b = document.querySelector('.merchant-bubble');
  if (b) { b.textContent = merchantLine; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
}
const WHEEL = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b3a1c" stroke="#2b1a0e" stroke-width="6"/><circle cx="50" cy="50" r="38" fill="none" stroke="#8a5a2b" stroke-width="5"/>'
  + [0, 45, 90, 135].map((a) => `<rect x="47" y="10" width="6" height="80" rx="3" fill="#8a5a2b" stroke="#2b1a0e" stroke-width="1.5" transform="rotate(${a} 50 50)"/>`).join('')
  + '<circle cx="50" cy="50" r="10" fill="#e9b949" stroke="#2b1a0e" stroke-width="3"/></svg>';
function patchShop(current, next) {
  current.querySelector('.stall').classList.toggle('frozen', next.querySelector('.stall').classList.contains('frozen'));
  for (const selector of ['.prep-order', '.scr-bottom']) {
    current.querySelector(selector).replaceWith(next.querySelector(selector));
  }
  for (const selector of ['.stall-goods', '.stall-special']) {
    const strip = current.querySelector(selector);
    const updated = next.querySelector(selector);
    if (strip.children.length !== updated.children.length) { strip.replaceWith(updated); continue; }
    [...updated.children].forEach((slot, i) => {
      const previous = strip.children[i];
      const card = previous.querySelector('.shop-card');
      const nextCard = slot.querySelector('.shop-card');
      if (card?.dataset.id !== nextCard?.dataset.id || card?.dataset.uid !== nextCard?.dataset.uid) { previous.replaceWith(slot); return; }
      if (!card || !nextCard) return;
      card.classList.toggle('affordable', nextCard.classList.contains('affordable'));
      card.classList.toggle('too-expensive', nextCard.classList.contains('too-expensive'));
      card.dataset.shopCost = nextCard.dataset.shopCost;
      card.onclick = nextCard.onclick;
      card.setAttribute('aria-label', nextCard.getAttribute('aria-label'));
      for (const badge of ['.syn-tag', '.gold-hint']) {
        const oldBadge = card.querySelector(badge), newBadge = nextCard.querySelector(badge);
        if (oldBadge?.dataset.shopBadge === newBadge?.dataset.shopBadge) continue;
        oldBadge?.remove();
        if (newBadge) card.append(newBadge);
      }
      const previousPrice = previous.querySelector('.price-plate'), nextPrice = slot.querySelector('.price-plate');
      if (previousPrice.className !== nextPrice.className || previousPrice.dataset.cost !== nextPrice.dataset.cost) previousPrice.replaceWith(nextPrice);
    });
  }
  return current;
}

const SHOP_SIGILS = {
  hex: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.7"/>',
  rot: '<path d="M7 17c0-6 2-9 5-13 3 4 5 7 5 13a5 5 0 0 1-10 0Z"/><path d="M10 15v2m4-2v2"/>',
  rosette: '<path d="M12 2.7c1.9 0 2.6 1.8 2.9 3.2 1.4-.5 3.3-.7 4.3.8 1 1.5.1 3-.8 4 1.2.9 2.5 2.3 1.9 4.1-.6 1.7-2.5 2-4 1.8-.2 1.5-1 3.3-2.9 3.6-1.9.4-3-1.1-3.6-2.4-1.4.8-3.4 1-4.6-.4-1.1-1.3-.5-2.9.3-4.1-1.3-.6-2.7-1.7-2.5-3.4.3-1.8 2-2.5 3.5-2.5 0-1.4.6-3.2 2.4-3.8 1.2-.4 2.2.3 3.1 1.1z"/><circle cx="12" cy="12" r="2.7"/>',
  pile: '<rect x="7" y="4" width="12" height="16" rx="1"/><path d="M4 8v14h11"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  heart: '<path d="M12 20 4.8 12.8c-5.3-5.3 2-11 7.2-5.8 5.2-5.2 12.5.5 7.2 5.8z"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5 14 10l3.5 2-3.5 2-2 3.5-2-3.5-3.5-2 3.5-2z"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.3 1.1 6.1-5.6-2.9L6.4 20l1.1-6.1L3 9.6l6.2-.9z"/>',
  shield: '<path d="M12 3 5 6v5c0 4 2.2 7.2 7 10 4.8-2.8 7-6 7-10V6z"/>',
  refresh: '<path d="M19.5 8a8 8 0 0 0-13.2-2L3.5 9m0-5v5h5m-4 7a8 8 0 0 0 13.2 2l2.8-3m0 5v-5h-5"/>',
  freeze: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4.3-.9-1.2-4.2m12.9 9.1-4.3.9 1.2 4.2M4 14l4.3.9-1.2 4.2m12.9-9.1-4.3-.9 1.2-4.2"/>',
};
const shopSigil = name => h('span', { class: 'shop-sigil', 'aria-hidden': 'true',
  html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + SHOP_SIGILS[name] + '</svg>',
});

function shopScreen(g, A) {
  const me = A.me;
  const buy = (where, idx) => {
    // check against the newest state (the cart may be a moment behind)
    const g2 = store.game, m2 = g2?.players.find((p) => p.id === me.id);
    const id = where === 'wild' ? 'wild' : where === 'legend' ? m2?.legend?.id : m2?.shop?.[idx]?.id;
    if (!m2 || !id || effCost(g2, m2, id) > (m2.coins || 0) + (m2.stash || 0)) { toast('Не хватает монет 🪙', 'error', 1500); merchantSay('poor'); return; }
    merchantSay(where === 'legend' ? 'legend' : (m2.canGold || []).includes(id) ? 'gold' : 'buy');
    sound.play('click'); send('game:action', { type: 'buy', where, idx });
  };
  // touch: tap = details, drag down onto your bag (bottom bar) = buy
  const mk = (c, where, idx, cost, ok) => {
    const d = CARD_BY_ID[c.id];
    const badges = [];
    if (d.race !== 'neutral' && (A.ownedRace[d.race] || 0) >= 2) badges.push(h('div', { class: 'syn-tag', 'data-shop-badge': A.ownedRace[d.race], title: `У тебя ${A.ownedRace[d.race]} карт расы «${RACES[d.race].name}» — будет Союз!` }, `🤝×${A.ownedRace[d.race]}`));
    if (where === 'legend') badges.push(h('div', { class: 'legend-ribbon' }, '🌟 Легенда'));
    if (where !== 'wild' && (me.canGold || []).includes(c.id)) badges.push(h('div', { class: 'gold-hint', 'data-shop-badge': 'gold', title: 'У тебя уже есть такая карта: купишь — две сольются в одну ЗОЛОТУЮ, все числа ×2!' }, '⭐ станет золотой!'));
    const el = cardEl(c.id, { uid: c.uid, cost, cls: `shop-card market-card ${ok ? 'affordable' : 'too-expensive'} ${where === 'legend' ? 'is-legend' : ''}`, badges });
    el.onclick = ok ? () => buy(where, idx) : () => zoomCard(c.id);
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', ok ? `Купить «${d.name}» за ${cost}` : `«${d.name}»: цена ${cost}, не хватает монет. Подробнее`);
    el.tabIndex = 0;
    el.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) el.click();
    });
    el.dataset.shopCost = cost;
    return touchCard(el, {
      onTap: () => zoomCard(c.id), canDrag: () => el.classList.contains('affordable'), onDrop: () => buy(where, idx),
      label: () => `Отпусти — купить за ${el.dataset.shopCost} 🪙`, pad: 70,
      zone: () => document.querySelector('.shop-screen .scr-bottom'),
    });
  };
  const wildCost = effCost(g, me, 'wild');
  const refreshCost = g.refreshCost || 1;
  const refreshOk = A.wallet >= refreshCost;
  const cheapest = cheapestBuy(g, me);
  const leave = async () => {
    if (me.coins > 0 && cheapest <= A.wallet && !(await confirmDialog(`У тебя ${me.coins} 🪙 — они сгорят, когда торговец уедет. Точно всё?`, 'Да, всё', 'Ещё покупаю'))) return;
    sound.play('end');
    send('game:action', { type: 'leaveShop' });
  };
  // The number below the card is a passive shelf label, not a second buy control.
  const good = (c, where, idx, label) => {
    if (!c) return h('div', { class: 'good empty' }, h('div', { class: 'card-slot empty shop-slot' }, h('span', {}, 'Куплено')),
      h('span', { class: 'price-plate', 'aria-hidden': 'true' }));
    const cost = where === 'wild' ? wildCost : effCost(g, me, c.id);
    const ok = A.wallet >= cost;
    const el = mk(c, where, idx, cost, ok);
    return h('div', { class: `good ${where}` },
      label ? h('div', { class: 'good-label' }, label) : null,
      el,
      h('span', { class: `price-plate ${ok ? 'ok' : 'no'}`, 'data-cost': cost,
        title: ok ? `Цена: ${cost}` : `Цена: ${cost} · не хватает монет`,
      }, shopSigil('rosette'), h('span', {}, cost)));
  };
  const freezeLabel = me.frozen ? 'Разморозить' : 'Заморозить';
  const actions = h('div', { class: 'stall-actions', role: 'group', 'aria-label': 'Управление товаром' },
    h('button', { type: 'button', class: 'shop-btn shop-icon-btn refresh', disabled: !refreshOk,
      'aria-label': `Обновить товар. Цена: ${refreshCost}`,
      title: g.marketDeckCount ? `Обновить товар за ${refreshCost} 🪙` : `Привезти товар новой ночи за ${refreshCost} 🪙`,
      onclick: () => { send('game:action', { type: 'refresh' }); sound.play('flip'); },
    }, shopSigil('refresh'), h('span', { class: 'shop-refresh-cost', 'aria-hidden': 'true' }, `${refreshCost} 🪙`)),
    h('button', { type: 'button', class: `shop-btn shop-icon-btn freeze ${me.frozen ? 'on' : ''}`,
      'aria-pressed': String(!!me.frozen), 'aria-label': freezeLabel,
      title: me.frozen ? freezeLabel : 'Заморозить: в следующем раунде товар останется тем же',
      onclick: () => { send('game:action', { type: 'freeze' }); sound.play('pop'); },
    }, shopSigil('freeze')));
  return h('div', { class: 'screen shop-screen shop-v5' },
    prepOrder(g, A),
    h('div', { class: 'stall-zone' },
      h('div', { class: `stall ${me.frozen ? 'frozen' : ''}` },
        h('div', { class: 'stall-row my-shop' },
          h('div', { class: 'stall-goods' }, (me.shop || []).map((c, i) => good(c, 'shop', i))),
          h('div', { class: 'stall-special' },
            good(me.legend, 'legend', 0, null),
            good({ id: 'wild' }, 'wild', 0, '🌀 Всегда есть'))))),
    h('div', { class: 'scr-bottom' },
      prepHud(g, A),
      h('div', { class: 'shop-end' }, actions,
        h('button', { class: 'btn btn-primary btn-leave leave-shop', title: 'Горячая клавиша: Enter', onclick: leave }, 'Отпустить торговца ➜'))),
  );
}

// ---------- 2. PLAY: the spell book ----------
// The cast limit and the order keywords, as the book shows them.
const countsForLimit = (id) => CARD_BY_ID[id].fx.length > 0 && !CARD_BY_ID[id].token;
function castInfo(g, me) {
  const lim = g.playLimit || 0;
  const used = (me.queue || []).filter((c) => countsForLimit(c.id)).length;
  return { lim, used, left: lim ? Math.max(0, lim - used) : Infinity };
}
const castable = (g, me, c) => !countsForLimit(c.id) || castInfo(g, me).left > 0;
// what fires if this card is the next one picked (Развязка depends on what comes after, so only a reminder)
function orderTags(me, c) {
  const d = CARD_BY_ID[c.id];
  const q = me.queue || [];
  const prev = q[q.length - 1];
  const tags = [];
  if (d.first.length) tags.push(q.length === 0 ? ['on', '🌅 Зачин ✓', 'Сыграй её сейчас — она будет первой'] : ['off', '🌅 Зачин упущен', 'Зачин срабатывает только у первой карты раунда']);
  if (d.chain.length) tags.push(prev && CARD_BY_ID[prev.id].race === d.race ? ['on', '🔗 Цепь ✓', 'Перед ней карта той же расы'] : ['wait', '🔗 после своей расы', 'Сначала выбери карту той же расы']);
  if (d.held.length) tags.push(c.held ? ['on', '⏳ Выдержка ✓', 'Пролежала раунд в руке'] : ['wait', '⏳ придержи', 'Не играй сейчас — в следующем раунде сработает Выдержка']);
  if (d.last.length) tags.push(['wait', '🌘 выбери последней', 'Развязка срабатывает у последней карты раунда']);
  if (d.fx.some((e) => e.op === 'dmgPerCard')) tags.push(['wait', '📈 сильнее в конце', 'Урон за каждую карту, сыгранную до неё']);
  if (d.fx.some((e) => e.revenge)) tags.push(['wait', '😠 позже — Месть', 'Сильнее, если тебя уже ранили в этом розыгрыше']);
  return tags;
}
function queueTags(me, c, i) {
  const d = CARD_BY_ID[c.id];
  const q = me.queue || [];
  const prev = i > 0 ? q[i - 1] : null;
  const tags = [];
  if (d.first.length) tags.push(i === 0 ? ['on', '🌅 Зачин ✓'] : ['off', '🌅 мимо']);
  if (d.chain.length) tags.push(prev && CARD_BY_ID[prev.id].race === d.race ? ['on', '🔗 Цепь ✓'] : ['off', '🔗 мимо']);
  if (d.held.length) tags.push(c.held ? ['on', '⏳ Выдержка ✓'] : ['off', '⏳ мимо']);
  if (d.last.length) tags.push(q.slice(i + 1).some((card) => CARD_BY_ID[card.id].fx.length) ? ['off', '🌘 не последняя'] : ['on', '🌘 пока последняя']);
  return tags;
}
const tagEl = (tags) => (tags.length ? h('div', { class: 'ord-tags' }, tags.map(([st, t, tip]) => h('span', { class: `ord-tag ${st}`, title: tip || null }, t))) : null);
function playScreen(g, A) {
  const me = A.me;
  const hand = [...(me.hand || [])].sort((a, b) => (CARD_BY_ID[a.id].fx.length ? 0 : 1) - (CARD_BY_ID[b.id].fx.length ? 0 : 1));
  const byId = Object.fromEntries(g.players.map((p) => [p.id, p]));
  const queue = me.queue || [];
  const handEls = hand.map((c) => {
    const ally = A.allyInfo[c.uid];
    const badges = [];
    if (ally === 'ready') badges.push(h('div', { class: 'ally-tag ready' }, '🤝 Союз!'));
    else if (ally === 'possible') badges.push(h('div', { class: 'ally-tag' }, '🤝 союзник'));
    const need = needsOf(g, me, c);
    if (need.target) badges.push(h('div', { class: 'need-tag', title: 'Выберешь цель сразу' }, '🎯'));
    else if (need.destroy) badges.push(h('div', { class: 'need-tag', title: 'Выберешь карту для уничтожения сразу' }, '🔥'));
    const blank = !CARD_BY_ID[c.id].fx.length;
    const can = castable(g, me, c);
    badges.push(tagEl(orderTags(me, c)));
    if (!can) badges.push(h('div', { class: 'keep-tag' }, 'останется в руке'));
    else if (c.held && !CARD_BY_ID[c.id].held.length) badges.push(h('div', { class: 'held-tag', title: 'Эта карта лежит в руке с прошлого раунда' }, '⏳'));
    const pick = (el) => {
      if (!can) { toast(`За раунд можно сыграть ${castInfo(g, me).lim} карты. Эта останется в руке.`, 'info', 1800); return; }
      if (busyPicking) return; busyPicking = true; playCard(g, me, c, el).finally(() => { busyPicking = false; });
    };
    const el = cardEl(c.id, {
      uid: c.uid, skin: skinFor(me, c.id), badges, gold: c.g, bonus: c.b,
      cls: `spell-card ${ally ? 'ally-' + ally : ''} ${blank ? 'blank' : ''} ${can ? '' : 'locked'}`,
      onclick: (e) => pick(e.currentTarget),
    });
    // touch: tap = details, drag onto the «Сыграю» page = play
    return touchCard(el, { onTap: () => zoomCard(c.id), canDrag: can, onDrop: () => pick(el), label: 'Отпусти — сыграть',
      zone: () => document.querySelector('.play-screen .book-page.right') });
  });
  const ci = castInfo(g, me);
  const ready = async () => {
    if (!queue.length && hand.some((c) => countsForLimit(c.id)) && !(await confirmDialog('Ты не выбрал ни одной карты. Они останутся в руке до следующего раунда. Готов?', 'Готов', 'Назад'))) return;
    send('game:action', { type: 'ready' });
    sound.play('end');
  };
  let hint;
  if (ci.lim && ci.left === 0) hint = `Выбрано ${ci.lim} из ${ci.lim} · остальные карты останутся в руке — жми «Готов»`;
  else if (hand.find((c) => A.allyInfo[c.uid] === 'ready')) hint = '🤝 Карта в лиловой рамке включит Союз';
  else if (!hand.length) hint = 'Всё выбрано — жми «Готов»';
  else hint = coarse() ? `${ci.lim ? `Ещё ${ci.left} · ` : ''}тяни в «Сыграю» · нажми — прочитать` : `${ci.lim ? `Можно сыграть ещё ${ci.left} · ` : ''}карты срабатывают в том порядке, в каком ты их выберешь`;
  return h('div', { class: 'screen play-screen' },
    prepOrder(g, A),
    h('div', { class: 'hint-line' }, hint),
    h('div', { class: 'book-zone' },
      h('div', { class: 'book-wrap' },
        h('div', { class: 'book' },
          h('div', { class: 'book-page right' },
            h('div', { class: 'page-title' }, '✨ Сыграю', ci.lim ? h('span', { class: `lim-count ${ci.left ? '' : 'full'}`, title: 'Сколько карт можно сыграть за раунд' }, ` ${ci.used}/${ci.lim}`) : null,
              A.planned ? h('small', {}, ` · ≈ +${A.planned} 🪙 в след. раунде`) : null),
            h('div', { class: 'book-chosen field-row', 'data-fit-count': g.playLimit || 5 },
              (me.perms || []).map((c) => cardEl(c.id, { uid: c.uid, skin: skinFor(me, c.id), gold: c.g, cls: 'perm', badges: [h('div', { class: 'perm-tag' }, '🏠 каждый раунд')] })),
              queue.map((c, i) => cardEl(c.id, {
                gold: c.g, bonus: c.b,
                uid: c.uid, skin: skinFor(me, c.id), cls: 'queued',
                badges: [h('div', { class: 'order-tag' }, i + 1), A.queueAlly[c.uid] ? h('div', { class: 'ally-tag ready' }, '🤝 Союз!') : null, tagEl(queueTags(me, c, i)),
                  c.target && byId[c.target] ? h('div', { class: 'aim-tag', title: 'Цель: ' + byId[c.target].name, html: '🎯 ' + avatarHTML(byId[c.target].avatar, 22) + `<span>${escapeHtml(byId[c.target].name)}</span>` }) : null,
                  c.destroy?.length ? h('div', { class: 'aim-tag burn', title: 'Уничтожит: ' + c.destroy.map((x) => CARD_BY_ID[x].name).join(', ') }, '🔥 ' + c.destroy.map((x) => CARD_BY_ID[x].name).join(', ')) : null],
                onclick: () => zoomCard(c.id),
              })),
              !queue.length && !(me.perms || []).length ? h('div', { class: 'page-empty' }, 'Пока пусто… ✒️') : null)),
          h('div', { class: 'book-page left' },
            h('div', { class: 'page-face' },
              h('div', { class: 'page-title' }, '📖 Рука', h('small', {}, ` · ${hand.length}`)),
              h('div', { class: 'book-hand', 'data-fit-count': 5 }, handEls.length ? handEls : h('div', { class: 'page-empty' }, 'Все заклинания выбраны'))),
            h('div', { class: 'cover-face' }, h('div', { class: 'cover-emblem' }, '✦'), h('div', { class: 'cover-title' }, 'Книга заклинаний'))),
          h('div', { class: 'book-spine' })),
        h('div', { class: 'book-actions me-actions' },
          h('button', { class: 'btn btn-accent', title: 'Быстро: карты по готовому порядку, без раздумий (Пробел). Обычно хуже, чем выбрать самому', disabled: !hand.some((c) => castable(g, me, c)), onclick: () => playAllFlow(g, me) }, '▶▶ Сыграть подряд'),
          h('button', { class: 'btn btn-primary end-turn', onclick: ready, title: 'Закончить: невыбранные карты останутся в руке (Enter)' }, '✔ Готов')))),
    h('div', { class: 'scr-bottom' }, prepHud(g, A)),
  );
}
// Size the book for a full page so removing a card never grows its neighbours.
// Extra cards scroll in the same page at the same size.
const fitRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((list) => list.forEach((e) => fitCards(e.target))) : null;
let fitted = [];
function fitBoxes(screen) {
  for (const b of fitted) fitRO?.unobserve(b);
  fitted = screen ? [...screen.querySelectorAll('.book-hand, .book-chosen')] : [];
  for (const b of fitted) { fitCards(b); fitRO?.observe(b); }
}
function fitCards(box) {
  if (!box.isConnected) return;
  const n = Number(box.dataset.fitCount);
  const cs = getComputedStyle(box);
  const px = (v) => parseFloat(v) || 0;
  const W = box.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight) - 4;
  const H = box.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom) - 4;
  if (W <= 0 || H <= 0) return;
  const gx = px(cs.columnGap) || 8, gy = px(cs.rowGap) || 10;
  let best = Math.min(W, H / 1.42);
  if (cs.flexWrap !== 'nowrap') {
    best = 0;
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c);
      best = Math.max(best, Math.min((W - gx * (c - 1)) / c, (H - gy * (r - 1)) / r / 1.42));
    }
  }
  const w = Math.floor(Math.max(56, best * 0.95));
  if (box.style.getPropertyValue('--fitw') !== w + 'px') box.style.setProperty('--fitw', w + 'px');
}
// Tokens summoned during preparation slide into the book.
let seenHand = { round: null, set: new Set() };
function dealNew(screen, g) {
  const cards = [...screen.querySelectorAll('.book-hand .card[data-uid]')];
  if (!cards.length && !screen.classList.contains('play-screen')) return;
  if (seenHand.round !== g.round) { seenHand = { round: g.round, set: new Set(cards.map((c) => c.dataset.uid)) }; return; }
  let k = 0;
  for (const c of cards) {
    if (seenHand.set.has(c.dataset.uid)) continue;
    seenHand.set.add(c.dataset.uid);
    c.classList.add('deal-in');
    c.style.setProperty('--fx', '160px'); c.style.setProperty('--fy', '-80px');
    c.style.animationDelay = (k++ * 110) + 'ms';
  }
  if (k) sound.play('flip');
}
// A picked spell lifts off the left page and lands in its slot on the right page.
function landSpells(screen) {
  const now = Date.now();
  for (const [uid, f] of pendingFly) if (now - f.t > 4000) pendingFly.delete(uid);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const el of screen.querySelectorAll('.book-chosen .card[data-uid]')) {
    const f = pendingFly.get(el.dataset.uid);
    if (!f) continue;
    pendingFly.delete(el.dataset.uid);
    const to = el.getBoundingClientRect();
    if (!to.width || !f.width) continue;
    const c = cardEl(f.id, { cls: 'fly-play' });
    c.style.cssText += `left:${f.x}px;top:${f.y}px;--w:${f.width}px;`;
    document.body.append(c);
    el.style.visibility = 'hidden';
    const dx = to.left - f.x, dy = to.top - f.y, k = el.offsetWidth / f.width;
    sound.play('swish');
    c.animate([
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 50}px) scale(${(1 + k) / 2}) rotate(-5deg)`, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${k}) rotate(0deg)` },
    ], { duration: 420, easing: 'cubic-bezier(.4, 0, .3, 1)', fill: 'forwards' }).onfinish = () => { c.remove(); el.style.visibility = ''; };
  }
}

// ---------- 3. RESOLVE: the arena ----------
function raceChips(p) {
  const cnt = {};
  for (const r of p.playedRaces || []) cnt[r] = (cnt[r] || 0) + 1;
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([r, n]) => h('span', {
    class: `race-chip ${r !== 'neutral' && n >= 2 ? 'ally-on' : ''}`, style: { '--race': RACES[r].color },
    title: `${RACES[r].name}: ${n} ${n === 1 ? 'карта' : n < 5 ? 'карты' : 'карт'}${r !== 'neutral' && n >= 2 ? ' — Союз работает!' : ''}`,
  }, h('span', { html: raceGlyph(r, RACES[r].icon) }), h('b', {}, '×' + n)));
}
function casterDetails(pid) {
  const g = store.game;
  const p = g?.players.find((player) => player.id === pid);
  if (!p) return;
  const races = raceChips(p);
  modal(h('div', { class: 'caster-details' },
    h('h2', {}, p.name),
    h('p', {}, `Здоровье: ${p.hp} · Щит: ${p.shield || 0} · Звёзды: ${p.score}`),
    playerBadges(g, p),
    p.id === meId() && p.nextCoins ? h('p', {}, `Монеты в следующем раунде: +${p.nextCoins}`) : null,
    races.length ? h('div', {}, h('p', {}, 'Сыгранные карты по расам'), h('div', { class: 'race-chips' }, races)) : null,
    p.perms.length ? h('div', {}, h('p', {}, 'Места'), p.perms.map((c) =>
      h('button', { class: 'btn btn-small', onclick: () => zoomCard(c.id) }, CARD_BY_ID[c.id].name))) : null));
}

function casterSeat(g, p, pos, k) {
  const prep = g.stage === 'prep' && g.phase === 'playing';
  const resolving = g.stage === 'resolve' && g.phase === 'playing';
  const active = resolving && g.current === p.id;
  const mine = !pos;
  const name = mine ? 'Ты' : p.name;
  const left = p.queueCount || 0;
  const status = prep ? STEP_TEXT[p.step] : active ? 'Колдует' : '';
  return h('div', { class: `aseat caster ${mine ? 'caster-me' : 'foe'} ${active ? 'current' : ''}`, 'data-pid': p.id,
    style: pos ? { '--x': pos.x.toFixed(1), '--y': pos.y.toFixed(1), '--k': k, '--sc': pos.sc } : null },
    h('div', { class: 'caster-figure' },
      h('div', { class: 'av-wrap caster-body', html: resolving
        ? casterModelHTML(p.avatar, pos ? (50 - pos.x) / 85 : 0, active)
        : casterHTML(p.avatar) })),
    h('button', { type: 'button', class: 'caster-plate', title: p.name, 'aria-current': active ? 'true' : null,
      'aria-label': `${name}. ${status ? status + '. ' : ''}Здоровье ${p.hp}, щит ${p.shield || 0}, звёзды ${p.score}${resolving ? `, осталось карт ${left}` : ''}. Подробнее`,
      onclick: () => casterDetails(p.id) },
      h('span', { class: 'caster-name' }, name),
      h('span', { class: 'caster-stats', 'aria-hidden': 'true' },
        h('span', { class: `caster-health ${p.hp <= 6 ? 'low' : ''}`, title: 'Здоровье' }, `♥ ${p.hp}`),
        p.shield ? h('span', { class: 'caster-shield', title: SHIELD_HINT }, `⛨ ${p.shield}`) : null,
        h('span', { class: 'caster-score', title: 'Звёзды' }, `★ ${p.score}`),
        resolving ? h('span', { class: 'caster-queue', title: 'Осталось карт' }, `🃏 ${left}`) : null)),
    h('div', { class: `caster-status ${active ? 'casting' : ''}`, 'aria-hidden': 'true' }, status));
}
function circleScreen(g, A) {
  const n = g.players.length;
  const meIdx = g.players.findIndex((p) => p.id === A.me.id);
  const foes = [];
  for (let k = meIdx < 0 ? 0 : 1; k < n; k++) foes.push(g.players[((meIdx < 0 ? 0 : meIdx) + k) % n]);
  // opponents stand across the arena on an arc in front of me
  const m = foes.length;
  const foeWrap = (els) => h('div', { class: `foes n${foes.length}`, style: { '--foe-count': Math.max(1, m) } }, els);
  const foeEls = foes.map((p, k) => {
    const deg = m === 1 ? 270 : 200 + (140 * k) / (m - 1);
    const a = (deg * Math.PI) / 180;
    const y = 44 + Math.sin(a) * 30;
    return casterSeat(g, p, { x: 50 + Math.cos(a) * 38, y, sc: (0.88 + (y - 14) / 180).toFixed(2) }, k);
  });
  const byId = Object.fromEntries(g.players.map((p) => [p.id, p]));
  const pile = g.pile || [];
  const topC = pile[pile.length - 1];
  let center;
  if (g.phase !== 'playing') {
    center = h('div', { class: 'pile-empty' }, '🏁 Игра окончена');
  } else if (g.stage === 'resolve' && topC) {
    center = h('div', { class: 'cpile' },
      h('div', { class: 'pile-top', 'data-uid': topC.uid, 'data-owner': topC.pid },
        cardEl(topC.id, { cls: 'pile-c top', skin: skinFor(byId[topC.pid], topC.id), gold: topC.g, bonus: topC.b }),
        topC.target && byId[topC.target] ? h('div', { class: 'pile-owner' }, `Цель: ${topC.target === A.me.id ? 'ты' : byId[topC.target].name}`) : null));
  } else if (g.stage === 'resolve') {
    center = h('div', { class: 'pile-empty' }, 'Ждём первое заклинание');
  } else {
    const wait = g.players.filter((p) => !p.ready);
    center = h('div', { class: 'pile-empty' },
      h('b', {}, A.me === SPECTATOR ? '🛠️ Заклинатели готовятся…' : '✅ Ты готов'),
      h('span', {}, wait.length ? `Ждём: ${wait.map((p) => p.name).join(', ')}` : 'Начинаем…'),
      A.me !== SPECTATOR && (A.me.queue || []).length ? h('div', { class: 'my-queue-mini' }, (A.me.queue || []).map((c) => cardEl(c.id, { cls: 'tiny', skin: skinFor(A.me, c.id) }))) : null);
  }
  return h('div', { class: `screen circle-screen arena-screen ${g.stage === 'resolve' ? 'cast-stage' : ''}` },
    h('div', { class: 'arena-stage' },
      h('div', { class: 'arena-rune' }),
      foeWrap(foeEls),
      h('div', { class: 'ct-center' }, center),
      A.me === SPECTATOR ? h('div', { class: 'spec-note' }, '👀 Ты смотришь игру как зритель', h('button', { class: 'btn btn-small', onclick: () => leaveToMenu() }, '← Выйти'))
        : casterSeat(g, A.me)));
}
const PILE_FLIGHT_MS = 460;

// A spell leaves the staff as a spark; the actual card appears only at the destination.
function animatePile(root, g) {
  const top = root.querySelector('.pile-top .card');
  const previous = document.querySelector('.caster-flight');
  if (!top) {
    previous?.remove();
    if (g.stage !== 'resolve') prevPileTop = null;
    return;
  }
  const { uid, owner } = top.parentElement.dataset;
  if (uid === prevPileTop) {
    if (previous?.dataset.uid === uid) top.classList.add('landing-card');
    return;
  }
  previous?.remove();
  const first = prevPileTop === null && (g.pile || []).length > 1;
  prevPileTop = uid;
  if (first || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const seat = [...root.querySelectorAll('.caster[data-pid]')].find(el => el.dataset.pid === owner);
  const tip = seat?.querySelector('.caster-staff-tip');
  const body = seat?.querySelector('.caster-body');
  if (!tip || !body || typeof body.animate !== 'function') return;
  const a = tip.getBoundingClientRect(), b = top.getBoundingClientRect();
  if (!a.width || !b.width || !b.height) return;
  const sx = a.left + a.width / 2, sy = a.top + a.height / 2;
  const tx = b.left + b.width / 2, ty = b.top + b.height / 2;
  const dx = tx - sx, dy = ty - sy;
  const arc = Math.max(6, Math.min(62, Math.hypot(dx, dy) * .22, sy * .42));
  const direction = dx < 0 ? -1 : 1;
  const layer = h('div', { class: 'caster-flight', 'data-uid': uid, 'aria-hidden': 'true',
    style: { left: sx + 'px', top: sy + 'px' } });
  document.body.append(layer);
  top.classList.add('landing-card');
  tip.animate([{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 0 }], 240);
  body.animate([
    { transform: 'none' },
    { transform: `translate(${direction * 3}px, -2px) rotate(${direction * 4}deg)`, offset: .24 },
    { transform: 'none' },
  ], { duration: PILE_FLIGHT_MS, easing: 'ease-out' });
  const point = (t, scale, opacity) => {
    const x = t * dx, y = t * dy - 4 * arc * t * (1 - t);
    const heading = Math.atan2(dy - 4 * arc * (1 - 2 * t), dx);
    return { transform: `translate(${x}px,${y}px) rotate(${heading}rad) scale(${scale})`, opacity };
  };
  const reveal = () => {
    if (!layer.isConnected) return;
    layer.remove();
    const landed = root.querySelector('.pile-top .landing-card');
    if (landed?.parentElement.dataset.uid !== uid) return;
    landed.classList.remove('landing-card');
    landed.animate(
      [{ opacity: .14, scale: '.74' }, { opacity: 1, scale: '1.035', offset: .68 }, { opacity: 1, scale: '1' }],
      { duration: 155, easing: 'ease-out' },
    );
    FX.burst(tx, ty, { colors: ['#ffbd70', '#fff5cc', '#c4b5fd'], count: 8, spread: 40, size: 5, shape: 'star', life: 360 });
  };
  const flight = layer.animate([
    point(0, .35, 0), { ...point(.11, .8, 1), offset: .18 },
    { ...point(.45, .96, 1), offset: .45 }, { ...point(.77, 1, 1), offset: .68 },
    { ...point(1, .95, .95), offset: .91 }, point(1, 1.38, 0),
  ], { duration: PILE_FLIGHT_MS, easing: 'ease-out', fill: 'both' });
  flight.onfinish = reveal;
  flight.oncancel = reveal;
  sound.play('swish');
}

function logList(g) {
  return h('div', { class: 'log-list', title: 'Нажми на строку с названием карты, чтобы рассмотреть её', onclick: (e) => {
    const line = e.target.closest('div[class^="log-"]');
    const m = line && /«([^»]+)»/.exec(line.textContent);
    const card = m && CARDS_BY_NAME[m[1]];
    if (card) zoomCard(card.id);
  } }, g.log.map((l) => h('div', { class: 'log-' + l.kind + (/«[^»]+»/.test(l.text) ? ' log-link' : '') }, l.text)));
}
function emotesBar() {
  return h('div', { class: 'emotes' }, EMOTES.map((e) => h('button', { class: 'emote-btn', onclick: () => send('emote', e) }, e)),
    h('button', { class: 'emote-btn phrase-toggle', title: 'Быстрые фразы', onclick: (ev) => {
      ev.currentTarget.parentElement.querySelector('.phrases').classList.toggle('hidden');
    } }, '🗨'),
    h('div', { class: 'phrases hidden' }, PHRASES.map((t, i) => h('button', { class: 'phrase-btn', onclick: (ev) => { send('phrase', i); ev.currentTarget.parentElement.classList.add('hidden'); } }, t))));
}
function logModal(g) {
  const list = logList(g);
  modal(h('div', { class: 'log-modal g-side' }, h('div', { class: 'side-head' }, '📜 Что происходит'), list, emotesBar()), { cls: 'wide log-wrap' });
  list.scrollTop = list.scrollHeight;
}
const escapeHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function zoomCard(id) { zoomCardModal(id); }

function deckModal(me) {
  const ids = Object.entries(me.owned || {}).sort((a, b) => CARD_BY_ID[b[0]].cost - CARD_BY_ID[a[0]].cost);
  modal(h('div', {}, h('h3', {}, `Все мои карты (${ids.reduce((s, x) => s + x[1], 0)})`),
    h('p', { class: 'muted' }, 'Колода тасуется, когда кончается. Купленные карты сначала идут в сброс.'),
    h('div', { class: 'cards-row wrap' }, ids.map(([id, n]) => h('div', { class: 'stack' }, cardEl(id, { cls: 'small', skin: skinFor(me, id) }), h('b', { class: 'stack-n' }, '×' + n))))), { cls: 'wide' });
}
function discardModal(me) {
  modal(h('div', {}, h('h3', {}, `Сброс (${me.discardCount})`),
    h('div', { class: 'cards-row wrap' }, (me.discardList || []).map((c) => cardEl(c.id, { cls: 'small', skin: skinFor(me, c.id), gold: c.g, bonus: c.b })))), { cls: 'wide' });
}

// ---------- hotkeys ----------
window.addEventListener('keydown', (e) => {
  if (!document.querySelector('.game') || (e.target && e.target.closest && e.target.closest('input, textarea, select'))) return;
  if (e.key === 'Escape') { if (!eventClose) document.querySelector('.modal-x')?.click(); return; }
  if (document.querySelector('.modal-wrap')) return;
  const btn = (sel) => { const b = document.querySelector(sel); return b && !b.disabled ? b : null; };
  if (e.code === 'Space') { const b = btn('.game .book-actions .btn-accent'); if (b) { e.preventDefault(); b.click(); } }
  if (e.key === 'Enter') { const b = btn('.game .book-actions .end-turn') || btn('.game .leave-shop'); if (b) { e.preventDefault(); b.click(); } }
});

// ---------- timer ----------
// The fuse shrinks by a CSS transition of transform (done by the compositor), not by changing its width every
// frame: that was a layout + repaint 60 times a second for the whole turn. Text and warnings tick once a second.
function startTimer(g, A) {
  startTimer.A = A; // the 1-second tick reads the latest analysis
  const t = g.settings.turnTimer;
  const el = $('.timer');
  if (!el) { clearInterval(timerIv); timerKey = ''; return; }
  if (!t || g.phase !== 'playing') { clearInterval(timerIv); timerKey = ''; el.style.display = 'none'; return; }
  const fill = $('.timer-fill');
  const leftMs = () => t * 1000 - (Date.now() + clockSkew - g.turnStartedAt);
  // the top bar may have been rebuilt: restart the transition on the new element
  const key = g.turnStartedAt + ':' + t;
  if (fill && (timerKey !== key || !fill.dataset.run)) {
    const left = Math.max(0, leftMs());
    fill.style.transition = 'none';
    fill.style.width = '100%';
    fill.style.transformOrigin = '0 50%';
    fill.style.transform = `scaleX(${Math.min(1, left / (t * 1000))})`;
    void fill.offsetWidth; // apply the start before the transition
    fill.style.transition = `transform ${left}ms linear`;
    fill.style.transform = 'scaleX(0)';
    fill.dataset.run = '1';
  }
  if (timerKey === key) return;
  timerKey = key;
  clearInterval(timerIv);
  const tick = () => {
    const left = leftMs();
    const f = $('.timer-fill'), te = $('.timer');
    f?.classList.toggle('low', left < 15000);
    if (te) te.title = `Осталось ${Math.ceil(Math.max(0, left) / 1000)} сек`;
    const mine = startTimer.A.myTurn || startTimer.A.myChoice;
    if (mine && left < 10000 && left > 0 && warnedTurn !== g.turnStartedAt) {
      warnedTurn = g.turnStartedAt;
      sound.play('tick');
      toast('⏰ Осталось 10 секунд. Потом ход доделает помощник.', 'error', 3000);
    }
    if (left <= 0) clearInterval(timerIv);
  };
  tick();
  timerIv = setInterval(tick, 1000);
}

// ---------- fx ----------
function panelOf(pid) { return $(`.aseat[data-pid="${pid}"]`) || $(`[data-pid="${pid}"]`) || $(`[data-mini="${pid}"]`); }
function focusOf(pid) {
  const p = panelOf(pid);
  if (!p) return null;
  const av = p.querySelector('.av-wrap');
  return av && av.offsetParent ? av : p;
}
function floatText(pid, text, cls) {
  const el = focusOf(pid);
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (store.game?.stage === 'resolve') {
    const previous = $(`.cast-feedback[data-pid="${pid}"]`);
    const damage = cls.split(' ').includes('dmg');
    if (previous?.classList.contains('dmg') && !damage) return;
    previous?.remove();
    const x = Math.max(66, Math.min(innerWidth - 66, r.left + r.width / 2));
    const caster = el.closest('.caster')?.getBoundingClientRect();
    const y = r.top > innerHeight / 2 ? r.top - 22 : (caster?.bottom || r.bottom) + 2;
    const f = h('div', { class: 'float cast-feedback ' + cls, 'data-pid': pid,
      style: { left: x + 'px', top: y + 'px' } }, text);
    document.body.append(f);
    setTimeout(() => f.remove(), 1000);
    return;
  }
  const x = Math.max(90, Math.min(innerWidth - 90, r.left + r.width / 2 + (Math.random() * 40 - 20)));
  const f = h('div', { class: 'float ' + cls, style: { left: x + 'px', top: r.top + 20 + 'px' } }, text);
  document.body.append(f);
  setTimeout(() => f.remove(), 1400);
}
function shake(pid) {
  const el = panelOf(pid);
  if (!el) return;
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
}
function bigBanner(html, cls = '', ms = 1600) {
  const b = h('div', { class: 'big-banner ' + cls, html });
  document.body.append(b);
  setTimeout(() => b.classList.add('out'), ms);
  setTimeout(() => b.remove(), ms + 500);
}

function processFx(g, root) {
  const list = g.fx || [];
  if (!lastFx) {
    lastFx = list.length ? list[list.length - 1].id : 0;
    // a game that has just begun: play the arena intro once (not again after a page reload)
    const r1 = g.round === 1 && g.stage === 'prep' && list.find((f) => f.kind === 'round' && f.round === 1);
    const key = 'zv_intro_' + (store.room?.code || '') + '_' + (r1?.id || '');
    let seen = false;
    try { seen = !!sessionStorage.getItem(key); sessionStorage.setItem(key, '1'); } catch { /* ignore */ }
    if (r1 && !seen) FX.arenaIntro(g.players.length);
    return;
  }
  const fresh = list.filter((f) => f.id > lastFx);
  if (!fresh.length) return;
  lastFx = fresh[fresh.length - 1].id;
  let delay = 0;
  for (const f of fresh) {
    setTimeout(() => { if (root.isConnected) runFx(g, f); }, delay);
    // Let the card arrive at the centre before showing its effects.
    if (f.kind === 'play' && g.stage === 'resolve' && !matchMedia('(prefers-reduced-motion: reduce)').matches) delay += PILE_FLIGHT_MS;
    if (['dmg', 'event', 'ko'].includes(f.kind)) delay += 120;
  }
}

function runFx(g, f) {
  const me = meId();
  const name = (pid) => g.players.find((p) => p.id === pid)?.name || '';
  switch (f.kind) {
    case 'dmg': {
      const centre = document.querySelector('.pile-top .card');
      const src = f.from && f.from !== f.pid ? (g.stage === 'resolve' && centre ? centre : focusOf(f.from)) : null;
      const hit = () => {
        floatText(f.pid, `−${f.n} ♥`, `dmg ${f.n >= 8 ? 'crit' : f.n >= 4 ? 'big' : ''}`);
        shake(f.pid); FX.hitAt(focusOf(f.pid), f.n >= 4); sound.play(f.n >= 4 ? 'bigHit' : 'hit');
        if (f.pid === me) FX.hurtMe(f.n);
        if (f.n >= 8) FX.cameraPunch();
      };
      if (src) { sound.play('whoosh'); FX.projectile(src, focusOf(f.pid), { color: f.n >= 4 ? '#8e1c14' : '#c2402f' }).then(hit); } else hit();
      break;
    }
    case 'heal': floatText(f.pid, `+${f.n} ❤️`, 'heal'); FX.healAt(focusOf(f.pid)); sound.play('heal'); break;
    case 'shield': floatText(f.pid, `+${f.n} 🛡️`, 'shield'); FX.shieldAt(focusOf(f.pid)); sound.play('shield'); break;
    case 'stash': floatText(f.pid, `🌊 +${f.n} в запас`, 'coins'); sound.play('coin'); break;
    case 'block': floatText(f.pid, `🛡️ −${f.n}`, 'shield'); sound.play('block'); break;
    case 'coins': if (f.pid === me) {
      floatText(f.pid, `+${f.n} 🪙${f.next ? ' в след. раунде' : ''}`, 'coins'); sound.play('coin');
      const src = document.querySelector('.pile-top .card') || document.querySelector('.field-row .card:last-child');
      FX.coinShower(src, document.querySelector('.coins-big') || focusOf(me), f.n);
    } break;
    case 'draw': if (f.pid === me) floatText(f.pid, f.next ? `+${f.n} 🃏 в след. раунд` : `+${f.n} 🃏 в руку`, 'heal'); break;
    case 'refresh': if (f.pid === me) sound.play('flip'); break;
    case 'ally': {
      sound.play('ally');
      floatText(f.pid, 'Сработал союз', 'shield');
      break;
    }
    case 'play': sound.play('play'); break;
    case 'buy': sound.play('buy'); flyCard(f); if (CARD_BY_ID[f.card]?.rarity === 'legendary') { FX.goldShower(focusOf(f.pid)); sound.play('legend'); } break;
    case 'curse': floatText(f.pid, '🕸️ Порча', 'curse'); FX.curseAt(focusOf(f.pid)); sound.play('curse'); break;
    case 'hex': floatText(f.pid, '🔮 Сглаз', 'curse'); FX.curseAt(focusOf(f.pid)); sound.play('curse'); break;
    case 'destroy': if (f.pid === me) sound.play('destroy'); break;
    case 'ko': {
      FX.koAt(focusOf(f.pid));
      FX.crowdCheer();
      FX.slowMo();
      FX.buzz(f.pid === me ? [80, 50, 160] : f.by === me ? [30, 40, 30] : 0);
      const kp = g.players.find((p) => p.id === f.pid);
      bigBanner(`<div class="ko-av">${avatarHTML(kp?.avatar, 76)}<div class="dizzy"><i>🩸</i><i>💀</i><i>🩸</i></div></div><div class="ko-title">Повержен</div><div>${name(f.pid)} получает шрам 🩸${f.by ? `<br>👑 Корона у ${name(f.by)}` : ''}</div>`, 'ko');
      sound.play('ko');
      break;
    }
    case 'event': {
      if (CARD_BY_ID[f.card]) {
        pendingEvents.push(f.card);
        showNextEvent();
      }
      break;
    }
    case 'round':
      if (lastRoundBanner !== f.id) {
        lastRoundBanner = f.id;
        if (f.round === 1) FX.arenaIntro(g.players.length);
        else bigBanner(`<div class="rays"></div><div class="ko-title">Раунд ${f.round}</div><div class="round-sub">🛒 Лавка → 🎴 Карты → ⚔️ Розыгрыш · 🚩 первым ${f.first === me ? 'ТЫ' : name(f.first)}</div>`, 'myturn', 1500);
        sound.play('turn');
      }
      break;
    case 'stage': sound.play('event'); break;
    case 'end': sound.play('win'); break;
    case 'power': floatText(f.pid, `💪 Сила +${f.n}`, 'dmg'); sound.play('ally'); break;
    case 'grow': sound.play('coin'); break;
    case 'echo': floatText(f.pid, '🔁 Эхо!', 'shield'); sound.play('ally'); break;
    case 'steal': {
      const src = focusOf(f.from), dst = focusOf(f.pid);
      floatText(f.from, `−${f.n} 🪙`, 'dmg'); FX.coinShower(src, dst, f.n); sound.play('coin');
      break;
    }
    case 'golden': {
      FX.goldShower(focusOf(f.pid)); sound.play('legend');
      if (f.pid === me) bigBanner(`<div class="ko-title">⭐ Золотая карта</div><div class="round-sub">${escapeHtml(CARD_BY_ID[f.card]?.name || '')}: все числа ×2</div>`, 'golden-banner', 1600);
      else floatText(f.pid, '⭐ Золотая!', 'coins');
      break;
    }
    case 'final':
      setTimeout(() => bigBanner(`<div class="ko-title">🏁 Последний раунд</div><div class="round-sub">Скоро рассвет. Все атаки +${f.n} — бей всем, что есть</div>`, 'rage-banner', 2200), 1600);
      sound.play('event');
      break;
    case 'night':
      setTimeout(() => bigBanner(`<div class="ko-title">🌒 Ночь ${f.n}</div><div class="round-sub">Торговец привёз новый товар${f.dark ? ' — среди него тёмные карты' : ''}</div>`, 'rage-banner night-banner', 2400), 1700);
      sound.play('event');
      break;
    case 'trigger': sound.play('ally'); break;
    case 'rot': floatText(f.pid, `🦠 Гниль ${f.n}`, 'curse'); FX.curseAt(focusOf(f.pid)); sound.play('curse'); break;
    case 'thorns': if (f.gain) { floatText(f.pid, `🌵 Шипы ${f.n}`, 'shield'); sound.play('shield'); } break;
    case 'ward': floatText(f.pid, f.gain ? `🧿 Оберег +${f.n}` : '🧿 Отведено', 'shield'); sound.play(f.gain ? 'shield' : 'block'); break;
    case 'summon': {
      if (f.pid === me || f.immediate) floatText(f.pid, `👻 ${CARD_BY_ID[f.card]?.name || ''}${f.immediate ? ' срабатывает' : ' в руку'}`, 'heal');
      sound.play('ally');
      break;
    }
    case 'loot': floatText(f.pid, `🛒 ${CARD_BY_ID[f.card]?.name || ''}`, 'coins'); sound.play('buy'); break;
    case 'rage':
      bigBanner(`<div class="ko-title">🔥 Гнев капища</div><div class="round-sub">Все атаки теперь бьют на +${f.n} сильнее</div>`, 'rage-banner', 1700);
      sound.play('event');
      break;
  }
}

// Keep each omen in view until the player acknowledges it.
function showNextEvent(previousFocus = document.activeElement) {
  if (eventClose || !pendingEvents.length) return;
  const id = pendingEvents.shift();
  const d = CARD_BY_ID[id];
  const ok = h('button', { class: 'btn btn-primary', onclick: () => eventClose?.() }, 'ОК');
  const content = h('div', { class: 'event-reveal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'event-title',
    onkeydown: (e) => { if (e.key === 'Tab') e.preventDefault(); } },
    h('h3', { id: 'event-title', class: 'ev-title' }, '🌒 Знамение'),
    cardEl(id, { cls: 'big ev-card' }),
    h('div', { class: 'ev-copy' },
      h('h4', {}, d.name),
      cardLines(d).fx.map((line) => h('p', {}, line)),
      d.flavor ? h('p', { class: 'ev-flavor' }, d.flavor) : null),
    ok);
  eventClose = modal(content, { cls: 'event-modal', dismissible: false, onClose: () => {
    eventClose = null;
    if (pendingEvents.length) showNextEvent(previousFocus);
    else if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  } });
  ok.focus({ preventScroll: true });
  sound.play('event');
}

function flyCard(f) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = prevRects[f.uid] || (f.where === 'wild' ? document.querySelector('.good.wild .card')?.getBoundingClientRect() : null);
  const discard = document.querySelector('.hud .me-piles .pile:nth-child(2)');
  const toEl = f.pid === meId() ? (discard?.getClientRects().length ? discard : document.querySelector('.hud')) : panelOf(f.pid);
  if (f.pid !== meId() && !document.querySelector('.aseat')) return; // others' purchases are secret while I shop
  if (!from?.width || !toEl) return;
  const to = toEl.getBoundingClientRect();
  const el = cardEl(f.card, { cls: 'fly-card' });
  el.style.left = from.left + 'px'; el.style.top = from.top + 'px'; el.style.setProperty('--w', from.width + 'px');
  document.body.append(el);
  el.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${to.left + to.width / 2 - from.left - 20}px, ${to.top - from.top}px) scale(${40 / from.width}) rotate(20deg)`, opacity: 0.25 },
  ], { duration: 480, easing: 'ease-in', fill: 'forwards' }).onfinish = () => el.remove();
}

export function onGamePhrase({ pid, text }) {
  const el = panelOf(pid);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const b = h('div', { class: 'phrase-bubble', style: { left: r.left + 20 + 'px', top: Math.max(4, r.top - 14) + 'px' } }, text);
  document.body.append(b);
  sound.play('pop');
  setTimeout(() => b.remove(), 3000);
}

export function onGameEmote({ pid, e }) {
  const el = panelOf(pid);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const b = h('div', { class: 'emote-bubble', style: { left: r.left + 30 + 'px', top: r.top - 10 + 'px' } }, e);
  document.body.append(b);
  sound.play('pop');
  setTimeout(() => b.remove(), 2200);
}

// ---------- results ----------
let resultsShownFor = null;
let closeResultDeck = null;

function showResultDeck(player, opener) {
  const stacks = new Map();
  for (const card of player.finalDeck) {
    const key = `${card.id}:${card.g || 0}:${card.b || 0}`;
    const stack = stacks.get(key);
    if (stack) stack.count++;
    else stacks.set(key, { card, count: 1 });
  }
  const cards = [...stacks.values()].sort((a, b) => CARD_BY_ID[b.card.id].cost - CARD_BY_ID[a.card.id].cost);
  let closeZoom;
  const closeDeck = modal(h('div', {},
    h('h3', {}, player.id === meId() ? 'Моя колода' : `Колода игрока «${player.name}»`),
    h('p', { class: 'muted' }, `${player.finalDeck.length} ${plural(player.finalDeck.length, 'карта', 'карты', 'карт')}`),
    h('div', { class: 'cards-row wrap' }, cards.map(({ card, count }) => {
      const opts = { skin: skinFor(player, card.id), gold: card.g, bonus: card.b };
      return h('button', { type: 'button', class: 'stack result-deck-card', 'aria-label': `${CARD_BY_ID[card.id].name}, ×${count}`,
        onclick: () => { closeZoom = zoomCardModal(card.id, opts); } },
      cardEl(card.id, { ...opts, cls: 'small' }), h('b', { class: 'stack-n' }, '×' + count));
    }))), { cls: 'wide', onClose: () => { closeResultDeck = null; opener.focus({ preventScroll: true }); } });
  closeResultDeck = () => { closeZoom?.(true); closeDeck(true); closeResultDeck = null; };
}

function showResults(g) {
  const key = (store.room?.gameId || '') + ':' + g.results?.map((r) => r.gems ?? '').join(',');
  if (resultsShownFor === key) return;
  resultsShownFor = key;
  $$('.results-wrap').forEach((x) => x.remove());
  const canReplay = store.room?.seats.some((seat) => seat.userId === store.user.id && !seat.isBot);
  const myRow = g.results.find((r) => r.id === meId());
  const players = new Map(g.players.map((p) => [p.id, p]));
  const medal = (p) => (p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : p + '.');
  const wrap = h('div', { class: 'results-wrap' },
    h('div', { class: 'results' },
      h('div', { class: 'res-title' }, myRow?.place === 1 ? '👑 Ночь твоя' : '🕯 Рассвет'),
      h('p', { class: 'muted' }, g.endReason),
      document.documentElement.dataset.theme === 'kids' ? null : h('p', { class: 'lore' }, `«${proverb(g.round * 7 + g.players.length)}»`),
      myRow && myRow.place > 1 ? h('p', { class: 'res-cheer' }, ['Эта ночь не твоя. Следующая может стать твоей.', 'Достойно. В другой раз попробуй собрать Союз из одной расы 🤝', 'Хорошая партия. Легенды приносят много звёзд ⭐'][myRow.place % 3]) : null,
      podium(g),
      h('table', { class: 'table' },
        h('tr', {}, h('th', {}, ''), h('th', {}, 'Герой'), h('th', { title: 'Звёзды на картах' }, '⭐ карты'), h('th', { title: '+1 за нокаут' }, '🥊'), h('th', { title: '−2 за шрам' }, '🩸'), h('th', {}, 'Итого'), h('th', {}, '💎')),
        g.results.map((r) => h('tr', { class: r.id === meId() ? 'me' : '' },
          h('td', { class: 'medal' }, medal(r.place)),
          h('td', { class: 'res-player' }, r.name, players.get(r.id)?.finalDeck ? h('button', {
            type: 'button', class: 'btn btn-small result-deck-btn', 'aria-label': r === myRow ? 'Моя колода' : `Колода игрока ${r.name}`,
            onclick: (event) => showResultDeck(players.get(r.id), event.currentTarget),
          }, 'Колода') : null),
          h('td', {}, r.cards), h('td', {}, '+' + r.kills), h('td', {}, r.bumps), h('td', {}, h('b', {}, r.total)),
          h('td', {}, r.gems != null ? '+' + r.gems : '')))),
      resultTitles(g.results, myRow),
      myRow?.achievements?.length ? h('div', { class: 'res-ach' }, myRow.achievements.map((x) => h('span', { class: 'badge crown' }, `${x.icon} ${x.name} +${x.gems}💎`))) : null,
      h('div', { class: 'row gap center' },
        canReplay ? h('button', { class: 'btn btn-primary btn-big', onclick: () => send('room:rematch') }, '🔁 Сыграть ещё раз') : null,
        h('button', { class: 'btn', onclick: () => { wrap.remove(); resultsShownFor = null; leaveToMenu(); } }, 'В меню'),
        h('button', { class: 'btn btn-small', onclick: () => wrap.remove() }, 'Посмотреть стол'))));
  document.body.append(wrap);
  if (myRow?.place === 1) {
    confetti();
    [0, 500, 1000, 1600].forEach((t, i) => setTimeout(() => FX.burst(innerWidth * (0.2 + 0.2 * i), innerHeight * (0.25 + 0.1 * (i % 2)), { colors: ['#fff7ae', '#fde047', '#f472b6', '#60a5fa', '#4ade80'], count: 28, spread: 140, size: 9, shape: 'star', life: 1200 }), t));
  }
}

function podium(g) {
  const top = [...g.results].sort((a, b) => a.place - b.place).slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  return h('div', { class: 'podium' }, order.map((r) => {
    const p = g.players.find((x) => x.id === r.id);
    return h('div', { class: `pod pod-${r.place} ${r.id === meId() ? 'me' : ''}` },
      r.place === 1 ? h('div', { class: 'pod-crown' }, '👑') : null,
      h('div', { class: 'av-wrap', html: avatarHTML(p?.avatar, r.place === 1 ? 84 : 64) }),
      h('div', { class: 'pod-name' }, r.name),
      h('div', { class: 'pod-step' }, h('b', {}, r.place), h('span', {}, `⭐ ${r.total}`)));
  }));
}

function resultTitles(rows, myRow) {
  const best = (key, min = 1) => {
    const top = [...rows].sort((a, b) => (b.stats?.[key] || 0) - (a.stats?.[key] || 0))[0];
    return top && (top.stats?.[key] || 0) >= min ? top : null;
  };
  const titles = [
    ['dmgDealt', '🩸 Самый кровожадный', ['урона', 'урона', 'урона'], 5],
    ['healed', '🌿 Знахарь', ['вылечено', 'вылечено', 'вылечено'], 4],
    ['bought', '🛒 Скупщик', ['покупка', 'покупки', 'покупок'], 3],
    ['allies', '🤝 Побратим', ['союз', 'союза', 'союзов'], 2],
    ['cardsDestroyed', '🔥 Очищающий огнём', ['уничтожено', 'уничтожено', 'уничтожено'], 2],
    ['legends', '👑 Хранитель легенд', ['легенда', 'легенды', 'легенд'], 1],
  ].map(([k, t, unit, min]) => {
    const leader = best(k, min);
    if (!leader && !myRow) return null;
    const format = (r) => {
      const n = r.stats?.[k] ?? 0;
      return `${n} ${plural(n, ...unit)}`;
    };
    return h('div', { class: 'title-chip' }, h('b', {}, t),
      leader ? h('span', {}, `${leader.name} · ${format(leader)}`) : null,
      myRow ? h('span', { class: 'title-personal' }, `Ты · ${format(myRow)}`) : null);
  }).filter(Boolean);
  return titles.length ? h('div', { class: 'titles' }, titles) : null;
}

function confetti() {
  // dark theme: ash and embers drift down instead of coloured paper
  const colors = document.documentElement.dataset.theme === 'kids' ? ['#f59e0b', '#ec4899', '#22c55e', '#3b82f6', '#a855f7'] : ['#e6dcc6', '#8a8478', '#5a5650', '#c2402f', '#ffb070'];
  for (let i = 0; i < 80; i++) {
    const c = h('div', { class: 'confetti', style: { left: Math.random() * 100 + 'vw', background: colors[i % colors.length], animationDelay: Math.random() * 1.5 + 's', animationDuration: 2.5 + Math.random() * 2 + 's' } });
    document.body.append(c);
    setTimeout(() => c.remove(), 5000);
  }
}

void toast;
