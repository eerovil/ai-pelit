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
      hp:1050,dmg:32,call:['blade',.66],hint:'Poistu kehästä ennen iskua!'}
  };
  const errands=[
    {type:'judge',giver:{name:'Vaaka',area:'7:tori',x:11.5,z:9.5},
      targets:[{area:'7:tori',x:5.5,z:4.5,label:'Aili: Solkeni neula on kultaa.'},
        {area:'7:tori',x:18.5,z:4.5,label:'Otso: Korjasin neulan naulalla.'}],
      slot:2,name:'Kaksi omistajaa',story:'Kaksi vaatii samaa solkea. Magneetti tarttuu vain neulaan. Kuule molempia.',
      end:'Magneetti veti neulaa. Aili sanoi sitä kullaksi, Otso naulaksi. Kummalle annat soljen?',
      choices:Chapters.atlas.get(7).decisions[18],reward:'Vaakariipus'},
    {type:'hunt',single:true,giver:{name:'Tyyne',area:'7:tori',x:9.5,z:14.5},
      targets:[{area:'7:tori',x:5.5,z:11.5,label:'Kellokita'}],enemy:'kilina',
      slot:1,name:'Yövartija',story:'Joka kilahduksesta herään laskemaan lusikat.',
      task:'Hiljennä Kellokita',end:'Nukuin aamuun. Lusikoita oli yksi enemmän.',reward:'Vartijan viitta'},
    {type:'deliver',giver:{name:'Meri',area:'7:portti',x:13.5,z:7.5},
      targets:[{area:'7:tori',x:13.5,z:6.5,label:'Koputa kolmesti'}],
      slot:0,kind:3,name:'Kolmas lyönti',story:'Sisareni avaa vain tutulle. Koputa kolme kertaa.',
      task:'Koputa ovelle',end:'Kolme koputusta vastasi! Hän on elossa.',reward:'Kaikusauva'}
  ];
  const spots=[
    {id:'hammas',area:'7:portti',x:6.5,z:7.5,label:'Tutki'},
    {id:'muotti',area:'7:tori',x:11.5,z:4.5,label:'Kuuntele'},
    {id:'kansi',area:'7:tori',x:10.5,z:3.5,label:'Muista',at:q=>q>=3}
  ];
  const gate=[
    ['','Kuusten keskellä hohtaa kaupunki. Portin saranassa on ihmisen hammas.'],
    ['meri','Aunen kultahammas! Ja tuossa on minun sormukseni. Tunnen tuon loven.'],
    ['','Luukku raottuu. ”Kaikilla on kultaa. Kenenkään sanaan ei voi luottaa.”'],
    ['ilpo','Torilta kuuluu vasaran ääni. Tuo tahti on minun.']
  ];
  const mould=[
    ['','Kultaisella torilla jokainen ovi on salvattu. Muotissa sykkii kultainen sydän.'],
    ['ilpo','Taoin kerran itselleni morsiamen. Kulta jäi kylmäksi. Jätin hänet tähän.'],
    ['','Kultaneito: Nyt minä hallitsen. Vielä yksi siru, seppä. Anna minulle lämpösi.'],
    ['meri','Ilpo, solkesi sulaa! Mylly jauhaa meidän kultaamme!'],
    ['ilpo','Jos saan hänet lämpimäksi, ottakoon loputkin.'],
    ['meri','Kehä jalkojesi alla! Astu ulos ennen iskua. Voit lyödä koko ajan.']
  ];
  const end=[
    'Vasara pysähtyy. Meri pujottaa sormuksen sormeensa. Jossain Aune puraisee leipää.',
    'Ilpo painaa kolmannen sirun paikalleen ennen kuin ehdit tarttua hänen käteensä.',
    'Kultaneito: Nyt tunnen lämpöä.',
    'Meri koskettaa Ilpon rannetta. Se on kylmä. Seppä vetää kätensä pois.',
    'Kultaneito: Pohjolassa, Kivimäen alla, Louhi pitää kirjokantta. Hän tietää, kuka rikkoi Sammon.',
    'Ilpon jalanjäljet jatkuvat kuusten väliin. Lumi ei sula niissä.'
  ];
  return {areas,enemies,errands,spots,end,last:3,boss:'neito',letters:{D:'vahti',H:'kilina',U:'kupari',B:'neito'},
    accents:{portti:['birds',.1,.9],tori:['rattle',.07,.75],paja:['blade',.07,.65]},
    goals:['Tutki portin saranaa','Kuuntele torin muottia','Kultaneito · taso '+Saga.growth(7).level+' · pois kehästä!','Seuraa Ilpon jälkiä ahjon läpi'],
    talk:(id,g)=>id==='hammas'?gate:id==='kansi'?end.map(line=>['',line]):
      g.chapter===7 && !g.q?[['meri','Katso ensin portin saranaa.']]:mould,
    heard(g,id) {
      if(g.chapter===7 && g.q<2 && spots[g.q].id===id) g.q++;
    },
    target(g) {
      if(g.q===3) return Land.entry(8);
      if(g.q===2) return g.foes.find(f=>f.kind==='neito')||{x:mid(51),z:mid(-307)};
      const s=spots[g.q===3?2:g.q];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
