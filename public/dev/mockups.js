// Side-by-side mockups of the card looks and icon looks. The same card code is rendered under each style class.
import '/js/theme.js';
import { initMonoEmoji } from '/js/theme.js';
import { cardEl } from '/js/cardview.js';
import { CARD_STYLES, ICON_STYLES, getLook, setLook } from '/js/looks.js';
import { h } from '/js/util.js';

initMonoEmoji();
const kind = document.body.dataset.kind;
const IDS = ['h_knight', 'e_moon', 'b_tiger', 'e_grove', 'o_imps', 'x_koschei', 'n_fireball', 'coin'];
const SMALL = ['f_witch', 'x_yaga', 's_pirate'];
const look = getLook();
const list = kind === 'cards' ? CARD_STYLES : ICON_STYLES;
const cur = kind === 'cards' ? look.card : look.icon;
const root = document.getElementById('root');
root.append(
  h('h1', {}, kind === 'cards' ? 'Вид карты — 5 вариантов' : 'Значки на картах — 4 варианта'),
  h('p', {}, kind === 'cards'
    ? 'Одни и те же карты в пяти оформлениях. Крупно — как в увеличении и на ПК, мелко — как в лавке на телефоне. Нажми «Выбрать», и игра запомнит вариант (его же можно сменить в игре: Меню → Вид карт).'
    : 'Одни и те же карты с четырьмя видами значков способностей. Крупно и мелко. Нажми «Выбрать» — игра запомнит (Меню → Значки).'),
);
for (const st of list) {
  const wrap = h('div', { class: `mock-cards ${kind === 'cards' ? st.id + ' ' + look.icon : look.card + ' ' + st.id}` });
  for (const id of IDS) { const c = cardEl(id); c.style.setProperty('--w', '176px'); wrap.append(c); }
  const small = h('div', { class: 'sz small-set' });
  for (const id of SMALL) { const c = cardEl(id); c.style.setProperty('--w', '108px'); small.append(c); }
  wrap.append(h('div', { class: 'sz' }, h('div', { class: 'mock-cards', style: { padding: 0, gap: '8px' } }, [...small.children]), 'размер телефона'));
  const btn = h('button', { class: 'btn btn-primary mock-btn' }, st.id === cur ? '✓ Выбрано' : 'Выбрать');
  btn.onclick = () => { setLook(kind === 'cards' ? { card: st.id } : { icon: st.id }); location.reload(); };
  root.append(h('div', { class: 'mock-row' }, h('h2', {}, st.name, h('small', {}, st.desc), h('div', { style: { marginTop: '10px' } }, btn)), wrap));
}
