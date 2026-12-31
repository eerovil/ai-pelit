// One simulation per world. The private save key never appears in a snapshot.
import '../games/unohdetut/v69/chapter1.js';
import '../games/unohdetut/v69/chapters.js';
import '../games/unohdetut/v69/chapter2.js';
import '../games/unohdetut/v69/chapter3.js';
import '../games/unohdetut/v69/chapter4.js';
import '../games/unohdetut/v69/chapter5.js';
import '../games/unohdetut/v69/chapter6.js';
import '../games/unohdetut/v69/chapter7.js';
import '../games/unohdetut/v69/chapter8.js';
import '../games/unohdetut/v69/chapter9.js';
import '../games/unohdetut/v69/chapter10.js';
import "../games/unohdetut/v69/chapter11.js";
import '../games/unohdetut/v69/chapter12.js';
import '../games/unohdetut/v69/chapter13.js';
import '../games/unohdetut/v69/world.js';
import "../games/unohdetut/v69/land.js";
import '../games/unohdetut/v69/path.js';
import '../games/unohdetut/v69/foes.js';

// Our own live checks (scripts/unohdetut_live.py) make their hero's key begin like this. Keys are
// otherwise random, so it marks nobody else, and it sorts last: the count below stops before it.
export const TEST_HERO='fffe57';

export class SharedWorld {
  constructor(storage, transaction=fn=>fn()) {
    this.transaction=transaction;
    this.storage = storage;
    this.players = new Map();
    this.places = Object.create(null);
    this.credit = new WeakMap();
    this.hitters = new WeakMap();
    this.now = ()=>Date.now();
    this.clock = 0;
    this.serial = 0;
  }
  // One bounded record for the original boss homes, independent of the
  // simulation clock (which stops when the last connection leaves).
  bossHome(a,f) {
    return [a.area,f.chapter,f.kind,f.x0,f.z0].join('/');
  }
  // The shooter alone learns which of their own blows an arrow belongs to. The
  // others are told only that somebody else hit.
  told(event,key) {
    const impact=event[0]==='hit' && event[5];
    if(!impact || this.hitters.get(impact)===key) return event;
    const {cue,...rest}=impact;
    return [...event.slice(0,5),{...rest,remote:true}];
  }
  waitingBoss(a,f) {
    if(!KIND[f.kind].boss) return false;
    if(!this.fallen) this.transaction(()=>{
      let row=this.storage.get('bosses');
      if(row===undefined) {
        row={version:1,deaths:{}};
        this.storage.put('bosses',row);
      }
      if(row?.version!==1 || row.deaths?.constructor!==Object ||
         !Object.entries(row.deaths).every(([home,t])=>
           /^[^/]+\/\d+\/\w+\/-?\d+(?:\.\d+)?\/-?\d+(?:\.\d+)?$/.test(home) &&
           Number.isSafeInteger(t) && t>=0)) throw Error('Invalid boss waits');
      this.fallen=row.deaths;
    },1);
    const home=this.bossHome(a,f);
    if(this.fallen[home]===undefined) return false;
    a.waiting.push({f,home});
    return true;
  }
  // Inside the same synchronous transaction as the rewards, or the return.
  recordBoss(home,time) {
    const row=this.storage.get('bosses');
    if(row?.version!==1 || JSON.stringify(row.deaths)!==JSON.stringify(this.fallen))
      throw Error('Boss waits changed');
    const deaths={...this.fallen};
    if(time===undefined) delete deaths[home];
    else deaths[home]=time;
    this.storage.put('bosses',{version:1,deaths});
    this.fallen=deaths;
  }
  needsBoss({g,h,paused,menu},f) {
    if(paused || menu || g.down || h.hp<=0 || g.chapter!==f.chapter ||
       Math.hypot(h.x-f.x0,h.z-f.z0)>KIND[f.kind].see) return false;
    const story=Chapters.get(f.chapter);
    if(f.kind==='hirvi' ? g.q!==Q.HIRVI :
       story.boss!==f.kind || g.q!==this.bossStep(f.chapter) || story.canFace && !story.canFace(g)) return false;
    return (!story.court || story.court(h)) && (g.area!=='maa' ||
      Land.here(g)===Land.region(Math.floor(f.x0/CELL),Math.floor(f.z0/CELL)) &&
      Land.permits(g,{kind:f.kind,x:f.x0,z:f.z0}));
  }
  place(id) {
    if (!this.places[id]) {
      const area = newGame();
      enter(area, id, {x:0,z:0});
      area.heroes = [];
      area.waiting = [];
      area.foes=area.foes.filter(f=>!this.waitingBoss(area,f));
      area.spawns = new Set(area.foes);
      area.lights=[];
      area.waves=[];
      area.life=f=>f.life??=('f'+(++this.serial));
      area.impact=(f,cue,owner)=>{
        const impact={id:++this.serial,life:area.life(f),cue};
        this.hitters.set(impact,owner);
        return impact;
      };
      area.credit = (f, key, step, chapter, hunts) => {
        if (!this.credit.has(f)) this.credit.set(f, new Map());

        const hits=this.credit.get(f);
        const g=this.players.get(key)?.g;
        const prev=hits.get(key);
        const hit=prev?.chapter===f.chapter && prev.q===this.bossStep(f.chapter)
          ?prev:{q:step??g?.q,chapter:chapter??g?.chapter??f.chapter};
        const jobs=hunts??(g?Saga.hunts(g.heroes[0].path):[]);
        if(jobs.length || prev?.hunts) hit.hunts=[...new Set([...(prev?.hunts||[]),...jobs])];
        hits.set(key,hit);
      };
      area.personal = key => {
        const g = this.players.get(key)?.g;
        return g?.area === id ? g : null;
      };
      this.places[id] = area;
    }
    return this.places[id];
  }

