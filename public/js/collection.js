import { h, toast, modal, sleep } from './util.js';
import * as FX from './fx.js';
import { store, api } from './api.js';
import { cardEl, setCardSkin, zoomCardModal } from './cardview.js';
import { collectibleCards, RACES, RARITIES } from '/shared/cards.js';
import { SKIN_VARIANTS, CHEST, AVATARS, CARD_BACKS, ACHIEVEMENTS } from '/shared/cosmetics.js';
import { avatarHTML, cardBackHTML, chestSVG } from './art.js';
import { sound } from './sound.js';
import { profileModal } from './main.js';
import { raceGlyph } from './glyphs.js';

let raceFilter = 'all';

export async function renderCollection(body, refreshMe) {
  await refreshMe();
  const owned = new Set(store.items.skin);
  const cards = collectibleCards().filter((c) => raceFilter === 'all' || c.race === raceFilter)
    .sort((a, b) => RARITIES[a.rarity].order - RARITIES[b.rarity].order || a.cost - b.cost);
  const total = collectibleCards().length * Object.keys(SKIN_VARIANTS).length;
  const filters = h('div', { class: 'row gap wrap filters' },
    h('button', { class: `race-filter ${raceFilter === 'all' ? 'sel' : ''}`, style: { '--race': '#9a7650' }, onclick: () => { raceFilter = 'all'; rerender(); } }, '✨ Все'),
    Object.entries(RACES).map(([id, r]) => h('button', { class: `race-filter ${raceFilter === id ? 'sel' : ''}`, style: { '--race': id === 'neutral' ? '#9a7650' : r.color }, onclick: () => { raceFilter = id; rerender(); } }, h('span', { html: raceGlyph(id, r.icon) }), ' ', r.name)));
  const rerender = () => { body.replaceChildren(); renderCollection(body, refreshMe); };
  body.append(h('div', { class: 'panel wide' },
    h('div', { class: 'row between wrap' },
      h('h3', {}, `🃏 Эффекты карт (${owned.size} / ${total})`),
      h('button', { class: 'btn btn-accent', onclick: () => openChest(rerender) }, `🎁 Открыть сундук (💎 ${CHEST.price})`)),
    h('p', { class: 'muted' }, 'Выбери эффект под картой. Его увидят все игроки.'),
    filters,
    h('div', { class: 'collection-grid' }, cards.map((c) => {
      let equipped = store.user.skins[c.id] || null;
      let saving = false;
      const card = cardEl(c.id, { cls: 'small', lazyArt: true, skin: equipped, onclick: () => zoomCardModal(c.id, { skin: equipped }) });
      const buttons = [[null, h('button', { class: 'skin-dot base', 'aria-label': 'Без эффекта', title: 'Без эффекта', onclick: () => equip(null) }, '○')],
        ...Object.entries(SKIN_VARIANTS).map(([v, info]) => {
          const id = `${c.id}:${v}`;
          const has = owned.has(id);
          return [id, h('button', { class: `skin-dot sd-${v} ${has ? '' : 'locked'}`,
            'aria-label': info.name, title: has ? `${info.name} · ${info.desc}` : `${info.name} — найди в сундуке`,
            onclick: () => has ? equip(id) : toast('Этот эффект можно найти в сундуке') }, has ? '●' : '🔒')];
        })];

      function select(skin) {
        equipped = skin;
        setCardSkin(card, skin);
        for (const [id, button] of buttons) {
          button.classList.toggle('sel', id === skin);
          button.setAttribute('aria-pressed', String(id === skin));
        }
      }

      async function equip(skin) {
        if (saving || skin === equipped) return;
        saving = true;
        const previous = equipped;
        select(skin);
        try {
          const { user } = await api('/equip-skin', { card: c.id, skin });
          if (store.user?.id === user.id) {
            const applied = user.skins[c.id];
            if (applied) store.user.skins[c.id] = applied;
            else delete store.user.skins[c.id];
          }
          sound.play('pop');
        } catch (e) {
          select(previous);
          toast(e.message, 'error');
        } finally { saving = false; }
      }

      select(equipped);
      return h('div', { class: 'coll-item' }, card, h('div', { class: 'skin-row' }, buttons.map(([, button]) => button)));
    }))));
}

