import test from 'node:test';
import assert from 'node:assert';
import { performance_ } from '../src/perform.js';
import { lifeAt, styleOf, blurOf } from '../src/lively.js';
import { bake } from '../src/tune.js';

const jump = (t) => ({ px: 0, pz: 0, py: t > 1 && t < 1.6 ? Math.sin(((t - 1) / 0.6) * Math.PI) * 1.2 : 0 });
const walk = (t) => ({ py: 0, pz: 0, px: t < 1 ? 0 : t < 3 ? (t - 1) * 3 : 6 });

test('jump: crouch, stretch, land', () => {
  assert.ok(performance_(jump, 0.9).sy < 1);
  assert.ok(performance_(jump, 1.15).sy > 1);
  assert.ok(performance_(jump, 1.65).sy < 1);
  assert.strictEqual(performance_(jump, 2.5).sy, 1);
});
test('walk: anticipate and follow through', () => {
  assert.ok(performance_(walk, 0.85).lean < 0);
  assert.ok(performance_(walk, 3.1).lean > 0);
});
test('lab tuning is saved into the film', () => {
  globalThis.localStorage = { getItem: () => '{"voice":{"ada":{"pitch":3}}}' };
  assert.strictEqual(bake({}).tune.voice.ada.pitch, 3);
});
test('lively is the default for every film and can be switched off', () => {
  assert.strictEqual(styleOf({}), 'storybook');
  assert.strictEqual(styleOf({ style: 'noir' }), 'noir');
  assert.strictEqual(styleOf({ lively: false }), null);
  assert.strictEqual(blurOf({ lively: false }), 0);
});
test('two people never move in step, and walking keeps the torso steady', () => {
  assert.notStrictEqual(lifeAt('ada', 3).nod, lifeAt('tunde', 3).nod);
  assert.strictEqual(lifeAt('ada', 3, 0).sway, 0);
});
