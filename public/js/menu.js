// One "Меню" button instead of a row of small icons: volume sliders, effects, fullscreen and the game actions.
// The window lives in #modal-root, outside the game screen, so re-renders of the arena never eat its clicks.
import { h, modal, toast, choice } from './util.js';
import { sound, music } from './sound.js';
import * as FX from './fx.js';
import { CARD_STYLES, ICON_STYLES, getLook, setLook } from './looks.js';
import { LITE_MODES, litePref, setLitePref, isLite } from './perf.js';

function volumeRow(label, ico, ctl, onPreview) {
  const pct = () => Math.round(ctl.volume * 100);
  const val = h('b', { class: 'vol-val' }, pct() + '%');
  const muteBtn = h('button', { class: 'btn btn-icon vol-mute', title: 'Выключить / включить' }, ctl.enabled ? ico : '🔇');
  const range = h('input', { type: 'range', min: 0, max: 100, step: 5, value: pct(), class: 'vol-range', 'aria-label': label });
  const sync = () => {
    val.textContent = pct() + '%';
    range.value = pct();
    range.style.setProperty('--p', pct() + '%');
    muteBtn.textContent = ctl.enabled ? ico : '🔇';
  };
  range.addEventListener('input', () => { ctl.setVolume(range.value / 100); sync(); });
  range.addEventListener('change', () => onPreview?.());
  muteBtn.addEventListener('click', () => { ctl.toggle(); sync(); onPreview?.(); });
  sync();
  return h('div', { class: 'menu-row vol' }, h('span', { class: 'menu-lbl' }, label), muteBtn, range, val);
}

// «Экономия заряда»: auto shows what it decided for this device
function liteRow() {
  const label = (id, name) => id === 'auto' ? `${name} (${isLite() && litePref() === 'auto' ? 'вкл.' : 'выкл.'})` : name;
  let row;
  const draw = () => choice(LITE_MODES.map(([id, name]) => [id, label(id, name)]), litePref(),
    (v) => { setLitePref(v); row.lastChild.replaceWith(draw()); }, { label: 'Экономия заряда' });
  row = h('div', { class: 'menu-row stack', title: 'Без бесконечных украшений: телефон меньше греется и не тормозит' },
    h('span', { class: 'menu-lbl' }, 'Экономия заряда'), draw());
  return row;
}
function lookRow(label, list, part) {
  return h('div', { class: 'menu-row stack' }, h('span', { class: 'menu-lbl' }, label),
    choice(list.map((st) => [st.id, st.name, st.desc]), getLook()[part], (v) => setLook({ [part]: v }), { label }));
}
// items: [{ ico, text, onclick, danger }] — extra buttons (game actions); info: [[label, value]]
export function openMenu({ items = [], info = [], title = 'Меню' } = {}) {
  let close;
  const fxChoice = choice([[1, 'Включены'], [0, 'Выключены']], FX.fxEnabled() ? 1 : 0, (v) => {
    FX.setFx(!!v);
    if (v) FX.ambient('front');
  }, { label: 'Эффекты' });
  const fs = document.fullscreenEnabled ? h('button', { class: 'btn menu-toggle' }, document.fullscreenElement ? 'Выйти' : 'Включить') : null;
  if (fs) fs.onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => toast('Браузер не дал включить полный экран', 'error'));
    close(true);
  };
  const body = h('div', { class: 'game-menu' },
    h('h3', { class: 'menu-title' }, title),
    info.length ? h('div', { class: 'menu-info' }, info.map(([k, v, tip]) => h('div', { class: 'mi', title: tip || null }, h('span', {}, k), h('b', {}, v)))) : null,
    h('div', { class: 'menu-sec' },
      volumeRow('Звуки', '🔊', sound, () => sound.play('pop')),
      volumeRow('Музыка', '🎵', music),
      h('div', { class: 'menu-row' }, h('span', { class: 'menu-lbl' }, 'Эффекты'), fxChoice),
      liteRow(),
      fs ? h('div', { class: 'menu-row' }, h('span', { class: 'menu-lbl' }, 'Весь экран'), fs) : null,
      lookRow('Вид карт', CARD_STYLES, 'card'),
      lookRow('Значки', ICON_STYLES, 'icon')),
    items.length ? h('div', { class: 'menu-actions' }, items.filter(Boolean).map((it) => h('button', {
      class: `btn menu-act ${it.danger ? 'danger' : ''}`,
      onclick: () => { close(true); it.onclick(); },
    }, h('span', { class: 'ma-ico' }, it.ico), it.text))) : null);
  close = modal(body, { cls: 'menu-modal' });
  return close;
}
