import test from 'node:test';
import assert from 'node:assert/strict';
import { csv } from '../src/board.js';
import { makeRound } from '../src/sim.js';
import { createRecorder, saveBest } from '../src/replay.js';

let boothId = 0;
async function booth(motion = null, flashes = null, capture = false) {
  const handlers = {}, text = [], labels = [], transforms = [], translations = [];
  const gradient = { addColorStop() {} };
  const g = new Proxy({}, { get: (o, k) => o[k] || (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => gradient : k === 'fillText' ? (t, x, y) => { text.push(t); if (capture) labels.push({ t, x, y, font: o.font, color: o.fillStyle }); } : k === 'setTransform' ? (...args) => { if (capture) transforms.push(args); } : k === 'translate' ? (...args) => { if (capture) translations.push(args); } : k === 'fillRect' ? () => { if (flashes && String(o.fillStyle).startsWith('rgba(255,250,220,')) flashes.push(o.fillStyle); } : () => {}) });
  const canvas = { getContext: () => g, addEventListener() {} };
  const store = new Map();
  Object.assign(globalThis, {
    window: motion ? { matchMedia: query => { assert.equal(query, '(prefers-reduced-motion: reduce)'); return motion; } } : {}, location: { search: '?test&seed=123' }, innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    document: { hidden: false, getElementById: () => canvas, createElement: () => canvas, fonts: { load: () => Promise.resolve() } },
    addEventListener: (name, fn) => (handlers[name] ||= []).push(fn)
  });
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
  await import('../src/main.js?booth=' + boothId++);
  await new Promise(resolve => setImmediate(resolve));
  const { st, db, io, run } = window.__rd;
  const key = (code, extra = {}) => handlers.keydown.forEach(fn => fn({ code, preventDefault() {}, ...extra }));
  const press = (s, seconds = 0.1) => { io.keys[s].add(s ? 'KeyL' : 'KeyA'); run(seconds); };
  const release = s => { io.keys[s].clear(); run(0.1); };
  const join = s => {
    press(s); assert.equal(st.mode, 'entry');
    assert.ok(text.includes('PLAYER #' + (st.tourney.names.length + 1) + '  ·  ' + (s ? 'BLUE' : 'RED') + ': PICK THREE LETTERS'));
    release(s);
    for (let i = 0; i < 3; i++) { press(s, 0.6); release(s); }
  };
  return { st, db, run, key, press, release, join, text, labels, transforms, translations };
}

test('a bracket can be joined, played, won by walkover and finished at the booth', async () => {
  const { st, db, run, key, press, release, join, text } = await booth();
  key('KeyO', { ctrlKey: true, shiftKey: true });
  key('Digit7'); assert.equal(db.set.bracket, 4);
  key('Digit7'); assert.equal(db.set.bracket, 8);
  key('Digit7'); assert.equal(db.set.bracket, 0);
  key('Digit7'); key('Escape');
  db.set.firstTo = 2;
  st.champ = { side: 0, streak: 7 };
  run(0.1); assert.ok(text.includes('4 PLACES LEFT'));
  text.length = 0; st.mode = 'between'; st.pause = 1; run(0.1);
  assert.ok(text.includes('BRACKET STARTING')); st.mode = 'attract';
  join(0);
  key('KeyO', { ctrlKey: true, shiftKey: true }); key('Digit7'); key('Escape');
  assert.equal(db.set.bracket, 8);
  st.r.over = { winner: 0, loser: 1 };
  join(1); assert.equal(st.r.over, null);
  join(0); join(1);
  assert.equal(st.mode, 'bracket');
  assert.equal(new Set(st.tourney.draw.rounds()[0].flatMap(m => m.players.map(p => p.id))).size, 4);
  run(5.2); assert.equal(st.mode, 'bracketReady');
  run(20.2); assert.equal(st.mode, 'bracketReady'); assert.deepEqual(st.tourney.ready, [false, false]);
  press(0); release(0); press(1); release(1);
  assert.equal(st.mode, 'play'); assert.equal(st.kind, 'bracket');
  for (let i = 0; i < 240 && st.mode !== 'bracketResult'; i++) run(1);
  assert.equal(st.mode, 'bracketResult');
  assert.equal(db.log.length, 1); assert.equal(db.log[0].mode, 'bracket');
  for (let i = 0; i < 2; i++) {
    run(8.5); assert.equal(st.mode, 'bracketReady');
    press(0); release(0); run(20.2);
    assert.equal(st.mode, 'bracketResult'); assert.equal(db.log[i + 1].score, 'W/O');
  }
  run(3.2); assert.equal(st.mode, 'bracketChampion');
  assert.ok(st.tourney.draw.champion());
  assert.deepEqual(st.champ, { side: 0, streak: 7 }); assert.deepEqual(db.king, []);
  assert.equal(csv(db.log).trim().split('\n').length, 4);
  run(8.2); assert.equal(st.mode, 'attract'); assert.equal(st.tourney, null);
  key('KeyO', { ctrlKey: true, shiftKey: true }); key('Digit7'); key('Escape');
  press(0); assert.equal(st.mode, 'join'); release(0);
  press(1); assert.equal(st.mode, 'play'); assert.equal(st.kind, 'duel'); release(1);
});

