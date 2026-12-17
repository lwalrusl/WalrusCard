import { h, $, toast, modal, choice } from './util.js';
import { store, api, setSession, clearSession, connectSocket, send, emitChange } from './api.js';
import { avatarHTML, cardBackHTML } from './art.js';
import { cardEl } from './cardview.js';
import { initTilt } from './tilt.js';
import { initTooltips } from './tooltip.js';
import { initMonoEmoji, isKids, setTheme } from './theme.js';
import { proverb } from './lore.js';
import { applyLook } from './looks.js';
import { probeFrames } from './perf.js';
import { raceGlyph } from './glyphs.js';
initTooltips();
initMonoEmoji();
applyLook();
import * as FX from './fx.js';
initTilt();
probeFrames();
import { renderGame, onGameEmote, onGamePhrase, cleanupGame } from './game.js';
import { heroSVG } from './chars.js';
import { renderCollection, renderShop } from './collection.js';
import { renderRules } from './rules.js';
import { renderChangelog } from './changelog.js';
import { sound, music } from './sound.js';
import { openMenu } from './menu.js';
import { HEROES, HERO_BY_ID } from '/shared/heroes.js';
import { collectibleCards, RACES } from '/shared/cards.js';
import { parseAvatar, AV_KINDS, AV_KIND_NAMES, AV_HATS, AV_HAT_NAMES, AV_COLORS, AV_HAIR } from '/shared/avatar.js';

const app = $('#app');
let homeTab = 'play';

function setScreen(node) { app.replaceChildren(node); FX.ambient('behind'); }

// ---------------- Auth ----------------
function authScreen() {
  let mode = 'login';
  const err = h('div', { class: 'err' });
  const name = h('input', { class: 'input', placeholder: 'Ник', maxlength: 16, autocomplete: 'username' });
  const pass = h('input', { class: 'input', placeholder: 'Пароль', type: 'password', autocomplete: 'current-password' });
  const btn = h('button', { class: 'btn btn-primary btn-big', type: 'submit' }, 'Войти');
  const sw = h('button', { class: 'btn btn-link', type: 'button', onclick: () => {
    mode = mode === 'login' ? 'register' : 'login';
    btn.textContent = mode === 'login' ? 'Войти' : 'Создать героя';
    sw.textContent = mode === 'login' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти';
    err.textContent = '';
  } }, 'Нет аккаунта? Зарегистрироваться');
  const form = h('form', { class: 'auth-card', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    try {
      const r = await api('/' + mode, { name: name.value, password: pass.value });
      setSession(r.token, r.user);
      sound.play('coin');
      boot();
    } catch (ex) { err.textContent = ex.message; }
  } },
  h('div', { class: 'logo' }, h('span', {}, 'Чернокнижная'), h('span', {}, 'Заварушка')),
  h('div', { class: 'logo-sub' }, 'Собери книгу заговоров, призови союзную нечисть и переживи остальных колдунов.'),
  name, pass, err, btn, sw);
  const fan = h('div', { class: 'auth-fan' }, ['e_ent', 's_king', 'n_dragon', 'f_queen', 'o_khan'].map((id, i) => cardEl(id, { cls: 'big', style: { '--k': i - 2 } })));
  setScreen(h('div', { class: 'screen auth' }, h('div', { class: 'floaters', html: floaters() }), fan, form));
  const intro = $('walrusgames-intro:defined');
  if (intro) intro.addEventListener('finish', () => { if (name.isConnected) name.focus(); }, { once: true });
  else name.focus();
}

function floaters() {
  const e = ['🧝', '🐺', '🛡️', '🧚', '🐉', '👹', '🍄', '🦄', '⚒️', '🏹', '🪄', '👑'];
  return e.map((x, i) => `<span style="left:${(i * 8.3) % 100}%;animation-delay:${-i * 1.7}s;animation-duration:${14 + (i % 5) * 3}s">${x}</span>`).join('');
}

// ---------------- Home ----------------
// A different collectible card every day, shown big with a hint about its race.
function cardOfDayPanel() {
  const pool = collectibleCards().filter((c) => c.type !== 'event');
  const day = new Date().toISOString().slice(0, 10);
  let hsh = 0; for (const ch of day) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
  const d = pool[hsh % pool.length];
  const race = RACES[d.race];
  return h('div', { class: 'panel card-of-day' },
    h('h3', {}, '✨ Карта дня'),
    h('div', { class: 'cod-body' },
      h('div', { class: 'coll-item' }, cardEl(d.id, { cls: 'cod-card' })),
      h('div', { class: 'cod-text' },
        h('b', { class: 'cod-race', style: { color: race.color } }, h('span', { html: raceGlyph(d.race, race.icon) }), ' ', race.name),
        h('p', {}, race.desc + '.'),
        d.flavor ? h('p', { class: 'muted cod-flavor' }, `«${d.flavor}»`) : null,
        h('p', { class: 'small muted' }, 'Ищи её в лавке! Наведи мышку на карту, чтобы рассмотреть.'))));
}

