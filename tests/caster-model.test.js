import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casterModelHTML } from '../public/js/caster-model.js';

test('3D caster meshes reflect avatar shape, color, hat, turn and active cast', () => {
  const a = casterModelHTML('c:wolf.crown.0.1');
  for (const other of [
    casterModelHTML('c:hare.crown.0.1'),
    casterModelHTML('c:wolf.hood.0.1'),
    casterModelHTML('c:wolf.crown.2.1'),
    casterModelHTML('c:wolf.crown.0.1', -.3),
    casterModelHTML('c:wolf.crown.0.1', 0, true),
  ]) assert.notEqual(a, other);
  assert.match(a, /^<svg class="caster-mesh"/);
  assert.ok((a.match(/<polygon/g) || []).length > 100);
  assert.doesNotMatch(a, /NaN|Infinity|<image|href=/);
});

test('missing or invalid avatars and turns fall back to the default miniature', () => {
  assert.equal(casterModelHTML(), casterModelHTML('a1'));
  assert.equal(casterModelHTML('"><script>alert(1)</script>', NaN), casterModelHTML('a1'));
  assert.notEqual(casterModelHTML('a4'), casterModelHTML('a5'));
  for (let i=1;i<=14;i++) assert.doesNotMatch(casterModelHTML('a'+i), /NaN|Infinity/);
});
