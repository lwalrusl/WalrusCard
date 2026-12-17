import { q } from './db.js';
import { matchBalance } from './balance.js';
import { userByToken } from './api.js';
import { createGame, applyAction as rawApply, advance as rawAdvance, viewFor, P, migrateState } from '../shared/engine.js';

// Never let a game bug crash the whole server: log it and report as an error.
function applyAction(state, pid, a) {
  try { return rawApply(state, pid, a); } catch (e) { console.error('applyAction failed', a, e); return 'Ошибка в игре, попробуй ещё раз'; }
}
function advance(state) {
  try { return rawAdvance(state); } catch (e) { console.error('advance failed', e); return false; }
}
import { botAction } from '../shared/bot.js';
import { AVATARS, CARD_BACKS, REWARDS, ACHIEVEMENTS } from '../shared/cosmetics.js';
import { HERO_BY_ID } from '../shared/heroes.js';
import { clean } from './filter.js';
import { questsForDay, dayKey, QUEST_BY_ID } from '../shared/quests.js';
import { AV_KINDS, AV_HATS, AV_COLORS, AV_HAIR } from '../shared/avatar.js';

const MAX_SEATS = 5;
const BOT_NAMES = ['Бот Ворон', 'Бот Филин', 'Бот Полынь', 'Бот Угрюм', 'Бот Сыч', 'Бот Пепел', 'Бот Морок'];
const BOT_DELAYS = { fast: 380, normal: 750, slow: 1250 };
const RESOLVE_DELAY = 1300;
const BOT_RACES = ['human', 'elf', 'orc', 'beast', 'dwarf', 'fey', 'sea'];

const rooms = new Map(); // code -> room
const userSockets = new Map(); // userId -> Set(socket)

function genCode() {
  const A = 'АБВГДЕЖЗИКЛМНПРСТУФХ';
  let c;
  do c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
  while (rooms.has(c));
  return c;
}

export function onlineCount() { let n = 0; for (const set of userSockets.values()) if (set.size) n++; return n; }

export function activeRoomOf(userId) {
  for (const r of rooms.values()) if (r.seats.some((s) => s.userId === userId) && r.status !== 'closed') return r.code;
  return null;
}
export function listRooms() {
  return [...rooms.values()].filter((r) => (r.status === 'lobby' || r.status === 'playing') && r.isPublic).map((r) => ({
    code: r.code, host: r.seats.find((s) => s.userId === r.hostId)?.name, players: r.seats.length, max: MAX_SEATS, status: r.status,
    round: r.game?.round || 0, watchers: r.spectators?.size || 0,
  }));
}

function roomPublic(r) {
  return {
    code: r.code, hostId: r.hostId, status: r.status, settings: r.settings, isPublic: r.isPublic,
    seats: r.seats.map((s) => ({ userId: s.userId, name: s.name, avatar: s.avatar, isBot: s.isBot, hero: s.hero || null, botRace: s.botRace || null, connected: s.isBot || isOnline(s.userId), botId: s.botId })),
    gameId: r.gameId, chat: r.chat.slice(-30), watchers: r.spectators?.size || 0,
  };
}
function isOnline(uid) { return (userSockets.get(uid)?.size || 0) > 0; }

let io;
export function initRooms(_io) {
  io = _io;
  io.use(async (socket, next) => {
    try {
      const u = await userByToken(socket.handshake.auth?.token);
      if (!u) return next(new Error('auth'));
      socket.user = u;
      next();
    } catch (e) { next(e); }
  });
  io.on('connection', (socket) => onConnection(socket));
  setInterval(tickTimers, 1000);
  setInterval(cleanup, 60_000);
}

function emitRoom(r) { io.to('room:' + r.code).emit('room', roomPublic(r)); }
function emitGame(r) {
  if (!r.game) return;
  for (const s of r.seats) {
    if (s.isBot) continue;
    const set = userSockets.get(s.userId);
    if (!set) continue;
    const v = viewFor(r.game, 'u' + s.userId);
    for (const sock of set) if (sock.data.room === r.code) sock.emit('game', v);
  }
  if (r.spectators?.size) {
    const v = viewFor(r.game, '__spectator__');
    for (const sock of r.spectators) sock.emit('game', v);
  }
}

