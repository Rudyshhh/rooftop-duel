// Rooftop Duel: the booth loop. Attract demo -> join -> duel or solo ladder -> result
// -> winner stays on -> name entry -> back to the demo.
import { cl, rng } from './util.js';
import { W, H, K, makeRound, stepRound, brain } from './sim.js';
import { makeView, SIDE } from './render.js';
import { makeInput } from './input.js';
import * as sfx from './audio.js';
import { open, qualifies, insert, stats, csv, initials, LETTERS, SIZE } from './board.js';
import { createBracket } from './bracket.js';
import { createRecorder, drama, loadBest, saveBest, clearBest, blend } from './replay.js';

const C = document.getElementById('c'), Q = new URLSearchParams(location.search);
const v = makeView(C), io = makeInput(C, () => innerWidth), db = open(), demo = Q.get('demo');
const motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
if (demo) db.save = () => {}; // recording a demo never touches the booth's boards
const DT = 1 / 90, R = rng(+Q.get('seed') || Date.now() % 1e9);
addEventListener('resize', v.size);

const st = {
  mode: 'attract', kind: 'demo', r: null, score: [0, 0], human: [false, false], cpu: [0.75, 0.75],
  pause: 0, t: 0, matchT: 0, roundNo: 0, champ: null, solo: null, entry: null, after: null,
  shake: 0, slow: 0, flash: 0, fz: null, beat: 0, beatT: 0, op: Q.has('op'), wipeArm: 0, taught: [0, 0], boardFlip: 0, sawT: 0, tourney: null,
  recording: null, crossing: 0, showIn: 30, clip: null, clipT: 0
};

function newRound() {
  st.r = makeRound({ seed: R() * 1e6 | 0, clock: st.r ? st.r.clock : 0 });
  st.roundNo++; st.pause = 0; st.gustSaid = false;
  st.recording = !demo && st.human.every(Boolean) ? createRecorder() : null; st.crossing = 0;
  if (st.recording) st.recording.record(st.r);
}

function startMatch(kind, human, cpu) {
  Object.assign(st, { mode: 'play', kind, human, cpu, score: [0, 0], matchT: 0, roundNo: 0, taught: [0, 0] });
  st.r = null; newRound();
  if (kind !== 'demo') { v.say(kind === 'solo' ? 'CUT AS MANY AS YOU CAN' : 'FIRST TO ' + db.set.firstTo, W / 2, H * 0.3, 54, '#fff', 1.8); sfx.blip(520); }
}

function attract() { st.mode = 'attract'; st.solo = null; startMatch('demo', [false, false], [0.78, 0.72]); st.mode = 'attract'; st.showIn = 30; st.clip = null; }

function soloStart(side) {
  st.solo = { side, cut: 0, lives: 2 };
  const cpu = [0, 0]; cpu[1 - side] = db.set.cpu;
  const human = [false, false]; human[side] = true;
  startMatch('solo', human, cpu);
}

// ---------- results
function roundOver(ev) {
  const { winner, loser } = ev;
  if (st.recording) {
    saveBest(st.recording.frames(), drama(cl(st.r.k[winner].hp, 0, 1), st.crossing, ev.t));
    st.recording = null;
  }
  st.slow = 0.45; st.fz = { x: ev.x, y: ev.y }; st.shake = 14; st.flash = 0.35;
  v.bits(ev.x, ev.y, 46, [...SIDE[loser].kite, '#fff']);
  if (st.kind !== 'demo') {
    v.say('KAI PO CHE!', W / 2, H * 0.3, 92, '#ffe45e', 1.6);
    v.say(SIDE[winner].name + ' CUTS ' + SIDE[loser].name, W / 2, H * 0.3 + 78, 40, SIDE[winner].ui, 1.6);
  }
  sfx.cut(); if (navigator.vibrate && st.kind !== 'demo') navigator.vibrate(50);
  st.matchT += ev.t;
  if (st.kind === 'solo') {
    const s = st.solo;
    if (winner === s.side) { s.cut++; st.cpu[1 - s.side] = cl(db.set.cpu + 0.07 * s.cut, 0, 0.97); }
    else s.lives--;
  } else st.score[winner]++;
  st.pause = K.roundPause; st.mode = 'between';
}

