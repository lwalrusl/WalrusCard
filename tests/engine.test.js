import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, advance, P, def, scoreOf, viewFor, ownedCards, costOf, START_COINS, SHOP_SIZE } from '../shared/engine.js';
import { autoStep } from '../shared/bot.js';
import { CARDS, CARD_BY_ID } from '../shared/cards.js';
import { cardLines } from '../shared/text.js';

// random arena events are switched off in unit tests (they are tested on their own)
// the older rule tests play whole hands: no cast limit there (the limit has its own tests)
const mk = (n = 3, seed = 7, settings = {}) => {
  const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, hero: 'none' })), settings: { playLimit: 0, ...settings }, seed });
  s.allEvents = s.eventDeck; s.eventDeck = [];
  return s;
};

function giveHand(s, pid, ids) {
  const p = P(s, pid);
  p.discard.push(...p.hand.splice(0));
  p.hand = ids.map((id) => { const uid = 'x' + s.nextUid++; s.cards[uid] = id; return uid; });
  return [...p.hand];
}
// queue the given cards for a player and mark everyone ready -> resolve stage
function playRound(s, plays = {}) {
  for (const p of s.players) if (p.step === 'shop') assert.equal(applyAction(s, p.id, { type: 'leaveShop' }), null);
  for (const [pid, uids] of Object.entries(plays)) for (const u of uids) {
    const a = typeof u === 'string' ? { uid: u } : u;
    assert.equal(applyAction(s, pid, { type: 'play', ...a }), null);
  }
  for (const p of s.players) if (!p.ready) assert.equal(applyAction(s, p.id, { type: 'ready' }), null);
  assert.equal(s.stage, 'resolve');
}
// resolve until a choice is needed or the round is over
function resolve(s) {
  let g = 0;
  while (s.stage === 'resolve' && !s.pending && s.phase === 'playing' && g++ < 500) advance(s);
}

test('setup: starter decks, 5 in hand, own shop with a legend for everyone, 4 coins', () => {
  const s = mk(4);
  for (const p of s.players) {
    assert.equal(p.hand.length, 5);
    assert.equal(ownedCards(p).length, 10);
    assert.equal(p.hp, 20);
    assert.equal(p.coins, START_COINS);
    assert.equal(p.shop.filter(Boolean).length, SHOP_SIZE);
    assert.ok(p.shop.every((u) => def(s, u).type !== 'event'));
  }
  for (const p of s.players) assert.equal(def(s, p.legend).rarity, 'legendary');
  assert.equal(s.stage, 'prep');
  assert.ok(s.marketDeck.every((u) => def(s, u).type !== 'event'));
});

test('all cards have generated text and valid fields', () => {
  for (const c of CARDS) {
    const L = cardLines(c);
    assert.ok(Array.isArray(L.fx));
    assert.ok(typeof c.cost === 'number' && c.cost >= 0, c.id);
    for (const e of [...c.fx, ...c.ally, ...c.turn]) assert.ok(!cardLines({ ...c, fx: [e], ally: [], turn: [] }).fx[0].includes('undefined'), c.id + ' ' + e.op);
  }
});

test('Двойница repeats the last card once, even when it is a blank', () => {
  const s = mk();
  const [wand, blank, mirror] = giveHand(s, 'p0', ['wand', 'fizzle', 'f_mirror']);
  playRound(s, { p0: [{ uid: wand, target: 'p2' }, blank, mirror] });
  resolve(s);
  assert.equal(P(s, 'p1').hp, 20);
  assert.equal(P(s, 'p2').hp, 17);
  assert.equal(P(s, 'p0').coins, 2); // the wand and round income
  assert.equal(s.fx.filter((e) => e.kind === 'echo' && e.card === 'fizzle').length, 1);
});

test('Двойница echoes the main effect of a place played this round', () => {
  const s = mk();
  playRound(s, { p0: giveHand(s, 'p0', ['o_camp', 'f_mirror']) });
  resolve(s);
  assert.equal(P(s, 'p1').hp, 18);
  assert.equal(s.fx.filter((e) => e.kind === 'echo' && e.card === 'o_camp').length, 1);
});

test('Двойница counts resolved cards at the time of each echo', () => {
  const s = mk();
  const [warlord, mirror, coin] = giveHand(s, 'p0', ['o_warlord', 'f_mirror', 'coin']);
  playRound(s, { p0: [{ uid: warlord, target: 'p2' }, mirror, coin] });
  resolve(s);
  assert.equal(P(s, 'p2').hp, 14); // 2, then one hit of 4 at position 2
});

