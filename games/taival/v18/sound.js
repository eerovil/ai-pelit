'use strict';

// The game's own six players in its memory: music, three for effects, two for cries.
const soundPlayers = [0x7300, 0x7340, 0x7380, 0x73d0, 0x6f70, 0x6fb0];
// Heard even when the game is fast-forwarded: menu, doors, hits, faints, experience.
const importantSounds = new Set([5, 8, 9, 241, 12, 13, 14, 16, 27]);

// Returns a function to call after each step. It sends what the game's players started, faded or stopped.
function soundWatch(engine, songs, send) {
  let internal = engine.internal;
  const { rom } = engine, numbers = new Map();
  for (let n = 346; n > 0; n--) numbers.set(rom.getUint32(songs-0x8000000+8*n,true),n);
  const word = at => internal.getUint32(at & 0x7fff,true), byte = at => internal.getUint8(at & 0x7fff);
  const seen = soundPlayers.map(() => ({ stopped:true }));
  let first = true;

  // The game writes a cry's commands in its memory.
  const cry = at => ({
    tone:word(at+4), tunes:[byte(at+0x12)-64,byte(at+0x19)-64].slice(0,byte(at)), vol:byte(at+0x1d),
    release:byte(at+0x26), pan:byte(at+0x28)-64, key:byte(at+0x2a), length:internal.getUint16((at+0x2e) & 0x7fff,true),
  });

  return (fast,current = engine) => {
    internal = current.internal;
    soundPlayers.forEach((at,order) => {
      const was = seen[order], song = word(at), clock = word(at+12);
      // At clock 0 the player has not begun yet, and still has the last song's loudness.
      const stopped = !song || !clock || word(at+4) >= 0x80000000;
      const started = !stopped && (song !== was.song || clock < was.clock || (order > 0 && was.stopped));
      if (!order) {
        const gain = stopped ? was.gain ?? 1 : byte(word(at+0x2c)+0x13)/64;
        if (started || stopped !== was.stopped || gain !== was.gain) {
          send({ music:{ song:started && song, gain, paused:stopped } });
        }
        was.gain = gain;
      } else if (started && !first) {
        const number = numbers.get(song);
        send(order > 3 ? { order, cry:cry(song), important:true, fast } :
          { order, song, tune:number >= 256, important:number >= 256 || importantSounds.has(number), fast });
      } else if (stopped && !was.stopped) send({ ended:order });
      was.stopped = stopped;
      if (!stopped) Object.assign(was,{ song, clock });
    });
    first = false;
  };
}

// Call from a tap. The game never waits for this, and any trouble only leaves it silent.
function startSound(engine, songs) {
  let watch = null;
  (async () => {
    const context = new AudioContext();
    document.addEventListener('visibilitychange',() => {
      (document.hidden ? context.suspend() : context.resume()).catch(() => {});
    });
    if (document.hidden) context.suspend().catch(() => {}); // the player left while the game was loading
    await context.audioWorklet.addModule('songs.js');
    const { buffer, byteOffset, byteLength } = engine.rom;
    const node = new AudioWorkletNode(context,'taival',{
      numberOfInputs:0, outputChannelCount:[2], processorOptions:{ rom:new Uint8Array(buffer,byteOffset,byteLength) },
    });
    node.connect(context.destination);
    watch = soundWatch(engine,songs,order => node.port.postMessage(order));
    watch(false); // a game that waits for a choice takes no step, and its music is on
  })().catch(() => {});
  return (fast,current) => {
    try { watch?.(fast,current); }
    catch { watch = null; }
  };
}
