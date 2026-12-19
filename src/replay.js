// A short, anonymous record of one round. Time is in seconds, positions in sim pixels.
import { line } from './sim.js';
import { cl, mix, wrap } from './util.js';

export const RATE = 30, SECONDS = 5, LIMIT = RATE * SECONDS;
const KEY = 'rd_replay', EPS = 1e-8;

const snapshot = r => ({
  t: r.t,
  k: r.k.map(k => ({
    side: k.side, x: k.x, y: k.y, a: k.a, z: k.z, hold: k.hold, hp: k.hp,
    cut: k.cut, cutAt: k.cutAt ? [...k.cutAt] : null,
    tail: k.tail.map(p => [...p]), string: line(k)
  })),
  cross: r.cross ? [r.cross.x, r.cross.y] : null,
  over: r.over ? { loser: r.over.loser, winner: r.over.winner, t: r.over.t, x: r.over.x, y: r.over.y } : null
});

export function blend(a, b, t) {
  t = cl(t, 0, 1);
  if (!t) return a;
  if (t === 1) return b;
  const point = (p, q) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
  const points = (p, q) => p.map((v, i) => q[i] ? point(v, q[i]) : v);
  return {
    ...a, t: mix(a.t, b.t, t),
    k: a.k.map((k, i) => {
      const n = b.k[i], sameCut = !!k.cut === !!n.cut;
      return {
        ...k, x: mix(k.x, n.x, t), y: mix(k.y, n.y, t), a: k.a + wrap(n.a - k.a) * t,
        z: mix(k.z, n.z, t), hp: mix(k.hp, n.hp, t), cut: sameCut ? mix(k.cut, n.cut, t) : k.cut,
        tail: points(k.tail, n.tail), string: sameCut ? points(k.string, n.string) : k.string
      };
    })
  };
}

export function createRecorder() {
  const frames = [];
  let start = null, next = 0, last = -Infinity, cut = false;
  return {
    record(r) {
      if (!Number.isFinite(r.t) || r.t < 0 || r.t < last) throw new RangeError('round time must not go backwards');
      const isCut = !!r.over || r.k.some(k => !!k.cut), event = isCut && !cut;
      if (start === null) { start = r.t; next = start; }
      if (r.t + EPS >= next || event) {
        const frame = snapshot(r);
        if (frames.length && frames[frames.length - 1].t === r.t) frames.pop();
        frames.push(frame);
        while (frames.length > LIMIT || frames[0].t < r.t - SECONDS - EPS) frames.shift();
        if (r.t + EPS >= next) next = start + (Math.floor((r.t - start + EPS) * RATE) + 1) / RATE;
      }
      last = r.t; cut = isCut;
    },
    frames() { return JSON.parse(JSON.stringify(frames)); }
  };
}

// Bigger is more dramatic. Cap long crossings and rounds so they do not dominate.
export function drama(winnerHp, sawSeconds, roundSeconds) {
  if (![winnerHp, sawSeconds, roundSeconds].every(Number.isFinite) || winnerHp < 0 || winnerHp > 1 || sawSeconds < 0 || roundSeconds < 0) throw new RangeError('invalid drama inputs');
  return (1 - winnerHp) * 100 + Math.min(sawSeconds, 10) * 10 + Math.min(roundSeconds, 60);
}

// Copy only the numeric drawing data; never persist arbitrary fields from callers.
const num = n => { if (!Number.isFinite(n)) throw new TypeError('invalid replay'); return n; };
const point = p => { if (!Array.isArray(p) || p.length !== 2) throw new TypeError('invalid replay'); return Array.from(p, num); };
const points = (p, max, exact = false) => {
  if (!Array.isArray(p) || (exact ? p.length !== max : p.length > max)) throw new TypeError('invalid replay');
  return Array.from(p, point);
};
const kite = (k, side) => {
  if (!k || k.side !== side || typeof k.hold !== 'boolean') throw new TypeError('invalid replay');
  return {
    side, x: num(k.x), y: num(k.y), a: num(k.a), z: num(k.z), hold: k.hold, hp: num(k.hp),
    cut: num(k.cut), cutAt: k.cutAt === null ? null : point(k.cutAt),
    tail: points(k.tail, 15), string: points(k.string, 5, true)
  };
};
const copyFrames = frames => {
  if (!Array.isArray(frames) || !frames.length || frames.length > LIMIT) throw new TypeError('invalid replay');
  const copy = Array.from(frames, f => {
    if (!f || !Array.isArray(f.k) || f.k.length !== 2) throw new TypeError('invalid replay');
    let over = null;
    if (f.over !== null) {
      const o = f.over;
      if (!o || ![0, 1].includes(o.winner) || o.loser !== 1 - o.winner) throw new TypeError('invalid replay');
      over = { loser: o.loser, winner: o.winner, t: num(o.t), x: num(o.x), y: num(o.y) };
    }
    return { t: num(f.t), k: Array.from(f.k, kite), cross: f.cross === null ? null : point(f.cross), over };
  });
  if (copy[0].t < 0 || copy[copy.length - 1].t - copy[0].t > SECONDS + EPS || copy.some((f, i) => i && f.t <= copy[i - 1].t)) throw new TypeError('invalid replay');
  return copy;
};
const localDay = now => {
  const d = new Date(now);
  if (!Number.isFinite(d.getTime())) throw new RangeError('invalid date');
  return d.toDateString();
};
const read = (store, day) => {
  const raw = store.getItem(KEY);
  if (raw === null) return null;
  try {
    const best = JSON.parse(raw);
    if (!best || best.day !== day || !Number.isFinite(best.at) || localDay(best.at) !== day || !Number.isFinite(best.score) || best.score < 0) return null;
    return { at: best.at, score: best.score, frames: copyFrames(best.frames) };
  } catch { return null; }
};

export function loadBest(store = globalThis.localStorage, now = Date.now()) {
  try { return read(store, localDay(now)); } catch { return null; }
}

export function saveBest(frames, score, store = globalThis.localStorage, now = Date.now()) {
  try {
    if (!Number.isFinite(score) || score < 0) return false;
    const day = localDay(now), clean = copyFrames(frames), best = read(store, day);
    if (best && best.score >= score) return false;
    store.setItem(KEY, JSON.stringify({ day, at: now, score, frames: clean }));
    return true;
  } catch { return false; }
}

export function clearBest(store = globalThis.localStorage) {
  try { store.setItem(KEY, 'null'); } catch { /* full or private mode: play on */ }
}