# Rooftop Duel: rules for agents

A two-button kite duel for an event booth. Plain HTML, canvas and Web Audio. It must stay that way.

- No libraries, no build step, no network calls, no image or sound files. It must work offline.
- `src/sim.js`, `src/board.js` and `src/util.js` have no DOM code, so they run in node tests. Keep it so.
- One button per player is the whole control scheme. Every new screen must work with those two buttons.
- Never store personal data. Players are three letters at most.
- Tests: `npm test` (node --test). Run them after every change. Do not weaken or delete a test to make it pass.
- Match the style around you: compact code, small functions, short plain words on screen.
- Text on screen must be readable from three metres at 1920x1080.
- Update README.md when you add something a booth operator would use.
- Do not run git commands.
