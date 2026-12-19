Make a one-file offline copy of the game for booths with no network.

- Add `npm run build`, a small script in tools/build.mjs using only Node's built-in modules. It writes dist/rooftop-duel.html: one file with all of src/ and the fonts inside it, which runs from a USB stick by double-clicking (a file:// address, where module imports are blocked).
- The normal index.html and src/ files stay the source and must keep working unchanged.
- Add test/build.test.js: run the build into a temporary folder, then check that the file has no outside links, no `import` left in it, contains the font data, and that its script parses.
- README: a short "Run it at a booth" section: copy the file, double-click, press F for full screen, Ctrl+Shift+O for the operator panel.

Run npm test and make every test pass. Finish with a short list of what you changed and anything you are unsure about.
