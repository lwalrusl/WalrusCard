import { CARD_BY_ID } from '../shared/cards.js';
import { isBalanceCard, ownedCards } from '../shared/engine.js';
import { HERO_BY_ID } from '../shared/heroes.js';

export const BALANCE_SCHEMA = 1;

export function matchBalance(game) {
  // An old snapshot has no complete history of offers or purchases.
  if (game.phase !== 'ended' || !game.results?.length || game.players.some((p) => !p.balance)) return null;

  const places = new Map(game.results.map((r) => [r.id, r.place]));
  const players = game.players.map((p) => {
    const control = p.balance.startedAsBot ? 'bot' : p.balance.assisted || p.isBot ? 'assisted' : 'human';
    const deck = new Set(ownedCards(p).map((uid) => game.cards[uid]).filter((id) => isBalanceCard(CARD_BY_ID[id])));
    const ids = new Set([...Object.keys(p.balance.cards), ...deck]);
    const cards = Object.fromEntries([...ids].map((id) => [id, { ...p.balance.cards[id], inDeck: deck.has(id) }]));
    return { control, hero: p.hero, won: places.get(p.id) === 1, cards };
  });
  const mode = players.every((p) => p.control === 'human') ? 'pvp' : players.every((p) => p.control === 'bot') ? 'bots' : 'mixed';
  return { schema: BALANCE_SCHEMA, mode, players };
}

const ratio = (count, total) => total ? count / total : null;
const cardTotals = (id) => ({
  id, name: CARD_BY_ID[id]?.name || id, offered: 0, affordable: 0, bought: 0, spent: 0, purchaseRounds: 0,
  buyerGames: 0, buyerWins: 0, deckGames: 0, deckWins: 0, played: 0, playedGames: 0, playedWins: 0,
});

export async function summarizeBalance(matches, { control = 'human', mode = 'all', seatCount } = {}) {
  const cards = new Map();
  const heroes = new Map();
  let matchesCount = 0, playerGames = 0, wins = 0;

  for await (const match of matches) {
    if (match.schema !== BALANCE_SCHEMA) continue;
    if (mode !== 'all' && match.mode !== mode) continue;
    if (seatCount && match.players.length !== seatCount) continue;
    const players = match.players.filter((p) => control === 'all' || p.control === control);
    if (!players.length) continue;
    matchesCount++;

    for (const p of players) {
      const win = Number(p.won);
      playerGames++;
      wins += win;
      const hero = p.hero || 'none';
      if (!heroes.has(hero)) heroes.set(hero, { id: hero, name: HERO_BY_ID[hero]?.name || (hero === 'none' ? 'Без героя' : hero), games: 0, wins: 0 });
      const h = heroes.get(hero);
      h.games++;
      h.wins += win;

      for (const [id, entry] of Object.entries(p.cards)) {
        if (!cards.has(id)) cards.set(id, cardTotals(id));
        const c = cards.get(id);
        for (const key of ['offered', 'affordable', 'bought', 'spent', 'purchaseRounds', 'played']) c[key] += entry[key] || 0;
        if (entry.bought) { c.buyerGames++; c.buyerWins += win; }
        if (entry.inDeck) { c.deckGames++; c.deckWins += win; }
        if (entry.played) { c.playedGames++; c.playedWins += win; }
      }
    }
  }

  return {
    matches: matchesCount, playerGames, wins, winRate: ratio(wins, playerGames),
    cards: [...cards.values()].map(({ spent, purchaseRounds, ...c }) => ({
      ...c, buyRate: ratio(c.bought, c.affordable), averagePrice: ratio(spent, c.bought), averagePurchaseRound: ratio(purchaseRounds, c.bought),
      buyerWinRate: ratio(c.buyerWins, c.buyerGames), deckWinRate: ratio(c.deckWins, c.deckGames), playedWinRate: ratio(c.playedWins, c.playedGames),
    })),
    heroes: [...heroes.values()].map((h) => ({ ...h, winRate: ratio(h.wins, h.games) })),
  };
}
