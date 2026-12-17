// The chosen look of cards and card icons (Меню → Вид карт / Значки). Stored per browser, applied as body classes.
import { ls } from './util.js';
export const CARD_STYLES = [
  { id: 'cs-grim', name: 'А · Гримуар', desc: 'Овальный портрет в латунном кольце, изогнутая лента имени, гранёный кристалл цены.' },
  { id: 'cs-icon', name: 'Б · Икона', desc: 'Рисунок на всю верхнюю часть, имя на тёмной полосе поверх рисунка, цена — монета.' },
  { id: 'cs-clean', name: 'В · Ясный', desc: 'Плоская рамка цвета расы, имя сверху, прямоугольный рисунок. Ничего лишнего.' },
  { id: 'cs-lubok', name: 'Г · Лубок', desc: 'Светлая бумага, толстая чёрная рамка и красная обводка, как народная гравюра. Самый контрастный.' },
  { id: 'cs-side', name: 'Д · Свиток', desc: 'Рисунок слева во всю высоту, все значки справа одним столбцом — сверху вниз, как список.' },
];
export const ICON_STYLES = [
  { id: 'is-plate', name: '1 · Плашки', desc: 'Цветные плашки с эмодзи и числом (как сейчас).' },
  { id: 'is-glyph', name: '2 · Знаки', desc: 'Те же плашки, но со своими одноцветными рисунками — одинаково видно на любом телефоне.' },
  { id: 'is-medal', name: '3 · Медали', desc: 'Круглые жетоны: крупная цифра на фоне рисунка, цель — значок в углу.' },
  { id: 'is-line', name: '4 · Строки', desc: 'Каждая способность — строка: знак, число, слово и цель. Понятнее всего, но мельче.' },
];
export const DEFAULT_LOOK = { card: 'cs-side', icon: 'is-glyph' };
// one-time switch: everyone who still had the old default «Икона» gets the new «Свиток» (a deliberate later choice is kept)
const LOOK_VER = '2';
if (typeof localStorage !== 'undefined' && ls('zv_look_ver') !== LOOK_VER) {
  if (!ls('zv_cardstyle') || ls('zv_cardstyle') === 'cs-icon') ls('zv_cardstyle', DEFAULT_LOOK.card);
  ls('zv_look_ver', LOOK_VER);
}
export function getLook() {
  const card = ls('zv_cardstyle'), icon = ls('zv_iconstyle');
  return {
    card: CARD_STYLES.some((s) => s.id === card) ? card : DEFAULT_LOOK.card,
    icon: ICON_STYLES.some((s) => s.id === icon) ? icon : DEFAULT_LOOK.icon,
  };
}
export function applyLook() {
  const l = getLook();
  const b = document.body;
  for (const s of [...CARD_STYLES, ...ICON_STYLES]) b.classList.remove(s.id);
  b.classList.add(l.card, l.icon);
  applyIcons();
}
export function setLook(part) {
  if (part.card) ls('zv_cardstyle', part.card);
  if (part.icon) ls('zv_iconstyle', part.icon);
  if (typeof document !== 'undefined' && !document.body.classList.contains('mock-page')) applyLook();
}

// Ability icons on cards can be hidden (button in the game's top bar) — then only the picture is seen,
// and on a mouse device the icons appear while the pointer is over a card.
export function iconsShown() { return ls('zv_icons') !== 'off'; }
export function applyIcons() { document.body.classList.toggle('icons-off', !iconsShown()); }
export function toggleIcons() { ls('zv_icons', iconsShown() ? 'off' : 'on'); applyIcons(); return iconsShown(); }
