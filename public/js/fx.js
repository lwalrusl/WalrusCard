// Lightweight DOM particle effects (no canvas): projectiles, bursts, rings, coin showers, ambient motes.
// K = the old cheerful palette; the dark theme uses embers, blood, bone and steel.
const K = document.documentElement.dataset.theme === 'kids';
const layer = () => {
  let l = document.getElementById('fx-layer');
  if (!l) { l = document.createElement('div'); l.id = 'fx-layer'; document.body.append(l); }
  return l;
};
const center = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }; };
const lite = () => document.documentElement.classList.contains('lite'); // «Экономия заряда»: fewer particles
const reduced = () => document.body.classList.contains('calm') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

// Player's own switch for lighter effects (older tablets): stored in localStorage.
export function fxEnabled() { try { return localStorage.getItem('zv_fx') !== 'off'; } catch { return true; } }
export function setFx(on) {
  try { localStorage.setItem('zv_fx', on ? 'on' : 'off'); } catch { /* ignore */ }
  document.body.classList.toggle('calm', !on);
  if (!on) ambient(false);
}
document.body.classList.toggle('calm', !fxEnabled());

function spawn(cls, x, y, style = {}, life = 900) {
  const d = document.createElement('div');
  d.className = cls;
  d.style.left = x + 'px'; d.style.top = y + 'px';
  for (const [k, v] of Object.entries(style)) d.style.setProperty(k, v);
  layer().append(d);
  setTimeout(() => d.remove(), life);
  return d;
}

// Sparks flying out from a point.
export function burst(x, y, { colors = ['#fde047', '#f97316', '#ef4444'], count = 16, spread = 70, size = 8, life = 700, shape = 'spark' } = {}) {
  if (reduced()) count = Math.min(count, 5);
  else if (lite()) count = Math.min(count, Math.ceil(count / 2));
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * .5;
    const dist = spread * (.5 + Math.random() * .6);
    spawn(`fx-p fx-${shape}`, x, y, {
      '--dx': Math.cos(a) * dist + 'px', '--dy': Math.sin(a) * dist + 'px',
      '--c': colors[i % colors.length], '--s': size * (.6 + Math.random() * .8) + 'px', '--life': life + 'ms', '--rot': Math.random() * 360 + 'deg',
    }, life);
  }
}

// Expanding ring.
export function ring(x, y, color = '#60a5fa', size = 120) {
  spawn('fx-ring', x, y, { '--c': color, '--s': size + 'px' }, 700);
}

// Glowing orb travelling from one element to another; resolves on impact.
export function projectile(fromEl, toEl, { color = K ? '#f97316' : '#a3271b', core = K ? '#fef08a' : '#ffd2a0', dur = 420 } = {}) {
  return new Promise((resolve) => {
    if (!fromEl || !toEl || reduced()) { resolve(); return; }
    const a = center(fromEl), b = center(toEl);
    const o = spawn('fx-orb', a.x, a.y, { '--c': color, '--core': core }, dur + 60);
    const dx = b.x - a.x, dy = b.y - a.y;
    const lift = Math.min(120, Math.abs(dx) * .25 + 40);
    o.animate([
      { transform: 'translate(-50%, -50%) scale(.6)' },
      { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - lift}px)) scale(1.1)`, offset: .5 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.9)` },
    ], { duration: dur, easing: 'cubic-bezier(.45, 0, .55, 1)', fill: 'forwards' });
    // trail
    let t = 0;
    const iv = lite() ? null : setInterval(() => {
      t += 40;
      const k = Math.min(1, t / dur);
      const x = a.x + dx * k, y = a.y + dy * k - lift * 4 * k * (1 - k);
      spawn('fx-p fx-trail', x, y, { '--c': color, '--s': '10px', '--life': '380ms', '--dx': '0px', '--dy': '6px', '--rot': '0deg' }, 380);
    }, 40);
    setTimeout(() => { clearInterval(iv); resolve(); }, dur);
  });
}

