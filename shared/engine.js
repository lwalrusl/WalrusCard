// Authoritative game engine. Pure-ish: mutates a plain JSON state object.
//
// A ROUND has two stages; PREP is split per player into two steps:
//   1. PREP (everyone at the same time):
//      a) SHOP (лавка): buy cards from your OWN shop (+ shared Legends and Wild magic), refresh it for
//         1 coin, freeze it, then "leave the shop". Unspent coins burn. No way back to the shop.
//      b) PLAY (подготовка карт): pick cards from the hand for this round. Targets and other choices
//         are made right away when a card is picked. Picked cards cannot be taken back. Then "ready".
//   2. RESOLVE (розыгрыш): starting with the round's first player, queued cards resolve one at a time,
//      round-robin. Coins and bonus draws arrive next round. Then cleanup: discard, draw, next round.
// The first player rotates every round. In round 1 everyone has START_COINS.
import { CARD_BY_ID, STARTER_DECK, marketPool, legendPool, RARITIES, PLAYABLE_RACES, RACES_PER_GAME } from './cards.js';
import { HERO_BY_ID, HEROES, TANK_HP, HEALER_RECOVERY, FRIEND_ALLY_COINS } from './heroes.js';

export const START_HP = 20;
export const MAX_HP = 25;
export const HAND_SIZE = 5;
export const SHOP_SIZE = 5;
export const MARKET_SIZE = SHOP_SIZE;
export const LEGEND_SIZE = 3;
export const WILD_COUNT = 16;
export const BUMP_VP = -2;
export const KILL_VP = 1;
export const MAX_ROUNDS = 40;
export const START_COINS = 4;
export const REFRESH_COST = 1;
export const EVENT_CHANCE = 0.6;
export const KO_BOUNTY = 2;      // coins next round for a knockout
// The arena gets angrier: from round 4 every attack hits harder (+1 per 3 rounds).
export const arenaRage = (round) => (round >= 4 ? Math.floor((round - 1) / 3) : 0);
// Salary from the arena at the start of every round (round 1: START_COINS instead).
// rage of this very round: the final round (shop deck is empty) is extra fierce
export const rageOf = (state) => arenaRage(state.round) + (state.final ? 2 : 0);
export const roundIncome = (round) => (round <= 1 ? 0 : Math.min(round - 1, 4)); // chance of a "Переполох" at the start of rounds 2+

// The game ends when the scars run out or at dawn (the last round). An empty shop deck no longer ends it:
// the merchant brings new goods and a new night begins (dark cards join the shop from the second night).
export const LENGTHS = {
  short:  { name: 'Короткая', deckPerPlayer: 4,  deckBase: 6,  bumps: 3, rounds: 10 },
  normal: { name: 'Обычная',  deckPerPlayer: 6,  deckBase: 9,  bumps: 4, rounds: 14 },
  long:   { name: 'Длинная',  deckPerPlayer: 9,  deckBase: 13, bumps: 5, rounds: 18 },
};
// How many spells a player may cast per round (summoned tokens and blanks do not count). 0 = no limit.
export const PLAY_LIMIT = 0;
export const playLimit = (state) => state.settings?.playLimit ?? PLAY_LIMIT;
const counts = (state, u) => def(state, u).fx.length > 0 && !isToken(state, u);
export const castCount = (state, p) => p.queue.filter((u) => counts(state, u)).length;
// may the player still pick this card?
export function canCast(state, p, uid) {
  const lim = playLimit(state);
  return !lim || !counts(state, uid) || castCount(state, p) < lim;
}
// nothing left to pick: the limit is reached and only countable cards remain
const doneCasting = (state, p) => !p.hand.length || p.hand.every((u) => !canCast(state, p, u));
export const maxRounds = (state) => (LENGTHS[state.settings?.length] || LENGTHS.normal).rounds;
// Older saves marked an entire effect group after applying both draws and summons early.
const appliedEarly = (e, marker) => (marker && e.op === 'summon') || (marker === true && e.op === 'draw');
const isToken = (state, uid) => !!CARD_BY_ID[state.cards[uid]]?.token;

