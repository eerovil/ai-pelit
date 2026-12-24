'use strict';
const Satchel=(()=>{
  let tab=0, last='', life=null;
  const panel=$('journal'), main=panel.querySelector('main');
  function close() {
    panel.hidden=true;
    last='';
    letGo();
    if(mode==='bag') mode='play';
  }
  $('bag').onclick=()=>{
    if(mode!=='play' || game.down) return;
    letGo();
    mode='bag';
    panel.hidden=false;
    refresh();
  };
  $('resume').onclick=close;
  function refresh() {
    const h=game.heroes[0], b=h.path;
    if (!panel.hidden && (game.down || mode!=='bag' || !$('network').hidden)) close();
    $('bag').hidden=mode!=='play' || !!game.down;
    const stats=Saga.left(h,'stats'), skills=Saga.left(h,'skills');
    const label=stats+skills?'Reppu +'+(stats+skills):'Reppu';
    if ($('bag').textContent!==label) {
      $('bag').textContent=label;
      $('bag').classList.toggle('points',!!(stats+skills));
    }
    if(panel.hidden) return;
    const fire=Saga.camp(game,h);
    const key=[tab,game.rev,game.area,fire,WorldLink.waiting,h.hp<h.maxHp].join();
    const hpText=tab===1?'Elämä '+Math.ceil(h.hp)+' / '+h.maxHp:'';
    if(last===key) {
      if(life && life.textContent!==hpText) life.textContent=hpText;
      return;
    }
    last=key;
    life=null;
    $('rank').textContent=Saga.roles[b.role]+' · Taso '+h.lvl;
    function button(parent,act,text,enabled=true) {
      const el=document.createElement('button');
      el.dataset.act=act;
      el.textContent=text;
      const nav=act.startsWith('tab');
      el.disabled=!enabled || (!nav && !!WorldLink.waiting);
      el.onclick=()=>{
        if(nav) tab=Number(act.at(-1));
        else WorldLink.choose(act);
        refresh();
      };
      parent.append(el);
      return el;
    }
    const nav=panel.querySelector('nav');
    nav.replaceChildren();
    ['Taidot','Reppu','Tehtävät','Nuotio'].forEach((name,i)=>{
      if(i===tab) button(nav,'tab'+i,name).className='selected';
      else button(nav,'tab'+i,name);
    });
    main.replaceChildren();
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
      const attributes=group('Ominaisuudet · '+stats+' pistettä');
      ['Voima · +2 asevahinkoa','Kunto · +12 elämää','Mieli · +5 tulen sanaan'].forEach((text,i)=>
        button(attributes,'stat'+i,text+'  ('+b.stats[i]+')',stats>0));
      if(!b.role) {
        const roles=group(h.lvl<2?'Valitse polkusi tasolla 2':'Valitse polkusi');
        ['Taistelija · miekka','Jousiampuja · nuolet','Tietäjä · räjähtävät riimut'].forEach((text,i)=>
          button(roles,'role'+(i+1),text,h.lvl>=2));
      } else {
        const tree=group('Taidot · '+skills+' pistettä');
        Saga.trees[b.role].forEach((name,i)=>button(tree,'skill'+i,
          (i?'↳ ':'')+name+' '+b.skills[i]+' · '+Saga.effects[b.role][i],skills>0 && (!i || b.skills[0])));
      }
      note='Voit vaihtaa polkua ja jakaa pisteet uudelleen nuotiolla.';
    } else if(tab===1) {
      const gear=group('Varusteet · paras löytö säilyy');
      const names=[b.quests[0]===4?'Kuuterä':'Metsän ase',b.quests[1]===4?'Huurreviitta':'Sudenviitta'];
      if(game.chapter>1) for(const e of Saga.tasks(2)) if(b.quests[e.index]===4) names[e.slot]=e.reward;
      b.items.forEach((v,i)=>{
        const worn=i?b.coat:b.weapon;
        button(gear,'wear'+i,v?(worn===v?'Riisu ':i?'Pue ':'Ota käyttöön ')+names[i]+(i?' · +'+5*v+' elämää':' · +'+v+' vahinkoa'):(i?'Ei viittaa':'Ei lisäasetta'),!!v);
      });
      const health=group(hpText);
      life=health.firstChild;
      button(health,'drink','Juo rohto · +40 % ('+b.potions+')',b.potions && h.hp<h.maxHp);
    } else if(tab===2) {
      const n=AREAS[game.area].chapter||1;
      Saga.tasks(n).forEach(e=>{
        const i=e.index;
        const q=b.quests[i], ready=q===3;
        const box=group(e.name+' — '+(q===4?e.end:e.story));
        button(box,'quest'+i,q===4?'Valmis · '+e.reward:ready?'Lunasta · '+e.reward:q?e.task+' · '+(q-1)+'/2':'Ota tehtävä · '+e.reward,
          (n>1 || game.area==='kyla') && (!q || ready));
      });
      note=n>1?'Ota ja lunasta tehtävät järvellä.':'Ota ja lunasta tehtävät Hiljalassa. Etsi saalis Kuusimetsästä.';
    } else {
      const choices=group(fire?'Nuotion lämpö':'Astu nuotion viereen');
      button(choices,'reset','Palauta pisteet ja unohda luokka',fire && (b.role || b.stats.some(Boolean)));
      const routes=group('Matkusta tutulle nuotiolle');
      [...Saga.fires(1),...(game.chapter>1?Saga.fires(game.chapter):[])].filter(id=>Saga.visit(b,id)).forEach((id,i)=>{
        const [area,,z]=id.split('/');
        button(i<3?routes:choices,'travel:'+id,AREAS[area].name+' · '+(+z<AREAS[area].map.length/2?'pohjoinen':'etelä'),fire && fire!==id);
      });
    }
    panel.querySelector('footer').textContent=WorldLink.waiting?'Tallennetaan…':note;
  }
  return {refresh};
})();
