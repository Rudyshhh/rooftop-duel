Make the two players easy to tell apart without colour.

- Give each side its own kite pattern and the same pattern on its button, its score pips and its string (for example stripes for one, dots for the other). Put the pattern choice beside the SIDE colours in src/render.js, so there is one place that defines a side.
- Patterns are always on. They must be readable from three metres and must suit paper kites.
- Add "High contrast: on / off" to the operator panel and save it with the other settings. When on: darker background behind text, thicker strings, stronger outlines, no flashing and less screen shake.
- Also follow the system setting prefers-reduced-motion for the shake and the flash.
- Old saved settings without the new option must still load. Test that.

Run npm test and make every test pass. Finish with a short list of what you changed and anything you are unsure about.
