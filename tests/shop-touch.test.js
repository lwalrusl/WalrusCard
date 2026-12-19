import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';

const module = readFileSync(new URL('../public/js/touchcards.js', import.meta.url), 'utf8').replaceAll('export ', '');
function fixture(nativePan = true) {
  function target(rect = {}) {
    const classes = new Set();
    return {
      dataset: {}, style: {}, events: {},
      classList: {
        add(...x) { x.forEach(c => classes.add(c)); },
        remove(...x) { x.forEach(c => classes.delete(c)); },
        toggle(c, on) { on ? classes.add(c) : classes.delete(c); },
        contains(c) { return classes.has(c); },
      },
      addEventListener(type, cb) { this.events[type] = cb; },
      removeEventListener(type) { delete this.events[type]; },
      getBoundingClientRect: () => rect,
      cloneNode: () => target(rect), removeAttribute() {}, append() {}, remove() {},
    };
  }
  const zone = target({ left: 0, right: 320, top: 500, bottom: 550, width: 320 });
  const card = target({ left: 20, right: 90, top: 220, bottom: 340, width: 70, height: 120 });
  const scroll = { scrollTop: 40 };
  card.closest = () => scroll;
  const window = target();
  const document = Object.assign(target(), { body: target(), createElement: () => target() });
  const calls = { tapped: 0, bought: 0 };
  const ctx = vm.createContext({ document, window, CSS: { supports: () => nativePan }, setTimeout: fn => fn() });
  vm.runInContext(module, ctx);
  ctx.touchCard(card, { direction: 'down', pad: 3, zone: () => zone, onTap: () => calls.tapped++, onDrop: () => calls.bought++ });
  const input = (type, y, x = 30) => ({ type, isPrimary: true, pointerType: 'touch', pointerId: 1, clientX: x, clientY: y,
    touches: [{ clientX: x, clientY: y }], cancelable: true, prevented: false, preventDefault() { this.prevented = true; } });
  const down = () => { card.events.touchstart(input('touchstart', 250)); card.events.pointerdown(input('pointerdown', 250)); };
  const move = y => { const t = input('touchmove', y); card.events.touchmove(t); window.events.pointermove(input('pointermove', y)); return t; };
  const end = (y, type = 'pointerup') => window.events[type](input(type, y));
  return { calls, down, move, end, zone, scroll };
}
test('upward swipe can scroll the shelf without buying or opening details', () => {
  const ui = fixture();
  ui.down();
  assert.equal(ui.move(210).prevented, false);
  assert.equal(ui.zone.classList.contains('drop-zone'), false);
  ui.end(190);
  assert.deepEqual(ui.calls, { tapped: 0, bought: 0 });
  const fallback = fixture(false);
  fallback.down();
  fallback.move(210);
  assert.equal(fallback.scroll.scrollTop, 80);
});
test('a short tap still opens details, and only a drop on the stats row buys', () => {
  const ui = fixture();
  ui.down(); ui.end(250);
  assert.deepEqual(ui.calls, { tapped: 1, bought: 0 });
  ui.down(); ui.move(475); ui.end(475);
  ui.down(); ui.move(520); ui.end(576); // released on the action strip, not the bag
  ui.down(); ui.move(520); ui.end(520, 'pointercancel');
  assert.deepEqual(ui.calls, { tapped: 1, bought: 0 });
  ui.down(); assert.equal(ui.move(520).prevented, true); ui.end(520);
  assert.deepEqual(ui.calls, { tapped: 1, bought: 1 });
});
