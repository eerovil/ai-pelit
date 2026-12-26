'use strict';
const Satchel=(()=>{
  let tab, last='', life, vitals, selected=null, scroll=0;
  const panel=$('journal'), main=panel.querySelector('main');
  const types=['Ase','Viitta','Talismaani'], rarity=['Tavallinen','Erikoinen','Harvinainen'];
  const names=[['Metsän terä','Sudenviitta','Kantokoru'],['Järven terä','Aaltoviitta','Saarikoru']];
  function name(x) {
    const title=x.name || names[x.chapter-1]?.[x.slot];
    if(x.slot!==0) return title || types[x.slot]+' · Luku '+x.chapter;
    const prefix=x.name || (x.kind===1 && title);
    return (prefix?prefix+' · ':'')+Saga.weapons[x.kind];
  }
  const value=x=>x.power*(x.slot===1?5:1);
  const effect=x=>'+'+value(x)+[' vahinkoa',' elämää',' tulen sanaan'][x.slot];
  const art=[
    '<path fill="#d9f9ff" d="M17 37 40 7l10-2-2 11-27 25z"/><path fill="#71adce" d="M20 39 50 5l-2 11-27 25z"/><path stroke="#f7c56a" stroke-width="5" d="m8 30 20 18M6 50l12-12"/><circle fill="#fc8045" cx="18" cy="38" r="4"/>',
    '<path fill="#49d5cb" d="M14 13Q28 -5 42 13L51 48Q28 57 5 48z"/><path fill="#197786" d="M13 14Q28 26 43 14L37 48 19 50z"/><path stroke="#ffdc89" stroke-width="3" fill="none" d="M6 46Q28 55 50 46M14 14Q28 26 42 14"/><circle cx="28" cy="19" r="5" fill="#ffb448"/>',
    '<path fill="none" stroke="#ffd277" stroke-width="3" d="M8 5Q28 42 48 5"/><path fill="#d5a0ff" stroke="#ffcd75" stroke-width="3" d="M28 20 42 34 28 51 14 34z"/><path fill="#8860be" d="M28 23 39 34 28 48z"/>',
    '<path fill="#e0b379" d="M20 3h16v13H20z"/><path fill="#b0e8ff" d="M18 10h20v7h-3v6a16 16 0 1 1-14 0v-6h-3z"/><circle fill="#e64b68" cx="28" cy="37" r="13"/><path stroke="white" stroke-width="3" d="M21 37h14m-7-7v14"/>',
    '<path stroke="#f4c778" stroke-width="4" fill="none" d="M7 6Q49 8 50 49"/><path stroke="#efffff" stroke-width="2" fill="none" d="M7 6L50 49M7 49L45 11M36 11H45V20"/>',
    '<path stroke="#ffcc72" stroke-width="5" d="M8 49L38 19"/><path fill="#94efff" stroke="#799cee" stroke-width="3" d="M25 14L47 4L43 27L30 26Z"/>'
  ];
  const image=x=>x.kind>=2?x.kind+2:x.slot;
  function picture(el,slot) {
    el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 56 56">'+art[slot]+'</svg>');
  }
  function close() {
    if (!panel.hidden) cue('bag',.44,'naksu',.75);
    panel.hidden=true;
    last='';
    letGo();
    if(mode==='bag') { mode='play'; refresh(); }
  }
  let focus,fromFire,skill,shown,level,caption=3,time=0,feedback='',until=0,goal;
  const glyphs=[
    'M3 19Q14 20 21 3M5 22Q18 22 23 7M3 13L11 21',
    'M2 12H22M7 7L2 12L7 17M17 7L22 12L17 17',
    'M12 12a3 3 0 1 1-3 3a6 6 0 1 1 6 3a9 9 0 1 1 6-7',
    'M3 16L17 2M7 21L21 7M13 3H21V11',
    'M2 7L9 12L2 17M10 7L17 12L10 17M21 5V19',
    'M3 21L21 3M14 3H21V10M6 22L22 6M2 18L18 2',
    'M7 5Q8 12 13 14Q8 15 7 22Q6 16 1 14Q6 12 7 5ZM17 1Q18 7 22 8Q18 9 17 15Q16 9 12 8Q16 7 17 1Z',
    'M10 2Q25 13 17 20Q12 24 6 20Q2 17 6 8L9 13Q13 9 10 2Z',
    'M12 2V22M3 7L21 17M3 17L21 7M8 4L12 8L16 4M8 20L12 16L16 20',
    'M12 1L22 7V17L12 23L2 17V7ZM12 17C2 10 10 7 12 11C14 7 22 10 12 17Z',
    'M2 18Q9 18 10 11Q12 5 21 6M16 2L21 6L17 11M5 22L9 21',
    'M12 2L21 6Q21 17 12 22Q3 17 3 6ZM8 12L11 15L16 9'
  ];
  const lesson=$('lesson'), picks=$('picks');
  // Four seconds each, and one that was in sight for this long in one go has been read.
  const LOOK=4, READ=2.5;
  let remaining=0, cutLevel, hinting=false, reminded=false, serial, invitation, pickup, stopped=false;
  let press, released, binding, nextTap=0, learned, rest=0;
  function dismiss() {
    // A gain cut short before it could be read comes back for its whole time, once it is calm again.
    // It rests for a second first: tapping an empty fire button must not make it blink.
    if(!lesson.hidden && !picks.childElementCount) {
      if(remaining>0) rest=1;
      if(remaining<=LOOK-READ) shown=level;
      else cutLevel=level;
    }
    lesson.hidden=$('gain').hidden=true;
    picks.replaceChildren();
    press=released=null;
  }
  function safeNow(h) { return mode==='play' && safeWorld(h); }
  function safeWorld(h) {
    return !taps.cast && canShowHint(h);
  }
  // Casting at an ice gate blocks a choice, but mustn't blink a passive hint.
  function canShowHint(h) {
    return level!==undefined && !game.down && $('network').hidden && !document.hidden &&
      $('ai-pelit-back')?.ariaExpanded!=='true' && !WorldLink.waiting &&
      h.path.danger===false && !warningActive() && !danger(h) && !(h.dodge>0) && held===null &&
      !strikes.length && !taps.hit && !taps.dodge;
  }
  // A snapshot, rotation or threat can change the choice between down and up.
  function bind(button,act) {
    button.onpointerdown=e=>{
      released=null;
      if(press || e.button!==0 || performance.now()<nextTap || !safeNow(game.heroes[0])) return;
      press={button,id:e.pointerId,x:e.clientX,y:e.clientY,rev:game.rev,generation:game.generation};
      button.setPointerCapture(e.pointerId);
    };
    button.onpointermove=e=>{
      if(press?.id===e.pointerId && Math.hypot(e.clientX-press.x,e.clientY-press.y)>12) press=null;
    };
    button.onlostpointercapture=button.onpointercancel=e=>{if(press?.id===e.pointerId) press=null;};
    button.onpointerup=e=>{
      const p=press;
      if(p?.id!==e.pointerId || p.button!==button) return;
      press=released=null;
      if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>12 || p.rev!==game.rev || p.generation!==game.generation || !safeNow(game.heroes[0]) ||
          !button.contains(document.elementFromPoint(e.clientX,e.clientY))) return;
      released=p;
    };
    // Finish on the native click so it cannot land on the newly opened tree.
    button.onclick=()=>{
      const p=released;
      released=null;
      if(p?.button!==button || !button.isConnected || p.rev!==game.rev || p.generation!==game.generation || !safeNow(game.heroes[0])) return;
      if(button!==$('gain')) nextTap=performance.now()+300;
      act();
    };
  }
  addEventListener('resize',()=>{press=released=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden) interrupt();});
  function beginner() { return game.chapter===1 && game.q<Q.ILPO; }
  function combatCue(h) {
    if(learned==null) return;
    const i=learned, b=h.path;
    if(!b.skills[i] || !beginner()) { learned=null; return; }
    const hit=h.swingId && game.fx.some(e=>e[0]==='hit' && e[5]?.cue===h.swingId);
    if(i===9?h.hurt>0:hit && (i===6 || Saga.kind(b)===(i===0?1:2))) {
      learned=null;
      jot(Saga.tree[i].join(' · '),1.6);
    }
  }
  function disconnect() {
    suspend();
    interrupt();
    // A reconnect may resume progress earned on a different device.
    previous=worn=labelName=null;
    serial=invitation=pickup=folded=undefined;
    baseline=true;
    presented.clear();
    level=shown=undefined;
    learned=null;
    forgetNews();
  }
  function needsChoice(h) {
    return beginner() && !h.path.refund && Saga.left(h,'skills')>0 && !h.path.skills.some(Boolean);
  }
  function canChoose(h) {
    return !stick && safeNow(h) && needsChoice(h) && !h.path.elkName;
  }
  function currentChoice(h) {
    return [game.rev,game.generation,game.area,Saga.kind(h.path),h.path.worn[0],Saga.left(h,'skills')].join();
  }
  function moving() {
    if(picks.childElementCount) dismiss();
  }
  const presented=new Set(), returned=new Set(), rung=new Set();
  let activeFind, folded, light, elapsed, baseline=true;
  // A find cut short comes back once, without its sound. The bag keeps it either way.
  function fold(done) {
    if(activeFind!=null) {
      folded=activeFind;
      if(!done && !returned.has(folded)) { if(elapsed>=1) returned.add(folded); presented.delete(folded); }
    }
    activeFind=null;
    treasure.hidden=true;
    light?.remove();
    light=null;
    press=released=null;
  }
  function interrupt() {
    $('hint').hidden=true;
    if(!lesson.hidden) dismiss();
    fold();
  }
  function announce(points) {
    const growth='Taso '+level+' · Elämä +'+(hpAt(level)-hpAt(shown))+' · Vahinko +'+(dmgAt(level)-dmgAt(shown));
    lesson.hidden=$('gain').hidden=false;
    lesson.classList.remove('first');
    remaining=LOOK;
    label($('gain'),growth+'\n'+(points?'Jaa '+points+(points===1?' piste':' pistettä'):'Taidot'));
  }
  function chooseSkill(h) {
    const rev=game.rev, b=h.path;
    remaining=0;
    interrupt();
    binding=currentChoice(h);
    lesson.hidden=$('gain').hidden=false;
    lesson.classList.add('first');
    remaining=Infinity;
    label($('gain'),'Valitse taito · '+Saga.left(h,'skills'));
    const weapon=Saga.kind(b);
    for(const i of weapon===3?[6,9]:[weapon===2?3:0,6,9]) {
      const pick=document.createElement('button');
      pick.dataset.pick=i;
      const effect=i===9?'−2 saatuun vahinkoon':i===6?'+2 aseisiin':i===0?'+3 miekkaan':'+3 nuoleen';
      pick.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[i]+'"/></svg>'+
        Saga.tree[i][0]+'<small>'+effect+'</small>';
      bind(pick,()=>{
        const hero=game.heroes[0], path=hero.path;
        if(lesson.hidden || game.rev!==rev || !canChoose(hero) || binding!==currentChoice(hero) ||
            !Saga.learn(path,i) || !Saga.left(hero,'skills')) return;
        interrupt();
        WorldLink.choose('skill'+i,rev);
      });
      picks.append(pick);
    }
    const tree=document.createElement('button');
    tree.textContent='Kaikki taidot';
    bind(tree,()=>{ if(canChoose(game.heroes[0]) && binding===currentChoice(game.heroes[0])) openTab(0); });
    picks.append(tree);
    const later=document.createElement('button');
    later.textContent='Myöhemmin';
    bind(later,dismiss);
    picks.append(later);
  }
  function intro() {
    goal=cutLevel=undefined; note=null; forgetNews(); returned.clear(); rung.clear(); remainingTask=still=0; calm=2; FightView.reset();
    interrupt(); rest=0; baseline=true; presented.clear(); stopped=false; folded=invitation=pickup=null; learned=null; reminded=false; displayed=serial=level=shown=undefined; nextTap=0;
    previous=worn=labelName=null;
    feedback=''; caption=time=msgT=0;
  }
  let previous,worn,labelName,labelTime;
  function weaponLabel(b,dt) {
    if(!labelName || mode!=='play' || !panel.hidden) return;
    text(labelName,b.x,b.y+b.r+(LAND?9:19),14,'#ffe9a8','center',800);
    if((labelTime-=dt)<=0) labelName=null;
  }
  // Another place: what still waited stays behind. What comes with the move itself is newer than the serial.
  function moved() {
    interrupt();
    shown=level; pickup=null; rest=0; forgetNews(true);
    const b=game.heroes[0].path;
    for(const x of [...b.bag,b.offer]) if(x && (x.new || x===b.offer) && x.id<=serial) presented.add(x.id);
  }
  function confirm(next,action,ok,hero) {
    const b=game.heroes[0].path;
    const weapon=b.bag[b.worn[0]], id=weapon?.id??-Saga.kind(b);
    const changed=worn!=null && worn!==id && action && ok;
    if(worn!==id) {
      labelName=null;
      previous=changed?worn:null;
      if(changed && tab===1) main.scrollTop=scroll=0;
    }
    if(previous>0 && !unique(b,previous)) previous=null;
    if(changed) {
      labelName=weapon?.name || (weapon?.kind===1 && names[weapon.chapter-1]?.[0]) || Saga.weapons[Saga.kind(b)];
      labelTime=2;
    }
    worn=id;
    if(next!==level && !lesson.hidden) dismiss();
    if(level===undefined || next<level) shown=next;
    if(level===1 && next>=2 && needsChoice(game.heroes[0]))
      invitation={time:3,repeat:true};
    if(!Saga.left(game.heroes[0],'skills') || b.refund) invitation=null;
    level=next;
    for(const x of b.bag) {
      if(!x.new || !unique(b,x.id)) continue;
      if(baseline) presented.add(x.id);
      else if(x.id>serial && !priority(b,x)) {
        // Later equipment changes must not turn an old pickup into a new offer.
        presented.add(x.id);
        if(!pickup || x.id>pickup.id) pickup={id:x.id,time:2};
      }
    }
    if(baseline && b.offer) presented.add(b.offer.id);
    // A fall puts everything still waiting away: the bag and the level are there to look at.
    if(game.down) {
      shown=level; pickup=null; forgetNews();
      for(const x of [...b.bag,b.offer]) if(x?.new || x && x===b.offer) presented.add(x.id);
    }
    baseline=false;
    serial=b.serial;
    if(picks.childElementCount && (!canChoose(game.heroes[0]) || binding!==currentChoice(game.heroes[0]))) dismiss();
    if(ok && action && action.startsWith('skill') && mode==='play' && beginner())
      learned=Number(action.slice(5));
    if(hero && mode==='play') combatCue(hero);
    if((!lesson.hidden || !treasure.hidden) && !safeNow(game.heroes[0])) interrupt();
    const gesture=press || released;
    if(gesture && (gesture.rev!==game.rev || gesture.generation!==game.generation)) press=released=null;
    if(!action) return;
    if(ok && action.startsWith('seen')) { inspected=true; return; }
    if (!ok) sfx('virhe',.14);
    else if (/^(use|basic|off|wear)/.test(action)) sfx('ketju',.19,1.3);
    else if (action.startsWith('skill')) cue('staff',.19,'nousu');
    else if (action.startsWith('stat')) sfx('nousu',.2,1.3);
    else if (/^(select|fire)/.test(action)) cue('rune',.42,'kaiku');
    else if (/^(best|next|swap)/.test(action)) cue('bag',.35,'ketju',1.35);
    else if (/^(job:|quest|travel)/.test(action)) { /* Confirmed by the snapshot. */ }
    else if (action==='drink') sfx('kupla',.24,.7);
    else sfx('onnistui',.2);
    feedback=!ok?'Tilanne muuttui. Yritä uudelleen.':/^(use|basic)/.test(action)?'Varustettu':
      /^(skill|stat)/.test(action)?'Piste jaettu':/^(quest|job:)/.test(action)?'Tehtävä päivitetty':'Valmis';
    until=performance.now()+2000;
    if(panel.hidden || mode!=='bag') { if(!changed && feedback!=='Valmis') jot(feedback,2); }
    else panel.querySelector('footer').animate([{opacity:.3},{opacity:1}],400);
    last='';
  }
  bind($('gain'),()=>{ if(!picks.childElementCount) $('points').click(); });
  $('village').onclick=()=>{
    if(mode!=='play' || !Saga.homeFire(game,game.heroes[0]) || WorldLink.waiting) return;
    interrupt();
    letGo();
    WorldLink.choose('travel:kyla/8/7');
  };
  for(const [i,id] of ['points','bag','tasks','camp','atlas'].entries()) $(id).onclick=()=>{
    if(mode!=='play' || game.down || !$('network').hidden) return;
    const h=game.heroes[0];
    if(!i && canChoose(h)) return chooseSkill(h);
    openTab(i);
  };
  function openTab(i) {
    if(!i) remaining=0;
    interrupt();
    if(i===1 && folded!=null) presented.add(folded);
    fromFire=false; skill=null; lastPreview=0;
    letGo();
    tab=i; focus=Land.chapter(Land.here(game));
    selected=null;
    main.replaceChildren();
    main.scrollTop=scroll=0;
    if (i===1) cue('bag',.6,'naksu');
    else if (i===4 || i===2) cue('page',.6,'valinta',i===4?.8:1.3);
    else sfx(i===3?'ponnistus':'seivas',.16);
    mode='bag';
    panel.hidden=false;
    refresh();
    if(i===1 && !WorldLink.waiting) {
      const b=game.heroes[0].path, id=b.offer?.id ?? folded ??
        b.bag.reduce((id,x)=>x.new && !priority(b,x) && x.id>id?x.id:id,0);
      folded=null;
      const at=b.offer?.id===id?'offer':b.bag.findIndex(x=>x.id===id && x.new);
      if(unique(b,id) && at!==-1) main.querySelector('[data-act="'+(at==='offer'?at:'item'+at)+'"]')?.click();
    }
  };
  $('quick').onclick=()=>{
    const h=game.heroes[0];
    if(mode==='play' && !game.down && h.path.potions && h.hp<h.maxHp && !$('quick').hidden && $('network').hidden)
      WorldLink.choose('drink');
  };
  $('resume').onclick=()=>{
    if(selected!==null) { selected=null; refresh(); main.scrollTop=scroll; }
    else if(tab===4 && fromFire && Saga.camp(game,game.heroes[0])) { tab=3; refresh(); }
    else close();
  };
  let shownItem,lastPreview,inspected=false;
  const identity=x=>JSON.stringify([x.id,x.name,x.kind,x.chapter,x.power,x.slot,x.rare]);
  function danger(h) {
    return h.hp<=0 || h.hurt>0 || h.swing>0 ||
      game.foes.some(f=>f.hp>0 && !['idle','home'].includes(f.st) && Math.hypot(f.x-h.x,f.z-h.z)<KIND[f.kind].see*1.7) ||
      // All heroes' shots have mine set. Only our own carry the input cue.
      game.shots.some(s=>s.mine ? s.cue!==undefined : Math.hypot(s.x-h.x,s.z-h.z)<=s.v*s.t+1);
  }
  function label(el,str) {
    if(el.textContent!==str) el.textContent=str;
  }
  const treasure=$('treasure');
  let displayed;
  // One comparison for the card and the bag: how good the find is in one word, and the two numbers.
  function compare(h,x) {
    const b=h.path;
    let now,next,unit;
    if(x.slot) {
      now=x.slot===1?h.maxHp:40+6*(h.lvl-1)+b.charm+5*b.stats[2]+8*b.skills[7];
      next=now+value(x)-(x.slot===1?5*b.coat:b.charm);
      unit=x.slot===1?'elämää':'tulen sanaan';
    } else {
      now=Saga.pace(h); next=Saga.preview(h,x,Saga.pace); unit='vahinkoa/s';
    }
    // Another way to fight is not better or worse for a small difference.
    const near=!x.slot && x.kind!==Saga.kind(b) && Math.abs(next-now)<=.1*now;
    const word=near?'Erilainen':next===now?'Yhtä vahva':next>now?'Parempi':'Huonompi';
    return {style:near || next===now?'':next>now?'up':'down',text:word+' · '+now+' → '+next+' '+unit};
  }
  function unique(b,id) {
    return Number.isSafeInteger(id) && id>0 &&
      b.bag.reduce((n,x)=>n+(x.id===id),Number(b.offer?.id===id)+Number(b.antlerDue?.id===id))===1;
  }
  const CLOSE='Alle 3 m: puolet';
  function special(b,x) {
    const old=b.bag[b.worn[x.slot]];
    const short=['','3. isku ympäri','3. isku + lisäosuma','Kimpoava nuoli','Sirpalenuoli','Hidastus','Laajempi tuli'];
    const skill=short[x.fx] || Saga.effects[x.fx];
    const part=x.fx?(old?.fx===x.fx?'Sama: ':'Uusi: ')+skill:old?.fx?'Erikoisisku poistuu':'';
    return [part,x.antler?'Heitto':old?.antler?'Ei heittoa':'',!x.slot && x.kind===2?CLOSE:''].filter(Boolean).join(' · ');
  }
  function priority(b,x) {
    return x.antler || x.rare===2 || (!x.slot && (x.name || x.power>Saga.power(b)));
  }
  function pendingFind(b) {
    if(b.offer) return !presented.has(b.offer.id);
    return b.bag.some(x=>x.new && priority(b,x) && !presented.has(x.id) && unique(b,x.id));
  }
  function showFind(h,safe,dt) {
    const b=h.path, offer=b.offer;
    const prize=b.bag.findIndex(x=>x.antler && x.new && (activeFind===x.id || !presented.has(x.id)));
    const i=offer?-1:prize>=0?prize:b.bag.findIndex(x=>x.new && priority(b,x) &&
      (activeFind===x.id || !presented.has(x.id)) && unique(b,x.id));
    const x=offer || b.bag[i];
    if(activeFind!=null && (!safe || activeFind!==x?.id || b.refund || (elapsed+=dt)>=4)) fold(safe);
    if(b.renewed && safe) {
      say('Reppu uudistui. Vanhat varusteet on poistettu.',4);
      WorldLink.choose('renewed');
      return;
    }
    if(!safe || !x || b.refund || !unique(b,x.id)) {
      if(activeFind!=null) fold();
      return;
    }
    if(activeFind==null) {
      if(presented.has(x.id)) return;
      presented.add(x.id);
      activeFind=x.id;
      elapsed=0;
      treasure.hidden=false;
      const first=!rung.has(x.id);
      rung.add(x.id);
      if(first) sfx('kello',.19,1.35);
      if(first && (x.rare===2 || x.name)) {
        const beam=light=document.createElement('div');
        beam.className='lootLight';
        treasure.before(beam);
        beam.animate([{opacity:0},{opacity:1,offset:.2},{opacity:0}],1500).onfinish=()=>beam.remove();
      }
    }
    const rev=game.rev, generation=game.generation;
    const key=JSON.stringify([x,rev,generation,i,h.lvl,b.bag[b.worn[x.slot]],Saga.kind(b),b.stats,b.skills]);
    if(displayed===key) return;
    press=released=null;
    displayed=key;
    treasure.replaceChildren();
    picture(treasure,image(x));
    const make=(tag,text,click)=>{
      const el=document.createElement(tag);
      el.textContent=text;
      if(click) bind(el,()=>{
        const path=game.heroes[0].path;
        if(rev!==game.rev || generation!==game.generation || treasure.hidden || !unique(path,x.id) || path.refund ||
            (offer?path.offer:path.bag[i])?.id!==x.id) return;
        fold(true);
        click();
      });
      treasure.append(el);
      return el;
    };
    make('strong',offer?(x.antler?x.name+' · Reppu täynnä':'Reppu täynnä · saalis tauolla'):rarity[x.rare]+' · '+name(x));
    const {text,style}=compare(h,x), change=special(b,x);
    make('b',text).className=style;
    if(change) make('span',change);
    make('button',offer?'Avaa reppu':'Käytä',()=>{
      if(offer) $('bag').click();
      else { folded=null; WorldLink.choose('use'+i,rev); }
    });
    make('button','Myöhemmin',()=>{
      if(!offer) { folded=null; WorldLink.choose('seen'+i,rev); }
    });
  }
  // Only hud advances these clocks. Refreshes from a tap only read them.
  let calm=2,remainingTask=0,quiet=false,boss;
  // A task is said until it has been read: a fight may cut it short, and it comes back in the
  // calm after. Three minutes of play without a step forward bring it back as well.
  // A story's live text says what to do right now: it opens at every change, as often as needed.
  const AGAIN=180, told=new Set();
  let lastText;
  // Who stands still in peace for a while is told the task again, until the next step.
  // The wait begins once the task has been read and has left the screen.
  const PAUSE=5;
  let reading=false,cut=false,seen=0,still=0,stood=0;
  function stopReading() {
    if(reading && remainingTask) { cut=seen<READ; remainingTask=cut?LOOK:0; }
    reading=false; seen=0;
  }
  function suspend() {
    FightView.reset();
    stopReading();
    quiet=false;
    calm=stood=0;
  }
  function instruction(h) {
    const story=Chapters.get(game.chapter||1);
    if(game.seek!==undefined) {
      const n=1+Math.floor(game.seek/3),i=game.seek%3;
      const e=Chapters.loaded.has(n) && Saga.tasks(n)[i];
      return e?Saga.job(e,h.path,h.lvl).text:Chapters.atlas.get(n)?.errands[i];
    }
    if(game.chapter===2 && !game.q && Land.chapter(Land.here(game))===1) return 'Ylitä jää koilliseen';
    return story.caption?.(game)??story.goals[game.q];
  }
  function present(dt,task=instruction(game.heroes[0])) {
    const h=game.heroes[0],b=h.path;
    boss=game.foes.find(f=>KIND[f.kind].boss && f.awake && f.hp>0 && Land.permits(game,f));
    if(document.hidden || !$('network').hidden || game.down || mode==='menu' || b.danger===undefined) {
      suspend();
      return;
    }
    quiet=b.danger===false && !danger(h) && !boss && !warningActive();
    calm=quiet?Math.min(2,calm+dt+1e-10):0;
    if(!task) return;
    const step=[game.seek,game.seek===undefined?[game.chapter,game.q]:b.jobs?.[game.seek]??b.quests[game.seek]].join(':');
    if(goal!==step) { goal=step; told.clear(); }
    const text=task.replace(/^⚭ /,''), now=game.seek===undefined && Chapters.get(game.chapter||1).live?.(game) && text!==lastText;
    const fresh=text!==lastText;
    lastText=text;
    if(now || !told.has(text)) { told.add(text); still=seen=0; cut=reading=false; remainingTask=LOOK; }
    else if(mode==='play' && (still+=dt)>=AGAIN) { still=seen=0; cut=false; remainingTask=LOOK; }
    // A task being read is read to its end, but a new one lets what matters more go first.
    const first=canShowHint(h) && (shown<level || headlines.length || !b.refund && pendingFind(b));
    if(visibleTask() && !Saga.wanted(game,h,.15) && remainingTask>0 && (!cut || calm>=2) && (reading && !fresh || !first)) {
      reading=true; cut=false; seen+=dt;
      remainingTask=remainingTask<=dt+1e-8?0:remainingTask-dt;
    } else stopReading();
    stood=visibleTask() && !remainingTask && !fresh && !stick && !note && caption>=INTRO.length?Math.min(PAUSE,stood+dt+1e-10):0;
  }
  function visibleTask() {
    return quiet && mode==='play' && !Stage.quiet && lesson.hidden && treasure.hidden && !hinting && msgT<=0 && !ElkTrail.opening && !WorldLink.waiting &&
      $('ai-pelit-back')?.ariaExpanded!=='true' && !(Saga.camp(game,game.heroes[0]) &&
        game.heroes[0].path.potions && game.heroes[0].hp<game.heroes[0].maxHp);
  }
  function refresh(dt=0,frame=false) {
    const h=game.heroes[0], b=h.path, fire=Saga.camp(game,h);
    if (!panel.hidden && (game.down || mode!=='bag' || !$('network').hidden || tab===3 && !fire)) close();
    const stats=Saga.left(h,'stats'), skills=Saga.left(h,'skills');
    const playing=mode==='play' && !game.down && $('network').hidden && !Stage.quiet;
    const points=b.refund?0:stats+skills, story=Chapters.get(game.chapter||1);
    const task=instruction(h);
    const want=Saga.wanted(game,h,.15), call=want && (want.word===-2?'Paina Hohde':'Paina Vastaa, kun rengas vihertyy');

    // One notice at a time, the most important first: a fight's own words, a new word or
    // sword, a level, a find, a skill to choose, the task, and then places and tips.
    // What is on the screen stays until it has been read or a danger cuts it.
    const urgent=call || msgT>0 && !['news','place','region'].includes(msgKind);
    const peaceful=playing && !b.elkName && !urgent && canShowHint(h);
    // The elk's fall is watched to its end before a card comes. The find is in the bag all along.
    const safe=peaceful && !taps.cast && !G3D.elkFall();
    if(!lesson.hidden && (!safe || (remaining-=dt)<=0 ||
        (picks.childElementCount && (!canChoose(h) || binding!==currentChoice(h))))) dismiss();
    if(lesson.hidden) {
      if(rest) rest=safe?Math.max(0,rest-dt):1;
      const open=safe && treasure.hidden && msgT<=0 && !reading && !rest;
      if(!open || !nextNews()) {
        const waits=open && shown<level && cutLevel===level && calm<2;
        if(open && shown<level && !waits) announce(points);
        else showFind(h,safe && (open && !waits || !treasure.hidden),dt);
      }
    }
    const item=pickup && b.bag.find(x=>x.id===pickup.id && x.new);
    hinting=peaceful && lesson.hidden && treasure.hidden && !boss && msgT<=0 && shown===level && !reading &&
      !!(item && unique(b,item.id) || invitation?.time>0 || invitation?.repeat && fire && !stick && !stopped);
    const free=safe && lesson.hidden && treasure.hidden;
    if(!reminded && game.chapter===1 && game.q===Q.HIRVI && fire==='korpi/9/13' &&
        free && msgT<=0) {
      const gear=b.offer || b.bag.some((x,i)=>!b.worn.includes(i) &&
        (x.new || x.power>[Saga.power(b),b.coat,b.charm][x.slot]));
      const advise=invitation?stats:points;
      if(advise || gear) {
        reminded=true;
        say(advise && gear?'Jaa pisteet ja tarkista reppu':advise?'Jaa pisteet taidoissa':'Tarkista varusteet repusta',3);
      }
    }
    if(frame) present(dt,task);
    const hint=$('hint');
    const showHint=hinting && calm>=2 && !reading && (!taps.cast || !pendingFind(b));
    if(!hint.hidden && showHint) {
      if(hint.dataset.item) {
        if(pickup && String(pickup.id)===hint.dataset.item && (pickup.time-=dt)<=0) pickup=null;
      } else if(invitation) invitation.time-=dt;
    }
    hint.hidden=true;
    if(!fire || stick) stopped=false;
    if(showHint) {
      if(free && fire && !stick && !stopped) {
        stopped=true;
        if(invitation?.repeat && invitation.time<=0) invitation={time:3,repeat:false};
      }
      if(item && unique(b,item.id)) {
        if(hint.dataset.item!==String(item.id)) {
          hint.dataset.item=item.id;
          hint.textContent=name(item);
          picture(hint,image(item));
        }
        hint.hidden=false;

      } else if(invitation?.time>0) {
        delete hint.dataset.item;
        label(hint,'Valitse taito');
        hint.hidden=false;

      }
    }
    $('tools').hidden=!playing;
    $('tasks').hidden=!playing;
    if(playing) {
      $('camp').hidden=!fire;
      $('village').hidden=!fire || !Saga.homeFire(game,h);
      $('quick').hidden=!b.potions || h.hp>=h.maxHp;
      $('quick').disabled=!!WorldLink.waiting;
      label($('quick'),'Juo ×'+b.potions);
      label($('points').querySelector('b'),String(points || (b.notice?'!':'')));
      label($('bag').querySelector('b'),b.offer?'Tauko':String(b.bag.filter(x=>x.new).length || ''));
      for(const id of ['points','bag']) {
        const badge=$(id).querySelector('b');
        badge.hidden=calm<2 && /^\d+$/.test(badge.textContent);
      }
      label($('tasks').querySelector('span'),call || task || '');
      $('tasks').classList.toggle('slim',!hint.hidden || boss || !(call || (remainingTask>0 && reading || stood>=PAUSE && !stick) && visibleTask()));
      // On the elk's trail the task stands below the hero: the tracks lead up the picture.
      const low=ElkTrail.objective(game), cast=low && !LAND && buttons().find(b=>b.id==='cast');
      $('tasks').classList.toggle('low',low);
      if(low) $('tasks').style.setProperty('--low',Math.round(cast?H-Math.min(H*.65,cast.y-cast.r-21)-14:SAFE.b+10)+'px');
    }
    $('caption').hidden=!free || !hint.hidden || shown<level || msgT>0 || caption>=INTRO.length || !$('tasks').classList.contains('slim');
    if(!$('caption').hidden) {
      label($('caption'),INTRO[caption]);
      if((time+=dt)>=4.5) { caption++; time=0; }
    }
    if(panel.hidden) return;
    if(performance.now()>until) feedback='';
    const rev=game.rev, generation=game.generation;
    if((selected==='offer' && !b.offer) || (typeof selected==='number' && (!b.bag[selected] || !unique(b,b.bag[selected].id) || shownItem!==identity(b.bag[selected])))) selected=null;
    const map=tab===4;
    if(map && last) {
      for(const node of main.querySelectorAll('[data-count]'))
        label(node,game.population?mapCount(game.population[node.dataset.count]):'');
      main.querySelector('.you')?.follow(h);
    }
    const key=[previous,b.danger,Saga.forge(game),tab,focus,selected,skill,feedback,task,game.chapter,game.q,game.generation,h.lvl,rev,Land.here(game),fire,WorldLink.waiting,h.hp<h.maxHp,AiPelitOutfits.current()?.id].join();
    const hpText='Elämä '+Math.ceil(h.hp)+' / '+h.maxHp;
    if(last===key) {
      if(life) label(life,hpText);
      if(vitals) label(vitals,'Rohto ×'+b.potions+'   ·   '+hpText);
      return;
    }
    const pane=main.querySelector('.mapPane');
    const pan=pane && [pane.scrollLeft,pane.scrollTop];
    const top=main.scrollTop, active=document.activeElement?.dataset.act;
    const nested=selected!==null || (map && fromFire && fire);
    $('resume').dataset.act=nested?'back':'close';
    $('resume').ariaLabel=nested?'Takaisin':'Sulje';
    label($('resume'),nested?'‹':'✕');
    last=key;
    vitals=life=null;
    $('rank').textContent=['Taidot','Reppu','Tehtävät','Nuotio'][tab]+' · Taso '+h.lvl;
    function button(parent,act,text,enabled=true,click) {
      const el=document.createElement('button');
      el.dataset.act=act;
      const slot=/^(?:use|off)(\d+)$/.exec(act)?.[1], item=b.bag[slot]?.id;
      el.textContent=text;
      el.disabled=!enabled || (!!WorldLink.waiting && act!=='back');
      el.onclick=()=>{
        if(!el.isConnected || panel.hidden || mode!=='bag' || !$('network').hidden || game.down) return;
        if(rev!==game.rev || generation!==game.generation) { refresh(); return; }
        const current=game.heroes[0].path;
        if(slot && (current.bag[slot]?.id!==item || !unique(current,item))) return;
        if(click) { sfx('naksu',.14); click(); }
        else {
          WorldLink.choose(act,rev);
          selected=null;
        }
        refresh();
        if(tab===1) main.scrollTop=selected===null?scroll:0;
      };
      parent.append(el);
      return el;
    }
    main.replaceChildren();
    main.className=['skills','inventory','quests','camp','atlas'][tab];
    function group(title) {
      const el=document.createElement('article');
      const p=document.createElement('p');
      p.textContent=title;
      el.append(p);
      main.append(el);
      return el;
    }
    let note='';
    if(tab===0) {
      const attributes=group('Ominaisuudet · '+stats);
      ['⚔ Voima   +2 iskuun','♥ Kunto   +12 elämää','✧ Mieli   +5 tuleen'].forEach((text,i)=>{
        const el=button(attributes,'stat'+i,text,stats>0 && !b.refund);
        el.insertAdjacentHTML('beforeend','<b>'+b.stats[i]+'　＋</b>');
      });
      button(attributes,'reset',b.refund?'Palautus taistelun jälkeen':'Palauta pisteet ilmaiseksi',
        !b.refund && (b.stats.some(Boolean)||b.skills.some(Boolean)));
      if(b.notice) button(attributes,'notice','Ase määrää taistelutavan. Pisteet palautettu ✓');
      if(Saga.hasAnswer(game)) button(attributes,'answer',(b.special===-3?'✓ ':'')+'◎ Vastaa',b.special!==-3);
      if(Saga.hasGlow(game)) button(attributes,'glow',(b.special===-2?'✓ ':'')+'☀ Hohde',b.special!==-2);
      if(game.fire) button(attributes,'fire',(b.special===-1?'✓ ':'')+'🔥 Tulen sana',b.special!==-1);
      const tree=group('Taidot · '+skills+(h.lvl>100?' · Varalla '+(h.lvl-100):''));
      let branch;
      Saga.tree.forEach(([title],i)=>{
        if(i%3===0) {
          branch=document.createElement('div');
          branch.className='branch'; tree.append(branch);
        }
        const rank=b.skills[i], locked=i%3 && !b.skills[i-1];
        const node=button(branch,'skill'+i,title,true,()=>{skill=i;});
        const symbol='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+(glyphs[i]||glyphs[6])+'"/></svg>';
        node.insertAdjacentHTML('afterbegin','<b>'+symbol+(b.special===i?'✓ ':locked?'⊘ ':'')+rank+'</b>');
        node.setAttribute('aria-pressed',skill===i);
      });
      if(skill!==null) {
        const i=skill,[title,effect,weapon]=Saga.tree[i];
        const why=b.refund?'Palautus kesken':b.skills[i]>=10?'Enimmäistaso':!Saga.learn(b,i)?'Vaatii: '+Saga.tree[i-1][0]:!skills?'Ei pisteitä':'';
        const learn=button(tree,'learn',title+' '+b.skills[i]+'/10 · '+effect+' · '+(why||'Opi ＋'),
          !why,()=>WorldLink.choose('skill'+i,rev));
        learn.className='primary';
        if(Saga.unlocked(b,i)) button(tree,'select'+i,(b.special===i?'✓ ':'Valitse ')+title+
          (weapon && weapon!==Saga.kind(b)?' · Vaatii: '+Saga.weapons[weapon]:''),b.special!==i);
        if(lastPreview!==i+1) queueMicrotask(()=>tree.lastElementChild.scrollIntoView({block:'nearest'}));
        lastPreview=i+1;
      }
      if(skill===null) note='Valitse taito nähdäksesi vaikutuksen.';
      if(b.special>=0 && !Saga.usable(b)) note=Saga.tree[b.special][0]+' vaatii aseen: '+Saga.weapons[Saga.tree[b.special][2]];
    } else if(tab===1) {
      function inspect(i) {
        scroll=main.scrollTop;
        selected=i;
        if(b.bag[i]) { shownItem=identity(b.bag[i]); if(!b.bag[i].new) inspected=true; }
        if(b.bag[i]?.new && unique(b,b.bag[i].id) && !WorldLink.waiting) {
          refresh();
          if(selected===i && game.rev===rev) WorldLink.choose('seen'+i,rev);
        }
      }
      function tile(parent,i,slot) {
        const x=b.bag[i];
        if(!x) {
          const basic=slot===0 && game.sword;
          const empty=button(parent,'empty'+slot,basic?Saga.weapons[b.basic]+' +'+Saga.power(b):types[slot]+'\nTyhjä',false);
          if(basic) picture(empty,image({slot,kind:b.basic}));
          return;
        }
        const el=button(parent,'item'+i,'+'+value(x),true,()=>inspect(i));
        el.className='tile r'+x.rare;
        el.setAttribute('aria-label',name(x)+' '+effect(x));
        picture(el,image(x));
        const sub=document.createElement('small');
        sub.textContent=(x.kind?Saga.weapons[x.kind]+'\n':'')+(slot===undefined?rarity[x.rare]:x.kind?'Käytössä':types[slot]);
        el.append(sub);
        if(x.new) el.insertAdjacentHTML('beforeend','<b>Uusi</b>');
      }
      if(selected===null) {
        const equipped=group((Saga.forge(game)?'Ilpon paja':'Käytössä')+' · Rautaa '+b.iron);
        const prior=b.bag.findIndex(x=>x.id===previous);
        if(previous<0 && game.sword || prior>=0 && unique(b,previous)) {
          const basic=previous<0;
          button(equipped,basic?'basic'+(-previous):'use'+prior,
            'Takaisin: '+(basic?Saga.weapons[-previous]:name(b.bag[prior]))).className='primary';
        }
        if(b.offer) button(equipped,'offer','Saalis tauolla · Valitse löytö ›',true,()=>inspect('offer')).className='primary';
        const slots=document.createElement('div');
        slots.className='slots';
        equipped.append(slots);
        const hero=document.createElement('canvas');
        hero.width=144; hero.height=180;
        slots.append(hero);
        const ctx=hero.getContext('2d'), outfit={...AiPelitOutfits.dress(AiPelitOutfits.current())};
        if(b.coat) outfit.cape='#168686';
        AiPelitOutfits.figure(ctx,outfit,72,172,154);
        if(outfit.pipo) {
          ctx.fillStyle=outfit.pipo;
          ctx.beginPath();
          ctx.arc(72,32,21,Math.PI,2*Math.PI);
          ctx.fill();
          ctx.fillRect(50,29,44,6);
          ctx.fillStyle=outfit.tupsu;
          ctx.beginPath();
          ctx.arc(72,10,7,0,2*Math.PI);
          ctx.fill();
        }
        b.worn.forEach((i,s)=>tile(slots,i,s));
        const vial=button(equipped,'potion','',true,()=>inspect('potion'));
        vitals=document.createElement('span');
        vitals.textContent='Rohto ×'+b.potions+'   ·   '+hpText;
        vial.append(vitals);
        picture(vial,3);
        const scrap=b.bag.filter((_,i)=>Saga.duplicate(b,i)).length;
        if(scrap) button(equipped,'melt','Sulata heikommat · +'+scrap+' rautaa');
        if(Saga.forge(game)) {
          const limit=Saga.cap(game.chapter||1);
          for(const i of b.worn) if(i>=0) {
            const x=b.bag[i], full=x.power>=limit;
            button(equipped,'forge'+i,name(x)+' +'+x.power+(full?' · Täysi':' → +'+(x.power+1)+' · 3 rautaa'),
              !full && b.iron>=3 && !b.danger);
          }
        }
        if(game.sword) {
          const basics=group('Perusaseet');
          basics.className='forge';
          for(const k of [1,2,3]) picture(button(basics,'basic'+k,Saga.weapons[k]+' +'+(k===b.gift?b.bonus:0),
            b.worn[0]!==-1 || k!==b.basic),image({kind:k,slot:0}));
        }
        const stash=group('Löydöt · '+b.bag.length+' / 24');
        const grid=document.createElement('div');
        grid.className='grid';
        stash.append(grid);
        b.bag.map((_,i)=>i).filter(i=>!b.worn.includes(i))
          .sort((i,j)=>b.bag[j].power-b.bag[i].power || j-i).forEach(i=>tile(grid,i));
        stash.className='stash';
        for(let i=b.bag.length;i<24;i++) grid.insertAdjacentHTML('beforeend','<div class="vacant"></div>');
        if(b.bag.length) note=Saga.forge(game)?'Voima enintään +'+Saga.cap(game.chapter||1):'Vahvista varusteita Ilpon pajalla.';
        if(!b.bag.length) note='Löydät varusteita taisteluista ja tehtävistä.';
      } else {
        const offer=selected==='offer', potion=selected==='potion';
        const x=offer?b.offer:b.bag[selected];
        const card=group(potion?'Rohto ×'+b.potions:name(x));
        card.className='detail';
        picture(card,potion?3:image(x));
        function line(text,style='') {
          const el=document.createElement('span');
          el.className=style;
          el.textContent=text;
          card.append(el);
          return el;
        }
        if(potion) {
          line('Palauttaa 40 % enimmäiselämästä');
          life=line(hpText);
          const why=!b.potions?'Ei rohtoja':h.hp>=h.maxHp?'Elämä täynnä':'';
          button(card,'drink',why||'Juo',!why).className='primary';
        } else {
          const i=b.worn[x.slot];
          line(rarity[x.rare]+' · '+effect(x),'r'+x.rare);
          if(x.fx) line((x.antler?'Isku lennättää vihollisen · ':'')+Saga.effects[x.fx],'up');
          if(selected!==i) {
            const {text,style}=compare(h,x);
            line(text,style);
            if(!x.slot && x.kind===2) line(CLOSE);
          }
          if(offer) {
            line('Uutta saalista ei tule ennen valintaa.');
            button(card,'decline','Sulata löytö · +'+Saga.iron(x)+' rautaa',!b.danger);
            b.bag.forEach((y,j)=>{
              if(Saga.portable(b,j)) button(card,'exchange'+j,'Ota ja sulata '+name(y)+' +'+y.power+' · +'+Saga.iron(y)+' rautaa',!b.danger);
            });
          } else {
            button(card,(selected===i?'off':'use')+selected,selected===i?'Riisu':'Käytä',unique(b,x.id)).className='primary';
          }

        }

      }
    } else if(tab===2) {
      const n=AREAS[Land.here(game)].chapter||1;
      const mainTask=story.caption?.(game)??story.goals[game.q];
      const objective=group('◆ '+(task || mainTask));
      if(task && mainTask && task!==mainTask) objective.append(document.createElement('br'),mainTask);
      objective.className='story';
      const completed=game.chapter===4?(game.field?game.field-1:game.q>=2?story.sections.length:0):
        (game.chapter===7 || game.chapter===8) && (game.field || game.q>=2 && story.sections.length);
      if(completed) {
        const log=document.createElement('details'), title=document.createElement('summary');
        title.textContent='Muistot';
        log.append(title);
        for(const s of story.sections.slice(0,completed)) {
          const line=document.createElement('p');
          line.textContent=s.line;
          log.append(line);
        }
        objective.append(log);
      }
      if(game.chapter===4 || game.chapter>4 && n===4) {
        const names=Chapters.get(4).choir(game);
        if(!names) group('Laulun tiedot puuttuvat');
        else if(!names.missing.length) group('Laulu · 8/8 ääntä');
        else {
          const box=document.createElement('details'), title=document.createElement('summary');
          title.textContent='Laulu · '+names.count+'/8 ääntä · Näytä puuttuvat';
          box.append(title);
          objective.append(box);
          for(const {name,index} of names.missing) {
            const chapter=1+Math.floor(index/3),a=Chapters.atlas.get(chapter);
            const e=Chapters.loaded.has(chapter) && Saga.tasks(chapter)[index%3];
            const j=e && Saga.job(e,b,h.lvl);
            const place=j?.target?a.names[j.target.area.split(':')[1]]:a.name;
            button(box,'voice'+index,name+' · '+place+' · '+(j?.text||a.errands[index%3]),true,()=>{
              game.seek=index;close();
            });
          }
        }
      }
      if(game.seek!==undefined) button(group('Seuranta'),'stop','Lopeta seuranta',true,()=>{delete game.seek;last=null;});
      if(game.chapter===9 && game.q || game.chapter>9 && n===9) {
        const story=Chapters.get(9);
        if(game.thread!==undefined) button(group('Seuranta'),'main','Palaa tarinaan',true,()=>{delete game.thread;close();});
        story.paths.forEach((p,i)=>{
          const s=story.next(game,i);
          const box=group(p.name+' · '+(s?p.stake:'Valmis ✓'));
          if(s) button(box,'thread'+i,s.label+' · avain + '+p.iron+' rautaa',true,()=>{
            game.thread=i; delete game.seek; close();
          });
        });
      }
      Saga.tasks(n).forEach(e=>{
        const j=Saga.job(e,b,h.lvl);
        const box=group(j.q===4?'Valmis':j.legacy?e.task:j.doing?j.text:e.giver.name);
        if(!j.q && e.stake) box.append(e.stake);
        const details=document.createElement('details'), summary=document.createElement('summary');
        summary.textContent=(j.round?'↻ ':'')+e.name;
        details.append(summary,j.round?j.verb:j.q===4?e.choices?.[b.verdicts?.[j.i]]?.end||e.end:j.q===3?e.end:e.story);
        box.prepend(details);
        const reward=document.createElement('span');
        reward.textContent='Palkinto · '+(j.round?'Varuste ja rohto':e.reward)+' + '+j.reward+' KP';
        if(!j.round) picture(reward,e.slot);
        box.append(reward);
        const local=j.legacy?n>1 || Land.here(game)==='kyla':Saga.near(game,j.target);
        if(e.choices && j.q===3 && local) {
          details.open=true;
          e.choices.forEach((c,i)=>button(box,j.action+':'+i,c.label,true).className='primary');
          return;
        }
        if(j.target?.answer) {
          box.append('Seiso renkaassa ja paina Vastaa, kun rengas vihertyy.');
          return;
        }
        if(j.target?.glow) {
          box.append(Saga.hasGlow(game)?'Mene kohteen luo ja paina Hohde.':'Opi Hohde Sallilta Neulaniemessä.');
          return;
        }
        const step=j.doing && !j.hunt && e.type!=='tracks';
        const progress='●'.repeat(j.q-1>0?j.q-1:0)+'○'.repeat(Math.max(0,3-j.q));
        const label=j.q===4?'✓ Valmis':j.doing && e.single?j.text:j.doing && !step?progress+'  '+(j.q-1)+'/2':
          !local?j.legacy?'Käy Hiljalassa':'Etsi kartalta':step?j.text:j.q===3?'Lunasta':j.round?j.verb:'Ota tehtävä';
        button(box,j.action,label,local && (!j.q || j.q===3 || step)).className='primary';
      });
      for(const [key,value] of Object.entries(b.verdicts||{})) {
        const chapter=1+Math.floor(key/3);
        if(n!==chapter) group(Chapters.atlas.get(chapter).decisions[key][value].end);
      }
      if(b.finds?.includes('oak')) group(b.finds.includes('song')?'Aava · Sävel palasi. Sait juoman.':'Aava · Etsi riimukivi metsän länsilaidalta.');
      if(b.finds?.includes('verse')) group('Riimu · Ensin katosi äidin ääni.');
    } else if(map) {
      $('rank').textContent='Kartta';
      note=drawAtlas(main,button,game,fire,focus,n=>{focus=n;});
    } else {
      const choices=group(fire?'Nuotion lämpö':'Astu nuotion viereen');
      button(choices,'atlas','Kartta · matkusta nuotiolle',true,()=>{fromFire=true;tab=4;});
    }
    if(pan && map && pane.dataset.region===String(focus)) {
      const current=main.querySelector('.mapPane');
      current.scrollTo(...pan);
    }
    if(map) main.querySelector('.mapPane').dataset.region=focus;
    main.scrollTop=top;
    if(active) Array.from(main.querySelectorAll('button')).find(el=>el.dataset.act===active)?.focus({preventScroll:true});
    panel.querySelector('footer').textContent=WorldLink.waiting?'Tallennetaan…':feedback||note;
  }
  return {moving,present,suspend,get boss(){return boss;},get counts(){return calm>=2;},get busy(){return !lesson.hidden || !treasure.hidden;},
    introduced(){caption=INTRO.length;},get remainingTask(){return remainingTask;},reading:()=>mode==='bag' && tab===1,danger,safeWorld,weaponLabel,refresh,confirm,moved,intro,interrupt,disconnect};
})();
