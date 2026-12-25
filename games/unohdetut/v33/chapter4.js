'use strict';
// The boat crosses the black stream beside the memory on the west bank.
// A rescued voice belongs to a hero, even when two heroes stand side by side.
Chapters.add(4,()=>{
  const areas={
    laituri:{name:'Mustalaituri',theme:'tuonela',map:[
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~~~~~~.,,.~~~~~~~~~~',
      '~~~~~~.....,,.....~~~~~~',
      '~~~~....o..,,...o..~~~~~',
      '~~~.....,,,,,,,,....~~~~',
      '~~~...,,...,,...,,...~~~',
      '~~~~..,...F,,....,...~~~',
      '~~~~..,,...,,...,,..~~~~',
      '~~~~~..,,,,,,,,,,..~~~~~',
      '~~~~~~~....,,....~~~~~~~',
      '~~~~~~~~~~.,,.~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~'
    ]},
    ruoko:{name:'Ruokosaaret',theme:'tuonela',requires:2,map:[
      '~~~~~~~~~~.,,.~~~~~~~~~~',
      '~~~~~~....,,,,....~~~~~~',
      '~~~~...,,,....,,,....~~~',
      '~~~..,W..~~~~~~..,,...~~',
      '~~.h,,..~~~~~~~~..,v..~~',
      '~~..,..~~~~~~~~~~.,..~~~',
      '~~..,.===========.,..~~~',
      '~~~.==~~~~~~~~~~~.==.~~~',
      '~~~.==~~~~~~~~~~~.==.~~~',
      '~~..,,.~~~~~~~~~..,,..~~',
      '~....,..=======..v.,...~',
      '~..o.,..~~~~~~~....,.o.~',
      '~~...,,..~~~~~~...,,..~~',
      '~~~...,,,......,,,..~~~~',
      '~~~~....,,,,,,,,...~~~~~',
      '~~~~~~~....,,....~~~~~~~',
      '~~~~~~~~~~.==.~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~'
    ]},
    suvanto:{name:'Joutsenen suvanto',theme:'tuonela',requires:2,map:[
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~~~~~~....~~~~~~~~~~',
      '.,,,,,,,,,.,,..~~~~~~~~~',
      '=~~~~~~~~~.,,.~~~~~~~~~~',
      '=~~~~~~~~~~==~~~~~~~~~~~',
      '=~~~~~~~~~~==~~~~~~~~~~~',
      '=~~~~~~~~~~==~~~~~~~~~~~',
      '=~~~~~~~~~.,,.~~~~~~~~~~',
      '=~~~~~.....,,....~~~~~~~',
      '=~~~................~~~~',
      '=~~..................~~~',
      '=~....................~~',
      '=~.........D..........~~',
      '=~....................~~',
      '=~~..................~~~',
      '=~~~................~~~~',
      '=~~~~~.....,,.....~~~~~~',
      '=~~~~~~~~..,,..~~~~~~~~~',
      '=~~~~~~~~~.==.~~~~~~~~~~',
      '=~~~~~~~~~.==.~~~~~~~~~~',
      '=~~~~~~....,,...~~~~~~~~',
      '.,,,,,,,,F.,,....~~~~~~~',
      '~~~~~~~....,,...~~~~~~~~',
      '~~~~~~~~~~.,,.~~~~~~~~~~'
    ]}
  };
  const enemies={
    suohukka:{...KIND.susi,ai:'susi',name:'Suohukka',coat:true,call:['snarl',.82]},
    kellohukka:{...KIND.susi,ai:'susi',name:'Kellokaulainen suohukka',coat:true,call:['rattle',.93]},
    virvatuli:{...KIND.halla,ai:'halla',name:'Virvatuli',call:['staff',.74]},
    velka:{...KIND.hirvi,hp:355,dmg:11,name:'Velan varjo',see:13,call:['roar',.65],
      hint:'Väistä vanaa. Sano Vastaa, kun aalto osuu jalkoihin.'}
  };
  const errands=[
    {type:'find',rescue:'aini',giver:{name:'Pillintekijä',area:'4:laituri',x:6.5,z:7.5},
      targets:[{area:'4:ruoko',x:3.5,z:12.5,label:'Etsi taittunut ruoko'},
        {area:'4:ruoko',x:2.5,z:10.5,label:'Lausu Vastaa renkaan kohdalla',answer:true}],
      enemy:'suohukka',slot:0,kind:2,name:'Ruokopilli',story:'Kuka soitti täällä? Pilli soi vieläkin länsirannalla.',
      task:'Vastaa ruokopillille',end:'Aini nousee kaislikosta. ”Minä soitin.”',reward:'Kaislajousi'},
    {type:'find',rescue:'eeli',giver:{name:'Veneenveistäjä',area:'4:ruoko',x:19.5,z:13.5},
      targets:[{area:'4:ruoko',x:21.5,z:12.5,label:'Tutki hylkyä'},
        {area:'4:ruoko',x:22.5,z:10.5,label:'Valaise tuhto Hohteella',glow:true}],
      enemy:'virvatuli',slot:0,kind:3,name:'Väärä varjo',story:'Kenen varjo jäi veneeseen? Näytä tyhjälle tuhdolle Hohdetta.',
      task:'Valaise tuhto',end:'Eeli tarttuu airoon. ”Minä soudin.”',reward:'Varjosauva'},
    {type:'hunt',single:true,rescue:'kerttu',giver:{name:'Paimen',area:'4:suvanto',x:13.5,z:21.5},
      targets:[{area:'4:ruoko',x:6.5,z:3.5,label:'Kellokaulainen suohukka'}],
      enemy:'kellohukka',slot:0,kind:1,name:'Koiran kello',story:'Miksi kello juoksee yksin? Suohukka vei sen länteen.',
      task:'Kukista kellokaulainen suohukka',end:'Kerttu viheltää. Koira juoksee syliin.',reward:'Virranterä'}
  ];
  const spots=[
    {id:'tytti',area:'4:laituri',x:14.5,z:7.5,label:'Puhu'},
    {id:'lautta',area:'4:suvanto',x:11.5,z:2.5,label:'Vastaa',at:q=>q>=3}
  ];
  const teaching=[
    ['','Musta vesi virtaa ylämäkeen. Veneen pohjalla on kaksi pientä jalanjälkeä.'],
    ['tytti','Viimeksi pyysit yhtä elämää. Et kysynyt, kuka maksaa.'],
    ['sina','Paljonko olen velkaa?'],
    ['tytti','Yhden nimen joka yö. Kunnes kukaan ei muista kysyä.'],
    ['sina','Entä jos joku vastaa?'],
    ['tytti','Kahdeksan ääntä voi laulaa yhdessä. Tehtävistä näet, ketkä puuttuvat ja mistä etsiä.'],
    ['tytti','Saat valita lautalla ilman lauluakin. Voit palata myöhemmin.'],
    ['tytti','Kokeile. Valitse Taidoista VASTAA. Seiso valkealla jäljellä.'],
    ['','Sano VASTAA, kun rengas vihertyy.']
  ];
  const ferry=[
    ['','Joutsen avaa nokkansa. Sieltä kuuluu Lyylin ääni.'],
    ['lyyli','Ethän enää lupaa mitään minun puolestani?'],
    ['tytti','Silloin annoit muistosi. Tänään saat valita itse. Kenet tulit hakemaan?']
  ];
  const voices=[
    ['Aatos',6,'Minä'],['Helmi',7,'muistan'],['Otso',8,'sinut.'],
    ['Ilpo',null,'Lyyli,'],['Onni',3,'saat'],
    ['Aini',9,'laulaa'],['Eeli',10,'taas'],['Kerttu',11,'itse.']
  ];
  const endings=[
    {label:'Päästä Lyyli menemään',lines:[
      'Avaat kätesi. Lyyli vetää punaisen langan irti kintaasta.',
      '”Tällä minä löydän perille.” Joutsen kantaa hänet virran taa.',
      'Hiljalan tyhjät ikkunat syttyvät yksi kerrallaan. Onnin pöydällä höyryää kaksi kuppia.',
      'Viet kotiin yhden kintaan. Tällä kertaa muistat, kenelle parsit sen.'
    ]},
    {label:'Pidä Lyyli luonasi',lines:[
      'Lyyli ottaa sinua kädestä. Kaksi paria jälkiä johtaa kotiin.',
      'Paja on kylmä. Rantatuvan ovi on jäätynyt kiinni.',
      '”Kenen talo tuo oli?” Lyyli kysyy. Vain sinä muistat enää.',
      '”Onnin. Hän kattoi aina kaksi kuppia, vaikka ei odottanut vieraita.”'
    ]},
    {label:'Laulakaa yhdessä',lines:[
      'Onni ojentaa sinulle toisen kupin. Sen pinnassa värähtää ensimmäinen sana.',
      ...voices.map(([name,,word])=>name+': '+word),
      'Lyyli laulaa omalla äänellään. ”Nyt minä valitsen. Mennään kotiin.”',
      'Aamulla Ilpo takoo pajassa. Joku koputtaa. Tällä kertaa oven takana ovat kaikki.'
    ]}
  ];
  // Quest state 4 survives repeats. Later story progress implies the forge
  // has been restored. Never treat a sparse or truncated row as a rescue.
  function choir(g) {
    if(g.chapter<4 || !Number.isInteger(g.chapter)) return null;
    const quests=g.heroes[0].path?.quests;
    if(!Array.isArray(quests)) return null;
    const missing=[];
    for(const [name,index] of voices) {
      if(index===null) continue;
      const state=quests[index];
      if(!Number.isInteger(state) || state<0 || state>4) return null;
      if(state!==4) missing.push({name,index});
    }
    return {count:voices.length-missing.length,missing};
  }
  function validEnding(g,local=false) {
    if(!Number.isInteger(g.first) || !Number.isInteger(g.seen)) return false;
    if(g.chapter<4 || g.chapter===4 && g.q<4) return g.first===0 && g.seen===0;
    return g.first>=1 && g.first<=3 && g.seen>0 && g.seen<=7 &&
      !!(g.seen & (1<<(g.first-1))) && (local || !(g.seen&4) || choir(g)?.count===voices.length);
  }
  // Apply this patch only to the current private row, after validating
  // the ferry interaction. An empty patch means a read-only replay.
  function selection(g,choice) {
    if(!validEnding(g) || g.chapter<4 || g.chapter===4 && g.q<3 ||
       !Number.isInteger(choice) || choice<1 || choice>endings.length ||
       choice===3 && choir(g)?.count!==voices.length) return null;
    const bit=1<<(choice-1);
    if(g.seen&bit) return {};
    return g.first?{seen:g.seen|bit}:{first:choice,seen:bit,q:4};
  }
  // Circle the same pool, never pursue someone to the ferry. A rush ends
  // with the shadow catching on the bank, giving a solo opening without magic.
  const court=o=>o.x>=mid(42)-CELL/2 && o.x<mid(61)+CELL/2 &&
    o.z>=mid(-154)-CELL/2 && o.z<mid(-146)+CELL/2;
  function shadow(g,f,h,d,ux,uz,dt,k) {
    if(f.st==='chase') {
      if(f.t>1e-9) return;
      if(!f.half && f.hp<k.hp/2) {
        f.half=true;
        g.fx.push(['rage',f.x,f.z]);
      }
      f.move=f.move==='wake'?'wave':'wake';
      if(f.move==='wake') {
        // Alternate the side of the projected line, without changing aim
        // once the warning is visible.
        const side=f.half?(++f.n%2?1:-1):0;
        const angle=Math.atan2(ux,uz)+side*.18;
        wind(f,1.1,Math.sin(angle),Math.cos(angle));
      } else wind(f,1.25,ux,uz);
      return;
    }
    if(f.st==='wind') {
      if(f.t>1e-9) return;
      if(f.move==='wave') {
        g.waves.push({source:f,x:f.x,z:f.z,start:g.t,speed:9,radius:14,hit:new Set(),damage:k.dmg});
        g.fx.push(['slam',f.x,f.z,14]);
        f.st='rest'; f.t=f.half?1.65:2.1;
      } else {
        f.st='act'; f.t=.95;
        g.fx.push(['charge',f.x,f.z]);
      }
      return;
    }
    const distance=14*Math.min(dt,Math.max(0,f.t+dt));
    const x=f.x,z=f.z;
    const dest={x:x+distance*f.dx,z:z+distance*f.dz};
    if(court(dest) && fits(g,dest.x,dest.z,k.r)) Object.assign(f,dest);
    else f.t=0;
    for(const o of g.heroes) {
      if(!court(o) || !Land.permits(g.personal?.(o.id),f)) continue;
      const along=clamp((o.x-x)*f.dx+(o.z-z)*f.dz,0,Math.hypot(f.x-x,f.z-z));
      if(Math.hypot(o.x-x-along*f.dx,o.z-z-along*f.dz)<k.r+HERO.r)
        hurtHero(g,o,k.dmg,f.dx,f.dz,f);
    }
    if(f.t<=1e-9) {
      f.st='stun'; f.t=1.35;
      g.fx.push(['crash',f.x,f.z]);
    }
  }
  // Each reed holds a different fragment. Answer any of the white footprints,
  // then carry that echo along its own trail before starting another.
  function verse(first,name,line,...trails) {
    return {land:'ruoko',first,name,line,trails,cells:trails.map(t=>t[1])};
  }
  const verses=[
    verse('a','Pohjavuoto','Kuulet oman äänesi veneen alta. ”Ota minut sen sijaan.”',
      ['hr',[8,14],[4,12],[7,15]],
      ['rh',[12,13],[15,15],[19,12]],
      ['hr',[18,14],[14,13],[10,15]]),
    verse('a','Kintaan lanka','Lanka kiristyy ranteesi ympärille. Toinen pää on lapsen kädessä.',
      ['trh',[5,14],[3,12],[5,9],[7,11]],
      ['htr',[11,15],[15,13],[18,10],[20,12]],
      ['rth',[17,13],[13,15],[9,14],[6,12]]),
    verse('h','Hiljaiset airot','Kaksi airoa, kolme loiskahdusta. Joku ui veneen alla.',
      ['rtr',[4,10],[7,12],[10,10],[13,10]],
      ['hth',[18,11],[21,10],[18,8],[15,10]],
      ['trh',[12,10],[16,10],[19,12],[17,9]]),
    verse('a','Pinnan alla','Lyylin ääni: ”Päästä irti. Osaan jo uida.”',
      ['thr',[6,10],[4,8],[3,5],[6,4]],
      ['rht',[17,10],[19,8],[18,5],[16,3]],
      ['htr',[11,10],[8,10],[5,9],[4,6]]),
    verse('r','Koiran jäljet','Koira ravistaa vettä turkistaan. Pisarat jäävät ilmaan kuin nuotit.',
      ['rt',[4,7],[6,5],[9,6]],
      ['hr',[13,6],[17,6],[19,4]],
      ['tr',[18,7],[15,6],[11,6]]),
    verse('a','Viimeinen säe','”Minä vastaan itse.” Lyyli vetää langan varjon läpi. Tie on auki.',
      ['rht',[6,3],[9,1],[13,2],[16,2]],
      ['thr',[19,3],[16,1],[12,2],[9,1]],
      ['hrt',[8,2],[11,1],[14,2],[11,0]])
  ];
  for(const s of verses) s.paths=s.trails.map(([pattern,...cells],i)=>
    cells.map(([x,z],j)=>({x:mid(40+x),z:mid(-138+z),action:j?pattern[j-1]:s.first,i,j})));
  // The tens digit selects the trail, the units digit its next footprint.
  const active=(s,h)=>h.cut && s.paths[Math.floor(h.cut/10)][h.cut%10];
  const craft={
    next(s,h,done) {
      const o=active(s,h);
      return o?[o]:s.paths.flatMap(([p],i)=>done & 1<<i?[]:[p]);
    },
    caption(s,h) {
      const o=active(s,h);
      const action=o?.action||s.first;
      const task={t:'Kulje jäljen yli',r:'Väistä jäljellä',h:'Lyö solmu auki',
        a:h.path.special!==-3?'Taidot → Vastaa':'Vastaa jäljellä'}[action];
      const count=o?o.j+'/'+(s.paths[o.i].length-1):'×'+craft.next(s,h,h.bundle).length;
      return s.name+' · '+task+' · '+count;
    },
    act(s,p,contact) {
      const h=p.h,o=active(s,h);
      if(!o) {
        const choices=craft.next(s,h,h.bundle);
        const start=s.first==='a'?choices.find(point=>point===p.echo):
          (s.first==='r'?p.bound:p.reaped) && choices.find(contact);
        if(start) {
          h.cut=start.i*10+1;
          if(h.path.quests[9]===4 && s.paths[start.i][1].action==='t') {
            h.cut++;
            p.g.fx.push(['hint','Aini näyttää oikotien.']);
          }
        }
        return;
      }
      if(!contact(o) || o.action==='r' && !p.bound || o.action==='h' && !p.reaped) return;
      if(o.j+1===s.paths[o.i].length) return o.i;
      h.cut++;
    },
    clear(h) {
      if(h.cut && h.bundle & 1<<Math.floor(h.cut/10)) delete h.cut;
    }
  };
  const route=Chapters.journey(4,verses,spots,craft);
  const footprint={x:mid(51),z:mid(-118)};
  return {...route,areas,spots,errands,enemies,letters:{h:'suohukka',W:'kellohukka',v:'virvatuli',D:'velka'},
    accents:{laituri:['surf',.12,.73],ruoko:['birds',.08,.64],suvanto:['kupla',.10,.52]},
    canFace:g=>g.chapter!==4 || g.q>=2 && !g.field,
    last:4,boss:'velka',bossStep:2,choir,validEnding,selection,court,shadow,footprint,voices,endings,
    goals:['Puhu Tuonen tyttärelle','Vastaa Mustalaiturin kutsuun',
      'Velan varjo · suositus taso '+Saga.growth(4).level,'Palaa Tuonen tyttären luo','Kulje pohjoiseen Akanrantaan'],
    talk:(id,g)=>id==='lautta'?ferry:g.chapter===4 && !g.q?teaching:teaching.slice(-2),
    heard(g,id) {
      if(g.chapter===4 && !g.q && id==='tytti') g.q=1;
    },
    target(g) {
      if(!g.q) return {x:mid(54),z:mid(-113)};
      if(g.q===1) return footprint;
      if(route.scene(g)) return route.aim(g);
      if(g.q===2) return g.foes.find(f=>f.kind==='velka')||{x:mid(51),z:mid(-150)};
      if(g.q===3) return {x:mid(51),z:mid(-160)};
      return Land.entry(5);
    }
  };
});
