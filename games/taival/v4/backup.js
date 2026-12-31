'use strict';

// The original picture and its buttons, for screens that have no phone version.
function backupControls(engine) {
  const context = el('screen').getContext('2d');
  const image = context.createImageData(240,160), dots = new Uint32Array(image.data.buffer);
  let taps = [], steps = 0, gap = 0;

  for (const button of el('backup').querySelectorAll('button')) {
    button.onpointerdown = event => {
      button.setPointerCapture(event.pointerId);
      for (const tap of taps) tap.down = false;
      taps.push({ key:button.dataset.key, finger:event.pointerId, down:true });
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = event => {
      for (const tap of taps) if (tap.finger === event.pointerId) tap.down = false;
    };
  }

  // A press lasts at least four steps and two pass before the next, so the game sees each tap exactly once.
  function key() {
    if (gap) gap--;
    else if (taps.length) {
      if (taps[0].down || steps < 4) {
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
    draw() {
      engine.picture.forEach((dot,i) => { dots[i] = dot | 0xff000000; });
      context.putImageData(image,0,0);
    },
  };
}
