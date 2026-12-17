import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAction, advance, costOf, createGame, maxRounds, migrateState, P, viewFor } from '../shared/engine.js';
import { matchBalance, summarizeBalance } from '../server/balance.js';

const start = () => createGame({
  players: [{ id: 'u1', name: 'Человек', hero: 'merchant' }, { id: 'b1', name: 'Бот', hero: 'tank', isBot: true }],
  settings: { length: 'short' }, seed: 11,
});

function finishRound(game) {
  for (const p of game.players) if (!p.ready) assert.equal(applyAction(game, p.id, { type: 'ready' }), null);
  while (game.stage === 'resolve' && game.phase === 'playing') advance(game);
}

test('records fresh and frozen shop offers and counts only successful purchases', () => {
  const game = start();
  const me = P(game, 'u1');
  const totals = (field) => Object.values(me.balance.cards).reduce((n, c) => n + c[field], 0);
  const initial = [...me.shop, me.legend].filter(Boolean);
  assert.equal(totals('offered'), initial.length);
  assert.equal(totals('affordable'), initial.filter((uid) => costOf(game, me, uid) <= me.coins).length);
  assert.equal(applyAction(game, me.id, { type: 'buy', where: 'legend' }), 'Не хватает монет');
  assert.equal(totals('bought'), 0);

  assert.equal(applyAction(game, me.id, { type: 'refresh' }), null);
  const refreshed = [...me.shop, me.legend].filter(Boolean);
  assert.equal(totals('offered'), initial.length + refreshed.length);
  assert.equal(totals('affordable'), [...initial.filter((uid) => costOf(game, me, uid) <= me.coins + 1),
    ...refreshed.filter((uid) => costOf(game, me, uid) <= me.coins)].length);

  assert.equal(applyAction(game, me.id, { type: 'buy', where: 'wild' }), null);
  assert.equal(me.balance.cards.wild.bought, 1);
  assert.equal(me.balance.cards.wild.offered, 0);
  assert.equal(me.balance.cards.wild.spent, 3);
  assert.equal(applyAction(game, me.id, { type: 'freeze' }), null);
  game.eventDeck = [];
  finishRound(game);
  assert.equal(game.round, 2);
  assert.deepEqual([...me.shop, me.legend].filter(Boolean), refreshed);
  assert.equal(totals('offered'), initial.length + refreshed.length * 2);
  assert.equal('balance' in viewFor(game, me.id).players[0], false);
});

test('records the actual hero, final deck and resolved cards without player names', async () => {
  const game = start();
  const me = P(game, 'u1');
  const uid = 'test-wild';
  game.cards[uid] = 'wild';
  me.hand.push(uid);
  game.round = maxRounds(game);
  assert.equal(applyAction(game, me.id, { type: 'leaveShop' }), null);
  assert.equal(applyAction(game, me.id, { type: 'play', uid }), null);
  finishRound(game);

  const match = matchBalance(game);
  const human = match.players.find((p) => p.control === 'human');
  assert.equal(match.mode, 'mixed');
  assert.equal(human.hero, 'merchant');
  assert.equal(human.won, game.results.find((r) => r.id === me.id).place === 1);
  assert.equal(human.cards.wild.played, 1);
  assert.equal(human.cards.wild.inDeck, true);
  assert.equal(human.cards.coin, undefined);
  assert.doesNotMatch(JSON.stringify(match), /Человек|Бот|u1/);
  const restored = migrateState(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(matchBalance(restored), match);
  delete restored.players[0].balance;
  assert.equal(matchBalance(restored), null);
});

test('keeps win rates and purchase denominators separate for humans, assisted players and bots', async () => {
  const match = { schema: 1, mode: 'mixed', players: [
    { control: 'human', hero: 'tank', won: true, cards: { h_guard: { offered: 4, affordable: 2, bought: 2, spent: 4, purchaseRounds: 6, played: 3, inDeck: true } } },
    { control: 'bot', hero: 'archer', won: false, cards: { h_guard: { offered: 1, affordable: 1, bought: 1 } } },
    { control: 'assisted', hero: 'tank', won: false, cards: { h_guard: { played: 2, inDeck: true } } },
  ] };
  const human = await summarizeBalance([match]);
  assert.equal(human.playerGames, 1);
  const card = human.cards[0];
  assert.deepEqual([card.bought, card.buyRate, card.deckGames, card.playedGames, card.buyerWinRate, card.averagePurchaseRound], [2, 1, 1, 1, 1, 3]);
  assert.deepEqual([human.heroes[0].games, human.heroes[0].wins], [1, 1]);

  const all = await summarizeBalance([match], { control: 'all', seatCount: 3 });
  assert.equal(all.cards[0].buyRate, 1);
  assert.equal(all.cards[0].deckWinRate, 0.5);
  assert.equal(all.cards[0].playedWinRate, 0.5);
  assert.equal(all.heroes.find((h) => h.id === 'tank').winRate, 0.5);
  assert.equal((await summarizeBalance([match], { control: 'assisted' })).winRate, 0);
  assert.equal((await summarizeBalance([match], { control: 'bot' })).heroes[0].id, 'archer');
  assert.equal((await summarizeBalance([match], { mode: 'pvp' })).matches, 0);
  assert.equal((await summarizeBalance([match], { seatCount: 2 })).matches, 0);
});
