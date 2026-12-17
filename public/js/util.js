export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sv == null) continue;
        if (sk.startsWith('--')) el.style.setProperty(sk, sv);
        else el.style[sk] = sv;
      }
    }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    if (c instanceof Node) el.append(c);
    else if (String(c).includes(GEM)) el.append(...gemText(String(c)));
    else el.append(document.createTextNode(String(c)));
  }
  return el;
}

// The crystal currency: the 💎 emoji in any text becomes one painted (CSS) faceted crystal without an outline.
const GEM = '💎';
export const gemIcon = () => { const i = document.createElement('i'); i.className = 'gem-i'; i.setAttribute('aria-label', 'кристаллы'); return i; };
function gemText(str) {
  const out = [];
  str.split(GEM).forEach((part, i) => {
    if (i) out.push(gemIcon());
    if (part) out.push(document.createTextNode(i && part.startsWith(' ') ? ' ' + part.slice(1) : part));
  });
  return out;
}

// A row of pill buttons instead of a <select>: options [[value, label, title?]]; onPick(value) after a tap.
export function choice(options, value, onPick, { disabled = false, label = null } = {}) {
  const wrap = h('div', { class: 'choice', role: 'radiogroup', 'aria-label': label });
  const draw = (v) => wrap.replaceChildren(...options.map(([id, name, title]) => {
    const on = String(id) === String(v);
    return h('button', { type: 'button', class: `chip ${on ? 'on' : ''}`, role: 'radio', 'aria-checked': on ? 'true' : 'false', title, disabled,
      onclick: () => { if (on) return; draw(id); onPick(id); } }, name);
  }));
  draw(value);
  return wrap;
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function toast(text, type = 'info', ms = 2600) {
  const root = document.getElementById('toasts');
  const t = h('div', { class: `toast toast-${type}` }, text);
  root.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

export function modal(content, { onClose, cls = '', dismissible = true } = {}) {
  const root = document.getElementById('modal-root');
  // close(true) = programmatic close without firing onClose
  const close = (silent) => { if (!wrap.isConnected) return; wrap.remove(); if (silent !== true && onClose) onClose(); };
  const wrap = h('div', { class: 'modal-wrap', onclick: (e) => { if (dismissible && e.target === wrap) close(); } },
    h('div', { class: 'modal ' + cls }, dismissible ? h('button', { class: 'modal-x', onclick: () => close(), title: 'Закрыть' }, '✕') : null, content));
  root.append(wrap);
  return close;
}

export function confirmDialog(text, yes = 'Да', no = 'Отмена') {
  return new Promise((res) => {
    let closer;
    const body = h('div', { class: 'confirm' }, h('p', {}, text),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn btn-primary', onclick: () => { closer(true); res(true); } }, yes),
        h('button', { class: 'btn', onclick: () => { closer(true); res(false); } }, no)));
    closer = modal(body, { onClose: () => res(false) });
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function ls(key, val) {
  try {
    if (val === undefined) return localStorage.getItem(key);
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, val);
  } catch { return null; }
}
