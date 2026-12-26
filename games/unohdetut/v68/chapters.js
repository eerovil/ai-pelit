'use strict';
// Chapter one keeps its original local area keys for old saves. Later chapters
// register a factory, so looking up 100:metsa never builds chapters 2 through 99.
const Chapters=(()=>{
  const loaded=new Map([[1,{areas:{...AREAS},last:Q.LOPPU,spots:SPOTS,talk,heard,goals:GOAL,caption:asking,errands:ERRANDS,enemies:KIND}]]);
  // The atlas is shared by the Worker and phone. Future entries describe
  // rectangles of source cells, including their irregular water/rock masks.
  const atlas=new Map([
    [1,{name:'Hiljalan maat',names:{kyla:'Hiljala',metsa:'Kuusimetsä',korpi:'Hiiden korpi'},
      fires:['kyla/8/7','metsa/9/4','metsa/8/32','korpi/9/13','korpi/9/32'],
      errands:['Martan kadonnut sävel','Lyylin kylmät jäljet'],land:{kyla:[0,0],metsa:[-2,-35],korpi:[-3,-69]}}],
    [2,{name:'Vipusen järvi',names:{saari:'Nukkuva saari',sydan:'Vipusen sydän',selka:'Mustanselkä'},
      fires:['2:saari/5/13','2:sydan/5/4','2:selka/5/12'],
      errands:['Katkennut siima','Laulun nuotta','Pohjan puut'],file:'chapter2.js',land:{saari:[42,-31],selka:[42,-56]}}],
    [3,{name:'Pohjola',names:{niemi:'Neulaniemi',sirppi:'Kuunsirppi',maki:'Kivimäki'},
      fires:['3:niemi/10/4','3:maki/11/16'],file:'chapter3.js',
      errands:['Vene vailla soutajaa','Äänetön kello','Valkoinen sulka'],
      land:{niemi:[40,-72,24,15],sirppi:[37,-87,30,15],maki:[40,-106,24,19]}}]
  ]);
  atlas.set(4,{name:'Tuonela',names:{laituri:'Mustalaituri',ruoko:'Ruokosaaret',suvanto:'Joutsenen suvanto'},
  fires:['4:laituri/10/7','4:suvanto/9/21'],file:'chapter4.js',
  errands:['Ruokopilli','Väärä varjo','Koiran kello'],
  land:{laituri:[40,-120,24,14],ruoko:[40,-138,24,18],suvanto:[40,-162,24,24]}});
  atlas.set(5,{name:'Sammon siru',entry:[51,-163],names:{ranta:'Akanranta',kyla:'Lyhdekylä',mylly:'Kivimylly'},
    fires:['5:ranta/13/4','5:kyla/8/2'],file:'chapter5.js',
    errands:['Viimeinen leipä','Tyhjä säkki','Mustakylki'],
    land:{ranta:[40,-178,24,16],kyla:[40,-198,24,20],mylly:[40,-212,24,14]}});
  atlas.set(6,{name:'Suolamylly',entry:[51,-213],names:{salmi:'Suolasalmi',luoto:'Janoluoto',kari:'Härkäkari'},
    fires:['6:salmi/14/5','6:luoto/8/3'],file:'chapter6.js',
    errands:['Sadepaita','Verkon silmät','Hylkeen laulu'],
    land:{salmi:[40,-228,24,16],luoto:[40,-248,24,20],kari:[40,-262,24,14]}});
  atlas.set(7,{name:'Kultamylly',entry:[51,-263],names:{portti:'Vaskiveräjä',tori:'Kultakaupunki',paja:'Neidon ahjo'},
    fires:['7:portti/14/5','7:tori/8/3'],file:'chapter7.js',
    decisions:{18:[{label:'Anna Ailille',end:'Annoit soljen Ailille. Hän peitti ruostetahran hihallaan.'},
        {label:'Anna Otsolle',end:'Annoit soljen Otsolle. Hän näytti, miten naulan kanta lukitsee sen.'}]},
    errands:['Kaksi omistajaa','Yövartija','Kolmas lyönti'],
    land:{portti:[40,-278,24,16],tori:[40,-298,24,20],paja:[40,-312,24,14]}});
  atlas.set(8,{name:'Kirjokansi',entry:[51,-313],names:{sola:'Kaikusola',holvi:'Kivimäen alla',sali:'Sammon sali'},
    fires:['8:sola/14/5','8:holvi/8/3'],file:'chapter8.js',
    decisions:{21:[{label:'Anna Ainolle',end:'Aino vie viltin vahdille. Hän itse jää tämän vuoroksi portille.'},
      {label:'Anna Otavalle',end:'Otava kietoo viltin lasten ympärille. Vahti juoksee lämpimikseen.'}]},
    errands:['Yksi viltti'],
    land:{sola:[40,-328,24,16],holvi:[40,-348,24,20],sali:[40,-362,24,14]}});
  atlas.set(9,{name:'Viisi avainta',entry:[51,-363],names:{piha:'Varjokylä',pesä:'Raudan pesä'},
    fires:['9:piha/17/4','9:piha/17/29'],file:'chapter9.js',errands:[],
    land:{piha:[34,-398,36,36],pesä:[40,-414,24,16]}});
  atlas.set(10,{name:'Kuun talo',entry:[51,-415],names:{tie:'Lyhtysuo',pirtti:'Kuun pirtti'},
    fires:['10:tie/17/35','10:tie/17/20','10:tie/17/4'],file:'chapter10.js',errands:['Yksi nykäisy','Varjo vailla paria'],
    land:{tie:[34,-454,36,40],pirtti:[40,-470,24,16]}});
  atlas.set(11,{name:'Varastettu tuli',entry:[51,-471],names:{selka:'Hauen selkä'},
    fires:['11:selka/26/49','11:selka/26/3'],file:'chapter11.js',errands:['Viimeinen mätimuna','Kuiva kintas'],
    land:{selka:[25,-524,54,54]}});
  atlas.set(12,{name:'Aamu',entry:[51,-525],names:{aamu:'Aamun laakso'},
    fires:['12:aamu/35/8','12:aamu/35/49','12:aamu/35/74'],file:'chapter12.js',errands:['Askeleet','Kuudes nimi'],
    land:{aamu:[16,-604,72,80]}});
  atlas.set(13,{name:'Kuuleva metsä',entry:[51,-605],names:{lehto:'Tapion metsä'},
    fires:['13:lehto/35/126','13:lehto/15/82','13:lehto/55/44','13:lehto/35/7'],
    file:'chapter13.js',errands:['Käen laina','Hiljainen varsa'],land:{lehto:[16,-736,72,132]}});
  const factories=new Map();
  function prune(active) {
    for(const [n,c] of loaded) {
      if(n<=2 || active.has(n)) continue;
      for(const local in c.areas) delete AREAS[id(n,local)];
      for(const key in c.enemies) if(KIND[key]===c.enemies[key]) delete KIND[key];
      loaded.delete(n);
    }
  }
  const id=(n,local)=>n===1?local:n+':'+local;
  function get(n) {
    if (!loaded.has(n) && factories.has(n)) {
      const chapter=factories.get(n)();
      if(!chapter) return null;
      for(const [local,area] of Object.entries(chapter.areas)) {
        const link=to=>to && Object.hasOwn(chapter.areas,to)?id(n,to):null;
        AREAS[id(n,local)]={...area,chapter:n,theme:area.theme||local,
          north:link(area.north),south:link(area.south)};
      }
      Object.assign(KIND,chapter.enemies);
      loaded.set(n,chapter);
    }
    return loaded.get(n);
  }
  function area(key) {
    if(typeof key!=='string') return null;
    if(key.includes(':')) get(Number(key.split(':')[0]));
    return Object.hasOwn(AREAS,key)?AREAS[key]:null;
  }
  function unlocked(g,key) {
    const a=area(key);
    if(!a) return false;
    const n=a.chapter||1;
    return n<(g.chapter||1) || n===(g.chapter||1) && (a.requires||0)<=g.q;
  }
  // The phone needs the next file only at the crossing or on direct resume.
  // Never look up a URL from a save or a socket.
  const pending=new Map();
  function load(n) {
    if(get(n)) return Promise.resolve();
    if(!atlas.get(n)?.file) return Promise.reject(Error('Unknown chapter'));
    if(!pending.has(n)) pending.set(n,new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.onload=()=>get(n)?resolve():reject(Error('Missing chapter'));
      script.onerror=reject;
      script.src=atlas.get(n).file;
      document.head.append(script);
    }).finally(()=>pending.delete(n)));
    return pending.get(n);
  }
  // Only whole scenes go in the save. A stroke, a sip and a marked boat
  // belong to the current session, not to the inventory or the terrain.
  function journey(n,sections,spots,craft) {
    const grain=n===5;
    for(const s of sections) {
      const [x,z]=atlas.get(n).land[s.land];
      s.points=s.cells.map(([a,b])=>({x:(x+a+.5)*CELL,z:(z+b+.5)*CELL}));
    }
    // Step 2 without a field is a pre-v33 crossing or a finished river.
    const scene=g=>g.chapter===n && (n===4?g.q===2 && sections[g.field-1]:g.q===1 && sections[g.field||0]);
    const ready=g=>g.field===sections.length;
    if(n!==4) {
      spots[0].active=g=>!scene(g);
      spots[1].active=g=>g.chapter>n || g.q>1 || ready(g);
    }
    const helped=h=>h.path.quests[grain?13:15]>=3;
    function next(g) {
      const s=scene(g);
      if(!s) return [];
      const h=g.heroes[0], done=h.bundle||0;
      if(craft) return craft.next(s,h,done);
      if(grain) return [s.points[done]];
      // A spring and four crews. Players may choose either shore first.
      if(!s.ice && !h.water) return [s.points[0]];
      return s.points.filter((_,i)=>(i || s.ice) && !(done & 1<<i));
    }
    function aim(g) {
      const h=g.heroes[0],d=o=>Math.hypot(o.x-h.x,o.z-h.z);
      return next(g).sort((a,b)=>d(a)-d(b))[0];
    }
    function caption(g) {
      const s=scene(g),h=g.heroes[0];
      if(!s) return;
      if(craft) return craft.caption(s,h,aim(g));
      if(grain) {
        const i=h.bundle||0;
        const task=i===s.points.length-1?'Sido · väistä':
          s.carry && i>=2?(i%2?'Suojaa · väistä':'Kanna lyhde'):h.cut?'Leikkaa uudestaan':'Niitä · lyö';
        return s.name+' '+(i+1)+'/'+s.points.length+' · '+task;
      }
      const left=s.points.filter((_,i)=>(i || s.ice) && !(h.bundle & 1<<i)).length;
      if(s.ice) return s.name+' · Murra jää · lyö ×'+left;
      return s.name+' · '+(h.water?'💧'+h.water+' · veneitä '+left:'Lyö lähdettä · '+left);
    }
    function heard(g,id) {
      if(g.chapter!==n) return;
      if(!g.q && id===spots[0].id) g.q=1;
      else if(g.q===1 && ready(g) && id===spots[1].id) {
        delete g.field;
        g.q=2;
      }
    }
    function work(p) {
      const {g,h,origin}=p,s=scene(g);
      if(!s || !origin || p.menu || p.paused || h.hp<=0 || Land.here(g)!==n+':'+s.land) {
        if(craft && n!==4) delete h.cut;
        return;
      }
      const dx=h.x-origin.x,dz=h.z-origin.z;
      const contact=o=>{
        const t=clamp(((o.x-origin.x)*dx+(o.z-origin.z)*dz)/(dx*dx+dz*dz||1),0,1);
        return Math.hypot(origin.x+dx*t-o.x,origin.z+dz*t-o.z)<1.9;
      };
      if(craft) {
        const i=craft.act(s,p,contact);
        if(i!==undefined) return {p,s,i,done:h.bundle||0};
        return;
      }
      const target=next(g).find(contact);
      if(!target) return;
      const i=s.points.indexOf(target);
      if(grain) {
        if(i===s.points.length-1 || s.carry && i>=2) {
          if(i%2 && !p.bound) return;
        } else if(!p.reaped) return;
      } else if(s.ice) {
        if(!p.reaped) return;
      } else if(!i) {
        if(p.reaped) h.water=helped(h)?4:2;
        return;
      }
      return {p,s,i,done:h.bundle||0};
    }
    function resolve(people,save,now=0) {
      const fresh=[],recent=[],finished=[];
      // A partner has five seconds to help. Receiving help never renews the window.
      for(const p of people) {
        const a=work(p),last=p.fieldWork;
        if(a) {
          fresh.push(a);
          p.fieldWork={s:a.s,i:a.i,at:now};
        } else if(last) {
          if(!p.origin || p.menu || p.paused || p.h.hp<=0 || p.g.down || now-last.at>5 ||
              scene(p.g)!==last.s || Land.here(p.g)!==n+':'+last.s.land) delete p.fieldWork;
          else recent.push({p,s:last.s,i:last.i,done:p.h.bundle||0,previous:true});
        }
      }
      const partners=(a,b)=>a.p!==b.p && a.s===b.s && (!grain || a.i===b.i) &&
        Math.hypot(a.p.h.x-b.p.h.x,a.p.h.z-b.p.h.z)<=34;
      const actions=fresh.concat(recent.filter(a=>fresh.some(b=>partners(a,b))));
      for(const action of actions) {
        const {p,s,i}=action;
        const {g,h}=p;
        if(grain) {
          if(i<s.points.length-1 && (!s.carry || i<2) && !h.cut && !helped(h) &&
              !actions.some(a=>partners(a,action))) {
            h.cut=1;
            g.fx.push(['hint','Se kasvoi takaisin! Lyö vielä.']);
            continue;
          }
          delete p.fieldWork;
          delete h.cut;
          h.bundle=i+1;
          if(h.bundle<s.points.length) continue;
        } else {
          if(!craft && !s.ice && !action.previous) h.water--;
          // Share the crews already served when two active routes meet.
          h.bundle=action.done|1<<i;
          for(const a of actions) if(partners(action,a) && !(action.previous && a.previous))
            h.bundle|=a.done|1<<a.i;
          if(craft && (!action.previous || h.bundle!==action.done)) craft.clear(h);
          if(h.bundle!==(1<<s.points.length)-(craft || s.ice?1:2)) continue;
        }
        finished.push(p);
      }
      save(finished,p=>{
        const {g,h}=p;
        g.fx.push(['hint',scene(g).line]);
        if(n===4 && ready(g)) delete g.field;
        else g.field=(g.field||0)+1;
        if(n===4) delete h.cut;
        delete p.fieldWork;
        delete h.bundle;
        delete h.water;
      });
    }
    return {sections,scene,ready,next,aim,caption,live:g=>!!scene(g),heard,resolve};
  }
  function validMill({chapter,step,mill,sun,field}) {
    if(field!==undefined && (![4,5,6,7,8].includes(chapter) || step!==(chapter===4?2:1) || !Number.isInteger(field) ||
        field<1 || field>(get(chapter)?.sections.length??Infinity))) return false;
    if(chapter===13 && (!Number.isInteger(step) || step<0 || step>get(13).last)) return false;
    if(chapter===12 && (!Number.isInteger(step) || step<0 || step>18)) return false;
    const morning=chapter>12 || chapter===12 && step===18;
    if(morning ? sun!==1 && sun!==2 : sun!==undefined) return false;
    return chapter>8 || chapter===8 && step===4 ? mill===1 || mill===2 : mill===undefined;
  }
  const halls=['6:kari','7:paja','8:sali','9:pesä','10:pirtti'];
  // Validate later saves without loading the old land and its dialogue.
  function validKeys({chapter,step},b) {
    if(chapter<9) return !b?.branches && b?.witnesses===undefined;
    const q=chapter===9?step:5, v=b?.branches?.[9];
    if(!Number.isInteger(q) || q<0 || q>5 || !Array.isArray(v) || v.length!==5 ||
       !Array.from(v).every(s=>Number.isInteger(s) && s>=0 && s<=7)) return false;
    const done=v.reduce((m,s,i)=>s===7?m|1<<i:m,0), m=b.witnesses;
    if(!q && v.some(Boolean) || (q>=2)!==(v.filter(s=>s===7).length>=3)) return false;
    return q<5?m===undefined:Number.isInteger(m) && m>0 && m<=31 &&
      (m&done)===m && v.filter((_,i)=>m&1<<i).length>=3;
  }
  // A single threshold for the predicted cue, the shared world and side jobs.
  function noise(h) {
    return h.dodge>0 || h.swing>0 || h.draw>0 ? 3 : h.move>.6 ? 2 : h.move>0 ? 1 : 0;
  }
  return {noise,journey,validKeys,validMill,halls,atlas,loaded,prune,get,load,area,id,unlocked,add:(n,factory)=>factories.set(n,factory)};
})();
if (typeof window==='undefined') globalThis.Chapters=Chapters;