export function hitAt(el, big = false) {
  if (!el) return;
  const { x, y } = center(el);
  burst(x, y, { colors: K ? ['#fff7ae', '#fbbf24', '#f97316', '#ef4444'] : ['#ffd2a0', '#e0602a', '#a3271b', '#4f0d08'], count: big ? 26 : 16, spread: big ? 110 : 75, size: big ? 11 : 8 });
  ring(x, y, K ? '#fb923c' : '#a3271b', big ? 170 : 110);
  spawn('fx-flash', x, y, { '--s': big ? '200px' : '130px' }, 350);
}
export function healAt(el) {
  if (!el) return;
  const { x, y, r } = center(el);
  for (let i = 0; i < 12; i++) spawn('fx-p fx-rise', r.left + Math.random() * r.width, y + r.height * .2, { '--c': K ? (i % 2 ? '#86efac' : '#bbf7d0') : (i % 2 ? '#a8b87a' : '#d8dcb0'), '--s': 6 + Math.random() * 7 + 'px', '--life': '1100ms', '--dx': (Math.random() - .5) * 20 + 'px', '--dy': -50 - Math.random() * 40 + 'px', '--rot': '0deg' }, 1100);
  ring(x, y, K ? '#4ade80' : '#7b8a5c', 120);
}
export function shieldAt(el) {
  if (!el) return;
  const { x, y } = center(el);
  ring(x, y, K ? '#60a5fa' : '#8c9aa4', 150);
  setTimeout(() => ring(x, y, K ? '#bfdbfe' : '#c8ccd0', 110), 120);
  burst(x, y, { colors: K ? ['#dbeafe', '#60a5fa'] : ['#d8dcdf', '#6e7a84'], count: 10, spread: 60, size: 6, shape: 'dot' });
}
export function curseAt(el) {
  if (!el) return;
  const { x, y } = center(el);
  burst(x, y, { colors: K ? ['#a855f7', '#581c87', '#e9d5ff'] : ['#2a1f2e', '#4b3a5a', '#0b0806'], count: 14, spread: 70, size: 10, shape: 'dot', life: 900 });
}
export function koAt(el) {
  if (!el) return;
  const { x, y } = center(el);
  burst(x, y, { colors: K ? ['#fff', '#fde047', '#f97316', '#ef4444', '#7f1d1d'] : ['#e6dcc6', '#c2402f', '#8e1c14', '#4f0d08', '#0b0806'], count: 36, spread: 170, size: 13, life: 950 });
  ring(x, y, K ? '#ef4444' : '#8e1c14', 260);
  setTimeout(() => ring(x, y, K ? '#fde047' : '#e6dcc6', 200), 140);
  spawn('fx-flash', x, y, { '--s': '320px' }, 450);
  const g = document.querySelector('.game');
  if (g && !reduced()) { g.classList.remove('quake'); void g.offsetWidth; g.classList.add('quake'); setTimeout(() => g.classList.remove('quake'), 600); }
}

let touched = false;
addEventListener('pointerdown', (e) => { if (e.isTrusted) touched = true; }, { capture: true, passive: true });
// Phone vibration (only where supported and the player hasn't turned effects off).
export function buzz(pattern) {
  if (!pattern || reduced() || !navigator.vibrate) return;
  // browsers refuse (and complain) until the player has really touched the page
  if (!touched) return;
  try { navigator.vibrate(pattern); } catch { /* ignore */ }
}
// I got hit: red glow at the screen edges, stronger for bigger hits.
export function hurtMe(n = 1) {
  buzz(n >= 8 ? [60, 30, 90] : n >= 4 ? 45 : 25);
  const v = document.createElement('div');
  v.className = 'hurt-vignette';
  v.style.setProperty('--a', Math.min(1, .35 + n * .07).toFixed(2));
  document.body.append(v);
  setTimeout(() => v.remove(), 700);
}
// A heavy blow: the whole arena jolts for a moment.
export function cameraPunch() {
  const g = document.querySelector('.game');
  if (!g || reduced()) return;
  g.classList.remove('punch'); void g.offsetWidth; g.classList.add('punch');
  setTimeout(() => g.classList.remove('punch'), 380);
}
// A knockout: for a heartbeat the world loses its colour and slows down.
export function slowMo() {
  const g = document.querySelector('.game');
  if (!g || reduced()) return;
  g.classList.add('slowmo');
  setTimeout(() => g.classList.remove('slowmo'), 750);
}
// First round: the camera sweeps down from the cheering stands onto the sand, the title drops in.
export function arenaIntro(n) {
  if (reduced() || document.querySelector('.arena-intro')) return;
  const d = document.createElement('div');
  d.className = 'arena-intro';
  d.innerHTML = `<div class="ai-bg"></div><div class="ai-bars"></div><div class="ai-title"><small>Капище ждёт ${n} колдунов</small><b>Ночь начинается</b></div>`;
  document.body.append(d);
  setTimeout(() => d.classList.add('out'), 2300);
  setTimeout(() => d.remove(), 2900);
  d.addEventListener('click', () => { d.classList.add('out'); setTimeout(() => d.remove(), 500); });
}

// The crowd jumps up when somebody is knocked out.
export function crowdCheer() {
  const g = document.querySelector('.game');
  if (!g || reduced()) return;
  g.classList.remove('cheer'); void g.offsetWidth; g.classList.add('cheer');
  setTimeout(() => g.classList.remove('cheer'), 1300);
}