// Main menu: a Hades-like list of big lines at the bottom of a full-screen scene (DECISIONS.md, 269).
// homeTab: 'play' (the list), 'friends' (nested list), or a section screen.
const SECTIONS = { collection: 'Колода', shop: 'Лавка', glory: 'Слава', rules: 'Как играть', changelog: 'История изменений' };
const GLORY_TABS = [['ach', 'Достижения'], ['top', 'Рейтинг'], ['history', 'История']];
let gloryTab = 'ach';

function goHome(tab) { homeTab = tab; homeScreen(); }

async function logout() { try { await api('/logout', {}); } catch {} clearSession(); authScreen(); }

const HOME_SIGILS = {
  gem: '<path d="M3 9 7 4h10l4 5-9 11L3 9Zm0 0h18M7 4l2 5 3 11 3-11 2-5"/>',
  gear: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3.5M12 18.5V22M2 12h3.5m13 0H22M4.9 4.9l2.5 2.5m9.2 9.2 2.5 2.5m0-14.2-2.5 2.5m-9.2 9.2-2.5 2.5"/>',
  quests: '<path d="M7 3h12v15H9m-2-2V3L4 6v14h12v-2M10 7h6m-6 4h6m-6 4h3"/>',
  gift: '<path d="M4 10h16v10H4zm-1-3h18v3H3zm9 0v13m0-13C5 7 6 1 9 3c1.7 1 3 4 3 4Zm0 0c7 0 6-6 3-4-1.7 1-3 4-3 4Z"/>',
};
const homeSigil = (name) => h('span', { class: 'mm-sigil', 'aria-hidden': 'true',
  html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + HOME_SIGILS[name] + '</svg>',
});
const gemsChip = (home = false) => h('div', {
  class: home ? 'gems mm-gems' : 'gems', title: 'Кристаллы — тратятся в лавке',
}, home ? homeSigil('gem') : '💎 ', h('b', { class: 'gems-val' }, String(store.user.gems)));
const gearBtn = (home = false) => h('button', { type: 'button', class: home ? 'mm-settings' : 'btn btn-icon mm-gear',
  title: 'Настройки', 'aria-label': 'Настройки', onclick: () => openMenu({
    items: [
      { ico: '📖', text: 'Как играть', onclick: () => goHome('rules') },
      { ico: '📜', text: SECTIONS.changelog, onclick: () => goHome('changelog') },
      { ico: '🚪', text: 'Выйти из аккаунта', danger: true, onclick: logout },
    ],
  }),
}, home ? homeSigil('gear') : '⚙️');

function homeScreen() {
  if (homeTab === 'play' || homeTab === 'friends') mainMenu();
  else sectionScreen();
}