function stopWatching(socket) {
  const code = socket.data.watch;
  if (!code) return;
  const r = rooms.get(code);
  socket.data.watch = null;
  socket.leave('room:' + code);
  if (r?.spectators) { r.spectators.delete(socket); emitRoom(r); }
}

async function refreshUser(socket) {
  const r = await q('SELECT * FROM users WHERE id = $1', [socket.user.id]);
  if (r.rows[0]) socket.user = r.rows[0];
}

function seatFromUser(u) {
  return { userId: u.id, name: u.name, avatar: u.avatar, cardBack: u.card_back, skins: u.skins || {}, isBot: false };
}

function onConnection(socket) {
  const uid = socket.user.id;
  if (!userSockets.has(uid)) userSockets.set(uid, new Set());
  userSockets.get(uid).add(socket);
  const err = (m) => socket.emit('toast', { type: 'error', text: m });
  // simple flood protection: at most 20 events per second per socket
  let bucket = 20, last = Date.now();
  socket.use((packet, next) => {
    const now = Date.now();
    bucket = Math.min(20, bucket + ((now - last) / 1000) * 20); last = now;
    if (bucket < 1) return; // drop silently
    bucket -= 1;
    next();
  });

  const enter = (r) => {
    r.lastHuman = Date.now();
    if (socket.data.room && socket.data.room !== r.code) socket.leave('room:' + socket.data.room);
    socket.data.room = r.code;
    socket.join('room:' + r.code);
    emitRoom(r);
    if (r.game) socket.emit('game', viewFor(r.game, 'u' + uid));
  };

  // auto-rejoin
  const active = activeRoomOf(uid);
  if (active) enter(rooms.get(active));

  socket.on('room:create', async (opts = {}) => {
    stopWatching(socket);
    await refreshUser(socket);
    const old = activeRoomOf(uid);
    if (old) leaveRoom(rooms.get(old), uid);
    const r = {
      code: genCode(), hostId: uid, status: 'lobby', seats: [seatFromUser(socket.user)], game: null, gameId: null,
      settings: { length: 'normal', turnTimer: 90, botLevel: 'normal', botSpeed: 'normal' }, isPublic: !!opts.isPublic, chat: [], createdAt: Date.now(), lastActive: Date.now(),
    };
    rooms.set(r.code, r);
    enter(r);
  });

  socket.on('room:quick', async (opts = {}) => {
    stopWatching(socket);
    await refreshUser(socket);
    const old = activeRoomOf(uid);
    if (old) leaveRoom(rooms.get(old), uid);
    const bots = Math.max(1, Math.min(4, +opts.bots || 3));
    const r = {
      code: genCode(), hostId: uid, status: 'lobby', seats: [{ ...seatFromUser(socket.user), hero: HERO_BY_ID[opts.hero] ? opts.hero : null }], game: null, gameId: null,
      settings: { length: ['short', 'normal', 'long'].includes(opts.length) ? opts.length : 'short', turnTimer: 0, botLevel: opts.botLevel === 'normal' ? 'normal' : 'easy', botSpeed: 'normal' }, isPublic: false, chat: [], createdAt: Date.now(), lastActive: Date.now(),
    };
    for (let i = 0; i < bots; i++) r.seats.push(makeBot(r));
    rooms.set(r.code, r);
    enter(r);
    await startGame(r);
  });

  socket.on('room:watch', (code) => {
    code = String(code || '').toUpperCase().trim();
    const r = rooms.get(code);
    if (!r || !r.game) return err('Эту игру нельзя посмотреть');
    if (r.seats.some((s) => s.userId === uid)) return enter(r);
    stopWatching(socket);
    (r.spectators ||= new Set()).add(socket);
    socket.data.watch = code;
    socket.join('room:' + code);
    socket.emit('room', { ...roomPublic(r), spectator: true });
    socket.emit('game', viewFor(r.game, '__spectator__'));
    emitRoom(r);
  });

  socket.on('room:find', async () => {
    const open = [...rooms.values()].filter((r) => r.status === 'lobby' && r.isPublic && r.seats.length < MAX_SEATS && !r.seats.some((s) => s.userId === uid) && r.seats.some((s) => !s.isBot && isOnline(s.userId)))
      .sort((a, b) => b.seats.filter((s) => !s.isBot).length - a.seats.filter((s) => !s.isBot).length)[0];
    stopWatching(socket);
    await refreshUser(socket);
    const old = activeRoomOf(uid);
    if (old) leaveRoom(rooms.get(old), uid);
    if (open) {
      open.seats.push(seatFromUser(socket.user));
      socket.emit('toast', { type: 'ok', text: 'Нашли комнату.' });
      return enter(open);
    }
    const r = {
      code: genCode(), hostId: uid, status: 'lobby', seats: [seatFromUser(socket.user)], game: null, gameId: null,
      settings: { length: 'normal', turnTimer: 90, botLevel: 'normal', botSpeed: 'normal' }, isPublic: true, chat: [], createdAt: Date.now(), lastActive: Date.now(),
    };
    rooms.set(r.code, r);
    socket.emit('toast', { type: 'info', text: 'Свободных комнат нет — создали открытую. Ждём игроков или добавь ботов.' });
    enter(r);
  });

  socket.on('room:join', async (code) => {
    code = String(code || '').toUpperCase().trim();
    const r = rooms.get(code);
    if (!r) return err('Комната не найдена');
    const seated = r.seats.find((s) => s.userId === uid);
    if (!seated) {
      if (r.status !== 'lobby' && r.game) {
        socket.emit('toast', { type: 'info', text: '👀 Игра уже идёт — ты смотришь как зритель' });
        (r.spectators ||= new Set()).add(socket);
        stopWatching(socket);
        r.spectators.add(socket);
        socket.data.watch = code;
        socket.join('room:' + code);
        socket.emit('room', { ...roomPublic(r), spectator: true });
        socket.emit('game', viewFor(r.game, '__spectator__'));
        return emitRoom(r);
      }
      if (r.status !== 'lobby') return err('Игра уже идёт');
      if (r.seats.length >= MAX_SEATS) return err('Комната заполнена');
      const old = activeRoomOf(uid);
      if (old && old !== code) leaveRoom(rooms.get(old), uid);
      await refreshUser(socket);
      r.seats.push(seatFromUser(socket.user));
    }
    enter(r);
  });

  socket.on('room:leave', () => {
    if (socket.data.watch) { stopWatching(socket); socket.emit('room', null); return; }
    const code = socket.data.room;
    const r = rooms.get(code);
    if (r) leaveRoom(r, uid);
    socket.leave('room:' + code);
    socket.data.room = null;
    socket.emit('room', null);
  });

  const hostRoom = () => {
    const r = rooms.get(socket.data.room);
    if (!r) { err('Нет комнаты'); return null; }
    if (r.hostId !== uid) { err('Только хозяин комнаты может это сделать'); return null; }
    return r;
  };

  socket.on('room:addBot', () => {
    const r = hostRoom(); if (!r || r.status !== 'lobby') return;
    if (r.seats.length >= MAX_SEATS) return err('Мест нет');
    r.seats.push(makeBot(r));
    emitRoom(r);
  });

  socket.on('room:kick', (idx) => {
    const r = hostRoom(); if (!r || r.status !== 'lobby') return;
    const s = r.seats[idx];
    if (!s || s.userId === uid) return;
    r.seats.splice(idx, 1);
    if (s.userId) for (const so of userSockets.get(s.userId) || []) if (so.data.room === r.code) {
      so.leave('room:' + r.code); so.data.room = null; so.emit('room', null); so.emit('toast', { type: 'error', text: 'Тебя убрали из комнаты' });
    }
    emitRoom(r);
  });

  socket.on('room:settings', (s = {}) => {
    const r = hostRoom(); if (!r || r.status !== 'lobby') return;
    if (['short', 'normal', 'long'].includes(s.length)) r.settings.length = s.length;
    if ([0, 45, 60, 90, 120].includes(s.turnTimer)) r.settings.turnTimer = s.turnTimer;
    if (['easy', 'normal'].includes(s.botLevel)) r.settings.botLevel = s.botLevel;
    if (BOT_DELAYS[s.botSpeed]) r.settings.botSpeed = s.botSpeed;
    if (typeof s.isPublic === 'boolean') r.isPublic = s.isPublic;
    emitRoom(r);
  });

  socket.on('room:start', async () => {
    const r = hostRoom(); if (!r) return;
    if (r.status === 'playing') return;
    if (r.seats.length < 2) return err('Нужно хотя бы 2 игрока — добавь бота.');
    await startGame(r);
  });

  socket.on('room:hero', (hero) => {
    const r = rooms.get(socket.data.room); if (!r || r.status !== 'lobby') return;
    const s = r.seats.find((x) => x.userId === uid); if (!s) return;
    s.hero = HERO_BY_ID[hero] ? hero : null;
    emitRoom(r);
  });

  socket.on('room:chat', (text) => {
    const r = rooms.get(socket.data.room); if (!r) return;
    text = clean(String(text || '').slice(0, 120).trim());
    if (!text) return;
    r.chat.push({ name: socket.user.name, text, at: Date.now() });
    if (r.chat.length > 60) r.chat.shift();
    emitRoom(r);
  });

  const PHRASES = ['Доброй ночи.', 'Сильный ход.', 'Вот же нечистая…', 'Так тебе и надо.', 'Удачи у костра.', 'Благодарю.', 'Ну, держись.', 'Достойная игра.'];
  socket.on('phrase', (i) => {
    const r = rooms.get(socket.data.room); if (!r) return;
    const text = PHRASES[+i]; if (!text) return;
    const now = Date.now();
    if (socket.data.lastPhrase && now - socket.data.lastPhrase < 2500) return;
    socket.data.lastPhrase = now;
    io.to('room:' + r.code).emit('phrase', { pid: 'u' + uid, text });
  });

  socket.on('emote', (e) => {
    const r = rooms.get(socket.data.room); if (!r) return;
    if (typeof e !== 'string' || e.length > 8) return;
    const now = Date.now();
    if (socket.data.lastEmote && now - socket.data.lastEmote < 1200) return;
    socket.data.lastEmote = now;
    io.to('room:' + r.code).emit('emote', { pid: 'u' + uid, e });
  });

  socket.on('game:action', (a) => {
    const r = rooms.get(socket.data.room);
    if (!r || !r.game || typeof a !== 'object' || !a) return;
    const errMsg = applyAction(r.game, 'u' + uid, a);
    if (errMsg) return err(errMsg);
    afterAction(r);
  });

  socket.on('room:rematch', () => {
    const r = rooms.get(socket.data.room);
    if (!r || r.status !== 'ended' || !r.seats.some((s) => s.userId === uid && !s.isBot)) return;
    resetToLobby(r);
    if (!r.seats.some((s) => s.userId === r.hostId && !s.isBot) || !isOnline(r.hostId)) r.hostId = uid;
    for (const watcher of r.spectators || []) {
      watcher.data.watch = null;
      watcher.leave('room:' + r.code);
      watcher.emit('room', null);
    }
    r.spectators?.clear();
    emitRoom(r);
  });

  socket.on('disconnect', () => {
    stopWatching(socket);
    userSockets.get(uid)?.delete(socket);
    const r = rooms.get(socket.data.room);
    if (r) emitRoom(r);
  });
}

