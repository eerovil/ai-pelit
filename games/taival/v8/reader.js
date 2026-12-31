'use strict';

function gameReader(engine, language) {
  const table = taivalAddresses[language];
  const { work, internal, rom } = engine;
  const byte = p => work.getUint8(p);
  const half = p => work.getUint16(p, true);
  const word = p => work.getUint32(p, true);
  const iw = p => internal.getUint32(p, true);
  const letter = c => {
    if (c >= 187 && c <= 238) return String.fromCharCode(c + (c < 213 ? -122 : -116));
    if (c >= 161 && c <= 186) return "0123456789!?.-·…“”‘'♂♀¥,×/"[c-161];
    if (c >= 240 && c <= 246) return ':ÄÖÜäöü'[c-240];
    return ({ 27:'é', 45:'&', 46:'+', 91:'%', 250:' ', 251:' ', 254:' ' })[c] || ' ';
  };
  function read(p) {
    if (p >>> 24 === 8) return rom.getUint8(p & 0xffffff);
    if (p >>> 24 === 2) return byte(p & 0xffffff);
    if (p >>> 24 === 3) return internal.getUint8(p & 0xffffff);
    throw Error('address');
  }
  function text(p, length) {
    let result = '';
    for (let i = 0; i < length; i++) {
      const c = read(p+i);
      if (c === 255) break;
      if (c === 252) {
        const code = read(p+(++i));
        i += [0,1,1,1,3,1,1,0,1,0,0,2,1,1,1,0,2,1,1,1,1][code] || 0;
      } else result += letter(c);
    }
    return result.replace(/\s+/g,' ').trim();
  }

  const fading = () => !!(byte(0x37abf)&128);

  function task(callback, last = callback) {
    for (let i = 0x5090; i < 0x5310; i += 40) {
      if (internal.getUint8(i+4) === 1 && iw(i) >= callback && iw(i) <= last) return i;
    }
  }

  function naming() {
    const base = word(0x3998c) - 0x2000000;
    if (byte(base+0x1e10) !== 2) return {};
    const page = byte(base+0x1e22), cols = page ? 8 : 6;
    const sprite = 0x2063c + byte(base+0x1e23)*68;
    const x = half(sprite+46), y = half(sprite+48);
    if (page > 2 || x > cols || y > 3) throw Error('keyboard');
    const letters = Array.from({ length:4*cols }, (_,i) =>
      letter(read(table.letters+(2-page)*32+Math.floor(i/cols)*8+i%cols)));
    return { prompt:'name', name:text(0x2001800+base,10), letters, page, cols, x, y };
  }

  function fighter(i) {
    const p = 0x23be4 + 88*i, species = half(p);
    if (!species || species > 411 || !half(p+44)) return null;
    const moves = [];
    for (let j = 0; j < 4; j++) {
      const id = half(p+12+j*2);
      if (id > 354) throw Error('move');
      if (id) moves.push({ name:text(table.attacks+13*id,13), pp:byte(p+36+j) });
    }
    return { species, name:text(0x2000030+p,11), hp:half(p+40), max:half(p+44), level:byte(p+42), moves };
  }

  function field() {
    const save = iw(0x5008)-0x2000000;
    const group = byte(save+4), map = byte(save+5);
    const locked = internal.getUint8(0xf9c);
    const free = !locked && !byte(0x3707e) && !fading();
    const outcome = byte(0x23e8a);
    const result = free && group === 4 && map === 3 && [1,2].includes(outcome) ? outcome : 0;
    const actor = byte(0x3707d);
    if (actor >= 16) throw Error('actor');
    const p = 0x36e38+36*actor;
    return { field:true, group, map, x:half(p+16)-7, y:half(p+18)-7, actor, result,
      facing:byte(p+24)&15, stationary:!byte(0x3707a) && !byte(0x3707b), free:free && !result };
  }

  let message = '', loaded = false;
  function dialogue(recover = false) {
    for (let i = 0x20034; i < 0x204b4; i += 36) {
      const end = word(i);
      if ((!recover && !byte(i+27)) || !end || (end >>> 24) < 2) continue;
      const state = byte(i+28);
      if (![2,3,8].includes(end >>> 24)) continue;
      let start = end;
      if (recover && read(start-1) === 255) start--;
      while (start > end-320 && (start & 0xffffff)) {
        const c = read(start-1);
        if (c === 255 || (start < end && (c === 250 || c === 251))) break;
        start--;
      }
      const line = text(start,end-start);
      if (line) {
        message = line;
        if (recover) return;
      }
      if ([1,2,3].includes(state)) return end;
    }
  }

  // Text still arriving. States 1-3 wait for a press, 6 is a timed pause, and an old message stays in an inactive printer.
  function printing() {
    for (let i = 0x20034; i < 0x204b4; i += 36) {
      if (byte(i+27) && ![1,2,3,6].includes(byte(i+28))) {
        work.setUint8(i+30,0); // no wait before the next letter, for phones that cannot run much faster
        return true;
      }
    }
    return false;
  }

  function inspect() {
    const cb = iw(0x30f4);
    if (table.transitions.has(cb)) return { fast:true };
    let scene;
    try { scene = look(cb); }
    catch { return { strange:true }; }
    scene.held = !!internal.getUint16(0x311c,true);
    scene.waits = table.waits.some(callback => task(callback)) ||
      (scene.battle && word(0x23bc8)&1 && table.choices.includes(iw(0x4fe0)));
    scene.fast = scene.advance || (!scene.free && !scene.prompt && !scene.result &&
      (printing() || scene.battle || fading() || !!task(...table.doors)));
    return scene;
  }

  function look(cb) {
    if (cb === table.intro || cb === table.title) return { advance:true };
    if (cb === table.name) return naming();
    if (cb === table.bag || cb === table.party || cb === table.itemPc) {
      const deposit = cb === table.bag && byte(0x3ad00) === 3;
      const scene = { battle:cb !== table.itemPc && !deposit };
      const save = iw(0x5008)-0x2000000;
      if (dialogue() || task(table.withdrawn) || task(table.deposited)) {
        return { ...scene, prompt:'continue', message };
      }
      if (fading() || task(table.pcOn)) return scene;
      if (task(table.itemList)) return { prompt:'items', potion:half(save+0x298) === 13 };
      if (task(table.itemChoice)) return { prompt:'withdraw' };
      if (task(table.partyInput)) return { ...scene, prompt:'party', healing:byte(0x3b0ab) === 3 };
      if (task(table.bagInput)) return { ...scene, prompt:'bag', potion:half(save+0x310) === 13 };
      if (task(table.useItem)) return { ...scene, prompt:'use' };
      return scene;
    }
    if (![table.field,table.story,table.battle].includes(cb)) throw Error('scene');
    const scene = cb === table.field ? field() : {};
    if (scene.free || scene.result) {
      message = '';
      loaded = true;
      return scene;
    }
    if (cb === table.battle) {
      scene.battle = true;
      const page = byte(0x23fe2);
      const instruction = word(0x23d74);
      if ((page === 6 || page === 8) && instruction >>> 24 === 8 && read(instruction) === 0x6c) {
        const stats = Array.from({length:6},(_,i) => half(0x242dc+2*i));
        return { battle:true, prompt:'level', page, stats };
      }
      const controller = iw(0x4fe0);
      if (word(0x23bc8)&1 && [table.action,table.moves].includes(controller)) {
        scene.prompt = controller === table.action ? 'action' : 'moves';
        scene.cursor = byte(scene.prompt === 'action' ? 0x23ff8 : 0x23ffc);
        if (scene.cursor > 3) throw Error('cursor');
        message = '';
        return scene;
      }
    }
    if (cb === table.story && (task(table.guide) || task(table.prologue))) return { advance:true };
    const pic = task(table.picture);
    if (pic) scene.picture = internal.getUint16(pic+10,true);
    const wait = dialogue();
    // A save made in the middle of a talk: its text is no longer being printed. Later on that text would be an old one.
    if (!message && !wait && !loaded) dialogue(true);
    loaded = true;
    scene.message = message;
    if (wait || (scene.field && !internal.getUint8(0xea8) && internal.getUint8(0xeb1) === 2 &&
        iw(0xeb4) === table.wait && internal.getUint8(0xf9c))) {
      scene.prompt = 'continue';
      return scene;
    }
    if (task(table.pc)) scene.prompt = 'pc';
    if (task(table.storage)) scene.prompt = 'storage';
    const yes = task(table.yes);
    if (yes && internal.getUint16(yes+12,true) >= 5 || task(table.confirm)) scene.prompt = 'yes';
    if (task(table.gender)) scene.prompt = 'gender';
    if (task(table.rival)) {
      scene.prompt = 'rival';
      scene.names = Array.from({ length:4 }, (_,i) =>
        text(rom.getUint32(table.rivals-0x8000000+4*i,true),10));
    }
    if (scene.prompt) {
      scene.cursor = byte(0x3ade6);
      if (scene.cursor > byte(0x3ade8)) throw Error('choice');
    }
    return scene;
  }
  return { inspect, fighter, table };
}
