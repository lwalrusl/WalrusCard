// Hero win rates: node tools/heroes.js [players] [games]
import { createGame } from '../shared/engine.js';
import { autoStep } from '../shared/bot.js';
const n = +(process.argv[2] || 4), games = +(process.argv[3] || 300);
const st = {};
for (let g = 0; g < games; g++) {
  const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'B' + i, isBot: true })), seed: 9000 + g });
  while (s.phase === 'playing') autoStep(s);
  for (const r of s.results) {
    const h = s.players.find((p) => p.id === r.id).hero;
    st[h] ||= { games: 0, wins: 0, score: 0 };
    st[h].games++; st[h].score += r.total; if (r.place === 1) st[h].wins++;
  }
}
console.table(Object.fromEntries(Object.entries(st).map(([h, v]) => [h, { winRate: (v.wins / v.games * n * 100).toFixed(0) + '%', avgScore: (v.score / v.games).toFixed(1), games: v.games }])));
console.log('(winRate normalised: 100% = fair share)');
