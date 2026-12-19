Show the "cut of the day" in attract mode.

- Keep a light recording of each round between people: both kites and strings, 30 samples a second, only the last 5 seconds. Put it in src/replay.js with no DOM code.
- Score each cut for drama from what the simulation already knows: how little string the winner had left, how long the saw lasted, how late in the round it came. Keep only today's best one, saved like the boards. It must never grow without limit.
- In attract mode, now and then play it back in slow motion with the title "CUT OF THE DAY" and the time it happened. Pressing any button leaves it at once and joins as usual.
- "Clear boards and log" in the operator panel clears it too. No personal data.
- Test: recording is capped, the more dramatic cut wins, a new day starts fresh, save and load give the same replay.

Run npm test and make every test pass. Finish with a short list of what you changed and anything you are unsure about.