function afterPause() {
  if (st.kind === 'demo') { st.mode = 'attract'; if (st.score[0] >= 3 || st.score[1] >= 3) st.score = [0, 0]; newRound(); return; }
  if (st.kind === 'solo') {
    if (st.solo.lives > 0) { st.mode = 'play'; newRound(); return; }
    finish({ mode: 'solo', winner: SIDE[1 - st.solo.side].name, score: st.solo.cut });
    return queueEntry(st.solo.side, 'solo', st.solo.cut, attract);
  }
  const ft = db.set.firstTo;
  if (st.score[0] < ft && st.score[1] < ft) { st.mode = 'play'; newRound(); return; }
  if (st.kind === 'bracket') return bracketWin(st.score[0] > st.score[1] ? 0 : 1, false);
  const w = st.score[0] > st.score[1] ? 0 : 1, l = 1 - w, old = st.champ;
  let ended = null;
  if (old && old.side === w) old.streak++;
  else { if (old) ended = { side: old.side, streak: old.streak }; st.champ = { side: w, streak: 1 }; }
  finish({ mode: 'duel', winner: SIDE[w].name, score: st.score.join('-'), streak: st.champ.streak });
  sfx.fanfare();
  st.mode = 'result'; st.pause = 3; st.won = w;
  st.after = demo ? () => { startMatch('duel', [false, false], [0.86, 0.8]); }
    : () => ended ? queueEntry(ended.side, 'king', ended.streak, stay) : stay();
  void l;
}

function stay() { st.mode = 'stay'; st.pause = 15; }
function reignEnds() { const c = st.champ; st.champ = null; queueEntry(c.side, 'king', c.streak, attract); }

function finish(rec) { db.log.push(Object.assign({ at: Date.now(), secs: st.matchT + st.roundNo * K.roundPause }, rec)); db.save(); }

function queueEntry(side, list, score, then) {
  if (!qualifies(db[list], score)) return then();
  st.entry = { side, list, score, ini: initials(), then, t: 25, used: true, wasDown: true, shown: -1 };
  st.mode = 'entry';
}

// ---------- bracket queue and matches
const bracketOn = () => !demo && (st.tourney || db.set.bracket === 4 || db.set.bracket === 8);
const playerLabel = p => p.name + ' #' + (p.id + 1);

function bracketJoin(side) {
  if (!st.tourney) st.tourney = { size: db.set.bracket, names: [], draw: null, match: null };
  st.entry = { side, list: 'bracket', ini: initials(), t: 25, used: true, wasDown: true };
  st.mode = 'entry'; sfx.blip();
}

function bracketCancel() { st.tourney = null; st.entry = null; attract(); }

function bracketDraw() {
  st.tourney.draw = createBracket(st.tourney.names, R);
  bracketShow();
}

function bracketShow() {
  st.tourney.match = st.tourney.draw.nextMatch();
  st.mode = 'bracket'; st.pause = 5; st.r = null; st.human = [false, false];
}

function bracketReady() {
  st.tourney.ready = [false, false]; st.tourney.emptyWaits = 0; st.pause = 20; st.mode = 'bracketReady';
}

function bracketWin(side, walkover) {
  const b = st.tourney, p = b.match.players[side];
  if (walkover) {
    b.draw.walkover(b.match.id, p.id);
    db.log.push({ at: Date.now(), mode: 'bracket', secs: 20, winner: p.name, score: 'W/O' }); db.save();
  } else {
    b.draw.recordResult(b.match.id, p.id);
    finish({ mode: 'bracket', winner: p.name, score: st.score.join('-') });
  }
  st.won = side; st.mode = 'bracketResult'; st.pause = 3; st.walkover = walkover; sfx.fanfare();
}