// Everyone human left a running game: stop the bots and close it.
async function abandon(r) {
  clearTimeout(r.botTimer); r.botTimer = null;
  rooms.delete(r.code);
  if (r.gameId) {
    try { await q("UPDATE games SET ended_at = now(), end_reason = 'Все игроки вышли', state = NULL WHERE id = $1", [r.gameId]); } catch (e) { console.error('abandon', e); }
  }
}

function makeBot(r) {
  const used = new Set(r.seats.map((s) => s.name));
  const name = BOT_NAMES.find((n) => !used.has(n)) || 'Бот ' + r.seats.length;
  const botId = 'b' + Math.random().toString(36).slice(2, 8);
  const pick = (a) => Math.floor(Math.random() * a.length);
  const avatar = Math.random() < 0.6
    ? `c:${AV_KINDS[pick(AV_KINDS)]}.${AV_HATS[pick(AV_HATS)]}.${pick(AV_COLORS)}.${pick(AV_HAIR)}`
    : AVATARS[pick(AVATARS)].id;
  return { userId: null, botId, name, avatar,
    cardBack: CARD_BACKS[Math.floor(Math.random() * CARD_BACKS.length)].id, skins: {}, isBot: true, botRace: BOT_RACES[pick(BOT_RACES)] };
}

function leaveRoom(r, uid) {
  if (!r) return;
  if (r.status === 'playing') {
    // during a game a leaving player becomes a bot
    const s = r.seats.find((x) => x.userId === uid);
    if (s) {
      const p = P(r.game, 'u' + uid);
      if (p) { p.isBot = true; p.name = s.name + ' (бот)'; }
      s.left = true;
      s.userId = null; s.isBot = true; s.botId = 'u' + uid;
      if (!r.seats.some((x) => !x.isBot)) return abandon(r);
      emitRoom(r); emitGame(r); scheduleNext(r); snapshot(r);
    }
    return;
  }
  r.seats = r.seats.filter((s) => s.userId !== uid);
  const humans = r.seats.filter((s) => !s.isBot);
  if (!humans.length) { rooms.delete(r.code); return; }
  if (r.hostId === uid) r.hostId = humans[0].userId;
  emitRoom(r);
}

