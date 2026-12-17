// Heuristic bot. Works on full state (server side only).
import { CARD_BY_ID } from './cards.js';
import { P, def, costOf, ownedCards, scoreOf, wallet, applyAction, advance, choiceNeeds, orderTriggers, canCast, castCount, playLimit, REFRESH_COST } from './engine.js';

function cardValue(state, p, id, lateGame) {
  const d = CARD_BY_ID[id];
  // order bonuses count for a bit: they need the right place in the line-up
  let v = fxValue(state, p, [...d.first, ...d.last, ...d.chain, ...d.held]) * 0.55;
  for (const e of [...d.fx, ...d.turn.map((x) => ({ ...x, n: (x.n || 1) * 2.2 }))]) {
    const n = e.n || 1;
    switch (e.op) {
      case 'coins': v += n * 1.0; break;
      case 'draw': v += n * 1.3; break;
      case 'heal': v += n * (p.hp < 12 ? 0.7 : 0.35); break;
      case 'shield': v += n * 0.45; break;
      case 'dmg': v += n * (e.to === 'all' ? Math.max(1, state.players.length - 1) * 0.85 : e.to === 'neighbors' ? Math.min(2, state.players.length - 1) * 0.8 : e.to === 'self' ? -0.6 : 1.15); break;
      case 'dmgPerRace': v += n * 2; break;
      case 'coinsPerRace': v += n * 2; break;
      case 'destroy': v += lateGame ? 0.3 : 1.2; break;
      case 'curse': v += (e.to === 'all' ? state.players.length - 1 : 1) * 0.8; break;
      case 'hex': v += 0.8; break;
      case 'discount': v += n * 0.8; break;
      case 'stash': v += n * 1.0; break;
      case 'power': v += n * 3.2; break;
      case 'grow': v += n * 2.4; break;
      case 'steal': v += n * 1.4; break;
      case 'echo': v += 3.2; break;
      case 'dmgPerCard': v += n * (e.to === 'all' ? Math.max(1, state.players.length - 1) * 3 : 4); break;
      case 'rot': v += n * 1.4 * (e.to === 'all' ? Math.max(1, state.players.length - 1) * 0.8 : 1); break;
      case 'thorns': v += n * 0.6; break;
      case 'ward': v += n * 0.5; break;
      case 'loot': v += n * 1.7; break;
      case 'summon': { const t = CARD_BY_ID[e.id]; v += t ? 1 + t.fx.reduce((s, x) => s + (x.n || 1), 0) * 0.8 : 1.5; break; }
    }
  }
  if (d.fx.some((e) => e.vamp)) v += 1.2;
  if (d.fx.some((e) => e.revenge)) v += 1;
  if (d.fx.some((e) => e.exec)) v += 1;
  // a copy already owned: buying it makes a golden card
  if (d.rarity !== 'starter' && id !== 'wild' && ownedCards(p).some((u) => state.cards[u] === id && !state.gold?.[u])) v += 2.5;
  // synergy with owned race cards
  if (d.race !== 'neutral') {
    const owned = ownedCards(p).filter((u) => def(state, u).race === d.race).length;
    v += Math.min(owned, 4) * (p.hero === 'friend' ? 0.7 : 0.35) * (d.ally.length ? 1 : 0.5);
  }
  if (p.botRace && d.race === p.botRace) v += 1.3;
  v += d.vp * (lateGame ? 1.6 : 0.6);
  return v;
}

