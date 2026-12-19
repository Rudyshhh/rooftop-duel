// The duel itself: two kites, two strings, no drawing and no DOM, so it runs the same
// in the browser and in node tests. Units are design pixels on a 1600 x 900 field.
import { TAU, cl, mix, wrap, rng } from './util.js';

export const W = 1600, H = 900;
export const LOW = H - 200, CEIL = 70, TOP = 430;
export const ANCHOR = [[W * 0.3, H - 96], [W * 0.7, H - 96]];

// Tuning. Checked by test/balance.test.js with robot players.
export const K = {
  atk: 0.5,     // string damage per second at a full-speed saw
  base: 0.12,   // damage that happens just from strings touching
  slack: 1.9,   // a slack (not pulled) string takes this much more damage
  regen: 0.06,  // string repair per second while not touching
  gust: 16,     // seconds into a round when the wind starts pushing kites together
  roundPause: 2.4
};

export function makeKite(side, o = {}) {
  const [ax, ay] = ANCHOR[side];
  return Object.assign({
    side, ax, ay,
    x: side ? W * 0.7 : W * 0.3, y: H * 0.42,
    a: side ? -Math.PI + 1.15 : -1.15, v: 160, w: 0,
    hold: false, hp: 1, cut: 0, spin: side ? -1 : 1,
    heat: 0, saw: 0, think: 0, goal: null, z: 36, tail: []
  }, o);
}

export function fly(k, dt, wind) {
  if (k.cut) { // a cut kite drifts away on the wind, turning over
    k.cut += dt;
    k.x += (wind * 1.6 + 40 * Math.sin(k.cut * 2.2 + k.side * 3)) * dt;
    k.y += (36 + 24 * Math.sin(k.cut * 3)) * dt;
    k.a += (1.5 + Math.sin(k.cut * 2)) * dt * k.spin;
    return;
  }
  if (k.hold) { k.v += (TOP - k.v) * dt * 4.2; k.w *= Math.exp(-dt * 16); }
  else { k.v *= Math.exp(-dt * 2.3); k.w += (k.spin * 3.9 - k.w) * dt * 7; }
  k.a = wrap(k.a + k.w * dt);
  k.x += Math.cos(k.a) * k.v * dt + wind * 0.42 * dt;
  k.y += Math.sin(k.a) * k.v * dt + (k.hold ? 0 : 17) * dt;
  const l = 40, r = W - 40;
  if (k.x < l) { k.x = l; turn(k, dt, 0); }
  if (k.x > r) { k.x = r; turn(k, dt, Math.PI); }
  if (k.y < CEIL) { k.y = CEIL; turn(k, dt, Math.PI / 2); }
  if (k.y > LOW) { k.y = LOW; turn(k, dt, -Math.PI / 2, 9); }
  k.tail.unshift([k.x - Math.cos(k.a) * k.z * 1.05, k.y - Math.sin(k.a) * k.z * 1.05]);
  if (k.tail.length > 15) k.tail.pop();
}
const turn = (k, dt, to, f = 5) => { k.a = wrap(k.a + wrap(to - k.a) * cl(dt * f, 0, 1)); };

// The string as four straight pieces that sag when slack.
export function line(k) {
  const mx = (k.x + k.ax) / 2, my = (k.y + k.ay) / 2 + (k.hold ? 8 : 40);
  return [[k.x, k.y], [mix(k.x, mx, 0.62), mix(k.y, my, 0.62)], [mx, my], [mix(k.ax, mx, 0.55), mix(k.ay, my, 0.6)], [k.ax, k.ay]];
}

// Where two strings cross, and which pieces cross.
export function meet(a, b) {
  const p = line(a), q = line(b);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const [x1, y1] = p[i], [x2, y2] = p[i + 1], [x3, y3] = q[j], [x4, y4] = q[j + 1];
    const d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
    if (Math.abs(d) < 1e-6) continue;
    const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d;
    const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      const ua = norm(x2 - x1, y2 - y1), ub = norm(x4 - x3, y4 - y3);
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, ua, ub };
    }
  }
  return null;
}
const norm = (x, y) => { const n = Math.hypot(x, y) || 1; return [x / n, y / n]; };

// How hard a kite saws across the other string: only while pulled, and only the
// part of its motion that runs across that string, not along it.
export function saw(k, u) {
  if (!k.hold) return 0;
  const vx = Math.cos(k.a) * k.v, vy = Math.sin(k.a) * k.v;
  return cl(Math.abs(vx * u[1] - vy * u[0]) / TOP, 0, 1);
}