async function startGame(r) {
  const players = r.seats.map((s) => ({
    id: s.isBot ? s.botId : 'u' + s.userId, name: s.name, isBot: s.isBot, avatar: s.avatar, cardBack: s.cardBack, skins: s.skins, hero: s.hero || null, botRace: s.botRace || null,
  }));
  const seed = Math.floor(Math.random() * 2 ** 31);
  r.game = createGame({ players, settings: r.settings, seed });
  r.status = 'playing';
  r.lastActive = Date.now();
  try {
    const ins = await q('INSERT INTO games (room_code, host_id, settings, seats) VALUES ($1,$2,$3,$4) RETURNING id',
      [r.code, r.hostId, JSON.stringify(r.settings), JSON.stringify(r.seats)]);
    r.gameId = ins.rows[0].id;
  } catch (e) { console.error('save game', e); }
  emitRoom(r);
  emitGame(r);
  scheduleNext(r);
  snapshot(r);
}

function afterAction(r) {
  r.lastActive = Date.now();
  emitGame(r);
  if (r.game.phase === 'ended') return finishGame(r);
  scheduleNext(r);
  // snapshot at every stage change
  const mark = r.game.round + ':' + r.game.stage;
  if (r.lastSnap !== mark) { r.lastSnap = mark; snapshot(r); }
}

