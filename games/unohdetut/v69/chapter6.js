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
      '~~~~~~~~~~~,,~~~~~~~~~~~',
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
    harka:{...KIND.hirvi,ai:'mill',call:['roar',.74],name:'Suolahärkä',hp:490,dmg:14,see:24,radius:3.3,
      hint:'Juokse pois murtumasta ja lyö härkää!'}
  };
  const errands=[
    {type:'deliver',giver:{name:'Meri',area:'6:salmi',x:13.5,z:7.5},
      targets:[{area:'6:luoto',x:7.5,z:15.5,label:'Levitä paita katon alle'}],
      stake:'Vettä lapsille',slot:0,kind:1,name:'Sadepaita',story:'Ennen ripustin pyykin kuivumaan. Nyt vien paidan räystään alle.',
      task:'Vie paita räystäälle',end:'Yksi vääntö ja lapsille riittää juotavaa aamuun.',reward:'Pisaranterä'},
    {type:'find',giver:{name:'Väinö',area:'6:luoto',x:15.5,z:15.5},
      targets:[{area:'6:luoto',x:16.5,z:9.5,label:'Tunnustele verkon solmuja'},
        {area:'6:luoto',x:13.5,z:4.5,label:'Avaa joka toinen solmu'}],
      stake:'Säästä poikaset',slot:0,kind:2,name:'Verkon silmät',story:'Tunnustele verkkoani. Pääseekö pieni kala silmistä läpi?',
      task:'Harvenna verkkoa',end:'Isä jätti minulle kaloja. Minä jätän pojalleni.',reward:'Katajakaari'},
    {type:'hunt',single:true,giver:{name:'Aune',area:'6:luoto',x:7.5,z:4.5},
      targets:[{area:'6:luoto',x:5.5,z:11.5,label:'Kaikokita'}],
      enemy:'huuto',stake:'Pelasta kuutti',slot:0,kind:3,name:'Hylkeen laulu',story:'Peto matkii kuutin itkua. Emot uivat suoraan sen suuhun.',
      task:'Hiljennä Kaikokita',end:'Kuuntele. Tuohon pieneen ääneen vastasi jo emo.',reward:'Luusauva'}
  ];
  const spots=[
    {id:'paatti',area:'6:salmi',x:6.5,z:7.5,label:'Tutki'},
    {id:'silakka',area:'6:luoto',x:16.5,z:4.5,label:'Tutki'},
    {id:'kulta',area:'6:luoto',x:10.5,z:3.5,label:'Muista',at:q=>q>=3}
  ];
  const row=(land,name,line,cells)=>({land,name,line,cells});
  const route=Chapters.journey(6,[
    row('salmi','Purje','Meri: Pisara sinulle, toinen minulle. Entä nuo neljä venettä?',
      [[10,8],[5,6],[13,10],[15,6],[7,4]]),
    row('salmi','Soutajat','Suola narskuu hampaissasi. Soutaja antaa sinulle tyhjän kupin.',
      [[13,7],[6,9],[17,7],[12,3],[8,6]]),
    {...row('salmi','Särkyvä jää','Irrotat viimeisen airon. Se kääntyy itsestään poispäin mereltä.',
      [[6,9],[17,7],[12,3],[8,6],[15,6]]),ice:true},
    row('salmi','Matalikko','Kuppi helisee. Pohjalla on suomu, joka värisee sydämen tahtiin.',
      [[10,4],[15,3],[5,7],[16,8],[11,1]]),
    row('luoto','Rantavahti','Vahti: Viime yönä kuulin jään laulavan. Nyt on heinäkuu.',
      [[11,16],[6,12],[16,15],[8,15],[15,10]]),
    {...row('luoto','Jään alla','Isket viimeisen railon. Alta purkautuu suolaa, ei vettä.',
      [[16,13],[5,13],[18,11],[9,16],[15,10]]),ice:true},
    row('luoto','Kaatuneet','Kaikki veneet ovat tyhjiä. Kuka sitten juo?',
      [[13,12],[5,13],[18,11],[9,16],[16,13]]),
    row('luoto','Tyhjät veneet','Lasket kupin laidalle. Pieni suu tarttuu sen reunaan.',
      [[8,11],[6,7],[14,14],[4,12],[7,4]]),
    row('luoto','Pikkukalat','Poika: Kannoin ne veneisiin. Meressä ne kuolivat janoon.',
      [[8,4],[7,10],[14,2],[5,5],[16,5]]),
    {...row('luoto','Suolasalpa','Veneet keinahtavat. Yksi jäi kiinni. Sen kölin alla liikkuu jotain.',
      [[14,2],[5,5],[16,5],[7,10],[10,2]]),ice:true},
    row('luoto','Viimeinen parvi','Tynnyristä koputetaan. Jätitkö meillekin?',
      [[15,5],[10,2],[16,10],[7,5],[17,4],[16,8]]),
  ],spots);
  const boat=[
    ['meri','Purje vetää. Köli ei liiku. Meiltä loppui juomavesi.'],
    ['','Valkoinen kuori ratisee. Alta kuuluu suun maiskutus.'],
    ['meri','Silakatkin janoavat. Vie tämä tynnyri Janoluodolle.'],
    ['meri','Lyö lähteestä vettä ja jaa se veneisiin. Valitse itse, kenelle viet ensin.'],
    ['','Kannessa on punainen kala. Aunen merkki.']
  ];
  const fish=[
    ['','Tynnyrissä ui eläviä silakoita. Maistat lientä. Se on makeaa.'],
    ['meri','Aunen kylässä jokainen tynnyri maistuu tältä. Mihin suola katosi?'],
    ['ilpo','Katso härän sorkkia. Jokaisella askeleella meri valkenee.'],
    ['meri','Väistä murtuvaa suolaa. Kun härän jalat uppoavat, lyö!']
  ];
  const end=[
    'Härkä vajoaa. Meri päästää kalat vapaiksi.',
    'Meri: Suola palaa Aunen kylän tynnyreihin!',
    'Ilpo sovittaa siruja yhteen. Sormus irtoaa Merin sormesta.',
    'Ilpo: Kuulitko kilahduksen? Kolmas mylly jauhaa kultaa. Vielä kerran!',
    'Hän painaa sirut vastakkain. Rannalla kilahtaa kultahammas.'
  ];
  return {...route,areas,enemies,errands,spots,end,last:3,boss:'harka',letters:{D:'riutta',H:'huuto',U:'ulappa',B:'harka'},
    accents:{salmi:['surf',.12,.86],luoto:['birds',.08,.78],kari:['crack',.09,.62]},
    goals:['Tutki juuttunutta venettä','Vie tynnyri Janoluodolle','Suolahärkä · suositus taso '+Saga.growth(6).level,'Kulje Härkäkarilta pohjoiseen'],
    talk:(id,g)=>id==='paatti'?boat:id==='kulta'?end.map(line=>['',line]):
      g.chapter===6 && (!g.q || route.scene(g))?[['meri','Vene on salmessa. Hae sieltä tynnyri.']]:fish,
    target(g) {
      if(route.scene(g)) return route.aim(g);
      if(g.q===2) return g.foes.find(f=>f.kind==='harka')||{x:mid(51),z:mid(-257)};
      if(g.q===3) return Land.entry(7);
      const s=spots[g.q];
      return Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
    }
  };
});
