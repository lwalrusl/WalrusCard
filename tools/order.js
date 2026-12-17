// Does thinking about the order pay off? One "smart" bot (plans order, keeps cards) against "naive" bots
// that press «Сыграть все». Usage: node tools/order.js [games] [players] [smartSeats]
import { createGame } from '../shared/engine.js';
import { autoStep } from '../shared/bot.js';
const games = +(process.argv[2] || 200), n = +(process.argv[3] || 4), smart = +(process.argv[4] ?? 1), limit = +(process.argv[5] ?? 3);
let smartWins = 0, smartScore = 0, naiveScore = 0, rounds = 0;
for (let g = 0; g < games; g++) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'B' + i, isBot: true }));
  const s = createGame({ players, settings: { length: 'normal', playLimit: limit }, seed: 5000 + g });
  for (const p of s.players) p.aiLevel = +p.id.slice(1) < smart ? 'normal' : 'naive';
  let steps = 0;
  while (s.phase === 'playing' && steps++ < 80000) autoStep(s);
  rounds += s.round;
  const w = s.results[0];
  if (+w.id.slice(1) < smart) smartWins++;
  for (const r of s.results) (+r.id.slice(1) < smart ? (smartScore += r.total / Math.max(1, smart)) : (naiveScore += r.total / Math.max(1, n - smart)));
}
console.log(`limit ${limit || '∞'} | games ${games}, players ${n}, smart seats ${smart}: smart win share ${(smartWins / games * 100).toFixed(1)}% (fair ${(smart / n * 100).toFixed(0)}%), avg score smart ${(smartScore / games).toFixed(1)} vs naive ${(naiveScore / games).toFixed(1)}, rounds ${(rounds / games).toFixed(1)}`);
