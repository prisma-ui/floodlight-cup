// Keyboard and mouse input, read once per frame as a movement vector plus the
// edge-triggered actions (shoot, pass, confirm, pause, mute) the loop consumes.

export const ACTION_SHOOT = 1;
export const ACTION_PASS = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;
export const ACTION_MUTE = 16;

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
      actions |= ACTION_SHOOT;
      event.preventDefault();
    } else if (event.code === 'KeyX') {
      actions |= ACTION_PASS;
    } else if (event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_CONFIRM;
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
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
        const [dx, dy] = MOVE_KEYS[code];
        x += dx;
        y += dy;
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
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
