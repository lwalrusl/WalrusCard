// Race win rates: each bot is given a favourite race and builds around it.
// Usage: node tools/races.js [players] [games]
import { createGame } from '../shared/engine.js';
import { autoStep } from '../shared/bot.js';

const RACES = ['human', 'elf', 'orc', 'beast', 'dwarf', 'fey', 'sea'];
const n = +(process.argv[2] || 4), games = +(process.argv[3] || 400);
const st = Object.fromEntries(RACES.map((r) => [r, { games: 0, wins: 0, score: 0 }]));
for (let g = 0; g < games; g++) {
  // rotate races so every race meets every other race evenly
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'B' + i, isBot: true, botRace: RACES[(g + i * 3) % RACES.length], hero: 'none' }));
  const s = createGame({ players, seed: 7000 + g });
  let guard = 0;
  while (s.phase === 'playing' && guard++ < 80000) autoStep(s);
  for (const r of s.results) {
    const race = players.find((p) => p.id === r.id).botRace;
    st[race].games++; st[race].score += r.total; if (r.place === 1) st[race].wins++;
  }
}
console.table(Object.fromEntries(RACES.map((r) => [r, { winRate: Math.round((st[r].wins / st[r].games) * n * 100) + '%', avgScore: (st[r].score / st[r].games).toFixed(1) }])));
console.log('(100% = fair share)');