function mainMenu() {
  const u = store.user;
  const item = (text, sub, onclick, cls = '') => h('button', { class: `mm-item ${cls}`, onclick }, h('b', {}, text), sub ? h('small', {}, sub) : null);
  const online = h('small', {}, 'соперники-люди');
  const list = h('nav', { class: 'mm-list', 'aria-label': 'Главное меню' });
  const roomsList = h('div', { class: 'mm-rooms' }, h('div', { class: 'muted small' }, 'Загрузка…'));

  const loadRooms = async () => {
    try {
      const r = await api('/rooms');
      online.textContent = `онлайн: ${r.online}`;
      roomsList.replaceChildren(...(r.rooms.length ? r.rooms.map((x) => h('div', { class: 'room-row' },
        h('b', {}, x.code), h('span', {}, x.status === 'playing' ? `идёт · раунд ${x.round}${x.watchers ? ` · 👀${x.watchers}` : ''}` : `${x.host} · ${x.players}/${x.max}`),
        x.status === 'playing'
          ? h('button', { class: 'btn btn-small', onclick: () => send('room:watch', x.code) }, 'Смотреть')
          : h('button', { class: 'btn btn-small btn-accent', onclick: () => send('room:join', x.code) }, 'Войти'))) : [h('div', { class: 'muted small' }, 'Открытых комнат нет. Создай свою.')]));
    } catch { roomsList.replaceChildren(h('div', { class: 'muted small' }, 'Не удалось загрузить')); }
  };

  if (homeTab === 'friends') {
    const code = h('input', { class: 'input code-input', placeholder: 'КОД', maxlength: 4, 'aria-label': 'Код комнаты' });
    code.addEventListener('input', () => { code.value = code.value.toUpperCase(); });
    list.append(
      h('button', { class: 'mm-back', onclick: () => goHome('play') }, '‹ С друзьями'),
      item('Создать комнату', 'позови до 4 друзей или добавь ботов', () => send('room:create', {}), 'main'),
      h('form', { class: 'mm-code', onsubmit: (e) => { e.preventDefault(); send('room:join', code.value); } },
        code, h('button', { class: 'btn', type: 'submit' }, 'Войти по коду')),
      h('div', { class: 'mm-sub' }, h('span', {}, 'Открытые комнаты'), h('button', { class: 'btn btn-small', onclick: loadRooms }, 'Обновить')),
      roomsList);
  } else {
    list.append(
      item('Играть', 'с ботами · около 5 минут', () => send('room:quick', { bots: 3, length: 'short', botLevel: 'easy' }), 'main'),
      item('Найти игру', online, () => send('room:find')),
      item('С друзьями ›', null, () => goHome('friends')),
      item('Колода', null, () => goHome('collection')),
      item('Лавка', null, () => goHome('shop')),
      item('Слава', null, () => goHome('glory')));
  }

  const questProgress = h('span', { class: 'mm-quest-progress' });
  const questsBtn = h('button', { type: 'button', class: 'mm-ritual', onclick: () => questsModal() },
    homeSigil('quests'), h('span', {}, 'Задания'), questProgress);
  api('/quests').then((r) => {
    const done = r.quests.filter((x) => x.done).length;
    questProgress.textContent = `${done}/${r.quests.length}`;
  }).catch(() => {});
  const giftBtn = u.giftReady
    ? h('button', { type: 'button', class: 'mm-ritual ready', onclick: async () => {
      try { const r = await api('/daily', {}); store.user = r.user; sound.play('buy'); toast(`🎁 Ежедневный подарок: +${r.gift} 💎`, 'ok'); homeScreen(); } catch (e) { toast(e.message, 'error'); }
    } }, homeSigil('gift'), h('span', {}, 'Забрать подарок'))
    : h('div', { class: 'mm-ritual off' }, homeSigil('gift'), h('span', {}, 'Подарок завтра'));

  setScreen(h('div', { class: 'screen home mm' },
    h('header', { class: 'mm-top' },
      h('button', { type: 'button', class: 'mm-me', title: 'Герой, аватар и рубашка', onclick: () => profileModal() },
        h('span', { class: 'mm-crest', html: avatarHTML(u.avatar, 34) }), h('span', { class: 'mm-me-t' }, h('b', {}, u.name), h('small', {}, `побед: ${u.wins}`))),
      h('div', { class: 'mm-account-tools' }, gemsChip(true), gearBtn(true))),
    h('div', { class: 'mm-scene' }, h('div', { class: 'logo' }, h('span', {}, 'Чернокнижная'), h('span', {}, 'Заварушка'))),
    h('div', { class: 'mm-side' }, list, h('div', { class: 'mm-rituals' }, questsBtn, giftBtn))));

  loadRooms();
}

function questsModal() {
  const box = h('div', { class: 'quests' }, h('div', { class: 'muted' }, 'Загрузка…'));
  modal(h('div', {}, h('h3', {}, '📅 Задания дня'), box), { cls: 'quests-modal' });
  api('/quests').then((r) => {
    box.replaceChildren(...r.quests.map((x) => h('div', { class: `quest ${x.done ? 'done' : ''}` },
      h('div', { class: 'q-ico' }, x.done ? '✅' : x.icon),
      h('div', { class: 'q-body' }, h('b', {}, x.text),
        h('div', { class: 'q-bar' }, h('div', { class: 'q-fill', style: { width: (x.progress / x.goal) * 100 + '%' } }), h('span', {}, `${x.progress} / ${x.goal}`))),
      h('div', { class: 'q-gems' }, x.done ? '✓' : `💎 ${x.gems}`))),
      h('p', { class: 'muted small' }, 'Новые задания каждый день. Прогресс считается в конце партии.'));
  }).catch(() => box.replaceChildren(h('div', { class: 'muted' }, 'Не удалось загрузить')));
}

// Each section has its own screen with a back button.
function sectionScreen() {
  const body = h('div', { class: 'home-body' });
  const head = h('div', { class: 'sec-head' },
    h('button', { class: 'mm-back', onclick: () => goHome('play') }, '‹ Меню'),
    h('h2', {}, SECTIONS[homeTab] || ''), h('div', { class: 'grow' }), homeTab === 'changelog' ? null : gemsChip());
  const sub = homeTab === 'glory' ? h('div', { class: 'sec-tabs' }, GLORY_TABS.map(([id, label]) =>
    h('button', { class: `sec-tab ${gloryTab === id ? 'active' : ''}`, onclick: () => { gloryTab = id; homeScreen(); } }, label))) : null;
  setScreen(h('div', { class: `screen home sec sec-${homeTab}` }, head, sub, body));
  if (homeTab === 'collection') renderCollection(body, refreshMe);
  else if (homeTab === 'shop') {
    const shop = h('div');
    body.append(shop, cardOfDayPanel());
    renderShop(shop, refreshMe);
  } else if (homeTab === 'rules') renderRules(body);
  else if (homeTab === 'changelog') renderChangelog(body);
  else if (gloryTab === 'top') renderTop(body);
  else if (gloryTab === 'history') renderHistory(body);
  else renderAchievements(body);
}