test('Эхо can repeat another Echo in the chain without skipping it', () => {
  const s = mk();
  const [wand, flute, mirror] = giveHand(s, 'p0', ['wand', 'e_flute', 'f_mirror']);
  playRound(s, { p0: [{ uid: wand, target: 'p2' }, flute, mirror] });
  resolve(s);
  assert.equal(P(s, 'p2').hp, 11);
  assert.deepEqual(s.fx.filter((e) => e.kind === 'echo').map((e) => e.card), ['wand', 'e_flute', 'wand']);
});

test('prep is simultaneous; resolution starts when everyone is ready', () => {
  const s = mk(3);
  const [a, b, c] = s.players;
  assert.ok(applyAction(s, b.id, { type: 'play', uid: b.hand[0] }), 'shop first');
  assert.equal(b.step, 'shop');
  assert.equal(applyAction(s, b.id, { type: 'leaveShop' }), null);
  assert.equal(b.step, 'play');
  assert.equal(b.coins, 0, 'coins burn when leaving the shop');
  assert.ok(applyAction(s, b.id, { type: 'buy', where: 'wild' }), 'no way back to the shop');
  applyAction(s, a.id, { type: 'leaveShop' });
  const coinOf = (p) => p.hand.find((u) => s.cards[u] === 'coin');
  assert.equal(applyAction(s, b.id, { type: 'play', uid: coinOf(b) }), null);
  assert.equal(applyAction(s, a.id, { type: 'play', uid: coinOf(a) }), null);
  assert.equal(b.queue.length, 1);
  assert.ok(applyAction(s, b.id, { type: 'unplay', uid: b.queue[0] }), 'picked cards cannot be taken back');
  assert.equal(b.hand.length, 4);
  applyAction(s, a.id, { type: 'ready' });
  assert.ok(applyAction(s, a.id, { type: 'play', uid: a.hand[0] }), 'ready players cannot act');
  applyAction(s, b.id, { type: 'ready' });
  assert.equal(s.stage, 'prep');
  applyAction(s, c.id, { type: 'ready' });
  assert.equal(s.stage, 'resolve');
  assert.ok(applyAction(s, c.id, { type: 'buy', where: 'wild' }), 'no buying during resolution');
});

test('coins from cards arrive next round; buying spends this round coins; leftovers burn', () => {
  const s = mk(2);
  const me = s.players[0];
  const hand = giveHand(s, me.id, ['coin', 'coin', 'coin', 'h_banker']);
  assert.equal(applyAction(s, me.id, { type: 'buy', where: 'wild' }), null); // 4 - 3
  assert.equal(me.coins, 1);
  playRound(s, { [me.id]: hand });
  assert.equal(me.coins, 0, 'unspent coins burn when ready');
  resolve(s);
  assert.equal(s.stage, 'prep');
  assert.equal(s.round, 2);
  assert.equal(me.coins, 7); // 1+1+1 + banker 3 + arena salary 1
  assert.equal(me.discount, 1);
  assert.equal(costOf(s, me, 'wild'), CARD_BY_ID.wild.cost - 1);
});

test('first player rotates; cards resolve round-robin starting with the first player', () => {
  const s = mk(3);
  assert.equal(s.firstIdx, 0);
  const order = [];
  const plays = {};
  for (const p of s.players) plays[p.id] = giveHand(s, p.id, ['coin', 'coin']);
  playRound(s, plays);
  while (s.stage === 'resolve') { advance(s); if (s.curIdx != null && s.stage === 'resolve') order.push(s.players[s.curIdx].id); }
  const ids = s.players.map((p) => p.id);
  assert.deepEqual(order.slice(0, 6), [ids[0], ids[1], ids[2], ids[0], ids[1], ids[2]]);
  assert.equal(s.firstIdx, 1, 'next round starts with the next player');
});

test('ally triggers when another card of the race is played this round (any order)', () => {
  const s = mk(2);
  const me = s.players[0];
  const hand = giveHand(s, me.id, ['h_guard', 'h_trader', 'coin']);
  playRound(s, { [me.id]: hand });
  resolve(s);
  // guard 1 + ally 1, trader 2 (+ally heal), coin 1, arena salary 1
  assert.equal(me.coins, 6);
  assert.equal(me.stats.allies, 2);
});

