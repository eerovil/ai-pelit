'use strict';
Chapters.add(11,()=>{
  const area='11:selka';
  const map=Array.from({length:54},(_,z)=>Array.from({length:54},(_,x)=>{
    if(x===26 && (z===49 || z===3)) return 'F';
    if(z<2 && (x===26 || x===27)) return ',';
    if(z>=52 && (x===26 || x===27)) return ',';
    if(x<2 || x>51 || z<2 || z>51) return z<2?'o':'~';
    return '=';
  }).join(''));
  const areas={selka:{name:'Hauen selkä',theme:'lake',map}};
  const errands=[
    {type:'tracks',slot:1,giver:{area,x:23.5,z:47.5,name:'Muikunpyytäjä'},
      name:'Viimeinen mätimuna',story:'Lämmin vana vei kudun. Näetkö kullanvärisiä jyviä? Seuraa niitä!',
      targets:[{area,x:9.5,z:39.5,label:'Tutki kultajyviä'},{area,x:4.5,z:22.5,label:'Siirrä kutu kylmään'}],
      end:'Jäässä näkyy kaksi silmää. Keväällä laskemme tämän takaisin.',reward:'Muikkupaita'},
    {type:'deliver',slot:2,giver:{area,x:31.5,z:5.5,name:'Paulan veli'},
      name:'Kuiva kintas',story:'Siskoni kasteli ainoat kintaansa. Vie minun. Minä voin soutaa jaloin.',
      targets:[{area,x:46.5,z:25.5,label:'Ripusta kinnas Paulan veneeseen'}],
      end:'Veneen laidalla on jo kaksi kuivaa kinnasta. Koko ranta on käynyt täällä.',reward:'Venekivi'}
  ];
  const steps=[],spots=[];
  function meet(x,z,label,...lines) {
    const q=steps.length;
    const s={q,id:'jarvi'+q,x:x+.5,z:z+.5,label,lines,area,active:g=>g.chapter===11 && g.q===q};
    steps.push(s); spots.push(s);
  }
  function chase(name,actions,lines) {
    actions.split('').forEach((action,i)=>steps.push({action,i,name,line:lines[i]}));
  }
  meet(26,50,'Seuraa kipinää',
    'Kipinä pomppii jäällä kuin herne pöydällä. Jään alta nousee kaksi silmää. Niiden välissä mahtuisi seisomaan.',
    'Hauki haukkaa. Koko järvi välähtää oranssina. Nyt se näkyy jään läpi!',
    'Siviä: Ota luistimeni. Työnnä sauva laitaan, niin liu’ut. Hellitä, niin jarrutat.',
    'Luistele kultaisen kohon luo ennen kuin hauki sukeltaa. Toinen luistelija auttaa kauempaakin.');
  chase('Jälki','ssssssss',[
    'Suomu! Sen alla on nokea.','Jää paukahtaa. Hauki kääntyy.','Jään alta kuuluu koputus.',
    'Kolme koputusta. Tauko. Kolme lisää.','Vanan poikki kulkee siima.','Siima kiristyy ranteesi ympärille.',
    'Joku vetää vastaan!','Verkossa on ihminen.']);
  meet(7,26,'Paula',
    'Vedät naisen avannosta. Hän lyö sinua märällä kintaalla.',
    'Paula: Miksi päästit siiman? Ensimmäistä kertaa viikkoon avanto pysyi auki!',
    'Paula: Kun hauki ui tästä, voin nostaa verkon. Kun se lähtee, minulla on kuusi suuta ja kirves.',
    'Kun näet ”nyt”, toimi! Väistä punaisen verkon yli. Kerää kultaiset kohot luistellen.');
  chase('Verkko','rsrsrrsr',[
    'Ensimmäinen paulalanka irtoaa.','Kohossa on hampaanjäljet.','Alta karkaa parvi muikkuja.',
    'Paula juoksee rannalla mukanasi.','Hauki repii toisen verkon.','Yksi silmä vielä!',
    'Verkkoon takertui pieni saapas.','Saappaan sisältä kurkistaa ahven.']);
  meet(26,6,'Siviä',
    'Paula nostaa tyhjän verkon. Siviä pujottaa langan sen silmiin. Langan kuva jää veteen hehkumaan.',
    'Siviä: Pieni reikä riittää. Jos sidomme sen reunat tuoreella langalla, avanto ei jäädy.',
    'Paula: Entä kun viimeinen lanka palaa? Siviä ojentaa värttinän. ”Tule. Opetan.”',
    'Hauki sukeltaa langan ali. Kierrä sen kyljeltä toiselle ja lyö kultaiset koukut irti.');
  chase('Koukut','hsrhshrh',[
    'Koukku irtoaa. Suusta näkyy pyrstö.','Vesi kiehuu.','Koukku viuhahtaa ylitsesi.',
    'Pyrstö on punainen. Hauella on harmaa pyrstö.','Kaksi sydäntä lyö eri tahtiin.',
    'Jokin puree haukea sisältä.','Siima napsahtaa poikki.','Paula saa hauen haaviin.']);
  meet(46,26,'Avaa haavi',
    'Hauki avaa kitansa. Sen suusta syöksyy punainen lohi. Senkin vatsassa liikkuu jokin.',
    'Paula: Anna hauen mennä. Se kiertää kutupaikkojaan niin kauan kuin elää.',
    'Lohi seuraa hauen vanaa. Sen kiduksista lyö tuli. Väistä liekin läpi ja lyö vuorotellen kummaltakin kyljeltä!');
  const bossStep=steps.length;
  chase('Tulilohi','rhrhrhrh',[
    'Liekki nuolaisee kantapäitä.','Yksi kultasuomu irtoaa.','Lohi vaihtaa kylkeä.',
    'Sen vatsassa on hopeinen viiru.','Tuli kaartuu takaisin!','Hopeinen kala pyrkii jo ulos.',
    'Viimeinen loimu!','Lohi sylkäisee jäälle pienen siian.']);
  meet(26,5,'Ota siika',
    'Siika yskäisee. Sen suusta putoaa kipinä. Paula ehtii ensin.',
    'Palaneen villan haju. Paula avaa nyrkin. Kämmenestä on palanut pois kaikki viivat yhtä lukuun ottamatta.',
    'Viiva kääntyy, kun Paula kääntää kättään. Se osoittaa aina samaan kallioon.',
    'Kääräiset kipinän Siviän lankaan. Paula puristaa terveen kätensä sinun käteesi. ”Minä näytän tien.”');
  meet(26,2,'Kosketa kalliota',
    'Kipinä valaisee kiven sisältä. Toisella puolella Päivätär nostaa kätensä Paulan kättä vasten.',
    'Paula: Tuolla on sama viiva.',
    'Kallio on yhä kiinni. Sen sisältä kuuluu, kuinka joku vetää henkeä.',
    'Luku 11 päättyy. Vie kipinä pohjoiseen. Voit palata auttamaan järven väkeä.');
  const goals=steps.map(s=>s.label||s.name+' · '+(s.i+1)+'/8').concat('Avaa kallio · pohjoiseen');
  // One continuous course, including the seam. The fish slows at each
  // breach and darts away again. No join or personal step can reset it.
  const route=[7,4,1,2,5,8,7,6,3,4,5,2,1,0,3,6];
  const node=i=>{
    const n=route[(i+route.length)%route.length];
    return {x:mid(32+19*(n%3)),z:mid(-517+19*Math.floor(n/3))};
  };
  function course(t) {
    const pass=Math.floor(t/8),age=t-pass*8,a=node(pass),b=node(pass+1);
    const dx=b.x-a.x,dz=b.z-a.z,angle=Math.atan2(dx,dz);
    const u=age/8,k=u-Math.sin(u*Math.PI*2)/(2*Math.PI);
    const next=node(pass+2),turn=Math.atan2(next.x-b.x,next.z-b.z)-angle;
    return {pass,age,x:a.x+dx*k,z:a.z+dz*k,b,angle,
      heading:angle+Math.atan2(Math.sin(turn),Math.cos(turn))*clamp(age-7,0,1)};
  }
  function aim(s,pass) {
    const {b,angle}=course(pass*8);
    const side=s.action==='h'?(s.i%4<2?1:-1)*2.8:s.action==='r'?0:(pass%2?4:-4);
    return {x:b.x+side*Math.cos(angle),z:b.z-side*Math.sin(angle),direct:true};
  }
  function now(g) { return g.lakeTime??g.serverTime??0; }
  function target(g) {
    const s=steps[g.q];
    if(!s) return Land.entry(12);
    if(!s.action) return Land.point({area,x:s.x*CELL,z:s.z*CELL});
    const pass=Math.floor(now(g)/8);
    return aim(s,g.heroes[0].caught===pass?pass+1:pass);
  }
  // The countdown matters only on the lake itself.
  const live=g=>!!steps[g.q]?.action && Land.here(g)===area;
  function caption(g) {
    if(Land.here(g)==='9:piha' && g.thread!==undefined && Chapters.get(9)?.next(g,g.thread))
      return Chapters.get(9).caption(g);
    const s=steps[g.q];
    if(!live(g)) return goals[g.q];
    const h=g.heroes[0],{pass,age}=course(now(g));
    const action={s:'Liu’u',r:'Väistä',h:'Lyö'}[s.action];
    const left=5.4-age+(h.caught===pass?8:0);
    return (h.tow?'⚭ ':'')+goals[g.q]+' · '+action+(left>0?' '+Math.ceil(left)+' s':' nyt!');
  }
  function contact(p,time,x,z,reach) {
    const s=steps[p.g.q];
    if(s?.action!=='h') return false;
    const f=course(time);
    if(f.age<5.4 || Math.hypot(f.x-x,f.z-z)>reach+1.85) return false;
    p.landed=f.pass;
    return true;
  }
  function play(people,time,dt) {
    const f=course(time),moving=[];
    for(const p of people) {
      const {h,origin}=p;
      if(time-(p.lastMove??-10)>.95) p.glide=0;
      delete h.tow;
      if(h.caught!==f.pass) delete h.caught;
      if(h.hp<=0 || Math.hypot(h.x-origin.x,h.z-origin.z)<dt*1.5) continue;
      p.glide=(p.glide||0)+dt;
      p.lastMove=time;
      moving.push(p);
    }
    const winners=[];
    for(const p of people) {
      const {g,h}=p,s=steps[g.q];
      if(!s?.action || h.hp<=0 || h.caught===f.pass || time-(p.lastMove??-10)>.95) continue;
      const to=aim(s,f.pass);
      const near=moving.some(o=>o!==p && Math.hypot(o.h.x-h.x,o.h.z-h.z)<10);
      if(near) h.tow=true;
      if(g.q>=bossStep && s.action==='r' && f.age>=7.65 && f.age-dt<7.65 &&
         Math.hypot(h.x-f.x,h.z-f.z)<6) hurtHero(g,h,52,0,0);
      if(h.hp<=0 || f.age<5.4 || !(p.glide>.45) || Math.hypot(h.x-to.x,h.z-to.z)>(near?5.5:3.1)) continue;
      if(s.action==='h' && (h.x-f.b.x)*(to.x-f.b.x)+(h.z-f.b.z)*(to.z-f.b.z)<1) continue;
      if(s.action==='r' && !h.dodge || s.action==='h' && p.landed!==f.pass) continue;
      winners.push(p);
    }
    return winners;
  }
  function finish(p,time) {
    p.glide=0;
    delete p.landed;
    p.h.caught=course(time).pass;
    p.g.fx.push(['hint',steps[p.g.q++].line]);
  }
  return {areas,goals,spots,steps,errands,last:steps.length,bossStep,enemies:{},letters:{},
    contact,course,aim,target,caption,live,play,finish,
    talk(id,g) {
      const lines=[...spots.find(s=>s.id===id).lines];
      if(id===spots[2].id) {
        const mask=g.heroes[0].path.witnesses;
        const name=['Aune','Ilpo','Meri','Vilja','Otava'].find((_,i)=>mask&1<<i);
        lines.unshift(name+' heiluttaa rannalta. ”Näin kallion raon. Näytä nyt, mitä sieltä tuli!”');
      }
      if(id===spots[5].id) lines.splice(2,0,
        ['','Muistat, miten päästit Lyylin menemään.','Muistat Lyylin kysymyksen talosta.','Muistat, miten Lyyli valitsi itse.'][g.first],
        g.mill===1?'Niin kuin Sammon luona, nytkin joku joutuu valvomaan.':'Sampo jäi kallioon. Jääkö kipinäkin?');
      return lines.map(t=>['',t]);
    },
    answer:(id,finish)=>id===finish,
    heard(g,id) {
      const s=steps[g.q];
      if(!s?.active?.(g) || s.id!==id) return false;
      if(g.q) {
        g.heroes[0].path.iron+=9;
        gain(g,g.heroes[0],Math.round(Saga.growth(11).xp*.24));
      }
      g.q++;
      return true;
    }
  };
});