async function refreshMe() {
  const r = await api('/me');
  store.user = r.user; store.items = r.items;
  document.querySelectorAll('.gems-val').forEach((g) => { g.textContent = String(r.user.gems); });
  return r;
}

async function renderHistory(body) {
  body.append(h('div', { class: 'muted' }, 'Загрузка…'));
  try {
    const [r, st] = await Promise.all([api('/history'), api('/stats')]);
    const s = st.stats;
    const tile = (ico, val, label) => h('div', { class: 'stat-tile' }, h('div', { class: 'st-ico' }, ico), h('b', {}, val), h('span', {}, label));
    body.replaceChildren(h('div', { class: 'panel wide stats-panel' },
      h('h3', {}, '📊 Моя статистика'),
      h('div', { class: 'stat-grid' },
        tile('🎮', s.games, 'партий'), tile('🏆', s.wins, `побед${s.games ? ` (${Math.round(s.wins / s.games * 100)}%)` : ''}`),
        tile('⭐', s.best_score, 'рекорд звёзд'), tile('📈', s.avg_score, 'звёзд в среднем'),
        tile('🥊', s.kills, 'нокаутов'), tile('🩸', s.bumps, 'шрамов'), tile('💥', s.dmg, 'урона нанесено'), tile('❤️', s.healed, 'вылечено'),
        tile('🛒', s.bought, 'карт куплено'), tile('🤝', s.allies, 'союзов'), tile('🌟', s.legends, 'легенд'), tile('💎', s.gems, 'кристаллов заработано'))),
      h('div', { class: 'panel wide', style: { marginTop: '16px' } },
      h('h3', {}, 'Мои битвы'),
      r.games.length ? h('table', { class: 'table hist-table' },
        h('tr', {}, h('th', {}, 'Дата'), h('th', {}, 'Место'), h('th', {}, 'Очки'), h('th', {}, 'Нокауты'), h('th', {}, 'Участники'), h('th', {}, '💎')),
        r.games.map((g) => h('tr', { class: `${g.place === 1 ? 'win' : ''} clickable`, title: 'Посмотреть, как прошла партия', onclick: () => gameLogModal(g.id) },
          h('td', {}, new Date(g.ended_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })),
          h('td', {}, g.place === 1 ? '🥇' : g.place === 2 ? '🥈' : g.place === 3 ? '🥉' : g.place),
          h('td', {}, g.score),
          h('td', {}, g.kills),
          h('td', { class: 'small' }, (g.players || []).map((p) => `${p.place}. ${p.name}${p.bot ? ' 🤖' : ''} (${p.score})`).join(', ')),
          h('td', {}, '+' + (g.gems_earned || 0))))) : h('p', { class: 'muted' }, 'Ты ещё не сыграл ни одной партии.')));
  } catch (e) { body.replaceChildren(h('div', { class: 'err' }, e.message)); }
}

async function renderAchievements(body) {
  const { ACHIEVEMENTS, AVATARS, CARD_BACKS } = await import('/shared/cosmetics.js');
  const rewardOf = (id) => [...AVATARS.filter((x) => x.unlock === id).map((x) => `аватар «${x.name}»`), ...CARD_BACKS.filter((x) => x.unlock === id).map((x) => `рубашка «${x.name}»`)].join(', ');
  try {
    const r = await api('/achievements');
    const n = Object.keys(r.have).length;
    body.replaceChildren(h('div', { class: 'panel wide' },
      h('h3', {}, `🏅 Достижения: ${n} / ${ACHIEVEMENTS.length}`),
      h('p', { class: 'muted' }, 'За каждое достижение дают кристаллы 💎. Они проверяются в конце каждой партии.'),
      h('div', { class: 'ach-grid' }, ACHIEVEMENTS.map((a) => h('div', { class: `ach ${r.have[a.id] ? 'got' : ''}` },
        h('div', { class: 'ach-ico' }, r.have[a.id] ? a.icon : '🔒'),
        h('div', {}, h('b', {}, a.name), h('div', { class: 'muted small' }, a.desc), rewardOf(a.id) ? h('div', { class: 'small ach-reward' }, '🎁 + ' + rewardOf(a.id)) : null),
        h('div', { class: 'ach-gems' }, r.have[a.id] ? '✓' : `💎 ${a.gems}`))))));
  } catch (e) { body.replaceChildren(h('div', { class: 'err' }, e.message)); }
}

