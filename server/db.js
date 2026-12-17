import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is required');
}
export const pool = new pg.Pool({ connectionString: url, max: 10 });

export const q = (text, params) => pool.query(text, params);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  name_lower TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT 'a1',
  card_back TEXT NOT NULL DEFAULT 'back1',
  gems INT NOT NULL DEFAULT 100,
  skins JSONB NOT NULL DEFAULT '{}'::jsonb,
  games_played INT NOT NULL DEFAULT 0,
  wins INT NOT NULL DEFAULT 0,
  kills INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS user_items (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, item_id)
);
CREATE TABLE IF NOT EXISTS games (
  id SERIAL PRIMARY KEY,
  room_code TEXT NOT NULL,
  host_id INT REFERENCES users(id) ON DELETE SET NULL,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  seats JSONB,
  state JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  end_reason TEXT,
  winner_name TEXT,
  rounds INT,
  log JSONB
);
CREATE TABLE IF NOT EXISTS game_players (
  game_id INT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  seat INT NOT NULL,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT false,
  place INT,
  score INT,
  kills INT,
  bumps INT,
  gems_earned INT,
  stats JSONB,
  PRIMARY KEY (game_id, seat)
);
CREATE INDEX IF NOT EXISTS game_players_user ON game_players(user_id);
ALTER TABLE games ADD COLUMN IF NOT EXISTS balance JSONB;
CREATE INDEX IF NOT EXISTS games_balance_id ON games(id) WHERE balance IS NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_gift DATE;
CREATE TABLE IF NOT EXISTS user_quests (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  quest_id TEXT NOT NULL,
  progress INT NOT NULL DEFAULT 0,
  done BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, day, quest_id)
);
`;

export async function migrate() {
  for (let i = 0; i < 30; i++) {
    try {
      await q(SCHEMA);
      return;
    } catch (e) {
      if (i === 29) throw e;
      console.log('DB not ready, retrying...', e.code || e.message);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}
