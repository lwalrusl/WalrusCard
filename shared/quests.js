// Daily quests: the same 3 quests for everyone each day, progress counted at the end of every game.
const RACE_NAMES = { human: 'людей', elf: 'леших', orc: 'чертей', beast: 'оборотней', dwarf: 'чуди', fey: 'кикимор', sea: 'водяных' };

export const QUESTS = [
  { id: 'games', icon: '🎮', text: 'Сыграй 2 партии', goal: 2, gems: 30, gain: () => 1 },
  { id: 'win', icon: '🏆', text: 'Победи в партии', goal: 1, gems: 40, gain: (r) => (r.place === 1 ? 1 : 0) },
  { id: 'dmg', icon: '💥', text: 'Нанеси 15 урона', goal: 15, gems: 25, gain: (r) => r.stats.dmgDealt || 0 },
  { id: 'allies', icon: '🤝', text: 'Сработай 4 Союза', goal: 4, gems: 25, gain: (r) => r.stats.allies || 0 },
  { id: 'buy', icon: '🛒', text: 'Купи 8 карт', goal: 8, gems: 20, gain: (r) => r.stats.bought || 0 },
  { id: 'heal', icon: '❤️', text: 'Вылечи 10 здоровья', goal: 10, gems: 20, gain: (r) => r.stats.healed || 0 },
  { id: 'legend', icon: '🌟', text: 'Купи Легенду', goal: 1, gems: 30, gain: (r) => r.stats.legends || 0 },
  { id: 'ko', icon: '🥊', text: 'Нокаутируй врага', goal: 1, gems: 30, gain: (r) => r.killsN || 0 },
  { id: 'thin', icon: '🧹', text: 'Уничтожь 3 карты', goal: 3, gems: 20, gain: (r) => r.stats.cardsDestroyed || 0 },
  ...Object.entries(RACE_NAMES).map(([race, name]) => ({
    id: 'race_' + race, icon: '🃏', text: `Сыграй 6 карт ${name}`, goal: 6, gems: 25, gain: (r) => (r.stats.races && r.stats.races[race]) || 0,
  })),
];
export const QUEST_BY_ID = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

export function dayKey(d = new Date()) { return d.toISOString().slice(0, 10); }

// Deterministic pick of 3 distinct quests for a given day (at most one race quest).
export function questsForDay(day = dayKey()) {
  let h = 0;
  for (const c of day) h = (h * 131 + c.charCodeAt(0)) >>> 0;
  const rnd = () => { h = (h * 1103515245 + 12345) >>> 0; return h / 4294967296; };
  const pool = QUESTS.map((q) => q.id);
  const out = [];
  while (out.length < 3 && pool.length) {
    const id = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    if (id.startsWith('race_') && out.some((x) => x.startsWith('race_'))) continue;
    out.push(id);
  }
  return out;
}