  validRow(row) {
    const s=row?.stats;
    return typeof row?.won==='boolean' && (row?.elkFalls===undefined || [0,1,2].includes(row.elkFalls)) && [3,5,8,10,17,21].includes(row?.schema) && !!s?.path &&
      (row.schema>=10)===(s.path.role===undefined) &&
      (row.schema===21 ? Number.isSafeInteger(s.path.serial) : (row.schema===17)===(s.path.jobs!==undefined)) && s?.registered && s.story && Chapters.validMill(s.story) &&
      Chapters.validKeys(s.story,s.path) &&
      (s.story.chapter<4 || (s.path.quests?.length===300 &&
        Chapters.get(4).validEnding({chapter:s.story.chapter,q:s.story.step,first:s.story.first,seen:s.story.seen,heroes:[s]}))) &&
      Number.isSafeInteger(row.rev) && row.rev>=0 && s.rev===row.rev &&
      (row.schema===3 || Array.isArray(s.path?.bag)) &&
      (row.schema<8 || ['seen','finds'].every(k=>Array.isArray(s.path[k]) &&
        s.path[k].every(id=>typeof id==='string'))) && Saga.valid(s.path,s.lvl);
  }
  storedChapter(row) {
    if(!row || !Number.isSafeInteger(row.rev) || row.rev<0 || typeof row.won!=='boolean') return null;
    const s=row.stats;
    if(!s || ![s.lvl,s.xp,s.damage,s.maxHp].every(Number.isSafeInteger)) return null;
    if(row.schema===undefined) return s.path || s.registered || s.story ? null : 1;
    const {chapter,step}=s.story || {};
    return Chapters.atlas.has(chapter) && Number.isInteger(step) && step>=0 &&
      step<=Chapters.get(chapter).last && this.validRow(row) ? chapter : null;
  }
  join(key, save, name, outfit, client=4, admit=()=>true, river=true,sampo=true,through=100,solid=false,early=false) {
    if (!unpack(save) || !Number.isSafeInteger(save.rev??0) || (save.rev??0)<0) return null;
    const row=this.storage.get('reward:'+key);
    if (row!==undefined && (!row || row.schema===undefined && (row.stats?.path || row.stats?.registered))) return null;
    if (!row && (save.rev || save.registered)) return null;
    if (row && (!Number.isSafeInteger(row.rev) || row.rev<(save.rev??0) ||
        typeof row.won!=='boolean' || !row.stats || (row.schema!==undefined && !this.validRow(row)))) return null;
    if (row && (!Number.isSafeInteger(row.stats.lvl) || !Number.isSafeInteger(row.stats.xp) ||
        !Number.isSafeInteger(row.stats.damage) || !Number.isSafeInteger(row.stats.maxHp))) return null;
    const current=row?.schema!==undefined;
    const g=unpack(current ? row.stats : {...save,...row?.stats});
    if (!g || !current && (g.chapter!==1 || AREAS[g.area].chapter)) return null;
    g.sampo=sampo; g.through=through; g.solid=solid; g.early=early;
    if(!river && g.chapter>=4 || !sampo && g.chapter>=5 || g.chapter>through) { admit(g,true); return null; }
    g.jobs=client===17 || client===19 || client===21 || client===22 || client===23 || client===24 || client===25 || client===26 || client===27;
    g.exploring=g.jobs || client===8 || client===10;
    if(g.exploring) client=7; // v8 uses the continuous-land movement protocol.
    g.client=client;
    if(client===7) {
      Chapters.get(2);
      Land.enterWorld(g);
      if(!fits(g,g.heroes[0].x,g.heroes[0].z,HERO.r)) return null;
      g.ground=new Set();
    }
    const h=g.heroes[0];
    if (current) {
      g.elkFalls=row.elkFalls||0;
      h.path=Saga.restore(row.stats.path);
      if(row.schema!==21) {
        const b=h.path, basic=Saga.kind(b);
        Object.assign(b,{basic,serial:0,iron:0,misses:0,dry:0,bag:[],worn:[-1,-1,-1],
          cleanup:Math.max(0,b.pending-1),pending:0,legacy:0,cursor:0,shortcuts:[null,null,null],
          best:[b.bonus,0,0],items:[b.bonus,0],weapon:0,coat:0,charm:0,renewed:true});
        delete b.offer;
        // Later chapters balance enemies against ordinary local equipment.
        if(g.chapter>1 && g.sword) for(let slot=0;slot<3;slot++) {
          Saga.add(b,{slot,...(slot?{}:{kind:basic}),chapter:g.chapter,power:Saga.growth(g.chapter).gear,rare:0});
          Saga.act(g,h,'use'+slot);
        }
        b.dry=0;
      }
      Saga.derive(h);
      h.hp=h.maxHp;
    }
    if(!g.jobs && Object.values(h.path.jobs||{}).some(([,q])=>q)) {
      admit(g,true);
      return null;
    }
    if (!admit(g) || client===3 && g.chapter>1) return null;
    h.id=key;
    g.shared=g.registered=true;
    g.rev=row?.rev??0;
    const p={key,g,h,name,outfit,id:++this.serial,river,input:{},paused:false};
    g.session=p.id;
    const continued=current && this.continueStory(g);
    if(current && row.schema!==21) this.change(p,()=>true,row.schema);
    else if(continued) this.change(p,()=>true);
    if (!current) {
      if (row?.won && g.q===Q.HIRVI) this.win(p);
      this.store(key,g,null,!!row?.won);
    }
    this.place(g.area);
    this.players.set(key,p);
    return p;
  }
  leave(key) {
    const p=this.players.get(key);
    this.players.delete(key);
    if (p) this.resetIfEmpty(this.place(p.g.area));
  }
  inFlight(a) { return a.shots.some(s=>s.access); }
  draining() { return Object.values(this.places).some(a=>this.inFlight(a)); }
  resetIfEmpty(a) {
    if(this.inFlight(a)) return;
    for (const {g} of this.players.values()) if (g.area===a.area && !g.down) return;
    // Keep dead enemies on their respawn timers. Only surviving original
    // spawns start fresh. Summoned wolves and old projectiles disappear.
    a.foes=a.area==='maa'?[]:Array.from(a.spawns,f=>newFoe(f.kind,f.x0,f.z0,f.chapter));
    a.spawns=new Set(a.foes);
    a.timers?.clear();
    a.lights=[];
    a.waves=[];
    a.shots=[];
    a.drops=[];
  }
  win(p) {
    const at = SPOTS.find(s=>s.id==='ilpo');
    const g = p.g;
    g.q = Q.ILPO;
    if(g.client===7) {
      p.h.hp=p.h.maxHp;
      p.input={};
      g.fx.push(['name']);
      return;
    }
    g.rest = {area:'kyla', x:at.x*CELL+3, z:at.z*CELL+2};
    enter(g,'kyla',g.rest);
    p.h.hp = p.h.maxHp;
    p.input = {};
    p.paused = true;
    g.fx.push(['name']);
  }
  change(p,apply,schema) {
    if (!apply()) return;
    this.transaction(()=>{
      const old=this.storage.get('reward:'+p.key);
      if (!this.validRow(old) || (schema?old.schema!==schema:old.schema<10) || old.rev!==(p.g.rev||0)) throw Error('Missing hero');
      p.g.rev=old.rev+1;
      this.store(p.key,p.g,old);
      return true;
    },1);
    return true;
  }
  together(group,apply) {
    if(!group.length) return;
    this.transaction(()=>{
      const rows=group.map(p=>{
        const row=this.storage.get('reward:'+p.key);
        if(this.players.get(p.key)!==p || !this.validRow(row) || row.rev!==p.g.rev ||
           row.stats.story.chapter!==p.g.chapter || row.stats.story.step!==p.g.q || row.stats.story.field!==p.g.field)
          throw Error('Stale party member');
        return row;
      });
      group.forEach((p,i)=>{
        apply(p);
        p.g.rev++;
        this.store(p.key,p.g,rows[i]);
      });
      return true;
    },group.length);
  }
  bossStep(n) {
    const story=Chapters.get(n);
    return story.bossStep??story.last-1;
  }
  continueStory(g) {
    if(g.chapter!==2 || g.q!==Chapters.get(2).last) return false;
    g.chapter=3;
    g.q=0;
    return true;
  }
  award(f,area) {
    const fighters=Array.from(this.credit.get(f) || [],([key,{q,chapter,hunts}])=>{
      const p=this.players.get(key);
      const old=this.storage.get('reward:'+key);
      if(!old) throw Error('Missing fighter');
      if(!this.validRow(old)) throw Error('Invalid fighter');
      const g=p?.g || unpack(old.stats);
      if(!g || (g.rev||0)!==old.rev || g.chapter!==old.stats.story.chapter ||
          g.q!==old.stats.story.step) throw Error('Invalid fighter');
      const won=f.kind==='hirvi' && chapter===1 && q===Q.HIRVI;
      return {p,key,g,old,won,hunts,chapter,q};
    });
    for(const {p,key,g,old,won,hunts,chapter,q} of fighters) {
      const h=g.heroes[0];
      if (!p) { h.path=Saga.restore(old.stats.path); Saga.derive(h); }
      gain(g,h,Saga.experience(f,h.lvl));
      const firstElk=won && !old.won && g.chapter===1 && g.q===Q.HIRVI;
      if(firstElk) h.path.elkName=true;
      const found=Saga.loot(h,f.kind,area.area==='maa'?Land.region(Math.floor(f.x0/CELL),Math.floor(f.z0/CELL)):area.area,
        f.chapter,hunts,f.giant,Math.random,firstElk);
      if(f.chapter===9) Chapters.get(9).victory(g,f,hunts);
      if(found && !h.path.offer) g.fx.push(['loot']);
      const story=Chapters.get(g.chapter||1);
      if(chapter===g.chapter && f.chapter===chapter && story.boss===f.kind && q===this.bossStep(chapter) &&
          g.q===q && (!story.canFace || story.canFace(g))) {
        g.q++;
        gain(g,h,Math.round(Saga.growth(chapter).xp*.65));
        this.continueStory(g);
      }
      if (won && g.q===Q.HIRVI && !(g.chapter>1)) {
        // The elk's original 100 XP includes its one-time story reward.
        gain(g,h,KIND.hirvi.xp-Math.round(Saga.growth(1).xp*.1));
        if(!p && area.area==='maa') g.client=7;
        this.win(p || {g,h});
      }
      g.rev=old.rev+1;
      this.store(key,g,old,won);
    }
  }
  store(key,g,old,victory=false) {
    const path=g.heroes[0].path;
    path.seen??=[];
    path.finds??=[];
    const stats={...pack(g),path};
    if(!Number.isSafeInteger(g.rev) || !Saga.valid(path,stats.lvl)) throw Error('Invalid inventory');
    // Offline contributors have only packed stats. Keep private progress on the row.
    const elkFalls=old?.elkFalls, won=victory || !!old?.won;
    this.storage.put('reward:'+key,{schema:21,rev:g.rev,won,stats,...(elkFalls?{elkFalls}:{})});
  }
  learnElk(p) {
    const {key,g}=p;
    const falls=g.elkFalls||0;
    if(falls>=2) return;
    this.transaction(()=>{
      const old=this.storage.get('reward:'+key);
      if(this.players.get(key)!==p || !this.validRow(old) || old.rev!==g.rev || old.won ||
         (old.elkFalls||0)!==falls || old.stats.story.chapter!==1 || old.stats.story.step!==Q.HIRVI)
        throw Error('Stale elk fight');
      this.storage.put('reward:'+key,{...old,elkFalls:falls+1,rev:g.rev+1,stats:{...old.stats,rev:g.rev+1}});
    },1);
    g.rev++;
    g.elkFalls=falls+1;
  }
  cleanup(p) {
    const b=p.h.path;
    if(!b.cleanup || this.players.get(p.key)!==p) return;
    const count=Math.min(32,b.cleanup);
    this.transaction(()=>{
      const row=this.storage.get('reward:'+p.key);
      if(row?.schema!==21 || row.rev!==p.g.rev || row.stats.path.cleanup!==b.cleanup) throw Error('Stale cleanup');
      for(let i=0;i<count;i++) this.storage.delete('waiting:'+p.key+':'+(b.cleanup-1-i));
      row.stats.path.cleanup-=count;
      this.storage.put('reward:'+p.key,row);
    },count+1);
    b.cleanup-=count;
  }
  fighting({g,h,key}) {
    if(g.down || h.hp<=0 || h.swing>0 || h.hurt>0 || (g.exploring && g.area==='maa' && !g.ground?.has(Land.block(h.x/CELL,h.z/CELL)))) return true;
    const a=this.place(g.area);
    return a.foes.some(f=>f.hp>0 && !['idle','home'].includes(f.st) && Land.permits(g,f) &&
      Math.hypot(f.x-h.x,f.z-h.z)<KIND[f.kind].see*1.7) ||
      Object.values(this.places).some(space=>space.shots.some(s=>s.owner===key ||
        (space===a && !s.mine && Math.hypot(s.x-h.x,s.z-h.z)<=s.v*s.t+1)));
  }
  command(p,m) {
    if(this.players.get(p.key)!==p) return;
    if (m.seq !== undefined && (!Number.isSafeInteger(m.seq) || m.seq<1 || m.seq<=(p.seq||0))) return;

    if(p.g.client===7 && (m.generation??0)!==(p.g.generation||0)) {
      if(m.action) p.result={seq:m.seq,ok:false};
      return;
    }
    if(p.g.client===7 && p.g.area==='maa' && Array.isArray(m.blocks) && m.blocks.length<=9) {
      const allowed=new Set(Land.around(p.h,2));
      p.g.ground=new Set(m.blocks.filter(key=>allowed.has(key) && !Land.get(key).missing));
    }
    if(m.action && !Number.isSafeInteger(m.seq)) return;
    if (m.action || m.pause || m.cancel) p.h.draw=0;
    if(typeof m.action==='string' && m.action.startsWith('ending:')) {
      const match=/^ending:([1-9]\d*):([0-3])$/.exec(m.action);
      const ending=Number(match?.[2]);
      p.seq=m.seq;
      p.result={seq:m.seq,ok:false};
      if(!match || !['lautta','sampo','aamu'].includes(p.talk) || Number(match[1])!==p.ferry) return;
      const prompt=p.talk;
      p.talk=p.ferry=null;
      p.input={}; p.paused=false;
      const {g,h}=p;
      if(!ending || g.down || h.hp<=0 || p.talkRev!==g.rev || m.rev!==g.rev ||
          spotNear(g,h)?.id!==prompt) return;
      // The private row decides even on a replay. Never spread a client save.
      this.transaction(()=>{
        const old=this.storage.get('reward:'+p.key);
        if(!this.validRow(old) || old.rev!==g.rev) throw Error('Stale ferry');
        const s=old.stats;
        if(prompt==='aamu') {
          if(s.story.chapter!==12 || s.story.step!==Chapters.get(12).last-1 || s.story.sun || ending>2) return;
          Object.assign(g,{sun:ending,q:Chapters.get(12).last,rev:g.rev+1});
          this.store(p.key,g,old);
          p.result={seq:m.seq,ok:true,sun:ending};
          return;
        }
        if(prompt==='sampo') {
          if(s.story.chapter!==8 || s.story.step!==3 || ending>2) return;
          Object.assign(g,{mill:ending,q:4,rev:g.rev+1});
          this.store(p.key,g,old);
          p.result={seq:m.seq,ok:true,mill:ending};
          return;
        }
        const patch=Chapters.get(4).selection({...s.story,q:s.story.step,heroes:[s]},ending);
        if(!patch) return;
        if(patch.seen) {
          Object.assign(g,patch,{rev:g.rev+1});
          this.store(p.key,g,old);
        }
        p.result={seq:m.seq,ok:true,ending};
      },1);
      return;
    }
    if (m.action) {
      const from=p.g.area,generation=p.g.generation;
      const ok=!p.g.down && !p.talk && m.rev===p.g.rev &&
        this.change(p,()=>Saga.act(p.g,p.h,m.action,this.fighting(p)));
      if(generation!==p.g.generation || p.g.area!==from) {
        p.call=p.answer=null;
        p.reading=p.paused=false;
      }
      p.result={seq:m.seq,ok:!!ok};
      if (p.g.area!==from) {
        this.place(p.g.area);
        this.resetIfEmpty(this.place(from));
        p.paused=false;
      }

      p.seq=m.seq;
      p.input={};
      return;
    }
    if (m.talk && m.pause) {
      const s = spotNear(p.g,p.h);
      if (s && (s.id!=='vene4' || p.river) && s.id === m.talk && !p.g.down && !p.talk) {
        p.talk=s.id; p.opening=m.seq;
        if(s.id==='aamu' || s.id==='lautta' || s.id==='sampo' && !p.g.mill) p.ferry=++this.serial;
        p.talkRev=p.g.rev;
      }
    }
    if (!m.talk && p.talk) {
      const from=p.g.area;
      this.change(p,()=>{
        const before=JSON.stringify(pack(p.g));
        const story=Chapters.get(Land.chapter(Land.here(p.g)));
        const correct=story.answer
          ? Number.isSafeInteger(p.opening) && p.opening===m.opening && p.h.hp>0 && story.answer(p.talk,m.finish)
          : m.finish===p.talk && (!story.scene || p.h.hp>0 && Number.isSafeInteger(p.opening) && p.opening===m.opening);
        if(p.g.client!==3 && (!correct || p.talkRev!==p.g.rev ||
          spotNear(p.g,p.h)?.id!==p.talk || p.g.down)) return false;
        const first=p.g.chapter||1;
        const changed=heard(p.g,p.talk);
        if(p.g.chapter>first) gain(p.g,p.h,Math.round(Saga.growth(p.g.chapter).xp*.38));
        return story.answer ? !!changed : JSON.stringify(pack(p.g))!==before;
      });
      if(from!==p.g.area) {
        this.place(p.g.area);
        this.resetIfEmpty(this.place(from));
      }
      p.talk = null; p.ferry=null;
    }
    const region=Land.here(p.g);
    p.menu=!!m.pause;
    const reading=p.menu && m.bag===true && !p.g.down && p.h.hp>0;
    const protectedReader=reading && (p.reading && p.paused || !this.fighting(p));
    p.reading=reading;
    p.paused = !!m.pause && (protectedReader || !!p.talk || (p.g.chapter===1 && region==='kyla' && p.g.q>=Q.ILPO) ||
      (p.g.client===7 && p.g.chapter===1 && region==='korpi' && p.g.q===Q.ILPO) ||
      (region==='3:sirppi' && p.g.chapter===3 && p.g.q===2 &&
        Math.hypot(p.h.x-Chapters.get(3).crack.x,p.h.z-Chapters.get(3).crack.z)<2) ||
      (region==='2:selka' && p.g.chapter===3 && !p.g.q) ||
      (AREAS[region].requires>0 && p.g.q===Chapters.get(p.g.chapter).last));
    const axis = x => Number.isFinite(x) ? clamp(x,-2,2) : 0;
    const prior=p.input, buffered=p.g.client>=6;
    const stale=buffered && (m.generation??0)!==(p.g.generation||0);
    if (stale || m.cancel || p.paused || p.g.down || (buffered && m.pause)) p.input={};
    else if (buffered) {
      // A steering update or release must not discard an unconsumed tap.
      // Deadlines use world time and never extend on a held button.
      const input=p.input={...prior,mx:axis(m.mx),mz:axis(m.mz),hit:!!m.hit && prior.hit && prior.press===m.press};
      for(const queued of input.queue || []) if(!m.hit || queued.press!==m.press) queued.hit=false;
      for (const [key,id] of [['tap','press'],['dodge','roll'],['cast','spell']]) {
        if (!m[key] || (key==='dodge' && !p.g.sword)) continue;
        const word=key==='cast' && m.word;
        if(key==='cast' && (word || p.h.path.special<=-2) && (!Number.isSafeInteger(m.spell) || m.spell<=0)) continue;
        if(Number.isSafeInteger(m[id])) {
          const seen=p.seenInputs??={};
          if(m[id]<=(seen[id]||0)) continue;
          seen[id]=m[id];
        }
        // The button was the mark's own word. Off the mark it is dropped, never turned into a skill.
        if(word) {
          if(Saga.wanted(p.g,p.h)?.word!==word) continue;
          Object.assign(input,{word,selection:undefined});
        } else if(key==='cast') {
          delete input.word;
          if(!(p.g.fire || Saga.hasGlow(p.g) || Saga.usable(p.h.path)) || p.h.word<1-.2/8) continue;
          if(p.h.path.special===-3 && (input.cast || p.h.wordT>1e-9 || p.h.word<1 || !Saga.hasAnswer(p.g))) continue;
          input.selection=p.h.path.special;
        }
        if(key==='tap') {
          if(input.tap) {
            const queue=input.queue??=[];
            if(queue.length<8) queue.push({press:m.press,hit:!!m.hit,tap:this.clock+.2});
            continue;
          }
          input.hit=!!m.hit;
        }
        input[key]=this.clock+.2;
        input[id]=Number.isSafeInteger(m[id]) && m[id]>0 ? m[id] : undefined;
        if (key==='dodge') input.angle=Number.isFinite(m.angle)?m.angle:undefined;
      }
    } else p.input={mx:axis(m.mx),mz:axis(m.mz),hit:!!m.hit,
      tap:!!(m.hit || prior.tap),dodge:p.g.sword && !!(m.dodge || prior.dodge),cast:!!(m.cast || prior.cast)};
    p.seq = m.seq;
  }
  step(dt) {
    for(const p of this.players.values()) {
      const v=p.h.forest;
      if(v?.phase!=='rush') continue;
      const left=v.until-this.clock;
      if(left>1e-9 && left<dt-1e-9) {
        this.step(left);
        this.step(dt-left);
        return;
      }
    }
    // Split at the locked impact. An input coming off cooldown after
    // this instant must not affect it, even in a long frame.
    for(const f of this.places.maa?.foes||[]) {
      if((['louhi','velka','nielu'].includes(f.kind) || f.casts) && f.st==='wind' && f.t>1e-9 && f.t<dt-1e-9) {
        const first=f.t;
        this.step(first);
        this.step(dt-first);
        return;
      }
    }
    this.clock += dt;
    const groups = new Map();
    for (const p of this.players.values()) {
      const a = this.place(p.g.area);
      if (!groups.has(a)) groups.set(a,[]);
      groups.get(a).push(p);
    }
    for(const a of Object.values(this.places)) if(!groups.has(a) && this.inFlight(a)) groups.set(a,[]);
    for (const [a,people] of groups) this.advance(a,people,dt);
  }
  explore(p) {
    const {g,h}=p, b=h.path, area=Land.here(g);
    if(g.jobs && b.jobs && this.change(p,()=>Saga.advanceJob(g,h,null))) return;
    const site=g.area==='maa' && Land.sites.find(s=>s.kind!=='pack' &&
      !b.finds?.includes(s.id) && Math.hypot(mid(s.x)-h.x,mid(s.z)-h.z)<3);
    if(!site && (area==='kyla' || b.seen?.includes(area))) return;
    this.change(p,()=>{
      if(!b.seen?.includes(area)) (b.seen??=[]).push(area);
      if(site) {
        (b.finds??=[]).push(site.id);
        Saga.potion(b,site.potions||0);
        const n=Land.chapter(Land.region(site.x,site.z));
        const xp=Math.round(Saga.growth(n).xp*.055);
        gain(g,h,xp);
        const done=b.finds.includes('oak') && b.finds.includes('verse') && !b.finds.includes('song');
        if(done) { b.finds.push('song'); Saga.potion(b); }
        g.fx.push(['hint',done?'Aava kuuli riimun! +1 juoma':site.text+' +'+xp+' KP']);
      }
      return true;
    });
  }
  encounters(a,people,dt) {
    a.timers??=new Map();
    for(const s of Land.sites) {
      if(s.kind!=='pack') continue;
      const region=Land.region(s.x,s.z);
      const eligible=people.filter(p=>!p.paused && !p.g.down && p.h.hp>0 &&
        Land.permits(p.g,{x:mid(s.x),z:mid(s.z)}));
      const pack=a.foes.filter(f=>f.pack===s.id);
      if(pack.length) {
        // Keep a running fight across the forest edge, even during a retreat.
        if(eligible.some(({h})=>pack.some(f=>Math.hypot(h.x-f.x,h.z-f.z)<24 ||
          Math.hypot(h.x-f.x0,h.z-f.z0)<24))) continue;
        a.foes=a.foes.filter(f=>f.pack!==s.id);
        a.timers.delete(s.id);
      }
      const walkers=eligible.filter(p=>Land.here(p.g)===region);
      if(!walkers.length) {
        a.timers.delete(s.id);
        continue;
      }
      const elapsed=(a.timers.get(s.id)||0)+dt;
      a.timers.set(s.id,elapsed);
      if(elapsed+1e-9<30) continue;
      if(s.id==='hunt') {
        const {h}=walkers[0], wolves=wolfPair(a,h,people.map(p=>p.h));
        if(wolves.length<2) continue;
        for(const wolf of wolves) { wolf.pack=s.id; a.foes.push(wolf); }
        for(const p of walkers) if(Math.hypot(p.h.x-h.x,p.h.z-h.z)<16) p.g.fx.push(['hint',s.text,wolves.map(a.life)]);
        a.timers.set(s.id,0);
        continue;
      }
      // Follow connected forest cells from a walker, within sight and loaded ground.
      const {g,h}=walkers[0], queue=[[Math.floor(h.x/CELL),Math.floor(h.z/CELL),0]];
      const seen=new Set(), spots=[];
      for(const [x,z,d] of queue) {
        if(seen.has(x+','+z) || Land.region(x,z)!==region || !fits(g,mid(x),mid(z),.5)) continue;
        seen.add(x+','+z);
        if(d>=2) spots.push([mid(x),mid(z)]);
        if(d<3) queue.push([x+1,z,d+1],[x-1,z,d+1],[x,z+1,d+1],[x,z-1,d+1]);
      }
      if(spots.length<s.enemies.length) continue;
      const spawned=s.enemies.map((kind,i)=>({...newFoe(kind,...spots[i],Land.chapter(region)),pack:s.id}));
      a.foes.push(...spawned);
      const lives=spawned.map(a.life);
      for(const p of walkers) if(Math.hypot(p.h.x-h.x,p.h.z-h.z)<16) p.g.fx.push(['hint',s.text,lives]);
      a.timers.set(s.id,0);
    }
  }
  activate(a,people,dt) {
    const active=new Set(people.flatMap(p=>Land.around(p.h)));
    for(const shot of a.shots) if(shot.access) for(const key of Land.around(shot)) active.add(key);
    const pinned=new Set([...this.players.values()].map(p=>p.g.chapter));
    for(const key of active) for(const n of Land.needed(key)) {
      pinned.add(n);
    }
    for(const f of a.foes) pinned.add(f.chapter);
    for(const w of a.waiting) if(!w.home) pinned.add(w.f.chapter);
    for(const n of pinned) Chapters.get(n);
    Chapters.prune(pinned);
    const home=f=>Land.block(f.x0/CELL,f.z0/CELL);
    // Removing the encounter also drops its summons and weakly held credit.
    const empty=new Set(Chapters.halls);
    for(const p of people) if(!p.g.down) empty.delete(Land.here(p.g));
    const abandoned=o=>empty.has(Land.boundary(o.x,o.z));
    if(empty.size) a.shots=a.shots.filter(s=>!abandoned(s));
    const keep=f=>!abandoned(f) && (active.has(home(f)) || active.has(Land.block(f.x/CELL,f.z/CELL)));
    a.lights=a.lights.filter(l=>active.has(Land.block(l.x/CELL,l.z/CELL)));
    a.foes=a.foes.filter(keep);
    a.waves=a.waves.filter(w=>active.has(Land.block(w.x/CELL,w.z/CELL)));
    a.spawns=new Set([...a.spawns].filter(keep));
    // Inactive boss homes reload from the world record with their block.
    a.waiting=a.waiting.filter(w=>!w.home || active.has(home(w.f)) && !abandoned({x:w.f.x0,z:w.f.z0}));
    const present=new Set([...a.spawns,...a.waiting.map(w=>w.f)].map(f=>f.x0+','+f.z0));
    for(const key of active) for(const s of Land.get(key).spawns) {
      if(abandoned(s) || present.has(s.x+','+s.z)) continue;
      const f=newFoe(s.kind,s.x,s.z,s.chapter);
      if(this.waitingBoss(a,f)) continue;
      a.foes.push(f);
      a.spawns.add(f);
    }
    this.encounters(a,people,dt);
    Land.trim(active);
  }
  light(a,p,x,z) {
    const {g,key}=p;
    const {area,chapter,q,field,sword,open}=g;
    const access={area,origin:Land.here(g),chapter,q,field,sword,open,session:p.id};
    a.lights.push({id:++this.serial,x,z,start:this.clock,end:this.clock+3,owner:key,access,seen:new WeakSet()});
    if(area==='maa' && ['3:sirppi','4:ruoko'].includes(Land.here(g)) && p.h.path.jobs)
      this.change(p,()=>Saga.advanceJob(g,p.h,null,true));
    const story=Chapters.get(3);
    if(chapter===3 && q===1 && area==='maa' && Math.hypot(x-story.crack.x,z-story.crack.z)<=1.45)
      this.change(p,()=>{ g.q=2; return true; });
  }
  // Solve |position + velocity*t| = radius + speed*t over this slice.
  contact(x,z,vx,vz,r,speed,dt) {
    const a=vx*vx+vz*vz-speed*speed,b=x*vx+z*vz-r*speed,c=x*x+z*z-r*r;
    if(c<=1e-9) return speed && c< -1e-8?null:0;
    const disc=b*b-a*c;
    if(disc<0) return null;
    const t=c/(Math.sqrt(disc)-b);
    return t>=0 && t<=dt+1e-9?t:null;
  }
  callSite({g,h}) {
    const want=Saga.wanted(g,h);
    return want?.word===-3?want.site:undefined;
  }
  // The call at a mark has been answered: the reed carries the echo on, the others open the way.
  answered(p,site) {
    if(site.action==='a') p.echo=site;
    else this.change(p,()=>site===Chapters.get(4).footprint ? Object.assign(p.g,{q:2,field:1}) : Saga.advanceJob(p.g,p.h,null,'answer'));
    p.call=null;
  }
  contacts(a,people,dt) {
    const start=this.clock-dt,events=[];
    for(const p of people) {
      const {g,h}=p;
      if(!p.origin || p.paused || g.down || h.hp<=0) { p.call=p.answer=null; continue; }
      const site=!p.menu && this.callSite(p);
      if(!site || Math.hypot(site.x-h.x,site.z-h.z)>1.45) p.call=null;
      else {
        if(!p.call || p.call.z!==site.z || p.call.x!==site.x ||
            p.call.field!==g.field || p.call.action!==site.action || p.call.generation!==g.generation)
          p.call={...site,field:g.field,generation:g.generation,at:this.clock+2};
        if(p.call.at<=this.clock+1e-9) {
          events.push({p,time:p.call.at,site});
          p.call.at+=2.5;
        }
      }
      const {x,z}=p.origin,vx=(h.x-x)/dt,vz=(h.z-z)/dt;
      for(const wave of a.waves) {
        if(wave.hit.has(p.key) || !Chapters.get(4).court(h) || !Land.permits(g,wave.source)) continue;
        const age=Math.max(0,start-wave.start);
        const t=wave.start>start?Math.hypot(h.x-wave.x,h.z-wave.z)<1e-8?dt:null:
          this.contact(x-wave.x,z-wave.z,vx,vz,age*wave.speed,wave.speed,dt);
        if(t!==null && (age+t)*wave.speed<=wave.radius+1e-9) events.push({p,time:start+t,wave});
      }
      for(const shot of a.shots) {
        if(shot.mine || shot.court || KIND[shot.kind]?.boss || !Land.permits(g,shot)) continue;
        const t=this.contact(x-shot.x,z-shot.z,vx-shot.v*shot.dx,vz-shot.v*shot.dz,.7,0,Math.min(dt,shot.t));
        if(t===null) continue;
        const hit={x:shot.x+shot.v*shot.dx*t,z:shot.z+shot.v*shot.dz*t};
        if(!Land.permits(g,hit) || shot.boundary!==undefined && Land.boundary(hit.x,hit.z)!==shot.boundary ||
            solidAt(a,hit.x,hit.z)) continue;
        events.push({p,time:start+t,shot});
      }
    }
    for(const {p,time,shot,wave,site} of events.sort((a,b)=>a.time-b.time)) {
      const {h,g}=p;
      if(shot && shot.t<=0 || h.hp<=0 || shot && h.dodge>0 && !p.answer) continue;
      const caught=p.answer && p.answer.generation===g.generation && time>=p.answer.start-1e-9 && time<=p.answer.end+1e-9;
      if(caught) {
        p.answer=null;
        g.fx.push(['answer',h.x,h.z]);
      }
      if(site) {
        if(caught) this.answered(p,site);
        continue;
      }
      if(wave) {
        wave.hit.add(p.key);
        const f=wave.source;
        if(!caught) hurtHero(a,h,wave.damage,(h.x-wave.x)/wave.radius,(h.z-wave.z)/wave.radius,f);
        else if(a.foes.includes(f)) {
          a.credit(f,p.key,g.q,g.chapter);
          if(!wave.stunned) {
            wave.stunned=true;
            f.st='stun'; f.t=2.4;
          }
        }
      } else if(caught || h.dodge<=0) {
        shot.t=0;
        if(!caught) hurtHero(a,h,shot.dmg,shot.dx,shot.dz,shot);
      }
    }
    for(const p of people) if(p.answer?.end<=this.clock) p.answer=null;
    a.waves=a.waves.filter(w=>(this.clock-w.start)*w.speed<w.radius);
    a.shots=a.shots.filter(s=>s.t>0);
  }
  advance(a,people,dt) {
    const standing=people.some(p=>!p.g.down);
    a.t=this.clock;
    // A held menu sends no more input. Recheck before any enemy can engage.
    for(const p of people) if(p.reading && !p.paused && !this.fighting(p)) p.paused=true;
    if(a.area==='maa') this.activate(a,people,dt);
    a.heroes = [];
    a.fx = [];
    for (const p of people) {
      const {g,h} = p;
      g.elkDown=false;
      Object.assign(g,{sharedFx:a.fx,foes:a.foes,shots:a.shots,drops:a.drops,credit:a.credit,impact:g.client===7?a.impact:null});
      if (g.client>=6 && p.resolved!==p.seq) {
        p.resolved=p.seq;
        p.inputStart=this.clock-dt;
      }
      if(g.down || (g.chapter===4?!g.field:g.q!==1)) {
        delete h.bundle; delete h.water; delete h.cut; delete p.fieldWork;
      }
      p.origin=null;
      if(g.chapter===11 && (p.paused || g.down || Land.here(g)!=='11:selka')) {
        p.glide=0;
        delete p.lastMove; delete p.landed; delete h.tow;
      }
      if(p.task && (p.paused || g.down || Land.here(g)!=='9:piha')) p.task=null;
      if (p.paused) continue;
      if (g.down > 0) {
        g.down = Math.max(0,g.down-dt);
        if (!g.down) {
          // The fire can be outside every active chunk. This step already checks nearby fires.
          if(g.area==='maa') Chapters.get(Land.chapter(g.rest.area));
          Object.assign(h,{...(g.area==='maa'?Land.point(g.rest):{x:g.rest.x,z:g.rest.z}),hp:h.maxHp,word:g.fire?3:0,swing:0,dodge:0});
          if(g.client===7) g.ground=new Set();
          if (g.client>=6) g.generation=(g.generation||0)+1;
          g.fx.push(['wake']);
        }
        continue;
      }
      p.origin={x:h.x,z:h.z};
      a.heroes.push(h);
      const input=p.input, start=g.fx.length;
      while(g.client>=6 && input.tap && input.tap<this.clock-dt-1e-9) {
        p.lastHit={press:input.press,accepted:false};
        input.tap=input.hit=false;
        if(input.queue?.length) Object.assign(input,input.queue.shift());
      }
      if(input.cast && input.selection!==undefined && input.selection!==h.path.special) input.cast=false;
      const fired=a.shots.length;
      if(g.chapter===11 && Land.here(g)==='11:selka') {
        const lake=Chapters.get(11);
        if(lake.steps[g.q]?.action==='h') {
          g.catchTarget=lake.course(this.clock);
          g.contact=(x,z,r)=>lake.contact(p,this.clock,x,z,r);
        }
      }
      if(g.chapter===12 && Land.here(g)==='12:aamu') {
        const dawn=Chapters.get(12);
        p.knot=false;
        g.catchTarget=dawn.strikeTarget(g);
        if(g.catchTarget) g.contact=(x,z,r)=>dawn.contact(p,x,z,r);
      }
      if(g.chapter===13 && Land.here(g)==='13:lehto') {
        const forest=Chapters.get(13);
        p.struck=false;
        p.cycle??=1;
        g.forestCycle=p.cycle;
        g.catchTarget=forest.strikeTarget(g);
        g.contact=(x,z,r)=>forest.contact(p,x,z,r,h.attack.cycle);
      }
      stepHero(g,h,input.tap ? {...input,holding:input.hit,hit:true} : input,dt);
      delete g.forestCycle; delete g.contact; delete g.catchTarget;
      if(g.area==='maa' && Land.crossing(g,Math.floor(h.x/CELL),Math.floor(h.z/CELL))) {
        this.change(p,()=>{
          g.chapter++; g.q=0;
          if(g.chapter===13) g.rest={area:'13:lehto',x:mid(35),z:mid(126)};
          if(g.chapter===12) g.rest={area:'12:aamu',x:mid(35),z:mid(74)};
          if(g.chapter===10) g.rest={area:'10:tie',x:mid(17),z:mid(35)};
          if(g.chapter===11) g.rest={area:"11:selka",x:mid(26),z:mid(49)};
          Chapters.get(g.chapter).init?.(h.path);
          return true;
        });
      }
      if(g.chapter>=9 && Land.here(g)==='9:piha')
        this.change(p,()=>Chapters.get(9).play(p,dt,g.fx.slice(start)));
      const cast=g.fx.slice(start).find(e=>e[0]==='cast');
      // River calls lend a word, including on a mistimed answer.
      if(cast && !input.word && h.action===-3 && p.call?.action==='a' && this.callSite(p)?.i===p.call.i) h.word=Math.min(HERO.words,h.word+1);
      if(cast && h.action===-3) p.answer={generation:g.generation,start:this.clock-dt,end:this.clock-dt+.6};
      // Pressed in the green, or a moment after it as far as the phone could know: answered at once.
      if(cast && input.word===-3 && p.call) {
        const left=p.call.at-this.clock, site=this.callSite(p);
        if(site && (left<=Saga.GREEN+.15 || left>=2.15)) {
          p.answer=null;
          g.fx.push(['answer',h.x,h.z]);
          this.answered(p,site);
        }
      }
      if(cast && h.action===-2) this.light(a,p,cast[1],cast[2]);
      // Only the start interrupts attacks. Later presses can arrive before the roll ends.
      const rolled=g.fx.slice(start).some(f=>f[0]==='dodge');
      if(g.chapter===13) p.swing=g.fx.slice(start).some(e=>e[0]==='swing');
      if(g.chapter>=4 && g.chapter<=8) {
        p.bound=rolled;
        p.reaped=g.fx.slice(start).some(e=>e[0]==='swing');
      }
      if(rolled) { input.hit=false; input.queue=[]; }
      // A departing archer leaves the shot in its original space, with
      // the permissions it had at launch. Never send these flags to peers.
      if(g.client===7) for(let i=fired;i<a.shots.length;i++) {
        const {area,chapter,q,field,open,sword,generation}=g;
        a.shots[i].access={area,origin:Land.here(g),chapter,q,field,open,sword,generation,gleam:h.gleam,hunts:Saga.hunts(h.path),session:p.id};
      }
      for (const [key,kind] of [['tap','swing'],['dodge','dodge'],['cast','cast']]) {
        if (!input[key]) continue;
        if (g.client<6 || this.clock>=input[key]-1e-9 ||
            g.fx.slice(start).some(f=>f[0]===kind) || (key==='tap' && rolled)) {
          input[key]=false;
          if(key==='tap') {
            p.lastHit={press:input.press,accepted:g.fx.slice(start).some(f=>f[0]===kind)};
            if(!p.lastHit.accepted) input.hit=false;
            if(input.queue?.length) Object.assign(input,input.queue.shift());
          }
        }
      }
    }
    for(const n of [5,6,7,8]) {
      const workers=people.filter(p=>p.g.chapter===n && p.g.q===1);
      if(workers.length) Chapters.get(n).resolve(workers,(group,apply)=>this.together(group,apply),this.clock);
    }
    // Resolve shared light after everybody has moved, independent of join order.
    for(const p of people) {
      if(p.g.chapter<10) continue;
      if(p.paused || !p.origin || !['10:tie','10:pirtti'].includes(Land.here(p.g))) {
        p.still=0;
        delete p.h.paired;
        if(p.paused && p.h.flame && Number.isFinite(p.oil)) p.h.flame=Math.round(15+.85*p.oil);
        if(!p.paused) {
          delete p.h.flame;
          delete p.h.gleam;
          if(p.g.down) p.oil=100;
        }
        continue;
      }
      const together=people.some(o=>o!==p && o.origin && o.h.hp>0 && o.g.chapter>=10 &&
        Math.hypot(o.h.x-p.h.x,o.h.z-p.h.z)<7 && Land.here(o.g)===Land.here(p.g));
      this.change(p,()=>Chapters.get(10).play(p,dt,together));
    }
    for (const f of a.foes) {
      f.slow=Math.max(0,(f.slow||0)-dt);
      if(a.lights.length) flinch(a,f);
      stepFoe(a,f,f.slow && f.kind!=='louhi' && !f.casts?dt*.5:dt,dt);
      if(a.lights.length) flinch(a,f);
      if (f.st==='idle' && f.hp===f.maxHp) this.credit.delete(f);
    }
    a.lights=a.lights.filter(l=>l.end>this.clock);
    const closed=a.shots.length ? people.filter(p=>!p.g.open) : [];
    if(a.waves.length || a.shots.some(s=>!s.mine) || people.some(p=>p.g.chapter>=4))
      this.contacts(a,people,dt);
    const forest=people.filter(p=>p.g.chapter===13);
    const singers=people.filter(p=>p.g.chapter===4 && p.g.field);
    if(singers.length) {
      Chapters.get(4).resolve(singers,(group,apply)=>this.together(group,apply),this.clock);
      for(const p of singers) delete p.echo;
    }
    const skaters=people.filter(p=>p.origin && p.g.chapter===11 && Land.here(p.g)==='11:selka');
    const weavers=people.filter(p=>p.origin && !p.menu && p.g.chapter===12 && Land.here(p.g)==='12:aamu');
    if(skaters.length || weavers.length || forest.length) a.contactShot=s=>{
      const p=this.players.get(s.owner);
      if(!p || p.id!==s.access?.session || s.access.generation!==p.g.generation || p.g.q!==s.step) return false;
      if(s.access.chapter===13) return s.access.origin==='13:lehto' && p.g.chapter===13 &&
        Land.here(p.g)==='13:lehto' && Chapters.get(13).contact(p,s.x,s.z,.25,s.cycle);
      if(s.access.chapter===12) return weavers.includes(p) && Chapters.get(12).contact(p,s.x,s.z,.25);
      return s.access.chapter===11 &&
        skaters.includes(p) && Chapters.get(11).contact(p,this.clock,s.x,s.z,.25);
    };
    stepShots(a,dt);
    for(const f of a.foes) if(f.counter) {
      f.hp-=f.counter;
      f.hurt=.18;
      a.fx.push(['hit',f.x,f.z,f.counter,false]);
      delete f.opening;
      delete f.counter;
    }
    delete a.contactShot;
    if(forest.length) Chapters.get(13).resolve(forest,this.clock,(group,apply)=>this.together(group,apply));
    if(skaters.length) {
      const lake=Chapters.get(11);
      this.together(lake.play(skaters,this.clock,dt),p=>lake.finish(p,this.clock));
    }
    const valley=people.filter(p=>p.origin && !p.menu && p.h.hp>0 && p.g.chapter>=12 && Land.here(p.g)==='12:aamu');
    for(const p of people) if(p.g.chapter===12 && !valley.includes(p)) {
      p.quiet=0;
      delete p.h.turns;
    }
    if(valley.length) {
      const morning=Chapters.get(12);
      const moving=valley.filter(p=>Math.hypot(p.h.x-p.origin.x,p.h.z-p.origin.z)>dt);
      const ready=valley.filter(p=>{
        if(p.g.chapter!==12) return false;
        const near=moving.some(o=>o!==p && Math.hypot(o.h.x-p.h.x,o.h.z-p.h.z)<7);
        if(near) p.h.paired=true;
        return morning.play(p,dt,near);
      });
      this.together(ready,morning.finish);
    }
    for(const p of closed) if(p.g.open) this.change(p,()=>true);
    for (const f of a.foes) if (f.hp <= 0) {
      const home=a.spawns.has(f) && KIND[f.kind].boss ? this.bossHome(a,f) : null;
      this.transaction(()=>{
        this.award(f,a);
        if(home) this.recordBoss(home,this.now());
      },(this.credit.get(f)?.size || 0)+Number(!!home));
      a.fx.push(['fell',f.x,f.z,f.kind,a.life(f),...(f.flight?[f.flight]:[])]);
      if (a.spawns.delete(f)) a.waiting.push(home?{f,home}:{f,at:this.clock+25});
    }
    a.foes = a.foes.filter(f=>f.hp>0);
    const blocked=new Set();
    a.waiting = a.waiting.filter(({f,at,home})=>{
      if(home) {
        const elapsed=this.now()-this.fallen[home];
        if(elapsed<25000 || elapsed<600000 && !people.some(p=>this.needsBoss(p,f))) return true;
        if(a.area==='maa') {
          const hall=Land.boundary(f.x0,f.z0);
          if(!people.some(p=>!p.g.down && (!Chapters.halls.includes(hall) || Land.here(p.g)===hall) &&
            Land.around(p.h).includes(Land.block(f.x0/CELL,f.z0/CELL)))) return true;
        }
      } else if(at>this.clock) return true;
      const nearby=people.filter(p=>(!home || !p.paused && !p.g.down) && Math.hypot(p.h.x-f.x0,p.h.z-f.z0)<5);
      if (nearby.length) {
        if(home) for (const {g} of nearby) {
          blocked.add(g);
          if(!g.waitingForBoss) g.fx.push(['hint','Siirry kauemmas, jotta vastustaja palaa.']);
        }
        return true;
      }
      if(home) this.transaction(()=>this.recordBoss(home),1);
      else if(a.area==='maa' && !people.some(p=>Land.around(p.h).includes(Land.block(f.x0/CELL,f.z0/CELL)))) return false;
      const fresh = newFoe(f.kind,f.x0,f.z0,f.chapter);
      a.foes.push(fresh);
      a.spawns.add(fresh);
      return false;
    });
    for(const {g} of people) g.waitingForBoss=blocked.has(g);
    a.drops = a.drops.filter(d=>(d.t-=dt)>0);
    for (const p of people) {
      const {g,h} = p;
      for(const event of a.fx) if(a.area!=='maa' || !Number.isFinite(event[1]) ||
        Math.hypot(event[1]-h.x,event[2]-h.z)<34 &&
        (g.through>=Chapters.atlas.size || Land.chapter(Land.region(Math.floor(event[1]/CELL),Math.floor(event[2]/CELL)))<=g.through)) g.fx.push(this.told(event,p.key));
      if(h.path.refund && !p.talk && !this.fighting(p)) this.change(p,()=>Saga.reset(h));
      if (p.paused || g.down) continue;
      g.drops = a.drops;
      const rest=g.rest;
      nearThings(g,h,dt);
      if(g.exploring && !p.menu && h.hp>0) this.explore(p);
      const fire=h.hp>0 && Saga.camp(g,h);
      const found=fire && !Saga.visit(h.path,fire);
      if (found || rest!==g.rest) this.change(p,()=>{
        if (found) Saga.visit(h.path,fire,true);
        return true;
      });
      if (g.area !== a.area) p.input = {};
      if (h.hp<=0) {
        // Victory above takes precedence. Include wolves summoned during the fight.
        const elk=g.elkDown && g.chapter===1 && g.q===Q.HIRVI;
        if(elk) this.learnElk(p);
        p.reading=false;
        p.answer=p.call=null; g.down=2.2; h.shield=h.draw=0; p.input={};
        g.fx.push(elk?['down','hirvi']:['down']);
      }
    }
    a.drops = a.drops.filter(d=>d.t>0);
    if ((!people.length || standing) && !people.some(p=>p.g.area===a.area && !p.g.down)) this.resetIfEmpty(a);
  }
  snapshot(p) {
    const g = p.g, a = this.place(g.area);
    const nearby=o=>g.area!=='maa' || Math.hypot(o.x-p.h.x,o.z-p.h.z)<34 &&
      (g.through>=Chapters.atlas.size || Land.chapter(Land.region(Math.floor(o.x/CELL),Math.floor(o.z/CELL)))<=g.through);
    const others = [];
    for (const o of this.players.values()) {
      if (o===p || o.g.area!==g.area || !nearby(o.h)) continue;
      const {x,z,a,move,swing,combo,dodge,hp} = o.h;
      const {coat,special}=o.h.path;
      others.push({tow:o.h.tow,flame:o.h.flame,paired:o.h.paired,kind:Saga.kind(o.h.path),weapon:Saga.power(o.h.path),coat,special,action:o.h.action,swingId:o.h.swingId,draw:o.h.draw,shield:o.h.shield,wordT:o.h.wordT,id:o.id,name:o.name,outfit:o.outfit,x,z,a,move,swing,combo,dodge,hp,sword:o.g.sword});
    }
    if(g.client===7) for(const f of a.foes) a.life(f);
    const timing={seq:p.seq};
    if(g.sampo && g.chapter>=4) timing.sampo=true;
    // The phone goes round fires and people only when this world does.
    if(g.solid) timing.solid=true;
    // The smithy gives the sword at once, only when phone and world both know that order.
    if(g.early && g.chapter===1) timing.early=true;
    if(g.through>=6 && g.chapter>=5) timing.through=g.through;
    if(p.ferry) timing.ferry=p.ferry;
    if(p.call) timing.call=p.call;
    if(a.waves.length) timing.waves=a.waves.filter(nearby).map(({x,z,start,speed,radius})=>({x,z,start,speed,radius}));
    if(g.exploring) {
      timing.population={};
      for(const o of this.players.values()) {
        const area=Land.here(o.g);
        timing.population[area]=(timing.population[area]||0)+1;
      }
    }
    if (g.client>=6) {
      timing.generation=g.generation||0;
      timing.seq=p.resolved;
      timing.age=this.clock-(p.inputStart??this.clock);
      if (p.input.dodge) timing.waitingRoll=p.input.roll;
      if (p.input.cast) timing.waitingSpell=p.input.spell;
      timing.lastHit=p.lastHit;
      if (p.input.tap) timing.waitingHit=p.input.press;
    }
    return {...timing,result:p.result,t:this.clock,area:g.area,save:pack(g),down:g.down,
      hero:{...p.h,id:'me',path:{...Saga.view(p.h.path,g.chapter||1),danger:this.fighting(p)}},others,
      lights:a.lights.filter(nearby).map(({id,x,z,start,end})=>({id,x,z,start,end})),
      foes:a.foes.filter(nearby).map(f=>f.opening && !f.counters.has(p.h)?{...f,opening:false}:f),shots:a.shots.filter(nearby).map(({owner,step,cue,access,pierced,...s})=>g.client>=6 && owner===p.key ? {...s,cue} : {...s,shot:access && cue && access.session+"."+cue}),drops:a.drops.filter(nearby),fx:g.fx.splice(0)};
  }
}

