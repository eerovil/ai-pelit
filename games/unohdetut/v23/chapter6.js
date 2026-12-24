'use strict';
Chapters.add(6,()=>{
  const areas={
    salmi:{name:'Suolasalmi',theme:'salt',map:[
      '~~~~~~~~~~~,,~~~~~~~~~~~',
      '~~~~~~~~~~~,..~~~~~~~~~~',
      '~~~~~~~~~~~,.....~~~~~~~',
      '~~~~~~.....,.......~~~~~',
      '~~~~~......,........~~~~',
      '~~~~.......,..F.....~~~~',
      '~~~~.......,........~~~~',
      '~~~~..,,,,,,......D.~~~~',
      '~~~~..,.............~~~~',
      '~~~~~.,..........~~~~~~~',
      '~~~~~~,,,,,,..~~~~~~~~~~',
      '~~~~~~~~~~~,..~~~~~~~~~~',
      '~~~~~~~~~~~,..~~~~~~~~~~',
      '~~~~~~~~~~~,,~~~~~~~~~~~',
      '~~~~~~~~~~~,,~~~~~~~~~~~',
      '~~~~~~~~~~~,,~~~~~~~~~~~'
    ]},
    luoto:{name:'Janoluoto',theme:'salt',map:[
      '~~~~~~~~~~~,,~~~~~~~~~~~',
      '~~~~~~~....,,...~~~~~~~~',
      '~~~~~~.....,.....~~~~~~~',
      '~~~~~...F..,......~~~~~~',
      '~~~~.......,,,,,,..~~~~~',
      '~~~~............,..~~~~~',
      '~~~~~...~~~~~~~.,..~~~~~',
      '~~~~~~..~~~~~~~.,.~~~~~~',
      '~~~~~~..~~~~~~~.,.~~~~~~',
      '~~~~~...~~~~~...,..~~~~~',
      '~~~~....~~~~....,....~~~',
      '~~~..H..,,,,,,,,,....~~~',
      '~~~..........,.....U.~~~',
      '~~~~.........,......~~~~',
      '~~~~..b......,...b..~~~~',
      '~~~~~........,...~~~~~~~',
      '~~~~~~~....,,,..~~~~~~~~',
      '~~~~~~~~~..,...~~~~~~~~~',
      '~~~~~~~~~~.,..~~~~~~~~~~',
      '~~~~~~~~~~~,,~~~~~~~~~~~'
    ]},
    kari:{name:'Härkäkari',theme:'salt',requires:2,map:[
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~......~~~~~~~~~',
      '~~~~~~~..........~~~~~~~',
      '~~~~~..............~~~~~',
      '~~~~................~~~~',
      '~~~~.......B........~~~~',
      '~~~~................~~~~',
      '~~~~................~~~~',
      '~~~~~..............~~~~~',
      '~~~~~~............~~~~~~',
      '~~~~~~~~........~~~~~~~~',
      '~~~~~~~~~~.,,.~~~~~~~~~~',
      '~~~~~~~~~~~,,~~~~~~~~~~~',
      '~~~~~~~~~~~,,~~~~~~~~~~~'
    ]}
  };
  const enemies={
    riutta:{...KIND.susi,ai:'susi',call:['snarl',1.18],name:'Riuttarakki'},
    ulappa:{...KIND.halla,ai:'halla',call:['surf',.88],name:'Aaltosuu'},
    huuto:{...KIND.susi,ai:'susi',call:['snarl',.76],name:'Kaikokita',hp:110},
    harka:{...KIND.hirvi,ai:'hirvi',call:['roar',.74],name:'Suolahärkä',hp:490,dmg:14,see:23,summon:'riutta',crust:1.6,
      hint:'Väistä sivulle. Kun kuori murtuu härän alla, lyö!'}
  };
  const errands=[
    {type:'deliver',giver:{name:'Meri',area:'6:salmi',x:13.5,z:7.5},
      targets:[{area:'6:luoto',x:7.5,z:15.5,label:'Levitä paita katon alle'}],
      slot:0,kind:1,name:'Sadepaita',story:'Ennen ripustin pyykin kuivumaan. Nyt vien paidan räystään alle.',
      task:'Vie paita räystäälle',end:'Yksi vääntö ja lapsille riittää juotavaa aamuun.',reward:'Pisaranterä'},
    {type:'find',giver:{name:'Väinö',area:'6:luoto',x:15.5,z:15.5},
      targets:[{area:'6:luoto',x:16.5,z:9.5,label:'Tunnustele verkon solmuja'},
        {area:'6:luoto',x:13.5,z:4.5,label:'Avaa joka toinen solmu'}],
      slot:0,kind:2,name:'Verkon silmät',story:'Tunnustele verkkoani. Pääseekö pieni kala silmistä läpi?',
      task:'Harvenna verkkoa',end:'Isä jätti minulle kaloja. Minä jätän pojalleni.',reward:'Katajakaari'},
    {type:'hunt',single:true,giver:{name:'Aune',area:'6:luoto',x:7.5,z:4.5},
      targets:[{area:'6:luoto',x:5.5,z:11.5,label:'Kaikokita'}],
      enemy:'huuto',slot:0,kind:3,name:'Hylkeen laulu',story:'Peto matkii kuutin itkua. Emot uivat suoraan sen suuhun.',
      task:'Hiljennä Kaikokita',end:'Kuuntele. Tuohon pieneen ääneen vastasi jo emo.',reward:'Luusauva'}
  ];
  const spots=[
    {id:'paatti',area:'6:salmi',x:6.5,z:7.5,label:'Tutki'},
    {id:'silakka',area:'6:luoto',x:16.5,z:4.5,label:'Tutki'},
    {id:'kulta',area:'6:luoto',x:10.5,z:3.5,label:'Muista',at:q=>q>=3}
  ];
  const boat=[
    ['meri','Purje vetää. Köli ei liiku. Meiltä loppui juomavesi.'],
    ['','Valkoinen kuori ratisee. Alta kuuluu suun maiskutus.'],
    ['meri','Silakatkin janoavat. Vie tämä tynnyri Janoluodolle.'],
    ['','Kannessa on punainen kala. Aunen merkki.']
  ];
  const fish=[
    ['','Tynnyrissä ui eläviä silakoita. Maistat lientä. Se on makeaa.'],
    ['meri','Aunen kylässä jokainen tynnyri maistuu tältä. Mihin suola katosi?'],
    ['ilpo','Katso härän sorkkia. Jokaisella askeleella meri valkenee.'],
    ['meri','Sinua kuori kantaa. Väistä, niin härkä rikkoo sen. Lyö silloin!']
  ];
  const end=[
    'Härkä vajoaa. Myllyn kivi pysähtyy. Meri nostaa kannen.',
    'Meri: Suola palaa! Mylly imi suolan Aunen kylän jokaisesta kalatynnyristä.',
    'Vene nytkähtää. Meri kaataa kalat mereen ennen kuin liemi väkevöityy.',
    'Ilpo on jo irrottanut toisen sirun. Hän sovittaa sitä ensimmäiseen.',
    'Meri: Odota. Sormus lähti sormestani.',
    'Ilpo: Kuulitko kilahduksen? Kolmas mylly jauhaa kultaa. Vielä kerran!',
    'Hän painaa sirut vastakkain. Rannalla kilahtaa kultahammas.'
  ];
  return {areas,enemies,errands,spots,end,last:3,boss:'harka',letters:{D:'riutta',H:'huuto',U:'ulappa',B:'harka'},
    accents:{salmi:['surf',.12,.86],luoto:['birds',.08,.78],kari:['crack',.09,.62]},
    goals:['Tutki juuttunutta venettä','Vie tynnyri Janoluodolle','Suolahärkä · suositus taso '+Saga.growth(6).level,'Kultamyllyn jäljillä'],
    talk:(id,g)=>id==='paatti'?boat:id==='kulta'?end.map(line=>['',line]):
      g.chapter===6 && !g.q?[['meri','Vene on salmessa. Hae sieltä tynnyri.']]:fish,
    heard(g,id) {
      if(g.chapter===6 && g.q<2 && spots[g.q].id===id) g.q++;
    },
    target(g) {
      if(g.q===2) return g.foes.find(f=>f.kind==='harka')||{x:mid(51),z:mid(-257)};
      const s=spots[g.q===3?2:g.q];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
