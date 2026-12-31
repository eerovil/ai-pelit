'use strict';

function walkingStick(element, wake, release) {
  let finger = null, dx = 0, dy = 0, balance = 0, last;
  function reset() {
    dx = dy = balance = 0;
    last = null;
    finger = null;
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
      dx = dy = balance = 0;
      last = null;
      release();
      return;
    }
    const nextX = Math.abs(x) < length * 0.2 ? 0 : x / scale;
    const nextY = Math.abs(y) < length * 0.2 ? 0 : y / scale;
    if (Math.sign(dx) !== Math.sign(nextX) || Math.sign(dy) !== Math.sign(nextY)) {
      balance = 0;
      last = null;
    }
    dx = nextX;
    dy = nextY;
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

  function direction({ x, y, free }) {
    if (!free || element.hidden) {
      if (finger !== null) reset();
      return null;
    }
    if (!dx && !dy) return null;
    const share = Math.abs(dx) / (Math.abs(dx) + Math.abs(dy));
    // Advance the diagonal only on an accepted square, never on a turn or a redraw.
    if (last && (last.x !== x || last.y !== y)) {
      balance += last.share - Number(last.horizontal);
    }
    const horizontal = !dy || (dx !== 0 && balance + share >= 0.5);
    last = { x, y, horizontal, share };
    if (horizontal) return dx < 0 ? 'left' : 'right';
    return dy < 0 ? 'up' : 'down';
  }
  return { direction, reset };
}
