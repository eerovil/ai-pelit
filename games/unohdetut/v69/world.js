'use strict';
// Unohdetut v3 (#721): the rules. SharedWorld advances the simulation and leaves
// what happened in g.fx. One personal game per hero, sharing the enemies and shots in each place.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
const mid = i => (i + 0.5) * CELL;
const HERO = { r: 0.42, speed: 5, hit: 0.34, reach: 2.1, dodge: 0.3, dodgeV: 11, dodgeCd: 0.75, words: 3 };
const hpAt = l => 100 + 15 * (l - 1), dmgAt = l => 20 + 4 * (l - 1), xpFor = l => 50 + 30 * (l - 1);
function newHero(id) { return { id, path: Saga.fresh(), x: 0, z: 0, a: 0, hp: 100, maxHp: 100, damage: 20, gear: 0, lvl: 1, xp: 0, word: 0, swing: 0, combo: 0, comboT: 0, did: true, dodge: 0, dodgeCd: 0, dx: 0, dz: 1, hurt: 0, move: 0, wordT: 0 }; }
function newGame() {
  const g = { q: 0, met: [], sword: false, fire: false, open: false, rest: null, heroes: [newHero('me')], area: null, foes: [], shots: [], drops: [], fx: [], t: 0, down: 0, seed: 7, hinted: false };
  enter(g, 'kyla', { x: mid(4), z: mid(11) });
  g.rest = { area: 'kyla', x: mid(4), z: mid(11) };
  return g;
}
// The world's own dice, so a test can play the same fight again.
function rnd(g) { g.seed = (g.seed * 16807) % 2147483647; return g.seed / 2147483647; }

// ---- Places ----
const letterAt = (id, cx, cz) => id==="maa"?Land.tile(cx,cz):id==='metsa' && Land.planted(cx+Land.origins.metsa[0],cz+Land.origins.metsa[1])?'#':(AREAS[id].map[cz] || '')[cx] || '#';
function solidCell(g, cx, cz) {

  const l = letterAt(g.area, cx, cz);
  if(g.area==="maa") return Land.blocked(g,l,cx,cz);
  return l === 'X' ? !g.open : SOLID.includes(l);
}
const solidAt = (g, x, z) => solidCell(g, Math.floor(x / CELL), Math.floor(z / CELL));
function cellsOf(id, letter) {
  if(id==='maa') return Land.cells(letter);
  const out = [];
  AREAS[id].map.forEach((row, cz) => { for (let cx = 0; cx < row.length; cx++) if (row[cx] === letter) out.push([cx, cz]); });
  return out;
}
function enter(g, id, at) {
  if (g.client>=6) g.generation=(g.generation||0)+1;
  g.area = id; g.shots = []; g.drops = []; g.down = 0;
  for (const h of g.heroes) Object.assign(h, { x: at.x, z: at.z, swing: 0, draw: 0, dodge: 0, hurt: 0, did: true });
  g.foes = [];
  if(g.client===7) g.ground=new Set();
  if(g.client===7 && Land.outside(id)) { Land.enterWorld(g); return; }
  if(id==='maa') return;
  const letters=AREAS[id].chapter ? Chapters.get(AREAS[id].chapter).letters || LETTER : LETTER;
  for (const l in letters) for (const [cx, cz] of cellsOf(id, l)) {
    if (l === 'B' && g.q > Q.HIRVI) continue;
    g.foes.push(newFoe(letters[l], mid(cx), mid(cz), AREAS[id].chapter));
  }
}
function newFoe(kind, x, z, chapter=1) {
  const giant=Land.sites.some(s=>s.kind==='rare' && s.enemies?.[0]===kind && mid(s.x)===x && mid(s.z)===z);
  const scale=Saga.growth(chapter).hp*(giant?2:chapter>1 && KIND[kind].boss?.55:1);
  const maxHp=Math.round(KIND[kind].hp*scale);
  return { ...(giant?{giant:true}:{}), kind, chapter, maxHp, x, z, x0: x, z0: z, a: 0, hp:maxHp, st: 'idle', t: 0, dx: 0, dz: 1, hurt: 0, did: false, n: 0, awake: false, half: false }; }
