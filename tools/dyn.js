// Game dynamics: damage / coins / knockouts per round. Usage: node tools/dyn.js [games] [players]
import { createGame, advance } from '../shared/engine.js';
import { autoStep } from '../shared/bot.js';
const games = +(process.argv[2] || 200), n = +(process.argv[3] || 4);
const R = 16;
const dmg = Array(R).fill(0), coins = Array(R).fill(0), kos = Array(R).fill(0), cnt = Array(R).fill(0), maxHit = Array(R).fill(0);
let totalKo = 0, rounds = 0, zeroKoGames = 0;
for (let g = 0; g < games; g++) {
  const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'B' + i, isBot: true })), seed: 500 + g });
  let lastFx = 0, guard = 0;
  while (s.phase === 'playing' && guard++ < 80000) {
    const r = Math.min(R - 1, s.round - 1);
    autoStep(s);
    for (const f of s.fx) {
      if (f.id <= lastFx) continue;
      if (f.kind === 'dmg') { dmg[r] += f.n; maxHit[r] = Math.max(maxHit[r], f.n); }
      if (f.kind === 'ko') kos[r]++;
      if (f.kind === 'coins') coins[r] += f.n;
      if (f.kind === 'round') cnt[Math.min(R - 1, f.round - 1)]++;
    }
    lastFx = s.fx.length ? s.fx[s.fx.length - 1].id : lastFx;
  }
  const k = s.players.reduce((a, p) => a + p.bumps, 0);
  totalKo += k; rounds += s.round; if (!k) zeroKoGames++;
}
console.log(`games ${games} players ${n}: avg rounds ${(rounds / games).toFixed(1)}, KOs/game ${(totalKo / games).toFixed(2)}, games without KO ${zeroKoGames}`);
console.log('round | dmg/player | coins/player | KO/game | max hit');
for (let r = 0; r < R; r++) if (cnt[r]) console.log(String(r + 1).padStart(5), '|', (dmg[r] / cnt[r] / n).toFixed(1).padStart(10), '|', (coins[r] / cnt[r] / n).toFixed(1).padStart(12), '|', (kos[r] / games).toFixed(2).padStart(7), '|', maxHit[r]);
