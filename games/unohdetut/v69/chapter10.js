'use strict';
Chapters.add(10,()=>{
  const road='10:tie', hall='10:pirtti';
  const map=Array.from({length:40},(_,z)=>Array.from({length:36},(_,x)=>{
    if(!z || z>=38) return x===17 || x===18?',':'#';
    if(x<3 || x>32) return '~';
    if(x===17 && [4,20,35].includes(z)) return 'F';
    if([10,24].includes(z) && (x<16 || x>19)) return [6,12,23,29].includes(x)?'=':'~';
    if([9,26].includes(x) && [6,15,28,34].includes(z)) return 'o';
    if([6,29].includes(x) && [8,17,27,34].includes(z)) return z===17?'U':'D';
    if([13,22].includes(x) && [12,30].includes(z)) return 'T';
    return [6,12,17,18,23,29].includes(x)||[5,14,20,29,35].includes(z)?',':'.';
  }).join(''));
  const areas={
    tie:{name:'Lyhtysuo',theme:'moon',map},
    pirtti:{name:'Kuun pirtti',theme:'moon',map:Array.from({length:16},(_,z)=>
      !z?'###########,,###########':z>=14?'##########.,,.##########':
      z===7?'###....,,,,B,,,,.....###':'###........,,........###')}
  };
  const errands=[
    {type:'tracks',slot:1,giver:{area:road,x:8.5,z:32.5,name:'Taimin isä'},
      name:'Yksi nykäisy',story:'Lapseni lähti suolle. Sidoin vyöni hänen lankaansa. Minne se johtaa?',
      targets:[{area:road,x:4.5,z:29.5,label:'Seuraa punaista kuitua'},
        {area:road,x:15.5,z:26.5,label:'Etsi langan solmu'}],
      end:'Yksi nykäisy. Taimi vastasi!',reward:'Punavyö'},
    {type:'deliver',slot:2,giver:{area:road,x:27.5,z:16.5,name:'Laiturivahti'},
      name:'Varjo vailla paria',story:'Yksi varjo jäi rannalle. Vie sille tämä kenkä. Ehkä se löytää omistajansa.',
      targets:[{area:road,x:4.5,z:12.5,label:'Vie kenkä varjolle'}],
      end:'Katso! Märät askeleet vievät kotiin.',reward:'Rannan helmi'}
  ];
  const steps=[];
  function add(x,z,label,action,...lines) {
    const q=steps.length;
    steps.push({q,id:'kuu'+q,x:x+.5,z:z+.5,label,action,lines,area:road,
      active:g=>g.chapter===10 && g.q===q});
  }
  const lamp=(x,z,name,hint)=>add(x,z,'Sytytä '+name+' · lyö','lamp',hint);
  const meet=(x,z,name,...lines)=>add(x,z,name,'talk',...lines);
  meet(17,36,'Ota tuli',
    'Päivätär puhaltaa rakoon. Peukalosi päähän jää pieni kultainen liekki.',
    'Matka syö valoa. Nuotio, lyhty ja toinen kulkija kirkastavat sitä.',
    'Suolla huudetaan: ”Älä vedä langasta!” Sytytä tien lyhdyt lyömällä. Jos tuli hiipuu, pysähdy hetkeksi.');
  lamp(12,31,'rantalyhty','Valossa näkyy punainen lanka. Se kiertyy lapsen ranteen ympäri.');
  add(6,36,'Etsi langan pää valossa','reveal','Lanka on lämmin. Se kiristyy joka lyönnillä.');
  add(18,28,'Väistä silmukan läpi','roll','Silmukka aukeaa. Lapsi vetää sinut sivuun.');
  meet(29,35,'Taimi','Taimi: Äiti meni Kuun taloon kutomaan. Minä sidoin langan häneen, ettei hän eksyisi.',
    'Taimi: Kun naru nykäisi, vedin takaisin. Nyt hän ei voi liikuttaa käsiään. Leikkaa se minun päästäni.');
  add(23,26,'Katkaise punainen lanka · lyö','hit','Sormiisi jää kaksi päätä. Toinen valuu suohon.');
  add(12,34,'Näytä toinen pää valossa','reveal','Toinen pää liikkuu! Se piirtää suohon kirjaimia.');
  add(6,26,'Peitä liekki · seiso 2 s','hide','Pimeässä kirjaimet hohtavat: ÄLÄ PÄÄSTÄ IRTI.');
  add(17,31,'Vedä lanka sillalle · väistä','roll','Vedät kutojan ylös suosta. Ranteessa on vielä toinen solmu.');
  add(29,28,'Murra käärmesolmu · lyö','hit','Solmu sihahtaa. Äiti ottaa ensimmäisen askeleen itse.');
  meet(18,25,'Siviä','Siviä: Luulin, että tyttö veti minua alas. Hänen lankansa pitikin pääni pinnalla.',
    'Taimi: Ensi kerralla sovitaan, mitä yksi nykäisy tarkoittaa.',
    'Siviä: Kuutar purkaa joka yö kaiken, mitä kudomme. Vie hänelle tämä langanpää. · 12 rautaa');
  lamp(6,21,'siltalyhty','Joku soutaa suolla. Airo kolahtaa kuivaan maahan.');
  meet(23,18,'Soutaja','Unto: En saa venettä irti. Näetkö rannalla ihmisiä? Minä näen vain heidän varjonsa.',
    'Unto: Vie valo paalulta toiselle. Jos varjo jää, siellä on ihminen.');
  add(29,23,'Valaise itäpaalu','reveal','Yksi varjo katoaa. Vene kallistuu länteen.');
  add(12,15,'Valaise länsipaalu','reveal','Varjo tarttuu saappaaseesi. Sen alla on kenkäpari.');
  add(6,22,'Irrota köli · väistä','roll','Vene liukuu eteenpäin, mutta kukaan ei nouse kyytiin.');
  add(18,13,'Koputa pohjaan · lyö','hit','Kaksi koputusta vastaa pohjan alta.');
  add(29,20,'Sammuta kajastus · seiso 2 s','hide','Pohjan alta näkyy pieniä sormia. Vene on nurin!');
  add(12,22,'Nosta laitaa · lyö','hit','Vesi ryöppyää veneestä. Matkustajat pitävät vieläkin kiinni penkistä.');
  add(6,13,'Vie valo kuiville','reveal','Lapset seuraavat valoa. Yksi palaa hakemaan kenkäparia.');
  meet(23,21,'Unto','Unto: Soudin koko yön oman veneeni pohjalla. En kuullut heitä, kun kangas oli välissä.',
    'Unto: Ota tilkku. Sen alla ei kuulu mitään. Ei edes itku. · 12 rautaa');
  lamp(29,12,'venelyhty','Tilkku ei päästä läpi edes lyhdyn valoa.');
  meet(12,7,'Sukkula','Sukkula kolisee tyhjässä kangaspuussa. Sen kyljessä lukee: ”Kokeile ennen kuin viet sisään.”',
    'Kiinnität Unton tilkun koepuihin. Vedä loimi kolmen koukun kautta.');
  add(6,3,'Iske ensimmäinen koukku','hit','Tilkku kiristyy. Valo ei läpäise sitä.');
  add(18,9,'Pujahda loimen ali · väistä','roll','Loimen alla kuuluu oma hengityksesi. Toinen lanka on ontto.');
  add(29,4,'Iske viimeinen koukku','hit','Kangas on suora. Kokeile sitä liekkiä vasten.');
  add(12,13,'Valaise nurja puoli','reveal','Kankaassa ei ole yhtään reikää. Päivä ei koskaan nousisi.');
  add(6,6,'Etsi sauma · seiso 2 s','hide','Kun peität tulen, yksi lanka hehkuu. Se palaa omalla tulellaan.');
  add(23,3,'Irrota hehkuva lanka · lyö','hit','Lanka sammuu heti irti päästyään. Se oli lainavaloa.');
  add(29,9,'Vie Siviän lanka valoon','reveal','Tuoreeseen lankaan jää liekin kuva. Tarvitaan myös tuore tuli.');
  lamp(12,4,'ovilyhty','Ovi avautuu. Kuutar on istunut koko yön sen takana.');
  meet(18,2,'Kuutar','Kuutar: Kysyikö siskoni, onko se valmis? Sanoin hänelle jo talvella, että on.',
    'Näytät tilkkua. Kuutar panee kätensä sen taakse. Et näe edes sormien ääriviivoja.',
    'Kuutar: Minä kuulin sen äidin itkun. En uskalla jättää yhtään rakoa. Siksi puran kaiken aamulla.',
    'Ojennat Siviän langan. Kuutar: Uusi tuli! Sellainen, joka ei vielä tunne laulua.',
    'Kuutar: Nielu varasti palkeet. Kun se imaisee, väistä juuri ennen iskua. Lyö varastetulla valolla.');
  const bossStep=steps.length;
  areas.pirtti.requires=bossStep;
  add(11,7,'Nielu · väistä imaisu','fight');
  meet(11,3,'Paina palkeita','Palkeet huokaavat. Siviän lanka syttyy, ja kankaan läpi putoaa lämmin valopilkku. Laulua ei kuulu.',
    'Kuutar: Sano hänelle, ettei se ole valmis. Sano tällä kertaa totta.',
    'Ensimmäinen uusi kipinä vierii kynnyksen yli. Se pomppaa jäälle. Järven alla kääntyy jokin venettä suurempi.',
    'Luku 10 päättyy. Seuraa kipinää pohjoiseen. Voit palata Varjokylään auttamaan muita.');
  for(const s of steps.slice(bossStep)) s.area=hall;
  const spots=steps.filter(s=>s.action==='talk'), lamps=steps.filter(s=>s.action==='lamp');
  const goals=steps.map(s=>s.label).concat('Kipinä järvellä · pohjoiseen');
  const point=s=>Land.point({area:s.area,x:s.x*CELL,z:s.z*CELL});
  const bright=s=>s.action==='lamp' || s.action==='reveal';
  function cue(g) {
    const s=steps[g.q];
    if(s && bright(s) && g.heroes[0].flame<55 && Saga.near(g,s)) return 'Pysähdy · anna liekin kasvaa';
    if(g.q===bossStep && Land.here(g)===hall && !g.foes.some(f=>f.kind==='nielu')) return 'Nielu palaa · odota ovella';
  }
  function advance(g,s) {
    if(!s?.active(g)) return false;
    if(s.label==='Siviä' || s.label==='Unto') {
      g.heroes[0].path.iron+=12;
      gain(g,g.heroes[0],Math.round(Saga.growth(10).xp*.18));
    }
    g.q++;
    return true;
  }
  function play(p,dt,together) {
    const {h,g,origin}=p, s=steps[g.q];
    const distance=Math.hypot(origin.x-h.x,origin.z-h.z);
    const near=s=>Saga.near(g,s);
    const calm=!distance && !h.dodge && !h.hurt && !h.move && h.swing<=0;
    p.still=calm?(p.still||0)+dt:0;
    const onRoad=Land.here(g)===road;
    if(h.gleam && (onRoad || !g.foes.some(f=>f.kind==='nielu' && f.st==='rest'))) delete h.gleam;
    const fuel=onRoad && (p.still>=1.5 || [4,20,35].some(z=>Math.hypot(h.x-mid(51),h.z-mid(z-454))<3) ||
      lamps.some(l=>g.q>l.q && near(l)));
    p.oil=fuel?100:Math.max(0,(p.oil??100)-distance*(together?.65:1.55));
    const hiding=s?.action==='hide' && near(s) && calm;
    if(together) h.paired=true;
    else delete h.paired;
    h.flame=h.gleam?125:hiding?5:Math.round(15+.85*p.oil)+(together?30:0);
    if(!s || !onRoad || !near(s) || bright(s) && h.flame<55) return false;
    const done=s.action==='roll'?h.dodge>0 && distance>0:
      s.action==='hide'?hiding && p.still>=2-1e-9:
      s.action==='reveal' || (s.action==='lamp' || s.action==='hit') && h.swing>0;
    if(!done || !advance(g,s)) return false;
    if(s.action==='lamp') {
      p.oil=100;
      h.flame=together?130:100;
    }
    g.fx.push(['hint',s.lines[0]]);
    return true;
  }
  return {areas,goals,spots,steps,lamps,point,play,errands,last:steps.length,bossStep,boss:'nielu',
    enemies:{nielu:{...KIND.hirvi,name:'Nielu',ai:'nielu',exposed:true,see:32,hp:470,dmg:17}},
    letters:{D:'susi',U:'halla',T:'kanto',B:'nielu'},
    target(g) {
      const s=steps[g.q];
      if(g.chapter===10 && g.q===steps.length) return Land.entry(11);
      if(g.q===bossStep) return g.foes.find(f=>f.kind==='nielu')||{x:mid(51),z:mid(-458)};
      return s && point(s);
    },
    live:g=>!!cue(g),
    caption(g) {
      if(Land.here(g)==='9:piha' && g.thread!==undefined && Chapters.get(9)?.next(g,g.thread))
        return Chapters.get(9).caption(g);
      return cue(g)??goals[g.q];
    },
    talk(id){return spots.find(s=>s.id===id).lines.map(t=>['',t]);},
    answer:(id,finish)=>id===finish,
    heard(g,id){return advance(g,spots.find(s=>s.id===id));}
  };
});