function bracketNext() {
  if (st.tourney.draw.champion()) { st.mode = 'bracketChampion'; st.pause = 8; }
  else bracketShow();
}

// ---------- the frame
let last = 0;
function tick(now) {
  let dt = cl((now - last) / 1000, 0, 0.05); last = now;
  if (document.hidden) dt = 0;
  if (st.tourney && !st.tourney.draw && io.idleFor(now) >= 180) bracketCancel();
  io.poll(now);
  const real = dt;
  if (st.slow > 0) { st.slow -= real; dt *= 0.3; }
  st.shake = Math.max(0, st.shake - real * 34); st.flash = Math.max(0, st.flash - real * 1.6);
  if (!st.op) control(real, now);
  if (st.r && st.mode !== 'replay') {
    let k = dt;
    while (k > 0) {
      const q = Math.min(k, DT);
      for (let s = 0; s < 2; s++) {
        const kite = st.r.k[s];
        if (st.human[s] && st.mode === 'play') kite.hold = io.down[s] && !kite.cut;
        else brain(kite, q, st.r.k[1 - s], R, st.cpu[s] || 0.75);
      }
      const ev = stepRound(st.r, q);
      if (st.recording && st.mode === 'play') {
        st.crossing = st.r.cross && st.r.k.some(k => k.saw > 0) ? st.crossing + q : 0;
        st.recording.record(st.r);
      }
      if (ev && (st.mode === 'play' || st.mode === 'attract')) roundOver(ev);
      k -= q;
    }
    const p = st.r.cross;
    if (p && !st.r.over) {
      const [a, b] = st.r.k;
      if (Math.random() < real * 60) v.spark(p, a.saw > b.saw);
      st.shake = Math.max(st.shake, 1.6);
      st.sawT -= real; if (st.sawT < 0) { st.sawT = 0.045; sfx.saw(Math.max(a.saw, b.saw)); }
    }
    sfx.windTo(st.r.k.some(k => k.hold && !k.cut) ? 1 : 0, real);
    if (st.mode === 'play' && st.kind !== 'demo') { st.beatT += real; if (st.beatT > 0.165) { st.beatT = 0; sfx.dhol(st.beat++); } }
    if (st.mode === 'play' && st.r.t > K.gust && !st.gustSaid) { st.gustSaid = true; v.say('THE WIND PUSHES YOU TOGETHER', W / 2, H * 0.22, 40, '#fff', 2); }
  } else if (st.mode === 'replay') sfx.windTo(0, real);
  v.age(real);
  draw(now);
}
const frame = now => { tick(now); requestAnimationFrame(frame); };

