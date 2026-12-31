'use strict';

function gameReader(engine, language, side) {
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
    return ({ 27:'é', 45:'&', 46:'+', 91:'%' })[c] || ' ';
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

  // Menu words exist only as dots in the game's window: match them with its own font, column by column from the left.
  let shapes;
  function glyphs() {
    const found = new Map();
    for (let c = 1; c < 256; c++) {
      if (letter(c) === ' ') continue;
      let dots = '';
      for (let x = 0; x < 16; x++) for (let y = 0; y < 14; y++) {
        const at = table.font-0x8000000+64*c+32*(y>>3)+16*(x>>3)+2*(y&7);
        dots += (rom.getUint16(at,true)>>(14-2*(x&7))&3)%3; // 1 ink, 2 its shadow
      }
      dots = dots.replace(/^(0{14})+|(0{14})+$/g,'');
      if (dots && !found.has(dots)) found.set(dots,letter(c));
    }
    return [...found].sort((a,b) => b[0].length-a[0].length);
  }

  function dots(p, left, right, top) {
    const width = byte(p+3), tiles = word(p+8);
    let result = '';
    for (let x = left; x < right; x++) for (let y = top; y < top+14; y++) {
      const value = y < 8*byte(p+4) ? read(tiles+32*((y>>3)*width+(x>>3))+4*(y&7)+(x>>1&3)) : 0;
      result += (value>>4*(x&1)&15).toString(16);
    }
    return result;
  }

  function words(picture, paper) {
    const inks = [...new Set(picture)].filter(c => c !== paper);
    if (inks.length > 2) throw Error('words');
    for (const [ink,shade] of [inks,inks.toReversed()]) {
      const row = picture.replace(/./g,c => c === ink ? 1 : c === shade ? 2 : 0);
      let result = '', gap = 0;
      for (let i = 0; i < row.length;) {
        if (/^0{14}/.test(row.slice(i,i+14))) {
          gap++;
          i += 14;
          continue;
        }
        const shape = shapes.find(([dots]) => row.startsWith(dots,i));
        if (!shape) { result = ''; break; }
        result += (gap > 4 && result ? ' ' : '')+shape[1];
        gap = 0;
        i += shape[0].length;
      }
      if (result) return result;
    }
    throw Error('words');
  }

  let window, labels;
  function menu() {
    const [left,top,cursor,min,max,id,,,height] = Array.from({ length:9 },(_,i) => byte(0x3ade4+i));
    const p = 0x204b4+12*id, right = 8*byte(p+3);
    if (id > 31 || min || cursor > max || max > 15) throw Error('menu');
    const paper = dots(p,0,1,0)[0];
    if (!dots(p,left,left+8,top+cursor*height).replaceAll(paper,'')) throw Error('arrow');
    const tiles = word(p+8)-0x2000000;
    let sum = [left,top,max,id,height,tiles].join();
    for (let i = 0, n = 0; i < 32*byte(p+3)*byte(p+4); i += 4) {
      n = Math.imul(n,31)+word(tiles+i)|0;
      if (i%2048 === 0) sum += ','+n;
      if (i+4 === 32*byte(p+3)*byte(p+4)) sum += ','+n;
    }
    if (window !== sum) {
      shapes ??= glyphs();
      labels = Array.from({ length:max+1 },(_,i) => words(dots(p,left+8,right,top+i*height),paper).replace(/^HEITÄ PO$/,'HEITÄ POIS')); // cut short by the game's own narrow box
      window = sum;
    }
    return { prompt:'menu', cursor, labels };
  }

  const thing = id => {
    if (id > 374) throw Error('thing');
    return table.things-0x8000000+44*id;
  };
  const price = id => rom.getUint16(thing(id)+16,true);
  const save = () => iw(0x5008)-0x2000000;
  const secret = () => word(iw(0x500c)-0x2000000+0xf20);

  // Every list of the game keeps its rows and its cursor in the same kind of record.
  function list(cb) {
    const p = task(table.listData)+8, rows = iw(p)-0x2000000;
    let length = internal.getUint16(p+12,true);
    const cursor = internal.getUint16(p+24,true)+internal.getUint16(p+26,true);
    if (!length || length > 64 || cursor >= length) throw Error('list');
    const pocket = cb === table.bag ? half(0x3ad02) : { [table.tmCase]:3, [table.berries]:4 }[cb];
    const slots = cb === table.itemPc ? save()+0x298 : pocket !== undefined && word(0x3988c+8*pocket)-0x2000000;
    if (slots || word(rows+8*length-4) === 0xfffffffe) length--; // the last row only closes the list, as Back does
    const names = Array.from({ length },(_,i) => {
      const label = text(word(rows+8*i),40);
      if (cb === table.buy) return label+' · '+price(word(rows+8*i+4))+' ¥';
      const count = slots && half(slots+4*i+2)^(cb === table.itemPc ? 0 : secret()&0xffff);
      return label+(count > 1 ? ' × '+count : '');
    });
    return { prompt:'list', labels:names, cursor, pocket:cb === table.bag ? pocket : null,
      money:cb === table.buy ? (word(save()+0x290)^secret())>>>0 : null };
  }

  function amount(p) {
    const buying = iw(p) === table.buyAmount;
    return { prompt:'amount', count:internal.getUint16(p+(buying ? 10 : 24),true),
      most:buying ? half(0x39948) : internal.getUint16(p+12,true) };
  }

  function partyMember(p) {
    const id = word(p), sick = word(p+80);
    const block = id%24 < 6 ? 0 : [1,1,2,3,2,3][id%24%6];
    const species = (word(p+32+12*block)^id^word(p+4))&0xffff;
    if (species > 411) throw Error('species');
    return { species:byte(p+19)&4 ? 412 : species, name:text(0x2000008+p,10), level:byte(p+84),
      hp:half(p+86), max:half(p+88), sick:ailment(sick) };
  }

  function party() {
    if (byte(0x3b0a8)>>4&3) throw Error('team');
    const cursor = byte([8,10].includes(byte(0x3b0ab)) ? 0x3b0aa : 0x3b0a9);
    const team = Array.from({ length:byte(0x24029) },(_,i) => {
      return partyMember(0x24284+100*i);
    });
    return { prompt:'party', team, cursor:Math.min(cursor,team.length), moving:byte(0x3b0ab) === 8 };
  }

  // The teller of a creature's state: 0 fine, then asleep, poisoned, burned, frozen, paralysed.
  const ailment = value => value&7 ? 1 : value&0x88 ? 2 : value&16 ? 3 : value&32 ? 4 : value&64 ? 5 : 0;

  // A fifth move: four old ones, and Back keeps them. The Move Deleter asks the same with no new move, and only it
  // can take a field move away.
  function forget() {
    const p = word(0x3b140)-0x2000000, state = byte(p+0x3288);
    if (![2,3,4].includes(state)) return {};
    const added = half(p+0x3260);
    const labels = Array.from({ length:4 },(_,i) => {
      const id = half(p+0x3258+2*i);
      return !id || added && [15,19,57,70,127,148,249,291].includes(id) ? '' : text(table.attacks+13*id,13);
    });
    return { prompt:'forget', labels, cursor:byte(0x3b16d), held:state !== 2,
      message:added ? text(table.attacks+13*added,13) : '' };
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
    if (side===1) {
      const index = half(0x23bce+2*i);
      if (index>=6) return null;
      const mon = partyMember((i===side ? 0x24284 : 0x2402c)+100*index);
      const choices = 0x22bc4+512*i;
      mon.moves = [];
      if (byte(choices)===20) {
        for (let j=0;j<4;j++) {
          const id = half(choices+4+2*j);
          if (id) mon.moves.push({ name:text(table.attacks+13*id,13), pp:byte(choices+12+j) });
        }
      }
      return mon.max ? mon : null;
    }
    const p = 0x23be4 + 88*i, species = half(p);
    if (!species || species > 411 || !half(p+44)) return null;
    const moves = [];
    for (let j = 0; j < 4; j++) {
      const id = half(p+12+j*2);
      if (id > 354) throw Error('move');
      if (id) moves.push({ name:text(table.attacks+13*id,13), pp:byte(p+36+j) });
    }
    return { species, name:text(0x2000030+p,11), sick:ailment(word(p+76)), hp:half(p+40), max:half(p+44), level:byte(p+42), moves };
  }

  // The original's health box is three sprites that know each other. Leftovers of an earlier battle do not match.
  function healthbox(i) {
    const id = internal.getUint8(0x4ff0+i), at = sprite => 0x2063c+68*sprite;
    if (id >= 64) return null;
    const ids = [id,half(at(id)+6),half(at(id)+56)];
    const match = new Set(ids).size === 3 &&
      ids.every((s,part) => s < 64 && byte(at(s)+62)&1 && (!part || half(at(s)+56) === id));
    return match ? ids.map(at) : null;
  }

  // Leaves the original's health boxes out of the next picture. The game makes this drawing list anew on every step.
  // Two against two keeps the original's four boxes.
  const pairs = () => byte(0x23bcc) > 2;
  function hideBoxes() {
    if (pairs()) return;
    const tiles = [0,1].flatMap(i => healthbox(i) || []).map(p => half(p+4)&1023);
    for (let p = 0x3128; p < 0x3528; p += 8) {
      const tile = internal.getUint16(p+4,true)&1023;
      if (tiles.some(first => tile >= first && tile <= first+8)) internal.setUint16(p,0x2a0,true);
    }
  }

  // What our own health box shows: the health follows the original's moving bar and stays at its end.
  const drained = [];
  function box(i) {
    const mon = fighter(i), parts = healthbox(i);
    if (!mon || !parts || pairs() || byte(parts[0]+62)&4) {
      drained[i] = null;
      return null;
    }
    const p = word(word(0x24018)-0x2000000+12)-0x2000000+20*i;
    const max = word(p+4), old = word(p+8), now = work.getInt32(p+16,true);
    if (now > 0 && max === mon.max && old === mon.hp) {
      const end = Math.max(0,Math.min(max,old-work.getInt32(p+12,true)));
      drained[i] = { old, end };
      const hp = Math.round(max < 48 ? now/256 : now); // short bars count in parts of a point
      return { ...mon, hp:Math.max(Math.min(old,end),Math.min(Math.max(old,end),hp)) };
    }
    if (drained[i]?.old !== mon.hp) drained[i] = null;
    return drained[i] ? { ...mon, hp:drained[i].end } : mon;
  }

  function field() {
    const group = byte(save()+4), map = byte(save()+5);
    const free = !internal.getUint8(0xf9c) && !byte(0x3707e) && !fading();
    const actor = byte(0x3707d), place = byte(0x36e10)-88;
    if (actor >= 16) throw Error('actor');
    const p = 0x36e38+36*actor;
    return { field:true, group, map, x:half(p+16)-7, y:half(p+18)-7, actor, free,
      busy:!free && !!task(table.push), // a boulder on the move: the thumb may stay down
      place:place >= 0 && place < 109 ? text(rom.getUint32(table.places-0x8000000+4*place,true),30) : '',
      facing:byte(p+24)&15, stationary:!byte(0x3707a) && !byte(0x3707b),
      rolling:byte(0x37080) === 2 }; // a bicycle on a slope
  }

  let message = '', loaded = false;
  function dialogue(recover = false) {
    // Where the game puts together what it says: while walking, in a battle and when using an item.
    const starts = [0x2021d18,0x202298c,word(0x3b098)+0xbc];
    for (let i = 0x20034; i < 0x204b4; i += 36) {
      const end = word(i);
      if ((!recover && !byte(i+27)) || ![2,3,8].includes(end >>> 24)) continue;
      let start = end;
      if (recover && read(start-1) === 255) start--;
      while (start > end-320 && !starts.includes(start) && (start & 0xffffff)) {
        const c = read(start-1);
        if (c === 255 || (start < end && (c === 250 || c === 251))) break;
        start--;
      }
      const line = text(start,end-start);
      if (line) {
        message = line;
        if (recover) return;
      }
      if ([1,2,3].includes(byte(i+28))) return end;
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
    if (table.transitions.includes(cb)) return { fast:true, passing:true };
    let scene;
    try { scene = look(cb); }
    catch { return { strange:true }; }
    scene.held ||= !!internal.getUint16(0x311c,true);
    scene.waits = table.waits.some(callback => task(callback)) ||
      (scene.battle && chooser(table.target) !== undefined);
    scene.pairs = pairs();
    scene.whole = scene.pairs || !!(word(0x22b4c)&128); // the original's own boxes stay: two against two, and the safari
    const active = word(0x23bc8)&15, instruction = word(0x23d74);
    // The battle's own picture, without a question or a list the original draws on it, or the fade to the bag and team.
    scene.stage = cb === table.battle && !(fading() && active && !byte(0x37ee1)) &&
      !(instruction>>>24 === 8 && [0x5a,0x5b,0x67,0x6c,0xf3].includes(read(instruction)));
    const passing = !scene.free && !scene.prompt, typing = passing && printing();
    scene.moves = !!(passing && !typing && ((scene.stage && active) || (scene.field && task(0x08083bd1)))); // an animation to watch
    scene.fast = scene.advance || (passing && !scene.moves &&
      (typing || scene.battle || scene.screen || fading() || !!task(...table.doors)));
    if (scene.field && passing && !typing && !scene.message) {
      scene.stairsOut = !!(task(table.stairsOut) || task(table.doors[1]));
      scene.passing = scene.fast || scene.stairsOut || !!task(table.stairsIn);
    }
    return scene;
  }

  function look(cb) {
    if (cb === table.intro || cb === table.title) return { advance:true };
    if (byte(0x3adfa) > 1) throw Error('scene'); // the game replays the last events after its own menu's "continue"
    if (cb === table.name) return naming();
    if (cb === table.moveScreen) {
      if (!task(table.forget)) throw Error('scene');
      return { screen:true, ...!fading() && forget() };
    }
    const screens = [table.using,table.bag,table.party,table.itemPc,table.buy,table.tmCase,table.berries];
    if (![table.field,table.story,table.battle,...screens].includes(cb)) throw Error('scene');
    const scene = cb === table.field ? field() : {};
    if (scene.free) {
      message = '';
      loaded = true;
      return scene;
    }
    scene.screen = screens.includes(cb);
    scene.battle = cb === table.battle || (scene.screen && !!(internal.getUint8(0x3529)&2));
    if (cb === table.battle) {
      const page = byte(0x23fe2), code = word(0x23d74);
      const instruction = code >>> 24 === 8 ? read(code) : 0;
      if ((page === 6 || page === 8) && instruction === 0x6c) {
        const stats = Array.from({length:6},(_,i) => half(0x242dc+2*i));
        return { battle:true, prompt:'level', page, stats };
      }
      for (const prompt of ['actions','safari','moves']) {
        const battler = chooser(...[table[prompt]].flat());
        if (battler === undefined) continue;
        scene.prompt = prompt;
        scene.battler = battler;
        if (prompt === 'safari') scene.balls = byte(0x39994);
        scene.cursor = byte((prompt === 'moves' ? 0x23ffc : 0x23ff8)+battler);
        if (scene.cursor > 3) throw Error('cursor');
        message = '';
        return scene;
      }
      if (([0x67,0xf3].includes(instruction) && byte(0x23e82) === 1) ||
          ([0x5a,0x5b].includes(instruction) && byte(0x23fe3) === 1)) {
        dialogue();
        return { ...scene, message, prompt:'yes', cursor:byte(0x23e83) };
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
    const used = table.used.some(([callback,step]) =>
      task(callback) && half(iw(task(callback)+8)-0x2000000+0x92) === step);
    if (wait || used || (!printing() && !internal.getUint16(0xfc6,true) && table.presses.some(callback => task(callback))) ||
        (scene.field && !internal.getUint8(0xea8) && internal.getUint8(0xeb1) === 2 &&
        iw(0xeb4) === table.wait && internal.getUint8(0xf9c))) {
      scene.prompt = 'continue';
      if (!message && scene.screen) scene.message = text(0x2021d18,200);
      return scene;
    }
    if (fading() || task(table.pcOn)) return scene;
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
      return scene;
    }
    const saving = table.saving.includes(iw(0xfa4)), start = task(table.startTask);
    const amounts = [...table.amounts,table.buyAmount].map(callback => task(callback)).find(Boolean);
    if (amounts) return { ...scene, ...amount(amounts), ...item(cb,amounts) };
    if (table.lists.some(callback => task(callback))) {
      message = '';
      return { ...scene, message, ...list(cb) };
    }
    if (cb === table.party && task(table.partyInput)) {
      message = '';
      return { ...scene, message, ...party() };
    }
    const asking = table.menus.map(callback => task(callback)).find(Boolean);
    if (asking || (start && word(0x370f0) === table.startMenu) ||
        ((start || task(table.saveTask)) && saving)) {
      const multi = task(table.multi);
      Object.assign(scene,menu(),{ stuck:!!multi && !!internal.getUint16(multi+16,true) });
      if (!message) Object.assign(scene,cb === table.party ? { message:party().team[party().cursor]?.name } : item(cb,asking));
    }
    return scene;
  }

  // Which of the player's fighters the game is asking, if it waits in one of these.
  const chooser = (...callbacks) => (side===1 ? [1] : [0,2]).find(b => (word(0x23bc8)>>b & (side===1 ? 17 : 1)) && callbacks.includes(iw(0x4fe0+4*b)));

  // The thing a menu or an amount is about. The shop and the computer keep it in the waiting task (p), the bag and its
  // cases in one place, which still holds the bag's last thing in the other two.
  function item(cb, p) {
    const id = cb === table.buy ? p && internal.getUint16(p+18,true) :
      cb === table.itemPc ? p && half(save()+0x298+4*internal.getUint16(p+10,true)) :
      [table.bag,table.tmCase,table.berries].includes(cb) && half(0x3ad30);
    if (!id) return {};
    return { message:text(table.things+44*id,14)+'\n'+text(rom.getUint32(thing(id)+20,true),200) };
  }
  return { inspect, fighter, box, hideBoxes, table };
}