async function gameLogModal(id) {
  try {
    const r = await api('/game/' + id);
    modal(h('div', {},
      h('h3', {}, `Партия #${r.game.id} · ${r.game.rounds} раундов`),
      h('p', { class: 'muted' }, r.game.end_reason),
      h('table', { class: 'table' }, h('tr', {}, h('th', {}, 'Место'), h('th', {}, 'Игрок'), h('th', {}, '⭐'), h('th', {}, '🥊'), h('th', { title: 'Шрамы' }, '🩸'), h('th', {}, '💥 нанёс'), h('th', {}, '🛒 купил')),
        r.players.map((p) => h('tr', {}, h('td', {}, p.place), h('td', {}, p.name + (p.is_bot ? ' 🤖' : '')), h('td', {}, p.score), h('td', {}, p.kills), h('td', {}, p.bumps), h('td', {}, p.stats?.dmgDealt ?? ''), h('td', {}, p.stats?.bought ?? '')))),
      h('h4', {}, '📜 Ход событий'),
      h('div', { class: 'log-list history-log' }, (r.game.log || []).map((l) => h('div', { class: 'log-' + l.kind }, l.text)))), { cls: 'wide' });
  } catch (e) { toast(e.message, 'error'); }
}

async function renderTop(body) {
  try {
    const r = await api('/leaderboard');
    body.replaceChildren(h('div', { class: 'panel wide' }, h('h3', {}, '🏆 Лучшие герои'),
      h('table', { class: 'table' }, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Герой'), h('th', {}, 'Победы'), h('th', {}, 'Игры'), h('th', {}, 'Нокауты')),
        r.players.map((p, i) => h('tr', { class: `${i < 3 ? 'lb-top lb-' + (i + 1) : ''} ${p.name === store.user.name ? 'me' : ''}` }, h('td', { class: 'lb-rank' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1), h('td', { class: 'row gap-s' }, h('span', { html: avatarHTML(p.avatar, i < 3 ? 36 : 28) }), h('b', {}, p.name)), h('td', {}, p.wins), h('td', {}, p.games_played), h('td', {}, p.kills))))));
  } catch (e) { body.replaceChildren(h('div', { class: 'err' }, e.message)); }
}

export async function profileModal() {
  const r = await refreshMe();
  const { AVATARS, CARD_BACKS, ACHIEVEMENTS } = await import('/shared/cosmetics.js');
  const achName = (id) => ACHIEVEMENTS.find((x) => x.id === id)?.name || id;
  let close;
  const cur = parseAvatar(store.user.avatar) || { kind: 'human', hat: 'none', outfit: 0, hair: 0 };
  const code = (a) => `c:${a.kind}.${a.hat}.${a.outfit}.${a.hair}`;
  const builder = () => {
    const prev = h('div', { class: 'ab-preview', html: avatarHTML(code(cur), 120) });
    const refresh = () => { prev.innerHTML = avatarHTML(code(cur), 120); kindRow.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === cur.kind)); hatRow.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === cur.hat)); colRow.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', +b.dataset.v === cur.outfit)); hairRow.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', +b.dataset.v === cur.hair)); };
    const kindRow = h('div', { class: 'ab-row' }, AV_KINDS.map((k) => h('button', { class: 'ab-opt', 'data-v': k, title: AV_KIND_NAMES[k], onclick: () => { cur.kind = k; refresh(); } }, h('span', { html: avatarHTML(code({ ...cur, kind: k }), 40) }))));
    const hatRow = h('div', { class: 'ab-row' }, AV_HATS.map((x) => h('button', { class: 'ab-chip', 'data-v': x, onclick: () => { cur.hat = x; refresh(); } }, AV_HAT_NAMES[x])));
    const colRow = h('div', { class: 'ab-row' }, AV_COLORS.map((c, i) => h('button', { class: 'ab-swatch', 'data-v': i, style: { background: c }, onclick: () => { cur.outfit = i; refresh(); } })));
    const hairRow = h('div', { class: 'ab-row' }, AV_HAIR.map((c, i) => h('button', { class: 'ab-swatch', 'data-v': i, style: { background: c }, onclick: () => { cur.hair = i; refresh(); } })));
    setTimeout(refresh);
    return h('div', { class: 'avatar-builder' },
      h('div', { class: 'ab-left' }, prev,
        h('button', { class: 'btn btn-primary', onclick: async () => {
          try { const x = await api('/profile', { avatar: code(cur) }); store.user = x.user; sound.play('buy'); toast('Новый аватар надет', 'ok'); close(); if (!store.room) homeScreen(); } catch (e) { toast(e.message, 'error'); }
        } }, '✨ Надеть'),
        h('button', { class: 'btn btn-small', onclick: () => { cur.kind = AV_KINDS[Math.floor(Math.random() * AV_KINDS.length)]; cur.hat = AV_HATS[Math.floor(Math.random() * AV_HATS.length)]; cur.outfit = Math.floor(Math.random() * AV_COLORS.length); cur.hair = Math.floor(Math.random() * AV_HAIR.length); refresh(); } }, '🎲 Случайно')),
      h('div', { class: 'ab-right' },
        h('b', {}, 'Кто ты?'), kindRow, h('b', {}, 'Шапка'), hatRow, h('b', {}, 'Одежда'), colRow, h('b', {}, 'Волосы / борода'), hairRow));
  };
  const render = () => h('div', { class: 'profile-modal' },
    h('h3', {}, '🕯 Оформление'),
    h('div', { class: 'row gap wrap theme-pick' },
      h('button', { class: `btn ${isKids() ? '' : 'btn-primary'}`, onclick: () => isKids() && setTheme(false) }, 'Чёрная книга'),
      h('button', { class: `btn ${isKids() ? 'btn-primary' : ''}`, onclick: () => !isKids() && setTheme(true) }, 'Сказочное (старое)'),
      h('small', { class: 'muted' }, 'Влияет только на твой экран. Страница перезагрузится.')),
    h('h3', {}, '🎨 Собери своего героя'),
    builder(),
    h('h3', {}, 'Или выбери готовый аватар'),
    h('div', { class: 'pick-grid' }, AVATARS.map((a) => {
      const owned = store.items.avatar.includes(a.id);
      return h('button', { class: `pick ${store.user.avatar === a.id ? 'sel' : ''} ${owned ? '' : 'locked'}`, title: a.name,
        onclick: async () => {
          try {
            if (!owned && a.unlock) return toast(`Этот аватар — награда за достижение «${achName(a.unlock)}» 🏅`);
            if (!owned) { const x = await api('/buy', { kind: 'avatar', id: a.id }); store.user = x.user; store.items = x.items; sound.play('buy'); }
            const x = await api('/profile', { avatar: a.id }); store.user = x.user;
            close(); profileModal(); if (!store.room) homeScreen();
          } catch (e) { toast(e.message, 'error'); }
        } }, h('span', { html: avatarHTML(a.id, 56) }), h('small', {}, owned ? a.name : a.unlock ? `🏅 ${achName(a.unlock)}` : `💎 ${a.price}`));
    })),
    h('h3', {}, 'Рубашка карт'),
    h('div', { class: 'pick-grid' }, CARD_BACKS.map((b) => {
      const owned = store.items.back.includes(b.id);
      return h('button', { class: `pick back ${store.user.cardBack === b.id ? 'sel' : ''} ${owned ? '' : 'locked'}`, title: b.name,
        onclick: async () => {
          try {
            if (!owned && b.unlock) return toast(`Эта рубашка — награда за достижение «${achName(b.unlock)}» 🏅`);
            if (!owned) { const x = await api('/buy', { kind: 'back', id: b.id }); store.user = x.user; store.items = x.items; sound.play('buy'); }
            const x = await api('/profile', { cardBack: b.id }); store.user = x.user;
            close(); profileModal(); if (!store.room) homeScreen();
          } catch (e) { toast(e.message, 'error'); }
        } }, h('div', { class: 'mini-back', html: cardBackHTML(b.id) }), h('small', {}, owned ? b.name : b.unlock ? `🏅 ${achName(b.unlock)}` : `💎 ${b.price}`));
    })),
    h('p', { class: 'muted' }, `💎 У тебя ${store.user.gems} кристаллов. Кристаллы дают за партии.`),
    h('details', { class: 'pw-change' }, h('summary', {}, '🔑 Сменить пароль'), (() => {
      const o = h('input', { class: 'input', type: 'password', placeholder: 'Старый пароль' });
      const n = h('input', { class: 'input', type: 'password', placeholder: 'Новый пароль' });
      return h('form', { class: 'row gap wrap', onsubmit: async (e) => {
        e.preventDefault();
        try { await api('/password', { oldPassword: o.value, newPassword: n.value }); toast('Пароль изменён ✓', 'ok'); o.value = n.value = ''; } catch (ex) { toast(ex.message, 'error'); }
      } }, o, n, h('button', { class: 'btn btn-accent' }, 'Сохранить'));
    })()),
  );
  void r;
  close = modal(render(), { cls: 'wide' });
}

