Review of your bracket mode: the logic is right, but an unattended booth can get stuck. Please fix these.

1. Name entry in bracket mode has no time limit, so if the player walks away nobody can ever join. Give it the same 25 seconds as the other name entry, shown on screen. If no letter was kept by then, drop that place and go back to attract. If at least one was kept, finish the name as the normal entry does.
2. When both players are away before a match, the wait restarts forever. After two waits of 20 seconds with nobody ready, end the bracket and go back to attract. Change the help line to say so.
3. If places are still open and nobody has pressed a button for 3 minutes, forget the half-filled bracket. Pressing a button starts a new one.
4. The operator cannot cancel a running bracket. Setting option 7 to off, or pressing 6 twice, must end it and go back to attract.

Add a test for each of the four. Everything must still work the same when the bracket is off. Run npm test and make every test pass. Finish with a short list of what you changed and anything you are unsure about.
