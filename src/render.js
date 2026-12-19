// Drawing. Everything is painted with canvas paths: no images, so the booth build is one file.
import { TAU, cl, mix, rng } from './util.js';
import { W, H, line } from './sim.js';

export const SIDE = [
  { kite: ['#e8342f', '#ffd23f'], ui: '#ff6a55', name: 'RED', key: 'A', pattern: 'stripes' },
  { kite: ['#2b5fd9', '#ff9f1c'], ui: '#6aa2ff', name: 'BLUE', key: 'L', pattern: 'dots' }
];
const CROWD = [['#1e8f6e', '#fff3d6'], ['#f46aa0', '#5b2a86'], ['#ffb100', '#c2255c'], ['#14b8c4', '#fff3d6'], ['#7a3ff2', '#ffd23f']];
const F = 'B,system-ui,sans-serif', INK = '#3a1047';

export function makeView(C) {
  const g = C.getContext('2d', { alpha: false });
  const v = { g, S: 1, VW: W, VH: H, OX: 0, OY: 0, bg: null, fx: [], msg: [], clock: 0, contrast: false, reduceMotion: false };

  v.size = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    C.width = innerWidth * d; C.height = innerHeight * d;
    v.S = Math.min(C.width / W, C.height / H);
    v.VW = C.width / v.S; v.VH = C.height / v.S;
    v.OX = (v.VW - W) / 2; v.OY = (v.VH - H) / 2;
    v.bg = paint(v);
  };
  // Screen pixel (CSS) to field coordinates.
  v.width = () => innerWidth;

  v.say = (t, x, y, z, c, l = 1.2) => v.msg.push({ t, x: cl(x, 160, W - 160), y, z, c, l, m: l });
  v.bits = (x, y, n, cols, sp = 280) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, q = sp * (0.25 + Math.random());
      v.fx.push({ x, y, u: Math.cos(a) * q, w: Math.sin(a) * q - 60, l: 0.5 + Math.random() * 0.7, c: cols[i % cols.length], z: 2 + Math.random() * 6, r: Math.random() * 6 });
    }
  };
  v.spark = (p, hot) => v.fx.push({ x: p.x, y: p.y, u: (Math.random() - 0.5) * 220, w: -Math.random() * 200, l: 0.28, c: hot ? '#fff6b0' : '#ff5140', z: 2.8, r: 0 });

  v.age = dt => {
    v.clock += dt;
    for (const p of v.fx) { p.l -= dt; p.x += p.u * dt; p.y += p.w * dt; p.w += 330 * dt; p.u *= 0.985; }
    v.fx = v.fx.filter(p => p.l > 0);
    for (const m of v.msg) m.l -= dt;
    v.msg = v.msg.filter(m => m.l > 0);
  };

  // Start a frame: background, then a field transform with optional shake and zoom.
  v.begin = (shake = 0, zoom = 1, fz = null) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(v.bg, 0, 0);
    shake *= v.reduceMotion ? 0 : v.contrast ? 0.25 : 1;
    const S = v.S * zoom, cx = ((fz ? fz.x : W / 2) + v.OX) * v.S, cy = ((fz ? fz.y : H / 2) + v.OY) * v.S;
    const qx = shake * (Math.random() - 0.5) * v.S, qy = shake * (Math.random() - 0.5) * v.S;
    g.setTransform(S, 0, 0, S, cx - (cx - v.OX * v.S) * zoom + qx, cy - (cy - v.OY * v.S) * zoom + qy);
  };
  v.flat = () => g.setTransform(v.S, 0, 0, v.S, v.OX * v.S, v.OY * v.S);

  v.crown = (x, y, size = 1) => {
    g.save(); g.translate(x, y); g.scale(size, size);
    g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(-12, 0); g.lineTo(-12, -14); g.lineTo(-6, -6); g.lineTo(0, -17); g.lineTo(6, -6); g.lineTo(12, -14); g.lineTo(12, 0); g.fill();
    g.restore();
  };

  v.flyer = (side, pull, champ, clock = v.clock) => {
    const x = side ? W * 0.7 : W * 0.3, y = H - 70;
    g.save(); g.translate(x, y); g.scale(side ? -1 : 1, 1);
    if (pull) g.rotate(-0.05 + 0.02 * Math.sin(clock * 30));
    g.fillStyle = g.strokeStyle = '#1d0d2b'; g.lineCap = 'round';
    g.beginPath(); g.arc(0, -64, 12, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(-14, -50); g.lineTo(14, -50); g.lineTo(11, 0); g.lineTo(-11, 0); g.fill();
    g.lineWidth = 8; g.beginPath();
    g.moveTo(-12, -45); g.lineTo(-22, -25); g.lineTo(-3, pull ? -16 : -27);
    g.moveTo(12, -45); g.lineTo(23, -27); g.lineTo(4, pull ? -38 : -29); g.stroke();
    g.fillStyle = SIDE[side].kite[0]; g.fillRect(-16, -30, 8, 21); g.fillStyle = SIDE[side].kite[1]; g.fillRect(-19, -32, 14, 4); g.fillRect(-19, -9, 14, 4);
    if (champ) v.crown(0, -76);
    g.restore();
  };

  v.string = k => {
    if (k.cut) {
      const q = k.cutAt;
      if (q && k.cut < 1.6) {
        const end = k.x - 34 + 20 * Math.sin(k.cut * 9), p = [];
        for (let i = 0; i <= 8; i++) { const t = i / 8; p.push([(1 - t) ** 2 * k.x + 2 * (1 - t) * t * (k.x - 20) + t * t * end, k.y + 120 * t * (1 - t) + 130 * t * t]); }
        const curve = () => { g.beginPath(); g.moveTo(...p[0]); for (const pt of p.slice(1)) g.lineTo(...pt); g.stroke(); };
        g.globalAlpha = 1 - k.cut / 1.6; g.strokeStyle = v.contrast ? '#1d0d2b' : 'rgba(40,10,50,.65)'; g.lineWidth = v.contrast ? 13 : 8; curve();
        g.strokeStyle = '#fffbe2'; g.lineWidth = v.contrast ? 8 : 5; curve(); threadMarks(g, p, SIDE[k.side].pattern); g.globalAlpha = 1;
      }
      return;
    }
    const p = k.string || line(k), h = cl(k.hp, 0, 1), w = v.contrast ? 8 : 5;
    const curve = (dx, dy) => { g.beginPath(); g.moveTo(p[0][0] + dx, p[0][1] + dy); for (let i = 1; i < 5; i++) g.lineTo(p[i][0] + dx, p[i][1] + dy); g.stroke(); };
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = v.contrast ? '#1d0d2b' : 'rgba(40,10,50,.65)'; g.lineWidth = w + (v.contrast ? 5 : 3); curve(0, 2);
    const j = k.heat ? 2.5 * Math.sin(v.clock * 90) : 0;
    g.strokeStyle = h > 0.6 ? '#fffbe2' : h > 0.3 ? '#ffc23d' : '#ff3b30';
    g.lineWidth = w + (k.heat ? 1.2 : 0); curve(j, j);
    threadMarks(g, p.map(([x, y]) => [x + j, y + j]), SIDE[k.side].pattern);
  };

  v.kite = (k, arrow, clock = v.clock) => {
    const [c, d] = SIDE[k.side].kite, z = k.z, t = k.tail;
    if (t.length > 4 && !k.cut) {
      g.lineCap = 'round';
      for (let i = 1; i < t.length; i++) {
        g.globalAlpha = 0.9 * (1 - i / t.length); g.strokeStyle = i % 4 < 2 ? c : d; g.lineWidth = 5 * (1 - i / t.length) + 1;
        g.beginPath(); g.moveTo(...t[i - 1]); g.lineTo(t[i][0] + 3 * Math.sin(clock * 9 + i), t[i][1]); g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.save(); g.translate(k.x, k.y); g.rotate(k.a + Math.PI / 2);
    if (k.cut) g.scale(Math.cos(k.cut * 2.4) * 0.35 + 0.75, 1);
    const b = k.hold ? 0.9 : 1; g.scale(z / 30, z / 30);
    g.fillStyle = 'rgba(40,10,50,.22)'; shape(g, 6, 9, b); g.fill();
    shape(g, 0, 0, b); g.fillStyle = c; g.fill();
    g.save(); g.clip(); pattern(g, SIDE[k.side].pattern, 45);
    const l = g.createLinearGradient(-30, -20, 30, 24);
    l.addColorStop(0, 'rgba(255,255,255,.34)'); l.addColorStop(0.5, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(60,0,60,.28)');
    g.fillStyle = l; g.fillRect(-40, -40, 80, 80); g.restore();
    shape(g, 0, 0, b); g.strokeStyle = INK; g.lineWidth = v.contrast ? 4 : 2; g.stroke();
    g.strokeStyle = v.contrast ? INK : 'rgba(60,20,20,.65)'; g.lineWidth = v.contrast ? 2.5 : 1.5; g.beginPath(); g.moveTo(0, -36); g.lineTo(0, 35); g.moveTo(-31 * b, -1); g.quadraticCurveTo(0, -20, 31 * b, -1); g.stroke();
    g.fillStyle = d; g.beginPath(); g.moveTo(0, 30); g.lineTo(9, 45); g.lineTo(-9, 45); g.fill();
    g.restore();
    if (arrow && !k.cut) { // where the kite will go if pulled now
      g.save(); g.translate(k.x, k.y); g.rotate(k.a); g.globalAlpha = k.hold ? 0.35 : 0.9; g.fillStyle = SIDE[k.side].ui;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(56 + i * 16, 0, 4 - i * 0.6, 0, TAU); g.fill(); }
      g.beginPath(); g.moveTo(130, 0); g.lineTo(115, -9); g.lineTo(115, 9); g.fill(); g.restore();
    }
  };

  v.effects = () => {
    for (const p of v.fx) { g.globalAlpha = cl(p.l * 2.4, 0, 1); g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.r + p.l * 7); g.fillRect(-p.z / 2, -p.z / 2, p.z, p.z * 1.5); g.restore(); }
    g.globalAlpha = 1;
    for (const m of v.msg) {
      const a = 1 - m.l / m.m, s = a < 0.12 ? mix(0.4, 1.15, a / 0.12) : a < 0.2 ? mix(1.15, 1, (a - 0.12) / 0.08) : 1;
      g.globalAlpha = cl(m.l * 3, 0, 1); g.save(); g.translate(m.x, m.y - a * 26); g.rotate(-0.04); g.scale(s, s);
      v.txt(m.t, 0, 0, Math.min(m.z, (W - 80) / (m.t.length * 0.56)), m.c); g.restore();
    }
    g.globalAlpha = 1;
  };

  v.txt = (t, x, y, z, c, al = 'center', o = 1) => {
    g.font = `800 ${z}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (v.contrast && c !== INK && c !== '#b22935') {
      const w = (g.measureText(t)?.width || t.length * z * 0.6) + z * 0.4, left = al === 'left' ? x - z * 0.2 : al === 'right' ? x - w + z * 0.2 : x - w / 2;
      g.fillStyle = 'rgba(20,6,30,.94)'; g.fillRect(left, y - z * 0.62, w, z * 1.24);
    }
    if (o) { g.strokeStyle = INK; g.lineWidth = z * (v.contrast ? 0.28 : 0.2); g.strokeText(t, x, y); }
    g.fillStyle = c; g.fillText(t, x, y);
  };
  v.rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  v.button = (x, y, side, pulse = 0) => {
    const p = 1 + 0.05 * Math.sin(v.clock * 5 + pulse);
    g.save(); g.translate(x, y); g.scale(p, p);
    v.rr(-44, -40, 88, 86, 44, INK); v.rr(-40, -42, 80, 78, 40, SIDE[side].kite[0]);
    g.save(); g.beginPath(); g.roundRect(-40, -42, 80, 78, 40); g.clip(); pattern(g, SIDE[side].pattern, 50); g.restore();
    v.txt(SIDE[side].key, 0, -3, 44, '#fff'); g.restore();
  };
  v.pips = (x, y, n, of, side, dir) => {
    for (let i = 0; i < of; i++) {
      g.save(); g.translate(x + dir * i * 40, y); g.scale(0.5, 0.5); g.globalAlpha = i < n ? 1 : 0.45;
      shape(g, 0, 0, 1); g.fillStyle = SIDE[side].kite[0]; g.fill(); g.save(); g.clip(); pattern(g, SIDE[side].pattern, 45); g.restore();
      shape(g, 0, 0, 1); g.strokeStyle = INK; g.lineWidth = v.contrast ? 9 : 6; g.stroke(); g.restore();
    }
  };
  v.bar = (x, y, w, h, col) => {
    v.rr(x - w / 2 - 3, y - 3, w + 6, 20, 10, 'rgba(30,8,40,.55)');
    if (h > 0.03) v.rr(x - w / 2, y, w * cl(h, 0, 1), 14, 7, h > 0.6 ? col : h > 0.3 ? '#ffc23d' : '#ff3b30');
  };
  v.bracket = (rounds, current) => {
    v.txt('THE DRAW', W / 2, 100, 72, '#ffe45e');
    const gap = 430, x0 = (W - (rounds.length - 1) * gap) / 2;
    rounds.forEach((round, r) => round.forEach((m, i) => {
      const x = x0 + r * gap, y = 200 + (i + 0.5) * 560 / round.length;
      if (r) {
        const px = x - gap, dy = 560 / rounds[r - 1].length / 2;
        g.strokeStyle = '#ffe9c2'; g.lineWidth = 5; g.beginPath();
        g.moveTo(px + 145, y - dy); g.lineTo(x - 180, y - dy); g.lineTo(x - 180, y + dy); g.lineTo(px + 145, y + dy); g.moveTo(x - 180, y); g.lineTo(x - 145, y); g.stroke();
      }
      v.rr(x - 145, y - 53, 290, 106, 15, m.id === current ? '#ffe45e' : '#fff3d6');
      m.players.forEach((p, s) => {
        const yy = y - 26 + s * 52;
        g.save(); g.translate(x - 112, yy); g.scale(0.36, 0.36);
        shape(g, 0, 0, 1); g.fillStyle = SIDE[s].kite[0]; g.fill(); g.save(); g.clip(); pattern(g, SIDE[s].pattern, 45); g.restore(); shape(g, 0, 0, 1); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.restore();
        v.txt(p ? p.name + ' #' + (p.id + 1) : '---', x + 12, yy, 36, p && m.winner && p.id === m.winner.id ? '#b22935' : INK, 'center', 0);
      });
    }));
    v.txt('NEXT MATCH SOON', W / 2, 835, 34, '#fff');
  };
  v.shade = a => { g.fillStyle = `rgba(42,16,64,${a})`; g.fillRect(-v.OX, -v.OY, v.VW, v.VH); };
  v.flash = a => { if (a > 0 && !v.contrast && !v.reduceMotion) { g.fillStyle = `rgba(255,250,220,${a})`; g.fillRect(-v.OX, -v.OY, v.VW, v.VH); } };
  return v;
}

function pattern(g, kind, size) {
  g.fillStyle = g.strokeStyle = '#fff8d8';
  if (kind === 'stripes') {
    g.lineWidth = 8; g.beginPath();
    for (let x = -size * 2; x <= size * 2; x += 22) { g.moveTo(x - size, -size); g.lineTo(x + size, size); }
    g.stroke();
  } else {
    for (let y = -size; y <= size; y += 22) for (let x = -size; x <= size; x += 22) { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
  }
}

function threadMarks(g, points, kind) {
  g.fillStyle = g.strokeStyle = INK; g.lineWidth = 3; g.lineCap = 'round';
  let next = 8;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1], dx = points[i][0] - x, dy = points[i][1] - y, len = Math.hypot(dx, dy);
    for (; next < len; next += 20) {
      const px = x + dx * next / len, py = y + dy * next / len;
      g.beginPath();
      if (kind === 'stripes') { g.moveTo(px - dy / len * 5, py + dx / len * 5); g.lineTo(px + dy / len * 5, py - dx / len * 5); g.stroke(); }
      else { g.arc(px, py, 3, 0, TAU); g.fill(); }
    }
    next -= len;
  }
}

function shape(g, x, y, b) {
  g.beginPath(); g.moveTo(x, y - 37);
  g.quadraticCurveTo(x + 14 * b, y - 16, x + 32 * b, y - 1); g.quadraticCurveTo(x + 14 * b, y + 17, x, y + 36);
  g.quadraticCurveTo(x - 14 * b, y + 17, x - 32 * b, y - 1); g.quadraticCurveTo(x - 14 * b, y - 16, x, y - 37); g.closePath();
}

// The sky and the city, painted once per resize.
function paint(v) {
  const b = document.createElement('canvas'); b.width = Math.ceil(v.VW * v.S); b.height = Math.ceil(v.VH * v.S);
  const x = b.getContext('2d'), r = rng(7), VW = v.VW, VH = v.VH, base = v.OY + H; // base: bottom of the field
  x.scale(v.S, v.S);
  const s = x.createLinearGradient(0, 0, 0, VH);
  [[0, '#3a1c63'], [0.22, '#7b2d7a'], [0.45, '#d9486b'], [0.66, '#ff8a4c'], [0.84, '#ffc968'], [1, '#ffe3a0']].forEach(k => s.addColorStop(...k));
  x.fillStyle = s; x.fillRect(0, 0, VW, VH);
  const sx = VW * 0.5, sy = base - H * 0.3, sg = x.createRadialGradient(sx, sy, 10, sx, sy, 420);
  sg.addColorStop(0, 'rgba(255,250,214,1)'); sg.addColorStop(0.12, 'rgba(255,240,180,.95)'); sg.addColorStop(0.16, 'rgba(255,214,120,.5)'); sg.addColorStop(1, 'rgba(255,190,90,0)');
  x.fillStyle = sg; x.fillRect(0, 0, VW, VH);
  for (let i = 0; i < 12; i++) {
    const cy = base - H + H * (0.1 + 0.5 * r()), cx = VW * r(), w = 140 + 220 * r();
    for (let k = 0; k < 16; k++) {
      const a = r() * TAU, q = r();
      x.fillStyle = `rgba(255,${200 + 30 * r() | 0},${170 + 50 * r() | 0},${0.035 + 0.03 * r()})`;
      x.beginPath(); x.ellipse(cx + Math.cos(a) * w * q, cy + Math.sin(a) * 13 * q, w * (0.22 + 0.3 * r()), 8 + 11 * r(), 0, 0, TAU); x.fill();
    }
  }
  for (let i = 0; i < 46; i++) { // far-away kites over other rooftops
    const kx = VW * r(), ky = base - H + H * (0.06 + 0.55 * r()), z = 3 + 6 * r() * r();
    x.save(); x.translate(kx, ky); x.rotate(r() * 1.2 - 0.6); x.globalAlpha = 0.3 + 0.3 * r(); x.fillStyle = CROWD[r() * 5 | 0][0];
    x.beginPath(); x.moveTo(0, -z * 1.2); x.lineTo(z, 0); x.lineTo(0, z * 1.2); x.lineTo(-z, 0); x.fill(); x.restore();
  }
  const row = (lift, hh, col, win, n) => {
    let px = -20;
    while (px < VW + 20) {
      const w = 40 + 74 * r() * n, h = hh * (0.55 + 0.75 * r()), y = base - lift - h;
      x.fillStyle = col; x.fillRect(px, y, w, VH); x.fillRect(px - 2, y - 4, w + 4, 5);
      const k = r();
      if (k < 0.3) { x.fillRect(px + w * 0.3, y - 28, 3, 28); x.fillRect(px + w * 0.3 - 9, y - 26, 21, 2); x.fillRect(px + w * 0.3 - 6, y - 20, 15, 2); }
      else if (k < 0.55) { x.fillRect(px + w * 0.55, y - 16, 18, 14); x.fillRect(px + w * 0.55 + 1, y - 19, 16, 4); }
      else if (k < 0.7) { x.beginPath(); x.arc(px + w * 0.5, y - 3, 11, Math.PI, 0); x.fill(); x.fillRect(px + w * 0.5 - 1, y - 24, 2, 12); }
      if (win) for (let a = px + 8; a < px + w - 10; a += 14) for (let c = y + 12; c < base - lift + 60; c += 20)
        if (r() < 0.42) { x.fillStyle = `rgba(255,${196 + 40 * r() | 0},110,${0.35 + 0.5 * r()})`; x.fillRect(a, c, 6, 9); }
      x.fillStyle = col;
      if (r() < 0.7 && w > 50) for (let p = 0; p < 1 + (r() * 3 | 0); p++) person(x, px + 10 + (w - 20) * r(), y - 4, 9 + 3 * r(), col, r() < 0.5);
      px += w + r() * 5;
    }
  };
  row(150, 70, '#b4506a', 0, 1); row(110, 84, '#74305f', 1, 1); row(76, 80, '#3b1a45', 1, 1.2);
  // the two players' terraces
  x.fillStyle = '#1d0d2b'; x.fillRect(0, base - 70, VW, VH);
  for (let i = 0; i < VW; i += 18) x.fillRect(i, base - 86, 7, 20);
  x.fillRect(0, base - 90, VW, 6);
  for (let i = 0; i < 26; i++) { // festival bunting
    const c = CROWD[i % 5], fx = i * VW / 25, fy = base - 86;
    x.fillStyle = c[i % 2]; x.beginPath(); x.moveTo(fx - 8, fy); x.lineTo(fx + 8, fy); x.lineTo(fx, fy + 14); x.fill();
  }
  return b;
}

function person(x, px, y, z, col, up) {
  x.fillStyle = col; x.beginPath(); x.arc(px, y - z * 1.75, z * 0.36, 0, TAU); x.fill(); x.fillRect(px - z * 0.3, y - z * 1.4, z * 0.6, z * 1.4);
  x.strokeStyle = col; x.lineWidth = z * 0.22; x.lineCap = 'round'; x.beginPath();
  x.moveTo(px, y - z * 1.2); x.lineTo(px + z * 0.7, y - z * (up ? 2.1 : 1)); x.moveTo(px, y - z * 1.2); x.lineTo(px - z * 0.7, y - z * (up ? 1.9 : 0.8)); x.stroke();
}