test('targets are chosen when the card is picked (3+ players), auto with 2', () => {
  const s2 = mk(2);
  const me2 = s2.players[0];
  playRound(s2, { [me2.id]: giveHand(s2, me2.id, ['o_bully']) });
  resolve(s2);
  assert.equal(s2.players[1].hp, 16);

  const s = mk(3);
  const me = s.players[0];
  const [bully] = giveHand(s, me.id, ['o_bully']);
  applyAction(s, me.id, { type: 'leaveShop' });
  assert.ok(applyAction(s, me.id, { type: 'play', uid: bully }), 'a target is required');
  assert.ok(applyAction(s, me.id, { type: 'play', uid: bully, target: me.id }), 'not yourself');
  const target = s.players[2].id;
  playRound(s, { [me.id]: [{ uid: bully, target }] });
  resolve(s);
  assert.equal(P(s, target).hp, 16);
  assert.equal(s.players[1].hp, 20);
});

test('shield absorbs, knockout gives bump + crown, respawn at 20', () => {
  const s = mk(2);
  const [me, foe] = s.players;
  foe.shield = 2; foe.shieldNew = 2; foe.hp = 3;
  playRound(s, { [me.id]: giveHand(s, me.id, ['o_ram']) }); // 6 dmg
  resolve(s);
  assert.equal(foe.bumps, 1);
  assert.equal(foe.hp, 20);
  assert.equal(s.crown, me.id);
  assert.equal(me.kills, 1);
  assert.equal(scoreOf(s, foe).bumps, -2);
  assert.ok(me.coins >= 1, 'crown pays +1 next round');
});

test('shield lasts until the end of the next round', () => {
  const s = mk(2);
  const me = s.players[0];
  playRound(s, { [me.id]: giveHand(s, me.id, ['d_shield']) });
  resolve(s);
  const sh = me.shield;
  assert.ok(sh > 0);
  playRound(s, {});
  resolve(s);
  assert.equal(me.shield, 0);
});

test('wand kill gives 2 extra cards next round', () => {
  const s = mk(2);
  const [me, foe] = s.players;
  foe.hp = 1;
  playRound(s, { [me.id]: giveHand(s, me.id, ['wand']) });
  resolve(s);
  assert.equal(me.hand.length, 7);
});

test('destroy target is picked with the card and removed during resolution', () => {
  const s = mk(2);
  const me = s.players[0];
  const [m, f] = giveHand(s, me.id, ['d_miner', 'fizzle']);
  playRound(s, { [me.id]: [{ uid: m, destroy: [f] }] });
  assert.ok(!me.hand.includes(f), 'set aside right away');
  assert.ok(ownedCards(me).includes(f));
  resolve(s);
  assert.ok(s.destroyed.includes(f));
  assert.ok(!ownedCards(me).includes(f));
});

test('places stay in play and work at the start of every resolution', () => {
  const s = mk(2);
  const me = s.players[0];
  const [pl] = giveHand(s, me.id, ['d_forge']);
  playRound(s, { [me.id]: [pl] });
  resolve(s);
  assert.ok(me.perms.includes(pl));
  playRound(s, {});
  resolve(s);
  assert.ok(me.perms.includes(pl));
  assert.ok(me.coins >= 1);
  assert.equal(ownedCards(me).filter((u) => u === pl).length, 1);
});

test('curse adds blot, hex discards a card at the next round start', () => {
  const s = mk(2);
  const [me, foe] = s.players;
  playRound(s, { [me.id]: giveHand(s, me.id, ['f_prank', 'f_witch']) });
  resolve(s);
  assert.equal(ownedCards(foe).filter((u) => s.cards[u] === 'blot').length, 1);
  assert.equal(foe.hand.length, 4);
  assert.equal(foe.hexed, 0);
});

test('refresh costs 1 coin and deals a new shop; freeze keeps the shop for the next round', () => {
  const s = mk(2);
  const [a, b] = s.players;
  const before = [...a.shop];
  assert.equal(applyAction(s, a.id, { type: 'refresh' }), null);
  assert.equal(a.coins, START_COINS - 1);
  assert.notDeepEqual(a.shop, before);
  const keep = [...b.shop];
  applyAction(s, b.id, { type: 'freeze' });
  const aShop = [...a.shop];
  playRound(s, {});
  resolve(s);
  assert.deepEqual(b.shop, keep, 'frozen shop kept');
  assert.equal(b.frozen, false, 'freeze lasts one round');
  assert.notDeepEqual(a.shop, aShop, 'unfrozen shop refreshes by itself');
  // shop cards are never lost: they go back to the deck
  const all = new Set([...s.marketDeck, ...a.shop, ...b.shop].filter(Boolean));
  assert.equal(all.size, s.marketDeck.length + a.shop.filter(Boolean).length + b.shop.filter(Boolean).length);
});

