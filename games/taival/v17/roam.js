'use strict';

// The drawn character follows the thumb. The real game walks the same squares after it by key presses and alone
// decides walls, doors, people and events. Nothing here is written into its memory.
function freeWalk({ work, internal, rom }) {
  const PACE = 1/16; // squares in one game step, the original walking speed
  const ROOM = 0.2; // how far from the middle of its square the character gets towards a closed one
  const LEASH = 1.4;
  // Indexed by the game's facing: down, up, left, right.
  const keys = [null,'down','up','left','right'];
  const dx = [0,0,0,-1,1], dy = [0,1,-1,0,0], opposite = [0,2,1,4,3];
  const edges = [[],[0x33,0x36,0x37],[0x32,0x34,0x35],[0x31,0x35,0x37],[0x30,0x34,0x36]];
  let scene, here, past, land, at = null, trail, home, aim, face, pushing, stride, waited;

  const half = p => work.getInt16(p,true);
  const pointer = p => rom.getUint32(p,true)-0x8000000;
  const layout = () => work.getUint32(0x36dfc,true)-0x8000000;
  const same = (a,b) => a.x === b.x && a.y === b.y;
  const beside = (p,way) => ({ x:p.x+dx[way], y:p.y+dy[way] });
  const towards = (axis,sign) => axis === 'x' ? (sign < 0 ? 3 : 4) : (sign < 0 ? 2 : 1);
  const end = () => trail.at(-1) || here;
  const lag = () => Math.hypot(at.x-here.x,at.y-here.y);

  function square({ x, y }) {
    const width = internal.getUint32(0x5040,true), height = internal.getUint32(0x5044,true);
    if (x < -7 || y < -7 || x+7 >= width || y+7 >= height) return 1023;
    return work.getUint16(internal.getUint32(0x5048,true)-0x2000000+2*((y+7)*width+x+7),true);
  }

  function kind(value) {
    const id = value&1023, second = id >= 640;
    const set = pointer(layout()+(second ? 20 : 16));
    return rom.getUint32(pointer(set+20)+4*(second ? id-640 : id),true)&511;
  }

  function open(from, way) {
    try {
      const to = beside(from,way), a = square(from), b = square(to);
      if ((b&1023) === 1023 || b&0xc00) return false;
      if (edges[way].includes(kind(a)) || edges[opposite[way]].includes(kind(b))) return false;
      const level = (a>>12)%15, next = (b>>12)%15; // 0 and 15 meet every height
      if (level && next && level !== next) return false;
      for (let i = 0; i < 16; i++) {
        const p = 0x36e38+36*i, height = work.getUint8(p+11)&15;
        if (i === scene.actor || !(work.getUint8(p)&1) || (level && height && level !== height)) continue;
        for (const q of [p+16,p+20]) if (half(q)-7 === to.x && half(q+2)-7 === to.y) return false;
      }
      return true;
    } catch { return false; }
  }

  // At a map edge the game takes a step, and may already name the new map, before its coordinates move there.
  const crossing = () => !!at && (here.x < 0 || here.y < 0 ||
    here.x >= rom.getUint32(land,true) || here.y >= rom.getUint32(land+4,true));

  function goHome() {
    trail = [];
    home = true;
  }

  function follow(next) {
    scene = next;
    if (!scene.free) {
      at = null;
      return;
    }
    const now = { x:scene.x, y:scene.y }, p = 0x36e38+36*scene.actor;
    const before = { x:half(p+20)-7, y:half(p+22)-7 };
    if (!at) {
      at = { ...now };
      land = layout();
      trail = [];
      home = pushing = false;
      face = scene.facing;
      stride = waited = 0;
    } else {
      const x = before.x-past.x, y = before.y-past.y;
      if (Math.max(Math.abs(x),Math.abs(y)) > 2) {
        land = layout();
        for (const point of [at,here,...trail]) {
          point.x += x;
          point.y += y;
        }
      }
      if (!same(now,here)) {
        waited = 0;
        if (trail.length && same(trail[0],now)) trail.shift();
        else goHome(); // a ledge or anything else that moved the real character by itself
      } else if (trail.length && ++waited > 40) goHome();
      if (!trail.length) waited = 0;
    }
    here = now;
    past = before;
  }

  function enter(square) {
    const known = trail.findIndex(p => same(p,square));
    if (same(square,here)) trail = [];
    else if (known >= 0) trail.length = known+1;
    else trail.push(square);
  }

  function walk() {
    if (lag() >= LEASH && aim.x*(at.x-here.x)+aim.y*(at.y-here.y) > 0) return;
    for (const [axis,side] of ['xy','yx']) {
      const step = aim[axis]*PACE, sign = Math.sign(step), middle = end();
      if (!step) continue;
      const next = at[axis]+step, way = towards(axis,sign);
      const reach = middle[axis]+sign*ROOM, stop = (at[axis]-reach)*sign > 0 ? at[axis] : reach;
      if ((next-reach)*sign <= 0) at[axis] = next;
      else if (!open(middle,way)) at[axis] = stop;
      else {
        const beyond = beside(middle,way), off = at[side]-middle[side], over = Math.abs(off)-ROOM;
        if (over > 1e-9 && !open(beyond,towards(side,off))) { // a corner: first towards the middle of the way
          at[axis] = stop;
          if (aim[side]*off <= 0) at[side] -= Math.sign(off)*Math.min(Math.abs(step),over);
        } else {
          at[axis] = next;
          if (Math.abs(next-middle[axis]) > 0.5) enter(beyond);
        }
      }
    }
  }

  // One step of the drawn character. Without a thumb it settles on the square the game ends on.
  function move(thumb) {
    aim = null;
    if (!at) return;
    const from = { ...at };
    if (thumb && !home) {
      aim = thumb;
      const across = Math.abs(aim.x), along = Math.abs(aim.y), bias = face > 2 ? 0.8 : 1.25;
      face = across > along*bias ? towards('x',aim.x) : towards('y',aim.y);
      walk();
    } else {
      const to = end(), left = Math.hypot(to.x-at.x,to.y-at.y);
      if (left > PACE) {
        at.x += (to.x-at.x)*(PACE/left);
        at.y += (to.y-at.y)*(PACE/left);
      } else {
        Object.assign(at,to);
        home = false;
      }
    }
    const went = Math.hypot(at.x-from.x,at.y-from.y);
    stride = went > PACE/8 ? stride+went : 0;
    pushing = aim && !trail.length && went < PACE*0.6 && !open(here,face);
  }

  function key() {
    if (!at || crossing()) return null;
    if (trail.length) {
      const way = towards(trail[0].x === here.x ? 'y' : 'x',trail[0].x-here.x || trail[0].y-here.y);
      if (open(here,way)) return keys[way];
      goHome(); // someone stepped in the way
      return null;
    }
    if (pushing) return keys[face]; // doors, signs and ledges answer to the real key
    if (!aim && !home && face && face !== scene.facing && scene.stationary) {
      const way = face;
      face = 0;
      return keys[way]; // a press this short only turns
    }
    return null;
  }

  const still = () => !at || (!aim && !home && !trail.length && same(at,here) && (!face || face === scene.facing));

  function view() {
    if (!at) return null;
    const point = { x:Math.round(at.x*16)/16, y:Math.round(at.y*16)/16 };
    if (!still() && work.getUint8(0x37078)&1) { // on foot, so the walking pictures are in their usual order
      const way = face || scene.facing, stand = Math.min(way,3)-1;
      point.face = way;
      point.frame = [3+2*stand,stand,4+2*stand,stand][stride ? Math.floor(stride*2)%4 : 1];
    }
    return point;
  }

  return { follow, move, key, still, view, crossing,
    behind:() => !!at && (trail.length > 1 || (trail.length === 1 && lag() > 0.75)) };
}
