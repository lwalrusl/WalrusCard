// How much is at stake in the book each round: value of the best choice + order of cards vs pressing «Сыграть все».
// Usage: node tools/stakes.js [games] [limit]
import { createGame, def, canCast, playLimit, applyAction, advance } from '../shared/engine.js';
import { botAction, lineValue, permutations, fxValue } from '../shared/bot.js';
const games = +(process.argv[2] || 60), limit = +(process.argv[3] ?? 3);
const pri = (s, u) => { const d = def(s, u); if (d.type === 'place') return 0; if (!d.fx.length) return 9; if (d.fx.some((e) => e.op === 'draw' || e.op === 'summon')) return 1; if (d.fx.some((e) => e.op === 'destroy')) return 8; if (d.fx.some((e) => ['dmg', 'curse', 'hex'].includes(e.op))) return 2; return 4; };
const choose = (arr, k, st = 0, cur = [], out = []) => { if (cur.length === k) { out.push([...cur]); return out; } for (let i = st; i < arr.length; i++) { cur.push(arr[i]); choose(arr, k, i + 1, cur, out); cur.pop(); } return out; };
let n = 0, gainSum = 0, big = 0, orderOnly = 0;
for (let g = 0; g < games; g++) {
  const s = createGame({ players: Array.from({ length: 4 }, (_, i) => ({ id: 'p' + i, name: 'B' + i, isBot: true })), settings: { playLimit: limit }, seed: 900 + g });
  for (const p of s.players) p.aiLevel = 'naive';
  let steps = 0;
  while (s.phase === 'playing' && steps++ < 80000) {
    if (s.stage === 'prep') {
      const p = s.players.find((x) => !x.ready);
      if (p.step === 'play' && !p.queue.length) {
        const real = p.hand.filter((u) => def(s, u).fx.length);
        const L = playLimit(s) || real.length;
        const naive = [...real].sort((a, b) => pri(s, a) - pri(s, b)).slice(0, L);
        const vNaive = lineValue(s, p, naive);
        let best = vNaive, bestSameSet = vNaive;
        for (const sub of choose(real.slice(0, 8), Math.min(L, real.length))) for (const o of permutations(sub)) { const v = lineValue(s, p, o); if (v > best) best = v; }
        for (const o of permutations(naive)) { const v = lineValue(s, p, o); if (v > bestSameSet) bestSameSet = v; }
        n++; gainSum += best - vNaive; if (best - vNaive >= 1.5) big++; if (bestSameSet - vNaive >= 1) orderOnly++;
      }
      const a = botAction(s, p.id);
      if (!a || applyAction(s, p.id, a)) applyAction(s, p.id, { type: 'ready' });
    } else advance(s);
  }
}
console.log(`limit ${limit || '∞'}: decisions ${n}, avg gain of best play over «Сыграть все» ${(gainSum / n).toFixed(2)} pts, rounds with gain ≥1.5: ${(big / n * 100).toFixed(0)}%, rounds where ORDER alone gains ≥1: ${(orderOnly / n * 100).toFixed(0)}%`);