test('stash is a piggy bank: kept between rounds and spent when coins are short', () => {
  const s = mk(2);
  const me = s.players[0];
  playRound(s, { [me.id]: giveHand(s, me.id, ['s_fish']) });
  resolve(s);
  assert.equal(me.stash, 1);
  me.stash = 3; me.coins = 1;
  assert.equal(applyAction(s, me.id, { type: 'buy', where: 'wild' }), null); // 3 = 1 coin + 2 stash
  assert.equal(me.coins, 0);
  assert.equal(me.stash, 1);
  playRound(s, {});
  resolve(s);
  assert.equal(me.stash, 1, 'stash does not burn between rounds');
});

test('bots finish full games without errors for 2..5 players', () => {
  for (let n = 2; n <= 5; n++) {
    for (const length of ['short', 'normal']) {
      const s = mk(n, 100 + n, { length });
      let guard = 0;
      while (s.phase === 'playing' && guard++ < 60000) autoStep(s);
      assert.equal(s.phase, 'ended');
      assert.equal(s.results.length, n);
      const seen = new Set();
      for (const p of s.players) for (const u of ownedCards(p)) { assert.ok(!seen.has(u), 'dup ' + u); seen.add(u); }
    }
  }
});

test('view hides other hands, shops and queues', () => {
  const s = mk(3);
  applyAction(s, 'p1', { type: 'leaveShop' });
  applyAction(s, 'p1', { type: 'play', uid: P(s, 'p1').hand.find((u) => s.cards[u] === 'coin') });
  const v = viewFor(s, 'p0');
  for (const p of v.players) {
    if (p.id === 'p0') { assert.ok(Array.isArray(p.hand)); assert.ok(Array.isArray(p.shop)); }
    else { assert.equal(p.hand, null); assert.equal(p.shop, null); assert.equal(p.queue, null); assert.equal(p.coins, null); }
  }
  assert.equal(v.players.find((p) => p.id === 'p1').queueCount, 1);
});

test('heroes: tank hp, alchemist cauldron, merchant legend discount', () => {
  const s = createGame({ players: [{ id: 'a', name: 'A', hero: 'tank' }, { id: 'b', name: 'B', hero: 'alchemist' }, { id: 'c', name: 'C', hero: 'merchant' }], seed: 3 });
  assert.equal(P(s, 'a').hp, 26); assert.equal(P(s, 'a').maxHp, 30);
  assert.ok(ownedCards(P(s, 'b')).some((u) => s.cards[u] === 'n_cauldron'));
  const leg = P(s, 'c').legend;
  assert.equal(costOf(s, P(s, 'c'), leg), def(s, leg).cost - 2);
});

test('the tank revives with 24 health and the healer recovers up to 2 health at round start', () => {
  const s = mk(2);
  const tank = P(s, 'p0'), healer = P(s, 'p1');
  tank.hero = 'tank'; tank.maxHp = 30; tank.hp = 1;
  healer.hero = 'healer'; healer.hp = 15;
  playRound(s, { p1: giveHand(s, 'p1', ['wand', 'coin']) });
  advance(s);
  assert.equal(tank.bumps, 1);
  assert.equal(tank.hp, 24);
  resolve(s);
  assert.equal(healer.hp, 17);

  healer.hp = healer.maxHp - 1;
  playRound(s);
  resolve(s);
  assert.equal(healer.hp, healer.maxHp);
});

test('avatar codes are validated', async () => {
  const { parseAvatar } = await import('../shared/avatar.js');
  assert.deepEqual(parseAvatar('c:elf.flowers.4.2'), { kind: 'elf', hat: 'flowers', outfit: 4, hair: 2 });
  assert.equal(parseAvatar('c:dragon.crown.1.1'), null);
  assert.equal(parseAvatar('c:elf.crown.9.1'), null);
  assert.equal(parseAvatar('<script>'), null);
});