test('bracket name entry times out, drops empty names and finishes kept letters', async () => {
  const { st, db, run, press, release, join, text } = await booth();
  db.set.bracket = 4;
  join(0);
  press(1); release(1);
  press(1); release(1);
  assert.equal(st.entry.ini.name, ''); assert.equal(st.entry.ini.i, 1);
  assert.ok(text.includes('25'));
  run(24); assert.equal(st.mode, 'entry');
  run(1); assert.equal(st.mode, 'attract'); assert.deepEqual(st.tourney.names, ['AAA']);
  press(1); release(1);
  press(1); release(1);
  press(1, 0.6); release(1);
  assert.equal(st.entry.ini.name, 'B');
  run(24.5); assert.equal(st.mode, 'attract'); assert.deepEqual(st.tourney.names, ['AAA', 'BAA']);
  join(0);
  press(1); release(1); press(1, 0.6); release(1); run(24.5);
  assert.equal(st.mode, 'bracket'); assert.deepEqual(st.tourney.names, ['AAA', 'BAA', 'AAA', 'AAA']);
});

test('two empty match waits cancel the bracket, and a new match gets two waits', async () => {
  const { st, db, run, press, release, join, text } = await booth();
  db.set.bracket = 4;
  for (let i = 0; i < 4; i++) join(i % 2);
  run(5.2); assert.equal(st.mode, 'bracketReady');
  assert.ok(text.includes('ONE READY? THEY GO THROUGH.'));
  assert.ok(text.includes('BOTH AWAY FOR 2 WAITS? BRACKET ENDS.'));
  run(20.2); assert.equal(st.mode, 'bracketReady');
  press(0); release(0); run(20.2); assert.equal(st.mode, 'bracketResult');
  run(8.2); assert.equal(st.mode, 'bracketReady');
  run(20.2); assert.equal(st.mode, 'bracketReady');
  run(20.2); assert.equal(st.mode, 'attract'); assert.equal(st.tourney, null);
  assert.equal(db.log.length, 1);
});

test('an unfinished bracket expires after three minutes without a button', async () => {
  const { st, db, run, press, release, join } = await booth();
  db.set.bracket = 4;
  join(0);
  run(100); assert.deepEqual(st.tourney.names, ['AAA']);
  join(1);
  run(100); assert.deepEqual(st.tourney.names, ['AAA', 'AAA']);
  run(79); assert.deepEqual(st.tourney.names, ['AAA', 'AAA']);
  run(1.2); assert.equal(st.tourney, null); assert.equal(st.mode, 'attract');
  press(0); assert.equal(st.mode, 'entry'); assert.deepEqual(st.tourney.names, []); release(0);
});

test('operator can cancel a bracket by turning it off or clearing records', async () => {
  const { st, db, run, key, press, release, join } = await booth();
  const panel = () => key('KeyO', { ctrlKey: true, shiftKey: true });
  db.set.bracket = 4;
  join(0); press(1); release(1);
  panel(); key('Digit7'); assert.equal(st.mode, 'entry');
  key('Digit7'); assert.equal(db.set.bracket, 0); assert.equal(st.mode, 'attract'); assert.equal(st.tourney, null);
  key('Escape'); press(0); assert.equal(st.mode, 'join'); release(0);
  press(1); assert.equal(st.mode, 'play'); release(1);
  db.set.bracket = 4; st.mode = 'attract';
  for (let i = 0; i < 4; i++) join(i % 2);
  run(5.2); press(0); release(0); press(1); release(1);
  assert.equal(st.mode, 'play'); assert.equal(st.kind, 'bracket');
  panel(); key('Digit6'); assert.equal(st.mode, 'play');
  key('Digit6'); assert.equal(st.mode, 'attract'); assert.equal(st.tourney, null);
  assert.equal(db.set.bracket, 4); key('Escape');
  press(0); assert.equal(st.mode, 'entry'); assert.deepEqual(st.tourney.names, []); release(0);
  const normal = await booth();
  normal.press(0); normal.release(0); normal.press(1); normal.release(1);
  normal.key('KeyO', { ctrlKey: true, shiftKey: true }); normal.key('Digit6'); normal.key('Digit6');
  assert.equal(normal.st.mode, 'play'); assert.equal(normal.st.kind, 'duel');
});

