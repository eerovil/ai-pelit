'use strict';

function walkingStick(element, wake, release) {
  let finger = null, aim = null, backX = 0;
  function reset() {
    finger = aim = null;
    backX = 0;
    element.style.removeProperty('--x');
    element.style.removeProperty('--y');
    release();
  }

  function move(event) {
    if (finger !== event.pointerId) return;
    const rect = element.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    const radius = Math.max(1, rect.width * 0.32);
    const length = Math.hypot(x, y);
    const scale = Math.max(radius, length);
    element.style.setProperty('--x', x * radius / scale + 'px');
    element.style.setProperty('--y', y * radius / scale + 'px');
    if (length < radius / 4) {
      aim = null;
      release();
      return;
    }
    const dx = Math.abs(x) < length*0.2 ? 0 : x, dy = Math.abs(y) < length*0.2 ? 0 : y;
    const pull = Math.hypot(dx,dy);
    aim = { x:dx/pull, y:dy/pull };
  }

  element.onpointerdown = event => {
    if (finger !== null || !wake()) return;
    finger = event.pointerId;
    element.setPointerCapture(finger);
    move(event);
  };
  element.onpointermove = move;
  element.onpointerup = element.onpointercancel = element.onlostpointercapture = event => {
    if (event.pointerId === finger) reset();
  };

  // The direction of the thumb, one long whatever its angle.
  function direction(free, passing, exitFacing) {
    if (finger !== null && ((!free && !passing) || element.hidden)) reset();
    // Sideways stairs turn us away from the return trip, sometimes only after the fade.
    if (exitFacing === 3) backX = 1;
    if (exitFacing === 4) backX = -1;
    if (!aim || backX*aim.x < Math.abs(aim.y)) backX = 0;
    return free && !backX ? aim : null;
  }
  return { direction, reset, get active() { return finger!==null; } };
}
