// Heroes: passive abilities chosen in the lobby (like Wizard Ability tiles in the reference).
export const TANK_HP = { max: 30, start: 26, revive: 24 };
export const HEALER_RECOVERY = 2;
export const FRIEND_ALLY_COINS = 4;

export const HEROES = [
  { id: 'tank',     name: 'Кузнец Бронебок',  icon: '🛡️', desc: `Здоровье до ${TANK_HP.max} ❤️, начинает с ${TANK_HP.start} ❤️ и возвращается после нокаута с ${TANK_HP.revive} ❤️.` },
  { id: 'merchant', name: 'Купчиха Серебрянка', icon: '🪙', desc: 'Легенды стоят на 2 🪙 дешевле.' },
  { id: 'archer',   name: 'Стрелец Меткий Глаз', icon: '🎯', desc: 'Атаки по выбранному врагу бьют на 1 💥 сильнее, а нокаут даёт ещё +1 ⭐.' },
  { id: 'healer',   name: 'Бабка-знахарка',   icon: '🌿', desc: `В начале каждого раунда лечится на ${HEALER_RECOVERY} ❤️.` },
  { id: 'alchemist',name: 'Чудской алхимик',  icon: '⚗️', desc: 'В стартовой колоде Ведьмин котёл вместо одного Медяка.' },
  { id: 'friend',   name: 'Побратим нечисти', icon: '🤝', desc: `Каждый сработавший Союз даёт ещё +${FRIEND_ALLY_COINS} 🪙.` },
];
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
