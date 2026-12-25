'use strict';
// The trail follows the two cart tracks to the granary, then the narrow mill ramp.
Chapters.add(5,()=>{
  const areas={
    ranta:{name:'Akanranta',theme:'sampo',map:[
      '~~~~~~~~~~.,,.~~~~~~~~~~',
      '~~~~~~~....,,....~~~~~~~',
      '~~~~.......,......~~~~~~',
      '~~~.......,........~~~~~',
      '~~.......,...F......~~~~',
      '~~......,....,,.....~~~~',
      '~......,.....,.......~~~',
      '~.....,.....,........~~~',
      '~~....,,,,,,,.......~~~~',
      '~~~...~~~~.,,......~~~~~',
      '~~~~.~~~~~.,,.....~~~~~~',
      '~~~~~~~~~~.,,....~~~~~~~',
      '~~~~~~~~~~.,,.~~~~~~~~~~',
      '~~~~~~~~~~.,,.~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~'
    ]},
    kyla:{name:'Lyhdekylä',theme:'sampo',map:[
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~......,,......~~~~~',
      '~~~.....F..,,........~~~',
      '~~.........,,.........~~',
      '~~....,,,,,,,,,,,,,...~~',
      '~....,....bbb.....,...~~',
      '~..M.,....bbb.....,...~~',
      '~....,....bbb.....,...~~',
      '~....,.....,......,...~~',
      '~....,.....,......,.A.~~',
      '~....,,,,,,,,,,,,,,...~~',
      '~....,............,...~~',
      '~..O.,..b.....b...,..~~~',
      '~....,............,..~~~',
      '~~...,............,..~~~',
      '~~...,,,,,,,,,,,,,,..~~~',
      '~~~........,,.......~~~~',
      '~~~~.......,,......~~~~~',
      '~~~~~~.....,,....~~~~~~~',
      '~~~~~~~~~~.,,.~~~~~~~~~~'
    ]},
    mylly:{name:'Kivimylly',theme:'sampo',requires:2,map:[
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~######,,######~~~~~',
      '~~~~#..............#~~~~',
      '~~~~#..............#~~~~',
      '~~~~#..............#~~~~',
      '~~~~#......T.......#~~~~',
      '~~~~#..............#~~~~',
      '~~~~#..o........o..#~~~~',
      '~~~~#..............#~~~~',
      '~~~~#..............#~~~~',
      '~~~~#..............#~~~~',
      '~~~~~######,,######~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~'
    ]}
  };
  const enemies={
    olki:{...KIND.susi,ai:'susi',name:'Olkihukka',call:['snarl',1.08]},
    musta:{...KIND.susi,ai:'susi',name:'Mustakylki',hp:100,call:['snarl',.68]},
    akana:{...KIND.halla,ai:'halla',name:'Akanansylkijä',call:['rattle',1.24]},
    tonttu:{...KIND.hirvi,ai:'mill',name:'Riihitonttu',hp:400,dmg:12,see:24,
      call:['roar',.84],hint:'Väistä pyörivä terä. Lyö sen pysähdyttyä.'}
  };
  const errands=[
    {type:'find',giver:{name:'Vilja',area:'5:kyla',x:8.5,z:16.5},
      targets:[{area:'5:kyla',x:9.5,z:13.5,label:'Tutki kylmää uunia'},
        {area:'5:kyla',x:13.5,z:12.5,label:'Seuraa jauhoisia jälkiä leivän luo'}],
      stake:'Etsi lapsen leipä',slot:0,kind:1,name:'Viimeinen leipä',story:'Lapsi juoksi uunilta syli täynnä lämmintä. Minne?',
      task:'Etsi leipä',end:'Leipä on vielä lämmin. Puolet sinulle.',reward:'Sirppiterä'},
    {type:'deliver',giver:{name:'Aune',area:'5:ranta',x:15.5,z:7.5},
      targets:[{area:'5:kyla',x:15.5,z:16.5,label:'Vie säkki kutojalle'}],
      stake:'Paikkaa säkki',slot:0,kind:2,name:'Tyhjä säkki',story:'Vie revennyt säkki kutojalle. Kysy, kuka kutoi sen.',
      task:'Vie säkki',end:'Minäkö? En ole koskaan käynyt tässä kylässä.',reward:'Pellavajousi'},
    {type:'hunt',single:true,giver:{name:'Kylväjä',area:'5:kyla',x:6.5,z:2.5},
      targets:[{area:'5:kyla',x:3.5,z:6.5,label:'Mustakylki'}],
      enemy:'musta',stake:'Pelasta siemenet',slot:0,kind:3,name:'Mustakylki',story:'Se syö vain siemenviljaa. Mitä kylvän keväällä?',
      task:'Kukista Mustakylki',end:'Nyt voin säästää edes yhden kourallisen.',reward:'Tähkäsauva'}
  ];
  const spots=[
    {id:'vene5',area:'5:ranta',x:6.5,z:8.5,label:'Tutki'},
    {id:'aitta',area:'5:kyla',x:11.5,z:8.5,label:'Tutki'},
    {id:'siru',area:'5:kyla',x:13.5,z:2.5,label:'Muista',at:q=>q>=3}
  ];
  const row=(land,name,line,cells)=>({land,name,line,cells});
  const route=Chapters.journey(5,[
    row('ranta','Köli','Jyvät putoavat veneeseen. Pohja on ehjä. Mistä ne tulevat?',
      [[5,7],[10,5],[16,8],[19,4],[12,3],[7,6]]),
    row('ranta','Aunen pelto','Aune: Tuossa oli aamulla laituri. Isä jäi sen päähän.',
      [[4,5],[11,8],[17,5],[10,2],[5,4],[12,6]]),
    row('ranta','Laituri','Löydät tyhjät saappaat. Sisältä kuuluu naurua.',
      [[18,7],[12,4],[6,7],[9,3],[16,4],[11,1]]),
    row('kyla','Saappaat','Poika: Vaari kävelee käsillään. Muuten sekin joutuisi töihin.',
      [[11,18],[17,15],[7,14],[4,10],[13,13],[18,10]]),
    row('kyla','Uunin suu','Vilja: Syö kävellessäsi. Minä en ehtinyt eilen.',
      [[20,13],[12,16],[5,13],[9,9],[17,11],[10,14]]),
    row('kyla','Leipäpolku','Poika: Piilotin leivän äidin käteen. Se puristi sen jauhoksi.',
      [[5,15],[3,9],[11,11],[19,8],[12,9],[6,6]]),
    row('kyla','Siemenvilja','Jokaisesta korresta putoaa kaksi sirppiä. Pudotat omasi.',
      [[3,4],[10,8],[17,3],[20,7],[13,4],[6,8]]),
    row('kyla','Vieras käsi','Kätesi jatkaa leikkaamista ilman sirppiä.',
      [[4,3],[12,4],[18,8],[16,2],[8,3],[4,7]]),
    row('kyla','Viimeinen lyhde','Vaari: Käännä lyhde juuret ylöspäin! Nyt näet, mistä se juo.',
      [[8,1],[15,5],[20,3],[16,9],[7,10],[11,9]]),
  ].map((s,i)=>({...s,carry:i>=4})),spots);
  const boat=[
    ['','Tuonelan vesi tyyntyy. Airo kopsahtaa rantaan. Vene on tyhjä. Repeämään on kirjottu punainen kala. Jyvät vierivät ylämäkeen.'],
    ['aune','Ompelin tuon kalan jokaiseen säkkiin. Kotona ei ole enää jyvääkään.'],
    ['sina','Tuolla ruis kasvaa katoilla asti. Niitän tien aitalle.']
  ];
  const store=[
    ['','Jauhojen alla sätkii punainen kala. Lattian raosta näkyy pyörivä rauta.'],
    ['vilja','Älä ota sirppiä. Viimeksi annoin sen pojalleni. Nyt meitä on kaksi.'],
    ['sina','Kauanko olet leikannut?'],
    ['vilja','Poika yltää jo katolle.'],
    ['','Rauta vie myllylle. Väistä pyörivä terä. Lyö tonttua, kun terä pysähtyy.']
  ];
  const end=[
    'Mylly vaikenee. Vilja avaa kätensä. Sirppi putoaa.',
    'Jauho valuu takaisin kalan punaisista pistoista.',
    'Aune: Se ei tehnyt jauhoja. Se jauhoi meidän viljamme tänne.',
    'Ilpo kampeaa raudan irti. ”Sammon siru! Jos yksi pala tähän pystyy, ajattele kokonaista Sampoa.”',
    'Aune kääntää viimeisen säkin. Lattialle kolahtaa kimpale merisuolaa.'
  ];
  return {...route,areas,enemies,errands,spots,end,last:3,boss:'tonttu',letters:{O:'olki',M:'musta',A:'akana',T:'tonttu'},
    accents:{ranta:['slide',.10,1.35],kyla:['rattle',.09,.70],mylly:['crack',.09,.54]},
    goals:['Tutki rantaan ajautunutta venettä','Seuraa jyviä aitalle','Riihitonttu · suositus taso '+Saga.growth(5).level,'Seuraa suolaa pohjoiseen myllyn läpi'],
    talk:(id,g)=>id==='vene5'?boat:id==='siru'?end.map(line=>['',line]):
      g.chapter===5 && (!g.q || route.scene(g))?[['vilja','Jyviä tulee rannasta asti. Tutki ensin venettä.']]:store,
    target(g) {
      if(route.scene(g)) return route.aim(g);
      if(g.q===3) return Land.entry(6);
      if(g.q===2) return g.foes.find(f=>f.kind==='tonttu')||{x:mid(51),z:mid(-207)};
      const s=spots[g.q];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
