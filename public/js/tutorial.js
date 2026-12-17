// Contextual coach marks for the first games. Each tip shows once (remembered in localStorage).
import { h, ls } from './util.js';

const KEY = 'zv_tips';
let seen;
try { seen = new Set(JSON.parse(ls(KEY) || '[]')); } catch { seen = new Set(); }
let current = null;
const disabled = () => ls('zv_tips_off') === '1';

function save() { ls(KEY, JSON.stringify([...seen])); }

const TIPS = [
  { id: 'round3', when: (g, A) => A.screen === 'shop' && g.round === 1, target: '.g-top .phase-steps',
    text: 'Ночь делится на 3 шага. 🛒 Лавка: покупаешь карты. 🎴 Книга: выбираешь, что сыграть. ⚔️ Розыгрыш: колдуны по кругу бросают карты в круг, начиная с отмеченного 🚩.' },
  { id: 'buy3', when: (g, A) => A.screen === 'shop' && document.querySelector('.market-card.affordable'), target: '.stall-row',
    text: 'Пришёл торговец 🛒 Карты с кнопкой «Купить» тебе по карману. Вверху — расы этой партии: только их карты бывают в лавке. Шестая карта — Легенда 🌟. Не нравится товар — «Другой товар» за 1 🪙. Хочешь купить потом — заморозь ❄️.' },
  { id: 'leave', when: (g, A) => A.screen === 'shop', target: '.leave-shop',
    text: 'Купил всё, что нужно? Жми «Отпустить торговца». До следующего раунда он не вернётся, а неистраченные монеты сгорят.' },
  { id: 'hand3', when: (g, A) => A.screen === 'play' && (A.me.hand || []).length >= 3, target: '.book-hand',
    text: 'Это твоя чёрная книга 📖 Нажимай на заклинания, которые хочешь сыграть. Если оно бьёт врага 🎯 — цель выбираешь сразу. Выбранное уже не вернуть. Карты добора 🃏 и монеты с карт придут в следующем раунде.' },
  { id: 'night2', when: (g, A) => A.screen === 'shop' && (g.night || 1) > 1, target: '.stall-row',
    text: 'Новая ночь 🌒 Торговец привёз свежий товар — теперь в нём бывают тёмные карты: Упырь, Лихо, Вий… Игра кончится, когда закончатся шрамы или с рассветом.' },
  { id: 'ally', when: (g, A) => A.screen === 'play' && document.querySelector('.spell-card.ally-ready, .spell-card.ally-possible'), target: '.spell-card.ally-ready, .spell-card.ally-possible',
    text: 'Значок 🤝 — у карты есть союзник той же расы. Сыграй их в одном раунде, и сработает бонус «Союз».' },
  { id: 'end3', when: (g, A) => A.screen === 'play' && !(A.me.hand || []).length, target: '.book-actions .end-turn',
    text: 'Всё выбрал? Жми «Готов». Когда все будут готовы, начнётся розыгрыш.' },
  { id: 'deck', when: (g, A) => A.screen === 'shop' && A.me.discardCount >= 6, target: '.me-piles',
    text: 'Нажми на колоду, чтобы посмотреть все свои карты. Когда колода кончится, сброс перемешается в новую колоду.' },
];

function place(bubble, el) {
  const r = el.getBoundingClientRect();
  const bw = Math.min(320, window.innerWidth - 20);
  bubble.style.width = bw + 'px';
  let left = r.left + r.width / 2 - bw / 2;
  left = Math.max(10, Math.min(window.innerWidth - bw - 10, left));
  const below = r.top < window.innerHeight / 2;
  bubble.classList.toggle('below', below);
  bubble.style.left = left + 'px';
  bubble.style.top = below ? r.bottom + 14 + 'px' : '';
  bubble.style.bottom = below ? '' : window.innerHeight - r.top + 14 + 'px';
  bubble.style.setProperty('--ax', Math.max(16, Math.min(bw - 16, r.left + r.width / 2 - left)) + 'px');
}

export function hideTip() {
  if (current) { current.el.remove(); current.ring?.remove(); current = null; }
}

export function updateTips(g, A) {
  if (disabled() || !g || g.phase !== 'playing') { hideTip(); return; }
  // keep current tip while its condition still holds
  if (current) {
    const tip = TIPS.find((t) => t.id === current.id);
    const el = document.querySelector(tip.target);
    if (tip.when(g, A) && el) { place(current.el, el); positionRing(current.ring, el); return; }
    seen.add(current.id); save(); hideTip();
  }
  for (const tip of TIPS) {
    if (seen.has(tip.id)) continue;
    let ok = false;
    try { ok = tip.when(g, A); } catch { ok = false; }
    if (!ok) continue;
    const el = document.querySelector(tip.target);
    if (!el) continue;
    const bubble = h('div', { class: 'coach' },
      h('div', { class: 'coach-text' }, '💡 ', tip.text),
      h('div', { class: 'coach-btns' },
        h('button', { class: 'btn btn-small btn-primary', onclick: () => { seen.add(tip.id); save(); hideTip(); } }, 'Понятно!'),
        h('button', { class: 'btn btn-small btn-link', onclick: () => { ls('zv_tips_off', '1'); hideTip(); } }, 'Не показывать подсказки')));
    const ring = h('div', { class: 'coach-ring' });
    document.body.append(ring, bubble);
    place(bubble, el); positionRing(ring, el);
    current = { id: tip.id, el: bubble, ring };
    return;
  }
}

function positionRing(ring, el) {
  if (!ring) return;
  const r = el.getBoundingClientRect();
  Object.assign(ring.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
}

export function resetTips() { seen = new Set(); save(); ls('zv_tips_off', null); }
