Add a bracket mode for long queues: a knockout for 4 or 8 players.

What the operator does: in the operator panel (Ctrl+Shift+O), choose "Bracket: off / 4 / 8". When it is on, the attract screen says a bracket is starting and how many places are left.

What players do: each player joins with either button and enters three letters with that button, using the one-button name entry that already exists. When all places are full, the draw is made at random and shown as a bracket. Before each match the screen names both players and which button is theirs; each presses their own button to start. If a player does not show up within 20 seconds, the other goes through. The winner of the final gets the paper crown and a champion screen, then the booth goes back to attract mode.

Rules:
- Put the bracket logic (draw, next match, record a result, walkover, champion) in a new file src/bracket.js with no DOM code, and test it in test/bracket.test.js: 4 and 8 players, every match is played once, a walkover works, the champion is right, and two players with the same three letters stay separate people.
- Reuse the duel that exists. Do not copy it.
- Bracket wins must count in the booth stats and the CSV log, and must not change the winner-stays streak board.
- Everything that works today must work the same when the bracket is off.
- Draw the bracket on the canvas in src/render.js in the same paper-and-kite style.

Run npm test and make every test pass. Finish with a short list of what you changed and anything you are unsure about.
