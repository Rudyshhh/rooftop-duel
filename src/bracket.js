// A single-elimination draw. Player and match IDs are local to this bracket.
export function createBracket(names, random = Math.random) {
  if (!Array.isArray(names) || (names.length !== 4 && names.length !== 8)) throw new RangeError('need 4 or 8 players');
  for (const name of names) if (typeof name !== 'string' || name.length < 1 || name.length > 3 || /[^A-Za-z]/.test(name)) throw new TypeError('names must be 1 to 3 letters');
  if (typeof random !== 'function') throw new TypeError('random must be a function');

  const players = names.map((name, id) => ({ id, name }));
  for (let i = players.length - 1; i > 0; i--) {
    const r = random();
    if (typeof r !== 'number' || !Number.isFinite(r) || r < 0 || r >= 1) throw new RangeError('random must return a number from 0 to less than 1');
    const j = Math.floor(r * (i + 1));
    [players[i], players[j]] = [players[j], players[i]];
  }

  const rounds = []; let id = 0;
  for (let count = players.length / 2; count >= 1; count /= 2) {
    rounds.push(Array.from({ length: count }, (_, index) => ({
      id: id++, round: rounds.length + 1, index, players: [null, null], winner: null, walkover: false
    })));
  }
  rounds[0].forEach((m, i) => { m.players = players.slice(i * 2, i * 2 + 2); });

  const copyPlayer = p => p && { ...p };
  const copyMatch = m => ({ id: m.id, round: m.round, players: m.players.map(copyPlayer) });
  const next = () => rounds.flat().find(m => !m.winner && m.players.every(Boolean)) || null;
  const finish = (matchId, winnerId, walkover) => {
    const m = next();
    if (!m || m.id !== matchId) throw new RangeError('not the next match');
    const winner = m.players.find(p => p.id === winnerId);
    if (!winner) throw new RangeError('winner is not in this match');
    m.winner = winner; m.walkover = walkover;
    const nextRound = rounds[m.round];
    if (nextRound) nextRound[m.index >> 1].players[m.index % 2] = winner;
    return { ...copyMatch(m), winner: copyPlayer(winner), walkover };
  };
  return {
    nextMatch() { const m = next(); return m ? copyMatch(m) : null; },
    rounds() { return rounds.map(round => round.map(m => ({ ...copyMatch(m), winner: copyPlayer(m.winner), walkover: m.walkover }))); },
    recordResult(matchId, winnerId) { return finish(matchId, winnerId, false); },
    walkover(matchId, winnerId) { return finish(matchId, winnerId, true); },
    champion() { return copyPlayer(rounds[rounds.length - 1][0].winner); }
  };
}