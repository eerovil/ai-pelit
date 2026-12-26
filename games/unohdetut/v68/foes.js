'use strict';
// Unohdetut v3 (#721): how the enemies think. Every attack is shown before it lands: `wind` is the
// warning (draw3d.js paints where it will hit), `act` the attack, `rest` the opening after it.
function lit(l,f,time) {
  return l.start<=time && time<l.end && Math.hypot(l.x-f.x,l.z-f.z)<=3 && Land.permits(l.access,f);
}
function flinch(g,f) {
  if(KIND[f.kind].boss || f.hp<=0) return;
  for(const l of g.lights) {
    if(l.seen.has(f) || !lit(l,f,g.t)) continue;
    l.seen.add(f);
    if(f.st==='chase' || f.st==='idle') {
      f.st='rest'; f.t=.35; f.awake=true;
    }
  }
}
// Only route free walking, never an attack already aimed. Keep the path
// private to the simulation and reuse it while the target stays in its cell.
const forestRoutes=new WeakMap();
function forestStep(g,f,target,r) {
  if(f.chapter!==1 || KIND[f.kind].boss || (g.area!=='maa' && g.area!=='metsa')) return;
  const cell=x=>Math.floor(x/CELL), x=cell(f.x),z=cell(f.z);
  if(g.area==='maa' && !['metsa','kyla'].includes(Land.region(x,z))) return;
  const view=foeWalls(g,f);
  function clear(p) {
    const dx=p.x-f.x,dz=p.z-f.z,n=Math.ceil(Math.hypot(dx,dz)/.25);
    for(let i=1;i<=n;i++) if(!fits(view,f.x+dx*i/n,f.z+dz*i/n,r+.025)) return false;
    return true;
  }
  if(clear(target)) { forestRoutes.delete(f); return; }
  const tx=cell(target.x),tz=cell(target.z);
  let path=forestRoutes.get(f);
  if(!path || path.tx!==tx || path.tz!==tz || !path.steps.length) {
    const queue=[{a:x,b:z}],seen=new Set([x+','+z]);
    for(let i=0;i<queue.length && i<192;i++) {
      const node=queue[i],{a,b}=node;
      if(a===tx && b===tz) {
        const steps=[];
        for(let p=node;p;p=p.prev) steps.push({x:mid(p.a),z:mid(p.b)});
        path={tx,tz,steps};
        forestRoutes.set(f,path);
        break;
      }
      for(const [u,v] of [[a+1,b],[a-1,b],[a,b+1],[a,b-1]]) {
        const key=u+','+v;
        if(seen.has(key)) continue;
        seen.add(key);
        if(fits(view,mid(u),mid(v),r)) queue.push({a:u,b:v,prev:node});
      }
    }
    if(path?.tx!==tx || path.tz!==tz) return;
  }
  const steps=path.steps;
  while(steps.length>1 && clear(steps[steps.length-2])) steps.pop();
  const next=steps.at(-1);
  if(!next) return;
  const dx=next.x-f.x,dz=next.z-f.z,d=Math.hypot(dx,dz);
  if(d<.08) { steps.pop(); return; }
  return [dx/d,dz/d];
}
const wakeReach=(f,gate=Land.gateWolf(f))=>gate?11:KIND[f.kind].see;
function stepFoe(g, f, dt, elapsed=dt) {
  if(f.resist>0 && f.st==='stun') dt=elapsed;
  if(f.resist>0) f.resist=Math.max(0,f.resist-elapsed);
  const base=KIND[f.kind];
  const k=f.chapter>1 || f.giant ? {...base,hp:f.maxHp,dmg:Math.round(base.dmg*Saga.growth(f.chapter).damage*(f.giant?1.5:1))} : base;
  f.hurt = Math.max(0, f.hurt - dt); f.t -= dt;
  if (f.hp <= 0) return;
  const queen=f.kind==='louhi' || f.kind==='velka';
  let h = null, d = 1e9;
  const side=g.area==='maa'?Land.boundary(f.x0,f.z0):null;
  const gate=side!==null && Land.gateWolf(f);
  for (const o of g.heroes) {
    if(gate && Land.region(Math.floor(o.x/CELL),Math.floor(o.z/CELL))==='kyla') continue;
    const e=Math.hypot(o.x-f.x,o.z-f.z);
    if(o.hp<=0 || e>=d || queen && !Chapters.get(f.chapter).court(o)) continue;
    if(side!==null && Land.boundary(o.x,o.z)!==side || !Land.permits(g.personal?.(o.id),f)) continue;
    d=e; h=o;
  }
  if (!h && queen && f.awake) {
    Object.assign(f,{x:f.x0,z:f.z0,hp:f.maxHp,move:null,half:false,fan:null});
    if(f.kind==='velka') g.waves=g.waves.filter(w=>w.source!==f);
    else g.shots=g.shots.filter(s=>!s.court);
  }
  if(!h && (k.ai==='mill' || k.ai==='stamp')) {
    delete f.opening;
    delete f.angle; delete f.casts; warned.delete(f);
  }
  if(!h && gate && (f.awake || f.st==='home')) {
    const x=f.x0-f.x,z=f.z0-f.z,d=Math.hypot(x,z);
    if(f.st!=='home') f.t=0;
    f.awake=false;
    if(d>.4 && f.t>-12) {
      f.st='home'; f.a=Math.atan2(x,z);
      go(g,f,x/d,z/d,k.v*1.5,dt,true);
      return;
    }
    f.x=f.x0; f.z=f.z0; f.hp=f.maxHp;
  }
  if (!h) { delete f.lane; f.st = 'idle'; f.awake = false; return; }
  const ux = (h.x - f.x) / (d || 1), uz = (h.z - f.z) / (d || 1);
  if (f.st === 'idle') {
    if (d < wakeReach(f,gate) || f.awake) { f.awake = true; f.st = 'chase'; f.t = k.boss ? 0.8 : 0.3; g.fx.push(['wake-foe', f.x, f.z, f.kind]); }
    return;
  }
  // Too far from home and from the hero: back to its place, well again.
  if (!k.boss && d > k.see * 1.7 && f.st === 'chase') { f.awake = false; f.st = 'home'; }
  if (f.st === 'home') {
    const hx = f.x0 - f.x, hz = f.z0 - f.z, e = Math.hypot(hx, hz);
    if (d < k.see * 0.8) { f.st = 'chase'; f.t = 0.2; } else if (e < 0.4 || f.t < -12) { f.x = f.x0; f.z = f.z0; f.hp = k.hp; f.st = 'idle'; } else { f.a = Math.atan2(hx, hz); go(g,f,hx/e,hz/e,k.v,dt,true); }
    return;
  }
  if (f.st === 'stun') { if (f.t <= 0) { delete f.lane; f.st = 'chase'; f.t = 0.4; } return; }
  if (f.st === 'rest') { if (f.t <= 0) { f.st = 'chase'; f.t = 0.2 + rnd(g) * 0.5; } return; }
  // Alert at the gate, but only close in once the hero is in the forest.
  if(gate && f.st==="chase" && d>=k.see && f.t>0) return;
  if(f.st==='chase' && d<k.see*1.7) {
    const turn=forestStep(g,f,h,k.r*.8);
    if(turn) return go(g,f,...turn,k.v,dt);
  }
  FOE[k.ai||f.kind](g, f, h, d, ux, uz, dt, k);
}
const wind = (f, t, ux, uz) => { f.st = 'wind'; f.t = f.t0 = t; f.dx = ux; f.dz = uz; f.a = Math.atan2(ux, uz); f.did = false; };
const go = (g, f, dx, dz, v, dt, home=false) => {
  if(home) [dx,dz]=forestStep(g,f,{x:f.x0,z:f.z0},KIND[f.kind].r*.8) || [dx,dz];
  f.a = Math.atan2(dx, dz); return walk(g, f, dx * v * dt, dz * v * dt, KIND[f.kind].r * 0.8); };
