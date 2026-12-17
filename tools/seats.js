// Per-seat fairness stats: node tools/seats.js [players] [games]
import { createGame, scoreOf } from '../shared/engine.js';
import { autoStep } from '../shared/bot.js';

const n = +(process.argv[2] || 4), games = +(process.argv[3] || 200);
const agg = Array.from({ length: n }, () => ({ wins: 0, bumps: 0, kills: 0, cards: 0, total: 0, dmgTaken: 0, bought: 0 }));
for (let g = 0; g < games; g++) {
  const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'B' + i, isBot: true })), seed: 5000 + g });
  const seat = s.players.map((p) => p.id);
  while (s.phase === 'playing') autoStep(s);
  s.players.forEach((p, i) => {
    const sc = scoreOf(s, p); const a = agg[i];
    a.bumps += p.bumps; a.kills += p.kills; a.cards += sc.cards; a.total += sc.total; a.dmgTaken += p.stats.dmgTaken; a.bought += p.stats.bought;
  });
  agg[seat.indexOf(s.results[0].id)].wins++;
}
console.table(agg.map((a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, k === 'wins' ? v : +(v / games).toFixed(2)]))));
