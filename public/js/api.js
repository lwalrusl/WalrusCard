import { ls } from './util.js';

export const store = {
  token: ls('zv_token'),
  user: null,
  items: null,
  room: null,
  game: null,
  socket: null,
  listeners: new Set(),
};

export function emitChange(what) { for (const f of store.listeners) f(what); }

export async function api(path, body) {
  const res = await fetch('/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(store.token ? { Authorization: 'Bearer ' + store.token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Ошибка');
  return data;
}

export function setSession(token, user) {
  store.token = token; store.user = user;
  ls('zv_token', token);
}
export function clearSession() {
  store.token = null; store.user = null; store.items = null;
  ls('zv_token', null);
  if (store.socket) { store.socket.disconnect(); store.socket = null; }
}

export function connectSocket(handlers) {
  if (store.socket) store.socket.disconnect();
  // eslint-disable-next-line no-undef
  const s = io({ auth: { token: store.token }, transports: ['websocket', 'polling'] });
  store.socket = s;
  s.on('room', (r) => {
    if (r && r.spectator) { store.spectating = true; try { sessionStorage.setItem('zv_watch', r.code); } catch { /* ignore */ } }
    if (!r) { store.spectating = false; try { sessionStorage.removeItem('zv_watch'); } catch { /* ignore */ } }
    store.room = r; if (!r || r.status === 'lobby') store.game = null; emitChange('room');
  });
  s.on('game', (g) => { store.game = g; emitChange('game'); });
  for (const [ev, fn] of Object.entries(handlers)) s.on(ev, fn);
  return s;
}

export const send = (ev, data) => store.socket && store.socket.emit(ev, data);
