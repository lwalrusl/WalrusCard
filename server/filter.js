// Tiny kid-safety filter for nicknames and chat. Not exhaustive — catches the common roots.
const ROOTS = ['хуй', 'хуе', 'хуё', 'пизд', 'ебат', 'ебан', 'ёбан', 'еблан', 'бляд', 'блят', 'сука', 'мудак', 'мудил', 'залуп', 'пидор', 'пидар', 'гандон', 'шлюх', 'дроч',
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'nigg', 'fag'];
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '')
  .replace(/0/g, 'о').replace(/3/g, 'з').replace(/@/g, 'а');

export function isBad(text) {
  const n = norm(String(text));
  return ROOTS.some((r) => n.includes(r.replace(/ё/g, 'е')));
}
export function clean(text) {
  return String(text).split(/(\s+)/).map((w) => (isBad(w) ? '🌸'.repeat(Math.min(3, Math.max(1, Math.round(w.length / 3)))) : w)).join('');
}
