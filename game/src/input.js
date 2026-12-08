// Keyboard and mouse input for Floodlight Cup v2.
// The whole game is WASD + Space + X (plus P pause, M mute, R rematch).
// Space is special: the loop needs to know both the edge (pressed this frame)
// and whether it is still held (charge / aim ribbon), so the held set is
// exposed alongside the edge-triggered action bitmask.

export const ACTION_SHOOT = 1; // Space pressed this frame (edge)
export const ACTION_PASS = 2; // X pressed this frame (edge), or a click
export const ACTION_CONFIRM = 4; // Enter / R
export const ACTION_PAUSE = 8; // P / Escape
export const ACTION_MUTE = 16; // M

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let pointer = null;

  function onKeyDown(event) {
    if (MOVE_KEYS[event.code]) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      if (!event.repeat) actions |= ACTION_SHOOT;
      held.add('Space');
      event.preventDefault();
    } else if (event.code === 'KeyX') {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (event.code === 'Enter' || event.code === 'KeyR') {
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
    if (event.code === 'Space') held.delete('Space');
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    actions |= ACTION_PASS;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** The current movement vector, normalised, in pitch coordinates. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (!MOVE_KEYS[code]) continue;
        const [dx, dy] = MOVE_KEYS[code];
        x += dx;
        y += dy;
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    /** True while Space is held down (charge the shot, bend the ribbon). */
    shootHeld() {
      return held.has('Space');
    },
    /** The actions pressed since the last call; reading them clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Where the pointer last pressed, in canvas pixels, if it pressed at all. */
    takePointer() {
      const taken = pointer;
      pointer = null;
      return taken;
    },
  };
}
