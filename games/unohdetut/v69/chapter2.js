'use strict';
// Each route follows the map order south to north. A return trip never
// rewinds the story. The step records the word, the open passage and victory.
Chapters.add(2,()=>{
  const areas={
    saari:{name:'Nukkuva saari',theme:'metsa',north:'sydan',face:true,map:[
      '~~~~~~GG~~~~~~',
      '~~~~~.,,.~~~~~',
      '~~~~...,.o~~~~',
      '~~~..u.,...~~~',
      '~~..o..,.a..~~',
      '~~.....,,...~~',
      '~~~..a..,...~~',
      '~~~~...,,..~~~',
      '~~~~~..,..~~~~',
      '~~~~..,,...~~~',
      '~~~..r.,.r..~~',
      '~~.....,....~~',
      '~~..o..,,.b.~~',
      '~~~..F..,..~~~',
      '~~~~...,,.~~~~',
      '~~~~~~..~~~~~~',
      '~~~~~~~~~~~~~~',
    ]},
    sydan:{name:'Vipusen sydän',theme:'korpi',north:'selka',south:'saari',cave:true,map:[
      '######GG######',
      '#####.,,.#####',
      '####...R..####',
      '####......####',
      '###..F.,...###',
      '##....,,....##',
      '#..u..,..a...#',
      '#.....,.o....#',
      '##.o..,,...u.#',
      '###....,....##',
      '####..,,..####',
      '#####.,,.#####',
      '######GG######',
    ]},
    selka:{requires:2,name:'Mustanselkä',theme:'kyla',south:'sydan',map:[
      '~~~~~~~~~~~~~~',
      '~~~..o....~~~~',
      '~~..........~~',
      '~............~',
      '~.....T......~',
      '~............~',
      '~..o.........~',
      '~~.........o.~',
      '~~..........~~',
      '~~~........~~~',
      '~~~~......~~~~',
      '~~~~~.,,.~~~~~',
      '~~~~~F,,.~~~~~',
      '~~~~~.,,.~~~~~',
      '~~~~~~GG~~~~~~',
    ]}
  };
  const enemies={
    rapu:{...KIND.susi,hp:58,v:3.6,ai:'susi',coat:true},
    usva:{...KIND.halla,v:3.1,ai:'halla'},
    uppo:{...KIND.kanto,v:2.4,ai:'kanto',coat:true},
    turso:{...KIND.hirvi,name:'Iku-Turso',ai:'hirvi',summon:'rapu',
      hint:'Väistä! Iske kun Turso törmää rantaan.'}
  };
  const errands=[
    {type:'find',giver:{name:'Kalastaja',area:'2:saari',x:7.5,z:13.5},
      targets:[{area:'2:saari',x:10.5,z:10.5,label:'Tutki siimanpää'},{area:'2:saari',x:3.5,z:6.5,label:'Nosta uistin'}],
      enemy:'rapu',slot:0,name:'Katkennut siima',story:'Siima katkesi. Etsi Onnin uistin rannasta.',task:'Voita kaksi jättirapua',end:'Uistimessa lukee LYYLI. Kirjaimet on raaputettu pienellä naulalla.',reward:'Haukiterä'},
    {type:'deliver',giver:{name:'Verkonkutoja',area:'2:saari',x:5.5,z:9.5},
      targets:[{area:'2:sydan',x:7.5,z:2.5,label:'Vie lanka Vipuselle'}],
      enemy:'usva',slot:1,name:'Laulun nuotta',story:'Vie lanka Vipuselle. Kuka kutoi nuotan?',task:'Hajota kaksi usvaa',end:'Verkko on punottu mustista hiuksista. Se tuoksuu savulta.',reward:'Usvaviitta'},
    {type:'hunt',giver:{name:'Lautturi',area:'2:saari',x:8.5,z:5.5},repeat:['usva','rapu'],
      targets:[{area:'2:sydan',x:3.5,z:6.5,label:'Vipusen sydän'},{area:'2:saari',x:9.5,z:4.5,label:'Usvaranta'},{area:'2:saari',x:5.5,z:10.5,label:'Rapuranta'}],enemy:'uppo',slot:0,name:'Pohjan puut',story:'Uppotukit kolkuttavat jään alla. Kolme lyöntiä ja tauko.',task:'Kaada kaksi uppotukkia',end:'Vastaat samalla rytmillä. Kaukana pohjoisessa joku koputtaa takaisin.',reward:'Kaikuase'}
  ];
  const spots=[
    {id:'vene',area:'2:saari',x:7,z:15.5,label:'Kotiin'},
    {id:'vipunen',area:'2:sydan',x:7.5,z:2.5,label:'Kuule',at:q=>q!==1},
    {id:'kaiku',area:'2:sydan',x:7.5,z:2.5,label:'Kaiku',at:q=>q===1}
  ];
  const lines={
    vene:[['','Vedät veneen vesille ja soudat takaisin Hiljalaan. Ilpo odottaa pajalla.']],
    vipunen:[
      ['','Kivi lyö tahtia. Jokaisella lyönnillä näet vilauksen Onnin tuvasta.'],
      ['vipunen','Hiljaa, pieni. Sydämessäni nukkuu tuhat sanaa. Herätä vain yksi.'],
      ['sina','Antero Vipunen! Kuka laulaa ihmiset unohduksiin?'],
      ['vipunen','Laulaja laulaa lainatulla äänellä. Kysy Iku-Tursolta, kenen se on.'],
      ['vipunen','Ota sana KAIKU. Sano se kivelle, niin jää aukeaa.']
    ],
    kaiku:[['sina','KAIKU!'],['','Sana palaa sadasta suusta. Jää halkeaa ja päivänvalo tulvii sisään.']]
  };
  return {areas,spots,enemies,letters:{r:'rapu',a:'usva',u:'uppo',T:'turso'},errands,
    start:{area:'2:saari',x:mid(7),z:mid(13)},last:3,boss:'turso',
    goals:['Kulje Vipusen suusta sydämeen','Sano Kaiku sydänkivelle','Iku-Turso · suositus taso '+Saga.growth(2).level,'Luku 2 on valmis'],
    end:['Iku-Turso vajoaa. Sen lonkerosta irtoaa pieni kinnas.',
      'Sinä parsit sen itse. Punaisella langalla, sillä muuta ei ollut.',
      'Jään alta kuuluu Lyylin ääni. ”Älä tule Pohjolaan.”',
      'Luku 2 päättyy.'],
    talk:(id,g)=>id==='vipunen' && g.q>=2 ? [lines.vipunen[3]] : lines[id],
    heard(g,id) {
      if(id==='vene') crossLake(g,{area:'kyla',x:17,z:18});
      if(g.chapter!==2) return;
      if(id==='vipunen' && !g.q || id==='kaiku' && g.q===1) g.q++;
    },
    target(g) {
      if(g.q===3) return null;
      if(g.q===2) return {area:'2:selka',...(g.foes.find(f=>f.kind==='turso')||{x:mid(6),z:mid(4)})};
      return {area:'2:sydan',x:7.5*CELL,z:2.5*CELL};
    }
  };
});
