// Every sound is made here with Web Audio: wind, string hiss, a dhol beat. No sound files.
let A = null, wind, windGain, on = true;

export function start() {
  if (A || !on) { if (A && A.state === 'suspended') A.resume(); return; }
  try {
    A = new (window.AudioContext || window.webkitAudioContext)();
    const n = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    A.noise = n;
    const s = A.createBufferSource(); s.buffer = n; s.loop = true;
    wind = A.createBiquadFilter(); wind.type = 'bandpass'; wind.frequency.value = 420; wind.Q.value = 0.7;
    windGain = A.createGain(); windGain.gain.value = 0.03;
    s.connect(wind).connect(windGain).connect(A.destination); s.start();
  } catch { A = null; }
}

export function setOn(v) { on = v; if (A) v ? A.resume() : A.suspend(); }

export function tone(f, t, v, type = 'triangle', to = f) {
  if (!A || !on) return;
  const o = A.createOscillator(), q = A.createGain(), n = A.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), n + t);
  q.gain.setValueAtTime(v, n); q.gain.exponentialRampToValueAtTime(0.0001, n + t);
  o.connect(q).connect(A.destination); o.start(); o.stop(n + t);
}

export function hiss(t, v, f, to = f) {
  if (!A || !on) return;
  const s = A.createBufferSource(), b = A.createBiquadFilter(), q = A.createGain(), n = A.currentTime;
  s.buffer = A.noise; b.type = 'bandpass'; b.Q.value = 1.2;
  b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(to, n + t);
  q.gain.setValueAtTime(v, n); q.gain.exponentialRampToValueAtTime(0.0001, n + t);
  s.connect(b).connect(q).connect(A.destination); s.start(n, Math.random()); s.stop(n + t);
}

export function dhol(i) {
  if (i % 4 === 0 || i % 8 === 3 || i % 8 === 6) tone(105, 0.2, 0.16, 'sine', 52);
  if (i % 2 === 1 || i % 8 === 4) hiss(0.06, 0.07, 1900);
}

// Wind rises while anyone pulls.
export function windTo(level, dt) {
  if (!A) return;
  windGain.gain.value += (0.03 + 0.08 * level - windGain.gain.value) * Math.min(1, dt * 8);
  wind.frequency.value += (380 + 520 * level - wind.frequency.value) * Math.min(1, dt * 6);
}

export const cut = () => { tone(880, 0.35, 0.2, 'sawtooth', 180); hiss(0.9, 0.22, 700, 2100); hiss(1.2, 0.14, 1100, 600); setTimeout(() => hiss(0.8, 0.12, 900, 1500), 160); };
export const saw = a => hiss(0.05, 0.05 + 0.05 * a, 2600 + 900 * a, 1400);
export const blip = (f = 660) => tone(f, 0.12, 0.12);
export const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 0.13), i * 120));
