'use strict';
const Satchel=(()=>{
  let tab, last='', life, selected=null, scroll=0;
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
    '<path fill="#e0b379" d="M20 3h16v13H20z"/><path fill="#b0e8ff" d="M18 10h20v7h-3v6a16 16 0 1 1-14 0v-6h-3z"/><circle fill="#e64b68" cx="28" cy="37" r="13"/><path stroke="white" stroke-width="3" d="M21 37h14m-7-7v14"/>'
    ,'<path stroke="#f4c778" stroke-width="4" fill="none" d="M7 6Q49 8 50 49"/><path stroke="#efffff" stroke-width="2" fill="none" d="M7 6L50 49M7 49L45 11M36 11H45V20"/>',
    '<path stroke="#ffcc72" stroke-width="5" d="M8 49L38 19"/><path fill="#94efff" stroke="#799cee" stroke-width="3" d="M25 14L47 4L43 27L30 26Z"/>'
  ];
  const image=x=>x.kind>=2?x.kind+2:x.slot;
  function picture(el,slot) {
    el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 56 56">'+art[slot]+'</svg>');
  }
  function close() {
    panel.hidden=true;
    last='';
    letGo();
    if(mode==='bag') { mode='play'; refresh(); }
  }
  let focus,fromFire,skill,shown,level,growth='',announce=false,caption=3,time=0,feedback='',until=0,goal,fade;
  function intro() {
    level=undefined; growth=feedback=''; announce=false; caption=time=msgT=0;
  }
  function confirm(next,action,ok) {
    if(next>level) {
      if(!announce) shown=level;
      growth='Taso '+next+' · Elämä +'+(hpAt(next)-hpAt(shown))+' · Vahinko +'+(dmgAt(next)-dmgAt(shown));
      announce=true;
    }
    level=next;
    if(!action) return;
    if(ok && action.startsWith('seen')) return;
    feedback=!ok?'Tilanne muuttui. Yritä uudelleen.':/^(use|basic)/.test(action)?'Varustettu':
      /^(skill|stat)/.test(action)?'Piste jaettu':action.startsWith('quest')?'Tehtävä päivitetty':'Valmis';
    until=performance.now()+2000;
    if(panel.hidden) say(feedback,2);
    else panel.querySelector('footer').animate([{opacity:.3},{opacity:1}],400);
    last='';
  }
  $('gain').onclick=()=>$('points').click();
  for(const [i,id] of ['points','bag','tasks','camp','atlas'].entries()) $(id).onclick=()=>{
    if(mode!=='play' || game.down || !$('network').hidden) return;
    if(!i) announce=false;
    fromFire=false; skill=null;
    letGo();
    tab=i; focus=Land.chapter(Land.here(game));
    selected=null;
    main.scrollTop=scroll=0;
    mode='bag';
    panel.hidden=false;
    refresh();
  };
  $('quick').onclick=()=>{ if(mode==='play' && !$('quick').hidden && $('network').hidden) WorldLink.choose('drink'); };
  $('resume').onclick=()=>{
    if(selected!==null) { selected=null; refresh(); main.scrollTop=scroll; }
    else if(tab===4 && fromFire && Saga.camp(game,game.heroes[0])) { tab=3; refresh(); }
    else close();
  };
  let shownItem;
  const identity=x=>[x.name,x.kind,x.chapter,x.power,x.slot,x.rare].join();
  function danger(h) {
    return h.hp<=0 || h.hurt>0 || h.swing>0 ||
      game.foes.some(f=>f.hp>0 && !['idle','home'].includes(f.st) && Math.hypot(f.x-h.x,f.z-h.z)<KIND[f.kind].see*1.7) ||
      game.shots.some(s=>s.mine || Math.hypot(s.x-h.x,s.z-h.z)<=s.v*s.t+1);
  }
  function label(el,str) {
    if(el.textContent!==str) el.textContent=str;
  }
  function refresh(dt=0) {
    const h=game.heroes[0], b=h.path, fire=Saga.camp(game,h);
    if (!panel.hidden && (game.down || mode!=='bag' || !$('network').hidden || tab===3 && !fire)) close();
    const stats=Saga.left(h,'stats'), skills=Saga.left(h,'skills');
    const playing=mode==='play' && !game.down && $('network').hidden;
    const free=playing && !document.hidden && $('ai-pelit-back')?.ariaExpanded!=='true' && !danger(h);
    const points=b.refund?0:stats+skills, task=Chapters.get(game.chapter||1).goals[game.q];
    $('gain').hidden=!free || !announce || msgT>0;
    $('caption').hidden=!free || announce || msgT>0 || caption>=INTRO.length;
    if(!$('caption').hidden) {
      label($('caption'),INTRO[caption]);
      if((time+=dt)>=4.5) { caption++; time=0; }
    }
    if(!$('gain').hidden) label($('gain'),growth+'\n'+(points?'Jaa '+points+(points===1?' piste':' pistettä'):'Taidot'));
    $('tools').hidden=$('tasks').hidden=!playing;
    if(playing) {
      $('camp').hidden=!fire;
      $('quick').hidden=!b.potions || h.hp>=h.maxHp;
      $('quick').disabled=!!WorldLink.waiting;
      label($('quick'),'Juo ×'+b.potions);
      label($('points').querySelector('b'),String(points || (b.notice?'!':'')));
      label($('bag').querySelector('b'),String(b.bag.filter(x=>x.new).length || (b.pending?'!':'')));
      if(goal!==task || !stick) fade=0;
      goal=task;
      label($('tasks').querySelector('span'),task);
      $('tasks').classList.toggle('slim',(fade+=dt)>.6 || !$('gain').hidden || (fire && !$('quick').hidden));
    }
    if(panel.hidden) return;
    if(performance.now()>until) feedback='';
    const rev=game.rev;
    if((selected==='offer' && !b.offer) || (typeof selected==='number' && (!b.bag[selected] || shownItem!==identity(b.bag[selected])))) selected=null;
    const map=tab===4;
    if(map && last) for(const node of main.querySelectorAll('[data-count]'))
      node.textContent=game.population?mapCount(game.population[node.dataset.count]):'';
    const key=[tab,focus,selected,skill,feedback,goal,game.chapter,game.q,game.generation,h.lvl,rev,Land.here(game),fire,WorldLink.waiting,h.hp<h.maxHp,AiPelitOutfits.current()?.id].join();
    const hpText='Elämä '+Math.ceil(h.hp)+' / '+h.maxHp;
    if(last===key) {
      if(life) label(life,hpText);
      return;
    }
    const top=main.scrollTop, active=document.activeElement?.dataset.act;
    const nested=selected!==null || (map && fromFire && fire);
    $('resume').dataset.act=nested?'back':'close';
    $('resume').ariaLabel=nested?'Takaisin':'Sulje';
    label($('resume'),nested?'‹':'✕');
    last=key;
    life=null;
    $('rank').textContent=['Taidot','Reppu','Tehtävät','Nuotio'][tab]+' · Taso '+h.lvl;
    function button(parent,act,text,enabled=true,click) {
      const el=document.createElement('button');
      el.dataset.act=act;
      el.textContent=text;
      el.disabled=!enabled || (!!WorldLink.waiting && act!=='back');
      el.onclick=()=>{
        if(!el.isConnected || panel.hidden || mode!=='bag' || !$('network').hidden || rev!==game.rev) return;
        if(click) click();
        else {
          WorldLink.choose(act,rev);
          if(act!=='next' && !act.startsWith('best')) selected=null;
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
      if(game.fire) button(attributes,'fire',(b.special===-1?'✓ ':'')+'🔥 Tulen sana',b.special!==-1);
      const tree=group('Taidot · '+skills+(h.lvl>100?' · Varalla '+(h.lvl-100):''));
      const glyphs=['⚔','↔','🌀','◎','➤','➶','✦','🔥','❄','♥','↝','🛡'];
      let branch;
      Saga.tree.forEach(([title,effect,weapon,icon],i)=>{
        if(i%3===0) {
          branch=document.createElement('div');
          branch.className='branch'; tree.append(branch);
        }
        const rank=b.skills[i], locked=i%3 && !b.skills[i-1];
        const node=button(branch,'skill'+i,title,true,()=>{skill=i;});
        node.insertAdjacentHTML('afterbegin','<b>'+(b.special===i?'✓ ':locked?'🔒 ':'')+(icon||glyphs[i])+' '+rank+'</b>');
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
        if(!active?.startsWith('stat')) queueMicrotask(()=>learn.scrollIntoView({block:'nearest'}));
      }
      note=growth || 'Valitse taito nähdäksesi vaikutuksen.';
    } else if(tab===1) {
      function inspect(i) {
        scroll=main.scrollTop;
        selected=i;
        if(b.bag[i]) shownItem=identity(b.bag[i]);
        if(b.bag[i]?.new) WorldLink.choose('seen'+i,rev);
      }
      function tile(parent,i,slot) {
        const x=b.bag[i];
        if(!x) return button(parent,'empty'+slot,slot===0 && game.sword
          ? Saga.weapons[b.basic]+'\n+'+Saga.power(b) : types[slot]+'\nTyhjä',false);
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
        const equipped=group('Käytössä');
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
        const vial=button(equipped,'potion','Rohto ×'+b.potions+'   ·   '+hpText,true,()=>inspect('potion'));
        picture(vial,3);
        if(b.pending) button(equipped,'offer','Reppu täynnä · Katso löytöjä ('+b.pending+') ›',true,()=>inspect('offer')).className='primary';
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
          const i=b.worn[x.slot], worn=b.bag[i] || (x.slot===0 && game.sword?{slot:0,kind:b.basic,power:Saga.power(b)}:null);
          const delta=value(x)-(worn?value(worn):0);
          line(rarity[x.rare]+' · '+effect(x),'r'+x.rare);
          line((delta>0?'↑ +'+delta:delta<0?'↓ −'+(-delta):'Sama teho')+' · '+(worn?name(worn)+' +'+value(worn):'Tyhjä paikka'),delta>0?'up':delta<0?'down':'');
          if(offer) {
            const out=b.bag[Saga.weakest(b)];
            line('Siirtyy odottamaan: '+name(out)+' ('+effect(out)+')');
            button(card,'swap','Vaihda · '+name(out)).className='primary';
            b.upgrades.forEach((power,slot)=>{
              if(power) button(card,'best'+slot,'Näytä parempi: '+types[slot]+' +'+value({slot,power}));
            });
            if(b.pending>1) button(card,'next','Seuraava löytö ('+b.pending+')');
          } else button(card,(selected===i?'off':'use')+selected,selected===i?'Riisu':'Käytä').className='primary';
        }

      }
    } else if(tab===2) {
      const n=AREAS[Land.here(game)].chapter||1;
      group('◆ '+task).className='story';
      Saga.tasks(n).forEach(e=>{
        const i=e.index;
        const q=b.quests[i], ready=q===3;
        const box=group(e.name+' · '+e.task);
        const reward=document.createElement('span');
        reward.textContent='Palkinto · '+e.reward;
        picture(reward,e.slot); box.append(reward);
        const local=n>1 || Land.here(game)==='kyla';
        button(box,'quest'+i,q===4?'✓ Valmis':!local?'Käy Hiljalassa':ready?'Lunasta':q?'●'.repeat(q-1)+'○'.repeat(3-q)+'  '+(q-1)+'/2':'Ota tehtävä',
          local && (!q || ready)).className='primary';
      });
      if(b.finds?.includes('oak')) group(b.finds.includes('song')?'Aava · Sävel palasi. Sait juoman.':'Aava · Etsi riimukivi metsän länsilaidalta.');
      if(b.finds?.includes('verse')) group('Riimu · Ensin katosi äidin ääni.');
    } else if(map) {
      $('rank').textContent='Kartta';
      note=drawAtlas(main,button,game,fire,focus,n=>{focus=n;});
    } else {
      const choices=group(fire?'Nuotion lämpö':'Astu nuotion viereen');
      button(choices,'atlas','Kartta · matkusta nuotiolle',true,()=>{fromFire=true;tab=4;});
    }
    main.scrollTop=top;
    if(active) Array.from(main.querySelectorAll('button')).find(el=>el.dataset.act===active)?.focus({preventScroll:true});
    panel.querySelector('footer').textContent=WorldLink.waiting?'Tallennetaan…':feedback||note;
  }
  return {refresh,confirm,intro};
})();