function control(dt, now) {
  const f = io.fresh;
  if (f[0] || f[1]) sfx.start();
  if (st.kind === 'demo' && st.mode === 'between' && (f[0] || f[1])) st.mode = 'attract';
  switch (st.mode) {
    case 'replay':
      if (!(f[0] || f[1])) {
        st.clipT += dt * 0.4;
        const frames = st.clip.frames;
        if (new Date(st.clip.at).toDateString() !== new Date().toDateString() || st.clipT > frames[frames.length - 1].t - frames[0].t + 0.6) { st.mode = 'attract'; st.clip = null; }
        break;
      }
      st.clip = null;
      // The same press joins just as it does from the title screen.
    case 'attract':
      if (f[0] || f[1]) {
        if (bracketOn()) bracketJoin(f[0] ? 0 : 1);
        else { st.mode = 'join'; st.joined = [f[0], f[1]]; st.pause = 6; sfx.blip(); }
      } else if (!demo && (st.showIn -= dt) <= 0) {
        st.showIn = 30; st.clip = loadBest();
        if (st.clip) { st.clipT = 0; st.mode = 'replay'; }
      }
      break;
    case 'join':
      for (let s = 0; s < 2; s++) if (f[s] && !st.joined[s]) { st.joined[s] = true; sfx.blip(880); }
      st.pause -= dt;
      if (st.joined[0] && st.joined[1]) startMatch('duel', [true, true], [0, 0]);
      else if (st.pause <= 0) soloStart(st.joined[0] ? 0 : 1);
      break;
    case 'between':
      st.pause -= dt; if (st.pause <= 0) afterPause();
      break;
    case 'result':
      st.pause -= dt; if (st.pause <= 0) st.after();
      break;
    case 'stay': {
      const c = st.champ.side; st.pause -= dt;
      if (f[1 - c]) startMatch('duel', [true, true], [0, 0]);
      else if (st.pause <= 0) reignEnds();
      break;
    }
    case 'entry': entry(dt, now); break;
    case 'bracket':
      st.pause -= dt; if (st.pause <= 0) bracketReady();
      break;
    case 'bracketReady': {
      const b = st.tourney;
      for (let s = 0; s < 2; s++) if (f[s] && !b.ready[s]) { b.ready[s] = true; sfx.blip(880); }
      st.pause -= dt;
      if (b.ready[0] && b.ready[1]) startMatch('bracket', [true, true], [0, 0]);
      else if (st.pause <= 0) {
        if (b.ready[0] || b.ready[1]) bracketWin(b.ready[0] ? 0 : 1, true);
        else if (++b.emptyWaits >= 2) bracketCancel();
        else st.pause = 20;
      }
      break;
    }
    case 'bracketResult':
      st.pause -= dt; if (st.pause <= 0) bracketNext();
      break;
    case 'bracketChampion':
      st.pause -= dt; if (st.pause <= 0) { st.tourney = null; attract(); }
      break;
    case 'board':
      st.pause -= dt; if (st.pause <= 0) st.entry.then();
      break;
  }
  if (st.mode === 'play' && st.kind !== 'demo') for (let s = 0; s < 2; s++) {
    if (!st.human[s]) continue;
    const k = st.r.k[s];
    if (st.taught[s] === 0 && k.hold) st.taught[s] = 1;
    else if (st.taught[s] === 1 && !k.hold) st.taught[s] = 2;
    else if (st.taught[s] === 2 && k.heat && k.hold) st.taught[s] = 3;
  }
}

function entry(dt, now) {
  const e = st.entry, s = e.side;
  e.t -= dt;
  if (io.fresh[s]) e.used = false;
  const held = io.held(s, now);
  if (io.down[s] && held > 0.5 && !e.used) { e.ini.keep(); e.used = true; sfx.blip(990); }
  if (!io.down[s] && e.wasDown && !e.used) { e.ini.tap(); sfx.blip(560); }
  e.wasDown = io.down[s];
  if (e.t <= 0) {
    if (e.list === 'bracket' && !e.ini.name.length) { st.entry = null; attract(); return; }
    e.ini.finish();
  }
  if (e.ini.done) {
    if (e.list === 'bracket') {
      st.tourney.names.push(e.ini.name);
      if (st.tourney.names.length === st.tourney.size) bracketDraw();
      else attract();
      return;
    }
    e.shown = insert(db[e.list], e.ini.name, e.score); db.save();
    st.mode = 'board'; st.pause = 4; sfx.fanfare();
  }
}