test('operator can toggle and save high contrast', async () => {
  const { db, run, key, text } = await booth();
  key('Digit8'); assert.equal(db.set.highContrast, false);
  key('KeyO', { ctrlKey: true, shiftKey: true }); run(0.1);
  assert.ok(text.includes('8  High contrast')); assert.ok(text.includes('off'));
  key('Digit8'); assert.equal(db.set.highContrast, true);
  assert.equal(JSON.parse(localStorage.getItem('rd_set')).highContrast, true);
  text.length = 0; run(0.1); assert.ok(text.includes('on'));
  key('Digit8'); assert.equal(db.set.highContrast, false);
});

test('the system reduced-motion setting and high contrast take effect while running', async () => {
  const motion = { matches: false }, flashes = [];
  const { st, run, key } = await booth(motion, flashes);
  const frame = () => { flashes.length = 0; st.flash = 0.8; run(0.02); return flashes.length; };
  assert.ok(frame() > 0);
  motion.matches = true; assert.equal(frame(), 0);
  motion.matches = false; assert.ok(frame() > 0);
  key('KeyO', { ctrlKey: true, shiftKey: true }); key('Digit8'); assert.equal(frame(), 0);
  key('Digit8'); assert.ok(frame() > 0);
});

test('a human cut plays in attract and either button joins at once', async () => {
  const { st, run, press, release, text } = await booth();
  press(0); release(0); press(1); release(1);
  Object.assign(st.r.k[0], { x: 1200, y: 300, hp: 0.000001 });
  Object.assign(st.r.k[1], { x: 400, y: 300 });
  run(0.1); assert.equal(st.mode, 'between');
  const saved = JSON.parse(localStorage.getItem('rd_replay'));
  assert.ok(saved.at > 0); assert.ok(saved.frames.at(-1).over);
  st.kind = 'demo'; st.human = [false, false]; st.mode = 'attract'; st.showIn = 0.01;
  text.length = 0; run(0.1);
  assert.equal(st.mode, 'replay'); assert.ok(text.includes('CUT OF THE DAY'));
  assert.ok(text.includes(new Date(saved.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })));
  press(1); assert.equal(st.mode, 'join'); assert.deepEqual(st.joined, [false, true]);
});

test('playback draws kite positions between recorded samples', async () => {
  const { st, run, translations } = await booth(null, null, true);
  const r = makeRound(), rec = createRecorder();
  r.k[0].x = 100; rec.record(r);
  r.t = 1; r.k[0].x = 300; rec.record(r);
  assert.equal(saveBest(rec.frames(), 1), true);
  st.showIn = 0.01; run(0.1); assert.equal(st.mode, 'replay');
  st.clipT = 0.5; translations.length = 0; run(0.02);
  assert.ok(translations.some(([x, y]) => Math.abs(x - (100 + 200 * st.clipT)) < 1e-8 && y === r.k[0].y));
});