test('old saved states are migrated and keep working', async () => {
  const { migrateState } = await import('../shared/engine.js');
  const s = mk(2);
  // imitate an old turn-based snapshot
  delete s.stage; s.market = [...s.players[0].shop];
  for (const p of s.players) { delete p.stats.races; delete p.stash; delete p.turnPlayed; delete p.queue; p.shop = []; }
  migrateState(s);
  assert.equal(s.stage, 'prep');
  let guard = 0;
  while (s.phase === 'playing' && guard++ < 60000) autoStep(s);
  assert.equal(s.phase, 'ended');
});

test('sale event gives every player 1 coin off', () => {
  const s = mk(3);
  playRound(s, {}); resolve(s);
  // force the sale event at the next round start
  const sale = Object.keys(s.cards).find((u) => s.cards[u] === 'ev_sale');
  s.eventDeck = [sale];
  s.rng = 1; let tries = 0;
  // re-run round starts until the 60% roll hits (deterministic RNG)
  while (tries++ < 20) {
    const copy = JSON.parse(JSON.stringify(s));
    playRound(copy, {}); resolve(copy);
    if (copy.players.every((p) => p.discount === 1)) return;
    s.rng += 7;
  }
  assert.fail('sale never happened');
});

test('wild magic has no limit; picking the last card ends the prep automatically', () => {
  const s = mk(2);
  const me = s.players[0];
  me.coins = 30;
  for (let i = 0; i < 9; i++) assert.equal(applyAction(s, me.id, { type: 'buy', where: 'wild' }), null);
  applyAction(s, me.id, { type: 'leaveShop' });
  const [c1, c2] = giveHand(s, me.id, ['coin', 'coin']);
  applyAction(s, me.id, { type: 'play', uid: c1 });
  assert.equal(me.ready, false);
  applyAction(s, me.id, { type: 'play', uid: c2 });
  assert.equal(me.ready, true, 'empty hand = ready');
});

test('legend slot: bought legend leaves the slot empty, reroll returns it to the legend deck', () => {
  const s = mk(2);
  const me = s.players[0];
  me.coins = 20;
  const leg = me.legend;
  assert.equal(applyAction(s, me.id, { type: 'buy', where: 'legend' }), null);
  assert.equal(me.legend, null);
  assert.ok(me.discard.includes(leg));
  const other = s.players[1].legend;
  applyAction(s, s.players[1].id, { type: 'refresh' });
  assert.ok(s.legendDeck.includes(other));
  assert.notEqual(s.players[1].legend, null);
});

test('growth: arena rage, strength, golden merge, growing cards, vampire, echo, steal', async () => {
  const { arenaRage, roundIncome } = await import('../shared/engine.js');
  assert.equal(arenaRage(3), 0); assert.equal(arenaRage(4), 1); assert.equal(arenaRage(7), 2);
  assert.equal(roundIncome(1), 0); assert.equal(roundIncome(3), 2); assert.equal(roundIncome(9), 4);
  // golden: buying a card you already own merges the copies, numbers x2
  const s = mk(2);
  const [me, foe] = s.players;
  me.coins = 50;
  const id = s.cards[me.shop[0]];
  const twin = 'x' + s.nextUid++; s.cards[twin] = id; me.discard.push(twin);
  const bought = me.shop[0];
  assert.equal(applyAction(s, me.id, { type: 'buy', where: 'shop', idx: 0 }), null);
  assert.ok(s.gold[bought]);
  assert.ok(!ownedCards(me).includes(twin));
  // strength and rage add to attacks
  const s2 = mk(2);
  const [a, b] = s2.players;
  a.power = 2; s2.round = 4;
  playRound(s2, { [a.id]: giveHand(s2, a.id, ['o_bully']) });
  resolve(s2);
  assert.equal(b.hp, 20 - (4 + 2 + 1));
  // vampire heals by the damage dealt
  const s3 = mk(2);
  const [v, w] = s3.players;
  v.hp = 10;
  const uid = 'x' + s3.nextUid++; s3.cards[uid] = 'o_brute';
  v.hand = [uid];
  CARD_BY_ID.o_brute.fx[0].vamp = true;
  try { playRound(s3, { [v.id]: [uid] }); resolve(s3); } finally { delete CARD_BY_ID.o_brute.fx[0].vamp; }
  assert.equal(v.hp, 10 + (20 - w.hp));
});

