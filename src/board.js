// Leaderboards, booth settings and the match log. Everything stays on the booth machine
// (localStorage); nothing personal is stored, only three letters a player chooses.
export const SIZE = 8;
export const DEFAULTS = { firstTo: 3, cpu: 0.5, sound: true, idle: 30, bracket: 0, highContrast: false };

export function open(store = globalThis.localStorage) {
  const get = (k, d) => { try { const v = store.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const put = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch { /* full or private mode: play on */ } };
  return {
    king: get('rd_king', []),   // longest winner-stays streaks in two-player play
    solo: get('rd_solo', []),   // most computer kites cut in a row
    log: get('rd_log', []),
    set: Object.assign({}, DEFAULTS, get('rd_set', {})),
    save() { put('rd_king', this.king); put('rd_solo', this.solo); put('rd_log', this.log.slice(-3000)); put('rd_set', this.set); },
    wipe() { this.king = []; this.solo = []; this.log = []; this.save(); }
  };
}

export const qualifies = (list, score) => score > 0 && (list.length < SIZE || score > list[list.length - 1].score);

export function insert(list, name, score, at = Date.now()) {
  list.push({ name, score, at });
  list.sort((a, b) => b.score - a.score || a.at - b.at);
  list.length = Math.min(list.length, SIZE);
  return list.findIndex(e => e.at === at && e.name === name);
}

// Numbers a booth team cares about: how many people played, how long a turn takes.
export function stats(log, now = Date.now()) {
  const day = new Date(now).toDateString(), today = log.filter(m => new Date(m.at).toDateString() === day);
  const duel = m => m.mode === 'duel' || m.mode === 'bracket';
  const players = today.reduce((s, m) => s + (duel(m) ? 2 : 1), 0);
  const secs = today.reduce((s, m) => s + m.secs, 0);
  const first = today.length ? today[0].at : now, hours = Math.max((now - first) / 3.6e6, 1 / 60);
  return {
    matches: today.length, players,
    avg: today.length ? secs / today.length : 0,
    perHour: today.length ? today.length / Math.max(hours, 1) : 0,
    duels: today.filter(duel).length
  };
}

export function csv(log) {
  const rows = [['time', 'mode', 'seconds', 'winner', 'score', 'streak']];
  for (const m of log) rows.push([new Date(m.at).toISOString(), m.mode, m.secs.toFixed(1), m.winner, m.score, m.streak ?? '']);
  return rows.map(r => r.join(',')).join('\n') + '\n';
}

// One-button name entry: a tap moves to the next letter, a long press keeps it.
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function initials() {
  return {
    name: '', i: 0, done: false,
    tap() { if (!this.done) this.i = (this.i + 1) % LETTERS.length; },
    keep() { if (this.done) return; this.name += LETTERS[this.i]; this.i = 0; if (this.name.length === 3) this.done = true; },
    finish() { while (!this.done) this.keep(); }
  };
}