// ---------- operator panel (Ctrl+Shift+O, or ?op in the address)
addEventListener('keydown', e => {
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyO') { st.op = !st.op; e.preventDefault(); return; }
  if (!st.op) return;
  const s = db.set;
  if (e.code === 'Digit1') s.firstTo = { 2: 3, 3: 5, 5: 2 }[s.firstTo] || 3;
  if (e.code === 'Digit2') s.cpu = { 0.35: 0.5, 0.5: 0.65, 0.65: 0.35 }[s.cpu] || 0.5;
  if (e.code === 'Digit3') { s.sound = !s.sound; sfx.setOn(s.sound); }
  if (e.code === 'Digit4') s.idle = { 20: 30, 30: 60, 60: 20 }[s.idle] || 30;
  if (e.code === 'Digit5') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv(db.log)], { type: 'text/csv' }));
    a.download = 'rooftop-duel-matches.csv'; a.click();
  }
  if (e.code === 'Digit6') { if (st.wipeArm > performance.now()) { db.wipe(); if (!demo) clearBest(); st.champ = null; if (st.tourney) bracketCancel(); else if (st.mode === 'replay') { st.mode = 'attract'; st.clip = null; } } else st.wipeArm = performance.now() + 3000; }
  if (e.code === 'Digit7') { s.bracket = { 0: 4, 4: 8, 8: 0 }[s.bracket] ?? 0; if (!s.bracket && st.tourney) bracketCancel(); }
  if (e.code === 'Digit8') s.highContrast = !s.highContrast;
  if (e.code === 'KeyF') (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  if (e.code === 'Escape') st.op = false;
  db.save();
});

