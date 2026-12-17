import { collectibleCards, RARITIES } from './cards.js';

// Avatars: drawn in SVG on the client by id. price 0 = free.
export const AVATARS = [
  { id: 'a1', name: 'Морж-воин', price: 0 },
  { id: 'a2', name: 'Кот-баюн', price: 0 },
  { id: 'a3', name: 'Болотная жаба', price: 0 },
  { id: 'a4', name: 'Лиса', price: 0 },
  { id: 'a5', name: 'Медведь', price: 0 },
  { id: 'a6', name: 'Филин', price: 0 },
  { id: 'a7', name: 'Ледяной рыцарь', price: 60 },
  { id: 'a8', name: 'Змеёныш', price: 120 },
  { id: 'a9', name: 'Индрик', price: 120 },
  { id: 'a10', name: 'Чудской истукан', price: 90 },
  { id: 'a11', name: 'Призрак', price: 90 },
  { id: 'a12', name: 'Кот-князь', price: 200 },
  { id: 'a13', name: 'Золотой морж', price: null, unlock: 'first_win' },
  { id: 'a14', name: 'Звёздный Индрик', price: null, unlock: 'games_10' },
];

export const CARD_BACKS = [
  { id: 'back1', name: 'Лунная ночь', price: 0, colors: ['#312e81', '#6366f1', '#fbbf24'] },
  { id: 'back2', name: 'Чаща', price: 0, colors: ['#14532d', '#22c55e', '#fef08a'] },
  { id: 'back3', name: 'Пепелище', price: 50, colors: ['#7f1d1d', '#f97316', '#fde047'] },
  { id: 'back4', name: 'Омут', price: 50, colors: ['#0c4a6e', '#38bdf8', '#e0f2fe'] },
  { id: 'back5', name: 'Кровь с молоком', price: 80, colors: ['#9d174d', '#f472b6', '#fdf2f8'] },
  { id: 'back6', name: 'Старое золото', price: 150, colors: ['#78350f', '#f59e0b', '#fffbeb'] },
  { id: 'back7', name: 'Северное сияние', price: 250, colors: ['#4c1d95', '#ec4899', '#22d3ee'], rainbow: true },
  { id: 'back8', name: 'Победная', price: null, unlock: 'wins_5', colors: ['#1c1917', '#f59e0b', '#fde047'] },
  { id: 'back9', name: 'Звездопад', price: null, unlock: 'big_score', colors: ['#0f172a', '#6366f1', '#f0abfc'] },
  { id: 'back10', name: 'Змеиная', price: null, unlock: 'triple_ko', colors: ['#14532d', '#dc2626', '#facc15'] },
];

export const SKIN_VARIANTS = {
  gold:  { name: 'Фольга', weight: 1, desc: 'Металлический блик на иллюстрации' },
  holo:  { name: 'Призма', weight: 2, desc: 'Радужный перелив на иллюстрации' },
  night: { name: 'Звёздная пыль', weight: 4, desc: 'Холодное сияние и россыпь звёзд' },
  candy: { name: 'Угли', weight: 4, desc: 'Тёплый отблеск и искры' },
};

export const CHEST = { price: 60, size: 3, dupGems: 8 };

export function allSkins() {
  const res = [];
  for (const c of collectibleCards()) {
    if (c.rarity === 'starter' && c.id === 'fizzle') { /* even fizzle gets skins - fun */ }
    for (const v of Object.keys(SKIN_VARIANTS)) res.push({ id: `${c.id}:${v}`, card: c.id, variant: v, rarity: c.rarity });
  }
  return res;
}

// Weighted random pick for chest
export function rollSkin(rng = Math.random) {
  const list = allSkins();
  const w = (s) => SKIN_VARIANTS[s.variant].weight * (RARITIES[s.rarity].order >= 4 ? 0.6 : 1);
  const total = list.reduce((a, s) => a + w(s), 0);
  let r = rng() * total;
  for (const s of list) { r -= w(s); if (r <= 0) return s; }
  return list[list.length - 1];
}

export const DAILY_GIFT = 25;

export const REWARDS = { place: [40, 25, 15, 10, 10], kill: 3, bot: 0.5 };

// Achievements: checked at the end of every game. `check(row, user, ctx)`.
export const ACHIEVEMENTS = [
  { id: 'first_game', name: 'Первая ночь', icon: '🕯️', desc: 'Сыграй первую партию', gems: 20, check: (r, u) => u.games_played >= 1 },
  { id: 'first_win', name: 'Первая победа', icon: '🏆', desc: 'Победи в партии', gems: 50, check: (r) => r.place === 1 },
  { id: 'first_ko', name: 'Первая кровь', icon: '🩸', desc: 'Нокаутируй противника', gems: 20, check: (r) => r.killsN >= 1 },
  { id: 'triple_ko', name: 'Гроза капища', icon: '💥', desc: '3 нокаута за одну партию', gems: 60, check: (r) => r.killsN >= 3 },
  { id: 'no_bumps', name: 'Без единого шрама', icon: '😇', desc: 'Закончи партию без шрамов', gems: 30, check: (r) => r.bumpsN === 0 },
  { id: 'legend', name: 'Легенда в руках', icon: '🌟', desc: 'Купи Легенду', gems: 30, check: (r) => (r.stats.legends || 0) >= 1 },
  { id: 'two_legends', name: 'Коллекционер легенд', icon: '👑', desc: 'Купи 2 Легенды за партию', gems: 60, check: (r) => (r.stats.legends || 0) >= 2 },
  { id: 'thinner', name: 'Очищение огнём', icon: '🔥', desc: 'Уничтожь 4 карты за партию', gems: 30, check: (r) => r.stats.cardsDestroyed >= 4 },
  { id: 'healer', name: 'Знахарь', icon: '🌿', desc: 'Вылечи 15 ❤️ за партию', gems: 30, check: (r) => r.stats.healed >= 15 },
  { id: 'allies', name: 'Побратимы', icon: '🤝', desc: 'Сработай 8 Союзов за партию', gems: 40, check: (r) => (r.stats.allies || 0) >= 8 },
  { id: 'big_score', name: 'Звездопад', icon: '⭐', desc: 'Набери 20 звёзд за партию', gems: 50, check: (r) => r.total >= 20 },
  { id: 'friends', name: 'Живые за столом', icon: '👥', desc: 'Сыграй с другим живым игроком', gems: 40, check: (r, u, ctx) => ctx.humans >= 2 },
  { id: 'games_10', name: 'Бывалый', icon: '🎖️', desc: 'Сыграй 10 партий', gems: 80, check: (r, u) => u.games_played >= 10 },
  { id: 'wins_5', name: 'Чемпион', icon: '🥇', desc: 'Победи 5 раз', gems: 100, check: (r, u) => u.wins >= 5 },
];