// ---------------- Lobby ----------------
function heroModal(current) {
  let close;
  const pick = (id) => { send('room:hero', id); sound.play('pop'); close(); };
  close = modal(h('div', {},
    h('h3', {}, '🦸 Выбери героя'),
    h('p', { class: 'muted' }, 'У героя особая сила на всю партию.'),
    h('div', { class: 'hero-grid' },
      HEROES.map((x) => h('button', { class: `hero-card ${current === x.id ? 'sel' : ''}`, onclick: () => pick(x.id) },
        h('div', { class: 'hero-art', html: heroSVG(x.id) }), h('b', {}, `${x.icon} ${x.name}`), h('small', {}, x.desc))),
      h('button', { class: `hero-card ${!current ? 'sel' : ''}`, onclick: () => pick('') },
        h('div', { class: 'hero-art rnd' }, '🎲'), h('b', {}, 'Случайный'), h('small', {}, 'Герой выпадет в начале игры')))), { cls: 'wide' });
}

const RACE_LIKES = { human: 'людей', elf: 'леших', orc: 'чертей', beast: 'оборотней', dwarf: 'чудь', fey: 'кикимор', sea: 'водяных' };

function lobbyScreen() {
  const r = store.room;
  const isHost = r.hostId === store.user.id;
  const chatInput = h('input', { class: 'input', placeholder: 'Сообщение…', maxlength: 120 });
  const seats = [];
  for (let i = 0; i < 5; i++) {
    const s = r.seats[i];
    seats.push(s
      ? h('div', { class: `seat ${s.connected ? '' : 'offline'} ${s.hero ? 'has-hero' : ''}` },
        s.hero ? h('div', { class: 'seat-hero', html: heroSVG(s.hero) }) : null,
        h('div', { html: avatarHTML(s.avatar, 72) }),
        h('b', {}, s.name), h('small', {}, s.isBot ? `🤖 любит ${RACE_LIKES[s.botRace] || 'всех'}` : s.userId === r.hostId ? '👑 хозяин' : s.connected ? 'готов' : 'не в сети'),
        s.userId === store.user.id
          ? h('button', { class: 'btn btn-small btn-accent hero-pick-btn', onclick: () => heroModal(s.hero) }, s.hero ? `${HERO_BY_ID[s.hero].icon} ${HERO_BY_ID[s.hero].name}` : '🦸 Выбрать героя')
          : h('small', { class: 'hero-tag' }, s.hero ? `${HERO_BY_ID[s.hero].icon} ${HERO_BY_ID[s.hero].name}` : '🎲 случайный герой'),
        s.userId === store.user.id && s.hero ? h('small', { class: 'hero-desc' }, HERO_BY_ID[s.hero].desc) : null,
        isHost && s.userId !== store.user.id ? h('button', { class: 'btn btn-small btn-danger', onclick: () => send('room:kick', i) }, 'Убрать') : null)
      : h('div', { class: `seat empty ${i > r.seats.length ? 'extra' : ''}` },
        h('div', { class: 'seat-plus' }, '+'),
        h('small', { class: 'free-full' }, 'Свободно'),
        // phones show only the first empty seat, with the count of free places
        h('small', { class: 'free-short' }, `Свободно мест: ${5 - r.seats.length}`),
        isHost ? h('button', { class: 'btn btn-small', onclick: () => send('room:addBot') }, '🤖 Добавить бота') : null));
  }
  const setting = (label, key, options) => h('div', { class: 'setting' }, h('span', {}, label),
    choice(options, r.settings[key], (v) => send('room:settings', { [key]: key === 'turnTimer' ? +v : v }), { disabled: !isHost, label }));
  setScreen(h('div', { class: 'screen lobby' },
    h('div', { class: 'sec-head' }, h('button', { class: 'mm-back', onclick: () => send('room:leave') }, '‹ Выйти'),
      h('div', { class: 'grow' }), gemsChip(), gearBtn()),
    h('div', { class: 'lobby-body' },
      h('div', { class: 'panel lobby-main' },
        h('div', { class: 'row between' },
          h('h2', {}, 'Комната ', h('span', { class: 'room-code', title: 'Скопировать', onclick: () => { navigator.clipboard?.writeText(r.code); toast('Код скопирован'); } }, r.code),
            h('button', { class: 'btn btn-small', style: { marginLeft: '10px', verticalAlign: 'middle' }, onclick: () => { navigator.clipboard?.writeText(`${location.origin}/?room=${encodeURIComponent(r.code)}`); toast('Ссылка-приглашение скопирована! Отправь её другу 🔗', 'ok'); } }, '🔗 Ссылка для друга')),
        ),
        h('p', { class: 'muted' }, 'Скажи друзьям код комнаты — они введут его на главном экране.'),
        h('div', { class: 'seats' }, seats),
        h('details', { class: 'heroes-help' }, h('summary', {}, '🦸 Кто такие герои?'),
          h('p', { class: 'muted' }, 'У каждого героя есть особая сила на всю игру. Если не выбрать — достанется случайный.'),
          h('div', { class: 'hero-list' }, HEROES.map((x) => h('div', {}, h('b', {}, `${x.icon} ${x.name}: `), x.desc)))),
        h('div', { class: 'settings-row' },
          setting('Длина партии', 'length', [['short', '⚡ Короткая · 10 р.'], ['normal', '⚔️ Обычная · 14 р.'], ['long', '🏰 Длинная · 18 р.']]),
          setting('Таймер хода', 'turnTimer', [[0, 'Без таймера'], [45, '45 сек'], [60, '60 сек'], [90, '90 сек'], [120, '2 мин']]),
          setting('Боты', 'botLevel', [['easy', '🐣 Лёгкие'], ['normal', '🦊 Хитрые']]),
          setting('Скорость ботов', 'botSpeed', [['fast', '⚡ Быстро'], ['normal', '🚶 Обычно'], ['slow', '🐢 Медленно']]),
          h('div', { class: 'setting' }, h('span', {}, 'Видна всем'),
            choice([[1, 'Да'], [0, 'Нет']], r.isPublic ? 1 : 0, (v) => send('room:settings', { isPublic: !!v }), { disabled: !isHost, label: 'Видна всем' }))),
        isHost
          ? h('button', { class: 'btn btn-primary btn-big', disabled: r.seats.length < 2, onclick: () => send('room:start') }, r.seats.length < 2 ? 'Нужно минимум 2 игрока' : '⚔️ Начать')
          : h('div', { class: 'waiting' }, '⏳ Ждём, когда хозяин начнёт игру…'),
        isKids() ? null : h('p', { class: 'lore' }, `«${proverb([...r.code].reduce((a, c) => a + c.charCodeAt(0), 0))}»`),
      ),
      h('div', { class: 'panel chat' },
        h('h3', {}, '💬 Чат'),
        h('div', { class: 'chat-log' }, r.chat.length ? r.chat.map((m) => {
          const seat = r.seats.find((x) => x.name === m.name);
          return h('div', { class: `chat-msg ${m.name === store.user.name ? 'mine' : ''}` },
            h('span', { class: 'chat-av', html: avatarHTML(seat?.avatar, 26) }),
            h('div', { class: 'chat-bubble' }, h('b', {}, m.name), h('span', { 'data-raw-text': true }, m.text)));
        }) : h('div', { class: 'muted small chat-empty' }, 'Здесь пока тихо.')),
        h('form', { class: 'row gap', onsubmit: (e) => { e.preventDefault(); send('room:chat', chatInput.value); chatInput.value = ''; } }, chatInput, h('button', { class: 'btn' }, '➤'))),
    )));
  const cl = $('.chat-log'); if (cl) cl.scrollTop = cl.scrollHeight;
}

