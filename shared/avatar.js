// Custom avatar codes: "c:<kind>.<hat>.<outfit>.<hair>" — built in the avatar constructor.
export const AV_KINDS = ['human', 'elf', 'orc', 'dwarf', 'fey', 'wolf', 'fox', 'bear', 'tiger', 'hare', 'lion', 'owl', 'squirrel'];
export const AV_KIND_NAMES = {
  human: 'Человек', elf: 'Леший', orc: 'Чёрт', dwarf: 'Чудин', fey: 'Кикимора', wolf: 'Волк', fox: 'Лис', bear: 'Медведь',
  tiger: 'Тигр', hare: 'Заяц', lion: 'Лев', owl: 'Сова', squirrel: 'Белка',
};
export const AV_HATS = ['none', 'crown', 'witch', 'helmet', 'plume', 'hood', 'tophat', 'kerchief', 'flowers', 'horns', 'feathers', 'mushroom', 'nightcap', 'halo', 'lamp'];
export const AV_HAT_NAMES = {
  none: 'Без шапки', crown: 'Корона', witch: 'Колпак', helmet: 'Шлем', plume: 'Шлем с пером', hood: 'Капюшон', tophat: 'Цилиндр',
  kerchief: 'Платок', flowers: 'Венок', horns: 'Рогатый шлем', feathers: 'Перья', mushroom: 'Грибная шляпа', nightcap: 'Ночной колпак', halo: 'Нимб', lamp: 'Каска с фонарём',
};
export const AV_COLORS = ['#3b82f6', '#22c55e', '#ef4444', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#64748b'];
export const AV_HAIR = ['#7c4a1e', '#1f2937', '#fbbf24', '#ea580c', '#e5e7eb', '#f472b6', '#60a5fa', '#a3e635'];

const RE = /^c:([a-z]+)\.([a-z]+)\.(\d)\.(\d)$/;
export function parseAvatar(code) {
  const m = RE.exec(String(code || ''));
  if (!m) return null;
  const [, kind, hat, o, hh] = m;
  if (!AV_KINDS.includes(kind) || !AV_HATS.includes(hat) || +o >= AV_COLORS.length || +hh >= AV_HAIR.length) return null;
  return { kind, hat, outfit: +o, hair: +hh };
}
export const isCustomAvatar = (code) => !!parseAvatar(code);
