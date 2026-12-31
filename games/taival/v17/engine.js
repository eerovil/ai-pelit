'use strict';

async function startEngine(rom, battery) {
  const { default: create } = await import('../../../lib/mgba-2/core.mjs');
  const core = await create();
  const heap = core.HEAPU8;
  const flash = heap.subarray(core._battery(), core._battery() + 0x20000);
  const state = heap.subarray(core._snapshot(), core._snapshot() + 0x61000);
  if (rom.length !== 0x1000000 || (battery && battery.length !== flash.length)) throw Error('size');
  heap.set(rom, core._cartridge());
  if (battery) flash.set(battery);
  else flash.fill(255);
  if (!core._boot()) throw Error('boot');

  function region(id, length) {
    const start = core._region(id, length);
    if (!start) throw Error('memory');
    return new DataView(heap.buffer, start, length);
  }

  const keys = ['a', 'b', 'select', 'start', 'right', 'left', 'up', 'down', 'r', 'l'];
  return {
    rom: new DataView(rom.buffer, rom.byteOffset, rom.byteLength),
    work: region(2, 0x40000),
    internal: region(3, 0x8000),
    video: region(6, 0x18000),
    picture: new Uint32Array(heap.buffer, core._picture(), 240*160),
    tick(key = null, draw = false) {
      const index = keys.indexOf(key);
      if (key !== null && index < 0) throw Error('key');
      return core._tick(key === null ? 0 : 1 << index, draw);
    },
    battery: () => flash.slice(),
    freeze() {
      if (!core._freeze()) throw Error('freeze');
      return state.slice();
    },
    restore(bytes) {
      if (!(bytes instanceof Uint8Array) || bytes.length !== state.length) throw Error('size');
      state.set(bytes);
      if (!core._restore()) throw Error('restore');
    },
  };
}