export function makeRound(o = {}) {
  return { k: [makeKite(0, o.k0), makeKite(1, o.k1)], t: 0, clock: o.clock || 0, seed: o.seed || 1, cross: null, over: null };
}

// One step of a round. Returns an event when a string is cut.
export function stepRound(r, dt) {
  r.t += dt; r.clock += dt;
  const wind = 30 * Math.sin(r.clock * 0.31) + 15 * Math.sin(r.clock * 0.83 + r.seed);
  const [a, b] = r.k;
  const gust = 1 + Math.max(0, r.t - K.gust) / 8;
  if (!r.over && r.t > K.gust) { // the wind herds the two kites together so a round can't stall
    // each kite is blown over the other player's roof, so the strings have to cross
    const pull = Math.min(90, (r.t - K.gust) * 6);
    for (const k of r.k) {
      const tx = r.k[1 - k.side].ax, ty = H * 0.4, dx = tx - k.x, dy = ty - k.y, n = Math.hypot(dx, dy) || 1;
      if (n > 40) { k.x += dx / n * pull * dt; k.y += dy / n * pull * dt; }
    }
  }
  for (const k of r.k) fly(k, dt, wind);
  a.heat = b.heat = 0;
  r.cross = null;
  if (r.over) return null;
  const p = meet(a, b);
  if (!p) { for (const k of r.k) k.hp = Math.min(1, k.hp + K.regen * dt); a.saw = b.saw = 0; return null; }
  r.cross = p; a.heat = b.heat = 1;
  a.saw = saw(a, p.ub); b.saw = saw(b, p.ua);
  const hurt = (me, them) => K.atk * gust * (K.base + (1 - K.base) * them.saw) * (me.hold ? 1 : K.slack) * dt;
  const da = hurt(a, b), db = hurt(b, a);
  a.hp -= da; b.hp -= db;
  if (a.hp > 0 && b.hp > 0) return null;
  const loser = a.hp <= b.hp ? 0 : 1;
  const k = r.k[loser];
  k.cut = 0.01; k.cutAt = [p.x, p.y]; k.hp = 0;
  r.over = { loser, winner: 1 - loser, t: r.t, x: p.x, y: p.y };
  return r.over;
}

// The computer player. Skill 0..1 sets how quickly and how well it aims.
export function brain(k, dt, foe, R, skill) {
  if (k.cut) { k.hold = false; return; }
  k.think -= dt;
  if (k.think > 0) return;
  k.think = mix(0.2, 0.045, skill);
  const far = !k.goal || Math.hypot(k.goal[0] - k.x, k.goal[1] - k.y) < 70 || R() < 0.05;
  if (far) {
    const wander = !foe || foe.cut || R() > skill * 0.75 + 0.2;
    k.goal = wander
      ? [80 + R() * (W - 160), H * (0.14 + 0.5 * R())]
      : [cl(foe.x + (foe.x > k.x ? 1 : -1) * (130 + 100 * R()), 60, W - 60), cl(mix(foe.y, foe.ay, 0.25 + 0.4 * R()), 110, LOW - 40)];
  }
  const d = Math.abs(wrap(Math.atan2(k.goal[1] - k.y, k.goal[0] - k.x) - k.a)), tol = mix(0.75, 0.34, skill);
  k.hold = k.hold ? d < tol * 1.7 : d < tol;
  if (k.heat && k.hp > 0.2 && R() < skill) k.hold = true; // a good player keeps pulling once strings meet
  if (k.y > LOW - 70 && Math.sin(k.a) > 0.1) k.hold = false;
}

// A whole match between two robot players, for tests and for the attract-mode demo.
export function robotMatch(skillA, skillB, seed, firstTo = 3, dt = 1 / 90) {
  const R = rng(seed), score = [0, 0], rounds = [];
  let clock = 0;
  while (score[0] < firstTo && score[1] < firstTo) {
    const r = makeRound({ seed: seed + rounds.length, clock });
    let ev = null;
    while (!ev && r.t < 240) {
      brain(r.k[0], dt, r.k[1], R, skillA);
      brain(r.k[1], dt, r.k[0], R, skillB);
      ev = stepRound(r, dt);
    }
    clock = r.clock;
    if (!ev) { rounds.push({ t: r.t, winner: -1 }); break; }
    score[ev.winner]++;
    rounds.push({ t: ev.t, winner: ev.winner });
  }
  return { score, rounds, seconds: rounds.reduce((s, x) => s + x.t, 0) + rounds.length * K.roundPause };
}

export { TAU };
