import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
const source = game.slice(game.indexOf('const PILE_FLIGHT_MS'), game.indexOf('function logList'));
function harness(reduced = false) {
  let top, layer;
  const bursts = [], played = [];
  const node = () => ({
    classList: new Set(), calls: [],
    animate(frames, options) {const a = { frames, options };this.calls.push(a);return a;},
  });
  const switchCard = (uid = '1') => {
    top = node();
    top.parentElement = { dataset: { uid, owner: 'a1' } };
    top.getBoundingClientRect = () => ({ left: 350, top: 290, width: 120, height: 160 });
    top.classList.remove = top.classList.delete;
    return top;
  };
  switchCard();
  const tip = node(), body = node(), seat = {
    dataset: { pid: 'a1' },
    querySelector(sel) {return sel === '.caster-staff-tip' ? tip : body;},
  };
  tip.getBoundingClientRect = () => ({ left: 108, top: 158, width: 4, height: 4 });
  const root = {
    querySelector(sel) {return sel.includes('landing-card') && !top.classList.has('landing-card') ? null : top;},
    querySelectorAll() {return [seat];},
  };
  const ctx = vm.createContext({
    document: {
      querySelector() {return layer?.isConnected ? layer : null;},
      body: { append(x) {layer = x;layer.isConnected = true;} },
    },
    matchMedia() {return {matches: reduced};},
    h(tag, props, ...children) {
      assert.equal(tag,'div');
      assert.deepEqual(children, []); // not a cloned flying card
      return Object.assign(node(),{
        props, dataset: {uid: props['data-uid']}, remove() {this.isConnected = false;},
      });
    },
    FX: { burst: (...args) => bursts.push(args) },
    sound: { play: (name) => played.push(name) },
  });
  vm.runInContext('let prevPileTop=null;\n'+source+'\nthis.run=animatePile;',ctx);
  return { switchCard, layer: () => layer, bursts, played, run: (pile=[1]) => ctx.run(root,{stage:'resolve',pile}) };
}

test('spark leaves the projected staff tip and reveals the card only at centre', () => {
  const a = harness(), card = a.switchCard();
  a.run();
  const l = a.layer(), flight = l.calls[0];
  assert.equal(l.props.style.left, '110px');
  assert.equal(l.props.style.top, '160px');
  assert.match(flight.frames.at(-1).transform, /^translate\(300px,210px\)/);
  assert.equal(flight.options.duration, 460);
  assert.ok(card.classList.has('landing-card'));
  assert.equal(a.bursts.length,0);
  assert.deepEqual(a.played,['swish']);
  const rerender = a.switchCard();
  a.run();
  assert.ok(rerender.classList.has('landing-card'));
  flight.onfinish();
  assert.ok(!rerender.classList.has('landing-card'));
  assert.ok(!l.isConnected);
  assert.equal(rerender.calls.length,1);
  assert.deepEqual(a.bursts[0].slice(0,2),[410,370]);
});

test('motion-disabled users and late spectators see the card immediately', () => {
  for (const [reduced,pile] of [[true,[1]],[false,[1,2]]]) {
    const a = harness(reduced), card = a.switchCard();
    a.run(pile);
    assert.ok(!card.classList.has('landing-card'));
    assert.equal(a.layer(),undefined);
  }
});

test('a late callback cannot reveal the next spell early', () => {
  const a = harness();
  a.run();
  const old = a.layer();
  const card = a.switchCard('2');
  a.run([1,2]);
  assert.ok(!old.isConnected);
  old.calls[0].onfinish();
  assert.ok(card.classList.has('landing-card'));
  a.layer().calls[0].oncancel();
  assert.ok(!card.classList.has('landing-card'));
});
