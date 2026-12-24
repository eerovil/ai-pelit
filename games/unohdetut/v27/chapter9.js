'use strict';
Chapters.add(9,()=>{
  const area='9:piha', nest='9:pesä';
  const map=Array.from({length:36},(_,z)=>Array.from({length:36},(_,x)=>{
    if(z===0 || z>=34) return x===17 || x===18?',':'#';
    if(x<4 || x>32) return '~';
    if([8,17,26].includes(z) && (x<14 || x>21)) return [6,12,23,29].includes(x)?'=':'~';
    if([10,25].includes(x) && [4,5,12,13,21,22,30,31].includes(z)) return 'o';
    if(x===17 && [29,4].includes(z)) return 'F';
    if([6,29].includes(x) && [7,19,25].includes(z)) return z===19?'U':'D';
    if([13,22].includes(x) && [10,23].includes(z)) return 'K';
    return [6,12,17,18,23,29].includes(x)||[5,14,20,29].includes(z)?',':'.';
  }).join(''));
  const areas={
    piha:{name:'Varjokylä',theme:'dusk',map},
    pesä:{name:'Raudan pesä',theme:'dusk',requires:3,map:Array.from({length:16},(_,z)=>
      z===0?'########################':z>=14?'##########.,,.##########':
      z===7?'###....,,,,B,,,,.....###':'###........,,........###')}
  };
  // Immutable order within the chapter's private stage vector.
  const paths=[
    {name:'Aune',stake:'Etsi jäälle kadonnut veli',iron:9,echo:'Aune pujottaa siimansa rakoon. Joku nykäisee sitä kolmesti.',steps:[
      [12,29,'Aune','Kun laulu vei veljeni, sidoin meidät siimalla yhteen. Louhi antoi avaimen sille, joka ei päästänyt irti. Nyt siima katkesi. Etsi punainen koho.'],
      [6,23,'Koho','Kohossa on hampaan jälki. Jäällä kulkee suden jälkien vieressä yksi paljas jalka.'],
      [12,14,'Jäljet','Saappaan pohja. Sen alta pilkottaa punaisen kalan pyrstö. Kumpaa jälkeä seuraat?',['Suden','Paljaan jalan'],1],
      [6,5,'Avanto','Jään alta koputetaan. Jos lyöt keskelle, jää romahtaa hänen päälleen.',['Murra reuna','Lyö keskelle'],0],
      [17,11,'Vedä','Poika vetää sinutkin polvillesi. ”Se piti minua pinnalla.” Susi ravistelee vettä turkistaan.'],
      [6,20,'Sido','Solmit saappaan pojalle. Susi jää odottamaan toista kenkää. Poika nauraa ensimmäisen kerran.'],
      [12,29,'Aune','Aune: Luulin, että susi puri siiman poikki. Se yritti vetää meidät molemmat ylös. Ota avain.']
    ]},
    {name:'Ilpo',stake:'Pysäytä sortuva silta',iron:12,echo:'Ilpo kiilaa raon auki omalla vasarallaan.',steps:[
      [23,29,'Ilpo','Minä osaan rikkoa. Siksi Louhi pani yhden lukon minun vastuulleni. Auta korjaamaan silta ennen kuin lapset palaavat.'],
      [29,20,'Tue','Köysi kiristyy joka askeleella. Jos katkaiset sen nyt, kansi putoaa.',['Katkaise','Tue kannatin'],1],
      [23,11,'Kiila','Lännen kiila on märkää koivua. Itä on kuiva. Ilpo huutaa: ”Kuiva puu paisuu vedessä!”'],
      [29,5,'Valitse','Millä lukitset liitoksen sateella?',['Kuivalla kiilalla','Märällä kiilalla'],0],
      [18,14,'Kiristä','Kun väännät vipua, kuulet kannen alta: ”Älä vielä!”'],
      [29,24,'Irrota','Lapsen hiha on jäänyt pulttiin. Pidät siltaa olallasi, kunnes hän pääsee irti.'],
      [23,29,'Ilpo','Ilpo: Puolet kylästä ehti jo yli. Tällä kertaa kuulin, kun joku käski odottaa. Tässä avain.']
    ]},
    {name:'Meri',stake:'Palauta sumukellojen varoitus',iron:9,echo:'Meri käärii kellon kieleen villaa. Kuulet hengityksen.',steps:[
      [17,24,'Meri','Louhi luotti korviini. Veneet ajavat nyt karille, jos kello vastaa laululla. Muista merkit: matala, korkea, kaksi lyhyttä.'],
      [29,14,'Soita','Ensimmäinen merkki varoittaa sumusta.',['Matala','Korkea'],0],
      [18,5,'Soita','Toinen kertoo, että vene voi kääntyä.',['Matala','Korkea'],1],
      [6,14,'Soita','Kolmas ohjaa kotisatamaan.',['Kaksi lyhyttä','Yksi pitkä'],0],
      [18,20,'Kuuntele','Veneet kääntyvät. Neljäs kello soi itsestään. Se toistaa sinun nimeäsi.'],
      [29,29,'Vaienna','Miten vastaat nimellesi?',['Laulan mukana','Kiedon kielen villaan'],1],
      [17,24,'Meri','Meri: Tuon veneen perässä seisoo isäni. Hän pääsi kotiin kuulematta nimeään. Avain on sinun.']
    ]},
    {name:'Vilja',stake:'Pelasta siemenvilja hallalta',iron:12,echo:'Viljan jyvä vierii rakoon. Ennen kuin se katoaa, siitä pistää vihreä kärki.',steps:[
      [9,20,'Vilja','Louhi uskoi minulle aamun, koska tiedän, milloin ei pidä kylvää. Jyvät itävät kellarissa. Halla tappaa oraat.'],
      [6,29,'Tutki','Kellarin katossa kiiltää jäätä, lattia höyryää. Mistä päästät kuuman ilman ulos?',['Katosta','Lattiasta'],0],
      [18,22,'Avaa','Vedät luukun auki. Höyry jättää seinään kädenjäljen. Joku on jo yrittänyt tätä.'],
      [29,11,'Kaiva','Lumen alta löytyy kolme lyhdettä. Korret ovat kuivat, mutta tähkät homeessa.'],
      [17,5,'Peitä','Mitä levität versojen suojaksi?',['Homeiset tähkät','Kuivat korret'],1],
      [6,11,'Tarkista','Verson päässä on pisara. Se ei jäädy. Kädenjäljen alta paljastuu nimi: Päivätär.'],
      [9,20,'Vilja','Vilja: Hän opetti minua kylvämään. Minä lukitsin hänet. Sano, että ensimmäinen oras selvisi.']
    ]},
    {name:'Otava',stake:'Selvitä yövahdin valhe',iron:9,echo:'Otava piirtää nokeen viivan jokaisesta meistä.',steps:[
      [26,20,'Otava','Louhi antoi avaimen kylän nuorimmalle. Minun on elettävä pisimpään sen kanssa. Vahti väittää, ettei kiven alla ole ketään.'],
      [31,30,'Laske','Vartijankopissa on yksi vuode, kaksi kuppia. Toisen pohjaan on piirretty aurinko.'],
      [20,16,'Kysele','Vahti: Toinen kuppi on koiralle. Se juo kylmää vettä.'],
      [8,4,'Tunnustele','Kuppi polttaa sormia. Reunassa on hunajaa. Mitä koira muka joi?',['Kylmää vettä','Kuumaa simaa'],0],
      [15,9,'Kuulustele','Mikä paljastaa valheen?',['Vuode','Kuuma kuppi'],1],
      [27,4,'Kuule','Vahti: Vien hänelle simaa hiushalkeamasta. Lupasin, etten kerro. Muuten joku avaisi oven laululle.'],
      [26,20,'Otava','Otava: Pidä lupaus. Älä avaa ovea kokonaan. Ota avain ja kysy häneltä itseltään.']
    ]}
  ];
  const group=Saga.branches(9,paths,3,1);
  const point=s=>Land.point({area:s.area,x:CELL*s.x,z:CELL*s.z});
  const spot=(id,x,z,label,active,place=area)=>({id,x:x+.5,z:z+.5,label,active,area:place});
  const knock=spot('koputus',17,32,'Koputa',g=>g.chapter===9 && !g.q);
  const gate=spot('lukko',18,2,'Avaa',g=>g.chapter===9 && g.q===2);
  const crack=spot('rako',12,3,'Kuuntele',g=>g.chapter===9 && g.q>=4,nest);
  const spots=[knock,gate,crack];
  paths.forEach((p,i)=>{
    p.targets=p.steps.map(([x,z,label,text,options,right],j)=>{
      const s=spot('key'+i+'_'+j,x,z,label,g=>(g.chapter>9 || g.q>0) && group.stage(g,i)===j);
      Object.assign(s,{i,j,text,options,right});
      spots.push(s);
      return s;
    });
  });
  const byId=new Map(spots.map(s=>[s.id,s]));
  const next=(g,i)=>paths[i].targets[group.stage(g,i)];
  function focus(g) {
    if(g.chapter!==9 || !g.q) return;
    if(g.thread!==undefined && next(g,g.thread)) return g.thread;
    if(g.q!==1) return;
    const active=paths.findIndex((p,i)=>group.stage(g,i) && next(g,i));
    return active>=0?active:paths.findIndex((p,i)=>next(g,i));
  }
  function objective(g) {
    const i=focus(g);
    if(i!==undefined) return next(g,i);
    return [knock,null,gate,null,crack][g.q];
  }
  const goals=['Vastaa koputukseen','Auta kolmea · Tehtävät','Vie avaimet pohjoiseen','Rautakotka · seuraa ja iske läheltä',
    'Kuuntele kallion raosta','Kuun talo tulossa · auta kylää tai tutki'];
  const mask=g=>paths.reduce((m,p,i)=>group.complete(g,i)?m|1<<i:m,0);
  function valid(b,q) {
    const v=b.branches?.[9];
    if(!Array.isArray(v) || v.length!==paths.length || !v.every((s,i)=>Number.isInteger(s) && s>=0 && s<=paths[i].steps.length)) return false;
    const g={heroes:[{path:b}]};
    if(!q && v.some(Boolean) || (q>=2)!==(group.count(g)>=3)) return false;
    const m=b.witnesses;
    return q<5?m===undefined:Number.isInteger(m) && m>0 && m<=31 && (m&mask(g))===m && paths.filter((_,i)=>m&1<<i).length>=3;
  }
  return {areas,goals,paths,spots,group,next,objective,valid,errands:[],last:5,bossStep:3,boss:'salpa',
    enemies:{salpa:{...KIND.hirvi,name:'Rautakotka',ai:'salpa',exposed:true,see:38,hp:740,dmg:15,call:['rattle',.8]}},
    letters:{D:'susi',U:'halla',K:'kanto',B:'salpa'},
    init(b){ (b.branches??={})[9]=paths.map(()=>0); },
    caption(g){
      if(g.q && Land.here(g)===area) {
        const h=g.heroes[0];
        for(const [j,p] of paths.entries()) {
          if(group.stage(g,j)) continue;
          const at=point(p.targets[0]);
          if(Math.hypot(h.x-at.x,h.z-at.z)<6) return p.name+' · '+p.stake+' · avain + '+p.iron+' rautaa';
        }
      }
      const i=focus(g);
      if(i===undefined) return goals[g.q];
      const p=paths[i],s=next(g,i);
      return group.count(g)+'/3 · '+p.name+' · '+(s.j?s.label:p.stake);
    },
    target(g) {
      const t=objective(g);
      if(t) return point(t);
      if(g.q===3) return g.foes.find(f=>f.kind==='salpa')||{x:mid(51),z:mid(-407)};
    },
    prompt:id=>byId.get(id),
    answer(id,finish) {
      const s=byId.get(id);
      return s?.options?finish===id+':'+s.right:finish===id;
    },
    talk(id,g) {
      const s=byId.get(id);
      if(s===knock) return [
        'Koputat. Kaksi nopeaa, yksi hidas. Tauko. Kiven alta vastataan samalla tavalla.',
        'Päivätär: Minä elän. Älä avaa vielä! Laulu seisoo ovella ja odottaa, että vien sen kotiisi.',
        'Louhi jakoi viisi avainta. Kolmella saat raon. Auta ketä tahdot. Valitse seurattava Tehtävistä.',
        'Aune etsii veljeään, Ilpo tukee siltaa, Meri ohjaa veneitä, Vilja suojaa oraita ja Otava tutkii valhetta. Saat joka avaimesta rautaa ja kokemusta.'
      ].map(t=>['',t]);
      if(s===gate) return [
        ['','Kolme lukkoa loksahtaa. Neljäs levittää siipensä.'],
        ['','Ilpo: Kotka ampuu kolme sulkaa. Väistä sivuun, seuraa sitä orrelta toiselle ja iske läheltä. Kaukaa rauta ei murru.']
      ];
      if(s===crack) {
        const present=g.heroes[0].path.witnesses??mask(g);
        return ['Viimeinen salpa antaa periksi sormen leveyden. Kallio pysyy kiinni.',
          ...paths.filter((_,i)=>present&1<<i).map(p=>p.echo),
          'Louhi: Kokeilin kerran aamunkoittoa yhden tuvan ikkunaan. Kehto keinui vielä, kun äiti ei enää muistanut lastaan.',
          'Louhi: Peitin ikkunan. Äiti alkoi itkeä. Silloin tiesin, että hän muisti. Sinä yönä suljin päivän ja kuun.',
          'Päivätär: Minä pyysin häntä sulkemaan. En pyytänyt häntä unohtamaan minua.',
          'Päivätär: Sisareni kutoo Kuun talossa kangasta, jonka läpi valo mahtuu, mutta laulu ei. Kysy, onko se valmis.',
          'Luku 9 päättyy. Kuun talo avautuu seuraavassa luvussa. Voit auttaa loput kyläläiset tai tutkia vanhoja maita.'
        ].map(t=>['',t]);
      }
      const p=paths[s.i];
      return [['',s.text],...(!s.j?[['',p.stake+' · avain, '+p.iron+' rautaa ja kokemusta.']]:[])];
    },
    heard(g,id) {
      const s=byId.get(id);
      if(!s?.active(g)) return false;
      if(s===knock || s===gate) { g.q++; return true; }
      if(s===crack) {
        if(g.q!==4) return false;
        g.heroes[0].path.witnesses=mask(g);
        g.q++;
        return true;
      }
      return group.advance(g,s.i,s.j);
    }
  };
});