// ---------------- Router ----------------
let lastView = null;
function route(what) {
  const r = store.room;
  if (!store.user) return authScreen();
  if (r && (r.status === 'playing' || r.status === 'ended') && store.game) {
    if (lastView !== 'game') { lastView = 'game'; app.replaceChildren(); }
    renderGame(app, what);
    return;
  }
  if (lastView === 'game') cleanupGame();
  if (r && r.status === 'lobby') { lastView = 'lobby'; return lobbyScreen(); }
  if (lastView !== 'home' || what === 'room') { lastView = 'home'; homeScreen(); }
}
store.listeners.add(route);

async function boot() {
  if (!store.token) return authScreen();
  try {
    const r = await api('/me');
    store.user = r.user; store.items = r.items;
  } catch {
    clearSession();
    return authScreen();
  }
  connectSocket({
    toast: (t) => toast(t.text, t.type),
    emote: (e) => onGameEmote(e),
    phrase: (p) => onGamePhrase(p),
    quests: (list) => {
      list.forEach((x, i) => setTimeout(() => { toast(`📅 Задание выполнено: «${x.text}» +${x.gems} 💎`, 'ok', 4500); sound.play('buy'); }, 2500 + i * 900));
    },
    achievements: (list) => {
      list.forEach((a, i) => setTimeout(() => { toast(`🏅 Достижение «${a.name}» ${a.icon} +${a.gems} 💎`, 'ok', 4500); sound.play('ally'); }, 1500 + i * 900));
    },
    connect: () => { if (store.wasDisconnected) { toast('Связь восстановлена ✓', 'ok'); store.wasDisconnected = false; } },
    connect_error: (e) => { if (e.message === 'auth') { clearSession(); authScreen(); } },
    disconnect: () => { store.wasDisconnected = true; toast('Связь потеряна, переподключаемся…', 'error'); },
  });
  lastView = null;
  route('boot');
  // spectator: resume watching after a reload
  let watch = null;
  try { watch = sessionStorage.getItem('zv_watch'); } catch { /* ignore */ }
  if (watch) setTimeout(() => { if (!store.room) send('room:watch', watch); }, 500);
  // invite link: /?room=CODE
  const inv = new URLSearchParams(location.search).get('room');
  if (inv) {
    history.replaceState(null, '', '/');
    setTimeout(() => send('room:join', inv), 400);
  }
}

window.addEventListener('zv:home', () => { lastView = null; refreshMe().then(() => route('room')); });
boot();
export { emitChange };