function botLevel(r, pid) {
  const left = r.seats.find((x) => x.left && x.botId === pid);
  return left ? 'normal' : r.settings.botLevel;
}
// One bot action; if it fails during prep the bot simply declares "ready".
function botAct(r, pid) {
  const g = r.game;
  const a = botAction(g, pid, botLevel(r, pid));
  const e = a ? applyAction(g, pid, a) : 'no action';
  if (e && g.phase === 'playing' && !g.pending && g.stage === 'prep' && !P(g, pid).ready) applyAction(g, pid, { type: 'ready' });
}

// Drives everything that is not a human click: bots in prep, bot choices, and the card-by-card resolution.
function scheduleNext(r) {
  const g = r.game;
  if (!g || g.phase !== 'playing' || r.botTimer) return;
  const speed = r.settings.botSpeed;
  let delay, job;
  if (g.pending) {
    const p = P(g, g.pending.pid);
    if (!p || !p.isBot) return; // a human chooses (the turn timer covers idling)
    delay = BOT_DELAYS[speed] || BOT_DELAYS.normal;
    job = () => botAct(r, p.id);
  } else if (g.stage === 'prep') {
    if (!g.players.some((p) => p.isBot && !p.ready)) return;
    delay = BOT_DELAYS[speed] || BOT_DELAYS.normal;
    job = () => {
      for (const p of g.players) {
        if (g.stage !== 'prep' || g.phase !== 'playing') break;
        if (p.isBot && !p.ready) botAct(r, p.id);
      }
    };
  } else {
    delay = RESOLVE_DELAY;
    job = () => advance(g);
  }
  r.botTimer = setTimeout(() => {
    r.botTimer = null;
    if (r.game !== g || g.phase !== 'playing') return;
    job();
    afterAction(r);
  }, delay);
}

