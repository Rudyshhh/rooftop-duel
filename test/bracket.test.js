import test from 'node:test';
import assert from 'node:assert/strict';
import { createBracket } from '../src/bracket.js';
import { rng } from '../src/util.js';

const names = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG', 'HHH'];
const noShuffle = () => 0.999999;

test('only four or eight short letter names and a valid random source are accepted', () => {
  for (const value of [null, [], names.slice(0, 3), names.slice(0, 5), [...names, 'III']]) {
    assert.throws(() => createBracket(value), RangeError);
  }
  for (const name of ['', 'ABCD', 'A B', 'A1', 'AB\n', 'AB\r', 'AB\u2028', 'AB\u2029', null, 123]) {
    assert.throws(() => createBracket(['AAA', 'BBB', 'CCC', name]), TypeError);
  }
  assert.throws(() => createBracket(Array(4)), TypeError);
  assert.throws(() => createBracket(names.slice(0, 4), 1), TypeError);
  for (const value of [-1, 1, NaN, Infinity, '0', undefined]) {
    assert.throws(() => createBracket(names.slice(0, 4), () => value), RangeError);
  }
  assert.doesNotThrow(() => createBracket(['a', 'Ab', 'ABC', 'abc'], () => 0));
});

test('the draw is reproducible and can produce every four-player order', () => {
  const first = createBracket(names, rng(123)), second = createBracket(names, rng(123));
  assert.deepEqual(first.nextMatch(), second.nextMatch());
  const orders = new Set();
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) {
    const values = [i / 4, j / 3, k / 2];
    const b = createBracket(names.slice(0, 4), () => values.shift()), order = [];
    for (let n = 0; n < 2; n++) {
      const m = b.nextMatch(); order.push(...m.players.map(p => p.id));
      b.recordResult(m.id, m.players[0].id);
    }
    orders.add(order.join(','));
  }
  assert.equal(orders.size, 24);
});

for (const size of [4, 8]) test(`${size}-player bracket advances each winner once to a champion`, () => {
  const b = createBracket(names.slice(0, size), noShuffle);
  let entrants = Array.from({ length: size }, (_, id) => id), matchId = 0, round = 1;
  assert.equal(b.champion(), null);
  while (entrants.length > 1) {
    const winners = [];
    for (let i = 0; i < entrants.length; i += 2) {
      const m = b.nextMatch();
      assert.deepEqual(m, { id: matchId++, round, players: entrants.slice(i, i + 2).map(id => ({ id, name: names[id] })) });
      assert.deepEqual(b.nextMatch(), m);
      const winner = m.players[(i / 2 + round) % 2];
      const result = b.recordResult(m.id, winner.id);
      assert.deepEqual(result, { ...m, winner, walkover: false });
      winners.push(winner.id);
      assert.throws(() => b.recordResult(m.id, winner.id), RangeError);
    }
    entrants = winners; round++;
    if (entrants.length > 1) assert.equal(b.champion(), null);
  }
  assert.deepEqual(b.champion(), { id: entrants[0], name: names[entrants[0]] });
  assert.equal(b.nextMatch(), null);
  assert.throws(() => b.walkover(matchId - 1, entrants[0]), RangeError);
});

test('a walkover advances the specified player and records how they won', () => {
  const b = createBracket(names.slice(0, 4), noShuffle), first = b.nextMatch();
  assert.deepEqual(b.walkover(first.id, first.players[1].id), { ...first, winner: first.players[1], walkover: true });
  const second = b.nextMatch(); b.recordResult(second.id, second.players[0].id);
  const final = b.nextMatch();
  assert.deepEqual(final.players, [first.players[1], second.players[0]]);
  b.walkover(final.id, first.players[1].id);
  assert.deepEqual(b.champion(), first.players[1]);
});

test('duplicate names remain distinct and invalid or stale results cannot advance anyone', () => {
  const b = createBracket(['ABC', 'ABC', 'ABC', 'ABC'], noShuffle), first = b.nextMatch();
  assert.notEqual(first.players[0].id, first.players[1].id);
  for (const [matchId, winnerId] of [[first.id + 1, first.players[0].id], [first.id, 2], [first.id, '0'], [first.id, null]]) {
    assert.throws(() => b.recordResult(matchId, winnerId), RangeError);
    assert.throws(() => b.walkover(matchId, winnerId), RangeError);
    assert.deepEqual(b.nextMatch(), first);
  }
  b.recordResult(first.id, first.players[1].id);
  assert.throws(() => b.walkover(first.id, first.players[0].id), RangeError);
  const second = b.nextMatch(); b.walkover(second.id, second.players[1].id);
  const final = b.nextMatch();
  assert.deepEqual(final.players.map(p => p.id), [1, 3]);
  b.recordResult(final.id, 3);
  assert.deepEqual(b.champion(), { id: 3, name: 'ABC' });
});

test('input and returned data cannot mutate the bracket', () => {
  const input = names.slice(0, 4), b = createBracket(input, noShuffle);
  input[0] = 'BAD';
  const first = b.nextMatch();
  first.players[0].name = 'BAD'; first.players[1].id = 99; first.players.pop(); first.id = 99;
  const m = b.nextMatch();
  assert.deepEqual(m.players, [{ id: 0, name: 'AAA' }, { id: 1, name: 'BBB' }]);
  const result = b.recordResult(m.id, 0);
  result.players[0].name = 'BAD'; result.winner.id = 99;
  const second = b.nextMatch(); b.recordResult(second.id, 2);
  const final = b.nextMatch();
  assert.deepEqual(final.players, [{ id: 0, name: 'AAA' }, { id: 2, name: 'CCC' }]);
  b.recordResult(final.id, 0);
  b.champion().name = 'BAD';
  assert.deepEqual(b.champion(), { id: 0, name: 'AAA' });
});

test('draw snapshots show advancement without exposing the bracket state', () => {
  const b = createBracket(names.slice(0, 4), noShuffle), first = b.nextMatch();
  assert.deepEqual(b.rounds().map(r => r.length), [2, 1]);
  assert.deepEqual(b.rounds()[1][0].players, [null, null]);
  b.walkover(first.id, first.players[1].id);
  const view = b.rounds();
  assert.deepEqual(view[0][0].winner, first.players[1]);
  assert.equal(view[0][0].walkover, true);
  assert.deepEqual(view[1][0].players, [first.players[1], null]);
  view[0][0].winner.id = 99; view[1][0].players[0].name = 'BAD';
  assert.deepEqual(b.rounds()[0][0].winner, first.players[1]);
  assert.deepEqual(b.rounds()[1][0].players[0], first.players[1]);
});