// Units are twentieths of a request. One active second costs 0.128 GB-s.
// Charge the entire reservation even if the instance dies after the first frame.
const DAY = 86400000;
const limits = {units:2000000, ms:101562500, workers:100000, reads:5000000, writes:100000, bytes:5000000000};
const resources = Object.keys(limits);
const valid = n => Number.isSafeInteger(n) && n>=0;
export class Budget {
  constructor(storage) {
    this.db=storage;
    this.day=storage.get('day');
    this.initialized=storage.get('initialized');
    this.free={};
  }
  update(sample,now) {
    const date=Math.floor(now/DAY);
    if (!sample || !valid(sample.at) || Math.floor(sample.at/DAY)!==date ||
        sample.at>now || now-sample.at>3600000) return false;
    const used={...sample,units:sample.requests*20,ms:Math.ceil(sample.duration/0.000128)};
    if (!resources.every(k=>valid(used[k]))) return false;
    if (!this.day && this.initialized) return false;
    if (!this.day || this.day.date<date) {
      this.free={};
      this.day={date,cap:{},at:0};
      for (const k of resources) this.day[k]=0;
      if (!this.initialized) this.db.put('initialized',this.initialized=true);
    }
    const d=this.day;
    if (d.date!==date || !valid(d.at) || sample.at<d.at || !resources.every(k=>valid(d[k]))) return false;
    // Allow no more than the remaining estimate above already spent blocks.
    // Count pending reservations against it even when the report is repeated.
    for (const k of resources) {
      const spent=d[k]-this.balance(k,now);
      const cap=spent+Math.floor(limits[k]*0.8)-used[k];
      d.cap[k]=Math.max(0,Math.min(d.cap[k]??limits[k]*0.6,cap));
      if (d[k]>=d.cap[k]) d.closed=true;
    }
    d.at=sample.at;
    d.writes+=4;
    d.reads+=4;
    d.workers++;
    d.units+=20;
    this.db.put('day',d);
    return true;
  }
  balance(k,now) {
    return k==='ms'?Math.max(0,(this.free.ms||0)-now):this.free[k]||0;
  }
  // A report may spend spare capacity but must never slow or close play.
  reserveReport(now,reads) {
    return this.reserve(now,20,reads+2,0);
  }
  reserve(now,units,reads,rows,checkOnly=false) {
    const trial=Object.create(Budget.prototype);
    let dirty=false;
    trial.db={put:()=>{dirty=true;}};
    trial.day=structuredClone(this.day);
    trial.free={...this.free};
    if(trial.check(now,units,rows,reads)!=='ok') return false;
    if(checkOnly) return true;
    if(dirty) this.db.put('day',trial.day);
    this.day=trial.day;
    this.free=trial.free;
    return true;
  }
  check(now,units,rows=0,reads=0) {
    const d=this.day;
    if (!d || d.date!==Math.floor(now/DAY) || !valid(d.at) || now<d.at || now-d.at>3600000 ||
        !resources.every(k=>valid(d[k]) && valid(d.cap?.[k]))) return 'unknown';
    if (d.closed) return 'closed';
    // Count cleanup deletes as full indexed writes as well.
    const cost={units,ms:1000,workers:units===20?1:0,reads:rows*4+reads,writes:rows*4,bytes:rows*16384};
    const block={units:1000,ms:60000,workers:50,reads:200,writes:200,bytes:102400};
    let dirty=false;
    for (const k of resources) {
      if (this.balance(k,now)<cost[k]) {
        const size=Math.max(block[k],cost[k]);
        d[k]+=size;
        this.free[k]=size+(k==='ms'?now:0);
        dirty=true;
      }
      if (k!=='ms') this.free[k]=(this.free[k]||0)-cost[k];
    }
    if (dirty) d.writes+=2;
    if (resources.some(k=>d[k]>=d.cap[k])) d.closed=true;
    if (dirty || d.closed) this.db.put('day',d);
    if (d.closed) return 'closed';
    return resources.some(k=>d[k]>=d.cap[k]*0.8)?'slow':'ok';
  }
}

