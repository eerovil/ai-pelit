// One simulation per world. The private save key never appears in a snapshot.
import '../games/unohdetut/v2/maps.js';
import '../games/unohdetut/v2/story.js';
import '../games/unohdetut/v2/world.js';
import '../games/unohdetut/v2/foes.js';

export class SharedWorld {
  constructor(storage) {
    this.storage = storage;
    this.players = new Map();
    this.places = {};
    this.credit = new WeakMap();
    this.clock = 0;
    this.serial = 0;
    for (const id of Object.keys(AREAS)) {
      const area = newGame();
      enter(area, id, {x:0,z:0});
      area.heroes = [];
      area.spawns = new Set(area.foes);
      area.waiting = [];
      area.credit = (f, key) => {
        if (!this.credit.has(f)) this.credit.set(f, new Map());
        const p = this.players.get(key);
        if (p && !p.recorded) { this.store(key,p.h,p.g.rev || 0,p.g.q >= Q.ILPO); p.recorded = true; }
        this.credit.get(f).set(key, this.players.get(key)?.g.q);
      };
      area.personal = key => {
        const g = this.players.get(key)?.g;
        return g?.area === id ? g : null;
      };
      this.places[id] = area;
    }
  }

  join(key, save, name, outfit) {
    const g = unpack(save);
    if (!g) return null;
    const h = g.heroes[0];
    h.id = key;
    g.shared = true;
    const p = {key, g, h, name, outfit, id: ++this.serial, input:{}, paused:false};
    const reward = this.storage.get('reward:'+key);
    if (reward && reward.rev > g.rev) {
      // Only the server advances experience. Keep any later dialogue on the phone.
      Object.assign(h, reward.stats);
      h.hp = h.maxHp;
      g.rev = reward.rev;
      if (reward.won && g.q === Q.HIRVI) this.win(p);
    }
    this.players.set(key,p);
    return p;
  }
  leave(key) { this.players.delete(key); }
  win(p) {
    const at = SPOTS.find(s=>s.id==='ilpo');
    const g = p.g;
    g.q = Q.ILPO;
    g.rest = {area:'kyla', x:at.x*CELL+3, z:at.z*CELL+2};
    enter(g,'kyla',g.rest);
    p.h.hp = p.h.maxHp;
    p.input = {};
    p.paused = true;
    g.fx.push(['name']);
  }
  award(f) {
    for (const [key,q] of this.credit.get(f) || []) {
      const p = this.players.get(key);
      const old = this.storage.get('reward:'+key);
      const won = f.kind === 'hirvi' && q === Q.HIRVI;
      if (!p && !old) continue;
      const h = p?.h || {...old.stats};
      gain(p?.g || {fx:[]}, h, KIND[f.kind].xp);
      const rev = (old?.rev || 0)+1;
      this.store(key,h,rev,won || old?.won);
      if (p) {
        p.g.rev = rev;
        if (won && p.g.q === Q.HIRVI) this.win(p);
      }
    }
  }
  store(key,h,rev,won) {
    const {lvl,xp,maxHp,damage} = h;
    this.storage.put('reward:'+key,{rev,won:!!won,stats:{lvl,xp,maxHp,damage}});
  }
  command(p,m) {
    if (m.talk) {
      const s = spotNear(p.g,p.h);
      if (s && s.id === m.talk && !p.g.down) p.talk = s.id;
    }
    if (!m.pause && p.talk) {
      heard(p.g,p.talk);
      p.talk = null;
    }
    p.paused = !!m.pause;
    const axis = x => Number.isFinite(x) ? clamp(x,-2,2) : 0;
    p.input = {mx:axis(m.mx),mz:axis(m.mz),hit:!!m.hit,dodge:!!m.dodge,cast:!!m.cast};
    p.seq = m.seq;
  }
  step(dt) {
    this.clock += dt;
    const groups = new Map();
    for (const p of this.players.values()) {
      const a = this.places[p.g.area];
      if (!groups.has(a)) groups.set(a,[]);
      groups.get(a).push(p);
    }
    for (const [a,people] of groups) this.advance(a,people,dt);
  }
  advance(a,people,dt) {
    a.t += dt;
    a.heroes = [];
    a.fx = [];
    for (const p of people) {
      const {g,h} = p;
      Object.assign(g,{foes:a.foes,shots:a.shots,drops:a.drops,credit:a.credit});
      if (p.paused) continue;
      if (g.down > 0) {
        g.down = Math.max(0,g.down-dt);
        if (!g.down) {
          Object.assign(h,{x:g.rest.x,z:g.rest.z,hp:h.maxHp,word:g.fire?3:0,swing:0,dodge:0});
          g.fx.push(['wake']);
        }
        continue;
      }
      a.heroes.push(h);
      stepHero(g,h,p.input,dt);
      p.input.cast = p.input.dodge = false;
    }
    for (const f of a.foes) stepFoe(a,f,dt);
    stepShots(a,dt);
    for (const f of a.foes) if (f.hp <= 0) {
      this.award(f);
      a.fx.push(['fell',f.x,f.z,f.kind]);
      if (a.spawns.delete(f)) a.waiting.push({f,at:this.clock+25});
      if (f.kind!=='hirvi' && rnd(a)<0.45) a.drops.push({x:f.x,z:f.z,t:20});
    }
    a.foes = a.foes.filter(f=>f.hp>0);
    a.waiting = a.waiting.filter(({f,at})=>{
      if (at>this.clock || people.some(({h})=>Math.hypot(h.x-f.x0,h.z-f.z0)<5)) return true;
      const fresh = newFoe(f.kind,f.x0,f.z0);
      a.foes.push(fresh);
      a.spawns.add(fresh);
      return false;
    });
    a.drops = a.drops.filter(d=>(d.t-=dt)>0);
    for (const p of people) {
      const {g,h} = p;
      g.fx.push(...a.fx);
      if (p.paused || g.down) continue;
      g.drops = a.drops;
      nearThings(g,h,dt);
      if (g.area !== a.area) p.input = {};
      if (h.hp<=0) { g.down=2.2; p.input={}; g.fx.push(['down']); }
    }
    a.drops = a.drops.filter(d=>d.t>0);
  }
  snapshot(p) {
    const g = p.g, a = this.places[g.area];
    const others = [];
    for (const o of this.players.values()) {
      if (o===p || o.g.area!==g.area) continue;
      const {x,z,a,move,swing,combo,dodge,hp} = o.h;
      others.push({id:o.id,name:o.name,outfit:o.outfit,x,z,a,move,swing,combo,dodge,hp,sword:o.g.sword});
    }
    return {t:this.clock,seq:p.seq,area:g.area,save:pack(g),down:g.down,hero:{...p.h,id:'me'},others,
      foes:a.foes,shots:a.shots.map(({owner,...s})=>s),drops:a.drops,fx:g.fx.splice(0)};
  }
}