// Turn timer: humans who idle too long in prep (or on a choice) are helped by the bot brain.
function tickTimers() {
  for (const r of rooms.values()) {
    const g = r.game;
    if (!g || g.phase !== 'playing') continue;
    const t = g.settings.turnTimer;
    const late = (p, base) => {
      const offline = !isOnline(+p.id.slice(1));
      const limit = offline ? Math.min(base || 30, 30) : base;
      return limit && Date.now() - g.turnStartedAt > limit * 1000;
    };
    if (g.pending) {
      const p = P(g, g.pending.pid);
      if (!p || p.isBot || !late(p, t ? Math.min(t, 30) : 0)) continue;
      if (p.balance) p.balance.assisted = true;
      applyAction(g, p.id, botAction(g, p.id));
      io.to('room:' + r.code).emit('toast', { type: 'info', text: `⏰ ${p.name} долго думал — выбор сделан автоматически` });
      afterAction(r);
      continue;
    }
    if (g.stage !== 'prep') continue;
    const idle = g.players.filter((p) => !p.isBot && !p.ready && late(p, t));
    if (!idle.length) continue;
    for (const p of idle) {
      if (p.balance) p.balance.assisted = true;
      let guard = 0;
      while (g.stage === 'prep' && !p.ready && guard++ < 40) {
        const a = botAction(g, p.id);
        if (!a || applyAction(g, p.id, a)) applyAction(g, p.id, { type: 'ready' });
      }
    }
    io.to('room:' + r.code).emit('toast', { type: 'info', text: `⏰ Время подготовки вышло — ${idle.map((p) => p.name).join(', ')}: ход доигран автоматически` });
    afterAction(r);
  }
}

async function snapshot(r) {
  if (!r.gameId || !r.game) return;
  try { await q('UPDATE games SET state = $2, seats = $3 WHERE id = $1 AND ended_at IS NULL', [r.gameId, JSON.stringify(r.game), JSON.stringify(r.seats)]); } catch (e) { console.error('snapshot', e); }
}

async function finishGame(r) {
  if (r.finished) return;
  r.finished = true;
  r.status = 'ended';
  const g = r.game;
  const gameId = r.gameId;
  const seats = r.seats;
  emitRoom(r);
  if (!gameId) return;
  try {
    const winner = g.results[0];
    const saved = await q(`UPDATE games SET ended_at = now(), end_reason = $2, winner_name = $3, rounds = $4, log = $5,
                           state = NULL, balance = $6 WHERE id = $1 AND ended_at IS NULL`,
      [gameId, g.endReason, winner.name, g.round, JSON.stringify(g.log.slice(-200)), matchBalance(g)]);
    if (!saved.rowCount) return;
    const humans = g.results.filter((x) => !x.isBot).length;
    const botsShare = g.results.length - humans;
    for (const row of g.results) {
      const seat = g.players.findIndex((p) => p.id === row.id);
      const leftSeat = seats.find((x) => x.left && x.botId === row.id);
      const userId = row.id.startsWith('u') && !leftSeat ? +row.id.slice(1) : null;
      let gems = 0;
      if (userId) {
        gems = (REWARDS.place[row.place - 1] || 10) + row.killsN * REWARDS.kill;
        // fewer gems when you only played against bots
        if (humans === 1 && botsShare > 0) gems = Math.round(gems * REWARDS.bot);
        row.gems = gems;
        const u = (await q('UPDATE users SET gems = gems + $2, games_played = games_played + 1, wins = wins + $3, kills = kills + $4 WHERE id = $1 RETURNING *',
          [userId, gems, row.place === 1 ? 1 : 0, row.killsN])).rows[0];
        await awardAchievements(userId, row, u, { humans });
        await progressQuests(userId, row);
      }
      await q(`INSERT INTO game_players (game_id, seat, user_id, name, is_bot, place, score, kills, bumps, gems_earned, stats)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING`,
        [gameId, seat, userId, row.name, row.isBot, row.place, row.total, row.killsN, row.bumpsN, gems, JSON.stringify(row.stats)]);
    }
    if (r.game === g) emitGame(r);
  } catch (e) { console.error('finish', e); }
}