// ---------- iteration 11 ----------
test('draw adds cards to the next round only', () => {
  const s = mk(2);
  const [scroll] = giveHand(s, 'p0', ['n_scroll']);
  const p = P(s, 'p0');
  assert.equal(applyAction(s, 'p0', { type: 'leaveShop' }), null);
  const before = p.deck.length + p.discard.length;
  assert.equal(applyAction(s, 'p0', { type: 'play', uid: scroll }), null);
  assert.equal(p.hand.length, 0);
  assert.equal(p.deck.length + p.discard.length, before);
  assert.equal(p.ready, true);
  playRound(s);
  advance(s);
  assert.equal(p.hand.length, 0);
  assert.equal(p.extraDraw, 2);
  resolve(s);
  assert.equal(s.round, 2);
  assert.equal(p.hand.length, 7);
  assert.equal(p.extraDraw, 0);
});

test('union and order draws add to the same next hand', () => {
  const s = mk(2);
  const [crow, fox, wolf] = giveHand(s, 'p0', ['bd_crow', 'b_fox', 'b_wolf']);
  const p = P(s, 'p0');
  playRound(s, { p0: [crow, fox, wolf] });
  assert.equal(p.hand.length, 0);
  resolve(s);
  assert.equal(p.hand.length, 7);
});

test('a Place and an omen grant extra cards in the round after their effects', () => {
  const s = mk(2);
  const [grove] = giveHand(s, 'p0', ['e_grove']);
  const omen = Object.keys(s.cards).find((u) => s.cards[u] === 'ev_sirin');
  assert.ok(omen);
  s.eventDeck = [omen];
  // Find a deterministic round transition in which this omen triggers.
  for (let seed = 1; seed <= 20; seed++) {
    const game = structuredClone(s);
    game.rng = seed;
    playRound(game, { p0: [grove] });
    resolve(game);
    const [p, q] = game.players;
    if (q.extraDraw !== 1) continue;
    assert.equal(p.hand.length, 5);
    assert.equal(q.hand.length, 5);
    playRound(game);
    advance(game);
    assert.equal(p.extraDraw, 2);
    resolve(game);
    assert.equal(game.round, 3);
    assert.equal(p.hand.length, 7);
    assert.equal(q.hand.length, 6);
    return;
  }
  assert.fail('draw omen never happened');
});

test('a draw already applied during preparation in an older save is not granted again', () => {
  const s = mk(2);
  const p = P(s, 'p0');
  const [scroll, grove] = giveHand(s, p.id, ['n_scroll', 'e_grove']);
  p.perms.push(p.hand.pop());
  delete s.deferredPlaceDraws;
  playRound(s, { p0: [scroll] });
  p.early[scroll] = { fx: true };
  resolve(s);
  assert.deepEqual(p.perms, [grove]);
  assert.equal(p.hand.length, 5);
});

test('empty shop deck starts a new night instead of ending the game', () => {
  const s = mk(2);
  s.marketDeck = [];
  playRound(s);
  resolve(s);
  assert.equal(s.phase, 'playing');
  assert.equal(s.night, 2);
  assert.ok(s.marketDeck.length > 0);
  assert.ok(s.log.some((l) => l.text.includes('Ночь 2')));
});

test('the game ends at dawn (last round of the length)', () => {
  const s = mk(2, 7, { length: 'short' });
  for (let r = 0; r < 12 && s.phase === 'playing'; r++) {
    for (const p of s.players) { p.hp = 20; p.shield = 0; }
    playRound(s); resolve(s);
  }
  assert.equal(s.phase, 'ended');
  assert.equal(s.round, 10);
});

test('final decks reveal every player’s cards and upgrades only after the match', () => {
  const s = mk(2);
  const [uid] = giveHand(s, 'p1', ['n_dragon']);
  s.gold[uid] = 1;
  s.growth[uid] = 3;
  s.bumpsLeft = 0;
  for (const viewer of ['p0', '__spectator__']) {
    assert.ok(viewFor(s, viewer).players.every((p) => p.finalDeck === undefined));
    assert.equal(viewFor(s, viewer).players[1].owned, null);
  }
  playRound(s);
  resolve(s);
  assert.equal(s.phase, 'ended');
  for (const viewer of ['p0', '__spectator__']) {
    const players = viewFor(s, viewer).players;
    for (const p of players) assert.equal(p.finalDeck.length, ownedCards(P(s, p.id)).length);
    assert.deepEqual(players[1].finalDeck.find((c) => c.uid === uid), { uid, id: 'n_dragon', g: 1, b: 3 });
  }
});

