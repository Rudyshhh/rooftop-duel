# How Rooftop Duel was built

Two AI agents with different jobs, and a person who decided what to enter and what to allow.

| Who | Did what |
|---|---|
| **Claude Code** | Built the first playable on 18 December: the kite simulation, robot players, duel, solo ladder, streak board and operator panel (9 tests). After that it stopped adding features: it wrote the job briefs, read every change, ran the tests and played the result in a real browser. |
| **JetBrains Junie** (command line, AI Ultimate) | Built every feature from 19 December on: the knockout bracket, the one-file offline build, patterns and high contrast, and the cut-of-the-day replay. The tests grew from 9 to 49. |
| **WebStorm** | Holds the project (`.idea` is in this repository). |
| **The person** | Chose the contest and category, owns the accounts and approved the tools. |

## The loop

1. **Rules once.** `.junie/guidelines.md` says what must never change: two buttons, no libraries, no network, no personal data, never weaken a test.
2. **One brief per job.** Each says what the operator does, what players see, the rules and the tests to write. It says which file the logic belongs in, but not how to write it.
3. **Junie builds and tests.**
4. **A different agent reviews.** It reads the change and plays the game at 1920x1080 as two people would.
5. **Faults go back as a new brief**, in plain words.

## What the review caught

Tests passed every time, and the review still found things:

- **Bracket:** a booth nobody is watching could get stuck in four ways. A player who walked off in the middle of their name blocked the queue for good. Junie fixed all four, with a test for each.
- **Replay:** slow motion showed only 12 pictures a second, the title covered the kites, and the clip stopped dead at the cut. Junie now blends between samples and holds the last moment.

## What we learned

- Asking for behaviour ("if a player does not show up within 20 seconds, the other goes through") worked better than asking for code.
- A second agent that did not write the code is a better judge of it.
- Playing the game found faults that 43 passing tests did not.

## Not done

It has not been tried on a real booth with arcade buttons, and reading the screen from three metres has only been judged from pictures.
