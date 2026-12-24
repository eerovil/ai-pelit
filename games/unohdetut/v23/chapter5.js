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
    tonttu:{...KIND.hirvi,ai:'hirvi',name:'Riihitonttu',hp:400,dmg:12,see:20,summon:'olki',
      call:['roar',.84],hint:'Väistä sivulle! Lyö kun tonttu törmää seinään.'}
  };
  const errands=[
    {type:'find',giver:{name:'Vilja',area:'5:kyla',x:8.5,z:16.5},
      targets:[{area:'5:kyla',x:9.5,z:13.5,label:'Tutki kylmää uunia'},
        {area:'5:kyla',x:13.5,z:12.5,label:'Seuraa jauhoisia jälkiä leivän luo'}],
      slot:0,kind:1,name:'Viimeinen leipä',story:'Lapsi juoksi uunilta syli täynnä lämmintä. Minne?',
      task:'Etsi leipä',end:'Leipä on vielä lämmin. Puolet sinulle.',reward:'Sirppiterä'},
    {type:'deliver',giver:{name:'Aune',area:'5:ranta',x:15.5,z:7.5},
      targets:[{area:'5:kyla',x:15.5,z:16.5,label:'Vie säkki kutojalle'}],
      slot:0,kind:2,name:'Tyhjä säkki',story:'Vie revennyt säkki kutojalle. Kysy, kuka kutoi sen.',
      task:'Vie säkki',end:'Minäkö? En ole koskaan käynyt tässä kylässä.',reward:'Pellavajousi'},
    {type:'hunt',single:true,giver:{name:'Kylväjä',area:'5:kyla',x:6.5,z:2.5},
      targets:[{area:'5:kyla',x:3.5,z:6.5,label:'Mustakylki'}],
      enemy:'musta',slot:0,kind:3,name:'Mustakylki',story:'Se syö vain siemenviljaa. Mitä kylvän keväällä?',
      task:'Kukista Mustakylki',end:'Nyt voin säästää edes yhden kourallisen.',reward:'Tähkäsauva'}
  ];
  const spots=[
    {id:'vene5',area:'5:ranta',x:6.5,z:8.5,label:'Tutki'},
    {id:'aitta',area:'5:kyla',x:11.5,z:8.5,label:'Tutki'},
    {id:'siru',area:'5:kyla',x:13.5,z:2.5,label:'Muista',at:q=>q>=3}
  ];
  const boat=[
    ['','Vene on tyhjä. Repeämään on kirjottu punainen kala. Jyvät vierivät ylämäkeen.'],
    ['aune','Ompelin tuon kalan jokaiseen säkkiin. Kotona ei ole enää jyvääkään.'],
    ['sina','Tuolla ruis kasvaa katoilla asti. Seuraan jyviä aitalle.']
  ];
  const store=[
    ['','Jauhojen alla sätkii punainen kala. Lattian raosta näkyy pyörivä rauta.'],
    ['vilja','Älä ota sirppiä. Viimeksi annoin sen pojalleni. Nyt meitä on kaksi.'],
    ['sina','Kauanko olet leikannut?'],
    ['vilja','Poika yltää jo katolle.'],
    ['','Rauta vie myllylle. Väistä tontun ryntäys ja lyö, kun se törmää seinään.']
  ];
  const end=[
    'Mylly vaikenee. Vilja avaa kätensä. Sirppi putoaa.',
    'Jauho valuu takaisin kalan punaisista pistoista.',
    'Aune: Se ei tehnyt jauhoja. Se jauhoi meidän viljamme tänne.',
    'Ilpo kampeaa raudan irti. ”Sammon siru! Jos yksi pala tähän pystyy, ajattele kokonaista Sampoa.”',
    'Aune kääntää viimeisen säkin. Lattialle kolahtaa kimpale merisuolaa.'
  ];
  return {areas,enemies,errands,spots,end,last:3,boss:'tonttu',letters:{O:'olki',M:'musta',A:'akana',T:'tonttu'},
    accents:{ranta:['slide',.10,1.35],kyla:['rattle',.09,.70],mylly:['crack',.09,.54]},
    goals:['Tutki rantaan ajautunutta venettä','Seuraa jyviä aitalle','Riihitonttu · suositus taso '+Saga.growth(5).level,'Seuraa suolaa pohjoiseen myllyn läpi'],
    talk:(id,g)=>id==='vene5'?boat:id==='siru'?end.map(line=>['',line]):
      g.chapter===5 && !g.q?[['vilja','Jyviä tulee rannasta asti. Tutki ensin venettä.']]:store,
    heard(g,id) {
      if(g.chapter===5 && (g.q===0 && id==='vene5' || g.q===1 && id==='aitta')) g.q++;
    },
    target(g) {
      if(g.q===3) return Land.entry(6);
      if(g.q===2) return g.foes.find(f=>f.kind==='tonttu')||{x:mid(51),z:mid(-207)};
      const s=spots[g.q];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