// ---------- drawing
function draw(now) {
  const clip = st.mode === 'replay' ? st.clip : null;
  let r = st.r;
  if (clip) {
    const frames = clip.frames, t = frames[0].t + st.clipT;
    let i = 0;
    while (i + 1 < frames.length && frames[i + 1].t <= t) i++;
    r = i + 1 < frames.length ? blend(frames[i], frames[i + 1], (t - frames[i].t) / (frames[i + 1].t - frames[i].t)) : frames[i];
  }
  const z = clip ? 1 : 1 + 0.1 * cl(st.slow / 0.45, 0, 1);
  const replayClock = clip ? Math.min(st.clipT, clip.frames[clip.frames.length - 1].t - clip.frames[0].t) : v.clock;
  v.contrast = db.set.highContrast; v.reduceMotion = !!motion?.matches;
  v.begin(clip ? 0 : st.shake, z, !clip && st.slow > 0 ? st.fz : null);
  for (let s = 0; s < 2; s++) v.flyer(s, r && r.k[s].hold && !r.k[s].cut, st.mode === 'bracketChampion' ? st.won === s : !st.tourney && st.champ && st.champ.side === s && st.mode !== 'attract' && !clip, replayClock);
  if (r) {
    for (const k of r.k) v.string(k);
    for (const k of r.k) v.kite(k, st.human[k.side] && st.mode === 'play' && st.taught[k.side] < 3, replayClock);
  }
  if (!clip) v.effects();
  v.flat(); v.flash(clip ? 0 : st.flash);
  const t = v.clock;
  const bracketAttract = st.mode === 'between' && st.kind === 'demo' && bracketOn();
  if (st.mode === 'play' || st.mode === 'between' && !bracketAttract) hud(now);
  if (st.mode === 'attract' || bracketAttract) {
    v.shade(0.25);
    v.txt('KAI PO CHE!', W / 2, 150, 130, '#ffe45e');
    v.txt('ROOFTOP DUEL', W / 2, 250, 58, '#fff');
    v.txt('Hold your button to pull.  Let go to spin.  Cross strings and pull to cut.', W / 2, 330, 30, '#ffe9c2');
    if (bracketOn()) {
      const left = (st.tourney ? st.tourney.size - st.tourney.names.length : db.set.bracket);
      v.txt('BRACKET STARTING', W / 2, 420, 72, '#ffe45e');
      v.txt(left + (left === 1 ? ' PLACE LEFT' : ' PLACES LEFT'), W / 2, 500, 48, '#fff');
    } else board(st.boardFlip = (t / 7 | 0) % 2 ? 'solo' : 'king', W / 2, 400, -1);
    for (let s = 0; s < 2; s++) { v.button(s ? W * 0.86 : W * 0.14, H - 220, s, s * 2); v.txt(bracketOn() ? 'PRESS TO JOIN' : 'PRESS TO PLAY', s ? W * 0.86 : W * 0.14, H - 150, 28, '#fff'); }
  }
  if (clip) {
    v.txt('CUT OF THE DAY', W / 2, H - 170, 72, '#ffe45e');
    v.txt(new Date(clip.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), W / 2, H - 100, 46, '#fff');
    for (let s = 0; s < 2; s++) v.txt(bracketOn() ? 'PRESS TO JOIN' : 'PRESS TO PLAY', s ? W * 0.86 : W * 0.14, H - 150, 36, '#fff');
    if (r.over) v.txt(SIDE[r.over.winner].name + ' CUTS ' + SIDE[r.over.loser].name, W / 2, H * 0.3, 92, SIDE[r.over.winner].ui);
  }
  if (st.mode === 'join') {
    v.shade(0.35);
    const who = st.joined[0] ? 0 : 1, o = 1 - who;
    v.txt(SIDE[who].name + ' IS READY', W / 2, 220, 84, SIDE[who].ui);
    v.txt('A friend can press ' + SIDE[o].key + ' to fight ' + SIDE[who].name, W / 2, 320, 44, '#fff');
    v.txt('or play the computer in ' + Math.ceil(Math.max(0, st.pause)), W / 2, 380, 36, '#ffe9c2');
    v.button(o ? W * 0.86 : W * 0.14, H - 220, o);
  }
  if (st.mode === 'result') {
    v.shade(0.4); const w = st.won;
    v.txt(SIDE[w].name + ' WINS', W / 2, 250, 130, SIDE[w].ui);
    v.txt(st.score[w] + ' - ' + st.score[1 - w], W / 2, 380, 80, '#fff');
    if (st.champ.streak > 1) v.txt(st.champ.streak + ' WINS IN A ROW', W / 2, 470, 46, '#ffe45e');
  }
  if (st.mode === 'stay') {
    v.shade(0.3); const c = st.champ.side, o = 1 - c;
    v.txt(SIDE[c].name + ' STAYS ON THE ROOF', W / 2, 200, 72, SIDE[c].ui);
    v.txt('Streak ' + st.champ.streak, W / 2, 285, 50, '#ffe45e');
    v.txt('Next challenger: press ' + SIDE[o].key + '  (' + Math.ceil(Math.max(0, st.pause)) + ')', W / 2, 370, 42, '#fff');
    v.button(o ? W * 0.86 : W * 0.14, H - 220, o);
  }
  if (st.mode === 'entry') {
    v.shade(0.55); const e = st.entry, ini = e.ini;
    v.txt(e.list === 'bracket' ? 'JOIN THE BRACKET' : e.list === 'king' ? 'KING OF THE ROOF' : 'SOLO LADDER', W / 2, 150, 60, '#ffe45e');
    v.txt(e.list === 'bracket' ? 'PLAYER #' + (st.tourney.names.length + 1) + '  ·  ' + SIDE[e.side].name + ': PICK THREE LETTERS' : SIDE[e.side].name + ': ' + e.score + (e.list === 'king' ? ' wins in a row' : ' kites cut') + ', a top ' + SIZE + ' score!', W / 2, 225, 38, '#fff');
    for (let i = 0; i < 3; i++) {
      const ch = i < ini.name.length ? ini.name[i] : i === ini.name.length ? LETTERS[ini.i] : '_';
      const cur = i === ini.name.length;
      v.rr(W / 2 - 230 + i * 160, 300, 140, 170, 22, cur ? SIDE[e.side].kite[0] : 'rgba(255,255,255,.12)');
      v.txt(ch, W / 2 - 160 + i * 160, 388, 120, cur && !v.contrast && !v.reduceMotion && (t * 3 | 0) % 2 ? '#ffe45e' : '#fff');
    }
    v.txt('TAP ' + SIDE[e.side].key + ' = next letter      HOLD ' + SIDE[e.side].key + ' = keep it', W / 2, 545, 36, '#ffe9c2');
    v.txt(Math.ceil(Math.max(0, e.t)) + '', W / 2, 610, 42, '#fff');
  }
  if (st.mode === 'bracket') { v.shade(0.65); v.bracket(st.tourney.draw.rounds(), st.tourney.match.id); }
  if (st.mode === 'bracketReady') {
    v.shade(0.65); const b = st.tourney;
    v.txt('NEXT MATCH', W / 2, 155, 70, '#ffe45e');
    for (let s = 0; s < 2; s++) {
      const x = s ? W * 0.75 : W * 0.25;
      v.txt(playerLabel(b.match.players[s]), x, 300, 70, SIDE[s].ui);
      v.txt(SIDE[s].name + '  ·  ' + SIDE[s].key, x, 390, 48, '#fff');
      v.button(x, 500, s);
      v.txt(b.ready[s] ? 'READY!' : 'PRESS YOUR BUTTON', x, 610, 38, '#fff');
    }
    v.txt('WAITING  ' + Math.ceil(Math.max(0, st.pause)), W / 2, 720, 42, '#ffe45e');
    v.txt('ONE READY? THEY GO THROUGH.', W / 2, 780, 36, '#fff');
    v.txt('BOTH AWAY FOR 2 WAITS? BRACKET ENDS.', W / 2, 830, 36, '#fff');
  }
  if (st.mode === 'bracketResult') {
    v.shade(0.65); v.txt(playerLabel(st.tourney.match.players[st.won]) + ' WINS', W / 2, 300, 90, SIDE[st.won].ui);
    v.txt(st.walkover ? 'WALKOVER' : st.score[st.won] + ' - ' + st.score[1 - st.won], W / 2, 420, 64, '#fff');
  }
  if (st.mode === 'bracketChampion') {
    v.shade(0.65); v.txt('BRACKET CHAMPION', W / 2, 140, 76, '#ffe45e');
    v.crown(W / 2, 315, 5);
    v.txt(playerLabel(st.tourney.draw.champion()), W / 2, 425, 120, '#fff');
    v.txt('TAKE THE PAPER CROWN!', W / 2, 550, 55, '#ffe45e');
  }
  if (st.mode === 'board') { v.shade(0.5); board(st.entry.list, W / 2, 160, st.entry.shown); }
  if (st.op) operator();
}

