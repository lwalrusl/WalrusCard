// Gallery of generated pictures: which cards / icons / race emblems are already in the game.
import '/js/theme.js';
import { initMonoEmoji } from '/js/theme.js';
import { cardEl } from '/js/cardview.js';
import { glyph } from '/js/glyphs.js';
import { ART } from '/js/art-manifest.js';
import { RACES } from '/shared/cards.js';
import { h } from '/js/util.js';
initMonoEmoji();
const sheets = await (await fetch('/dev/art-sheets.json')).json();
const root = document.getElementById('root');
const total = sheets.filter((s) => s.kind === 'cards').reduce((n, s) => n + s.cells.length, 0);
root.append(h('h1', {}, 'Картинки: что уже в игре'),
  h('p', {}, `Карт с картинкой: ${ART.cards.length} из ${total} · иконок: ${ART.icons.length} · гербов рас: ${ART.races.length} · фонов: ${ART.assets.length}. `,
    'Промпты — в art/prompts/, импорт — python tools/art/import.py (подробно в art/README.md). Бледные — ещё без картинки.'));
for (const s of sheets) {
  const have = (k) => (s.kind === 'cards' ? ART.cards : s.kind === 'icons' ? ART.icons : ART.races).includes(k);
  const done = s.cells.filter(have).length;
  const cells = s.cells.map((k) => {
    if (s.kind === 'cards') { const c = cardEl(k); c.style.setProperty('--w', '110px'); return h('div', { class: `art-cell ${have(k) ? '' : 'missing'}` }, c, h('code', {}, k)); }
    const inner = s.kind === 'races' ? (have(k) ? `<span class="gmask" style="--m:url('/img/gen/races/${k}.png?v=${ART.v}');width:44px;height:44px;display:block"></span>` : RACES[k]?.icon || '?') : glyph(k);
    return h('div', { class: 'art-cell' }, h('div', { class: `icon-cell ${have(k) ? '' : 'missing'}`, html: inner }), h('code', {}, k));
  });
  root.append(h('div', { class: 'art-sheet' }, h('h2', {}, s.name, h('small', { class: done === s.cells.length ? 'done' : '' }, `${done}/${s.cells.length}`)), h('div', { class: 'art-cells' }, cells)));
}
