// Dev-only card showcase: /dev/cards.html?w=200&ids=a,b&skin=gold
import { CARDS } from '/shared/cards.js';
import { cardEl } from '/js/cardview.js';
const q = new URLSearchParams(location.search);
const w = q.get('w') || '190';
const ids = q.get('ids') ? q.get('ids').split(',') : CARDS.map((c) => c.id);
const grid = document.getElementById('grid');
for (const id of ids) {
  const el = cardEl(id, { skin: q.get('skin') ? id + ':' + q.get('skin') : null, gold: q.has('gold'), bonus: +(q.get('bonus') || 0) });
  el.style.setProperty('--w', w + 'px');
  grid.append(el);
}