// rough worth of a list of effects right now (used to plan the order of the cards)
const nFoes = (state) => Math.max(1, state.players.length - 1);
function opValue(state, p, e, idx = 0) {
  const n = e.n || 1;
  switch (e.op) {
    case 'coins': case 'stash': return n;
    case 'draw': return n * 1.3;
    case 'heal': return n * (p.hp < 12 ? 0.7 : 0.3);
    case 'shield': return n * 0.45;
    case 'dmg': return (n + (e.revenge || 0) * 0.5) * (e.to === 'all' ? nFoes(state) * 0.85 : e.to === 'neighbors' ? Math.min(2, nFoes(state)) * 0.8 : e.to === 'self' ? -0.6 : 1.15);
    case 'dmgPerCard': return n * (idx + 1) * (e.to === 'all' ? nFoes(state) * 0.85 : 1.15);
    case 'dmgPerRace': case 'coinsPerRace': return n * 2;
    case 'rot': return n * 1.4 * (e.to === 'all' ? nFoes(state) * 0.8 : 1);
    case 'power': return n * 3; case 'grow': return n * 2.2; case 'steal': return n * 1.3;
    case 'loot': return n * 1.7; case 'ward': return n * 0.5; case 'thorns': return n * 0.6;
    case 'summon': { const t = CARD_BY_ID[e.id]; return t ? 1 + t.fx.reduce((s, x) => s + (x.n || 1), 0) * 0.8 : 1.5; }
    case 'curse': case 'hex': return (e.to === 'all' ? nFoes(state) : 1) * 0.8;
    case 'echo': return 3; case 'destroy': return 0.8; case 'discount': return n * 0.8;
    default: return 0.5;
  }
}
export function fxValue(state, p, list, idx = 0) { return list.reduce((s, e) => s + opValue(state, p, e, idx), 0); }
// Worth of a whole line-up for the round: base effects + order keywords that fire in this order.
export function lineValue(state, p, list) {
  let v = 0;
  list.forEach((u, i) => {
    const d = def(state, u);
    v += fxValue(state, p, d.fx, i);
    const on = orderTriggers(state, p, u, i, list);
    for (const k of ['first', 'last', 'chain', 'held']) if (on[k]) v += fxValue(state, p, d[k], i);
    // revenge likes to come late (someone has probably hit you by then), shields early
    if (d.fx.some((e) => e.revenge)) v += (i / Math.max(1, list.length - 1)) * 1.2;
    if (d.fx.some((e) => e.op === 'shield')) v -= i * 0.05;
  });
  return v;
}
export function permutations(arr) {
  if (arr.length <= 1) return [arr];
  const out = [];
  arr.forEach((x, i) => { for (const r of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([x, ...r]); });
  return out;
}
// Smart play: pick which cards to keep for the next round and the best order for the rest.
export function planPlay(state, me) {
  const hand = me.hand.filter((u) => canCast(state, me, u));
  if (!hand.length) return { next: null };
  // free picks first: tokens and blanks do not use up the limit
  const free = hand.find((u) => !def(state, u).fx.length || def(state, u).token);
  if (free && def(state, free).token) return { next: free };
  const lim = playLimit(state);
  const slots = lim ? lim - castCount(state, me) : hand.length;
  const real = hand.filter((u) => def(state, u).fx.length);
  if (!real.length) return { next: free || null };
  // a card kept for next round is worth something too (more if it has a «Выдержка» bonus)
  const keepValue = (u) => { const d = def(state, u); return fxValue(state, me, d.fx) * 0.45 + (d.held.length && !(me.held || []).includes(u) ? fxValue(state, me, d.held) * 0.9 : 0); };
  let best = null, bestV = -Infinity;
  const choose = (arr, k, start = 0, cur = [], out = []) => { if (cur.length === k) { out.push([...cur]); return out; } for (let i = start; i < arr.length; i++) { cur.push(arr[i]); choose(arr, k, i + 1, cur, out); cur.pop(); } return out; };
  // without a cast limit every card may be played: search fewer cards so the order search stays quick
  const cap = lim ? 8 : 6;
  const pool = real.length > cap ? real.slice(0, cap) : real;
  for (let k = Math.min(slots, pool.length); k >= Math.max(1, Math.min(slots, pool.length) - 1); k--) {
    for (const sub of choose(pool, k)) {
      const kept = pool.filter((u) => !sub.includes(u)).reduce((sv, u) => sv + keepValue(u), 0);
      for (const order of permutations(sub)) {
        const v = lineValue(state, me, [...me.queue, ...order]) + kept;
        if (v > bestV) { bestV = v; best = order; }
      }
    }
  }
  // keeping everything (play nothing more) is also an option
  const keepAll = pool.reduce((sv, u) => sv + keepValue(u), 0) + lineValue(state, me, [...me.queue]);
  if (!best || keepAll > bestV) return { next: free || null };
  return { next: best[0] };
}

function chooseTarget(state, me, options, item) {
  const n = item?.e?.n || 1;
  const opts = options.map((id) => P(state, id));
  // kill if possible
  const killable = opts.filter((o) => o.hp + o.shield <= n);
  if (killable.length) return killable.sort((a, b) => scoreOf(state, b).total - scoreOf(state, a).total)[0].id;
  // prefer wounded foes (closer to a knockout), the crown holder, a bit of the leader, plus randomness
  const val = (o) => (25 - o.hp - o.shield) * 0.35 + (state.crown === o.id ? 2 : 0) + scoreOf(state, o).total * 0.1 + Math.random() * 3;
  return opts.map((o) => [o, val(o)]).sort((a, b) => b[1] - a[1])[0][0].id;
}

function chooseDestroy(state, me, options) {
  const rank = (u) => ({ blot: 0, fizzle: 1, coin: 3 }[state.cards[u]] ?? 99);
  const best = [...options].sort((a, b) => rank(a) - rank(b))[0];
  if (!best) return 'skip';
  const r = rank(best);
  if (r <= 1) return best;
  // destroy coins only early and if deck has enough economy
  const owned = ownedCards(me);
  if (r === 3 && state.round < 6 && owned.length > 12) return best;
  return 'skip';
}

export function botAction(state, pid, level = 'normal') {
  const me = P(state, pid);
  level = me.aiLevel || level;
  const easy = level === 'easy';
  if (state.phase !== 'playing' || state.stage !== 'prep' || me.ready) return null;
  // PLAY step: pick every card from the hand, making choices right away
  if (me.step === 'play') {
    if (!me.hand.some((u) => canCast(state, me, u))) return { type: 'ready' };
    let uid;
    if (level === 'naive' || easy) uid = me.hand.filter((u) => canCast(state, me, u)).sort((x, y) => pri(state, x) - pri(state, y))[0];
    else {
      const plan = planPlay(state, me);
      if (!plan.next) return { type: 'ready' };
      uid = plan.next;
    }
    if (!uid) return { type: 'ready' };
    const need = choiceNeeds(state, me, uid);
    const d = def(state, uid);
    const dmg = [...d.fx, ...d.ally].find((e) => e.to === 'choose');
    const a = { type: 'play', uid, target: null, destroy: [] };
    if (need.target) a.target = easy ? need.target[Math.floor(Math.random() * need.target.length)] : chooseTarget(state, me, need.target, { e: dmg });
    if (need.destroy) {
      const left = [...need.destroy.options];
      for (let k = 0; k < need.destroy.n; k++) {
        const c = chooseDestroy(state, me, left);
        if (c === 'skip') break;
        a.destroy.push(c); left.splice(left.indexOf(c), 1);
      }
    }
    return a;
  }
  // SHOP step
  // 2) buy the best affordable card
  const late = state.marketDeck.length < state.players.length * 4 || state.bumpsLeft <= 2;
  const money = wallet(me);
  let best = null, dream = null;
  const consider = (where, idx, id, uid) => {
    const cost = uid === 'wild' ? costOf(state, me, 'wild') : costOf(state, me, uid);
    let v = cardValue(state, me, id, late);
    if (easy) v = v * 0.4 + Math.random() * 3;
    if (id === 'wild') v = late ? 0.5 : 1.6;
    if (cost > money) { if (!dream || v > dream.v) dream = { v, cost }; return; }
    v += cost * 0.25; // prefer spending efficiently
    if (!best || v > best.v) best = { v, where, idx };
  };
  me.shop.forEach((u, i) => u && consider('shop', i, state.cards[u], u));
  if (me.legend) consider('legend', 0, state.cards[me.legend], me.legend);
  consider('wild', 0, 'wild', 'wild');
  if (best && best.v > 1.2 && me.boughtThisTurn < 10 && !(easy && me.stats.bought > 0 && Math.random() < 0.25)) return { type: 'buy', where: best.where, idx: best.idx };
  // 3) nothing good: reroll the shop once if there is spare money, or freeze a dream card for later
  if (!easy && me.refreshes < 1 && me.coins >= REFRESH_COST + 2 && state.marketDeck.length > 3) return { type: 'refresh' };
  if (!easy && !me.frozen && dream && dream.v > 4 && dream.cost <= money + 3) return { type: 'freeze' };
  return { type: 'leaveShop' };
}

// Drives the game one small step for whoever must act (bots for everyone). Used by tests and simulations.
export function autoStep(state, level = 'normal') {
  if (state.phase !== 'playing') return false;
  if (state.stage === 'prep') {
    const p = state.players.find((x) => !x.ready);
    const a = botAction(state, p.id, level);
    if (!a || applyAction(state, p.id, a)) applyAction(state, p.id, { type: 'ready' });
    return true;
  }
  return advance(state);
}

function pri(state, uid) {
  const d = def(state, uid);
  if (d.fx.some((e) => e.op === 'draw' || e.op === 'summon')) return 0;
  if (d.type === 'place') return 1;
  if (d.fx.length === 0) return 9;
  if (d.fx.some((e) => e.op === 'destroy')) return 7;
  return 3;
}
