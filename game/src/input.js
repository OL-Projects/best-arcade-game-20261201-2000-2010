// Signal Keeper — input: keyboard (arrow keys / A D / Space) and mouse/touch.
// This file turns raw browser events into one small object the simulation reads
// each frame: {axis, aimX, actionPressed}. It never touches world state itself.

export function createInput(target) {
  const state = { left: false, right: false, aimX: null, actionPressed: false, actionQueued: false };

  const keydown = (event) => {
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') state.left = true;
    if (event.code === 'ArrowRight' || event.code === 'KeyD') state.right = true;
    if (event.code === 'Space') { state.actionQueued = true; event.preventDefault(); }
  };
  const keyup = (event) => {
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') state.left = false;
    if (event.code === 'ArrowRight' || event.code === 'KeyD') state.right = false;
  };
  const pointerMove = (event) => {
    const rect = target.getBoundingClientRect();
    const scaleX = target.width / rect.width;
    state.aimX = (event.clientX - rect.left) * scaleX;
  };
  const pointerDown = () => { state.actionQueued = true; };
  const pointerLeave = () => { state.aimX = null; };

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  target.addEventListener('pointermove', pointerMove);
  target.addEventListener('pointerdown', pointerDown);
  target.addEventListener('pointerleave', pointerLeave);

  return {
    /** Read once per frame: consumes the queued action press (same-frame restart). */
    sample() {
      const axis = (state.right ? 1 : 0) - (state.left ? 1 : 0);
      const pressed = state.actionQueued;
      state.actionQueued = false;
      return { axis, aimX: state.left || state.right ? null : state.aimX, actionPressed: pressed };
    },
    dispose() {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      target.removeEventListener('pointermove', pointerMove);
      target.removeEventListener('pointerdown', pointerDown);
      target.removeEventListener('pointerleave', pointerLeave);
    },
  };
}
