'use strict';
Chapters.add(12,()=>{
  const area='12:aamu';
  const steps=[],spots=[];
  function add(x,z,action,label,...lines) {
    const q=steps.length;
    const s={area,x:x+.5,z:z+.5,q,action,label,lines,id:action==='choose'?'aamu':'valo'+q,
      active:g=>g.chapter===12 && g.q===q};
    steps.push(s);
    if(action==='talk'||action==='choose') spots.push(s);
  }
  add(35,76,'talk','Paulan käsi',
    'Paula painaa kämmenensä rakoon. Palanut viiva jatkuu kiveen. Sen päästä haarautuu kolme jäätynyttä suonta.',
    'Siviä sitoo kipinän luistimeesi. ”Vedä sillä viiva avaimelta toiselle. Lyö jää irti. Älä päästä tulta sammumaan.”',
    'Jäällä vauhti sytyttää liekin. Toinen kulkija vierellä pitää sen lämpimänä.');
  add(6,70,'hit','Lyö jää avaimesta','Ensimmäinen avain kääntyy. Kivi huokaa.');
  add(63,64,'glide','Liu’u liekki kirkkaana','Toinen avain pyörähtää itsestään!');
  add(12,56,'hit','Lyö viimeinen lukko','Kallio halkeaa ylhäältä alas. Jokin valkoinen valuu ulos.');
  add(36,51,'talk','Avaa kallio',
    'Se on kangasta. Kuutar on ommellut sen kiinni kallion sisäpuolelle. Saumassa on kynnen mentävä aukko.',
    'Aukosta pistää esiin etusormi. Paula tarttuu siihen. Kaksi naista nauraa eri puolin kangasta.',
    'Kuutar: Auta Paulaa. Kierrä värttinä kultapisteiden kautta. Niin saamme langan, joka pitää aukon auki.');
  add(64,46,'spin','Kehrää langan pää','Paula vetää. Aukosta näkyy ensimmäinen silmä.');
  add(28,36,'hit','Lyö sukkula irti','Sukkula lentää käteesi. Siihen on kaiverrettu lapsen nimi.');
  add(6,46,'spin','Kehrää toinen reuna','Nyt näet kokonaiset kasvot. Ne ovat sinun.');
  add(38,28,'talk','Kuuntele omaa suutasi',
    'Kasvot avaavat suunsa. Kuuluu kolme koputusta. Sitten oma äänesi pyytää: ”Sano, että minäkin olin täällä.”',
    'Louhi: Laulu lainaa niiden suita, joiden nimet on unohdettu. Se tahtoo tulla muistetuksi. Se tekee itselleen tilaa.',
    'Katsot sukkulaa. Siinä luki äsken jotakin.',
    'Väistä punaisen säkeen läpi. Kun se matkii sinua, pysähdy siniseen kehään. Älä vastaa.');
  add(65,20,'roll','Väistä säkeen läpi','Säe jatkaa matkaa ilman sinua.');
  add(34,8,'hush','Vaikene kehässä','Hiljaisuudessa kuulet pienen äänen. ”Äiti?”');
  add(6,24,'roll','Väistä oma äänesi','Laulu vetää kasvoiltasi suun. Kankaan takana itketään.');
  add(27,14,'talk','Äiti ja lapsi',
    'Louhi taluttaa paikalle äidin. Lapsi tuntee tämän askelista. Äiti ottaa vierasta lasta kädestä.',
    'Päivätär: Minä pyysin Louhea sulkemaan kallion. En tiennyt, ettei pimeässä kasva mikään.',
    'Paula: Koetetaan molempia. Minulla on kuusi suuta ruokittavana ja kuusi nimeä muistettavana.');
  add(62,34,'spin','Puno tiheä verkko','Pehmeä valo hiipii tupiin. Laulu jää verkkoon.');
  add(10,36,'hush','Kuuntele pellolla','Äiti muistaa uuden nimen aamulla. Ruis ei jaksa nousta.');
  add(53,12,'hit','Lyö koesolmu auki','Korsi kohoaa! Lapsi huutaa nimeään. Kaiku vastaa äidin äänellä.');
  add(12,7,'roll','Väistä kaiku','Paula vetää langan kiinni. Yhden hengenvedon ajan hänellä oli viisi lasta.');
  add(36,5,'choose','Päivätär',
    'Päivätär astuu ulos. Aurinko mahtuu hänen kämmenelleen. ”Minä en päätä toista kertaa kaikkien puolesta.”',
    'Kuutar: Jätä verkkoni, niin laulu ei kulje. Puolivalossa vilja ei kypsy.',
    'Paula: Tai avaa se. Silloin saamme leipää. Ja joka aamu lasken lapseni.');
  const last=steps.length;
  spots.push({...steps[last-1],id:'muisto',label:'Muista aamu',active:g=>!!g.sun});
  const endings=[
    {label:'Täysi valo · laulu voi palata',lines:[
      'Vedät langasta. Yön mittainen kangas purkautuu yhdeksi kultaiseksi hiukseksi.',
      'Päivätär nousee pellon ylle. Kyläläiset kääntävät maan. Ensimmäinen kiuru laulaa ihmisen suulla.',
      'Paula laskee viiteen. Hän aloittaa alusta. Kuudes on pöydän alla, kädet korvilla.',
      'Kuutar kutoo verhot joka ikkunaan. Louhi valvoo ensimmäisen yön lasten vuoteiden välissä.']},
    {label:'Puolivalo · vilja ei kypsy',lines:[
      'Solmit langan. Päivätär nostaa verkon taivaalle. Jokainen silmä syttyy, hiljaa kuin lumi.',
      'Paula luettelee kuusi nimeä. Kuusi ääntä vastaa. Seitsemäs ääni jää verkon taakse.',
      'Kyläläiset jakavat viimeisen rukiin. Louhi hakkaa avantoa, kunnes Paula näyttää, miten se pidetään auki.',
      'Kuutar antaa värttinän Paulalle. Päivätär istuu rannalla ja opettelee perkaamaan muikkuja.']}
  ];
  for(const e of endings) e.lines.push('Lapsi puhaltaa purut sukkulasta. Nimen alla on toinenkin nimi.',
    'Sukkulasta tihkuu pihkaa. Se tuoksuu Tapion metsältä. Seuraa tuoksua pohjoiseen.');
  const errands=[
    {type:'tracks',slot:1,giver:{area,x:32.5,z:52.5,name:'Äiti'},
      name:'Askeleet',story:'En tunne hänen kasvojaan. Näytä, miten pieni hän oli.',
      targets:[{area,x:21.5,z:46.5,label:'Mittaa jalanjälki'},{area,x:9.5,z:29.5,label:'Sovita pientä kenkää'}],
      end:'Kenkä on jo pieni. Äiti riisuu omansa ja täyttää kärjet heinällä.',reward:'Heinäkenkä'},
    {type:'deliver',slot:2,giver:{area,x:40.5,z:7.5,name:'Paulan nuorin'},
      name:'Kuudes nimi',story:'Opettelin kirjoittamaan nimeni. Vietkö sen äidin veneeseen?',
      targets:[{area,x:57.5,z:55.5,label:'Pujota tuohi airon alle'}],
      end:'Airon alla on viisi muutakin tuohta. Jokaisessa lukee myös Paula.',reward:'Tuohisormus'}
  ];
  // Keep the crossing, every leg of the weave and the errands clear of trunks.
  const trail=new Set();
  function clear(x,z,r) {
    for(let i=-r;i<=r;i++) for(let j=-r;j<=r;j++) trail.add((Math.floor(z)+j)*72+Math.floor(x)+i);
  }
  for(const [i,s] of steps.entries()) {
    const from=steps[i-1]||s;
    for(let j=0;j<=70;j++) clear(from.x+(s.x-from.x)*j/70,from.z+(s.z-from.z)*j/70,1);
    clear(s.x,s.z,s.action==='spin'?3:2);
  }
  for(const e of errands) for(const t of [e.giver,...e.targets]) clear(t.x,t.z,2);
  const map=Array.from({length:80},(_,z)=>Array.from({length:72},(_,x)=>{
    if(z<4 && (x===35 || x===36)) return ',';
    if(z>=78 && (x===35 || x===36)) return ',';
    if(x<2 || x>69 || z<2 || z>=78) return z>52?'o':'#';
    if(x===35 && [74,49,8].includes(z)) return 'F';
    if(z>52) return '=';
    if(x>6 && x<65 && z>4 && Math.abs(x-35)>1 && !trail.has(z*72+x)) {
      const n=(x*137+z*79+x*z*23)%101;
      if(n<21) return n<10?'#':n<17?'b':'o';
      if(n===77 && z<26) return 'H';
    }
    if([3,68].includes(x) && z%7===0) return 'W';
    if([4,67].includes(x) && z%8===0) return 'b';
    if(z===3 && x%9===0) return 'H';
    return Math.abs(x-35-9*Math.sin(z*.18))<1.6 || z%16===0?',':'.';
  }).join(''));
  const point=s=>Land.point({area,x:s.x*CELL,z:s.z*CELL});
  const goals=steps.map(s=>s.label).concat('Seuraa pihkan tuoksua pohjoiseen');
  function target(g) {
    const s=steps[g.q];
    if(!s) return Land.entry(13);
    const p=point(s);
    if(s.action==='spin') {
      const a=(g.heroes[0].turns||0)*Math.PI/2;
      p.x+=4*Math.sin(a); p.z+=4*Math.cos(a);
    }
    return p;
  }
  function strikeTarget(g) {
    const s=steps[g.q];
    if(s?.action!=='hit') return;
    const t=point(s),h=g.heroes[0];
    if(Math.hypot(h.x-t.x,h.z-t.z)<4) return t;
  }
  function contact(p,x,z,reach) {
    const t=strikeTarget(p.g);
    if(!t || Math.hypot(x-t.x,z-t.z)>reach+.95) return false;
    p.knot=true;
    return true;
  }
  function play(p,dt,together) {
    const {g,h,origin}=p,s=steps[g.q];
    if(!s) return false;
    const speed=Math.hypot(origin.x-h.x,origin.z-h.z)/dt;
    h.flame=together?110:speed>6?100:speed>0?55:20;
    const t=target(g);
    if(Math.hypot(t.x-h.x,t.z-h.z)>(together?2.9:2.25)) {
      p.quiet=0;
      return false;
    }
    switch(s.action) {
      case 'spin':
        if(!speed) return false;
        h.turns=(h.turns||0)+1;
        if(h.turns<5) return false;
        delete h.turns;
        break;
      case 'hush':
        p.quiet=speed || h.swing>0 || h.dodge?0:(p.quiet||0)+dt;
        if(p.quiet<1.4) return false;
        p.quiet=0;
        break;
      case 'glide': if(speed<4 || h.flame<90) return false; break;
      case 'hit': if(!p.knot) return false; break;
      case 'roll':
        if(!h.dodge || !speed) {
          if(speed && Math.hypot(t.x-h.x,t.z-h.z)<1.1) hurtHero(g,h,34,0,0);
          return false;
        }
        break;
      default:return false;
    }
    return true;
  }
  function finish({g}) {
    g.fx.push(['hint',steps[g.q++].lines[0]]);
  }
  return {areas:{aamu:{name:'Aamun laakso',theme:'dawn',map}},goals,spots,steps,errands,last,endings,
    enemies:{},letters:{W:'susi'},target,point,play,finish,strikeTarget,contact,
    live:g=>steps[g.q]?.action==='spin',
    caption(g) {
      if(Land.here(g)==='9:piha' && g.thread!==undefined && Chapters.get(9)?.next(g,g.thread))
        return Chapters.get(9).caption(g);
      const h=g.heroes[0];
      return (h.paired?'⚭ ':'')+goals[g.q]+(steps[g.q]?.action==='spin'?' '+(h.turns||0)+'/5':'');
    },
    talk(id,g) {
      if(id==='muisto') return endings[g.sun-1].lines.map(t=>['',t]);
      const s=spots.find(s=>s.id===id),lines=[...s.lines];
      if(!s.q) {
        const mask=g.heroes[0].path.witnesses;
        const hands=['Aune vetää siimasta','Ilpo iskee vasaralla','Meri vaimentaa kellon','Vilja kiilaa salvan jyvällä','Otava merkitsee raon noella'];
        lines.splice(1,0,hands.filter((_,i)=>mask&1<<i).join('. ')+'.');
      }
      if(s===spots[1]) {
        const {branches,witnesses}=g.heroes[0].path;
        const late=['Aune','Ilpo','Meri','Vilja','Otava'].filter((_,i)=>branches[9][i]===7 && !(witnesses&1<<i));
        if(late.length) lines.unshift(late.join(' ja ')+(late.length===1?' tarttuu':' tarttuvat')+' nyt avuksi kankaan helmaan.');
      }
      if(s===spots[2]) lines.splice(2,0,['',
        'Muistat langan, jonka Lyyli veti kintaasta. Annoit Lyylin mennä. Laulu ei saa päättää, minne.',
        '”Kenen talo tuo oli?” Lyyli kysyi kotimatkalla. Nyt et muista edes talon väriä.',
        'Kuulet Lyylin oman äänen laulun alta. ”Minä valitsen.” Sinä väistyt sen tieltä.'][g.first]);
      if(s===spots[3]) lines.unshift(g.mill===1?'Sammon vartijoita voi vaihtaa. Kuka vartioisi jokaista ikkunaa?':'Sampo jäi kallioon. Sieltä ei tule leipää.');
      return lines.map(t=>['',t]);
    },
    answer:(id,finish)=>id===finish && id!=='aamu',
    heard(g,id) {
      const s=steps[g.q];
      if(s?.action!=='talk' || s.id!==id) return false;
      g.heroes[0].path.iron+=9;
      gain(g,g.heroes[0],Math.round(Saga.growth(12).xp*.24));
      g.q++;
      return true;
    }
  };
});
