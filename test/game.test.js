import test from 'node:test';
import assert from 'node:assert/strict';
import { robotMatch, makeKite, meet, saw, makeRound, stepRound, W } from '../src/sim.js';
import { qualifies, insert, stats, csv, initials, SIZE } from '../src/board.js';

const many = (a, b, n = 60) => {
  let wins = 0; const secs = [];
  for (let s = 1; s <= n; s++) { const m = robotMatch(a, b, s * 7919); if (m.score[0] > m.score[1]) wins++; secs.push(m.seconds); }
  secs.sort((x, y) => x - y);
  return { wins, median: secs[n >> 1], p90: secs[(n * 0.9) | 0] };
};

test('neither rooftop has an advantage', () => {
  for (const s of [0.5, 0.9]) {
    const { wins } = many(s, s);
    assert.ok(wins >= 20 && wins <= 40, `equal robots at skill ${s}: left side won ${wins}/60`);
  }
});

test('the better player wins most duels', () => {
  assert.ok(many(0.3, 0.9).wins <= 10);
  assert.ok(many(0.5, 0.8).wins <= 20);
});

test('a first-to-3 match fits a booth queue', () => {
  const { median, p90 } = many(0.6, 0.6);
  assert.ok(median > 25 && median < 75, `median ${median}s`);
  assert.ok(p90 < 100, `90th percentile ${p90}s`);
});

test('a round never stalls, even if nobody presses anything', () => {
  const r = makeRound({ seed: 3 });
  let ev = null;
  for (let i = 0; i < 90 * 120 && !ev; i++) ev = stepRound(r, 1 / 90);
  assert.ok(ev, 'the wind pushes idle kites together until one string goes');
});

test('strings cross only when they really do', () => {
  const a = makeKite(0, { x: W * 0.3, y: 300 }), b = makeKite(1, { x: W * 0.7, y: 300 });
  assert.equal(meet(a, b), null);
  a.x = W * 0.8; b.x = W * 0.2;
  assert.ok(meet(a, b));
});

test('only pulling across a string saws it', () => {
  const k = makeKite(0, { a: 0, v: 430, hold: true });
  assert.ok(saw(k, [0, 1]) > 0.99);  // moving across
  assert.ok(saw(k, [1, 0]) < 0.01);  // moving along
  k.hold = false;
  assert.equal(saw(k, [0, 1]), 0);
});

test('leaderboard keeps the best eight', () => {
  const L = [];
  for (let i = 1; i <= 12; i++) insert(L, 'P' + i, i, i);
  assert.equal(L.length, SIZE);
  assert.equal(L[0].score, 12);
  assert.ok(!qualifies(L, 4) && qualifies(L, 6) && !qualifies([], 0));
});

test('one-button name entry', () => {
  const e = initials();
  e.tap(); e.tap(); e.keep();   // C
  e.keep();                      // A
  e.tap(); e.keep();             // B
  assert.equal(e.name, 'CAB');
  assert.ok(e.done);
});

test('booth stats and CSV', () => {
  const now = Date.parse('2027-01-10T12:00:00Z');
  const log = [
    { at: now - 3.6e6, mode: 'duel', secs: 60, winner: 'RED', score: '3-1', streak: 1 },
    { at: now - 1e5, mode: 'solo', secs: 40, winner: 'BLUE', score: 4 }
  ];
  const s = stats(log, now);
  assert.equal(s.matches, 2); assert.equal(s.players, 3); assert.equal(s.avg, 50);
  assert.equal(csv(log).trim().split('\n').length, 3);
});

test('bracket wins count as duels in booth stats and CSV', () => {
  const now = Date.parse('2027-01-10T12:00:00Z');
  const log = [
    { at: now - 1000, mode: 'bracket', secs: 45, winner: 'AAA', score: '3-1' },
    { at: now, mode: 'bracket', secs: 20, winner: 'BBB', score: 'W/O' }
  ];
  const s = stats(log, now);
  assert.equal(s.matches, 2); assert.equal(s.players, 4); assert.equal(s.duels, 2);
  assert.match(csv(log), /bracket,45\.0,AAA,3-1/);
  assert.match(csv(log), /bracket,20\.0,BBB,W\/O/);
});
