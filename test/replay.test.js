import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRound, stepRound, line } from '../src/sim.js';
import { createRecorder, drama, loadBest, saveBest, blend } from '../src/replay.js';

const storage = () => {
  const data = new Map();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};
const day = new Date(2027, 0, 10, 12).getTime();

test('blends positions, shortest angles, depth, strings and tails without changing samples', () => {
  const r = makeRound(), rec = createRecorder();
  Object.assign(r.k[0], { x: 100, y: 200, a: Math.PI * 2 - 0.1, z: 30, tail: [[10, 20], [30, 40]] });
  rec.record(r);
  r.t = 1; Object.assign(r.k[0], { x: 200, y: 400, a: 0.1, z: 50, tail: [[30, 60], [50, 80], [70, 90]] });
  rec.record(r);
  const [a, b] = rec.frames(), before = JSON.stringify([a, b]), mid = blend(a, b, 0.5);
  assert.equal(mid.t, 0.5);
  assert.equal(mid.k[0].x, 150); assert.equal(mid.k[0].y, 300); assert.equal(mid.k[0].z, 40);
  assert.ok(Math.abs(mid.k[0].a - Math.PI * 2) < 1e-9);
  assert.deepEqual(mid.k[0].string[0], [150, 300]);
  assert.deepEqual(mid.k[0].tail, [[20, 40], [40, 60]]);
  assert.deepEqual(blend(a, b, 0), a); assert.deepEqual(blend(a, b, 1), b);
  assert.equal(JSON.stringify([a, b]), before);
});

test('a cut remains discrete and never blends an intact string with a cut string', () => {
  const r = makeRound(), rec = createRecorder(); rec.record(r);
  r.t = 1; r.k[0].x += 200; r.k[0].cut = 0.01; r.k[0].cutAt = [500, 300];
  r.over = { winner: 1, loser: 0, t: 1, x: 500, y: 300 }; rec.record(r);
  const [a, b] = rec.frames(), mid = blend(a, b, 0.5);
  assert.equal(mid.k[0].cut, 0); assert.equal(mid.k[0].cutAt, null);
  assert.deepEqual(mid.k[0].string, a.k[0].string); assert.equal(mid.over, null);
  assert.deepEqual(blend(a, b, 1), b);
});

test('records independent snapshots at 30 Hz, keeping at most the last five seconds', () => {
  const r = makeRound(), rec = createRecorder();
  r.name = 'PRIVATE'; r.k[0].name = 'PRIVATE';
  for (let i = 0; i <= 900; i++) {
    r.t = i / 90; r.k[0].x = i; rec.record(r);
  }
  const frames = rec.frames(), last = frames.at(-1);
  assert.equal(frames.length, 150);
  assert.ok(frames.every((f, i) => f.t >= 5 && (!i || f.t > frames[i - 1].t)));
  assert.ok(Math.abs(last.t - 10) < 1e-9);
  assert.equal(last.k[0].x, 900);
  assert.deepEqual(last.k.map(k => k.string), r.k.map(line));
  assert.ok(!JSON.stringify(frames).includes('PRIVATE'));
  frames[0].k[0].string[0][0] = -1;
  assert.notEqual(rec.frames()[0].k[0].string[0][0], -1);
  r.k[0].x = -2;
  assert.equal(rec.frames().at(-1).k[0].x, 900);
});

test('the actual cut step is captured even between sample times', () => {
  const r = makeRound({ k0: { x: 1200, y: 300, hp: 0.000001 }, k1: { x: 400, y: 300 } });
  const rec = createRecorder();
  rec.record(r);
  const event = stepRound(r, 1 / 90);
  assert.ok(event);
  assert.doesNotThrow(() => rec.record(r));
  const frame = rec.frames().at(-1), loser = frame.k[event.loser];
  assert.equal(frame.t, r.t);
  assert.equal(loser.cut, r.k[event.loser].cut);
  assert.deepEqual(loser.cutAt, [event.x, event.y]);
  assert.deepEqual(frame.over, event);
  assert.deepEqual(frame.cross, [event.x, event.y]);
  assert.deepEqual(loser.string, line(r.k[event.loser]));
  const store = storage();
  assert.equal(saveBest(rec.frames(), 42, store, day), true);
  assert.deepEqual(loadBest(store, day).frames, rec.frames());
  r.k[event.loser].cutAt[0] = -1;
  assert.notEqual(rec.frames().at(-1).k[event.loser].cutAt[0], -1);
});

