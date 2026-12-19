# Kai Po Che! Rooftop Duel

A kite-fighting duel for an event booth. Two players, one button each.

- **Hold** your button to pull the string: your kite flies where it points.
- **Let go** and it spins, so you can aim again.
- **Cross** the other kite's string and keep pulling across it to cut it.

*Kai po che* is what people shout from the rooftops of Gujarat on Uttarayan when they cut a kite: "I have cut it!"

## Built for a booth

- **Two buttons, nothing to learn.** Keys A and L, arcade buttons wired as keys, one or two gamepads, or a touch screen split down the middle. Tips on screen teach each player in their first round.
- **Short turns.** A first-to-3 match takes about 40 to 60 seconds. After 16 seconds in a round the wind starts pushing the kites over each other's roof, so no round can stall.
- **Winner stays on.** The winner keeps their button and a paper crown; the next person in the queue presses the other button. The longest streaks go on the King of the Roof board.
- **Alone at the booth?** If nobody presses the second button in 6 seconds, you play the computer, which gets stronger with every kite you cut (Solo Ladder board).
- **Attract mode.** When nobody is playing, two computer kites fight behind the title and the boards. About every 30 seconds it shows today's most dramatic cut between two people in slow motion. Either button joins at once.
- **Operator panel** (Ctrl+Shift+O): match length, computer level, sound, idle timeout, bracket size, high contrast, full screen, clear boards, log and cut of the day, and a CSV log with matches, players and average turn length per day.
- **Easy to tell apart.** Red has stripes and blue has dots on the kite, button, score and string, even without colour. Press 8 in the operator panel to turn high contrast on or off; it is saved with the other settings. High contrast darkens text backgrounds, strengthens outlines and strings, removes flashes and reduces shake. The system's reduced-motion setting also removes flashes and shake.
- **Bracket for a long queue.** Press 7 in the operator panel to cycle bracket off / 4 / 8. Each player joins with either button and enters three letters (tap to change, hold to keep). Entry ends after 25 seconds: a player who has kept no letters loses their place; otherwise the name is filled in. Remember the player number shown at entry: it distinguishes matching names. Once full, the random draw appears. Before each match the named players press their assigned red or blue button; if only one is ready after 20 seconds, they advance by walkover. If neither is ready after two 20-second waits, the bracket ends. An unfinished sign-up is forgotten after 3 minutes without a button press. Give the final winner the paper crown. The next bracket starts at attract; changing the size applies to the next one. Setting bracket to off, or pressing 6 twice to clear boards and log, cancels the current bracket.
- Bracket wins and walkovers appear in the CSV and booth match/duel counts, but do not change the winner-stays board. The player count counts two entries per bracket match, including walkovers.
- **Private.** Nothing personal is stored. Players pick three letters with their one button: tap for the next letter, hold to keep it.
- **Offline.** Plain HTML, canvas and Web Audio. No libraries, no network, no image or sound files.

## Run it

Serve the folder with any static server and open `index.html`, for example:

```
python -m http.server 8000
```

`?demo=duel` plays a computer-vs-computer match with the full game screens (used to film the video). `?op` opens the operator panel at start.

## Run it at a booth

Run `npm run build`, then copy `dist/rooftop-duel.html` to the booth computer or a USB stick. Double-click the file to play offline. Press Ctrl+Shift+O to open the operator panel, then F for full screen. Press Esc to close the panel.

## Tests

```
npm test
```

Robot players check that neither roof has an advantage, that the better player wins most duels, that a match fits a booth queue and that a round can't stall. The other tests cover string crossing, sawing, the boards, one-button name entry and the booth stats.

## Code

| File | What it does |
| --- | --- |
| `src/sim.js` | Kites, strings, cutting and the computer player. No DOM, so it runs in node tests too. |
| `src/main.js` | The booth loop: attract, join, duel or solo, result, winner stays, name entry, operator panel. |
| `src/render.js` | The sky, the city, kites, strings, effects and screens, all drawn with canvas paths. |
| `src/input.js` | Keys, gamepads and touch, two players. |
| `src/board.js` | Boards, settings, match log, stats, CSV, name entry. |
| `src/bracket.js` | Random knockout draw and advancement, with no DOM code. |
| `src/replay.js` | Bounded anonymous round recording and today's best cut, with no DOM code. |
| `src/audio.js` | Wind, string hiss and a dhol beat made with Web Audio. |

Font: Baloo 2 (SIL Open Font License, `fonts/OFL-Baloo2.txt`). Code: MIT.

Rudraksh Mehta