// Whether a circle fits here without touching a solid square.
function fits(g, x, z, r) {
  for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++)
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      if (solidCell(g, cx, cz) && Math.hypot(x - clamp(x, cx * CELL, (cx + 1) * CELL), z - clamp(z, cz * CELL, (cz + 1) * CELL)) < r) return false;
  return true;
}
// Beside the fire, on the first side with room for the hero: a tree may stand right next to it.
function restAt(g, cx, cz) {
  const x = mid(cx), z = mid(cz), [dx, dz] = [[0, 1.5], [0, -1.5], [1.5, 0], [-1.5, 0]].find(([a, b]) => fits(g, x + a, z + b, HERO.r)) || [0, 0];
  return { area: g.area, x: x + dx, z: z + dz };
}
function foeWalls(g,o) {
  return g.area==='maa' && o.kind && o.x0!==undefined
    ? {area:g.area,gateWolf:Land.gateWolf(o),boundary:Land.boundary(o.x0,o.z0),open:g.open}
    : g;
}
function throwable(f) {
  const k=KIND[f.kind];
  return !k.heavy && !k.boss && !f.giant && (k.ai||f.kind)!=='kanto';
}
// Distance along a unit ray to the first point inside a circle.
function contactAt(x,z,ux,uz,r) {
  const along=x*ux+z*uz, d=r*r-(x*uz-z*ux)**2;
  if(d<=0 || along+Math.sqrt(d)<=0) return Infinity;
  return Math.max(0,along-Math.sqrt(d));
}
// A moving disc meets the near face of a tile or one of its rounded corners.
function foeLane(g,f,ux,uz,length,r=KIND[f.kind].r*.8) {
  const walls=foeWalls(g,f);
  const x=f.x,z=f.z,ex=x+ux*length,ez=z+uz*length;
  const region=g.area==='maa' && Land.region(Math.floor(x/CELL),Math.floor(z/CELL));
  let stop=Infinity,crash=false,wood;
  for(let a=Math.floor((Math.min(x,ex)-r)/CELL);a<=Math.floor((Math.max(x,ex)+r)/CELL);a++)
    for(let b=Math.floor((Math.min(z,ez)-r)/CELL);b<=Math.floor((Math.max(z,ez)+r)/CELL);b++) {
      const border=f.kind!=='hirvi' && region && Land.region(a,b)!==region;
      const solid=solidCell(walls,a,b);
      if(!solid && !border) continue;
      const left=a*CELL-x,top=b*CELL-z,right=left+CELL,bottom=top+CELL;
      const radius=solid?r:0;
      let t=Infinity;
      if(ux) {
        const d=(ux>0?left-radius:right+radius)/ux;
        if(d>=0 && uz*d>=top && uz*d<=bottom) t=d;
      }
      if(uz) {
        const d=(uz>0?top-radius:bottom+radius)/uz;
        if(d>=0 && ux*d>=left && ux*d<=right) t=Math.min(t,d);
      }
      if(radius) for(const cx of [left,right]) for(const cz of [top,bottom])
        t=Math.min(t,contactAt(cx,cz,ux,uz,r));
      if(t>length || t>stop) continue;
      const known=g.area==='maa' || AREAS[g.area].map[b]?.[a];
      const tree=!border && known && '#bo'.includes(letterAt(g.area,a,b));
      crash=t===stop?crash && tree:tree;
      if(t<stop) wood=undefined;
      if(crash && letterAt(g.area,a,b)==='#') wood??={x:mid(a),z:mid(b)};
      else wood=undefined;
      stop=t;
    }
  return {stop,crash,wood};
}
function ramFoe(g,f,dx,dz,thrown=false,hit) {
  const length=Math.hypot(dx,dz);
  if(!length) return false;
  const ux=dx/length,uz=dz/length,r=KIND[f.kind].r*.8;
  const {stop,crash}=foeLane(g,f,ux,uz,length);
  const contacts=[];
  for(const o of thrown?g.foes:g.heroes) {
    if(o===f || o.hp<=0 || thrown && (!throwable(o) || o.resist>0 || o.st==='stun' ||
        g.area==='maa' && Land.boundary(o.x0,o.z0)!==Land.boundary(f.x0,f.z0))) continue;
    const d=contactAt(o.x-f.x,o.z-f.z,ux,uz,thrown?r+KIND[o.kind].r:1.1);
    if(d<=length && d<stop) contacts.push({o,d});
  }
  for(const {o,d} of contacts.sort((a,b)=>a.d-b.d)) {
    if(thrown) {
      o.st='rest'; o.t=.32; o.awake=true; o.resist=.8;
    } else if(hit(o)) {
      f.x+=ux*d; f.z+=uz*d;
      return true;
    }
  }
  const travel=Math.min(length,Math.max(0,stop-.0001));
  f.x+=ux*travel; f.z+=uz*travel;
  if(crash && !(f.resist>0)) {
    f.st='stun'; f.t=1.1; f.resist=4.1;
    (g.sharedFx||g.fx).push(['crash',f.x,f.z,'small',null,g.impact?.(f).id]);
  }
  return stop<=length;
}
function walk(g, o, dx, dz, r) {
  g=foeWalls(g,o);
  let bump = false;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3));
  for (let i = 0; i < n; i++) {
    if (fits(g, o.x + dx / n, o.z, r)) o.x += dx / n; else if (dx) bump = true;
    if (fits(g, o.x, o.z + dz / n, r)) o.z += dz / n; else if (dz) bump = true;
  }
  return bump;
}

// ---- What a hero goes round: fires and people ----
// The distance kept between the hero's middle and theirs. Only heroes keep it: the squares,
// enemies, shots and saves know nothing of these circles. A hero found inside one (an old
// save, somebody who just arrived) may walk out any way, but not further in.
const ROUND = { fire: 1.17, person: .72 };
const PERSONS = new Set(['lyyli', 'martta', 'onni', 'ilpo', 'salli', 'tytti', 'lautta']);
const personThere = (g, s) => PERSONS.has(s.id) && spotThere(s, s.id==='lautta' && g.chapter<=4 ? g.q : villageStep(g));
// Those the picture draws with its three spare figures: people with an errand, and whoever the
// story of chapters 9 to 12 has waiting. Must follow what draw3d.js shows.
function helpersIn(g, id) {
  const n = Land.chapter(id), out = [];
  if (n<2 || !Chapters.loaded.has(n)) return out;
  const c = Chapters.get(n), s = g.chapter===n && c.steps?.[g.q];
  if (id==='9:piha' && g.chapter>=9)
    return [...c.paths.map(p => p.targets[0]), c.paths[4].targets[2]].map(o => Land.point({ area: id, x: o.x*CELL, z: o.z*CELL }));
  const speaker = !s ? null
    : n===10 ? s.area===id && s.action==='talk' && s.q && s.label!=='Sukkula' && s.q<c.bossStep && c.point(s)
    : n===11 ? !s.action && g.q && g.q!==36 && s!==c.spots.at(-1) && c.target(g)
    : n===12 && (s.action==='talk' || s.action==='choose') && c.target(g);
  Saga.tasks(n).slice(0, speaker ? 2 : 3).forEach(e => {
    if (e.giver?.area===id && e.rescue!=='aatos') out.push(Land.point({ area: id, x: e.giver.x*CELL, z: e.giver.z*CELL }));
  });
  if (speaker) out.push(speaker);
  return out;
}
const hearths = new WeakMap();
function roundsNear(g, x, z, reach) {
  const far = ROUND.fire + reach, ids = new Set(), out = [];
  if (g.area!=='maa') ids.add(g.area);
  else for (const [a, b] of [[0,0],[-far,-far],[far,-far],[-far,far],[far,far]])
    ids.add(Land.region(Math.floor((x+a) / CELL), Math.floor((z+b) / CELL)));
  for (const id of ids) {
    const area = AREAS[id];
    if (!area) continue;
    const [u, v] = g.area==='maa' ? Land.origins[id] : [0, 0];
    if (!hearths.has(area.map)) hearths.set(area.map, cellsOf(id, 'F'));
    const add = (cx, cz, r) => { if (Math.hypot(cx-x, cz-z) < r+reach) out.push({ x: cx, z: cz, r }); };
    for (const [cx, cz] of hearths.get(area.map)) add(mid(cx+u), mid(cz+v), ROUND.fire);
    for (const s of Chapters.loaded.get(area.chapter||1)?.spots || [])
      if (s.area===id && personThere(g, s)) add((s.x+u)*CELL, (s.z+v)*CELL, ROUND.person);
    if (g.area==='maa') for (const o of helpersIn(g, id)) add(o.x, o.z, ROUND.person);
  }
  return out;
}
// Moves a hero. True when a fire or a person was near enough to matter.
function heroWalk(g, h, dx, dz, r) {
  const far = Math.hypot(dx, dz), near = g.solid && far ? roundsNear(g, h.x, h.z, far) : [];
  if (!near.length) { walk(g, h, dx, dz, r); return false; }
  const n = Math.ceil(far / .1);
  for (let i = 0; i < n; i++) goRound(g, h, dx/n, dz/n, r, near);
  return true;
}
function goRound(g, h, dx, dz, r, near) {
  const to = { x: h.x, z: h.z };
  walk(g, to, dx, dz, r);
  const enters = (c, p) => Math.hypot(p.x-c.x, p.z-c.z) < Math.min(c.r, Math.hypot(h.x-c.x, h.z-c.z)) - 1e-9;
  const c = near.find(o => enters(o, to));
  if (!c) { h.x = to.x; h.z = to.z; return; }
  // What is left of the step after reaching the circle goes along its edge.
  const ex = to.x-h.x, ez = to.z-h.z, d = Math.hypot(h.x-c.x, h.z-c.z), edge = Math.min(c.r, d);
  const from = Math.atan2(h.z-c.z, h.x-c.x), left = Math.hypot(ex, ez) - (d-edge);
  const on = a => ({ x: c.x + Math.cos(a)*edge, z: c.z + Math.sin(a)*edge });
  const free = p => fits(g, p.x, p.z, r) && !near.some(o => o!==c && enters(o, p));
  // Whether this way round is open until the hero's own direction leads away again.
  const open = side => {
    const turn = side * Math.min(.4, .15/edge);
    for (let a = from+turn; Math.abs(a-from) < Math.PI; a += turn) {
      if (!free(on(a))) return false;
      if (ex*Math.cos(a) + ez*Math.sin(a) >= 0) break;
    }
    return true;
  };
  // Straight at the middle always goes the same way, so the phone and the server agree.
  const nearer = ez*Math.cos(from) - ex*Math.sin(from) > -1e-6 ? 1 : -1;
  const side = !open(nearer) && open(-nearer) ? -nearer : nearer;
  const p = on(from + side*left/edge);
  if (free(p)) { h.x = p.x; h.z = p.z; }
}

