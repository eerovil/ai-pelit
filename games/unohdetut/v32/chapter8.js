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
      hp:1260,dmg:9,call:['blade',.6]}
  };
  const errands=[
    {stake:'Pelasta pakkaselta',type:'judge',giver:{name:'Vahti',area:'8:holvi',x:11.5,z:9.5},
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
  // The hammer leaves a trail across each face of the stone. Follow its
  // changing direction, striking the bright notches and rolling through ice.
  const row=(land,name,line,pattern,cells)=>({land,name,line,pattern,cells});
  const echoes={
    next(s,h,done) {
      return [s.points.find((_,i)=>!(done & 1<<i))];
    },
    caption(s,h,o) {
      const i=s.points.indexOf(o);
      const job=s.pattern[i]==='~'?'Jään läpi · väistä':h.cut?(h.cut>0?'Lyö vasemmalta':'Lyö oikealta'):
        s.pattern[i]==='+' && h.path.quests[21]!==4?'Lyö molemmin puolin':'Lyö loveen';
      return s.name+' '+(i+1)+'/'+s.points.length+' · '+job;
    },
    act(s,p,contact) {
      const {h}=p,o=this.next(s,h,h.bundle||0)[0],i=s.points.indexOf(o);
      if(!contact(o)) {
        if(Math.hypot(h.x-o.x,h.z-o.z)>4) delete h.cut;
        return;
      }
      if(s.pattern[i]==='~') return p.bound?i:undefined;
      if(!p.reaped) return;
      if(s.pattern[i]==='+' && h.path.quests[21]!==4) {
        const side=h.x<o.x?-1:1;
        if(!h.cut || side===h.cut) {
          h.cut=side;
          return;
        }
      }
      return i;
    },
    clear(h) { delete h.cut; }
  };
  const route=Chapters.journey(8,[
    row('sola','Jäljet','Ilpo: Joku kulki edelläni. Minun askelillani.','..~..~',
      [[6,8],[10,10],[14,9],[18,7],[15,5],[11,7]]),
    row('sola','Vasara','Louhi: Kokeile, sopiiko seppäsi vasara loveen.','+~.+~',
      [[8,6],[4,7],[9,10],[16,8],[19,5]]),
    row('sola','Särö','Vasara sopii. Ilpo vetää sen syliinsä.','~+~~+',
      [[16,6],[11,8],[7,7],[5,5],[10,4]]),
    row('sola','Ensilyönti','Ilpo: Minä särjin Sammon.','++~.+',
      [[14,6],[18,4],[13,3],[8,5],[11,2]]),
    row('holvi','Kultamylly','Ilpo: Tahdoin irrottaa kullan. Takoa neidolle lämpimän sydämen.','~..+~.',
      [[11,16],[6,14],[4,12],[10,10],[15,12],[18,14]]),
    row('holvi','Jauhot','Louhi: Muistatko raudan jauhoissa? Kansi maksoi lainan.','+~+~~',
      [[16,14],[12,12],[6,10],[3,12],[10,14]]),
    row('holvi','Jyvät','Louhi: Ilman kantta sirut veivät kylien jyvät.','..~++',
      [[15,10],[20,12],[18,8],[12,9],[6,8]]),
    row('holvi','Suola','Meri: Suolan Aunen tynnyreistä. Ja sormukseni.','~+.+~',
      [[4,6],[10,8],[16,10],[19,6],[13,6]]),
    row('holvi','Hiillos','Ilpo: Minun lämpöni minä annoin itse.','++~~+',
      [[10,6],[4,8],[6,4],[12,6],[18,4]]),
    row('holvi','Viimeinen tuli','Louhi: Entä kun se loppuu? Sitten jäähtyy joka tupa.','~.+~..',
      [[19,3],[14,4],[10,2],[5,4],[9,6],[13,3]])
  ],spots,echoes);
  const trail=[
    ['','Ahjon alta alkaa käytävä. Jään sisällä kulkevat paljaat jalanjäljet.'],
    ['meri','Tuossa on Kivimäen juuri. Kuuntele. Kaksi nopeaa iskua, yksi hidas.'],
    ['sina','Ilpon tahti. Sama kuin kultaisen torin alla.'],
    ['','Kivessä on vasaran lovi. Sen kylkeen on raaputettu Aunen punainen kala.'],
    ['meri','Toista iskut aseella. Kaksoisloveen lyödään vasemmalta ja oikealta. Jään läpi väistetään.']
  ];
  const confession=[
    ['louhi','Siksi piilotin kannen. Ilpo, sano se nyt hänellekin.'],
    ['ilpo','Minä särjin Sammon sinua varten. Vein kylistä jyvät, suolan tynnyreistä ja Merin sormuksen.'],
    ['','Kultaneito: Minultakin olisi voinut kysyä. Pysäytä terä, niin minä nostan kannen.'],
    ['meri','Terä pyyhkäisee vuorotellen kummaltakin puolelta. Ylitä akseli pois punaiselta ja lyö turvasta!']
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
  return {...route,areas,enemies,errands,spots,endings,last:4,bossStep:2,boss:'ahneus',letters:{D:'varjo8',U:'kipina8',B:'ahneus'},
    accents:{sola:['slide',.1,.8],holvi:['rattle',.09,.6],sali:['blade',.07,.6]},
    goals:['Tutki jäätyneitä jälkiä','Kuuntele kiven lovea','Sammon nälkä · taso '+Saga.growth(8).level+' · vaihda puolta!',
      'Palaa Louhen luo kirjokannelle','Koputus · pohjoiseen salin läpi'],
    talk(id,g) {
      if(id==='jalki') return trail;
      if(id==='sampo') return (g.mill?endings[g.mill-1].lines:decision).map(line=>['',line]);
      return g.chapter===8 && !g.q?[['meri','Etsi ensin jäljet solasta.']]:confession;
    },
    target(g) {
      if(route.scene(g)) return route.aim(g);
      if(g.q===4) return Land.entry(9);
      if(g.q===2) return g.foes.find(f=>f.kind==='ahneus')||{x:mid(51),z:mid(-357)};
      const s=spots[Math.min(2,g.q)];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