// ---------- RNG ----------
function rand(state) {
  // mulberry32
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(state, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- helpers ----------
export const def = (state, uid) => CARD_BY_ID[state.cards[uid]];
function newCard(state, id) {
  const uid = 'c' + state.nextUid++;
  state.cards[uid] = id;
  return uid;
}
export const P = (state, pid) => state.players.find((p) => p.id === pid);
// The player "in focus": who is resolving a card now, otherwise the round's first player.
export const current = (state) => state.players[state.stage === 'resolve' && state.curIdx != null ? state.curIdx : state.firstIdx || 0];
export const firstPlayer = (state) => state.players[state.firstIdx || 0];

function log(state, text, kind = 'info') {
  state.log.push({ t: state.seq, text, kind });
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
}
function fx(state, ev) {
  state.fxSeq = (state.fxSeq || 0) + 1;
  state.fx.push({ id: state.fxSeq, ...ev });
  if (state.fx.length > 60) state.fx.splice(0, state.fx.length - 60);
}

// ---------- setup ----------
export function createGame({ players, settings = {}, seed }) {
  const length = LENGTHS[settings.length] ? settings.length : 'normal';
  const L = LENGTHS[length];
  const state = {
    v: 2,
    seed: seed >>> 0,
    rng: seed >>> 0,
    nextUid: 1,
    night: 1,
    final: false,
    cards: {},
    settings: { length, turnTimer: settings.turnTimer ?? 0, playLimit: settings.playLimit ?? PLAY_LIMIT },
    phase: 'playing',
    stage: 'prep',
    deferredPlaceDraws: true,
    firstIdx: 0,
    curIdx: null,
    resolvePtr: 0,
    turnNo: 1,
    round: 1,
    seq: 0,
    players: [],
    marketDeck: [],
    eventDeck: [],
    legendDeck: [],
    legends: [],
    wildLeft: WILD_COUNT,
    destroyed: [],
    bumpsLeft: L.bumps * players.length,
    crown: null,
    pending: null,
    pile: [],
    gold: {},
    growth: {},
    queue: [],
    log: [],
    fx: [],
    endReason: null,
    results: null,
    turnStartedAt: Date.now(),
  };
  // only some races take part: every game has its own mix
  const all = PLAYABLE_RACES();
  const want = Array.isArray(settings.races) && settings.races.length ? settings.races.filter((r) => all.includes(r)) : null;
  state.races = want || shuffle(state, [...all]).slice(0, Math.min(RACES_PER_GAME, all.length));
  for (const pl of players) {
    const p = {
      id: pl.id, name: pl.name, isBot: !!pl.isBot, avatar: pl.avatar || 'a1', cardBack: pl.cardBack || 'back1',
      skins: pl.skins || {},
      hero: HERO_BY_ID[pl.hero] ? pl.hero : pl.hero === 'none' ? 'none' : null,
      botRace: pl.botRace || null,
      hp: START_HP, maxHp: MAX_HP, shield: 0, shieldNew: 0, deck: [], hand: [], discard: [], played: [], perms: [],
      queue: [], shop: [], legend: null, power: 0, frozen: false, ready: false, refreshes: 0, step: 'shop', choices: {}, doomed: [],
      coins: START_COINS, nextCoins: 0, discount: 0, nextDiscount: 0, extraDraw: 0, boughtThisTurn: 0,
      bumps: 0, kills: 0, hexed: 0, allyDone: [], turnPlayed: [], stash: 0, rot: 0, rotBy: null, thorns: 0, ward: 0, early: {},
      stats: { dmgDealt: 0, dmgTaken: 0, healed: 0, bought: 0, played: 0, cardsDestroyed: 0, legends: 0, allies: 0, races: {} },
      balance: { startedAsBot: !!pl.isBot, assisted: false, cards: {} },
    };
    if (!p.hero) p.hero = HEROES[Math.floor(rand(state) * HEROES.length)].id;
    if (p.botRace && !state.races.includes(p.botRace)) p.botRace = state.races[Math.floor(rand(state) * state.races.length)];
    const starter = [...STARTER_DECK];
    if (p.hero === 'alchemist') starter[starter.indexOf('coin')] = 'n_cauldron';
    if (p.hero === 'tank') { p.maxHp = TANK_HP.max; p.hp = TANK_HP.start; }
    p.deck = shuffle(state, starter.map((id) => newCard(state, id)));
    state.players.push(p);
  }
  // shuffle seating so host isn't always first
  shuffle(state, state.players);

  // shared market deck (feeds every player's own shop) and a separate event deck
  dealGoods(state);

  for (const p of state.players) {
    fillShop(state, p);
    drawCards(state, p, HAND_SIZE, true);
    recordShopOffers(state, p);
  }
  log(state, `Ночь началась. Раунд 1 — первым разыгрывает ${firstPlayer(state).name}. У всех по ${START_COINS} 🪙.`, 'turn');
  fx(state, { kind: 'round', round: 1, first: firstPlayer(state).id });
  return state;
}

// Fill the shared shop deck (and the omen and legend decks) with the goods of the current night.
function dealGoods(state) {
  const L = LENGTHS[state.settings.length] || LENGTHS.normal;
  const pool = [];
  const events = [];
  for (const c of marketPool(state.night, state.races)) {
    // dark cards are a bit more common on the night they arrive
    const copies = RARITIES[c.rarity].copies + ((c.night || 1) > 1 && (c.night || 1) === state.night ? 1 : 0);
    for (let i = 0; i < copies; i++) (c.type === 'event' ? events : pool).push(c.id);
  }
  shuffle(state, pool);
  const size = Math.min(pool.length, L.deckBase + (L.deckPerPlayer + SHOP_SIZE) * state.players.length);
  state.marketDeck.push(...pool.slice(0, size).map((id) => newCard(state, id)));
  if (state.eventDeck.length < 4) state.eventDeck.push(...shuffle(state, events.map((id) => newCard(state, id))));
  const inPlay = new Set(state.players.map((p) => p.legend && state.cards[p.legend]).filter(Boolean));
  const legends = legendPool(state.night, state.races).filter((c) => !inPlay.has(c.id) && !state.legendDeck.some((u) => state.cards[u] === c.id));
  state.legendDeck.push(...shuffle(state, legends.map((c) => newCard(state, c.id))));
}
// The shop deck ran dry: the merchant comes back with new goods. A new night begins.
function newNight(state) {
  state.night = (state.night || 1) + 1;
  dealGoods(state);
  const dark = marketPool(state.night, state.races).some((c) => (c.night || 1) === state.night);
  log(state, `🌒 Ночь ${state.night}. Торговец привёз новый товар${dark ? ' — в лавке появились тёмные карты' : ''}.`, 'event');
  fx(state, { kind: 'night', n: state.night, dark });
}

// ---------- deck ops ----------
function drawOne(state, p) {
  if (!p.deck.length) {
    if (!p.discard.length) return null;
    p.deck = shuffle(state, p.discard.splice(0));
  }
  const uid = p.deck.shift();
  p.hand.push(uid);
  return uid;
}
function drawCards(state, p, n, silent) {
  let got = 0;
  for (let i = 0; i < n; i++) if (drawOne(state, p)) got++;
  if (!silent && got) fx(state, { kind: 'draw', pid: p.id, n: got });
  return got;
}

// ---------- shops ----------
function fillShop(state, p) {
  p.shop = p.shop.filter(Boolean);
  while (p.shop.length < SHOP_SIZE && state.marketDeck.length) p.shop.push(state.marketDeck.shift());
  while (p.shop.length < SHOP_SIZE) p.shop.push(null);
  // one legend sits in every shop as the 6th card
  if (p.legend == null && state.legendDeck.length) p.legend = state.legendDeck.shift();
}
// Old shop cards go to the bottom of the shared deck, then the shop is dealt anew.
function rerollShop(state, p) {
  const old = p.shop.filter(Boolean);
  const oldLegend = p.legend;
  p.shop = []; p.legend = null;
  fillShop(state, p);
  if (oldLegend) state.legendDeck.push(oldLegend);
  state.marketDeck.push(...shuffle(state, old));
  // if the deck was short, the returned cards may fill the gaps
  if (p.shop.some((x) => !x)) fillShop(state, p);
}

export function isBalanceCard(card) {
  return !!card && !card.token && !['starter', 'curse', 'event'].includes(card.rarity);
}

function cardBalance(p, id) {
  if (!p.balance || !isBalanceCard(CARD_BY_ID[id])) return null;
  return p.balance.cards[id] ||= { offered: 0, affordable: 0, bought: 0, spent: 0, purchaseRounds: 0, played: 0 };
}

// One impression per slot when a player enters the shop or refreshes it.
// Wild magic is repeatable and has no comparable impression count.
function recordShopOffers(state, p) {
  for (const uid of [...p.shop, p.legend]) {
    if (!uid) continue;
    const stats = cardBalance(p, state.cards[uid]);
    if (!stats) continue;
    stats.offered++;
    if (wallet(p) >= costOf(state, p, uid)) stats.affordable++;
  }
}

function recordPurchase(state, p, id, cost) {
  const stats = cardBalance(p, id);
  if (!stats) return;
  stats.bought++;
  stats.spent += cost;
  stats.purchaseRounds += state.round;
}

// ---------- round flow ----------
function startRound(state) {
  const n = state.players.length;
  state.stage = 'prep';
  state.deferredPlaceDraws = true;
  state.firstIdx = (state.round - 1) % n;
  state.curIdx = null;
  state.turnStartedAt = Date.now();
  const first = firstPlayer(state);
  log(state, `— Раунд ${state.round}: подготовка. Первым разыгрывает ${first.name} —`, 'turn');
  if (roundIncome(state.round)) log(state, `💰 Жалованье капища: всем +${roundIncome(state.round)} 🪙.`);
  if (arenaRage(state.round) > arenaRage(state.round - 1)) {
    log(state, `🔥 Гнев капища растёт: каждая атака бьёт на +${arenaRage(state.round)} сильнее.`, 'event');
    fx(state, { kind: 'rage', n: arenaRage(state.round) });
  }
  fx(state, { kind: 'round', round: state.round, first: first.id });
  // shops (with their legend): refreshed unless frozen
  for (const p of state.players) {
    if (p.frozen) { p.frozen = false; fillShop(state, p); log(state, `❄️ ${p.name} сохранил свою лавку.`); }
    else rerollShop(state, p);
  }
  // dawn is near: this is the last round — make it count
  state.final = state.round >= maxRounds(state);
  if (state.final) {
    log(state, `🏁 Последний раунд: скоро рассвет. Капище в гневе — все атаки +${rageOf(state)}.`, 'event');
    fx(state, { kind: 'final', n: rageOf(state) });
  }
  // rot eats the cursed: damage past the shield, then the rot weakens by one
  for (const p of state.players) {
    if (!(p.rot > 0)) continue;
    const n = p.rot;
    p.rot = Math.max(0, p.rot - 1);
    log(state, `🦠 Гниль: ${p.name} теряет ${n} ❤️.`, 'dmg');
    damage(state, p, n, p.rotBy && p.rotBy !== p.id ? p.rotBy : null, 'Гниль', { pierce: true, noThorns: true });
    if (!p.rot) p.rotBy = null;
  }
  // money for this round: coins earned last round + crown + discounts
  for (const p of state.players) {
    p.coins = p.nextCoins; p.nextCoins = 0;
    p.discount = p.nextDiscount; p.nextDiscount = 0;
    p.ready = false; p.step = 'shop'; p.queue = []; p.choices = {}; p.turnPlayed = []; p.allyDone = []; p.refreshes = 0; p.boughtThisTurn = 0; p.early = {};
    if (state.crown === p.id) { p.coins += 1; log(state, `👑 ${p.name} получает +1 🪙 за Корону.`); }
    p.coins += roundIncome(state.round);
    if (p.hero === 'healer') heal(state, p, HEALER_RECOVERY);
  }
  // a random event now and then
  if (state.round > 1 && state.eventDeck.length && rand(state) < EVENT_CHANCE) {
    const uid = state.eventDeck.shift();
    const d = def(state, uid);
    log(state, `🌒 Знамение: «${d.name}». ${d.flavor || ''}`, 'event');
    fx(state, { kind: 'event', card: d.id });
    resolveEvent(state, d);
    state.destroyed.push(uid);
  }
  // hex: discard random cards from the fresh hand
  for (const p of state.players) {
    if (p.hexed > 0 && p.hand.length) {
      for (let i = 0; i < p.hexed && p.hand.length; i++) {
        const idx = Math.floor(rand(state) * p.hand.length);
        const uid = p.hand.splice(idx, 1)[0];
        p.discard.push(uid);
        log(state, `🔮 Сглаз: ${p.name} сбрасывает «${def(state, uid).name}».`);
      }
    }
    p.hexed = 0;
  }
  for (const p of state.players) recordShopOffers(state, p);
}

// Everyone is ready: lock in the queues and start resolving.
function startResolution(state) {
  state.stage = 'resolve';
  state.pile = [];
  state.resolvePtr = state.firstIdx;
  state.curIdx = null;
  state.turnStartedAt = Date.now();
  for (const p of state.players) { p.turnPlayed = [...p.queue]; p.resolvedN = 0; p.hurt = 0; }
  log(state, `— Розыгрыш. Карты играются по очереди, начиная с ${firstPlayer(state).name} —`, 'turn');
  fx(state, { kind: 'stage', stage: 'resolve' });
  // places on the table work first, in seat order from the first player
  const n = state.players.length;
  for (let k = 0; k < n; k++) {
    const p = state.players[(state.firstIdx + k) % n];
    for (const uid of p.perms) {
      const d = def(state, uid);
      for (const e of d.turn) {
        // A round restored from an older save already got its Place draws during preparation.
        if (e.op === 'draw' && !state.deferredPlaceDraws) continue;
        state.queue.push({ e, pid: p.id, src: uid, race: d.race, mult: state.gold[uid] ? 2 : 1 });
      }
    }
  }
}

// One resolution step: finish queued effects, else resolve the next card round-robin, else end the round.
// Returns true if something happened. The server calls this on a timer; tests/sims call it in a loop.
export function advance(state) {
  if (state.phase !== 'playing' || state.stage !== 'resolve' || state.pending) return false;
  if (state.queue.length) { runQueue(state); return true; }
  const n = state.players.length;
  for (let k = 0; k < n; k++) {
    const i = (state.resolvePtr + k) % n;
    const p = state.players[i];
    if (!p.queue.length) continue;
    state.curIdx = i;
    state.resolvePtr = (i + 1) % n;
    resolveCard(state, p, p.queue.shift());
    return true;
  }
  endRound(state);
  return true;
}

function endRound(state) {
  for (const p of state.players) {
    // Unplayed cards stay in the hand («выдержка»); blanks, curses and tokens do not linger
    const keep = p.hand.filter((u) => def(state, u).fx.length && !isToken(state, u)).slice(0, HAND_SIZE);
    const drop = p.hand.filter((u) => !keep.includes(u));
    p.hand = keep;
    p.discard.push(...drop, ...p.played.splice(0), ...p.queue.splice(0), ...p.doomed.splice(0));
    // summoned tokens vanish with the night
    for (const u of p.discard.filter((x) => isToken(state, x))) { p.discard.splice(p.discard.indexOf(u), 1); state.destroyed.push(u); }
    p.held = [...keep];
    p.choices = {}; p.thorns = 0; p.early = {};
    drawCards(state, p, Math.max(0, HAND_SIZE - p.hand.length) + p.extraDraw, true);
    p.extraDraw = 0;
    // shields last until the end of the next round
    p.shield = Math.min(p.shield, p.shieldNew); p.shieldNew = 0;
    p.turnPlayed = []; p.allyDone = [];
  }
  state.pending = null; state.queue = []; state.curIdx = null;
  if (state.bumpsLeft <= 0) return finish(state, 'Шрамы кончились — ночь подходит к концу.');
  if (state.round >= maxRounds(state) || state.round >= MAX_ROUNDS) return finish(state, 'Рассвет. Колдуны расходятся до следующей ночи.');
  state.round++;
  state.turnNo++;
  if (state.marketDeck.length === 0) newNight(state);
  startRound(state);
}

// ---------- targeting ----------
function foes(state, pid) { return state.players.filter((x) => x.id !== pid); }
function neighbors(state, pid) {
  const n = state.players.length;
  const i = state.players.findIndex((x) => x.id === pid);
  const l = state.players[(i - 1 + n) % n], r = state.players[(i + 1) % n];
  const res = [];
  if (l.id !== pid) res.push(l);
  if (r.id !== pid && r.id !== l.id) res.push(r);
  return res;
}
function extreme(list, cmp) {
  if (!list.length) return [];
  const best = list.reduce((a, b) => (cmp(b.hp, a.hp) ? b : a)).hp;
  return list.filter((x) => x.hp === best);
}
// returns array of targets or null when a choice is needed
function resolveTargets(state, pid, to, choice) {
  switch (to) {
    case 'self': return [P(state, pid)];
    case 'all': case 'others': return foes(state, pid);
    case 'neighbors': return neighbors(state, pid);
    case 'strongest': return extreme(foes(state, pid), (a, b) => a > b).slice(0, 1);
    case 'weakest': return extreme(foes(state, pid), (a, b) => a < b).slice(0, 1);
    case 'choose': {
      const f = foes(state, pid);
      if (f.length === 1) return f;
      if (choice && f.some((x) => x.id === choice)) return [P(state, choice)];
      // no stored choice (old save): hit the most wounded foe
      return extreme(f, (a, b) => a < b).slice(0, 1);
    }
    default: return [];
  }
}

// ---------- damage ----------
function damage(state, target, n, srcPid, srcName, opt = {}) {
  state.lastDealt = 0;
  if (n <= 0) return false;
  let rest = n;
  if (target.shield > 0 && !opt.pierce) {
    const ab = Math.min(target.shield, rest);
    target.shield -= ab; rest -= ab;
    target.shieldNew = Math.min(target.shieldNew || 0, target.shield);
    if (ab) fx(state, { kind: 'block', pid: target.id, n: ab });
  }
  if (rest <= 0) {
    log(state, `🛡️ ${target.name} блокирует удар${srcName ? ` «${srcName}»` : ''}.`);
    return false;
  }
  target.hp -= rest;
  state.lastDealt = rest;
  if (state.stage === 'resolve') target.hurt = (target.hurt || 0) + rest;
  target.stats.dmgTaken += rest;
  const src = srcPid ? P(state, srcPid) : null;
  if (src && src.id !== target.id) src.stats.dmgDealt += rest;
  fx(state, { kind: 'dmg', pid: target.id, n: rest, from: srcPid || null });
  log(state, `💥 ${target.name} получает ${rest} урона${srcName ? ` («${srcName}»)` : ''}.`, 'dmg');
  // thorns: whoever struck the target gets hurt back (thorns never trigger thorns)
  const thorns = target.thorns || 0;
  const ko = target.hp <= 0;
  if (ko) knockout(state, target, src);
  if (thorns > 0 && src && src.id !== target.id && !opt.noThorns) {
    log(state, `🌵 Шипы ${target.name} ранят ${src.name}.`);
    fx(state, { kind: 'thorns', pid: src.id, from: target.id, n: thorns });
    damage(state, src, thorns, target.id, 'Шипы', { noThorns: true });
  }
  return ko;
}

function knockout(state, target, killer) {
  target.bumps++;
  state.bumpsLeft--;
  target.hp = target.hero === 'tank' ? TANK_HP.revive : START_HP;
  target.shield = 0; target.shieldNew = 0; target.rot = 0; target.rotBy = null;
  target.discard.push(...target.perms.splice(0));
  if (target.power) log(state, `💪 ${target.name} теряет Силу.`);
  target.power = 0;
  fx(state, { kind: 'ko', pid: target.id, by: killer ? killer.id : null });
  if (killer && killer.id !== target.id) {
    killer.kills++;
    killer.nextCoins += KO_BOUNTY;
    state.crown = killer.id;
    log(state, `💀 ${target.name} повержен. ${killer.name} забирает Корону 👑 и трофей +${KO_BOUNTY} 🪙.`, 'ko');
  } else {
    log(state, `💀 ${target.name} повержен.`, 'ko');
  }
  log(state, `${target.name} получает Шрам и встаёт с ${target.hp} ❤️. Шрамов осталось: ${Math.max(0, state.bumpsLeft)}.`);
}

function heal(state, p, n) {
  const before = p.hp;
  p.hp = Math.min(p.maxHp || MAX_HP, p.hp + n);
  const d = p.hp - before;
  if (d > 0) { p.stats.healed += d; fx(state, { kind: 'heal', pid: p.id, n: d }); }
}

function gainCard(state, p, id) {
  p.discard.push(newCard(state, id));
}

// ---------- effects ----------
// A charm (Оберег) turns away one curse, hex or rot aimed at its owner.
function warded(state, t, what) {
  if (!(t.ward > 0)) return false;
  t.ward--;
  log(state, `🧿 Оберег ${t.name} отводит ${what}.`);
  fx(state, { kind: 'ward', pid: t.id });
  return true;
}
function addRot(state, t, n, byPid) {
  if (warded(state, t, 'гниль')) return;
  t.rot = (t.rot || 0) + n; t.rotBy = byPid || t.rotBy;
  fx(state, { kind: 'rot', pid: t.id, n: t.rot, from: byPid || null });
  log(state, `🦠 ${t.name}: гниль ${t.rot}.`);
}
// Loot: the top cards of the shop deck go to the player's discard for free.
function loot(state, p, n) {
  let got = 0;
  for (let i = 0; i < n && state.marketDeck.length; i++) {
    const uid = state.marketDeck.shift();
    goldenMerge(state, p, uid);
    p.discard.push(uid); got++;
    log(state, `🛒 ${p.name} добывает «${def(state, uid).name}».`, 'buy');
    fx(state, { kind: 'loot', pid: p.id, card: state.cards[uid] });
  }
  return got;
}
function giveToken(state, p, id) {
  const uid = newCard(state, id);
  p.hand.push(uid);
  fx(state, { kind: 'summon', pid: p.id, card: id });
  return uid;
}
function scheduleDraw(state, p, n) {
  p.extraDraw += n;
  fx(state, { kind: 'draw', pid: p.id, n, next: true });
  log(state, `🃏 ${p.name} возьмёт ещё ${n} в следующем раунде.`);
}
function resolveEvent(state, d) {
  for (const e of d.fx) {
    switch (e.op) {
      case 'rotAll': for (const p of state.players) addRot(state, p, e.n, null); break;
      case 'rotTop': { const t = extreme(state.players, (a, b) => a > b)[0]; if (t) addRot(state, t, 1, null); break; }
      case 'wardAll': for (const p of state.players) { p.ward = (p.ward || 0) + e.n; fx(state, { kind: 'ward', pid: p.id, n: e.n, gain: true }); } break;
      case 'powerReset': for (const p of state.players) p.power = 0; break;
      case 'curseAll': for (const p of state.players) if (!warded(state, p, 'порчу')) { gainCard(state, p, 'blot'); fx(state, { kind: 'curse', pid: p.id }); } break;
      case 'coinsAll': for (const p of state.players) { p.coins += e.n; fx(state, { kind: 'coins', pid: p.id, n: e.n }); } break;
      case 'taxAll': for (const p of state.players) p.coins = Math.max(0, p.coins - e.n); break;
      case 'thornsAll': for (const p of state.players) { p.thorns = (p.thorns || 0) + e.n; fx(state, { kind: 'thorns', pid: p.id, n: e.n, gain: true }); } break;
      case 'drawAll': for (const p of state.players) scheduleDraw(state, p, e.n); break;
      case 'lootAll': for (const p of state.players) loot(state, p, e.n); break;
      case 'summonAll': for (const p of state.players) giveToken(state, p, e.id); break;
      case 'dmgAll': for (const p of state.players) damage(state, p, e.n, null, d.name); break;
      case 'healAll': for (const p of state.players) heal(state, p, e.n); break;
      case 'breakShields': for (const p of state.players) { p.shield = 0; p.shieldNew = 0; } break;
      case 'gainWildAll': for (const p of state.players) gainCard(state, p, 'wild'); break;
      case 'stashAll': for (const p of state.players) { p.stash = (p.stash || 0) + e.n; fx(state, { kind: 'stash', pid: p.id, n: e.n }); } break;
      case 'saleCurrent': { const p = firstPlayer(state); p.discount += e.n; log(state, `🏷️ ${p.name} (первый в раунде) покупает на ${e.n} 🪙 дешевле.`); break; }
      case 'saleAll': for (const p of state.players) p.discount += e.n; log(state, `🏷️ Все покупают на ${e.n} 🪙 дешевле в этом раунде.`); break;
      case 'powerAll': for (const p of state.players) { p.power = (p.power || 0) + e.n; fx(state, { kind: 'power', pid: p.id, n: e.n }); } break;
      case 'hexAll': for (const p of state.players) { p.hexed = Math.min(2, (p.hexed || 0) + 1); fx(state, { kind: 'hex', pid: p.id }); } break;
      case 'dmg': {
        const t = extreme(state.players, (a, b) => a > b)[0];
        if (t) damage(state, t, e.n, null, d.name);
        break;
      }
      case 'heal': {
        const t = extreme(state.players, (a, b) => a < b)[0];
        if (t) { heal(state, t, e.n); log(state, `✨ ${t.name} лечится на ${e.n}.`); }
        break;
      }
    }
  }
}

// cards of a race played by p this round (the whole queue counts, not just the ones resolved so far)
function raceCount(state, p, race) {
  return p.turnPlayed.filter((u) => def(state, u).race === race).length;
}

function gainCoins(state, p, n) {
  if (!n) return;
  p.nextCoins += n;
  fx(state, { kind: 'coins', pid: p.id, n, next: true });
}

// Executes one effect. Returns 'wait' if a choice is required (state.pending set).
function scaleE(e, k) {
  if (k === 1) return e;
  return { ...e, n: e.n != null ? e.n * k : e.n, onKill: e.onKill ? e.onKill.map((x) => scaleE(x, k)) : undefined };
}
function execEffect(state, item) {
  const { pid, src, race } = item;
  const e = scaleE(item.e, item.mult || 1);
  const ch = (src && P(state, pid).choices[src]) || {};
  const choice = item.target ?? ch.target;
  const p = P(state, pid);
  const srcName = src ? def(state, src).name : CARD_BY_ID[item.card]?.name || '';
  switch (e.op) {
    case 'coins': gainCoins(state, p, e.n); return;
    case 'draw': scheduleDraw(state, p, e.n); return;
    case 'heal': heal(state, p, e.n); return;
    case 'shield': p.shield += e.n; p.shieldNew = (p.shieldNew || 0) + e.n; fx(state, { kind: 'shield', pid, n: e.n }); return;
    case 'discount': p.nextDiscount += e.n; log(state, `🏷️ ${p.name}: скидка ${e.n} 🪙 в следующем раунде.`); return;
    case 'stash': p.stash = (p.stash || 0) + e.n; fx(state, { kind: 'stash', pid, n: e.n }); return;
    case 'gainWild': gainCard(state, p, 'wild'); return;
    case 'coinsPerRace': gainCoins(state, p, e.n * raceCount(state, p, race)); return;
    case 'dmg': case 'dmgPerRace': case 'dmgPerCard': {
      const targets = resolveTargets(state, pid, e.to, choice);
      // «за каждую карту»: only the cards you resolved before this one (and itself) — play it late
      let n = e.op === 'dmg' ? e.n : e.op === 'dmgPerCard' ? e.n * ((item.idx ?? p.turnPlayed.length - 1) + 1) : e.n * raceCount(state, p, race);
      // Месть: stronger if you were hurt earlier in this resolution
      if (e.revenge && (p.hurt || 0) > 0) n += e.revenge;
      if (p.hero === 'archer' && e.to === 'choose') n += 1;
      // growing cards, Strength and the arena's rage make attacks on enemies stronger
      if (e.to !== 'self' && n > 0) n += (item.grow || 0) + (p.power || 0) + rageOf(state);
      for (const t of targets) {
        const killed = damage(state, t, e.exec && t.hp <= 10 && t.id !== pid ? n * 2 : n, pid, srcName);
        if (e.vamp && state.lastDealt && t.id !== pid) heal(state, p, state.lastDealt);
        if (killed && e.onKill && t.id !== pid) {
          for (const k of [...e.onKill].reverse()) state.queue.unshift({ e: k, pid, src, race, mult: item.mult });
        }
      }
      return;
    }
    case 'power': p.power = (p.power || 0) + e.n; fx(state, { kind: 'power', pid, n: e.n }); log(state, `💪 ${p.name}: Сила +${e.n} (все атаки сильнее на ${p.power}).`); return;
    case 'grow': {
      state.growth[src] = (state.growth[src] || 0) + e.n;
      fx(state, { kind: 'grow', pid, n: state.growth[src], card: state.cards[src] });
      log(state, `📈 «${srcName}» растёт: теперь +${state.growth[src]} 💥.`);
      return;
    }
    case 'steal': {
      const targets = resolveTargets(state, pid, e.to || 'choose', choice);
      for (const t of targets) {
        const took = Math.min(e.n, t.nextCoins + (t.stash || 0));
        const fromNext = Math.min(took, t.nextCoins);
        t.nextCoins -= fromNext; t.stash -= took - fromNext;
        p.nextCoins += took;
        if (took) { fx(state, { kind: 'steal', pid, from: t.id, n: took }); log(state, `💰 ${p.name} крадёт у ${t.name} ${took} 🪙.`); }
      }
      return;
    }
    case 'echo': {
      // repeat the previous spell of this round (its main effects)
      const idx = p.turnPlayed.indexOf(src);
      const playedIdx = p.played.indexOf(src);
      const prev = idx >= 0 ? p.turnPlayed[idx - 1] : p.played[playedIdx - 1];
      if (!prev) return;
      const pd = def(state, prev);
      log(state, `🔁 Эхо повторяет «${pd.name}».`);
      fx(state, { kind: 'echo', pid, card: pd.id });
      for (const x of [...pd.fx].reverse()) state.queue.unshift({ e: x, pid, src: prev, race: pd.race, mult: state.gold[prev] ? 2 : 1, grow: state.growth[prev] || 0, idx: item.idx ?? Math.max(0, p.resolvedN - 1) });
      return;
    }
    case 'rot': for (const t of resolveTargets(state, pid, e.to || 'choose', choice)) addRot(state, t, e.n, pid); return;
    case 'thorns': p.thorns = (p.thorns || 0) + e.n; fx(state, { kind: 'thorns', pid, n: e.n, gain: true }); log(state, `🌵 ${p.name}: шипы ${p.thorns} до конца раунда.`); return;
    case 'ward': p.ward = (p.ward || 0) + e.n; fx(state, { kind: 'ward', pid, n: e.n, gain: true }); log(state, `🧿 ${p.name}: оберег ${p.ward}.`); return;
    case 'loot': loot(state, p, e.n); return;
    case 'summon': {
      // During resolution the summoned token acts at once, using the prepared target if there is one.
      const td = CARD_BY_ID[e.id];
      log(state, `👻 ${p.name} призывает «${td.name}»: жетон срабатывает сразу.`);
      fx(state, { kind: 'summon', pid, card: e.id, immediate: true });
      for (const x of [...td.fx].reverse()) state.queue.unshift({ e: x, pid, src: null, race: td.race, card: e.id, target: choice });
      return;
    }
    case 'curse': case 'hex': {
      const targets = resolveTargets(state, pid, e.to, choice);
      for (const t of targets) {
        if (warded(state, t, e.op === 'curse' ? 'порчу' : 'сглаз')) continue;
        if (e.op === 'curse') {
          gainCard(state, t, 'blot');
          fx(state, { kind: 'curse', pid: t.id, from: pid });
          log(state, `🕸️ На ${t.name} наведена Порча («${srcName}»).`);
        } else {
          t.hexed = Math.min(2, t.hexed + 1);
          fx(state, { kind: 'hex', pid: t.id, from: pid });
          log(state, `🔮 ${t.name} под сглазом.`);
        }
      }
      return;
    }
    case 'destroy': {
      // the card was picked (and set aside) when this spell was prepared
      const pick = (ch.destroy || []).shift();
      const i = pick ? p.doomed.indexOf(pick) : -1;
      if (i < 0) return;
      p.doomed.splice(i, 1);
      const choice = pick;
      state.destroyed.push(choice);
      p.stats.cardsDestroyed++;
      fx(state, { kind: 'destroy', pid, card: state.cards[choice] });
      log(state, `🔥 ${p.name} сжигает «${def(state, choice).name}».`);
      return;
    }
  }
}

function runQueue(state) {
  while (!state.pending && state.queue.length && state.phase === 'playing') {
    const item = state.queue.shift();
    execEffect(state, item);
  }
}

// A queued card comes to life during the resolve stage.
function resolveCard(state, p, uid) {
  const d = def(state, uid);
  if (d.type === 'place') p.perms.push(uid);
  else p.played.push(uid);
  if (d.race !== 'neutral' && d.rarity !== 'starter') { p.stats.races ||= {}; p.stats.races[d.race] = (p.stats.races[d.race] || 0) + 1; }
  p.stats.played++;
  const balance = cardBalance(p, d.id);
  if (balance) balance.played++;
  fx(state, { kind: 'play', pid: p.id, card: d.id, uid });
  state.pile.push({ pid: p.id, uid });
  log(state, `${p.name} разыгрывает «${d.name}».`, 'play');
  const mult = state.gold[uid] ? 2 : 1, grow = state.growth[uid] || 0;
  const early = p.early?.[uid] || {};
  const idx = p.resolvedN || 0;
  p.resolvedN = idx + 1;
  for (const e of d.fx) if (!appliedEarly(e, early.fx)) state.queue.push({ e, pid: p.id, src: uid, race: d.race, mult, grow, idx });
  // order keywords: Зачин (first), Развязка (last), Цепь (after a card of the same race), Выдержка (kept from last round)
  const on = orderTriggers(state, p, uid, idx, p.turnPlayed);
  for (const k of ORDER_KEYS) {
    if (!on[k]) continue;
    log(state, `${ORDER_NAMES[k]} «${d.name}».`, 'ally');
    fx(state, { kind: 'trigger', what: k, pid: p.id, card: d.id });
    for (const e of d[k]) if (!appliedEarly(e, early[k])) state.queue.push({ e, pid: p.id, src: uid, race: d.race, mult, grow, idx });
  }
  // Союз: another card of the same race is played this round (before or after)
  if (d.race !== 'neutral' && d.ally.length && !p.allyDone.includes(uid)) {
    const same = p.turnPlayed.some((u) => u !== uid && def(state, u).race === d.race);
    if (same) {
      p.allyDone.push(uid);
      p.stats.allies++;
      log(state, `🤝 Союз «${d.name}».`, 'ally');
      fx(state, { kind: 'ally', pid: p.id, card: d.id });
      for (const e of d.ally) if (!appliedEarly(e, early.ally)) state.queue.push({ e, pid: p.id, src: uid, race: d.race, mult, grow });
      if (p.hero === 'friend') state.queue.push({ e: { op: 'coins', n: FRIEND_ALLY_COINS }, pid: p.id, src: uid, race: d.race });
    }
  }
  runQueue(state);
}

// Which order keywords fire for the card at position idx of the player's line-up for this round.
export const ORDER_KEYS = ['first', 'last', 'chain', 'held'];
export const ORDER_NAMES = { first: '🌅 Зачин', last: '🌘 Развязка', chain: '🔗 Цепь', held: '⏳ Выдержка' };
export function orderTriggers(state, p, uid, idx, list) {
  const d = def(state, uid);
  const prev = idx > 0 ? list[idx - 1] : null;
  return {
    first: d.first.length > 0 && idx === 0,
    last: d.last.length > 0 && !list.slice(idx + 1).some((u) => def(state, u).fx.length > 0),
    chain: d.chain.length > 0 && d.race !== 'neutral' && !!prev && def(state, prev).race === d.race,
    held: d.held.length > 0 && (p.held || []).includes(uid),
  };
}

// ---------- prep actions ----------
export function costOf(state, p, uid) {
  const base = uid === 'wild' ? CARD_BY_ID.wild.cost : def(state, uid).cost;
  const heroDisc = p.hero === 'merchant' && uid !== 'wild' && def(state, uid).rarity === 'legendary' ? 2 : 0;
  // discounts never make a card free (free Wild magic could be bought forever)
  return Math.max(base > 0 ? 1 : 0, base - p.discount - heroDisc);
}
// money available: coins first, then the "Запас" piggy bank
export const wallet = (p) => p.coins + (p.stash || 0);
function pay(p, cost) {
  const fromCoins = Math.min(p.coins, cost);
  p.coins -= fromCoins;
  p.stash -= cost - fromCoins;
}

// What a card asks for when it is picked: a target (an enemy) and/or cards to destroy.
export function choiceNeeds(state, p, uid) {
  const d = def(state, uid);
  const all = [...d.fx, ...d.ally, ...d.first, ...d.last, ...d.chain, ...d.held, ...d.fx.flatMap((e) => e.onKill || [])];
  const f = foes(state, p.id);
  const target = all.some((e) => e.to === 'choose') && f.length > 1 ? f.map((x) => x.id) : null;
  const nd = d.fx.filter((e) => e.op === 'destroy').length;
  const opts = nd ? [...p.hand.filter((u) => u !== uid), ...p.discard] : [];
  return { target, destroy: nd && opts.length ? { n: Math.min(nd, opts.length), options: opts } : null };
}
// Simple automatic choices (timeouts and "play all"): hit the most wounded foe, destroy only junk.
export function autoChoices(state, p, uid) {
  const need = choiceNeeds(state, p, uid);
  const res = { target: null, destroy: [] };
  if (need.target) {
    const opts = need.target.map((id) => P(state, id));
    res.target = opts.reduce((a, b) => (b.hp + b.shield < a.hp + a.shield ? b : a)).id;
  }
  if (need.destroy) {
    const junk = need.destroy.options.filter((u) => ['blot', 'fizzle'].includes(state.cards[u]));
    res.destroy = junk.slice(0, need.destroy.n);
  }
  return res;
}

function queueCard(state, p, uid, a = {}) {
  const i = p.hand.indexOf(uid);
  if (i < 0) return 'Нет такой карты в руке';
  if (!canCast(state, p, uid)) return `За раунд можно сыграть не больше ${playLimit(state)} карт. Остальные останутся в руке.`;
  const need = choiceNeeds(state, p, uid);
  const ch = { target: null, destroy: [] };
  if (need.target) {
    if (!need.target.includes(a.target)) return 'Выбери, на кого направить заклинание';
    ch.target = a.target;
  }
  if (need.destroy && Array.isArray(a.destroy)) {
    const list = [...new Set(a.destroy)];
    if (list.length > need.destroy.n || list.some((u) => !need.destroy.options.includes(u))) return 'Неверная карта для уничтожения';
    ch.destroy = list;
  }
  p.hand.splice(p.hand.indexOf(uid), 1);
  // cards picked for destruction are set aside right away (destroyed when the spell resolves)
  for (const u of ch.destroy) {
    let k = p.hand.indexOf(u);
    if (k >= 0) p.hand.splice(k, 1);
    else { k = p.discard.indexOf(u); p.discard.splice(k, 1); }
    p.doomed.push(u);
  }
  p.choices[uid] = ch;
  p.queue.push(uid);
  instantSummons(state, p, uid);
  return null;
}
// Tokens from guaranteed effects can be picked during preparation.
function instantSummons(state, p, uid) {
  p.early ||= {};
  const d = def(state, uid);
  const tokens = [];
  const collect = (u, group, effects) => {
    if (p.early[u]?.[group]) return;
    const summons = effects.filter((e) => e.op === 'summon');
    if (!summons.length) return;
    (p.early[u] ||= {})[group] = 'summon';
    const count = state.gold[u] ? 2 : 1;
    for (let i = 0; i < count; i++) for (const e of summons) tokens.push(e.id);
  };
  collect(uid, 'fx', d.fx);
  if (d.race !== 'neutral' && p.queue.some((u) => u !== uid && def(state, u).race === d.race)) {
    for (const u of p.queue) {
      const du = def(state, u);
      if (du.race === d.race) collect(u, 'ally', du.ally);
    }
  }
  const on = orderTriggers(state, p, uid, p.queue.length - 1, p.queue);
  for (const k of ['first', 'chain', 'held']) if (on[k]) collect(uid, k, d[k]);
  for (const id of tokens) { giveToken(state, p, id); log(state, `👻 ${p.name} призывает «${CARD_BY_ID[id].name}».`); }
}

// Buying a card you already own merges the two copies into one golden card with double numbers.
function goldenMerge(state, p, uid) {
  const id = state.cards[uid];
  const twin = [...p.discard, ...p.deck].find((u) => u !== uid && state.cards[u] === id && !state.gold[u]);
  if (!twin) return;
  for (const pile of [p.discard, p.deck]) { const i = pile.indexOf(twin); if (i >= 0) pile.splice(i, 1); }
  state.destroyed.push(twin);
  state.gold[uid] = true;
  if (state.growth[twin]) state.growth[uid] = state.growth[twin];
  p.stats.golden = (p.stats.golden || 0) + 1;
  fx(state, { kind: 'golden', pid: p.id, card: id });
  log(state, `⭐ ${p.name}: две «${def(state, uid).name}» сливаются в золотую карту — все числа ×2.`, 'ally');
}

export function buyCard(state, pid, where, idx) {
  const p = P(state, pid);
  if (where === 'wild') {
    const cost = costOf(state, p, 'wild');
    if (wallet(p) < cost) return 'Не хватает монет';
    pay(p, cost); p.boughtThisTurn++;
    gainCard(state, p, 'wild');
    p.stats.bought++;
    recordPurchase(state, p, 'wild', cost);
    fx(state, { kind: 'buy', pid, card: 'wild', where: 'wild' });
    log(state, `🛒 ${p.name} покупает «Дикая магия».`, 'buy');
    return null;
  }
  if (where === 'legend') idx = 0;
  const row = where === 'legend' ? { 0: p.legend } : p.shop;
  const uid = row[idx];
  if (!uid) return 'Пустое место';
  const cost = costOf(state, p, uid);
  if (wallet(p) < cost) return 'Не хватает монет';
  pay(p, cost); p.boughtThisTurn++;
  if (where === 'legend') p.stats.legends++;
  goldenMerge(state, p, uid);
  if (where === 'legend') p.legend = null; else row[idx] = null;
  p.discard.push(uid);
  p.stats.bought++;
  recordPurchase(state, p, state.cards[uid], cost);
  fx(state, { kind: 'buy', pid, card: state.cards[uid], uid, where, idx });
  log(state, `🛒 ${p.name} покупает «${def(state, uid).name}» за ${cost} 🪙.`, 'buy');
  return null;
}

function refreshShop(state, p) {
  if (wallet(p) < REFRESH_COST) return 'Нужна 1 🪙, чтобы обновить лавку';
  if (!state.marketDeck.length) newNight(state);
  pay(p, REFRESH_COST);
  p.frozen = false;
  p.refreshes++;
  rerollShop(state, p);
  recordShopOffers(state, p);
  fx(state, { kind: 'refresh', pid: p.id });
  return null;
}

function leaveShop(state, p) {
  if (p.step !== 'shop') return 'Ты уже ушёл из лавки';
  p.step = 'play';
  p.coins = 0; // unspent coins burn (the piggy bank stays)
  return null;
}
function setReady(state, p) {
  if (p.step === 'shop') leaveShop(state, p);
  p.ready = true;
  p.step = 'ready';
  if (state.players.every((x) => x.ready)) startResolution(state);
  return null;
}

// Main entry: apply an action from a player. Returns error string or null.
export function applyAction(state, pid, a) {
  if (state.phase !== 'playing') return 'Игра окончена';
  const p = P(state, pid);
  if (!p || !a) return 'Нет такого игрока';
  if (a.type === 'choose') return 'Сейчас нечего выбирать';
  if (state.stage !== 'prep') return 'Идёт розыгрыш — смотри, чем кончится.';
  if (p.ready) return 'Ты уже готов — ждём остальных';
  const inShop = p.step === 'shop';
  const shopOnly = { buy: 1, refresh: 1, freeze: 1, leaveShop: 1 };
  const playOnly = { play: 1, queue: 1, playAll: 1 };
  if (shopOnly[a.type] && !inShop) return 'Лавка уже закрыта до следующего раунда';
  if (playOnly[a.type] && inShop) return 'Сначала загляни в лавку и выйди из неё';
  state.seq++;
  switch (a.type) {
    case 'play': case 'queue': { const e = queueCard(state, p, a.uid, a); if (!e && doneCasting(state, p)) setReady(state, p); return e; }
    case 'unplay': return 'Выбранную карту уже не вернуть';
    case 'playAll': {
      // Summoned tokens can enter the hand along the way and are played too.
      for (let guard = 0; p.hand.length && guard < 40; guard++) {
        const uid = [...p.hand].filter((u) => canCast(state, p, u)).sort((x, y) => playPriority(state, x) - playPriority(state, y))[0];
        if (!uid || queueCard(state, p, uid, autoChoices(state, p, uid))) break;
      }
      if (doneCasting(state, p)) setReady(state, p);
      return null;
    }
    case 'buy': return buyCard(state, pid, a.where === 'market' ? 'shop' : a.where, a.idx);
    case 'refresh': return refreshShop(state, p);
    case 'freeze': p.frozen = !p.frozen; return null;
    case 'leaveShop': return leaveShop(state, p);
    case 'ready': case 'endTurn': return setReady(state, p);
    default: return 'Неизвестное действие';
  }
}

function playPriority(state, uid) {
  const d = def(state, uid);
  if (d.type === 'place') return 0;
  if (d.fx.length === 0) return 9;
  if (d.fx.some((e) => e.op === 'draw')) return 1;
  if (d.fx.some((e) => e.op === 'destroy')) return 8;
  if (d.fx.some((e) => e.op === 'dmg' || e.op === 'curse' || e.op === 'hex')) return 2;
  return 4;
}

// ---------- migration of saved states (older snapshots) ----------
export function migrateState(state) {
  for (const p of state.players) {
    p.stats ||= {};
    for (const k of ['dmgDealt', 'dmgTaken', 'healed', 'bought', 'played', 'cardsDestroyed', 'legends', 'allies']) p.stats[k] ??= 0;
    p.stats.races ||= {};
    p.turnPlayed ||= [];
    p.allyDone ||= [];
    p.perms ||= [];
    p.stash ??= 0;
    p.maxHp ??= MAX_HP;
    p.boughtThisTurn ??= 0;
    p.queue ||= [];
    p.shop ||= [];
    p.frozen ??= false;
    p.ready ??= false;
    p.refreshes ??= 0;
    p.nextCoins ??= 0;
    p.nextDiscount ??= 0;
    p.extraDraw ??= 0;
    p.shieldNew ??= 0;
    p.choices ||= {};
    p.legend ??= null;
    p.power ??= 0;
    p.doomed ||= [];
    p.early ||= {};
    p.rot ??= 0; p.thorns ??= 0; p.ward ??= 0; p.rotBy ??= null; p.held ||= []; p.resolvedN ??= 0; p.hurt ??= 0;
    p.step ||= p.ready ? 'ready' : 'shop';
  }
  state.pile ||= [];
  state.gold ||= {};
  state.growth ||= {};
  state.pending = null;
  if (state.legends?.some(Boolean)) { state.legendDeck.push(...state.legends.filter(Boolean)); }
  state.legends = [];
  for (const p of state.players) if (!p.balance && !p.legend && state.legendDeck.length) p.legend = state.legendDeck.shift();
  state.fx ||= [];
  state.log ||= [];
  state.eventDeck ||= [];
  if (!state.stage) {
    // a game saved by the old turn-based engine: convert it into a fresh round
    state.stage = 'prep';
    state.firstIdx = state.turnIdx || 0;
    state.queue = []; state.pending = null;
    for (const p of state.players) {
      p.discard.push(...p.played.splice(0));
      if (!p.shop.length) fillShop(state, p);
      if (p.hand.length < HAND_SIZE) drawCards(state, p, HAND_SIZE - p.hand.length, true);
      p.coins = Math.max(p.coins, START_COINS);
    }
    if (state.market) { state.marketDeck.push(...state.market.filter(Boolean)); delete state.market; }
  }
  state.night ??= 1;
  state.races ||= null;
  state.firstIdx ??= 0;
  state.resolvePtr ??= state.firstIdx;
  return state;
}

// ---------- scoring ----------
export function ownedCards(p) {
  return [...p.deck, ...p.hand, ...p.discard, ...p.played, ...p.perms, ...(p.queue || []), ...(p.doomed || [])];
}
export function scoreOf(state, p) {
  const cardsVp = ownedCards(p).reduce((s, u) => s + def(state, u).vp, 0);
  const killVp = p.kills * (KILL_VP + (p.hero === 'archer' ? 1 : 0));
  return {
    cards: cardsVp,
    kills: killVp,
    bumps: p.bumps * BUMP_VP,
    total: cardsVp + killVp + p.bumps * BUMP_VP,
  };
}

function finish(state, reason) {
  state.phase = 'ended';
  state.endReason = reason;
  state.pending = null; state.queue = [];
  const rows = state.players.map((p) => ({ id: p.id, name: p.name, isBot: p.isBot, ...scoreOf(state, p), hp: p.hp, bumpsN: p.bumps, killsN: p.kills, stats: p.stats }));
  rows.sort((a, b) => b.total - a.total || a.bumpsN - b.bumpsN || b.hp - a.hp);
  rows.forEach((r, i) => (r.place = i + 1));
  state.results = rows;
  log(state, `🏁 Конец игры: ${reason} Победитель — ${rows[0].name}.`, 'end');
  fx(state, { kind: 'end' });
}

// ---------- views ----------
const cardRef = (state, u) => (u ? { uid: u, id: state.cards[u], ...(state.gold?.[u] ? { g: 1 } : {}), ...(state.growth?.[u] ? { b: state.growth[u] } : {}) } : null);
export function viewFor(state, viewerId) {
  const me = viewerId;
  const revealQueues = state.stage === 'resolve';
  const players = state.players.map((p) => {
    const own = p.id === me;
    return {
      id: p.id, name: p.name, isBot: p.isBot, avatar: p.avatar, cardBack: p.cardBack, skins: p.skins,
      rot: p.rot || 0, thorns: p.thorns || 0, ward: p.ward || 0,
      power: p.power || 0, hp: p.hp, maxHp: p.maxHp || MAX_HP, hero: p.hero, stash: p.stash || 0, shield: p.shield,
      coins: own ? p.coins : null, nextCoins: own || revealQueues ? p.nextCoins : null, discount: own ? p.discount : 0,
      boughtThisTurn: p.boughtThisTurn, bumps: p.bumps, kills: p.kills, hexed: p.hexed,
      ready: p.ready, step: p.step, frozen: own ? p.frozen : false, extraDraw: own ? p.extraDraw : 0,
      handCount: p.hand.length, deckCount: p.deck.length, discardCount: p.discard.length, queueCount: p.queue.length,
      hand: own ? p.hand.map((u) => ({ ...cardRef(state, u), ...((p.held || []).includes(u) ? { held: 1 } : {}) })) : null,
      queue: own ? p.queue.map((u) => ({ ...cardRef(state, u), target: p.choices[u]?.target || null, destroy: (p.choices[u]?.destroy || []).map((x) => state.cards[x]) })) : null,
      shop: own ? p.shop.map((u) => cardRef(state, u)) : null,
      legend: own ? cardRef(state, p.legend) : null,
      canGold: own ? [...new Set([...p.deck, ...p.discard].filter((u) => !state.gold?.[u]).map((u) => state.cards[u]))] : null,
      played: p.played.map((u) => cardRef(state, u)),
      perms: p.perms.map((u) => cardRef(state, u)),
      discardTop: p.discard.length ? state.cards[p.discard[p.discard.length - 1]] : null,
      allyDone: own ? p.allyDone : [],
      score: scoreOf(state, p).total,
      owned: own ? countIds(state, ownedCards(p)) : null,
      ...(state.phase === 'ended' ? { finalDeck: ownedCards(p).map((u) => cardRef(state, u)) } : {}),
      discardList: own ? p.discard.map((u) => cardRef(state, u)) : null,
      playedRaces: (own || revealQueues ? p.turnPlayed : []).map((u) => def(state, u).race),
    };
  });
  return {
    phase: state.phase, stage: state.stage, turnNo: state.turnNo, round: state.round,
    first: firstPlayer(state).id,
    current: state.stage === 'resolve' && state.curIdx != null ? state.players[state.curIdx].id : null,
    order: state.players.map((_, k) => state.players[(state.firstIdx + k) % state.players.length].id),
    players,
    playLimit: playLimit(state),
    marketDeckCount: state.marketDeck.length, legendDeckCount: state.legendDeck.length,
    bumpsLeft: state.bumpsLeft, crown: state.crown,
    refreshCost: REFRESH_COST,
    rage: rageOf(state), final: !!state.final, income: roundIncome(state.round + 1),
    night: state.night || 1, maxRounds: maxRounds(state), races: state.races || null,
    pile: (state.pile || []).map((x) => ({ pid: x.pid, uid: x.uid, id: state.cards[x.uid], g: state.gold?.[x.uid] ? 1 : 0, b: state.growth?.[x.uid] || 0, target: P(state, x.pid).choices[x.uid]?.target || null })),
    pending: null, log: state.log.slice(-60), fx: state.fx.slice(-30),
    settings: state.settings, endReason: state.endReason, results: state.results,
    turnStartedAt: state.turnStartedAt, now: Date.now(),
  };
}
function countIds(state, uids) {
  const m = {};
  for (const u of uids) m[state.cards[u]] = (m[state.cards[u]] || 0) + 1;
  return m;
}