test('replay labels sit at the bottom and the cut holds in the winner colour for 1.5 seconds', async () => {
  const flashes = [], motion = { matches: true };
  const { st, db, run, labels, transforms } = await booth(motion, flashes, true);
  const r = makeRound(), rec = createRecorder(); rec.record(r);
  r.t = 0.1; r.k[1].cut = 0.01; r.k[1].cutAt = [800, 300];
  r.over = { winner: 0, loser: 1, t: r.t, x: 800, y: 300 }; rec.record(r);
  assert.equal(saveBest(rec.frames(), 1), true);
  db.set.highContrast = true; st.showIn = 0.01; run(0.1);
  const title = labels.find(l => l.t === 'CUT OF THE DAY');
  const time = labels.find(l => l.t === new Date(st.clip.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  assert.equal(title.x, 800); assert.ok(title.y > 650); assert.ok(parseInt(title.font.split(' ')[1]) >= 60);
  assert.equal(time.x, 800); assert.ok(time.y > title.y); assert.ok(parseInt(time.font.split(' ')[1]) >= 40);
  labels.length = 0; flashes.length = 0; transforms.length = 0; st.shake = 14; st.flash = 0.8;
  run(0.3); assert.equal(st.mode, 'replay');
  assert.ok(labels.some(l => l.t === 'RED CUTS BLUE' && l.color === '#ff6a55' && parseInt(l.font.split(' ')[1]) >= 60));
  assert.equal(flashes.length, 0);
  assert.ok(transforms.every(a => a[4] === 0 && a[5] === 0));
  run(1.2); assert.equal(st.mode, 'replay');
  run(0.4); assert.equal(st.mode, 'attract');
});

test('replay suppresses flash and shake with either accessibility setting', async () => {
  for (const [contrast, reduced] of [[true, false], [false, true]]) {
    const flashes = [], { st, db, run, transforms } = await booth({ matches: reduced }, flashes, true);
    const r = makeRound(), rec = createRecorder(); rec.record(r);
    r.t = 0.1; r.k[0].cut = 0.01; r.k[0].cutAt = [800, 300];
    r.over = { winner: 1, loser: 0, t: r.t, x: 800, y: 300 }; rec.record(r);
    assert.equal(saveBest(rec.frames(), 1), true);
    db.set.highContrast = contrast; st.showIn = 0.01; run(0.1);
    st.flash = 0.8; st.shake = 14; flashes.length = 0; transforms.length = 0;
    run(0.3); assert.equal(st.mode, 'replay'); assert.equal(flashes.length, 0);
    assert.ok(transforms.every(a => a[4] === 0 && a[5] === 0));
  }
});

test('the bracket champion has a paper crown above the name', async () => {
  const { st, run, labels, translations } = await booth(null, null, true);
  st.tourney = { draw: { champion: () => ({ name: 'ACE', id: 0 }) } };
  st.mode = 'bracketChampion'; st.won = 0; st.pause = 8;
  labels.length = 0; translations.length = 0; run(0.02);
  const name = labels.find(l => l.t === 'ACE #1');
  assert.ok(name); assert.ok(translations.some(([x, y]) => x === name.x && y === 315 && y < name.y));
});

test('replay ends, bracket joining works, and clearing removes the cut', async () => {
  const { st, db, run, key, press, release } = await booth();
  press(0); release(0); press(1); release(1);
  Object.assign(st.r.k[0], { x: 1200, y: 300, hp: 0.000001 });
  Object.assign(st.r.k[1], { x: 400, y: 300 });
  run(0.1); assert.ok(JSON.parse(localStorage.getItem('rd_replay')));
  st.kind = 'demo'; st.human = [false, false]; st.mode = 'attract'; st.showIn = 0.01;
  run(0.1); assert.equal(st.mode, 'replay');
  run(2); assert.equal(st.mode, 'attract');
  db.set.bracket = 4; st.showIn = 0.01; run(0.1); assert.equal(st.mode, 'replay');
  press(0); assert.equal(st.mode, 'entry'); release(0);
  key('KeyO', { ctrlKey: true, shiftKey: true }); key('Digit6'); key('Digit6');
  assert.equal(JSON.parse(localStorage.getItem('rd_replay')), null);
  key('Escape'); st.showIn = 0.01; run(0.1); assert.equal(st.mode, 'attract');
});

test('a replay runs at 40 percent speed, pauses the demo, and clears while visible', async () => {
  const { st, run, key } = await booth();
  const r = makeRound(), rec = createRecorder();
  for (let i = 0; i <= 90; i++) { r.t = i / 30; r.k[0].x = i; rec.record(r); }
  assert.equal(saveBest(rec.frames(), 1), true);
  run(20); assert.notEqual(st.mode, 'replay');
  for (let i = 0; i < 30 && st.mode !== 'replay'; i++) run(1);
  assert.equal(st.mode, 'replay');
  const t = st.clipT, roundT = st.r.t;
  run(1); assert.ok(Math.abs(st.clipT - t - 0.4) < 0.01); assert.equal(st.r.t, roundT);
  run(6); assert.equal(st.mode, 'replay');
  key('KeyO', { ctrlKey: true, shiftKey: true }); key('Digit6'); key('Digit6');
  assert.equal(st.mode, 'attract'); assert.equal(st.clip, null);
  assert.equal(JSON.parse(localStorage.getItem('rd_replay')), null);
});

test('solo and demo cuts do not enter the daily replay', async () => {
  const { st, run, press, release } = await booth();
  assert.equal(st.recording, null);
  Object.assign(st.r.k[0], { x: 1200, y: 300, hp: 0.000001 });
  Object.assign(st.r.k[1], { x: 400, y: 300 });
  run(0.1); assert.equal(st.mode, 'between');
  assert.equal(localStorage.getItem('rd_replay'), null);
  press(0); release(0); run(6.1);
  assert.equal(st.kind, 'solo'); assert.equal(st.recording, null);
  Object.assign(st.r.k[0], { x: 1200, y: 300, hp: 0.000001 });
  Object.assign(st.r.k[1], { x: 400, y: 300 });
  run(0.1); assert.equal(st.mode, 'between');
  assert.equal(localStorage.getItem('rd_replay'), null);
});

test('a replay stops if the local day changes while it is showing', async () => {
  const { st, run } = await booth();
  const r = makeRound(), rec = createRecorder();
  rec.record(r); r.t = 1; rec.record(r);
  assert.equal(saveBest(rec.frames(), 1), true);
  st.showIn = 0.01; run(0.1); assert.equal(st.mode, 'replay');
  st.clip.at -= 2 * 24 * 60 * 60 * 1000;
  run(0.1); assert.equal(st.mode, 'attract'); assert.equal(st.clip, null);
});