test('a sampling boundary cannot be recorded twice through floating point rounding', () => {
  const r = makeRound(), rec = createRecorder(); rec.record(r);
  r.t = 1 / 30 - 5e-9; rec.record(r);
  r.t = 1 / 30; rec.record(r);
  assert.equal(rec.frames().length, 2);
});

test('a cut after five seconds stays inside the frame and time bounds', () => {
  const r = makeRound({ k0: { x: 1200, y: 300, hp: 0.000001 }, k1: { x: 400, y: 300 } });
  const rec = createRecorder();
  for (let i = 0; i <= 450; i++) { r.t = i / 90; rec.record(r); }
  const event = stepRound(r, 1 / 90);
  assert.ok(event); rec.record(r); rec.record(r);
  const frames = rec.frames();
  assert.equal(frames.length, 150);
  assert.ok(frames.at(-1).t - frames[0].t <= 5);
  assert.deepEqual(frames.at(-1).over, event);
  assert.ok(frames.at(-1).k[event.loser].cut);
});

test('drama rewards a close win, a longer crossing and a later cut', () => {
  const base = drama(0.8, 1, 10);
  assert.ok(drama(0.1, 1, 10) > base);
  assert.ok(drama(0.8, 2, 10) > base);
  assert.ok(drama(0.8, 1, 20) > base);
  assert.equal(drama(0, 100, 1000), drama(0, 10, 60));
  for (const args of [[-1, 0, 1], [1.1, 0, 1], [1, -1, 1], [1, 0, NaN]]) {
    assert.throws(() => drama(...args), RangeError);
  }
});

test('only the highest score per local day is saved, with no private fields', () => {
  const store = storage(), r = makeRound(), rec = createRecorder();
  r.k[0].name = 'SECRET'; rec.record(r);
  const frames = rec.frames();
  frames[0].name = 'SECRET'; frames[0].k[0].name = 'SECRET';
  assert.equal(saveBest(frames, 10, store, day), true);
  const saved = loadBest(store, day);
  assert.equal(saved.score, 10);
  assert.equal(saved.at, day);
  assert.equal(saved.frames.length, 1);
  assert.ok(!JSON.stringify([...store.data]).includes('SECRET'));
  assert.deepEqual(saved.frames[0].k[0].string, line(r.k[0]));
  assert.equal(saveBest(rec.frames(), 10, store, day + 1000), false);
  assert.equal(saveBest(rec.frames(), 9, store, day + 1000), false);
  assert.equal(saveBest(rec.frames(), 11, store, day + 1000), true);
  assert.equal(loadBest(store, day).score, 11);
  const tomorrow = new Date(2027, 0, 11, 0, 0, 0).getTime();
  assert.equal(loadBest(store, tomorrow), null);
  assert.equal(saveBest(rec.frames(), 1, store, tomorrow), true);
  assert.equal(loadBest(store, tomorrow).score, 1);
  assert.equal(store.data.size, 1);
});

test('a more dramatic cut replaces the previous recording', () => {
  const store = storage(), r = makeRound(), rec = createRecorder();
  rec.record(r); const first = rec.frames();
  assert.equal(saveBest(first, drama(0.8, 1, 10), store, day), true);
  r.t = 1; r.k[0].x = 100; rec.record(r); const second = rec.frames();
  assert.equal(saveBest(second, drama(0.1, 2, 20), store, day + 1000), true);
  assert.deepEqual(loadBest(store, day).frames, second);
  assert.equal(loadBest(store, day).at, day + 1000);
  assert.equal(saveBest(first, drama(0.8, 1, 10), store, day + 2000), false);
  assert.deepEqual(loadBest(store, day).frames, second);
});

test('bad data and unavailable storage never break play', () => {
  const store = storage(), rec = createRecorder(); rec.record(makeRound());
  assert.equal(saveBest([], 1, store, day), false);
  assert.equal(saveBest(rec.frames(), NaN, store, day), false);
  const frames = rec.frames(); frames[0].k[0].x = 'PRIVATE';
  assert.equal(saveBest(frames, 1, store, day), false);
  const sparse = rec.frames(); delete sparse[0].k[0].string[1];
  assert.equal(saveBest(sparse, 1, store, day), false);
  const broken = { getItem() { throw Error('private'); }, setItem() { throw Error('full'); } };
  assert.equal(loadBest(broken, day), null);
  assert.equal(saveBest(rec.frames(), 1, broken, day), false);
  store.data.set('rd_replay', '{');
  assert.equal(loadBest(store, day), null);
  store.data.set('rd_replay', JSON.stringify({ day: new Date(day).toDateString(), score: 999, frames: [{ name: 'SECRET' }] }));
  assert.equal(loadBest(store, day), null);
});