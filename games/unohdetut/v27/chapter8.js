'use strict';
Chapters.add(8,()=>{
  const areas={
    sola:{name:'Kaikusola',theme:'lid',map:[
      '##########.,,.##########',
      '#######....,,....#######',
      '#####......,,......#####',
      '####...##..,,..##...####',
      '###........,,........###',
      '###........,,.F......###',
      '###..#.....,,....#...###',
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
    holvi:{name:'Kivimäen alla',theme:'lid',map:[
      '##########.,,.##########',
      '####.......,,.......####',
      '###..#...#.,,.##..#..###',
      '##......F..,,.........##',
      '##...,,,,,,,,,,,,,,...##',
      '##...,.#.#.,,.##..,...##',
      '##...,.....,,.....,...##',
      '##...,.#.#.,,.##..,...##',
      '##...,.....,,.....,...##',
      '##...,,,,,,,,,,,,,,...##',
      '##...,.....,,.....,...##',
      '##......##.,,.##..,...##',
      '##.........,,......U..##',
      '##..#....#.,,.#....#..##',
      '###........,,........###',
      '####...#...,,...#..#####',
      '######...#.,,.#...######',
      '########...,,...########',
      '##########.,,.##########',
      '##########.,,.##########'
    ]},
    sali:{name:'Sammon sali',theme:'lid',requires:2,map:[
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
    varjo8:{...KIND.susi,ai:'susi',name:'Kaikuhukka',call:['snarl',.85]},
    kipina8:{...KIND.halla,ai:'halla',name:'Kylmä kipinä',call:['rattle',.8]},
    ahneus:{...KIND.hirvi,ai:'stamp',sweep:true,name:'Sammon nälkä',exposed:true,see:32,
      hp:1260,dmg:66,call:['blade',.6]}
  };
  const errands=[
    {type:'judge',giver:{name:'Vahti',area:'8:holvi',x:11.5,z:9.5},
      targets:[{area:'8:holvi',x:5.5,z:4.5,label:'Aino: Vahti on valvonut pakkasessa kaksi yötä.'},
        {area:'8:holvi',x:18.5,z:4.5,label:'Otava: Lapsilta kastuivat vaatteet.'}],
      slot:2,name:'Yksi viltti',story:'Yksi kuiva viltti. Kaksi pyytäjää. Kuule kumpaakin.',
      end:'Aino pyytää vilttiä minulle, Otava lapsille. Kummalle annat sen?',
      choices:Chapters.atlas.get(8).decisions[21],reward:'Hallariipus'}
  ];
  const spots=[
    {id:'jalki',area:'8:sola',x:6.5,z:7.5,label:'Tutki'},
    {id:'lovi',area:'8:holvi',x:11.5,z:4.5,label:'Kuuntele'},
    {id:'sampo',area:'8:holvi',x:10.5,z:3.5,label:'Kirjokansi',at:q=>q>=3}
  ];
  const trail=[
    ['','Ahjon alta alkaa käytävä. Jään sisällä kulkevat paljaat jalanjäljet.'],
    ['meri','Tuossa on Kivimäen juuri. Kuuntele. Kaksi nopeaa iskua, yksi hidas.'],
    ['sina','Ilpon tahti. Sama kuin kultaisen torin alla.'],
    ['','Kivessä on vasaran lovi. Sen kylkeen on raaputettu Aunen punainen kala.']
  ];
  const confession=[
    ['louhi','Taasko tulit lyömään minua? Kokeile ensin, sopiiko seppäsi vasara loveen.'],
    ['','Se sopii. Ilpo vetää vasaran syliinsä.'],
    ['ilpo','Minä särjin Sammon. Tahdoin irrottaa kultamyllyn. Silloin voisin takoa neidolle lämpimän sydämen.'],
    ['louhi','Kirjokansi palautti lainan. Muistatko raudan jauhojen alla? Ilman kantta sirut veivät kylien jyvät, suolan Aunen tynnyreistä ja Merin sormuksen.'],
    ['ilpo','Minun lämpöni minä annoin itse.'],
    ['louhi','Ja kun se loppuu? Seuraavaksi mylly veisi lämmön joka tuvasta. Siksi piilotin kannen.'],
    ['','Kultaneito: Minultakin olisi voinut kysyä. Pysäytä terä, niin minä nostan kannen.'],
    ['meri','Terä pyyhkäisee vuorotellen kummaltakin puolelta. Ylitä akseli pois punaiselta!']
  ];
  const decision=[
    'Kultaneito laskee kirjokannen paikalleen. Hän ottaa Ilpon kädet omiinsa.',
    '”Tämän annan takaisin.” Ensimmäinen pisara putoaa Ilpon kämmeneltä.',
    'Ilpo: Palaan pajalle. Korjaan ensin kylien tyhjät siilot.',
    'Vilja leikkaa poikansa kanssa yhden lyhteen. Meri suolaa saaliin. Kultakaupungissa avataan ovet.',
    'Louhi: Kansi maksaa taas velan. Mutta jonkun on aina vahdittava, ettei sitä nosteta.'
  ];
  const echo='Mylly on hiljaa. Syvältä kiven alta kuuluu vielä yksi koputus.';
  const endings=[
    {label:'Kylien yhteiseksi',lines:['Jaoit vuorot kylien kesken. Kukaan ei jää nälkäiseksi. Ensimmäinen yövahti on sinun.',echo]},
    {label:'Sulje kallioon',lines:['Kätkit Sammon ehjänä kallioon. Yöt ovat omianne. Aamulla tartut Viljan kanssa sirppiin.',echo]}
  ];
  return {areas,enemies,errands,spots,endings,last:4,bossStep:2,boss:'ahneus',letters:{D:'varjo8',U:'kipina8',B:'ahneus'},
    accents:{sola:['slide',.1,.8],holvi:['rattle',.09,.6],sali:['blade',.07,.6]},
    goals:['Tutki jäätyneitä jälkiä','Kuuntele kiven lovea','Sammon nälkä · taso '+Saga.growth(8).level+' · vaihda puolta!',
      'Palaa Louhen luo kirjokannelle','Koputus · pohjoiseen salin läpi'],
    talk(id,g) {
      if(id==='jalki') return trail;
      if(id==='sampo') return (g.mill?endings[g.mill-1].lines:decision).map(line=>['',line]);
      return g.chapter===8 && !g.q?[['meri','Etsi ensin jäljet solasta.']]:confession;
    },
    heard(g,id) {
      if(g.chapter===8 && g.q<2 && spots[g.q].id===id) g.q++;
    },
    target(g) {
      if(g.q===4) return Land.entry(9);
      if(g.q===2) return g.foes.find(f=>f.kind==='ahneus')||{x:mid(51),z:mid(-357)};
      const s=spots[Math.min(2,g.q)];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