test('rot hurts past the shield at the start of rounds; ward turns it away; thorns hurt the attacker', () => {
  const s = mk(2);
  const [moss] = giveHand(s, 'p0', ['e_moss']);
  playRound(s, { p0: [moss] });
  resolve(s);
  const t = P(s, 'p1');
  // rot 2 was put; the new round started and it ate 2 hp (shield ignored), now rot 1
  assert.equal(t.rot, 1);
  assert.equal(t.hp, 18);
  t.ward = 1;
  const [moss2] = giveHand(s, 'p0', ['e_moss']);
  playRound(s, { p0: [moss2] });
  resolve(s);
  assert.equal(t.ward, 0, 'the charm was used up');
  // thorns
  const [bush] = giveHand(s, 'p1', ['e_briar']);
  const [bully] = giveHand(s, 'p0', ['o_bully']);
  const a = P(s, 'p0'); const hp0 = a.hp;
  s.firstIdx = s.players.findIndex((x) => x.id === 'p1');
  playRound(s, { p1: [bush], p0: [bully] });
  resolve(s);
  assert.ok(a.hp < hp0, 'attacker got hurt by thorns');
});

test('summon puts a token in the hand at once; tokens vanish after the round', () => {
  const s = mk(2);
  const [imps] = giveHand(s, 'p0', ['o_imps']);
  const p = P(s, 'p0');
  applyAction(s, 'p0', { type: 'leaveShop' });
  applyAction(s, 'p0', { type: 'play', uid: imps });
  assert.equal(p.hand.length, 1);
  const tok = p.hand[0];
  assert.equal(s.cards[tok], 'tk_imp');
  assert.equal(applyAction(s, 'p0', { type: 'play', uid: tok, target: 'p1' }), null);
  // the imp is a devil too: it completes the pack's union, which summons a second imp
  assert.equal(p.hand.length, 1);
  assert.equal(applyAction(s, 'p0', { type: 'play', uid: p.hand[0], target: 'p1' }), null);
  assert.equal(p.ready, true);
  applyAction(s, 'p1', { type: 'ready' });
  resolve(s);
  assert.ok(!ownedCards(p).some((u) => s.cards[u] === 'tk_imp'), 'token is gone');
});

test('Костомаха immediately summons Мертвяк against the selected target, even before a blank', () => {
  for (const tail of [[], ['fizzle']]) {
    const s = mk(3);
    const [coin, bones, ...blanks] = giveHand(s, 'p0', ['coin', 'dd_bones', ...tail]);
    P(s, 'p1').hp = 12;
    playRound(s, { p0: [coin, { uid: bones, target: 'p2' }, ...blanks] });
    resolve(s);
    assert.equal(P(s, 'p1').hp, 12);
    assert.equal(P(s, 'p2').hp, 17);
    assert.ok(s.fx.some((f) => f.kind === 'summon' && f.card === 'tk_skel' && f.immediate));
    assert.equal(ownedCards(P(s, 'p0')).some((u) => s.cards[u] === 'tk_skel'), false);
  }
});

test('Костомаха summons nothing if another spell is played after her', () => {
  const s = mk(2);
  const [bones, coin] = giveHand(s, 'p0', ['dd_bones', 'coin']);
  playRound(s, { p0: [bones, coin] });
  resolve(s);
  assert.equal(P(s, 'p1').hp, 20);
  assert.equal(s.fx.some((f) => f.kind === 'summon' && f.card === 'tk_skel'), false);
});

test('refreshing an empty shop deck brings fresh stock without waiting for the next round', () => {
  const s = mk(2);
  const p = P(s, 'p0');
  const previous = p.shop.slice();
  s.marketDeck = [];
  p.coins = 0;
  assert.equal(applyAction(s, p.id, { type: 'refresh' }), 'Нужна 1 🪙, чтобы обновить лавку');
  assert.equal(s.night, 1);
  assert.deepEqual(p.shop, previous);

  p.coins = 2;
  p.frozen = true;
  assert.equal(applyAction(s, p.id, { type: 'refresh' }), null);
  assert.equal(p.coins, 1);
  assert.equal(s.round, 1);
  assert.equal(s.night, 2);
  assert.equal(p.frozen, false);
  assert.ok(p.shop.every((uid) => uid && !previous.includes(uid)));
  assert.equal(applyAction(s, p.id, { type: 'refresh' }), null);
  assert.equal(s.night, 2);
});

