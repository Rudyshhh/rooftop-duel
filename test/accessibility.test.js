import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../src/board.js';
import { makeView, SIDE } from '../src/render.js';

test('old settings load with contrast off and the new setting persists', () => {
  const data = new Map([['rd_set', JSON.stringify({ firstTo: 5, sound: false })]]);
  const store = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const db = open(store);
  assert.equal(db.set.highContrast, false);
  assert.equal(db.set.firstTo, 5); assert.equal(db.set.sound, false);
  db.set.highContrast = true; db.save();
  assert.equal(open(store).set.highContrast, true);
  assert.equal(open(store).set.firstTo, 5);
});

function view() {
  const calls = [];
  const gradient = { addColorStop() {} };
  const g = new Proxy({}, {
    get: (o, k) => o[k] || ((...args) => { calls.push([k, ...args]); if (k === 'createLinearGradient') return gradient; }),
    set: (o, k, value) => { calls.push(['set', k, value]); o[k] = value; return true; }
  });
  return { v: makeView({ getContext: () => g }), calls };
}

test('side patterns appear on kites, buttons, pips and strings', () => {
  assert.deepEqual(SIDE.map(s => s.pattern), ['stripes', 'dots']);
  const { v, calls } = view();
  const kite = side => ({ side, x: 100, y: 100, ax: 300, ay: 500, z: 30, a: 0, tail: [], hp: 1 });
  for (const draw of [
    s => v.kite(kite(s)), s => v.button(0, 0, s), s => v.pips(0, 0, 1, 1, s, 1), s => v.string(kite(s))
  ]) {
    calls.length = 0; draw(0); const stripes = calls.filter(c => c[0] === 'arc').length;
    calls.length = 0; draw(1); const dots = calls.filter(c => c[0] === 'arc').length;
    assert.ok(dots > stripes, 'dots must be drawn as circles on each side marker');
  }
});

test('contrast and reduced motion suppress flash and reduce or remove shake', () => {
  const { v, calls } = view();
  const oldRandom = Math.random; Math.random = () => 1;
  try {
    const shake = () => { calls.length = 0; v.begin(12); return calls.filter(c => c[0] === 'setTransform').at(-1)[5]; };
    const normal = shake();
    v.contrast = true; assert.ok(shake() > 0 && shake() < normal);
    calls.length = 0; v.flash(0.5); assert.ok(!calls.some(c => c[0] === 'fillRect'));
    v.contrast = false; v.reduceMotion = true; assert.equal(shake(), 0);
    calls.length = 0; v.flash(0.5); assert.ok(!calls.some(c => c[0] === 'fillRect'));
    v.reduceMotion = false; calls.length = 0; v.flash(0.5); assert.ok(calls.some(c => c[0] === 'fillRect'));
  } finally { Math.random = oldRandom; }
});

test('high contrast adds a text backdrop and makes strings and outlines stronger', () => {
  const { v, calls } = view();
  const kite = { side: 0, x: 100, y: 100, ax: 300, ay: 500, z: 30, a: 0, tail: [], hp: 1 };
  const widths = draw => { calls.length = 0; draw(); return calls.filter(c => c[0] === 'set' && c[1] === 'lineWidth').map(c => c[2]); };
  const normalString = Math.max(...widths(() => v.string(kite)));
  const normalKite = Math.max(...widths(() => v.kite(kite)));
  v.contrast = true;
  assert.ok(Math.max(...widths(() => v.string(kite))) > normalString);
  assert.ok(widths(() => v.kite(kite)).includes(4));
  assert.ok(normalKite >= 2);
  calls.length = 0; v.txt('TEXT', 0, 0, 40, '#fff');
  assert.ok(calls.some(c => c[0] === 'fillRect'));
});