// Search clear spokes from the hero. The full wolf must fit all the way
// back, even at a narrow corner. Prefer the far side for the second wolf.
const partners=new WeakMap(), awaitingWolves=new WeakSet();
function wolfPair(g,h,heroes=g.heroes) {
  const options=[], r=KIND.susi.r, probe=newFoe('susi',h.x,h.z);
  const region=g.area==='maa' && Land.region(Math.floor(h.x/CELL),Math.floor(h.z/CELL));
  const others=[...heroes,...g.foes].filter(o=>o.hp>0 && Math.hypot(o.x-h.x,o.z-h.z)<12);
  for(let i=0;i<32;i++) {
    const a=i*Math.PI/16, dx=Math.sin(a), dz=Math.cos(a);
    // The camera looks north. A long southern approach starts under
    // the thumb controls, especially when the hero keeps running north.
    const reach=dz>0?6.4:8.7;
    const limit=Math.min(reach,foeLane(g,probe,dx,dz,10,r).stop-.001);
    for(let d=limit;d>=1.2;d-=.5) {
      const x=h.x+dx*d,z=h.z+dz*d;
      if(region && Land.region(Math.floor(x/CELL),Math.floor(z/CELL))!==region) continue;
      if(!fits(g,x,z,r) || others.some(o=>Math.hypot(o.x-x,o.z-z)<r+(KIND[o.kind]?.r||HERO.r))) continue;
      const f=newFoe('susi',x,z);
      if(Land.gateWolf(f)) continue;
      const cover=!fits(g,x,z,1.9);
      options.push({f,dx,dz,score:d+(cover?.6:0)-Math.abs(dx)*4});
      break;
    }
  }
  const first=options.sort((a,b)=>b.score-a.score)[0];
  if(!first) return [];
  const score=o=>o.score-3*(o.dx*first.dx+o.dz*first.dz);
  const second=options.filter(o=>Math.hypot(o.f.x-first.f.x,o.f.z-first.f.z)>1)
    .sort((a,b)=>score(b)-score(a))[0];
  if(!second) return [];
  const wolves=[first.f,second.f];
  wolves.forEach((f,i)=>{
    Object.assign(f,{awake:true,st:'chase',t:1.1+.6*i});
    partners.set(f,{other:wolves[1-i],ready:g.t+1.1+.6*i});
  });
  return wolves;
}