test('discounts never make a card free', () => {
  const s = mk(2);
  const p = P(s, 'p0');
  p.discount = 9;
  assert.equal(costOf(s, p, 'wild'), 1);
});

// ---------- iteration 12: order and choice ----------
test('cast limit: at most 3 spells a round, the rest stay in the hand for next round', () => {
  const s = mk(2, 7, { playLimit: 3 });
  const p = P(s, 'p0');
  const cards = giveHand(s, 'p0', ['coin', 'coin', 'coin', 'h_trader', 'fizzle']);
  applyAction(s, 'p0', { type: 'leaveShop' });
  for (const u of cards.slice(0, 3)) assert.equal(applyAction(s, 'p0', { type: 'play', uid: u }), null);
  assert.ok(applyAction(s, 'p0', { type: 'play', uid: cards[3] }), 'fourth spell refused');
  assert.equal(applyAction(s, 'p0', { type: 'play', uid: cards[4] }), null, 'a blank does not count');
  assert.equal(p.ready, true, 'nothing castable left: ready by itself');
  applyAction(s, 'p1', { type: 'ready' });
  resolve(s);
  assert.ok(p.hand.includes(cards[3]), 'the trader stayed in the hand');
  assert.equal(p.hand.length, 5);
  assert.deepEqual(p.held, [cards[3]]);
});

test('order keywords: Зачин fires only first, Развязка only last, Цепь after the same race, Выдержка after a kept round', () => {
  const s = mk(2);
  const p = P(s, 'p0');
  const [candle, coin, wand] = giveHand(s, 'p0', ['candle', 'coin', 'wand']);
  playRound(s, { p0: [coin, candle, { uid: wand }] });
  resolve(s);
  // candle second: no bonus; wand last: +2 dmg → 3 + 2 = 5 to p1
  assert.equal(P(s, 'p1').hp, 20 - 5);
  assert.equal(p.coins, 1 + 1 + 1 + 1); // coin + candle (no Зачин) + wand + salary
  const s2 = mk(2);
  const p2 = P(s2, 'p0');
  const [c2, k2] = giveHand(s2, 'p0', ['candle', 'coin']);
  playRound(s2, { p0: [c2, k2] });
  resolve(s2);
  assert.equal(p2.coins, 2 + 1 + 1, 'candle first: +1');
  // chain
  const s3 = mk(2);
  const [a3, b3] = giveHand(s3, 'p0', ['sp_maiden', 'sp_maiden']);
  playRound(s3, { p0: [a3, b3] });
  resolve(s3);
  assert.equal(P(s3, 'p0').coins, 1 + 1 + 2 + 1, 'second serpent chains: +2');
  // held: a bundle kept for a round pays +2
  const s4 = mk(2, 7, { playLimit: 3 });
  const p4 = P(s4, 'p0');
  const [bundle] = giveHand(s4, 'p0', ['bundle']);
  playRound(s4, {});
  resolve(s4);
  assert.ok(p4.hand.includes(bundle) && p4.held.includes(bundle));
  playRound(s4, { p0: [bundle] });
  resolve(s4);
  assert.equal(p4.coins, 1 + 2 + 2, 'bundle + Выдержка + salary 2');
});

test('per-card damage counts only the cards resolved before it (and itself)', () => {
  const s = mk(2);
  const [war, c1, c2] = giveHand(s, 'p0', ['o_warlord', 'coin', 'coin']);
  playRound(s, { p0: [war, c1, c2] });
  resolve(s);
  assert.equal(P(s, 'p1').hp, 20 - 2, 'played first: 2 × 1');
  const t = mk(2);
  const [w2, d1, d2] = giveHand(t, 'p0', ['o_warlord', 'coin', 'coin']);
  playRound(t, { p0: [d1, d2, w2] });
  resolve(t);
  assert.equal(P(t, 'p1').hp, 20 - 6, 'played third: 2 × 3');
});

test('only part of the races take part in a game; the shop has no others', () => {
  const s = createGame({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], seed: 3 });
  assert.equal(s.races.length, 5);
  for (const u of s.marketDeck) { const d = def(s, u); assert.ok(d.race === 'neutral' || s.races.includes(d.race), d.id); }
});