async function progressQuests(userId, row) {
  const day = dayKey();
  const done = [];
  for (const id of questsForDay(day)) {
    const qd = QUEST_BY_ID[id];
    const add = Math.max(0, Math.floor(qd.gain(row) || 0));
    if (!add) continue;
    const cur = (await q(`INSERT INTO user_quests (user_id, day, quest_id, progress) VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, day, quest_id) DO UPDATE SET progress = user_quests.progress + EXCLUDED.progress
      RETURNING progress, done`, [userId, day, id, add])).rows[0];
    if (!cur.done && cur.progress >= qd.goal) {
      await q('UPDATE user_quests SET done = true WHERE user_id = $1 AND day = $2 AND quest_id = $3', [userId, day, id]);
      await q('UPDATE users SET gems = gems + $2 WHERE id = $1', [userId, qd.gems]);
      done.push({ id, text: qd.text, icon: qd.icon, gems: qd.gems });
    }
  }
  if (done.length) for (const so of userSockets.get(userId) || []) so.emit('quests', done);
}

async function awardAchievements(userId, row, user, ctx) {
  const have = new Set((await q("SELECT item_id FROM user_items WHERE user_id = $1 AND kind = 'ach'", [userId])).rows.map((x) => x.item_id));
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (have.has(a.id)) continue;
    let ok = false;
    try { ok = a.check(row, user, ctx); } catch { ok = false; }
    if (!ok) continue;
    await q("INSERT INTO user_items (user_id, kind, item_id) VALUES ($1, 'ach', $2) ON CONFLICT DO NOTHING", [userId, a.id]);
    await q('UPDATE users SET gems = gems + $2 WHERE id = $1', [userId, a.gems]);
    got.push({ id: a.id, name: a.name, icon: a.icon, gems: a.gems });
  }
  if (got.length) {
    row.achievements = got;
    for (const so of userSockets.get(userId) || []) so.emit('achievements', got);
  }
}

// Keep the room and its settings for a new match.
export function resetToLobby(r) {
  clearTimeout(r.botTimer); r.botTimer = null;
  r.status = 'lobby'; r.game = null; r.gameId = null; r.finished = false;
  r.lastSnap = null; r.lastActive = Date.now();
  r.seats = r.seats.filter((s) => !s.left);
}

function cleanup() {
  const now = Date.now();
  for (const r of rooms.values()) {
    const anyOnline = r.seats.some((s) => !s.isBot && isOnline(s.userId)) || (r.spectators?.size || 0) > 0;
    if (anyOnline) r.lastHuman = now;
    else if (r.status === 'playing' && now - (r.lastHuman || r.createdAt) > 10 * 60_000) { abandon(r); continue; }
    if (!anyOnline && now - r.lastActive > 15 * 60_000) {
      rooms.delete(r.code);
    } else if (anyOnline) {
      if (r.status !== 'playing') r.lastActive = Math.max(r.lastActive, now - 14 * 60_000);
    }
  }
}

// Restore unfinished games after restart
export async function restoreGames() {
  const rows = (await q('SELECT id, room_code, host_id, settings, seats, state FROM games WHERE ended_at IS NULL AND state IS NOT NULL AND started_at > now() - interval \'1 day\'')).rows;
  for (const row of rows) {
    if (rooms.has(row.room_code)) continue;
    const r = {
      code: row.room_code, hostId: row.host_id, status: 'playing', seats: row.seats, game: row.state, gameId: row.id,
      settings: row.settings, isPublic: false, chat: [], createdAt: Date.now(), lastActive: Date.now(),
    };
    migrateState(r.game);
    r.game.turnStartedAt = Date.now();
    rooms.set(r.code, r);
    scheduleNext(r);
  }
  if (rows.length) console.log(`Restored ${rows.length} game(s)`);
}

export { rooms };