function hud() {
  const r = st.r;
  if (st.kind === 'solo') {
    const s = st.solo;
    v.txt('CUT ' + s.cut, W / 2, 70, 76, '#fff');
    v.pips(s.side ? W - 60 : 60, 70, s.lives, 2, s.side, s.side ? -1 : 1);
    v.txt('COMPUTER LEVEL ' + Math.round(st.cpu[1 - s.side] * 10), s.side ? 60 : W - 60, 70, 26, '#ffe9c2', s.side ? 'left' : 'right');
  } else {
    const ft = db.set.firstTo;
    v.txt(st.kind === 'bracket' ? playerLabel(st.tourney.match.players[0]) : SIDE[0].name, 60, 60, 40, SIDE[0].ui, 'left'); v.pips(80, 115, st.score[0], ft, 0, 1);
    v.txt(st.kind === 'bracket' ? playerLabel(st.tourney.match.players[1]) : SIDE[1].name, W - 60, 60, 40, SIDE[1].ui, 'right'); v.pips(W - 80, 115, st.score[1], ft, 1, -1);
    v.txt(st.kind === 'demo' ? 'DEMO' : 'ROUND ' + st.roundNo, W / 2, 60, 34, '#ffe9c2');
    if (st.champ && st.kind === 'duel') v.txt('streak ' + st.champ.streak, st.champ.side ? W - 60 : 60, 160, 26, '#ffe45e', st.champ.side ? 'right' : 'left');
  }
  for (let s = 0; s < 2; s++) {
    const x = s ? W * 0.7 : W * 0.3;
    v.bar(x, H - 36, 220, r.k[s].hp, '#fffbe2');
    v.txt((st.human[s] ? SIDE[s].name : 'COMPUTER') + ' STRING', x, H - 52, 18, '#ffe9c2');
    if (st.human[s] && st.mode === 'play' && st.taught[s] < 3) {
      const tip = ['HOLD ' + SIDE[s].key + ' TO PULL', 'LET GO TO SPIN', 'CROSS THE OTHER STRING, KEEP PULLING'][st.taught[s]];
      v.txt(tip, s ? W * 0.75 : W * 0.25, H - 250, 30, '#fff');
    }
  }
}

