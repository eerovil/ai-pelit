// Local audio only. Snapshot comparisons use server positions before interpolation.
const soundscape = (() => {
  const calls = {
    susi:['snarl',1.25], halla:['staff',1.35], kanto:['rattle',.68], hirvi:['roar',1.15],
    rapu:['claws',1.3], usva:['slide',.67], uppo:['surf',.72], turso:['snarl',.59]
  };
  const places = {
    kyla:['metalli',.09,.75], metsa:['birds',.12,1], korpi:['crow',.12,.87],
    '2:saari':['surf',.15,1], '2:sydan':['kupla',.13,.61], '2:selka':['crack',.16,.65]
  };
  const takes=new Set();
  function alternate(key) {
    if (takes.delete(key)) return true;
    takes.add(key);
    return false;
  }
  function voice(kind,phase) {
    const call=KIND[kind]?.call||calls[kind];
    if (!call) return false;
    const [name,pitch]=call;
    const [volume,rate,priority]={
      idle:[.08,.82,0], wake:[.21,1,1], wind:[.24,1.22,2],
      attack:[.21,1.45,2], hurt:[.15,1.65,1], fell:[.25,.68,2]
    }[phase];
    return window.AiPelitTausta?.cue(name,volume,pitch*rate,priority);
  }
  let accentAt=0, idleAt=0, lastArea;
  function outdoors(area,h) {
    const now=performance.now();
    if (area!==lastArea) { lastArea=area; accentAt=now+1200; }
    const accent=places[area]||Chapters.loaded.get(Land.chapter(area))?.accents?.[area.split(':')[1]];
    if (now>=accentAt && accent) {
      accentAt=now+11000+Math.random()*8000;
      const [name,vol,rate]=accent;
      if (name==='metalli' || name==='kupla') sfx(name,vol,rate);
      else window.AiPelitTausta?.cue(name,vol,rate,0);
    }
    if (now<idleAt) return;
    const idle=game.foes.find(f=>f.st==='idle' && f.hp>0 && Math.hypot(f.x-h.x,f.z-h.z)<22);
    if (idle) { voice(idle.kind,'idle'); idleAt=now+9000; }
  }

  let previous, foes=new Map();
  function reset() { previous=null; foes.clear(); lastArea=null; }
  function snapshot(s,area,action) {
    const h=s.hero, b=game.heroes[0].path;
    const next=new Map(game.foes.map(f=>[f.life,{kind:f.kind,st:f.st}]));
    const old=previous;
    previous={area,health:h.hp/h.maxHp,level:h.lvl,bag:b};
    const prior=foes;
    foes=next;
    if (!old || document.hidden) return;
    const changed=area!==old.area;
    if (changed) {
      sfx('gongi',.12);
      window.AiPelitTausta?.mark('region');
    } else if (action && action.startsWith('travel:')) sfx('kaiku',.24);
    if (h.lvl>old.level) {
      sfx('nousu',.17);
      window.AiPelitTausta?.mark('level');
    }
    if (old.health>.25 && previous.health>0 && previous.health<=.25 && h.hp>0) {
      window.AiPelitTausta?.cue('drum',.4,.62,3);
    }
    const handIn=action && (action.startsWith('job:') && action.endsWith(':3') ||
      action.startsWith('quest') && b.quests[Number(action.slice(5))]===4);
    if (handIn) {
      sfx('onnistui',.18);
      window.AiPelitTausta?.mark('quest');
    } else {
      const was=old.bag;
      // Rare finds and pending offers have their own light and sound in the bag.
      const added=b.bag.filter(x=>x.id>was.serial);
      if (added.length && added.every(x=>x.rare<2) && !b.offer) {
        sfx('kello',.17,1.45);
        if (added.some(x=>x.rare===1)) cue('staff',.2,'lasi',1.05);
      }
      if (b.potions>was.potions) sfx('kupla',.2);
      if (b.quests.some((q,i)=>q>0 && q!==was.quests[i]) ||
          Object.entries(b.jobs||{}).some(([i,j])=>j[1]!==was.jobs?.[i]?.[1])) {
        cue('page',.48,'naksu',1.25);
      }
    }
    if (changed || s.down) return;
    for (const f of game.foes) {
      const before=prior.get(f.life);
      const range=KIND[f.kind]?.boss ? 34 : 14;
      if (!before || before.st===f.st || Math.hypot(f.x-h.x,f.z-h.z)>range) continue;
      if (f.st==='wind') voice(f.kind,'wind');
      if (f.st==='act' && (KIND[f.kind]?.ai||f.kind)==='susi') voice(f.kind,'attack');
    }
  }
  function combat([k,x,z,a,armour,impact]) {
    if (k==='wake-foe') return voice(a,'wake');
    if (k==='fell') return voice(a,'fell');
    if (k==='hit' && !armour && impact?.life) {
      const kind=foes.get(impact?.life)?.kind;
      if (KIND[kind]?.boss) cue('blade',.28,'metalli',.7);
      if (kind) voice(kind,'hurt');
    }
    if (['throw','slam','charge','rage','crash'].includes(k)) {
      const at=game.foes.filter(f=>Math.hypot(f.x-x,f.z-z)<1);
      if (at.length===1 && voice(at[0].kind,k==='rage'?'wake':'attack')) {
        return k==='rage' || k==='charge';
      }
    }
    return false;
  }
  return {alternate,outdoors,snapshot,reset,combat};
})();