// Coins fly from a point into the coin counter.
export function coinShower(fromEl, toEl, n = 3) {
  if (!fromEl || !toEl || reduced()) return;
  const a = center(fromEl), b = center(toEl);
  for (let i = 0; i < Math.min(8, n + 1); i++) {
    setTimeout(() => {
      const c = spawn('fx-coin', a.x + (Math.random() - .5) * 40, a.y + (Math.random() - .5) * 20, {}, 700);
      c.animate([
        { transform: 'translate(-50%, -50%) scale(.4)', opacity: 0 },
        { transform: `translate(calc(-50% + ${(b.x - a.x) * .4}px), calc(-50% + ${(b.y - a.y) * .4 - 60}px)) scale(1.1)`, opacity: 1, offset: .4 },
        { transform: `translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px)) scale(.6)`, opacity: .9 },
      ], { duration: 640, easing: 'ease-in', fill: 'forwards' });
    }, i * 70);
  }
  setTimeout(() => { const { x, y } = center(toEl); burst(x, y, { colors: K ? ['#fde047', '#fbbf24', '#fff7ae'] : ['#d8c08a', '#a8874d', '#f1e4c8'], count: 10, spread: 45, size: 6, shape: 'dot' }); }, 600);
}

// Golden sparkle shower (legendary purchase, victory).
export function goldShower(el) {
  const { x, y } = el ? center(el) : { x: innerWidth / 2, y: innerHeight / 3 };
  burst(x, y, { colors: K ? ['#fff7ae', '#fde047', '#fbbf24', '#fff'] : ['#f1e4c8', '#d8c08a', '#a8874d', '#ffb070'], count: 30, spread: 150, size: 9, shape: 'star', life: 1100 });
}

// Slow floating motes over the board.
export function ambient(mode) {
  let a = document.getElementById('ambient');
  if (!mode) { a?.remove(); return; }
  if (reduced()) return;
  if (a) { a.classList.toggle('behind', mode === 'behind'); return; }
  a = document.createElement('div');
  a.id = 'ambient';
  if (mode === 'behind') a.classList.add('behind');
  for (let i = 0; i < 16; i++) {
    const m = document.createElement('i');
    m.style.left = Math.random() * 100 + '%';
    m.style.setProperty('--d', 12 + Math.random() * 16 + 's');
    m.style.setProperty('--delay', -Math.random() * 20 + 's');
    m.style.setProperty('--s', 2 + Math.random() * 4 + 'px');
    m.style.setProperty('--x', (Math.random() - .5) * 120 + 'px');
    a.append(m);
  }
  document.body.append(a);
}

// Aiming arrow from an element to the mouse cursor.
let aim = null;
export function aimFrom(el) {
  if (!el || window.matchMedia && !window.matchMedia('(hover: hover)').matches) { aimOff(); return; }
  if (aim) { aim.src = el; return; }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'aim';
  svg.innerHTML = `<defs><marker id="aim-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1"/></marker></defs>
    <path class="aim-path" d="" marker-end="url(#aim-head)"/><circle class="aim-dot" r="14"/>`;
  document.body.append(svg);
  aim = { svg, src: el, x: null, y: null };
  aim.move = (e) => { aim.x = e.clientX; aim.y = e.clientY; drawAim(); };
  document.addEventListener('pointermove', aim.move, { passive: true });
}
function drawAim() {
  if (!aim || aim.x == null || !aim.src.isConnected) return;
  const r = aim.src.getBoundingClientRect();
  const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
  let { x, y } = aim;
  const t = document.elementFromPoint(x, y)?.closest?.('.opp.targetable');
  if (t) { const tr = t.querySelector('.av-wrap')?.getBoundingClientRect() || t.getBoundingClientRect(); x = tr.left + tr.width / 2; y = tr.top + tr.height / 2; }
  const mx = (sx + x) / 2, my = Math.min(sy, y) - Math.abs(x - sx) * .25 - 40;
  aim.svg.querySelector('.aim-path').setAttribute('d', `M${sx} ${sy} Q${mx} ${my} ${x} ${y}`);
  const dot = aim.svg.querySelector('.aim-dot');
  dot.setAttribute('cx', x); dot.setAttribute('cy', y);
  dot.classList.toggle('lock', !!t);
}
export function aimOff() {
  if (!aim) return;
  document.removeEventListener('pointermove', aim.move);
  aim.svg.remove();
  aim = null;
}
export function aimRefresh(el) { if (aim) { aim.src = el; drawAim(); } }
