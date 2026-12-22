// Keyboard + mouse input. Arrow keys / WASD drive, Shift drift, Space item,
// M mute, R restart, Esc pause; mouse clicks drive menus and buttons.
// Continuous keys (held) and one-shot actions (sticky until consumed) are kept
// separate so an action can't be missed between the keypress and a frame.
export function createInput(element) {
  const held = new Set();
  const pending = new Set();
  const clicks = [];

  const CONTINUOUS = new Set(['up', 'down', 'left', 'right', 'drift']);
  const keyMap = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
    ShiftLeft: 'drift', ShiftRight: 'drift',
    Space: 'item', KeyM: 'mute', KeyR: 'restart', Escape: 'pause',
    Enter: 'start', NumpadEnter: 'start',
  };

  function keydown(event) {
    const name = keyMap[event.code];
    if (name === undefined) return;
    if (CONTINUOUS.has(name)) {
      held.add(name);
      event.preventDefault();
    } else {
      pending.add(name);
      if (name === 'up' || name === 'down' || name === 'left' || name === 'right' || name === 'drift') {
        event.preventDefault();
      }
    }
  }
  function keyup(event) {
    const name = keyMap[event.code];
    if (name === undefined) return;
    if (CONTINUOUS.has(name)) held.delete(name);
  }
  function pointerdown(event) {
    clicks.push({ x: event.clientX, y: event.clientY });
    event.preventDefault();
  }

  element.addEventListener('pointerdown', pointerdown);
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', () => { held.clear(); pending.clear(); });

  return {
    down(name) { return held.has(name); },
    pressed(name) { return pending.has(name); },
    consume(name) { pending.delete(name); },
    takeClicks() { const out = clicks; clicks.length = 0; return out; },
    endFrame() { /* one-shot actions persist until consumed */ },
  };
}
