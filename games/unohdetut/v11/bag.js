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
  ];
  function picture(el,slot) {
    el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 56 56">'+art[slot]+'</svg>');
  }
  function close() {
    panel.hidden=true;
    last='';
    letGo();
    if(mode==='bag') { mode='play'; refresh(); }
  }
  let focus;
  for(const [i,id] of ['points','bag','tasks','camp','atlas'].entries()) $(id).onclick=()=>{
    if(mode!=='play' || game.down) return;
    letGo();
    tab=i; focus=Land.chapter(Land.here(game));
    selected=null;
    main.scrollTop=scroll=0;
    mode='bag';
    panel.hidden=false;
    refresh();
  };
  $('quick').onclick=()=>WorldLink.choose('drink');
  $('resume').onclick=close;
  function label(el,str) {
    if(el.textContent!==str) el.textContent=str;
  }
  function refresh() {
    const h=game.heroes[0], b=h.path, fire=Saga.camp(game,h);
    if (!panel.hidden && (game.down || mode!=='bag' || !$('network').hidden || tab===3 && !fire)) close();
    const stats=Saga.left(h,'stats'), skills=Saga.left(h,'skills');
    $('tools').hidden=$('tasks').hidden=mode!=='play' || !!game.down;
    if(!$('tools').hidden) {
      $('camp').hidden=!fire;
      $('points').hidden=false;
      $('quick').hidden=!b.potions || h.hp>=h.maxHp;
      $('quick').disabled=!!WorldLink.waiting;
      label($('quick'),WorldLink.waiting?'Hetki…':'Juo ×'+b.potions);
      label($('points'),b.notice?'Taidot •':stats+skills?'Taidot +'+(stats+skills):'Taidot');
      label($('bag'),b.pending?'Reppu 24/24':b.bag.some(x=>x.new)?'Reppu •':'Reppu');
      label($('tasks'),'◆ '+Chapters.get(game.chapter||1).goals[game.q]+' ›');
    }
    if(panel.hidden) return;
    const rev=game.rev;
    const map=tab===4;
    if(map && last) for(const node of main.querySelectorAll('[data-count]'))
      node.textContent=game.population?mapCount(game.population[node.dataset.count]):'';
    const key=[tab,focus,selected,rev,Land.here(game),fire,WorldLink.waiting,h.hp<h.maxHp,AiPelitOutfits.current()?.id].join();
    const hpText='Elämä '+Math.ceil(h.hp)+' / '+h.maxHp;
    if(last===key) {
      if(life) label(life,hpText);
      return;
    }
    last=key;
    life=null;
    $('rank').textContent=['Taidot','Reppu','Tehtävät','Nuotio'][tab]+' · Taso '+h.lvl;
    function button(parent,act,text,enabled=true,click) {
      const el=document.createElement('button');
      el.dataset.act=act;
      el.textContent=text;
      el.disabled=!enabled || (!!WorldLink.waiting && act!=='back');
      el.onclick=()=>{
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
    main.className=tab===1?'inventory':'';
    function group(title) {
      const el=document.createElement('article');
      const p=document.createElement('p');
      p.textContent=title;
      el.append(p);
      main.append(el);
      return el;
    }
    let note='Maailma jatkaa kulkuaan myös repun ollessa auki.';
    if(tab===0) {
      if(b.notice) button(group('Ase määrää taistelutavan. Pisteesi palautettiin.'),'notice','Selvä');
      const actions=group('Taidot · '+skills+' pistettä'+(h.lvl>100?' · Varalla '+(h.lvl-100):''));
      button(actions,'reset',b.refund?'Palautus taistelun jälkeen':'Palauta pisteet ilmaiseksi',
        !b.refund && (b.stats.some(Boolean)||b.skills.some(Boolean)));
      if(game.fire) button(actions,'fire',(b.special===-1?'✓ ':'')+'🔥 Tulen sana',b.special!==-1);
      const attributes=group('Ominaisuudet · '+stats+' pistettä');
      ['Voima · +2 asevahinkoa','Kunto · +12 elämää','Mieli · +5 tulen sanaan'].forEach((text,i)=>
        button(attributes,'stat'+i,text+' ('+b.stats[i]+')'+(stats?'':' · Ei pisteitä'),stats>0 && !b.refund));
      let branch;
      Saga.tree.forEach(([title,effect,weapon,icon],i)=>{
        if(i%3===0) branch=group(['Miekka','Jousi','Taika','Suoja'][i/3]);
        button(branch,'skill'+i,(i%3?'↳ ':'')+title+' '+b.skills[i]+'/10 · '+effect,
          skills>0 && Saga.learn(b,i));
        if(Saga.unlocked(b,i)) button(branch,'select'+i,
          (b.special===i?'✓ ':'Valitse ')+icon+' '+title+(weapon && weapon!==Saga.kind(b)?' · Vaatii: '+Saga.weapons[weapon]:''),
          b.special!==i);
      });
      note='Avaa seuraava taito yhdellä pisteellä. Voit yhdistellä haaroja.';
    } else if(tab===1) {
      function inspect(i) {
        scroll=main.scrollTop;
        selected=i;
        if(b.bag[i]?.new) WorldLink.choose('seen'+i,rev);
      }
      function tile(parent,i,slot) {
        const x=b.bag[i];
        if(!x) return button(parent,'empty'+slot,slot===0 && game.sword
          ? Saga.weapons[b.basic]+'\n+'+Saga.power(b) : types[slot]+'\nTyhjä',false);
        const el=button(parent,'item'+i,'+'+value(x),true,()=>inspect(i));
        el.className='tile r'+x.rare;
        el.setAttribute('aria-label',name(x)+' '+effect(x));
        if(x.kind>=2) el.prepend(x.kind===2?'🏹':'✧');
        else picture(el,x.slot);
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
          const basics=group('Perusaseet · Käytössä '+Saga.weapons[Saga.kind(b)]+' +'+Saga.power(b));
          for(const k of [1,2,3]) button(basics,'basic'+k,Saga.weapons[k]+' +'+(k===b.gift?b.bonus:0),
            b.worn[0]!==-1 || k!==b.basic);
        }
        const stash=group('Löydöt · '+b.bag.length+' / 24');
        const grid=document.createElement('div');
        grid.className='grid';
        stash.append(grid);
        b.bag.map((_,i)=>i).filter(i=>!b.worn.includes(i))
          .sort((i,j)=>b.bag[j].power-b.bag[i].power || j-i).forEach(i=>tile(grid,i));
        if(!grid.children.length) {
          grid.className='empty';
          grid.textContent='Saat varusteita taisteluista ja tehtävistä.';
        }
        note=game.sword?'Pidä jousta pohjassa vahvaan laukaukseen. Sauva osuu ryhmään.':'Napauta esinettä vertaillaksesi. Maailma ei pysähdy.';
      } else {
        const offer=selected==='offer', potion=selected==='potion';
        const x=offer?b.offer:b.bag[selected];
        const card=group(potion?'Rohto ×'+b.potions:name(x));
        card.className='detail';
        if(potion || !(x.kind>=2)) picture(card,potion?3:x.slot);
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
        button(card,'back','Takaisin reppuun',true,()=>{selected=null;});
      }
    } else if(tab===2) {
      const n=AREAS[Land.here(game)].chapter||1;
      Saga.tasks(n).forEach(e=>{
        const i=e.index;
        const q=b.quests[i], ready=q===3;
        const box=group(e.name+' — '+(q===4?e.end:e.story));
        button(box,'quest'+i,q===4?'Valmis · '+e.reward:ready?'Lunasta · '+e.reward:q?e.task+' · '+(q-1)+'/2':(n===1 && Land.here(game)!=='kyla'?'Käy Hiljalassa':'Ota tehtävä · '+e.reward),
          (n>1 || Land.here(game)==='kyla') && (!q || ready));
      });
      if(b.finds?.includes('oak')) group(b.finds.includes('song')?'Aava · Sävel palasi. Sait juoman.':'Aava · Etsi riimukivi metsän länsilaidalta.');
      if(b.finds?.includes('verse')) group('Riimu · Ensin katosi äidin ääni.');
      note=n>1?'Ota ja lunasta tehtävät järvellä.':'Ota ja lunasta tehtävät Hiljalassa. Etsi saalis Kuusimetsästä.';
    } else if(map) {
      $('rank').textContent='Kartta';
      note=drawAtlas(main,button,game,fire,focus,n=>{focus=n;});
    } else {
      const choices=group(fire?'Nuotion lämpö':'Astu nuotion viereen');
      button(choices,'atlas','Kartta · matkusta nuotiolle',true,()=>{tab=4;});
    }
    panel.querySelector('footer').textContent=WorldLink.waiting?'Tallennetaan…':note;
  }
  return {refresh};
})();
