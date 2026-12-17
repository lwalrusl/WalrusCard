import express from 'express';
import crypto from 'node:crypto';
import { q } from './db.js';
import { AVATARS, CARD_BACKS, CHEST, rollSkin, allSkins, DAILY_GIFT } from '../shared/cosmetics.js';
import { CARD_BY_ID } from '../shared/cards.js';
import { isBad } from './filter.js';
import { isCustomAvatar } from '../shared/avatar.js';

const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? rej(e) : res(k.toString('hex')))));

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(12).toString('hex');
  return `${salt}:${await scrypt(pw, salt)}`;
}
async function checkPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  const h = await scrypt(pw, salt);
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(hash, 'hex'));
}

export function publicUser(u) {
  return { id: u.id, name: u.name, avatar: u.avatar, cardBack: u.card_back, gems: u.gems, skins: u.skins || {},
    gamesPlayed: u.games_played, wins: u.wins, kills: u.kills,
    giftReady: !u.last_gift || new Date(u.last_gift).toDateString() !== new Date().toDateString() };
}

export async function userByToken(token) {
  if (!token || typeof token !== 'string') return null;
  const r = await q('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1', [token]);
  return r.rows[0] || null;
}

async function newSession(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  await q('INSERT INTO sessions (token, user_id) VALUES ($1, $2)', [token, userId]);
  return token;
}

async function ownedItems(userId) {
  const r = await q('SELECT kind, item_id FROM user_items WHERE user_id = $1', [userId]);
  const res = { avatar: [], back: [], skin: [], ach: [] };
  for (const row of r.rows) (res[row.kind] ||= []).push(row.item_id);
  // cosmetics unlocked by achievements
  for (const a of AVATARS) if (a.unlock && res.ach.includes(a.unlock)) res.avatar.push(a.id);
  for (const b of CARD_BACKS) if (b.unlock && res.ach.includes(b.unlock)) res.back.push(b.id);
  for (const a of AVATARS) if (a.price === 0) res.avatar.push(a.id);
  for (const b of CARD_BACKS) if (b.price === 0) res.back.push(b.id);
  return res;
}

const NAME_RE = /^[\p{L}\p{N}_\- ]{2,16}$/u;

