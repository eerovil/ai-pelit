'use strict';
// South to north. The casting ledge belongs to the crescent, the crossing
// itself to the hill, so knowing the word alone cannot open the path.
Chapters.add(3,()=>{
  const areas={
    niemi:{name:'Neulaniemi',theme:'pohjola',map:[
      '~~~..,,..~~~~~~..,,..~~~',
      '~~..y..,,......,,.j...~~',
      '~~..o...,,,..,,,..o...~~',
      '~~~.......,.,,.......~~~',
      '~~~~......F.,.....o.~~~~',
      '~~.....,,,,.,,,,.....~~~',
      '~....,,..~~~~..,,.....~~',
      '~~..==..~~~~~~..,......~',
      '~~~.==.~~~~~~~..,y..o..~',
      '~~~..,,..~~~~~..,,....~~',
      '~~~~..,,..~~~~~..,,..~~~',
      '~~~~~..==.~~~~~..==.~~~~',
      '~~~~~~.==.~~~~~~~==~~~~~',
      '~~~~~~~==~~~~~~~==~~~~~~',
      '~~~~~~~==~~~~~~==~~~~~~~'
    ]},
    sirppi:{name:'Kuunsirppi',theme:'pohjola',map:[
      '~~~~~~~~~~~~~....~~~~~~~~~~~~~',
      '~~~~~~~~~....,,,,....~~~~~~~~~',
      '~~~~~~~...,,,....,,,....~~~~~~',
      '~~~~~...,,...~~~~...,,...~~~~~',
      '~~~...,,...~~~~~~~~...,,...~~~',
      '~~...,,..j~~~~~~~~~~...,,...~~',
      '~....,...~~~~~~~~~~~~...,...~~',
      '~....,...~~~~~~~~~~~~...,.V..~',
      '~~...,..~~~~~~~~~~~~~~..,...~~',
      '~~...,,..~~~~~~~~~~~~..,,...~~',
      '~~~...,,...~~~~~~~~...,,...~~~',
      '~~~~...,,.y~~~~~~~~.j,,...~~~~',
      '~~~~~...,...~~~~~~...,...~~~~~',
      '~~~~~~..,...~~~~~~...,...~~~~~',
      '~~~~~~..,...~~~~~~...,...~~~~~'
    ]},
    maki:{name:'Kivimäki',theme:'pohjola',requires:2,map:[
      'oooooooooo.==ooooooooooo',
      'ooooooooo..~~..ooooooooo',
      'oooooooo...~~...oooooooo',
      'oooooooo..,~~,..oooooooo',
      'ooooo....,,~~,,....ooooo',
      'oooo...,,......,,...oooo',
      'ooo..o............o..ooo',
      'oo....................oo',
      'oo....................oo',
      'oo.........P..........oo',
      'oo....................oo',
      'ooo..................ooo',
      'oooo.o............o.oooo',
      'ooooo.....,,,,.....ooooo',
      'ooooooo....,,....ooooooo',
      'ooooooooo..,,..ooooooooo',
      'ooooooooo..F,..ooooooooo',
      '~~~~~~~~~~.==.~~~~~~~~~~',
      '~~~~~~~~~~~==~~~~~~~~~~~'
    ]}
  };
  const enemies={
    yosiipi:{...KIND.susi,call:['claws',1.12],name:'Yösiipi',ai:'susi'},
    valkosiipi:{...KIND.susi,call:['claws',.79],name:'Valkoinen Yösiipi',ai:'susi',hp:100,dmg:17},
    kehraaja:{...KIND.halla,call:['staff',.92],name:'Kuurankehrääjä',ai:'halla'},
    louhi:{...KIND.hirvi,see:13,call:['roar',.94],name:'Louhi',hint:'Valaise varjo Hohteella tai väistä sivulle!'}
  };
  const errands=[
    {type:'find',rescue:'aatos',giver:{name:'Salli',area:'3:niemi',x:12.5,z:4.5},
      targets:[{area:'3:niemi',x:6.5,z:5.5,label:'Seuraa laahausjälkeä'},
        {area:'3:niemi',x:3.5,z:6.5,label:'Nosta airo'}],
      enemy:'yosiipi',slot:0,kind:1,name:'Vene vailla soutajaa',story:'Miksi veistin kolme hankainta?',
      task:'Etsi veneen airo',end:'Aatos souti yhdellä kädellä.',reward:'Airoterä'},
    {type:'find',rescue:'helmi',giver:{name:'Kelloseppä',area:'3:sirppi',x:7.5,z:4.5},
      targets:[{area:'3:sirppi',x:5.5,z:7.5,label:'Tutki kelloa'},
        {area:'3:sirppi',x:5.5,z:8.5,label:'Lausu Hohde',glow:true}],
      enemy:'kehraaja',slot:0,kind:2,name:'Äänetön kello',story:'Varjo heiluu. Kello ei. Salli opettaa Hohteen.',
      task:'Valaise kellon kuva',end:'Helmi! Sinähän soitit aamun.',reward:'Kajonkaari'},
    {type:'hunt',single:true,rescue:'otso',giver:{name:'Metsästäjä',area:'3:sirppi',x:21.5,z:13.5},
      targets:[{area:'3:sirppi',x:26.5,z:7.5,label:'Valkoinen Yösiipi'}],
      enemy:'valkosiipi',slot:0,kind:3,name:'Valkoinen sulka',story:'Lintu matkii poikani vihellystä.',
      task:'Kukista valkoinen Yösiipi',end:'Otso vastaa metsästä.',reward:'Yösauva'}
  ];
  const spots=[
    {id:'salli',area:'3:niemi',x:12.5,z:4.5,label:'Puhu'},
    {id:'vene4',area:'3:maki',x:12.5,z:.5,label:'Lähde',at:q=>q>=3},
    {id:'muisto',area:'3:maki',x:10.5,z:1.5,label:'Muista',at:q=>q>=3}
  ];
  const teaching=[
    ['sina','Tuo on minun solmuni. Kuka toi langan?'],
    ['salli','Sinä. Viime talvena. Kannoit lasta.'],
    ['salli','Auta kyläläisiä. Heidän äänensä kantavat Tuonelaan asti.'],
    ['salli','Sano HOHDE. Jää muistaa.'],
    ['','Valitse Taidoista Hohde. Valaise Kuunsirpin halkeama.']
  ];
  const memory=[
    ['louhi','Kätkin päivän ja kuun. Laulu kulkee valoa pitkin.'],
    ['sina','Se on Lyylin ääni.'],
    ['louhi','Lyyli kuoli talvella. Kannoin veneesi vesille.'],
    ['sina','Anna siskoni takaisin. Ota muistoni tästä kaupasta.'],
    ['tytti','Saat hänet. Ääni jää tänne.'],
    ['louhi','Tuonela laulaa sillä yhden ihmisen joka yö.'],
    ['sina','Minä sidoin tuon langan, etten unohtaisi.'],
    ['','Musta puro virtaa ylämäkeen. Sen rannassa odottaa vene.']
  ];
  const crack={x:mid(51),z:mid(-86)};
  return {areas,spots,errands,enemies,letters:{y:'yosiipi',V:'valkosiipi',j:'kehraaja',P:'louhi'},
    accents:{niemi:['crow',.09,.76],sirppi:['crack',.09,.82],maki:['birds',.08,.68]},
    last:3,boss:'louhi',crack,
    rescues:b=>Saga.tasks(3).filter(e=>b.quests[e.index]===4).map(e=>e.rescue),
    court:o=>o.x>=mid(42) && o.x<=mid(61) && o.z>=mid(-101) && o.z<=mid(-93),
    landing:h=>({x:h.x,z:h.z}),
    goals:['Seuraa punaista lankaa','Taidot → Hohde · valaise halkeama','Louhi · suositus taso '+Saga.growth(3).level,'Vene odottaa mustalla purolla'],
    crossing:['Jäässä kannat liikkumatonta lasta.','Jäljet vievät pohjoiseen. Takaisin tulee kaksi paria.'],
    get end(){return memory.map(([who,line])=>who?NAMES[who]+': '+line:line);},
    talk:(id,g)=>id==='vene4'?[['','Vene irtoaa rannasta. Musta virta vie kohti Tuonelaa.']]:id==='muisto'?memory:g.chapter===3 && g.q===0?teaching:teaching.slice(-2),
    heard(g,id) {
      if(g.chapter===3 && g.q===3 && id==='vene4') Object.assign(g,{chapter:4,q:0,first:0,seen:0});
      if(g.chapter===3 && g.q===0 && id==='salli') g.q=1;
    },
    target(g) {
      if(g.q===0) return {x:mid(52),z:mid(-68)};
      if(g.q===1) return crack;
      if(g.q===2) return g.foes.find(f=>f.kind==='louhi')||{x:mid(51),z:mid(-97)};
      return {x:mid(52),z:mid(-106)};
    }
  };
});