// ---- What the hero can turn to right now ----
const TALK_REACH=2.6;
function spotNear(g, h) {
  if(g.area==='maa') {
    const id=Land.here(g);
    if(!Chapters.unlocked(g,id)) return null;
    const [x,z]=Land.origins[id],s=spotNear({...g,area:id},{x:h.x-x*CELL,z:h.z-z*CELL});
    return s && {...s,x:s.x+x,z:s.z+z};
  }
  let best = null, bd = TALK_REACH;
  const n=AREAS[g.area].chapter;
  for (const s of Chapters.get(n||1).spots) {
    if (s.area !== g.area || s.active && !s.active(g) || !spotThere(s, n ? g.chapter>n ? Chapters.get(n).last : g.q : villageStep(g))) continue;
    const d = Math.hypot((s.x) * CELL - h.x, (s.z) * CELL - h.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
// Where the story wants the player next, in this place: a person, a thing or the way out.
function goalSpot(g) {
  const want = { [Q.LOPPU]: ['ilpo'], [Q.HERAA]: ['lyyli'], [Q.PAJA]: ['paja'], [Q.KYSY]: ['martta', 'onni'].filter(id => !g.met.includes(id)), [Q.MIEKKA]: ['paja'], [Q.RIIMU]: ['kivi'], [Q.ILPO]: ['ilpo'] }[swordless(g) ? Q.PAJA : g.q];
  if(g.area==='maa') {
    if(g.seek!==undefined) {
      const n=1+Math.floor(g.seek/3),h=g.heroes[0];
      if(Chapters.loaded.has(n)) {
        const e=Saga.tasks(n)[g.seek%3],j=Saga.job(e,h.path,h.lvl);
        const t=j.target||e.giver;
        if(t && Land.outside(t.area)) return Land.point({...t,x:t.x*CELL,z:t.z*CELL});
      }
    }
    if(g.chapter>1 || !want) return Land.target(g);
    const s=SPOTS.find(o=>o.id===want[0]);
    return Land.point({area:s.area,x:s.x*CELL,z:s.z*CELL});
  }
  const gate = north => { const m = AREAS[g.area].map, c = cellsOf(g.area, 'G').filter(p => north ? p[1] === 0 : p[1] === m.length - 1)[0]; return c && { x: (c[0] + 1) * CELL, z: mid(c[1]) }; };
  if(g.chapter>1) {
    if(!AREAS[g.area].chapter) return g.area==='kyla' ? {x:6.6*CELL,z:6.5*CELL} : gate(false);
    if(g.chapter>2 && g.area==='2:sydan') return gate(true);
    const chapter=Chapters.get(g.chapter), target=chapter.target(g);
    if(!target || target.area===g.area) return target;
    const route=Object.keys(chapter.areas).map(local=>Chapters.id(g.chapter,local));
    return gate(route.indexOf(target.area)>route.indexOf(g.area));
  }
  if (want) {
    const s = SPOTS.find(o => o.id === want[0]);
    if (s.area === g.area) return { x: s.x * CELL, z: s.z * CELL };
    return gate(s.area !== 'kyla' && g.area === 'kyla');
  }
  if (g.q === Q.RISUT) return g.area === 'metsa' ? { x: 11 * CELL, z: mid(2) } : gate(g.area === 'kyla');
  if (g.q === Q.HIRVI) { const b = g.foes.find(f => f.kind === 'hirvi'); return b && g.area === 'korpi' ? { x: b.x, z: b.z } : gate(true); }
  return null;
}

function canCast(g,h,action) {
  return h.word>=1 && h.wordT<=0 && (action===-3?Saga.hasAnswer(g):action===-2?Saga.hasGlow(g):
    action===-1?g.fire:Saga.usable(h.path));
}
function fireShot(h) {
  return {x:h.x,z:h.z,dx:Math.sin(h.a),dz:Math.cos(h.a),v:12,t:.85};
}
function fireNear(g,s) {
  return g.foes.some(f=>Math.hypot(f.x-s.x,f.z-s.z)<KIND[f.kind].r+.4);
}
function melts(area,s) {
  return cellsOf(area,'X').some(([cx,cz])=>Math.hypot(mid(cx)-s.x,mid(cz)-s.z)<3.2);
}
// Read-only, from the same un-interpolated actors as the next predicted cast.
// Don't advertise splash off an enemy or another wall even if it might work.
// `ready` false asks the same question while the fire is still coming back.
function aimedAtBrush(g,h,ready=true) {
  if(g.area!=='maa' || g.open!==false || !g.ground || h.hp<=0 || h.dodge>0 ||
      h.path.special!==-1 || !(ready?canCast(g,h,-1):g.fire && h.wordT<=0) ||
      !Land.passes.some(p=>Math.hypot((p.x+1)*CELL-h.x,mid(p.z)-h.z)<15) ||
      nearFoe(g,h,10)) return false;
  const s=fireShot(h);
  for(let i=1;i<=51;i++) {
    s.x+=s.dx*s.v/60;
    s.z+=s.dz*s.v/60;
    const x=Math.floor(s.x/CELL),z=Math.floor(s.z/CELL);
    if(!g.ground.has(Land.block(x,z)) || fireNear(g,s)) return false;
    const wall=solidAt(g,s.x,s.z);
    if(wall || i===51) {
      if(wall && Land.tile(x,z)!=='X' || !Land.permits(g,s) || !melts(g.area,s)) return false;
      // The server can split a tick. Require a little room at expiry.
      if(!wall) return melts(g.area,{x:s.x-.2*s.dx,z:s.z-.2*s.dz});
      return true;
    }
  }
}

function primaryReady(g,h) {
  return g.sword && !h.draw && (h.recovery||0)<1e-9 && h.swing<=.08+1e-9;
}
function primaryRange(kind,rank) { return kind===2?9+.5*rank:7; }
function primarySpeed(kind) { return kind===2?17:12; }
function primaryTarget(g,h,kind,b) {
  return g.catchTarget || nearFoe(g,h,kind>=2?primaryRange(kind,b.skills[4]):3.4+.15*b.skills[1]);
}
function meleeContact(h,f,reach,spin,d=Math.hypot(f.x-h.x,f.z-h.z)) {
  const dx=f.x-h.x,dz=f.z-h.z,r=KIND[f.kind].r;
  const angle=Math.atan2(dx,dz)-h.a;
  return d-r<=HERO.reach+.15*reach && (spin || d<=r+.5 || Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<=1.25);
}
function shotContact(g,owner,s) {
  return g.foes.find(f=>(f.hp>0 || f.kind==='nielu') && Land.permits(owner,f) && Math.hypot(f.x-s.x,f.z-s.z)<KIND[f.kind].r+.25);
}
// Where a dodge goes: the wanted way, or the freest way beside it when a tree or a wall takes
// most of it. The phone chooses once and sends the angle, so the world never chooses another side.
const DODGE_TURNS=[30,-30,60,-60,90,-90].map(d=>d*Math.PI/180);
function dodgeWay(g,h,a) {
  const full=HERO.dodgeV*HERO.dodge;
  const reach=a=>{
    const o={x:h.x,z:h.z};
    heroWalk(g,o,Math.sin(a)*full,Math.cos(a)*full,HERO.r);
    return Math.hypot(o.x-h.x,o.z-h.z);
  };
  let far=reach(a), way=a;
  if(far>=.6*full) return a;
  for(const turn of DODGE_TURNS) {
    const d=reach(a+turn);
    if(d>far+.3) { far=d; way=a+turn; }
  }
  return way;
}
function stepHero(g, h, inp, dt) {
  for (const k of ['hurt', 'dodgeCd', 'comboT', 'wordT']) h[k] = Math.max(0, h[k] - dt);
  if (h.hp <= 0) return;
  if ((g.fire || Saga.hasGlow(g) || Saga.usable(h.path)) && h.word < HERO.words) h.word = Math.min(HERO.words, h.word + dt / 8);
  let mx = inp.mx || 0, mz = inp.mz || 0;
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  h.move = Math.min(1, m);
  const speed=g.chapter>=11 && (Land.here(g)==="11:selka" ||
    Land.here(g)==='12:aamu' && Land.tile(Math.floor(h.x/CELL),Math.floor(h.z/CELL))==='=') ? HERO.speed+3.6*clamp((m-.55)/.4,0,1) : HERO.speed;
  if (inp.dodge && h.dodgeCd <= 0) {
    h.dodge = HERO.dodge; h.dodgeCd = HERO.dodgeCd / (1 + .1*h.path.skills[10]+(Saga.effect(h.path,2)===10?.4:0)); h.draw=0; h.swing = 0; h.did = true;
    if(Saga.effect(h.path,1)===7) h.shield=Math.max(h.shield||0,8);
    if(Saga.effect(h.path,2)===9) h.hp=Math.min(h.maxHp,h.hp+5);
    const way=Number.isFinite(inp.angle)?inp.angle:dodgeWay(g,h,m>.1?Math.atan2(mx,mz):h.a);
    h.dx=Math.sin(way); h.dz=Math.cos(way);
    h.a = Math.atan2(h.dx, h.dz); g.fx.push(['dodge', h.x, h.z, inp.roll]);
  }
  if (h.dodge > 0) {
    const distance = HERO.dodgeV * Math.min(dt,h.dodge);
    const rest=dt-h.dodge;
    h.dodge = h.dodge-dt < 1e-9 ? 0 : h.dodge-dt;
    heroWalk(g,h,h.dx*distance,h.dz*distance,HERO.r);
    if (rest>1e-9) heroWalk(g,h,mx*speed*rest,mz*speed*rest,HERO.r);
    return;
  }
  const b=h.path, kind=Saga.kind(b);
  h.recovery=Math.max(0,(h.recovery||0)-dt);
  if(inp.cancel) h.draw=0;
  if (inp.hit && primaryReady(g,h)) {
    h.attack={antler:b.bag[b.worn[0]]?.antler,kind,fx:Saga.effect(b,0),damage:h.damage,reach:b.skills[1],range:b.skills[4]};
    if(g.forestCycle) h.attack.cycle=g.forestCycle;
    h.draw=kind===2?.26:0;
    h.recovery=kind===3?.48:kind===2?.26:0;
    h.combo = kind===1 && h.comboT > 0 ? (h.combo + 1) % 3 : 0;
    // Carry fractional step time across uninterrupted held swings.
    const repeat=inp.press && h.press===inp.press && h.swing>0;
    h.swing = HERO.hit - (repeat ? .08-h.swing : 0); h.comboT = kind===1?.75:0; h.did = kind===2;
    const f = primaryTarget(g,h,kind,b);   // the blow turns towards an enemy near by
    if (f) h.a = Math.atan2(f.x - h.x, f.z - h.z); else if (m > 0.1) h.a = Math.atan2(mx, mz);
    if (inp.press) {
      h.repeat=h.press===inp.press ? h.repeat+1 : 1;
      h.press=inp.press;
      h.swingId=inp.press+'.'+h.repeat;
    }
    g.fx.push(['swing', h.x, h.z, h.swingId]);
  }
  if(h.draw) {
    h.draw=Math.max(0,h.draw-dt);
    if(h.draw<1e-9 || !(inp.holding??inp.hit) || (inp.press && inp.press!==h.press)) {
      h.attack.full=h.draw<1e-9;
      h.draw=0;
      h.recovery=.26;
      strike(g,h);
    }
  }
  // A word that a mark asks for is lent: it waits for no charge and costs none.
  const action=inp.word??b.special;
  if (inp.cast && (inp.word?h.wordT<=0:canCast(g,h,action))) {
    h.action=action; if(!inp.word) h.word -= 1; h.wordT = action===-3?.6:.45;
    const f = nearFoe(g, h, 10);
    if (f) h.a = Math.atan2(f.x - h.x, f.z - h.z);
    const rank=b.skills[action];
    if(action===11) h.shield=20+10*rank;
    else if(action===2) {
      if(!g.predict) for(const foe of g.foes) {
        const dx=foe.x-h.x, dz=foe.z-h.z, d=Math.hypot(dx,dz)||1;
        if(Land.permits(g,foe) && d<3+KIND[foe.kind].r)
          hurtFoe(g,foe,h.damage*(1+.2*rank),dx/d,dz/d,.6,h.id,g.q,inp.spell);
      }
    } else if(action===5 || action===8) {
      g.shots.push({mine:true,cue:inp.spell,type:action===5?2:3,owner:h.id,step:g.q,x:h.x,z:h.z,
        dx:Math.sin(h.a),dz:Math.cos(h.a),v:15,t:.8,dmg:h.damage*(1+.15*rank),
        ...(action===5?{pierced:new Set()}:{radius:2,ice:1+.3*rank})});
    } else if(action===-1) g.shots.push({ mine: true, cue:inp.spell, owner: h.id, step:g.q, ...fireShot(h), dmg: 40 + 6 * (h.lvl - 1) + (h.path.charm||0) + 5*h.path.stats[2] + 8*b.skills[7] });
    g.fx.push(['cast', h.x, h.z, inp.spell]);
  }
  const slow = h.swing > 0 ? 0.35 : 1;
  if (h.swing > 0) {
    if(!h.draw) h.swing -= dt;
    if (!h.did && h.swing <= HERO.hit - 0.1) { h.did = true; if (!g.predict || h.attack.kind>=2) strike(g, h); }
  } else if (m > 0.1) h.a = Math.atan2(mx, mz);
  const x=h.x,z=h.z;
  heroWalk(g, h, mx * speed * slow * dt, mz * speed * slow * dt, HERO.r);
  if(g.chapter===13 && x===h.x && z===h.z && Land.here(g)==='13:lehto') h.move=0;
}
function nearFoe(g, h, far) {
  let best = null;
  for (const f of g.foes) { const d = Math.hypot(f.x - h.x, f.z - h.z) - KIND[f.kind].r; if (d < far && Land.permits(g,f)) { far = d; best = f; } }
  return best;
}
function strike(g, h) {
  const {kind,damage,reach,range,full,fx}=h.attack;
  if (kind>=2) {
    const bow=kind===2, v=primarySpeed(kind);
    g.shots.push({mine:true,cycle:h.attack.cycle,cue:h.swingId,type:kind,owner:h.id,step:g.q,x:h.x,z:h.z,
      dx:Math.sin(h.a),dz:Math.cos(h.a),v,t:primaryRange(kind,range)/v,
      full,primary:true,antler:h.attack.antler,fx,ice:fx===5?2:0,radius:bow?0:fx===6?2.5:1,dmg:damage*Saga.multiplier(kind,full),distance:0});
    return;
  }
  if(!g.predict) g.contact?.(h.x,h.z,HERO.reach+.15*reach);
  const last = h.combo === 2;
  // A stagger from this swing must not shield another direct target of it.
  const ready=last || h.attack.antler ? new Set(g.foes.filter(f=>!(f.resist>0))) : null;
  for (const f of g.foes) {
    const dx = f.x - h.x, dz = f.z - h.z, d = Math.hypot(dx, dz);
    if (!Land.permits(g,f) || !meleeContact(h,f,reach,last && fx===1,d)) continue;
    if(f.resist>0 && ready?.has(f) && f.st!=='stun') f.resist=0;
    hurtFoe(g, f, damage * Saga.multiplier(kind,last), dx / (d || 1), dz / (d || 1), last ? 1.1 : 0.5, h.id,g.q,h.swingId,undefined,undefined,undefined,h.attack.antler);
    if(last && fx===2) hurtFoe(g,f,damage*.6,0,0,0,h.id,g.q,h.swingId);
    if (g.fire) h.word = Math.min(HERO.words, h.word + 0.12);
  }
}
function hurtFoe(g, f, dmg, dx, dz, push, owner, step, cue, chapter, hunts, shot, antler) {
  // Credit simultaneous lethal hits until the world settles this slice once.
  if (f.hp<=0 && f.kind!=='nielu' && KIND[f.kind].ai!=='mill') return;
  if(KIND[f.kind].ai==='mill' && f.st!=='stun') return;
  const k = KIND[f.kind];
  if(k.ai==='stamp') {
    const personal=g.personal?.(owner)||g,h=personal.heroes.find(o=>o.id===owner);
    if(!f.opening || !f.counters?.has(h) || h.hp<=0 || !Land.permits(personal,f) ||
        Land.boundary(h.x,h.z)!==Land.boundary(f.x0,f.z0) ||
        shot && (shot.session!==personal.session || shot.generation!==personal.generation) ||
        k.sweep && (h.x>=f.x?1:-1)===f.side) return;
    // Keep the link intact through the rest of this slice for simultaneous
    // arrows, strikes and spells. All contributors get credit, one link falls.
    g.credit?.(f,owner,step,chapter??personal.chapter,hunts);
    f.counter=Math.min(f.hp,Math.ceil(f.maxHp/15));
    return;
  }
  if(f.kind==='nielu') {
    const h=(g.personal?.(owner)||g).heroes.find(o=>o.id===owner);
    if(!h?.gleam || f.st!=='rest' || shot && (!shot.gleam ||
      shot.session!==g.personal(owner)?.session || shot.generation!==g.personal(owner)?.generation)) return;
  }
  if(f.kind==='salpa') {
    const h=(g.personal?.(owner)||g).heroes.find(o=>o.id===owner);
    if(!h || Math.hypot(h.x-f.x,h.z-f.z)>4) return;
    // A volley of simultaneous hits cannot skip a perch.
    dmg=Math.min(dmg,f.hp-Math.ceil(f.maxHp*(3-f.n)/4));
    if(dmg<=0) return;
  }
  // The boss's bark is hard, and soft only while it is dazed from running into a tree.
  if (k.boss && !k.exposed) { dmg *= f.st === 'stun' ? 1.8 : 0.12; if (f.kind!=='hirvi' && f.st !== 'stun' && !g.hinted) { g.hinted = true; g.fx.push(['hint', k.hint || 'Kuori on kova! Houkuttele hirvi päin puita.']); } }
  if(!k.boss && f.st==='stun') dmg*=1.5;
  dmg = Math.round(dmg);
  if (owner && g.credit && dmg>0) g.credit(f,owner,step,chapter??g.chapter,hunts);
  if(f.hp<=0) return;
  const contact=[f.x,f.z],impact=dmg>0 && g.impact?.(f,cue,owner);
  f.hp -= dmg; f.hurt = 0.18; f.awake = true;
  if(antler) (g.sharedFx||g.fx).push(['antler',...contact,null,null,impact?.id]);
  if (throwable(f)) {
    const committed=f.kind==='susi' && (f.st==='wind' || f.st==='act');
    if((push>1 || antler) && !(f.resist>0 && f.hp>0)) {
      // Keep later island fights in melee range on narrow shores.
      const distance=f.chapter>1?1.1:3.6;
      ramFoe(g,f,dx*distance,dz*distance,true);
      if(f.hp<=0) f.flight=contact;
      else if(impact) (g.sharedFx||g.fx).push(['flight',...contact,[f.x,f.z],impact.life,impact.id]);
      if(f.st!=='stun') { f.st='rest'; f.t=.3; f.resist=1; }
    } else if(!committed && f.st!=='stun' && !(f.resist>0)) {
      walk(g,f,dx*push,dz*push,k.r);
      f.st='rest'; f.t=Math.max(f.t,.3);
    }
  }
  if(dmg>0) {
    const event=['hit',...contact,dmg,k.boss && !k.exposed && f.st!=='stun'];
    if(impact) event.push(impact);
    g.fx.push(event);
  }
}
function hurtHero(g, h, dmg, dx, dz, source) {
  if (h.hp <= 0 || h.dodge > 0 || h.hurt > 0) return false;
  if(source?.chapter>1) {
    const gap=clamp(Saga.growth(source.chapter).level-h.lvl,0,3);
    dmg=Math.round(dmg*(1+gap*(KIND[source.kind]?.boss?.8:.05)));
  }
  dmg=Math.max(1,dmg-2*h.path.skills[9]);
  if(Saga.effect(h.path,1)===8 && source?.hp>0 && g.foes.includes(source))
    hurtFoe(g,source,Math.ceil(h.damage*.5),0,0,0,h.id,g.personal?.(h.id)?.q);
  const personal=g.personal?.(h.id)||g;
  const elkStep=personal.chapter===1 && personal.q===Q.HIRVI;
  if(elkStep && source?.kind==='hirvi' && personal.elkFalls)
    dmg=Math.max(1,Math.round(dmg*(personal.elkFalls===1?.65:.27)));
  const blocked=Math.min(h.shield||0,dmg);
  h.shield=(h.shield||0)-blocked;
  dmg-=blocked;
  h.hp = Math.max(0, h.hp - dmg); h.hurt = 0.6;
  if(!h.hp && elkStep) {
    const elk=g.elkPack?.get(source);
    personal.elkDown=source?.kind==='hirvi' || !!(elk?.awake && g.foes.includes(elk) &&
      Math.hypot(elk.x-h.x,elk.z-h.z)<KIND.hirvi.see);
  }
  heroWalk(personal, h, dx * 0.7, dz * 0.7, HERO.r);
  g.fx.push(['ouch', h.x, h.z, dmg]);
  return true;
}
function gain(g, h, xp) {
    h.xp += xp;
    while (h.xp >= xpFor(h.lvl)) { h.xp -= xpFor(h.lvl); h.lvl++; h.maxHp += 15; h.damage += 4; h.hp = h.maxHp; g.fx.push(['level', h.x, h.z, h.lvl]); }
}
function stepShots(g, dt) {
  for (const s of g.shots) {
    const owner=s.access || (s.mine && g.personal?.(s.owner));
    if(g.area==='maa' && s.mine && g.personal && !owner) { s.t=0; continue; }
    if (s.type) {
      const distance=Math.min(dt,s.t)*s.v;
      const n=Math.ceil(distance/.3);
      for(let i=0;i<n;i++) {
        s.x+=s.dx*distance/n;
        s.z+=s.dz*distance/n;
        if (solidAt(owner||g,s.x,s.z)) { s.t=0; break; }
        if(s.distance!==undefined) {
          s.distance+=distance/n;
          if(!g.predict && g.contactShot?.(s)) { s.t=0; break; }
        }
        if(s.pierced) {
          for(const f of g.foes) if((f.hp>0 || f.kind==='nielu') && !s.pierced.has(f) && Land.permits(owner,f) &&
              Math.hypot(f.x-s.x,f.z-s.z)<KIND[f.kind].r+.25) {
            s.pierced.add(f);
            g.touched?.(f,s);
            if(!g.predict) hurtFoe(g,f,s.dmg,s.dx,s.dz,.2,s.owner,s.step,s.cue,owner?.chapter,owner?.hunts,s.access);
          }
          continue;
        }
        const target=shotContact(g,owner,s);
        if (!target) continue;
        g.touched?.(target,s);
        if(!g.predict && (s.fx===3 || s.fx===4)) {
          let left=s.fx===3?1:2;
          for(const f of g.foes) {
            if(f===target || f.hp<=0 || !Land.permits(owner,f) ||
              Math.hypot(f.x-s.x,f.z-s.z)>(s.fx===3?5:3)) continue;
            hurtFoe(g,f,s.dmg*(s.fx===3?.7:.45),0,0,0,s.owner,s.step,s.cue,owner?.chapter,owner?.hunts,s.access);
            if(!--left) break;
          }
        }
        if (!g.predict) for(const f of g.foes) if(f===target || (Land.permits(owner,f) && s.radius && Math.hypot(f.x-s.x,f.z-s.z)<KIND[f.kind].r+s.radius))
        {
          if(s.ice) f.slow=Math.max(f.slow||0,s.ice);
          hurtFoe(g,f,s.type===2 && s.distance<3?s.dmg*.5:s.dmg,
            s.dx,s.dz,f===target && s.primary && (s.full || s.type===3)?1.1:.2,
            s.owner,s.step,s.cue,owner?.chapter,owner?.hunts,s.access,f===target && s.antler);
        }
        s.t=0;
        break;
      }
      s.t-=dt;
      continue;
    }
    s.t -= dt; s.x += s.dx * s.v * dt; s.z += s.dz * s.v * dt;
    const wall = solidAt(owner || g, s.x, s.z);
    if(!s.mine && s.boundary!==undefined && (wall || Land.boundary(s.x,s.z)!==s.boundary ||
        s.court && !Chapters.get(3).court(s))) { s.t=0; continue; }
    if (s.mine) {
      const near = fireNear(g,s);
      if (near || wall || s.t <= 0) {
        s.t = 0;
        if (g.predict) for(const f of g.foes) if(f.hp>0 && Land.permits(owner,f) && Math.hypot(f.x-s.x,f.z-s.z)<KIND[f.kind].r+1.9) g.touched?.(f,s);
        if (g.predict || !Land.permits(owner,s)) continue;
        g.fx.push(['blast', s.x, s.z]);
        for (const f of g.foes) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (Land.permits(owner,f) && d < KIND[f.kind].r + 1.9) hurtFoe(g, f, s.dmg, (f.x - s.x) / (d || 1), (f.z - s.z) / (d || 1), 0.8, s.owner, s.step,s.cue,owner?.chapter,owner?.hunts,s.access); }
        const caster = g.personal ? g.personal(s.owner) : g;
        if(s.access && (caster?.session!==s.access.session || caster.generation!==s.access.generation)) continue;
        if (caster && !caster.open && melts(g.area,s)) { caster.open = true; if (caster.q === Q.RISUT) caster.q = Q.HIRVI; caster.fx.push(['burn',s.x,s.z]); }
      }
    } else {
      for (const h of g.heroes) if (s.t > 0 && Land.permits(g.personal?.(h.id),s) && Math.hypot(h.x - s.x, h.z - s.z) < 0.7 && h.dodge <= 0 && h.hp > 0) { hurtHero(g, h, s.dmg, s.dx, s.dz,s); s.t = 0; }
      if (wall) s.t = 0;
    }
  }
  g.shots = g.shots.filter(s => s.t > 0);
}
function nearThings(g, h, dt) {
  for (const d of g.drops) { if (!g.shared) d.t -= dt; if (d.t > 0 && h.hp > 0 && h.hp < h.maxHp && Math.hypot(d.x - h.x, d.z - h.z) < 1.1) { d.t = 0; h.hp = Math.min(h.maxHp, h.hp + 25); g.fx.push(['heal', h.x, h.z]); } }
  g.drops = g.drops.filter(d => d.t > 0);
  if (h.hp <= 0) return;
  for (const [cx, cz] of g.area==='maa'?Land.fires(g,h):cellsOf(g.area, 'F')) {
    if (Math.hypot(mid(cx) - h.x, mid(cz) - h.z) > 2.4) continue;
    const r = g.area==='maa'?Land.local(g,cx,cz):restAt(g,cx,cz);
    if (g.rest.area !== r.area || g.rest.x !== r.x || g.rest.z !== r.z) { g.rest = r; g.fx.push(['rest', mid(cx), mid(cz)]); }
    h.hp = Math.min(h.maxHp, h.hp + 40 * dt);
    if (g.fire || Saga.hasGlow(g) || Saga.usable(h.path)) h.word = Math.min(HERO.words, h.word + dt);
  }
  const edge = g.area==='maa' && !g.sword && (h.z<.5*CELL || h.x>19.5*CELL);
  if(edge && !g.edge) g.fx.push(['hint','Metsään ei kannata mennä paljain käsin.']);
  g.edge=edge;
  // The ice across a way that is still shut is told of a step before it is touched.
  const door=AREAS[g.area]?.cave && h.z<1.6*CELL &&
    letterAt(g.area,Math.floor(h.x/CELL),0)==='G' && !Chapters.unlocked(g,AREAS[g.area].north);
  if(door && !g.door) g.fx.push(['hint','Jää sulkee tien. Kuuntele sydänkiveä.']);
  g.door=door;
  if (letterAt(g.area, Math.floor(h.x / CELL), Math.floor(h.z / CELL)) === 'G') {
    if(g.area==='maa') {
      const north=h.z<-35*CELL;
      const dest={area:'2:sydan',x:7*CELL,z:mid(north?1:11)};
      enter(g,dest.area,dest);
      g.rest=dest;
      g.fx.push(['area']);
      return;
    }
    const A = AREAS[g.area], north = h.z < A.map.length * CELL / 2, to = north ? A.north : A.south;
    if (!to) return;
    if(!Chapters.unlocked(g,to)) {
      h.z+=CELL*.6;
      return;
    }
    if (!g.sword) { h.z += CELL * 0.6; g.fx.push(['hint', 'Metsään ei kannata mennä paljain käsin.']); return; }
    const m = AREAS[to].map, gate = cellsOf(to, 'G').filter(p => north ? p[1] === m.length - 1 : p[1] === 0)[0];
    if (g.shared) g.heroes = [h];
    enter(g, to, { x: (gate[0] + 1) * CELL, z: mid(gate[1]) + (north ? -1 : 1) * CELL * 1.2 });
    g.rest = { area: to, x:(gate[0]+1)*CELL,z:mid(gate[1])+(north?-1:1)*CELL*1.2 };
    g.fx.push(['area']);
  }
}

// ---- What is kept (ui.js writes it) ----
const SAVE_V = 1;
// Completed mill saves use story.step alone to keep future chapters within the save budget.
function pack(g) { const h = g.heroes[0]; return { v: SAVE_V, story: {chapter: g.chapter || 1, step:g.q,...(g.field?{field:g.field}:{}),...(g.sun?{sun:g.sun}:{}),...(g.mill?{mill:g.mill}:{}),...(g.chapter>=4?{first:g.first,seen:g.seen}:{})}, rev: g.rev || 0, registered: !!g.registered, maxHp: h.maxHp, damage: h.damage, gear: h.gear, ...(g.mill?{}:{q:g.q}), ...(g.sun && !g.met.length?{}:{met:g.met}), sword: g.sword, fire: g.fire, open: g.open, rest: g.rest, lvl: h.lvl, xp: h.xp }; }
// The game a save holds, or null when it cannot be read as one.
function unpack(s) {
  const num = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if(!s || ['sword','fire','open'].some(k=>typeof s[k]!=='boolean') ||
      (s.registered!==undefined && typeof s.registered!=='boolean') ||
      (s.rev!==undefined && !num(s.rev,0,Number.MAX_SAFE_INTEGER)) ||
      (s.story!==undefined && (!s.story || !num(s.story.chapter,1,100)))) return null;
  if (s.story) {
    if (!Chapters.validMill(s.story) || !Chapters.get(s.story.chapter)) return null;
    s = {...(s.story.sun?{met:[]}:{}),...s,q:s.story.step};
  }
  if (!s || s.v !== SAVE_V || !num(s.q, 0, Chapters.get(s.story?.chapter??1).last) || !num(s.lvl, 1, Number.MAX_SAFE_INTEGER) || !num(s.xp, 0, xpFor(s.lvl)-1) || !Array.isArray(s.met) || !s.rest || typeof s.rest.area !== 'string' || s.rest.area==='maa' || !Chapters.area(s.rest.area) || !Number.isFinite(s.rest.x) || !Number.isFinite(s.rest.z)) return null;
  const g = newGame(), h = g.heroes[0];
  Object.assign(g, { chapter:s.story?.chapter??1, q: s.q, met: s.met.filter(m => m === 'martta' || m === 'onni'), sword: !!s.sword, fire: !!s.fire, open: !!s.open, rest: { area: s.rest.area, x: s.rest.x, z: s.rest.z } });
  if(s.story?.field) g.field=s.story.field;
  if(g.chapter>=4) {
    if(s.story.sun) g.sun=s.story.sun;
    if(s.story.mill) g.mill=s.story.mill;
    Object.assign(g,{first:s.story.first,seen:s.story.seen});
    if(g.chapter>4 && !s.path) {
      // The phone stores just the choice bits. The world validates the choir.
      if(!num(g.first,1,3) || !num(g.seen,1,7) || !(g.seen & (1<<(g.first-1)))) return null;
    } else if(!Chapters.get(4)?.validEnding({...g,heroes:[{path:s.path}]},!s.path)) return null;
  } else if(s.story?.first!==undefined || s.story?.seen!==undefined) return null;
  h.lvl = s.lvl; h.xp = s.xp;
  h.maxHp = num(s.maxHp, 1, hpAt(h.lvl)) ? s.maxHp : hpAt(h.lvl);
  h.damage = num(s.damage, 1, dmgAt(h.lvl)) ? s.damage : dmgAt(h.lvl);
  h.gear = num(s.gear, 0, 99) ? s.gear : 0;
  if (typeof s.key === "string" && /^[a-f0-9]{32}$/.test(s.key)) g.key = s.key;
  g.registered = s.registered === true;
  g.rev = num(s.rev, 0, Number.MAX_SAFE_INTEGER) ? s.rev : 0;
  if (!Chapters.unlocked(g,g.rest.area)) return null;
  if(g.rest.area==='metsa' && ((g.open?SOLID.replace('X',''):SOLID).includes(AREAS.metsa.map[Math.floor(g.rest.z/CELL)]?.[Math.floor(g.rest.x/CELL)] ?? '#') ||
     !Land.restore(g))) return null;
  enter(g, g.rest.area, g.rest);
  if (solidAt(g, h.x, h.z)) return null;
  h.hp = h.maxHp; h.word = g.fire ? HERO.words : 0;
  return g;
}

// The Worker imports these classic scripts as modules.
if (typeof window === 'undefined') Object.assign(globalThis, { contactAt, foeLane, foeWalls, ramFoe, fits, solidAt, solidCell, letterAt, hpAt, dmgAt, xpFor, cellsOf, restAt, clamp, mid, HERO, KIND, newGame, enter, newFoe, walk, heroWalk, rnd, stepHero, stepShots, hurtHero, nearThings, pack, unpack, spotNear, goalSpot, gain });