export function apiRouter(hooks) {
  const r = express.Router();
  r.use(express.json({ limit: '32kb' }));

  const auth = async (req, res, next) => {
    try {
      const token = (req.headers.authorization || '').replace(/^Bearer /, '');
      const u = await userByToken(token);
      if (!u) return res.status(401).json({ error: 'Нужно войти' });
      req.user = u;
      next();
    } catch (e) { next(e); }
  };

  r.post('/register', async (req, res, next) => {
    try {
      const name = String(req.body.name || '').trim();
      const password = String(req.body.password || '');
      if (!NAME_RE.test(name)) return res.status(400).json({ error: 'Ник: 2–16 букв или цифр' });
      if (isBad(name)) return res.status(400).json({ error: 'Придумай ник подобрее 🙂' });
      if (password.length < 3) return res.status(400).json({ error: 'Пароль хотя бы из 3 символов' });
      const exists = await q('SELECT 1 FROM users WHERE name_lower = $1', [name.toLowerCase()]);
      if (exists.rowCount) return res.status(400).json({ error: 'Такой ник уже занят' });
      const avatar = AVATARS[Math.floor(Math.random() * 6)].id;
      const ins = await q('INSERT INTO users (name, name_lower, pass_hash, avatar) VALUES ($1,$2,$3,$4) RETURNING *',
        [name, name.toLowerCase(), await hashPassword(password), avatar]);
      const token = await newSession(ins.rows[0].id);
      res.json({ token, user: publicUser(ins.rows[0]) });
    } catch (e) { next(e); }
  });

  const attempts = new Map(); // ip -> [timestamps]
  r.post('/login', async (req, res, next) => {
    try {
      const ip = req.ip;
      const now = Date.now();
      const list = (attempts.get(ip) || []).filter((t) => now - t < 60_000);
      if (list.length >= 10) return res.status(429).json({ error: 'Слишком много попыток, подожди минутку' });
      list.push(now); attempts.set(ip, list);
      const name = String(req.body.name || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const u = (await q('SELECT * FROM users WHERE name_lower = $1', [name])).rows[0];
      if (!u || !(await checkPassword(password, u.pass_hash))) return res.status(400).json({ error: 'Неверный ник или пароль' });
      const token = await newSession(u.id);
      res.json({ token, user: publicUser(u) });
    } catch (e) { next(e); }
  });

  r.post('/password', auth, async (req, res, next) => {
    try {
      const { oldPassword, newPassword } = req.body;
      if (String(newPassword || '').length < 3) return res.status(400).json({ error: 'Новый пароль хотя бы из 3 символов' });
      if (!(await checkPassword(String(oldPassword || ''), req.user.pass_hash))) return res.status(400).json({ error: 'Старый пароль неверный' });
      await q('UPDATE users SET pass_hash = $2 WHERE id = $1', [req.user.id, await hashPassword(String(newPassword))]);
      // log out other sessions
      const token = (req.headers.authorization || '').replace(/^Bearer /, '');
      await q('DELETE FROM sessions WHERE user_id = $1 AND token <> $2', [req.user.id, token]);
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  r.post('/daily', auth, async (req, res, next) => {
    try {
      const upd = await q(`UPDATE users SET gems = gems + $2, last_gift = CURRENT_DATE
        WHERE id = $1 AND (last_gift IS NULL OR last_gift < CURRENT_DATE) RETURNING *`, [req.user.id, DAILY_GIFT]);
      if (!upd.rowCount) return res.status(400).json({ error: 'Подарок уже получен сегодня. Приходи завтра.' });
      res.json({ user: publicUser(upd.rows[0]), gift: DAILY_GIFT });
    } catch (e) { next(e); }
  });

  r.post('/logout', auth, async (req, res) => {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    await q('DELETE FROM sessions WHERE token = $1', [token]);
    res.json({ ok: true });
  });

  r.get('/me', auth, async (req, res) => {
    res.json({ user: publicUser(req.user), items: await ownedItems(req.user.id), activeRoom: hooks.activeRoomOf(req.user.id) });
  });

  r.post('/profile', auth, async (req, res, next) => {
    try {
      const items = await ownedItems(req.user.id);
      const { avatar, cardBack } = req.body;
      if (avatar && !items.avatar.includes(avatar) && !isCustomAvatar(avatar)) return res.status(400).json({ error: 'Аватар не открыт' });
      if (cardBack && !items.back.includes(cardBack)) return res.status(400).json({ error: 'Рубашка не открыта' });
      const u = (await q('UPDATE users SET avatar = COALESCE($2, avatar), card_back = COALESCE($3, card_back) WHERE id = $1 RETURNING *',
        [req.user.id, avatar || null, cardBack || null])).rows[0];
      res.json({ user: publicUser(u) });
    } catch (e) { next(e); }
  });

  r.post('/buy', auth, async (req, res, next) => {
    try {
      const { kind, id } = req.body;
      const list = kind === 'avatar' ? AVATARS : kind === 'back' ? CARD_BACKS : null;
      const item = list && list.find((x) => x.id === id);
      if (!item) return res.status(400).json({ error: 'Нет такого товара' });
      if (item.price == null) return res.status(400).json({ error: 'Это награда за достижение — её нельзя купить' });
      const items = await ownedItems(req.user.id);
      if (items[kind].includes(id)) return res.status(400).json({ error: 'Уже куплено' });
      const upd = await q('UPDATE users SET gems = gems - $2 WHERE id = $1 AND gems >= $2 RETURNING *', [req.user.id, item.price]);
      if (!upd.rowCount) return res.status(400).json({ error: 'Не хватает кристаллов' });
      await q('INSERT INTO user_items (user_id, kind, item_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [req.user.id, kind, id]);
      res.json({ user: publicUser(upd.rows[0]), items: await ownedItems(req.user.id) });
    } catch (e) { next(e); }
  });

  r.post('/chest', auth, async (req, res, next) => {
    try {
      const upd = await q('UPDATE users SET gems = gems - $2 WHERE id = $1 AND gems >= $2 RETURNING *', [req.user.id, CHEST.price]);
      if (!upd.rowCount) return res.status(400).json({ error: 'Не хватает кристаллов' });
      const items = await ownedItems(req.user.id);
      const got = [];
      let refund = 0;
      for (let i = 0; i < CHEST.size; i++) {
        const s = rollSkin();
        const dup = items.skin.includes(s.id) || got.some((g) => g.id === s.id);
        if (dup) refund += CHEST.dupGems;
        else await q('INSERT INTO user_items (user_id, kind, item_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [req.user.id, 'skin', s.id]);
        got.push({ ...s, dup });
      }
      let u = upd.rows[0];
      if (refund) u = (await q('UPDATE users SET gems = gems + $2 WHERE id = $1 RETURNING *', [req.user.id, refund])).rows[0];
      res.json({ got, refund, user: publicUser(u), items: await ownedItems(req.user.id) });
    } catch (e) { next(e); }
  });

  r.post('/equip-skin', auth, async (req, res, next) => {
    try {
      const { card, skin } = req.body;
      if (typeof card !== 'string' || !Object.hasOwn(CARD_BY_ID, card)) return res.status(400).json({ error: 'Карта не найдена' });
      if (skin) {
        const items = await ownedItems(req.user.id);
        if (!items.skin.includes(skin) || !skin.startsWith(card + ':')) return res.status(400).json({ error: 'Эффект не открыт' });
      }
      const u = (await q(`UPDATE users SET skins = CASE WHEN $3::text IS NULL THEN skins - $2::text
        ELSE jsonb_set(skins, ARRAY[$2::text], to_jsonb($3::text)) END WHERE id = $1 RETURNING *`,
      [req.user.id, card, skin || null])).rows[0];
      res.json({ user: publicUser(u) });
    } catch (e) { next(e); }
  });

  r.get('/history', auth, async (req, res, next) => {
    try {
      const rows = (await q(`
        SELECT g.id, g.room_code, g.started_at, g.ended_at, g.end_reason, g.winner_name, g.rounds, g.settings,
               gp.place, gp.score, gp.kills, gp.bumps, gp.gems_earned,
               (SELECT json_agg(json_build_object('name', x.name, 'place', x.place, 'score', x.score, 'bot', x.is_bot) ORDER BY x.place)
                  FROM game_players x WHERE x.game_id = g.id) AS players
        FROM game_players gp JOIN games g ON g.id = gp.game_id
        WHERE gp.user_id = $1 AND g.ended_at IS NOT NULL
        ORDER BY g.ended_at DESC LIMIT 30`, [req.user.id])).rows;
      res.json({ games: rows });
    } catch (e) { next(e); }
  });

  r.get('/achievements', auth, async (req, res, next) => {
    try {
      const rows = (await q("SELECT item_id, acquired_at FROM user_items WHERE user_id = $1 AND kind = 'ach'", [req.user.id])).rows;
      res.json({ have: Object.fromEntries(rows.map((x) => [x.item_id, x.acquired_at])) });
    } catch (e) { next(e); }
  });

  r.get('/game/:id', auth, async (req, res, next) => {
    try {
      const id = +req.params.id;
      const g = (await q('SELECT id, room_code, started_at, ended_at, end_reason, winner_name, rounds, log FROM games WHERE id = $1', [id])).rows[0];
      if (!g) return res.status(404).json({ error: 'Партия не найдена' });
      const players = (await q('SELECT seat, user_id, name, is_bot, place, score, kills, bumps, stats FROM game_players WHERE game_id = $1 ORDER BY place', [id])).rows;
      if (!players.some((p) => p.user_id === req.user.id)) return res.status(403).json({ error: 'Ты не участвовал в этой партии' });
      res.json({ game: g, players });
    } catch (e) { next(e); }
  });

  r.get('/stats', auth, async (req, res, next) => {
    try {
      const row = (await q(`SELECT count(*)::int AS games,
          count(*) FILTER (WHERE place = 1)::int AS wins,
          coalesce(round(avg(score), 1), 0)::float AS avg_score,
          coalesce(max(score), 0)::int AS best_score,
          coalesce(sum(kills), 0)::int AS kills,
          coalesce(sum(bumps), 0)::int AS bumps,
          coalesce(sum((stats->>'dmgDealt')::int), 0)::int AS dmg,
          coalesce(sum((stats->>'healed')::int), 0)::int AS healed,
          coalesce(sum((stats->>'bought')::int), 0)::int AS bought,
          coalesce(sum((stats->>'allies')::int), 0)::int AS allies,
          coalesce(sum((stats->>'legends')::int), 0)::int AS legends,
          coalesce(sum((stats->>'cardsDestroyed')::int), 0)::int AS destroyed,
          coalesce(sum(gems_earned), 0)::int AS gems
        FROM game_players WHERE user_id = $1`, [req.user.id])).rows[0];
      res.json({ stats: row });
    } catch (e) { next(e); }
  });

  r.get('/quests', auth, async (req, res, next) => {
    try {
      const { questsForDay, dayKey, QUEST_BY_ID } = await import('../shared/quests.js');
      const day = dayKey();
      const ids = questsForDay(day);
      const rows = (await q('SELECT quest_id, progress, done FROM user_quests WHERE user_id = $1 AND day = $2', [req.user.id, day])).rows;
      const by = Object.fromEntries(rows.map((x) => [x.quest_id, x]));
      res.json({ day, quests: ids.map((id) => { const qd = QUEST_BY_ID[id]; return { id, icon: qd.icon, text: qd.text, goal: qd.goal, gems: qd.gems, progress: Math.min(qd.goal, by[id]?.progress || 0), done: !!by[id]?.done }; }) });
    } catch (e) { next(e); }
  });

  r.get('/leaderboard', async (req, res, next) => {
    try {
      const rows = (await q('SELECT name, avatar, wins, games_played, kills FROM users ORDER BY wins DESC, games_played DESC LIMIT 20')).rows;
      res.json({ players: rows });
    } catch (e) { next(e); }
  });

  r.get('/catalog', (req, res) => res.json({ avatars: AVATARS, backs: CARD_BACKS, chest: CHEST, skinsTotal: allSkins().length }));

  r.get('/rooms', auth, (req, res) => res.json({ rooms: hooks.listRooms(), online: hooks.onlineCount() }));

  r.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  });
  return r;
}