function board(list, x, y, mark) {
  const L = db[list];
  v.txt(list === 'king' ? 'KING OF THE ROOF  ·  wins in a row' : 'SOLO LADDER  ·  computer kites cut', x, y, 34, '#ffe45e');
  if (!L.length) { v.txt('No names yet. Be the first.', x, y + 60, 30, '#fff'); return; }
  L.forEach((e, i) => {
    const yy = y + 56 + i * 42, c = i === mark ? '#ffe45e' : '#fff';
    v.txt((i + 1) + '.', x - 170, yy, 30, c, 'right'); v.txt(e.name, x - 140, yy, 30, c, 'left'); v.txt(String(e.score), x + 170, yy, 30, c, 'right');
  });
}

function operator() {
  const s = db.set, n = stats(db.log);
  v.rr(W / 2 - 430, 90, 860, 640, 26, 'rgba(20,6,30,.92)');
  v.txt('BOOTH OPERATOR', W / 2, 140, 46, '#ffe45e');
  const rows = [
    ['1  First to', s.firstTo + ' cuts'], ['2  Computer starts at', 'level ' + Math.round(s.cpu * 10)],
    ['3  Sound', s.sound ? 'on' : 'off'], ['4  Back to demo after', s.idle + ' s'],
    ['5  Download match log', 'CSV'], ['6  Clear boards and log', st.wipeArm > performance.now() ? 'press 6 again' : 'press twice'],
    ['7  Bracket', s.bracket ? s.bracket + ' players' : 'off'], ['8  High contrast', s.highContrast ? 'on' : 'off'], ['F  Full screen', ''], ['Esc  Close', '']
  ];
  rows.forEach(([a, b], i) => { v.txt(a, W / 2 - 380, 210 + i * 44, 28, '#fff', 'left', 0); v.txt(b, W / 2 + 380, 210 + i * 44, 28, '#ffe9c2', 'right', 0); });
  v.txt(`Today: ${n.matches} matches, ${n.players} players, ${n.duels} duels, ${n.avg.toFixed(0)} s a match, ${n.perHour.toFixed(1)} matches an hour`, W / 2, 650, 24, '#9dffce', 'center', 0);
  v.txt('Nothing personal is stored: only three letters a player picks.', W / 2, 690, 22, '#ffe9c2', 'center', 0);
}

// ---------- start
v.size();
sfx.setOn(db.set.sound);
document.fonts.load('800 40px B').finally(() => {
  if (demo === 'duel') startMatch('duel', [false, false], [0.86, 0.8]), st.kind = 'duel';
  else if (demo === 'solo') { soloStart(0); st.human = [false, false]; st.cpu[0] = 0.85; }
  else attract();
  if (Q.has('test')) { // tests drive the clock by hand: window.__rd.run(seconds)
    let t = 0;
    window.__rd = { st, db, io, run(sec) { for (let i = 0; i < sec * 60; i++) tick(t += 1000 / 60); return st.mode; } };
  } else requestAnimationFrame(frame);
});
// Idle booth: a half-played turn with nobody touching goes back to the demo.
if (!Q.has('test')) setInterval(() => {
  const n = performance.now();
  if (io.idleFor(n) > db.set.idle && ['play', 'between', 'join'].includes(st.mode) && st.kind !== 'demo' && st.kind !== 'bracket' && !demo) attract();
}, 1000);
