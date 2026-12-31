'use strict';

const Cartridge = (() => {
  const size = 16 * 1024 * 1024;
  const hashes = {
    en: '3d0c79f1627022e18765766f6cb5ea067f6b5bf7dca115552189ad65a5c3a8ac',
    fi: '8dd9d9bae309208edc374e8b359f4fab38c78fa36d81a1b7dd56fa3e76eb4aad',
    patch: 'a7b55a408e9347acb4d7b254aa168556e690c70c2baa3fd72ec1d1ef80a6b401',
  };

  async function verify(bytes, kind) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
    if (hash !== hashes[kind]) throw Error(kind === 'en' ? 'file' : 'patch');
  }

  // This BPS uses only reads from the player's file. Reject literal data and target copies.
  function translate(source, patch) {
    const end = patch.length - 12;
    let pos = 4;
    function number() {
      let value = 0;
      for (let scale = 1; scale <= 2 ** 28 && pos < end; scale *= 128) {
        const byte = patch[pos++];
        value += (byte & 127) * scale;
        if (byte & 128) return value;
        value += scale * 128;
      }
      throw Error('patch');
    }

    if (String.fromCharCode(...patch.subarray(0, 4)) !== 'BPS1' ||
        number() !== source.length || number() !== source.length || number() !== 0) throw Error('patch');
    const output = new Uint8Array(source.length);
    let cursor = 0, offset = 0;
    while (pos < end) {
      const action = number();
      const count = Math.floor(action / 4) + 1;
      if (action & 1 || cursor + count > output.length) throw Error('patch');
      let from = cursor;
      if (action & 2) {
        const delta = number();
        from = offset + (delta & 1 ? -1 : 1) * Math.floor(delta / 2);
        if (from < 0 || from + count > source.length) throw Error('patch');
        offset = from + count;
      }
      output.set(source.subarray(from, from + count), cursor);
      cursor += count;
    }
    if (cursor !== output.length) throw Error('patch');
    return output;
  }

  async function open(file, language) {
    if (file?.size !== size) throw Error('file');
    const source = new Uint8Array(await file.arrayBuffer());
    await verify(source, 'en');
    if (language === 'en') return source;
    if (language !== 'fi') throw Error('language');
    const response = await fetch('fi.bps');
    if (!response.ok) throw Error('patch');
    const patch = new Uint8Array(await response.arrayBuffer());
    await verify(patch, 'patch');
    const translated = translate(source, patch);
    await verify(translated, 'fi');
    return translated;
  }

  return { open, translate };
})();
