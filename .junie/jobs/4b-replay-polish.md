Review of your replay: it records and plays correctly and the saved data is safe. I played it at 1920x1080. Please polish these.

1. Slow motion is jerky: 30 samples a second shown at 0.4 speed is only 12 pictures a second. Blend between the two nearest samples for kite position, angle (the short way round), depth, string points and tail. Put the blend function in src/replay.js and test it, including an angle that crosses from just under a full turn to just over zero, and a pair of samples where the string is cut in the second one (do not blend a whole string into a cut one).
2. The title and time cover the kites, which fly near the top. Move "CUT OF THE DAY" and the time to the bottom middle, between the two "PRESS TO PLAY" labels, and keep them readable from three metres.
3. The replay just stops at the cut. Hold the last moment for about 1.5 seconds with the same big line the live game uses, for example "RED CUTS BLUE" in the winner's colour, then go back to attract. If high contrast or reduced motion is on, no flash or shake.
4. The bracket champion screen says "TAKE THE PAPER CROWN!" but shows none. Draw a simple paper crown on the canvas above the champion's name, in the game's paper style, and reuse any crown drawing that already exists.

Keep everything else the same. Run npm test and npm run build and make every test pass. Finish with a short list of what you changed and anything you are unsure about.
