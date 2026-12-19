// Two players, one button each. Works with a keyboard, arcade buttons wired as keys,
// gamepads, or a touch screen split down the middle.
const KEYS = [
  ['KeyA', 'KeyS', 'KeyZ', 'KeyQ', 'ShiftLeft', 'ControlLeft', 'ArrowLeft'],
  ['KeyL', 'KeyK', 'KeyM', 'KeyP', 'ShiftRight', 'ControlRight', 'ArrowRight', 'Enter']
];
const PAD_LEFT = [4, 6, 12, 13, 14, 15, 8, 10]; // shoulder, trigger, d-pad, select, left stick
const PAD_RIGHT = [0, 1, 2, 3, 5, 7, 9, 11];     // face buttons, shoulder, trigger, start, right stick

export function makeInput(target, width) {
  const keys = [new Set(), new Set()], touch = new Map(), down = [false, false], since = [0, 0], fresh = [false, false];
  let any = 0;
  const side = code => KEYS[0].includes(code) ? 0 : KEYS[1].includes(code) ? 1 : -1;
  addEventListener('keydown', e => {
    const s = side(e.code);
    if (s < 0 || e.ctrlKey && e.shiftKey) return;
    e.preventDefault(); keys[s].add(e.code);
  });
  addEventListener('keyup', e => { const s = side(e.code); if (s >= 0) keys[s].delete(e.code); });
  addEventListener('blur', () => { keys[0].clear(); keys[1].clear(); touch.clear(); });
  const pos = e => (e.clientX / width()) < 0.5 ? 0 : 1;
  target.addEventListener('pointerdown', e => { e.preventDefault(); touch.set(e.pointerId, pos(e)); });
  const lift = e => touch.delete(e.pointerId);
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  addEventListener('contextmenu', e => e.preventDefault());

  function pads() {
    const out = [false, false];
    const list = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    const pressed = (p, i) => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4);
    if (list.length >= 2) {
      out[0] = list[0].buttons.some((_, i) => pressed(list[0], i));
      out[1] = list[1].buttons.some((_, i) => pressed(list[1], i));
    } else if (list.length === 1) {
      out[0] = PAD_LEFT.some(i => pressed(list[0], i));
      out[1] = PAD_RIGHT.some(i => pressed(list[0], i));
    }
    return out;
  }

  return {
    down, fresh, since, keys,
    // Call once a frame. fresh[s] is true on the frame a button goes down.
    poll(now) {
      const p = pads();
      for (let s = 0; s < 2; s++) {
        const d = keys[s].size > 0 || p[s] || [...touch.values()].includes(s);
        fresh[s] = d && !down[s];
        if (d !== down[s]) since[s] = now;
        down[s] = d;
        if (d) any = now;
      }
    },
    idleFor: now => (now - any) / 1000,
    held: (s, now) => down[s] ? (now - since[s]) / 1000 : 0
  };
}
