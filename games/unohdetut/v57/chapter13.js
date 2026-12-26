'use strict';
Chapters.add(13,()=>{
  const area='13:lehto',steps=[],spots=[];
  const point=([x,z])=>Land.point({area,x:mid(x),z:mid(z)});
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function tell(x,z,label,...lines) {
    const q=steps.length;
    const s={area,x:x+.5,z:z+.5,label,lines,q,id:'puu'+q,active:g=>g.chapter===13 && g.q===q};
    spots.push(s);
    steps.push({label,lines,points:[{...point([x,z]),act:'talk'}]});
  }
  // Each line is a saved scene. The small movements inside it are transient.
  function trail(label,pattern,cells,end) {
    const points=cells.map((cell,i)=>({...point(cell),act:pattern[i]}));
    steps.push({label,points,end});
  }
  function pass(x,z,label,end) {
    const gate=point([x,z]);
    steps.push({label,gate,bird:point([x-3,z+1]),points:[{...gate,act:'pass'}],end});
  }
  tell(35,124,'Mielikki',
    'Sukkulasta nousee pitkä lastu. Se taipuu kohti metsää, vaikka käännät kättäsi.',
    'Mielikki: Tapio vuoli sen. Täällä jokainen puu kuulee, kun sen lasta kutsutaan.',
    'Liikuta tattia vähän. Hiivi sinisille sulille. Juokse sitten keltaiseen ja lyö onttoa puuta.');
  trail('Ensimmäinen sulka','ssrh',[[31,122],[27,119],[21,121],[17,117]],'Käki vastaa kahdella eri äänellä.');
  trail('Käen lento','rhsshr',[[11,114],[9,108],[15,106],[20,110],[25,106],[31,109]],'Toinen ääni kuuluu maan alta.');
  tell(34,105,'Tapion korva',
    'Kanto kääntyy kuuntelemaan. Sen korvassa roikkuu lapsen punainen sukka.',
    'Mielikki: Tästä meni kultainen omena, metsän vanhin. Älä sano sen nimeä. Se nukkuu vielä.',
    'Hiivi korvan ohi. Tai lyö linnun luona ja juokse läpi. Kun kaveri meluaa sivulla, juokse läpi, niin pääsette molemmat.');
  pass(35,100,'Korvan ohi','Sukan sisällä on käpy. Joku on purrut siihen hampaat.');
  trail('Hampaanjäljet','shrrhss',[[40,96],[46,99],[51,95],[57,99],[63,95],[60,90],[54,88]],'Kävyt on aseteltu kuin pienet lehmät hakaan.');
  tell(49,91,'Tyhjä haka',
    'Paimenella on kourallinen puukelloja. Jokaisessa lukee nimi. Yksi kieli on revitty irti.',
    'Paimen: Hukat veivät karjani äänen. Soita kellot, aja hukat juosten pois ja väistä punaiset kidat!');
  trail('Paimenen kellot','hrdrhdhr',[[44,86],[39,90],[34,86],[29,90],[23,86],[19,91],[13,87],[15,82]],'Hukat pakenevat. Yksi kellonkieli liikkuu.');
  trail('Käpykarja','rsdrhds',[[9,79],[12,73],[18,76],[23,72],[29,76],[35,72],[39,77]],'Kävyt vaappuvat jonossa. Pienin jää aidan taa.');
  tell(44,74,'Pikkuinen',
    'Pienin käpy ammuu. Ääni tulee sinun taskustasi. Sukkula värisee.',
    'Mielikki: Tuolla on polkuja kaksi. Kulje sammalta hiljaa tai vieritä käpyä väistöllä. Vie se lauman luo.');
  function fork(x,z) {
    const choices=[{...point([x-2,z]),act:'s'},{...point([x+2,z]),act:'d'}];
    steps.push({label:'Sammal tai vierintä',points:choices,fork:true,end:'Pikkuinen puskee peukaloasi.'});
  }
  fork(48,68);
  trail('Pienen jäljet','dssrrh',[[54,64],[60,68],[64,62],[58,59],[52,61],[46,57]],'Lauma vastaa. Yksi kello soi vielä kauempana.');
  fork(40,56);
  trail('Ontot puut','hsdhrsh',[[34,52],[28,57],[22,52],[15,56],[8,52],[10,46],[17,44]],'Kuori irtoaa pitkänä suikaleena. Sen alla on tuoreita viiltoja.');
  tell(21,48,'Mittapuu',
    'Runkoon on viilletty lapsen pituus joka kevät. Viimeiset merkit ovat niin korkealla, että hän on seissyt jonkun hartioilla.',
    'Tapio: Minä sahasin puun. Luulin, ettei kukaan enää kävisi mittaamassa.',
    'Jokin askeltaa ympärilläsi. Kun pysähdyt, se ottaa vielä yhden askeleen.');
  pass(24,43,'Vieraat askeleet','Korva kääntyy. Sen takana näet oman niskasi.');
  trail('Irti varjosta','rdshdrsh',[[30,39],[35,44],[40,39],[46,42],[51,38],[55,44],[61,40],[63,34]],'Varjo irrottaa jalkansa kantapäistäsi.');
  tell(57,32,'Koputtaja',
    'Tapio: Kirveen kaiku on oppinut kulkemaan. Se etsii seuraavaa puuta.',
    'Houkuttele se keltaiseen juoksemalla. Pois punaisesta ennen iskua! Palaa lyömään sinistä kaikua.',
    'Jos se osuu, houkuttele uudestaan. Älä lyö metsän vanhinta.');
  for(const [i,cell] of [[51,29],[44,34],[37,29],[31,34],[25,28],[19,32]].entries())
    trail('Kirveen kaiku '+(i+1)+'/6','e',[cell],['Terä lohkeaa.','Varsi halkeaa.','Kuuluu puun kaatuminen.',
      'Joku itkee oksistossa.','Vielä yksi isku!','Kirves putoaa sammaleen. Pieni suu puhaltaa rakon kämmenestäsi.'][i]);
  trail('Pihkan tie','sshrds',[[13,28],[8,23],[14,20],[20,23],[25,18],[31,22]],'Sukkulan lastu kiertyy sormesi ympärille.');
  tell(36,19,'Kämmen',
    'Polulla on käsi. Kun astut lähemmäs, huomaat seisovasi keskellä valtavaa tassunjälkeä.',
    'Jäljestä seuraavaan kulkee pieniä paljaita varpaita. Nyt ne juoksevat kilpaa. Kumpi pääsi ensin kotiin?');
  trail('Kilpajuoksu','rdrhss',[[42,23],[48,18],[54,21],[59,15],[53,11],[47,15]],'Pienet jäljet loppuvat. Suurten paino kaksinkertaistuu.');
  pass(43,11,'Uneen asti','Metsä hengittää. Lastu irtoaa ja asettuu kantoon.');
  tell(35,6,'Sovita lastu',
    'Sukkula sopii kannon loveen. Lapsen nimen vieressä on viisi kynttä. Jokainen kirjain on kaiverrettu kahdesti.',
    'Kokeilet uria. Lapsen käsi on ohjannut yhtä suurta kynttä kirjain kirjaimelta.',
    'Havukasan alta ojentuu käpälä. Se kirjoittaa lumeen saman nimen katsomatta mallia.',
    '”Taas sinä kasvoit”, sanoo mesikämmen ja avaa silmänsä. Se katsoo olkasi yli.');
  const last=steps.length;
  const stump=spots.at(-1);
  spots.push({...stump,id:'muistopuu',label:'Lue kanto',active:g=>g.chapter>13 || g.q===last});
  const end=['Kultainen omena on hereillä. Se odottaa kannolla.',
    'Kunnes luku 14 ilmestyy, auta metsän väkeä Tehtävissä tai palaa vanhoille tulille.'];
  const errands=[
    {type:'tracks',slot:2,giver:{area,x:31.5,z:108.5,name:'Käki'},stake:'Pelasta poikanen',name:'Käen laina',
      story:'Hiivi pesälle ja aja näätä melulla pois. Minä laulan puolestasi korvalla.',
      targets:[{area,x:28.5,z:112.5,label:'Hiivi pesälle',volume:[1]},{area,x:34.5,z:112.5,label:'Juokse näätää kohti',volume:[2,3]}],
      end:'Käki lupaa laulaa kaikilla korvilla.',reward:'Käkikoru'},
    {type:'tracks',slot:1,giver:{area,x:15.5,z:82.5,name:'Paimen'},stake:'Palauta varsan ääni',name:'Hiljainen varsa',
      story:'Juokse kilistämään kelloa. Hiivi sitten varsan luo. Saat viittani.',
      targets:[{area,x:10.5,z:85.5,label:'Juokse kellolle',volume:[2,3]},{area,x:10.5,z:81.5,label:'Hiivi varsan luo',volume:[1]}],
      end:'Varsa hirnaisee niin että kävyt putoavat.',reward:'Paimenviitta'}
  ];
  const clear=new Set();
  function line(a,b,r=1) {
    for(let i=0;i<=24;i++) {
      const x=Math.floor((a.x+(b.x-a.x)*i/24)/CELL)-16,z=Math.floor((a.z+(b.z-a.z)*i/24)/CELL)+736;
      for(let u=-r;u<=r;u++) for(let v=-r;v<=r;v++) clear.add((z+v)*72+x+u);
    }
  }
  let previous=[point([35,131])];
  for(const s of steps) {
    const next=s.bird?[s.bird,...s.points]:s.points;
    for(const t of next) {
      for(const a of previous) line(a,t);
      line(t,t,t.act==='e'?3:2);
      if(!s.fork) previous=t===s.bird?[...previous,t]:[t];
    }
    if(s.fork) previous=next;
  }
  for(const e of errands) for(const t of e.targets)
    line(point([e.giver.x-.5,e.giver.z-.5]),point([t.x-.5,t.z-.5]),2);
  const map=Array.from({length:132},(_,z)=>Array.from({length:72},(_,x)=>{
    if(z>=129 && Math.abs(x-35)<=5) return ',';
    if(x<2 || x>69 || z<2 || z>=130) return '#';
    if(x===35 && (z===126 || z===7) || x===15 && z===82 || x===55 && z===44) return 'F';
    if(x===4 && z%24===0) return 'W';
    if(!clear.has(z*72+x)) {
      const seed=(x*89+z*131+x*z*17)%157;
      if(seed<24) return seed<18?'#':'b';
    }
    return Math.abs(x-35-9*Math.sin(z*.26))<1.6?',':'.';
  }).join(''));
  const scene=g=>g.chapter===13 && steps[g.q];
  const state=g=>g.heroes[0].forest || {};
  function next(g) {
    const s=scene(g);
    if(!s) return [];
    if(s.fork) return s.points;
    if(state(g).lock) return [state(g).lock];
    return [s.points[state(g).i||0] || s.points[0]];
  }
  function target(g) {
    const h=g.heroes[0];
    const t=[...next(g)].sort((a,b)=>distance(a,h)-distance(b,h))[0];
    // line() clears a three-cell-wide straight path from the crossing to Mielikki.
    if(g.chapter===13 && g.q===0 && Math.abs(h.x-t.x)<CELL && h.z>=t.z && h.z<mid(-604))
      return {...t,direct:true};
    return t;
  }
  const cue={s:'Hiivi',r:'Juokse',d:'Väistä',h:'Lyö',pass:'Hiivi tai herätä lintu',e:'Juokse kehään'};
  const live=g=>!!scene(g) && !scene(g).lines && Land.here(g)===area;
  function caption(g) {
    const s=scene(g),v=state(g);
    if(!s) return 'Odotus · Tehtävät tai vanhat tulet';
    if(!live(g)) return s.label;
    if(s.fork) return 'Sininen · hiivi / punainen · väistä';
    if(s.gate && !v.entered && distance(g.heroes[0],s.gate)<3.5) return 'Ota muutama askel taaksepäin';
    if(s.gate) return v.open?'Korva kääntyi · juokse!':v.alert?'Kuuli! Hiivi tai lyö linnun luona':cue.pass;
    const t=target(g);
    const action=v.phase==='rush'?(distance(g.heroes[0],v.lock)<v.radius?'Pois kehästä!':'Turvassa · iske kohta'):v.phase==='open'?'Lyö kaikua!':cue[t.act];
    return s.label+' · '+action+(s.points.length>1?' '+((v.i||0)+1)+'/'+s.points.length:'');
  }
  function strikeTarget(g) {
    const t=target(g);
    if(t && (t.act==='h' || state(g).phase==='open') && distance(g.heroes[0],t)<9) return t;
  }
  function contact(p,x,z,r,cycle) {
    const t=strikeTarget(p.g);
    if(!t || cycle!==p.cycle || distance({x,z},t)>r+1) return false;
    p.struck=true;
    return true;
  }
  function finish(p) {
    const {g,h}=p,s=scene(g);
    if(s.end) g.fx.push(['hint',s.end]);
    if(s.lines) h.path.iron+=9;
    gain(g,h,Math.round(Saga.growth(13).xp*(s.lines ? .16 : .06)));
    g.q++;
    reset(p);
  }
  function reset(p) {
    delete p.h.forest;
    delete p.birdCall;
    delete p.source;
    delete p.callUntil;
    delete p.struck;
    p.cycle=(p.cycle||0)+1;
  }
  function echo(p,t,d,now) {
    const {g,h}=p,v=h.forest;
    if(v.phase==='rush' && now+1e-9>=v.until) {
      g.fx.push(['slam',t.x,t.z,v.radius]);
      p.cycle++;
      if(d<v.radius) {
        hurtHero(g,h,115,0,0);
        delete v.phase; delete v.lock;
      } else {
        v.phase='open'; v.until=now+4;
      }
    } else if(v.phase==='open') {
      if(p.struck && now<=v.until) return true;
      if(now>v.until) { delete v.phase; delete v.lock; p.cycle++; }
    } else if(!v.phase && d<2 && Chapters.noise(h)>=2) {
      v.lock={x:h.x,z:h.z,act:'e'};
      v.radius=3.1+(g.q%3)*.65;
      v.delay=1.9-(g.q%6)*.11;
      v.phase='rush'; v.until=now+v.delay;
    }
    return false;
  }
  function resolve(people,now,save) {
    const active=[],done=new Set();
    for(const p of people) {
      const {g,h}=p,s=scene(g);
      if(!s || s.lines || !p.origin || p.menu || p.paused || g.down || h.hp<=0 || Land.here(g)!==area) {
        if(h.forest) reset(p);
        continue;
      }
      const v=h.forest??={i:0};
      const volume=Chapters.noise(h);
      if(s.gate) {
        const d=distance(h,s.gate);
        if(d>15) { delete p.callUntil; delete p.birdCall; delete v.entered; }
        else if((distance(h,s.bird)<2.6 && p.swing) ||
          (d>5 && d<11 && volume>=2 && Math.abs(h.x-s.gate.x)>4)) {
          p.callUntil=now+5;
          p.source={x:h.x,z:h.z};
          if(distance(h,s.bird)<2.6 && p.swing) p.birdCall=now+5;
        }
        active.push(p);
        continue;
      }
      for(const t of next(g)) {
        const d=distance(h,t);
        if(t.act==='e') {
          if(echo(p,t,d,now)) done.add(p);
          break;
        }
        if(t.act==='h'?!p.struck:d>2.1) continue;
        if(t.act==='s' && volume!==1 || t.act==='r' && volume!==2 || t.act==='d' && !h.dodge) {
          v.alert=volume>=2;
          continue;
        }
        p.cycle++;
        v.alert=false;
        if(s.fork || ++v.i===s.points.length) done.add(p);
        break;
      }
    }
    // Read all calls before advancing anyone. Two crossings can share a caller.
    for(const p of active) {
      const {h,g}=p,s=scene(g),v=h.forest,d=distance(h,s.gate),volume=Chapters.noise(h);
      const helpers=active.filter(o=>o.g.q===g.q && o.callUntil>=now && (o!==p || p.birdCall>=now));
      v.open=helpers.length>0 || h.path.quests[36]===4;
      v.source=helpers[0]?.source;
      v.helpers=helpers.map(o=>o.id);
      v.alert=!v.open && d<7 && volume>=2;
      if(d>=3.5 && d<=7 && volume) v.entered=true;
      if(d<3.5 && volume>=2 && !v.open) delete v.entered;
      if(d>7) delete v.entered;
      if(v.entered && d<=1.8 && volume && (v.open || volume===1)) {
        done.add(p);
        if(volume>=2) for(const o of helpers) done.add(o);
      }
    }
    save([...done],finish);
  }
  return {areas:{lehto:{name:'Tapion metsä',theme:'lehto',map}},spots,steps,errands,last,stump,end,
    goals:steps.map(s=>s.label).concat('Mesikämmen odottaa'),letters:{W:'susi'},enemies:{},
    scene,next,target,caption,live,resolve,contact,strikeTarget,point,
    talk(id,g) {
      const lines=spots.find(s=>s.id===id).lines.slice();
      if(id==='puu0') lines.unshift(g.sun===2?'Verkko pitää laulun takanaan. Puolivalossa puut näyttävät kasvavan alaspäin.':
        'Auringossa sukkulan varjo pitenee. Jostakin kuuluu kiurun ääni.');
      return lines.map(t=>['',t]);
    },
    answer:(id,finish)=>id===finish,
    heard(g,id) {
      if(!scene(g)?.lines || !spots.some(s=>s.id===id && s.q===g.q)) return false;
      finish({g,h:g.heroes[0]});
      return true;
    }
  };
});
