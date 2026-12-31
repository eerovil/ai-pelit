'use strict';

// Copies the original picture to a canvas, from the top down to the canvas's own height.
function originalPicture(engine, canvas) {
  const context = canvas.getContext('2d');
  const image = context.createImageData(240,canvas.height), dots = new Uint32Array(image.data.buffer);
  return () => {
    const picture = engine.picture;
    for (let i=0; i<dots.length; i++) dots[i] = picture[i] | 0xff000000;
    context.putImageData(image,0,0);
  };
}

// The original picture and its buttons, for screens that have no phone version.
function backupControls(engine) {
  let taps = [], held, steps = 0, gap = 0;

  for (const button of el('backup').querySelectorAll('button')) {
    button.onpointerdown = event => {
      button.setPointerCapture(event.pointerId);
      held = { key:button.dataset.key, finger:event.pointerId };
      taps.push(held);
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = event => {
      if (held?.finger === event.pointerId) held = null;
    };
  }

  // A press lasts at least four steps and two pass before the next, so the game sees each tap exactly once.
  function key() {
    if (gap) gap--;
    else if (taps.length) {
      if (taps[0] === held || steps < 4) {
        steps++;
        return taps[0].key;
      }
      taps.shift();
      steps = 0;
      gap = 1;
    }
    return null;
  }

  return {
    key,
    reset() {
      taps = [];
      steps = gap = 0;
    },
    draw:originalPicture(engine,el('screen')),
  };
}
