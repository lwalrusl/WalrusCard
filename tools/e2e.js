// Multiplayer end-to-end: two humans + one bot play a full short game through the real server.
// Usage: node tools/e2e.js [baseUrl]
import { io } from 'socket.io-client';
import { CARD_BY_ID as CARDS } from '../shared/cards.js';

const BASE = process.argv[2] || 'http://localhost:3000';
const rnd = Math.random().toString(36).slice(2, 6);

async function api(path, body, token) {
  const r = await fetch(BASE + '/api' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(path + ': ' + j.error);
  return j;
}

function client(name, token) {
  const s = io(BASE, { auth: { token }, transports: ['websocket'] });
  const c = { name, s, room: null, game: null, errors: [], actions: 0 };
  s.on('room', (r) => (c.room = r));
  s.on('toast', (t) => t.type === 'error' && c.errors.push(t.text));
  s.on('game', (g) => {
    c.game = g;
    if (!g || g.phase !== 'playing') return;
    const meId = 'u' + c.uid;
    const me = g.players.find((p) => p.id === meId);
    setTimeout(() => {
      if (g.stage !== 'prep' || me.ready) return;
      if (c.lastRound !== g.round) { c.lastRound = g.round; c.didRefresh = false; }
      c.actions++;
      if (me.step === 'play') {
        // pick cards one by one; targets are chosen right away
        // the cast limit: at most g.playLimit spells (tokens and blanks are free); the rest stay in the hand
        const used = (me.queue || []).filter((c) => CARDS[c.id].fx.length && !CARDS[c.id].token).length;
        const pick = me.hand.find((c) => !CARDS[c.id].fx.length || CARDS[c.id].token || !g.playLimit || used < g.playLimit);
        if (pick) {
          const foe = g.players.find((p) => p.id !== meId);
          return s.emit('game:action', { type: 'play', uid: pick.uid, target: foe.id, destroy: [] });
        }
        return s.emit('game:action', { type: 'ready' });
      }
      const cheap = (me.shop || []).map((x, i) => [x, i]).filter(([x]) => x).sort((p, q) => CARDS[p[0].id].cost - CARDS[q[0].id].cost)[0];
      if (cheap && me.coins + me.stash >= CARDS[cheap[0].id].cost && c.actions % 4) return s.emit('game:action', { type: 'buy', where: 'shop', idx: cheap[1] });
      if (me.coins >= 3 && c.actions % 3 === 0) return s.emit('game:action', { type: 'buy', where: 'wild' });
      if (me.coins >= 1 && !c.didRefresh) { c.didRefresh = true; return s.emit('game:action', { type: 'refresh' }); }
      if (me.shop && me.shop[0] && c.actions % 5 === 0 && !me.frozen) return s.emit('game:action', { type: 'freeze' });
      s.emit('game:action', { type: 'leaveShop' });
    }, 20);
  });
  return c;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 10000, label = '') {
  const t = Date.now();
  while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout: ' + label); await wait(50); }
}

const A = await api('/register', { name: 'ТестА' + rnd, password: 'pw123' });
const B = await api('/register', { name: 'ТестБ' + rnd, password: 'pw123' });
const a = client('A', A.token); a.uid = A.user.id;
const b = client('B', B.token); b.uid = B.user.id;
await until(() => a.s.connected && b.s.connected, 5000, 'connect');

a.s.emit('room:create', {});
await until(() => a.room, 5000, 'room create');
const code = a.room.code;
b.s.emit('room:join', code);
await until(() => b.room && b.room.seats.length === 2, 5000, 'join');
a.s.emit('room:addBot');
a.s.emit('room:settings', { length: 'short', turnTimer: 0 });
b.s.emit('room:hero', 'tank');
await until(() => a.room.seats.length === 3 && a.room.settings.length === 'short', 5000, 'bot+settings');
// non-host cannot start
b.s.emit('room:start');
await until(() => b.errors.length, 3000, 'non-host start rejected');
a.s.emit('room:start');
await until(() => a.game && b.game, 5000, 'game start');
console.log('room', code, 'started; players:', a.game.players.map((p) => p.name + (p.hero ? '/' + p.hero : '')).join(', '));
// B must not see A's hand
const aInB = b.game.players.find((p) => p.id === 'u' + a.uid);
if (aInB.hand !== null || aInB.shop !== null || aInB.queue !== null) throw new Error('hand/shop leak!');

await until(() => a.game?.phase === 'ended' && b.game?.phase === 'ended', 240000, 'game end');
await wait(800);
console.log('ended:', a.game.endReason, 'rounds', a.game.round);
console.table(a.game.results.map((r) => ({ place: r.place, name: r.name, total: r.total, kills: r.killsN, bumps: r.bumpsN, gems: r.gems })));
const hist = await api('/history', null, A.token);
if (!hist.games.length) throw new Error('history empty');
console.log('history ok, actions A/B:', a.actions, b.actions, 'errors:', [...a.errors, ...b.errors].filter((e) => !e.includes('хозяин')));
a.s.close(); b.s.close();
console.log('E2E OK');
process.exit(0);