// Carry the same endpoint through snapshots even when the picture lags.
function elkLane(g,f) {
  const {stop,wood}=foeLane(g,f,f.dx,f.dz,56);
  // Keep the next charge outside the rounded corner despite floating-point error.
  const length=Math.min(56,Math.max(0,stop-.0001));
  return {x:f.x+f.dx*length,z:f.z+f.dz*length,tree:wood,wall:stop<=56};
}

// The gate and roaming pack have longer run-ups than summoned wolves.
const leapTime=f=>Land.gateWolf(f) || f.pack ? .91 : .78;
// Where a leap ends at the latest. The place and the clock must be from the same moment.
function leapEnd(g,f) {
  const reach=11*(f.st==='act'?Math.max(0,f.t):leapTime(f)), d=Math.min(reach,foeLane(g,f,f.dx,f.dz,reach).stop);
  return {x:f.x+f.dx*d,z:f.z+f.dz*d};
}
const busy = (g,f) => g.foes.filter(o => (g.area!=='maa' || Math.hypot(o.x-f.x,o.z-f.z)<20) && (KIND[o.kind].ai||o.kind) === 'susi' && (o.st === 'wind' || o.st === 'act')).length;
// Only heroes present for the warning can be hit. Keep references off the wire.
const warned=new WeakMap();
// Which way a wolf circles so that the pack comes from different sides: away from the nearest other
// wolf as the hero sees them, 0 when they are apart. Only chapter one's, and only between attacks.
function apart(g,f,h) {
  if(f.kind!=='susi' || (f.chapter||1)!==1) return 0;
  let turn=0,near=.9;
  for(const o of g.foes) {
    if(o===f || o.hp<=0 || !o.awake || o.kind!=='susi' || Math.hypot(o.x-h.x,o.z-h.z)>7) continue;
    const a=Math.atan2(f.x-h.x,f.z-h.z)-Math.atan2(o.x-h.x,o.z-h.z), b=Math.atan2(Math.sin(a),Math.cos(a));
    if(Math.abs(b)<near) { near=Math.abs(b); turn=b<0 || !b && g.foes.indexOf(f)<g.foes.indexOf(o)?-1:1; }
  }
  return turn;
}
const FOE = {
  // Runs up, crouches, leaps. At most two leap at a time; the others circle.
  susi(g, f, h, d, ux, uz, dt, k) {
    if (f.st === 'chase') {
      const pair=partners.get(f);
      if (d < (f.kind==='susi'?4.9:3) && f.t <= 0 && (!pair || g.t>=pair.ready) && busy(g,f) < 2) {
        if(pair) {
          const other=partners.get(pair.other);
          if(other) other.ready=Math.max(other.ready,g.t+.6);
          partners.delete(f);
        }
        wind(f,f.kind==='susi'?.9:.5,ux,uz); return;
      }
      // Only close by (#1026): from farther out it came round in front of a running hero and bit more often.
      const turn=d<3.4?apart(g,f,h):0;
      if(turn) {
        const on=d>2.4?1:0, v=k.v*dt/Math.hypot(1,on);
        walk(g,f,(-uz*turn+ux*on)*v,(ux*turn+uz*on)*v,k.r*.8); f.a=Math.atan2(ux,uz);
      } else if (d > 2.4) go(g, f, ux, uz, k.v, dt);
      else { const s = f.x0 > f.z0 ? 1 : -1; walk(g, f, -uz * s * 2 * dt, ux * s * 2 * dt, k.r * 0.8); f.a = Math.atan2(ux, uz); }
    } else if (f.st === 'wind') { if (f.t <= 0) { f.st = 'act'; f.t += f.kind==='susi'?leapTime(f):.3; } }
    else {
      if(f.kind!=='susi') {
        walk(g,f,f.dx*11*dt,f.dz*11*dt,k.r*.8);
        if(!f.did && d<1.1 && hurtHero(g,h,k.dmg,f.dx,f.dz,f)) f.did=true;
        if(f.t<=0) { f.st='rest'; f.t=.9; }
        return;
      }
      const length=11*Math.max(0,Math.min(dt,f.t+dt));
      const hit=o=>
        (g.area!=='maa' || (Land.boundary(o.x,o.z)===Land.boundary(f.x0,f.z0) &&
          (!Land.gateWolf(f) || Land.region(Math.floor(o.x/CELL),Math.floor(o.z/CELL))!=='kyla'))) &&
        Land.permits(g.personal?.(o.id),f) && hurtHero(g,o,k.dmg,f.dx,f.dz,f);
      const stop=ramFoe(g,f,f.dx*length,f.dz*length,false,hit);
      if(f.st==='stun') return;
      if (stop || f.t <= 0 || f.did) { f.st = 'rest'; f.t = 0.9; }
    }
  },
  // Keeps its distance and throws a slow shard of ice.
  halla(g, f, h, d, ux, uz, dt, k) {
    if (f.st === 'chase') {
      if (d < 7.5 && f.t <= 0) { wind(f, 0.6, ux, uz); return; }
      if (d > 6.5) go(g, f, ux, uz, k.v, dt); else if (d < 4) { go(g, f, -ux, -uz, k.v, dt); f.a = Math.atan2(ux, uz); }
    } else if (f.st === 'wind') {
      if(f.kind==='kehraaja') { ux=f.dx; uz=f.dz; }
      f.a = Math.atan2(ux, uz);
      if (f.t <= 0) { g.shots.push({ boundary:g.area==='maa'?Land.boundary(f.x0,f.z0):undefined, x: f.x + ux * 0.6, z: f.z + uz * 0.6, dx: ux, dz: uz, v: 6.5, t: 2, chapter:f.chapter,kind:f.kind,dmg: k.dmg }); g.fx.push(['throw', f.x, f.z]); f.st = 'rest'; f.t = 1.1; }
    } else f.st = 'chase';
  },
  // Slow, and slams the ground all round itself.
  kanto(g, f, h, d, ux, uz, dt, k) {
    if (f.st === 'chase') { if (d < 2.4 && f.t <= 0) wind(f, 0.85, ux, uz); else if (d > 1.5) go(g, f, ux, uz, k.v, dt); }
    else { if (f.t <= 0) { slam(g, f, SLAM, k.dmg); f.st = 'rest'; f.t = 1.3; } }
  },
  mill(g,f,h,d,ux,uz,dt,k) {
    const sweep=f.kind==='tonttu',hall=Land.boundary(f.x0,f.z0);
    if(f.st==='chase') {
      if(f.t>0) return;
      wind(f,sweep?4:1.75,ux,uz);
      const players=g.heroes.filter(o=>Land.boundary(o.x,o.z)===hall && Land.permits(g.personal(o.id),f));
      warned.set(f,new Map(players.map(o=>[o,{x:o.x,z:o.z}])));
      if(sweep) f.angle=f.a-Math.PI/2;
      else f.casts=players.map(({x,z})=>({x,z}));
      return;
    }
    const marks=warned.get(f);
    // Opposed arms turn half a revolution. Resolve once per fighter,
    // including the last fraction of the arc, even on a slow server tick.
    const before=f.angle;
    if(sweep) f.angle=f.a-Math.PI/2+Math.PI*clamp(1-f.t/f.t0,0,1);
    for(const o of g.heroes) {
      const mark=marks?.get(o);
      if(!mark || mark.done || Land.boundary(o.x,o.z)!==hall || !Land.permits(g.personal(o.id),f)) continue;
      const dx=o.x-f.x,dz=o.z-f.z,r=Math.hypot(dx,dz);
      if(Math.hypot(o.x-mark.x,o.z-mark.z)>1.5) mark.moved=true;
      if(sweep) {
        const a=Math.atan2(dx,dz)-before;
        const arc=(a%Math.PI+Math.PI)%Math.PI;
        if(r>10 || r>1 && arc>f.angle-before+.65/r && arc<Math.PI-.65/r) continue;
      } else if(f.t>1e-9 || !f.casts.some(c=>Math.hypot(c.x-o.x,c.z-o.z)<k.radius)) continue;
      mark.done=true;
      mark.hit=hurtHero(g,o,k.dmg,sweep?0:dx/(r||1),sweep?0:dz/(r||1),f);
    }
    if(f.t>1e-9) return;
    delete f.casts;
    delete f.angle;
    if([...marks.values()].some(m=>!m.hit && (m.moved || m.done))) {
      f.st='stun'; f.t+=3.8;
      g.fx.push(['crash',f.x,f.z]);
    } else { f.st='chase'; f.t+=.55; }
  },
  nielu(g,f,h,d,ux,uz,dt,k) {
    if(f.st==='chase') {
      if(d>2.6) go(g,f,ux,uz,3.8,dt);
      else if(f.t<=0) {
        wind(f,1.25,ux,uz);
        warned.set(f,new WeakSet(g.heroes.filter(o=>Land.boundary(o.x,o.z)==='10:pirtti')));
      }
      return;
    }
    if(f.t>1e-9) return;
    for(const o of g.heroes) {
      if(!warned.get(f)?.has(o) || Land.boundary(o.x,o.z)!=='10:pirtti') continue;
      if(o.dodge>0) {
        o.gleam=true;
        o.flame=100;
      } else {
        o.gleam=false;
        o.flame=15;
        hurtHero(g,o,k.dmg,0,0,f);
      }
    }
    f.st='rest'; f.t=2.6;
  },
  salpa(g,f,h,d,ux,uz,dt,k) {
    if(f.n<3 && f.hp<=Math.ceil(f.maxHp*(3-f.n)/4)) {
      const [x,z]=[[-4,-2],[4,-2],[0,3]][f.n++];
      Object.assign(f,{x:f.x0+x*CELL,z:f.z0+z*CELL,st:'chase',t:.5});
      return;
    }
    if(f.t>1e-9) return;
    if(f.st==='chase') return wind(f,.85,ux,uz);
    for(const angle of [-.32,0,.32]) {
      const a=f.a+angle;
      g.shots.push({boundary:Land.boundary(f.x,f.z),x:f.x,z:f.z,dx:Math.sin(a),dz:Math.cos(a),
        v:9,t:2.8,chapter:f.chapter,kind:f.kind,dmg:k.dmg});
    }
    g.fx.push(['throw',f.x,f.z]);
    f.st='rest'; f.t=1.35;
  },
  stamp(g,f,h,d,ux,uz,dt,k) {
    if(f.t>1e-9) return;
    const inside=o=>o.hp>0 && Land.boundary(o.x,o.z)===Land.boundary(f.x0,f.z0) && Land.permits(g.personal?.(o.id),f);
    if(f.st==='chase') {
      delete f.opening;
      wind(f,f.hp<k.hp/2?1.12:1.4,ux,uz);
      warned.set(f,new WeakMap(g.heroes.filter(inside).map(o=>[o,o.x>=f.x?1:-1])));
      if(k.sweep) {
        f.side=f.side===1?-1:1;
        f.casts=[{x:f.x,z:f.z,side:f.side}];
        return;
      }
      f.casts=g.heroes.filter(inside).map(({x,z})=>({x,z}));
      return;
    }
    if(k.sweep) {
      g.fx.push(['slam',f.x,f.z,3]);
      for(const hero of g.heroes) if(inside(hero) && warned.get(f).has(hero) &&
          (hero.x>=f.x?1:-1)===f.side) hurtHero(g,hero,k.dmg,0,0,f);
    } else {
      for(const {x,z} of f.casts) g.fx.push(['slam',x,z,k.radius]);
      for(const hero of g.heroes) if(inside(hero) && warned.get(f).has(hero) && f.casts.some(({x,z})=>Math.hypot(hero.x-x,hero.z-z)<k.radius)) {
        hurtHero(g,hero,k.dmg,0,0,f);
      }
    }
    // A stamp over the forge cracks its casing. The blade leaves its
    // opposite flank exposed. One link breaks per counter, even in a crowd.
    const clear=o=>k.sweep?(o.x>=f.x?1:-1)!==f.side:
      !f.casts.some(c=>Math.hypot(c.x-o.x,c.z-o.z)<k.radius);
    const safe=g.heroes.filter(o=>inside(o) && warned.get(f).has(o) && clear(o) &&
      (!k.sweep || warned.get(f).get(o)===f.side));
    if(safe.length && (k.sweep || f.casts.some(c=>Math.hypot(c.x-f.x,c.z-f.z)<4))) {
      f.opening=true;
      Object.defineProperty(f,'counters',{value:new WeakSet(safe),configurable:true});
    }
    f.casts=null;
    f.st='rest'; f.t+=.75;
  },
  velka(...args) { Chapters.get(4).shadow(...args); },
  louhi(g,f,h,d,ux,uz,dt,k) {
    if(f.t>1e-9) return;
    if(f.st==='chase') {
      if(!f.half && f.hp<k.hp/2) {
        f.half=true;
        g.fx.push(['rage',f.x,f.z]);
      }
      f.move=f.half && f.move==='dive'?'fan':'dive';
      wind(f,f.move==='fan'?1.1:1.5,ux,uz);
      f.landing=f.move==='dive'?Chapters.get(3).landing(h):null;
      f.fan=f.landing?null:[-.52,0,.52].map(a=>({dx:Math.sin(f.a+a),dz:Math.cos(f.a+a)}));
      return;
    }
    if(f.move==='fan') {
      for(const ray of f.fan) g.shots.push({...ray,x:f.x,z:f.z,v:8,t:1.6,dmg:Math.round(k.dmg*.6),
        chapter:f.chapter,kind:f.kind,boundary:Land.boundary(f.x,f.z),court:true});
      g.fx.push(['throw',f.x,f.z]);
      f.st='rest'; f.t+=.7;
      return;
    }
    Object.assign(f,f.landing);
    let pinned=false;
    for(const light of g.lights) if(lit(light,f,g.t)) {
      pinned=true;
      g.credit(f,light.owner,light.access.q,light.access.chapter);
    }
    if(pinned) g.fx.push(['crash',f.x,f.z]);
    else slam(g,f,SLAM,k.dmg);
    f.st='stun'; f.t+=pinned?3:1;
  },
  // The elk of Hiisi (Kalevala, poem 13): charges until something stops it. A tree leaves it dazed.
  hirvi(g, f, h, d, ux, uz, dt, k) {
    if (!f.half && f.hp < k.hp / 2) {
      f.half = true; g.fx.push(['rage', f.x, f.z]);
      if(f.kind==='hirvi') awaitingWolves.add(f);
      else for(const s of [-1,1]) {
        const w=newFoe(k.summon||'susi',f.x,f.z,f.chapter);
        walk(g,w,s*5,2,.5);
        g.foes.push(Object.assign(w,{awake:true,st:'chase',t:1}));
      }
    }
    if(awaitingWolves.has(f)) {
      const wolves=wolfPair(g,h);
      if(wolves.length) awaitingWolves.delete(f);
      for(const w of wolves) {
        (g.elkPack??=new WeakMap()).set(w,f);
        g.foes.push(w);
      }
    }
    const fast = f.half ? 0.78 : 1;
    if (f.st === 'chase') {
      if (f.t > 0) { if (d > 3) go(g, f, ux, uz, k.v, dt); return; }
      delete f.lane;
      f.n++; f.move = d < 4 && f.n % 2 ? 'stomp' : 'charge';
      wind(f, (f.move === 'stomp' ? 0.8 : 1) * fast, ux, uz);
    } else if (f.st === 'wind') {
      // It keeps its eyes on the hero until just before it goes.
      if (f.move === 'charge' && !f.lane && f.t > 0.35 * fast) {
        f.dx = ux; f.dz = uz; f.a = Math.atan2(ux, uz);
      } else if(f.kind==='hirvi' && f.move==='charge') f.lane??=elkLane(g,f);
      if (f.t > 0) return;
      if (f.move === 'stomp') { slam(g, f, STOMP, k.dmg * 0.8); f.st = 'rest'; f.t = 0.8 * fast; } else { f.st = 'act'; f.t = 4; g.fx.push(['charge', f.x, f.z]); }
    } else {
      if(f.kind==='hirvi') {
        const lane=f.lane??=elkLane(g,f);
        const left=Math.hypot(lane.x-f.x,lane.z-f.z);
        const travel=Math.min(left,14*clamp(f.t+dt,0,dt));
        const hits=[];
        for(const o of g.heroes) {
          if(o.hp<=0 || !Land.permits(g.personal?.(o.id),f) ||
             g.area==='maa' && Land.boundary(o.x,o.z)!==Land.boundary(f.x0,f.z0)) continue;
          const hit=contactAt(o.x-f.x,o.z-f.z,f.dx,f.dz,k.r+.7);
          if(hit<=travel && (!lane.wall || hit<left)) hits.push({o,hit});
        }
        for(const {o,hit} of hits.sort((a,b)=>a.hit-b.hit)) {
          if(!hurtHero(g,o,k.dmg,f.dx,f.dz,f)) continue;
          f.x+=f.dx*hit; f.z+=f.dz*hit;
          f.st='rest'; f.t=.7; delete f.lane;
          return;
        }
        f.x+=f.dx*travel; f.z+=f.dz*travel;
        if(left<=travel && lane.wall) {
          f.st='stun'; f.t=2.4;
          const event=['crash',f.x,f.z];
          if(lane.tree) event.push(lane.tree,g.life?.(f),g.impact?.(f).id);
          g.fx.push(event);
        } else if(f.t<=0 || left<=travel) { f.st='rest'; f.t=.6; delete f.lane; }
        return;
      }
      const bx = f.x, bz = f.z, v = 14;
      walk(g, f, f.dx * v * dt, f.dz * v * dt, k.r * 0.8);
      if (!f.did && d < k.r + 0.7 && hurtHero(g, h, k.dmg, f.dx, f.dz,f)) { f.st = 'rest'; f.t = 0.7; return; }   // only a charge that was dodged ends in a tree
      if (Math.hypot(f.x - bx, f.z - bz) < v * dt * 0.75) { f.st = 'stun'; f.t = 2.4; g.fx.push(['crash', f.x, f.z]); } else if (f.t <= 0) { f.st = 'rest'; f.t = 0.6; }
    }
  },
};
const SLAM = 2.7, STOMP = 4.2;
function slam(g, f, r, dmg) {
  g.fx.push(['slam', f.x, f.z, r]);
  for (const h of g.heroes) { const dx = h.x - f.x, dz = h.z - f.z, d = Math.hypot(dx, dz); if (d < r + 0.2 && Land.permits(g.personal?.(h.id),f)) hurtHero(g, h, Math.round(dmg), dx / (d || 1), dz / (d || 1),f); }
}

// The Worker imports these classic scripts as modules.
if (typeof window === 'undefined') Object.assign(globalThis, { wolfPair, stepFoe, flinch, wind });
