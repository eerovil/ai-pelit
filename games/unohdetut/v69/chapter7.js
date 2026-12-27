'use strict';
Chapters.add(7,()=>{
  const areas={
    portti:{name:'Vaskiveräjä',theme:'gold',map:[
      '##########.,,.##########',
      '#######....,,....#######',
      '#####......,,......#####',
      '####...##..,,..##...####',
      '###........,,........###',
      '###........,,.F......###',
      '###..b.....,,....b...###',
      '###...,,,,,,,.....D..###',
      '###........,,........###',
      '####..##...,,...##..####',
      '#####......,,......#####',
      '#######....,,....#######',
      '#########..,,..#########',
      '##########.,,.##########',
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~'
    ]},
    tori:{name:'Kultakaupunki',theme:'gold',map:[
      '##########.,,.##########',
      '####.......,,.......####',
      '###..b...b.,,.bb..b..###',
      '##......F..,,.........##',
      '##...,,,,,,,,,,,,,,...##',
      '##...,.b.b.,,.bb..,...##',
      '##...,.....,,.....,...##',
      '##...,.b.b.,,.bb..,...##',
      '##...,.....,,.....,...##',
      '##...,,,,,,,,,,,,,,...##',
      '##...,.....,,.....,...##',
      '##...H..bb.,,.bb..,...##',
      '##.........,,......U..##',
      '##..b....b.,,.b....b..##',
      '###........,,........###',
      '####...b...,,...b..#####',
      '######...b.,,.b...######',
      '########...,,...########',
      '##########.,,.##########',
      '##########.,,.##########'
    ]},
    paja:{name:'Neidon ahjo',theme:'gold',requires:2,map:[
      '##########.,,.##########',
      '######............######',
      '####................####',
      '###..................###',
      '###..................###',
      '###........B.........###',
      '###..................###',
      '###..................###',
      '####................####',
      '#####..............#####',
      '#######..........#######',
      '#########..,,..#########',
      '##########.,,.##########',
      '##########.,,.##########'
    ]}
  };
  const enemies={
    vahti:{...KIND.susi,ai:'susi',name:'Porttikoira',call:['snarl',.95]},
    kupari:{...KIND.halla,ai:'halla',name:'Vääräraha',call:['rattle',.8]},
    kilina:{...KIND.susi,ai:'susi',name:'Kellokita',hp:120,call:['rattle',1.25]},
    neito:{...KIND.hirvi,ai:'stamp',name:'Kultaneito',exposed:true,radius:2.4,see:30,
      hp:1050,dmg:8,call:['blade',.66],hint:'Poistu kehästä ennen iskua!'}
  };
  const errands=[
    {stake:'Etsi omistaja',type:'judge',giver:{name:'Vaaka',area:'7:tori',x:11.5,z:9.5},
      targets:[{area:'7:tori',x:5.5,z:4.5,label:'Aili: Solkeni neula on kultaa.'},
        {area:'7:tori',x:18.5,z:4.5,label:'Otso: Korjasin neulan naulalla.'}],
      slot:2,name:'Kaksi omistajaa',story:'Kaksi vaatii samaa solkea. Magneetti tarttuu vain neulaan. Kuule molempia.',
      end:'Magneetti veti neulaa. Aili sanoi sitä kullaksi, Otso naulaksi. Kummalle annat soljen?',
      choices:Chapters.atlas.get(7).decisions[18],reward:'Vaakariipus'},
    {stake:'Anna yörauha',type:'hunt',single:true,giver:{name:'Tyyne',area:'7:tori',x:9.5,z:14.5},
      targets:[{area:'7:tori',x:5.5,z:11.5,label:'Kellokita'}],enemy:'kilina',
      slot:1,name:'Yövartija',story:'Joka kilahduksesta herään laskemaan lusikat.',
      task:'Hiljennä Kellokita',end:'Nukuin aamuun. Lusikoita oli yksi enemmän.',reward:'Vartijan viitta'},
    {stake:'Etsi sisar',type:'deliver',giver:{name:'Meri',area:'7:portti',x:13.5,z:7.5},
      targets:[{area:'7:tori',x:13.5,z:6.5,label:'Koputa kolmesti'}],
      slot:0,kind:3,name:'Kolmas lyönti',story:'Sisareni avaa vain tutulle. Koputa kolme kertaa.',
      task:'Koputa ovelle',end:'Kolme koputusta vastasi! Hän on elossa.',reward:'Kaikusauva'}
  ];
  const spots=[
    {id:'hammas',area:'7:portti',x:6.5,z:7.5,label:'Tutki'},
    {id:'muotti',area:'7:tori',x:11.5,z:4.5,label:'Kuuntele'},
    {id:'kansi',area:'7:tori',x:10.5,z:3.5,label:'Muista',at:q=>q>=3}
  ];
  // Each pair holds the two halves of a seal. Either neighbour can go first.
  // water remembers the other door, cut the current knock, bundle the open doors.
  const row=(land,name,line,cells,lock='knock')=>({land,name,line,cells,lock});
  const proof=h=>h.path.quests[20]>=3;
  const doors={
    next(s,h,done) {
      if(h.cut) return [s.points[h.cut-1]];
      if(h.water) return [s.points[h.water-1]];
      return s.points.filter((_,i)=>!(done & 1<<i));
    },
    caption(s,h) {
      const job=proof(h)?(s.lock==='bar'?'Tuttu · väistä':'Tuttu · lyö'):h.cut?s.lock==='bar'?'Salpa irti · lyö':s.lock==='chain'?'Riko ketju · väistä':'Peräänny ovesta':
        s.lock==='bar'?'Salvan ali · väistä':h.water?'Pariovi · lyö':'Valitse ovi · lyö';
      return s.name+' · '+job;
    },
    act(s,p,contact) {
      const {h}=p;
      if(h.cut) {
        const i=h.cut-1,door=s.points[i];
        if(s.lock==='knock' && Math.hypot(h.x-door.x,h.z-door.z)>=4 ||
            s.lock!=='knock' && contact(door) && (s.lock==='bar'?p.reaped:p.bound)) return i;
        if(Math.hypot(h.x-door.x,h.z-door.z)<5) return;
        delete h.cut;
      }
      const door=this.next(s,h,h.bundle||0).find(contact);
      if(!door || !(s.lock==='bar'?p.bound:p.reaped)) return;
      const i=s.points.indexOf(door);
      if(h.water || proof(h)) return i;
      h.cut=i+1;
    },
    clear(h) {
      delete h.cut;
      delete h.water;
      // A friend's matching seal can finish either half.
      for(let i=0;i<4;i++) if(h.bundle & 1<<i && !(h.bundle & 1<<(i^1))) {
        h.water=(i^1)+1;
        break;
      }
    }
  };
  const route=Chapters.journey(7,[
    row('portti','Vartijat','”Näytä toinen puoli.” Sinetin puolikkaat sopivat yhteen.',
      [[4,7],[15,10],[9,9],[18,6]]),
    row('portti','Tulliketju','Portinvartija piilottaa murtuneen ketjun suuhunsa.',
      [[6,5],[17,8],[13,7],[5,8]],'chain'),
    row('portti','Pantit','Meri: Täällä maksetaan siitä, että saa pitää omansa.',
      [[18,5],[8,8],[4,6],[13,4]],'bar'),
    row('portti','Kultakirja','Kirjassa on jokaisen nimi. Neidon kohdalla lukee ”esine”.',
      [[16,4],[5,5],[9,2],[18,7]]),
    row('tori','Leipurit','”En avaa. Leipuri vei poikani.” Naapurista kuuluu naurua.',
      [[6,14],[16,12],[12,16],[4,11]]),
    row('tori','Oppipojat','Poika: Teen avaimia. Äiti ei tunne minua kultahampaista.',
      [[18,14],[7,10],[5,12],[17,10]],'bar'),
    row('tori','Kahleet','Kultaneito: Minä pyysin nimeä. Sain avaimet joka oveen.',
      [[3,10],[16,8],[19,12],[10,10]],'chain'),
    row('tori','Peilit','Jokainen peili näyttää saman tytön. Yksi itkee.',
      [[18,9],[5,6],[8,8],[20,6]]),
    row('tori','Nimettömät','Kultaneito: Ilpo takoi korvat. Kukaan ei puhunut minulle.',
      [[4,8],[16,6],[10,6],[19,4]],'bar'),
    row('tori','Sydän','Salvat aukeavat raolleen. Kaikki kuuntelevat samaa sydäntä.',
      [[6,4],[17,3],[20,5],[10,2]],'chain')
  ],spots,doors);
  const gate=[
    ['','Kuusten keskellä hohtaa kaupunki. Portin saranassa on ihmisen hammas.'],
    ['meri','Aunen kultahammas! Ja tuossa on minun sormukseni. Tunnen tuon loven.'],
    ['','Luukku raottuu. ”Kaikilla on kultaa. Kenenkään sanaan ei voi luottaa.”'],
    ['meri','Kaksi naapuria jakaa sinetin. Valitse ovi, koputa aseella ja peräänny. Koputa sitten parille.'],
    ['','”Kun näen sinun poistuvan, uskallan työntää puolikkaan raosta.”'],
    ['ilpo','Torilta kuuluu vasaran ääni. Tuo tahti on minun.']
  ];
  const mould=[
    ['','Kultaisella torilla jokainen ovi on salvattu. Muotissa sykkii kultainen sydän.'],
    ['ilpo','Taoin kerran itselleni morsiamen. Kulta jäi kylmäksi. Jätin hänet tähän.'],
    ['','Kultaneito: Nyt minä hallitsen. Vielä yksi siru, seppä. Anna minulle lämpösi.'],
    ['meri','Ilpo, solkesi sulaa! Mylly jauhaa meidän kultaamme!'],
    ['ilpo','Jos saan hänet lämpimäksi, ottakoon loputkin.'],
    ['meri','Kehä jalkojesi alla! Astu ulos ennen iskua. Houkuttele kehä neidon alle ja lyö iskun jälkeen.']
  ];
  const end=[
    'Vasara pysähtyy. Meri pujottaa sormuksen sormeensa. Jossain Aune puraisee leipää.',
    'Ilpo painaa kolmannen sirun paikalleen ennen kuin ehdit tarttua hänen käteensä.',
    'Kultaneito: Nyt tunnen lämpöä.',
    'Meri koskettaa Ilpon rannetta. Se on kylmä. Seppä vetää kätensä pois.',
    'Kultaneito: Pohjolassa, Kivimäen alla, Louhi pitää kirjokantta. Hän tietää, kuka rikkoi Sammon.',
    'Ilpon jalanjäljet jatkuvat kuusten väliin. Lumi ei sula niissä.'
  ];
  return {...route,areas,enemies,errands,spots,end,last:3,boss:'neito',letters:{D:'vahti',H:'kilina',U:'kupari',B:'neito'},
    accents:{portti:['birds',.1,.9],tori:['rattle',.07,.75],paja:['blade',.07,.65]},
    goals:['Tutki portin saranaa','Kuuntele torin muottia','Kultaneito · taso '+Saga.growth(7).level+' · pois kehästä!','Seuraa Ilpon jälkiä ahjon läpi'],
    talk:(id,g)=>id==='hammas'?gate:id==='kansi'?end.map(line=>['',line]):
      g.chapter===7 && !g.q?[['meri','Katso ensin portin saranaa.']]:mould,
    target(g) {
      if(route.scene(g)) return route.aim(g);
      if(g.q===3) return Land.entry(8);
      if(g.q===2) return g.foes.find(f=>f.kind==='neito')||{x:mid(51),z:mid(-307)};
      const s=spots[g.q];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