async function openChest(rerender) {
  try {
    const r = await api('/chest', {});
    store.user = r.user; store.items = r.items;
    const row = h('div', { class: 'chest-row' });
    const close = modal(h('div', { class: 'chest-modal' }, h('div', { class: 'chest-ico chest-open', html: chestSVG(true) }), h('h3', {}, 'Сундук открыт'), row,
      r.refund ? h('p', { class: 'muted' }, `Повторки превратились в 💎 ${r.refund}`) : null), { cls: 'wide', onClose: rerender });
    sound.play('event');
    for (const s of r.got) {
      await sleep(450);
      row.append(h('div', { class: 'chest-card' }, cardEl(s.card, { skin: s.id, cls: 'small reveal' }),
        h('b', {}, SKIN_VARIANTS[s.variant].name), s.dup ? h('small', { class: 'muted' }, 'повторка') : h('small', { class: 'new' }, 'Новый')));
      sound.play(s.dup ? 'pop' : 'buy');
      const last = row.lastElementChild?.querySelector('.card');
      if (last && !s.dup) FX.goldShower(last);
    }
    void close;
  } catch (e) { toast(e.message, 'error'); }
}

export async function renderShop(body, refreshMe) {
  await refreshMe();
  const rerender = () => { body.replaceChildren(); renderShop(body, refreshMe); };
  const buy = async (kind, id) => {
    try { const r = await api('/buy', { kind, id }); store.user = r.user; store.items = r.items; sound.play('buy'); toast('Куплено.', 'ok'); rerender(); } catch (e) { toast(e.message, 'error'); }
  };
  body.append(h('div', { class: 'panel wide' },
    h('h3', {}, '🛍️ Магазин'),
    h('p', { class: 'muted' }, `💎 У тебя ${store.user.gems} кристаллов. Кристаллы дают за каждую партию: больше за победы и нокауты.`),
    h('div', { class: 'shop-chest' }, h('div', { class: 'chest-ico', html: chestSVG(false) }), h('div', {}, h('b', {}, 'Сундук эффектов'), h('p', { class: 'muted' }, `${CHEST.size} случайных эффектов. Повторки → 💎 ${CHEST.dupGems}.`)),
      h('button', { class: 'btn btn-accent', onclick: () => openChest(rerender) }, `💎 ${CHEST.price}`)),
    h('h4', {}, 'Аватары'),
    h('div', { class: 'pick-grid' }, AVATARS.filter((a) => a.price !== 0).map((a) => {
      const has = store.items.avatar.includes(a.id);
      return h('div', { class: 'pick' }, h('span', { html: avatarHTML(a.id, 64) }), h('small', {}, a.name),
        has ? h('button', { class: 'btn btn-small', onclick: () => profileModal() }, 'Есть ✓') : a.unlock ? h('small', { class: 'unlock-tag' }, `🏅 ${ACHIEVEMENTS.find((x) => x.id === a.unlock)?.name}`) : h('button', { class: 'btn btn-small btn-accent', onclick: () => buy('avatar', a.id) }, `💎 ${a.price}`));
    })),
    h('h4', {}, 'Рубашки карт'),
    h('div', { class: 'pick-grid' }, CARD_BACKS.filter((b) => b.price !== 0).map((b) => {
      const has = store.items.back.includes(b.id);
      return h('div', { class: 'pick back' }, h('div', { class: 'mini-back', html: cardBackHTML(b.id) }), h('small', {}, b.name),
        has ? h('button', { class: 'btn btn-small', onclick: () => profileModal() }, 'Есть ✓') : b.unlock ? h('small', { class: 'unlock-tag' }, `🏅 ${ACHIEVEMENTS.find((x) => x.id === b.unlock)?.name}`) : h('button', { class: 'btn btn-small btn-accent', onclick: () => buy('back', b.id) }, `💎 ${b.price}`));
    })),
  ));
}