export class WorldSession {
  constructor(ctx,cleanName) {
    this.ctx=ctx;
    this.cleanName=cleanName;
    this.sockets=new Map();
    this.world=new SharedWorld(ctx.storage.kv,(fn,rows)=>{
      if (this.check(0,rows)) throw Error('Award budget exhausted');
      ctx.storage.transactionSync(fn);
    });
    this.budget=new Budget(ctx.storage.kv);
  }
  // Bound the entire turn as well as each KV page. One extra read detects overflow: then the
  // count is of the first 512 heroes, a fair sample because their keys are random, and `all`
  // says so. Never log or name a hero.
  // `elk` is about the heroes whose task is the elk. `placed` ones were put at that step by a
  // test's own save. Playing there saves at least four changes: the sword, the way into the forest,
  // the rune stone and the melted hedge, and one more for each neighbour asked. `falls` are those of
  // the others by 0, 1 and 2 or more falls to the elk (falls before v37 were not kept), and
  // `forest` those who ever came to the elk's forest.
  chapters(steps=false) {
    const counts=Array(steps?Chapters.get(1).last:Chapters.atlas.size).fill(0),max=512;
    const elk={placed:0,falls:[0,0,0],forest:0};
    if(!this.guard(()=>this.budget.reserveReport(Date.now(),max+1))) return null;
    let startAfter,heroes=0,all=true;
    try {
      while(all) {
        const limit=Math.min(64,max+1-heroes);
        let rows=0;
        for(const [key,row] of this.ctx.storage.kv.list({prefix:'reward:',end:'reward:'+TEST_HERO,startAfter,limit})) {
          if(startAfter && key<=startAfter) return null;
          if(heroes===max) { all=false; break; }
          heroes++;
          startAfter=key;
          rows++;
          const n=this.world.storedChapter(row);
          if(!n) return null;
          // Bucket the furthest recorded milestone, then sum backwards.
          // Openings and old rows without a story have no known step.
          const step=row.stats.story?.step, reached=steps ? (n>1 ? counts.length : step) : n;
          if(reached) counts[reached-1]++;
          if(n>1 || step!==Q.HIRVI) continue;
          if(row.rev<4+row.stats.met.length) { elk.placed++; continue; }
          elk.falls[row.elkFalls||0]++;
          if(row.stats.path.seen?.includes('korpi')) elk.forest++;
        }
        if(rows<limit) break;
      }
    } catch { return null; }
    for(let i=counts.length-1;i>0;i--) counts[i-1]+=counts[i];
    return {heroes,all,counts,elk};
  }
  update(sample) {
    return this.guard(()=>{
      const ok=this.budget.update(sample,Date.now());
      if (ok && this.sockets.size) this.check(0);
      return ok;
    });
  }
  check(units,rows=0) {
    const now=Date.now();
    const status=this.budget.check(now,units,rows);
    this.slow=status==='slow';
    if (status==='closed' || status==='unknown') {
      this.stop(status);
      return status;
    }
  }
  accept() {
    const reason=this.guard(()=>this.check(20));
    if (reason) return new Response(reason,{status:503});
    const [client,ws]=Object.values(new WebSocketPair());
    ws.accept();
    if (this.sockets.size>=60) ws.close(4001,'full');
    else {
      this.sockets.set(ws,{since:Date.now()});
      ws.addEventListener('message',e=>this.guard(()=>this.message(ws,e.data)));
      ws.addEventListener('close',()=>this.drop(ws));
      ws.addEventListener('error',()=>this.drop(ws));
      if (!this.timer) {
        this.last=Date.now();
        this.next=0;
        this.timer=setInterval(()=>this.guard(()=>this.tick()),50);
      }
    }
    return new Response(null,{status:101,webSocket:client});
  }
  guard(fn) {
    try { return fn(); }
    catch (error) {
      console.error('World unavailable',error.name);
      this.stop('unknown');
      this.ctx.abort('World storage or simulation failure');
    }
  }
  drop(ws,code=1000,reason='') {
    const s=this.sockets.get(ws);
    if (!s) return;
    this.sockets.delete(ws);
    if (s.p) this.world.leave(s.p.key);
    try { ws.close(code,reason); } catch {}
    this.idle();
  }
  idle(force=false) {
    if (!this.sockets.size && (force || !this.world.draining())) {
      clearInterval(this.timer);
      this.timer=null;
    }
  }
  stop(reason) {
    for (const ws of this.sockets.keys()) this.drop(ws,reason==='closed'?4008:4005,reason);
    this.idle(true);
  }
  message(ws,text) {
    const s=this.sockets.get(ws);
    if (!s || this.check(1,s.p?0:1)) return;
    // A mobile stall can deliver several seconds of input together.
    const now=Date.now();
    s.tokens=Math.min(60,(s.tokens??60)+Math.max(0,now-(s.active??now))*0.012);
    if (s.tokens<1) return this.drop(ws,4009,'rate');
    s.tokens--;
    if (typeof text!=='string' || text.length>2048) return this.drop(ws,4003,'input');
    let m;
    try { m=JSON.parse(text); } catch {}
    if (!m || typeof m!=='object') return this.drop(ws,4003,'input');
    if (!Number.isSafeInteger(m.seq) || m.seq<1) return this.drop(ws,4003,'sequence');
    s.active=now;
    if (!s.p) {
      if (m.v!==27) return this.drop(ws,m.v===24 || m.v===25 || m.v===26?4003:4002,'version');
      if(m.probe===true && !s.probed) {
        s.probed=true;
        ws.send(JSON.stringify({version:27,...(m.through>=6 && Chapters.atlas.has(m.through)?{through:m.through}:{}),...(m.sampo?{sampo:true}:{})}));
        return;
      }
      if (typeof m.key!=='string' || !/^[a-f0-9]{32}$/.test(m.key)) return this.drop(ws,4003,'key');
      if (!unpack(m.save)) return this.drop(ws,4003,'save');
      const admit=(g,refresh)=>{
        if(refresh) return this.drop(ws,4002,'version');
        for (const [other,o] of this.sockets) if (o.p?.key===m.key) this.drop(other,4000,'replaced');
        if (this.world.players.size>=50) {
          for (const [other,o] of this.sockets) if (o.p && s.active-o.active>1800000) {
            this.drop(other,4004,'idle');
            break;
          }
        }
        if(this.world.players.size<50) return true;
        this.drop(ws,4001,'full');
        return false;
      };
      if(this.slow) return this.drop(ws,4001,'full');
      const outfit=typeof m.outfit==='string' && /^[a-z0-9_-]{1,48}$/i.test(m.outfit) ? m.outfit : 'haalari';
      s.p=this.world.join(m.key,m.save,this.cleanName(m.name)||'Kulkija',outfit,m.v,admit,m.tuonela===true,m.sampo===true,m.through>=6 && Chapters.atlas.has(m.through)?m.through:5,m.solid===true,m.early===true);
      if (!s.p && this.sockets.has(ws)) return this.drop(ws,4003,'save');
      if(!s.p) return;
    }
    this.world.command(s.p,m);
  }
  tick() {
    if (this.check(0)) return;
    const now=Date.now();
    const dt=Math.min(0.15,(now-this.last)/1000);
    this.last=now;
    const n=Math.ceil(dt*60);
    for(let i=0;i<n;i++) this.world.step(dt/n);
    if(!this.sockets.size) return this.idle();
    if(now<this.next) return;
    this.next=now+100;
    for (const [ws,s] of this.sockets) {
      if (!s.p) {
        if (now-s.since>10000) this.drop(ws,4003,'timeout');
        continue;
      }
      if(!this.slow && s.p.h.path.cleanup) this.world.cleanup(s.p);
      const state=this.world.snapshot(s.p);
      state.slow=this.slow;
      try { ws.send(JSON.stringify(state)); } catch { this.drop(ws); }
    }
  }
}
