// Balance simulator: node tools/sim.js [games] [players] [length]
import { createGame } from '../shared/engine.js';
import { autoStep } from '../shared/bot.js';
import { CARD_BY_ID } from '../shared/cards.js';

const games = +(process.argv[2] || 200);
const nPlayers = +(process.argv[3] || 4);
const length = process.argv[4] || 'normal';

const stats = { nights: [], rounds: [], turns: [], reasons: {}, winScore: [], kos: [], boughtWin: {}, bought: {}, raceWins: {}, errors: 0, seatWins: Array(nPlayers).fill(0) };

for (let g = 0; g < games; g++) {
  const players = Array.from({ length: nPlayers }, (_, i) => ({ id: 'p' + i, name: 'Бот' + i, isBot: true }));
  const s = createGame({ players, settings: { length }, seed: 1000 + g });
  const seatOrder = s.players.map((p) => p.id);
  let steps = 0;
  while (s.phase === 'playing' && steps < 60000) {
    steps++;
    try { autoStep(s); } catch (e) { stats.errors++; break; }
  }
  stats.rounds.push(s.round);
  stats.nights.push(s.night || 1);
  stats.turns.push(s.turnNo);
  stats.reasons[s.endReason] = (stats.reasons[s.endReason] || 0) + 1;
  const w = s.results[0];
  stats.winScore.push(w.total);
  stats.seatWins[seatOrder.indexOf(w.id)]++;
  stats.kos.push(s.players.reduce((a, p) => a + p.bumps, 0));
  // dominant race of winner
  const winner = s.players.find((p) => p.id === w.id);
  const races = {};
  for (const u of [...winner.deck, ...winner.hand, ...winner.discard, ...winner.played, ...winner.perms]) {
    const d = CARD_BY_ID[s.cards[u]];
    if (d.rarity === 'starter' || d.race === 'neutral') continue;
    races[d.race] = (races[d.race] || 0) + 1;
  }
  const top = Object.entries(races).sort((a, b) => b[1] - a[1])[0];
  if (top) stats.raceWins[top[0]] = (stats.raceWins[top[0]] || 0) + 1;
}
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(`games=${games} players=${nPlayers} length=${length}`);
console.log('avg rounds', avg(stats.rounds), 'min', Math.min(...stats.rounds), 'max', Math.max(...stats.rounds));
console.log('avg night', avg(stats.nights), 'max', Math.max(...stats.nights), 'reached night 2:', stats.nights.filter((n) => n > 1).length);
console.log('avg turns', avg(stats.turns));
console.log('avg win score', avg(stats.winScore), 'avg KOs', avg(stats.kos));
console.log('reasons', stats.reasons);
console.log('winner main race', stats.raceWins);
console.log('seat wins', stats.seatWins, 'errors', stats.errors);
