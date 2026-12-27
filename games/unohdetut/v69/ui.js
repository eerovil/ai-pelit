'use strict';
// Unohdetut v3 (#721): the fingers, the words on the screen, the saves, the sounds and the loop.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, LAND = false, SAFE = { t: 0, b: 0, l: 0, r: 0 };
function resize() {
  const r = c.getBoundingClientRect(), cs = getComputedStyle($('safe')), n = k => parseFloat(cs[k]) || 0;
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  SAFE = { t: n('paddingTop'), b: n('paddingBottom'), l: n('paddingLeft'), r: n('paddingRight') };
  if (LAND !== W > H) letGo();
  LAND = W > H; document.body.classList.toggle('land', LAND);
  G3D.resize();
}
addEventListener('resize', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(c);

// Prefer the online save after migration. An old cached tab can still write the v1 key.
const KEY = 'ai-pelit:unohdetut:';
let game = null, mode = 'menu', broken = false, sure = false;
function readSave() {
  broken = false;
  let raw;
  try {
    sourceSave = localStorage.getItem(KEY + 'maailma');
    raw = sourceSave ?? localStorage.getItem(KEY + 'tallennus');
  } catch {
    WorldLink.stop('Puhelimen tallennus ei ole käytettävissä.');
    return null;
  }
  if (raw === null) return null;
  let g = null;
  try {
    const value=JSON.parse(raw);
    g=unpack(value);
    if (sourceSave!==null && (!g?.key || !Number.isSafeInteger(value.rev) || value.rev<0)) g=null;
  } catch {}
  broken = !g; return g;
}
let kept = '', sourceSave = null;
function keep() {
  const s = JSON.stringify({...pack(game), key:game.key});
  if (s === kept) return true;
  try {
    if (localStorage.getItem(KEY+'maailma') !== sourceSave) {
      WorldLink.stop('Peli jatkuu toisessa ikkunassa. Avaa peli uudelleen.');
      return false;
    }
    localStorage.setItem(KEY+'maailma',s);
    sourceSave = kept = s;
    return true;
  } catch {
    WorldLink.stop('Tallennus epäonnistui. Tarkista puhelimen vapaa tila ja avaa peli uudelleen.');
    return false;
  }
}

// ---- Sounds: quiet, after the first tap ----
const S = window.AiPelitAanet;
if (S) S.load(['suhahdus','osuma','puu','tomahdys','jaa','karhu','nousu','valinta','onnistui',
  'lumi','nams','kaiku','voitto','tappio','potku','askel','askel2','hiekka','ruoho','metalli',
  'ketju','naksu','kupla','kello','gongi','virhe','loiskis','narina','lasi','jousi','seivas',
  'ponnistus','lyonti','lasku','verkko','pop']);
const sfx = (n, vol, rate=1) => S?.play(n, { vol, rate: rate * (.94 + Math.random()*.12) });
const cue = (name, vol, fallback, rate=1) =>
  window.AiPelitTausta?.cue(name,vol,rate*(.95+Math.random()*.1)) || sfx(fallback,.18);
const SOUND = {
  ouch:['potku',.35,.8], dodge:['suhahdus',.16,.9],
  answer:['kupla',.3,1.3], cast:['suhahdus',.25,.6], blast:['tomahdys',.35,1.2], slam:['tomahdys',.4,.7],
  crash:['puu',.45,.6], burn:['jaa',.35], throw:['jaa',.16,1.6], level:['nousu',.3],
  hint:['kaiku',.12], heal:['nams',.26], rest:['onnistui',.25], charge:['karhu',.35,.7], rage:['karhu',.4,.6],
  down:['tappio',.25], fell:['puu',.25,1.2], wake:['kaiku',.18], area:['gongi',.13]
};
function eventSound(event) {
  const [k,x,z,a,armour]=event;
  const b=game.heroes[0].path;
  if (['level','area'].includes(k) || soundscape.combat(event)) return;
  if (k==='swing') {
    if (Saga.kind(b)===2) return sfx('jousi',.1,.7);
    if (Saga.kind(b)===3) return soundscape.alternate('staff') ?
      cue('staff',.23,'kaiku') : cue('rune',.55,'kaiku');
    if (soundscape.alternate('sword')) return cue('blade',.24,'suhahdus');
    return window.AiPelitTausta?.effect() || sfx('suhahdus',.16,1.5);
  }
  if (k==='wake-foe') {
    if (KIND[a]?.boss) return sfx('karhu',.3,.6);
    if (a==='susi') return sfx('karhu',.28,1.4);
    if (a==='halla') return cue('crack',.38,'jaa');
    return sfx('narina',.22,.75);
  }
  if (k==='hit' && armour) return sfx('metalli',.24,.7);
  if (k==='hit') return sfx('osuma',.35,a>=30?.76:1);
  if (k==='fell' && a==='halla') return sfx('lasi',.16,.82);
  if (k==='fell' && a==='susi') return sfx('lyonti',.24,.65);
  if (k==='cast' && Saga.usable(b)) {
    if (b.special===5) return cue('arrow',.5,'suhahdus');
    if (b.special===2) return sfx('verkko',.24,.8);
    if (b.special===8) return cue('staff',.24,'jaa',.7);
    return sfx('metalli',.19,1.45);
  }
  if (k==='slam') cue('drum',.45,'lasku',.75);
  if (k==='crash') cue('crack',.42,'jaa',.8);
  if (k==='burn') sfx('loiskis',.16,.75);
  if (SOUND[k]) sfx(...SOUND[k]);
}

let otherFoot=false, listenIn=0, heardStep;
let calm=0, battle='fight';
function terrainSound(h,step) {
  const area=Land.here(game), x=Math.floor(h.x/CELL), z=Math.floor(h.z/CELL);
  const tile=(u,v)=>game.area==='maa'?Land.tile(u,v):letterAt(game.area,u,v);
  const ground=tile(x,z), ice='=LK'.includes(ground), cave=AREAS[area]?.cave;
  if (step) {
    otherFoot=!otherFoot;
    if (ice && soundscape.alternate('ice')) cue('skid',.14,'jaa');
    else if (ice) cue('slide',.27,'jaa');
    else if (cave) sfx(otherFoot?'askel':'askel2',.14,.85);
    else if (ground===',') sfx(otherFoot?'hiekka':'ruoho',.13,1.2);
    else if (soundscape.alternate('snow')) cue('snow',.14,'lumi');
    else sfx('lumi',.14,otherFoot?1.08:.94);
  }
  let theme=area==='kyla'?'village':'trail';
  for (const f of game.foes) {
    const kind=KIND[f.kind];
    if (!kind || f.hp<=0 || ['idle','home'].includes(f.st) ||
        Math.hypot(f.x-h.x,f.z-h.z)>kind.see*1.7) continue;
    theme=kind.boss?'boss':'fight';
    if (kind.boss) break;
  }
  // Keep the score going across short gaps between nearby enemies.
  if (theme==='fight' || theme==='boss') { battle=theme; calm=6; }
  else if (theme==='village') calm=0;
  else if (calm>0) theme=battle;
  if (theme==='trail' || theme==='village') soundscape.outdoors(area,h);
  const bank=[tile(x+1,z),tile(x-1,z),tile(x,z+1),tile(x,z-1)].includes('~');
  const bed=Saga.camp(game,h)?'fire':cave?'cave':ice?'wind':bank?'water':'forest';
  window.AiPelitTausta?.scene(theme,bed);
}
// ---- Fingers: the left side moves, the buttons on the right act ----
const STICK = 46;
const strikes=[];
let cancelled=false, hitPress=0, stick = null, taps = { hit: 0, dodge: 0, cast: 0 }, held = null;
function letGo() { strikes.length=0; if(held!==null) cancelled=true; stick = null; held = null; taps = { hit: 0, dodge: 0, cast: 0 }; }
// Inside a circle that button wins. Just outside, the nearest edge does.
function buttonAt(x,y) {
  const edge=o=>Math.hypot(x-o.x,y-o.y)-o.r;
  return buttons().filter(o=>edge(o)<9).sort((a,b)=>edge(a)-edge(b))[0];
}
// A call can be answered while its ring is green, and that is when the button is green too.
const callGreen=()=>!!game.call && game.call.at-game.serverTime-Math.min(.25,(performance.now()-game.received)/1000)<=Saga.GREEN;
function buttons() {
  // A strike and a dodge weigh the same in a fight. The gaps leave room for their
  // flashing rings, so no two of them ever touch.
  const r = LAND ? 38 : 52, x = W - SAFE.r - r - 16, y = H - SAFE.b - r - (LAND ? 18 : 40);
  const out = [{ id: 'hit', x, y, r }];
  if (game && game.sword) out.push({ id: 'dodge', x: x - (LAND ? 86 : 104), y: y + (LAND ? 8 : 30), r: LAND ? 32 : 40 });
  if (game && (game.fire || Saga.hasGlow(game) || game.heroes[0].path.special>=0)) out.push({ id: 'cast', x: x - 4, y: y - (LAND ? 82 : 98), r: LAND ? 28 : 30 });
  return out;
}
c.addEventListener('pointerdown', e => {
  if (mode !== 'play' || game.down || !$('network').hidden) return;
  e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {}
  // Buttons one cannot see take no tap. The walking side always answers.
  const b = Stage.press(e) ? null : buttonAt(e.clientX, e.clientY);
  Satchel.moving();
  if (b) {
    if (b.id === 'hit') { const s = game.down <= 0 && Deal.facing(game.heroes[0]); if (s && canTalk(s) && (offer===s.id || !game.sword)) return s.e || s.who ? Deal.start(s) : startTalk(s.id); if (offer || Deal.just) return; if (s && s.id === spoken.id && performance.now() - spoken.at < 1000) return; held = e.pointerId; hitPress++; strikes.push({id:hitPress,time:.2}); }
    if (b.id==='cast' && Saga.wanted(game,game.heroes[0],.15)?.word===-3 && !callGreen()) return say('Odota vihreää',1.2,'wait');
    taps[b.id] = 0.2; return;
  }
  steer(e);
});
function steer(e) { if (!stick && e.clientX < W * 0.62) stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; }
// The cover of a returning player's first short wait hands the thumb on, so it already steers when the world answers.
$('network').addEventListener('pointerdown', e => {
  if (!WorldLink.fresh || Stage.opening || mode !== 'play') return;
  e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {}
  steer(e);
});
c.addEventListener('pointermove', e => {
  if (!stick || e.pointerId !== stick.id) return;
  stick.x = e.clientX; stick.y = e.clientY;
  const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), M = STICK * 1.4;
  if (d > M) { stick.x0 = stick.x - dx / d * M; stick.y0 = stick.y - dy / d * M; }
});
function lift(e) { const tap=Stage.release(e); if (stick && e.pointerId === stick.id) stick = null; if (e.pointerId === held) {
    held = null;
    if(e.type==='pointercancel') { cancelled=true; strikes.length=0; taps.hit=0; }
  } if(tap) Stage.tapped(); }
c.addEventListener('pointerup', lift); c.addEventListener('pointercancel', lift);

const canTalk = s => !talkedOut(s) && !foeClose() && (s.area!=='kyla' ||
  (!game.heroes[0].path.danger && !Satchel.danger(game.heroes[0])));
const foeClose = () => !!nearFoe(game, game.heroes[0], 5);
// The person or thing the big button offers to talk to, exactly as last drawn. It
// shows only when the hero stays in reach long enough to read it: somebody run past
// gives no flash. It goes at once, and after danger it waits a moment.
let offer=null, offerWait=0, offerFrom=null;
function offerTalk(h,s,dt) {
  const last=offerFrom??h, moved=Math.hypot(h.x-last.x,h.z-last.z), ahead=dt>0 && moved<20*dt?.25/dt:0;
  offerFrom={x:h.x,z:h.z};
  if(!s || !canTalk(s)) { offer=null; offerWait=s && !talkedOut(s)?.25:0; return; }
  offerWait=Math.max(0,offerWait-dt);
  if(offer===s.id) return;
  offer=!offerWait && Math.hypot(h.x+(h.x-last.x)*ahead-s.x*CELL,h.z+(h.z-last.z)*ahead-s.z*CELL)<TALK_REACH?s.id:null;
}
// The taps wait up to 0.2 s, so one that comes a little early still counts. Holding goes on hitting.
function input() {
  let mx = 0, mz = 0;
  if (stick) { mx = (stick.x - stick.x0) / STICK; mz = (stick.y - stick.y0) / STICK; if (Math.hypot(mx, mz) < 0.18) mx = mz = 0; }
  const cancel=cancelled; cancelled=false;
  return { mx, mz, cancel, hitPress:strikes[0]?.id??hitPress, holding:held!==null && (!strikes.length || strikes[0].id===hitPress), hit: !!strikes.length || held !== null, dodge: taps.dodge > 0, cast: taps.cast > 0 };
}

// ---- Talking, and the cards that tell the story ----
let lines = [], lineAt = 0, lineT = 0, talkTo = null, afterCard = null;
// The world needs a moment to answer a finished talk. A tap too many in that second must not start it over.
// After it a person with nothing new to say stays quiet until the hero has walked away. The one the
// story waits for always answers.
let spoken = {};
function talkedOut(s) {
  if(s.id!==spoken.id) return false;
  if(performance.now()-spoken.at<1000) return true;
  // Ilpo gives the boat ride he offers, however soon it is asked for.
  if(s.id==='ilpo' && game.chapter>1) return false;
  const goal=s.label==='Puhu' && goalSpot(game);
  return !!goal && Math.hypot(goal.x-s.x*CELL,goal.z-s.z*CELL)>CELL*2 &&
    JSON.stringify(talk(s.id,game))===spoken.words;
}
function startTalk(id) {
  if(id==='ilpo' && game.q===Q.LOPPU && !Chapters.get(2)) {
    Chapters.load(2).catch(()=>say('Luku ei latautunut. Yritä uudelleen.',3));
    say('Ladataan järveä… Puhu hetken päästä uudelleen.',3);
    return;
  }
  $('routes').hidden=true;
  $('speech').hidden=false;
  delete game.ferry;
  offer=null;
  letGo(); lines = talk(id, game); talkTo = id; lineAt = 0;
  if (!lines.length) return;
  Satchel.interrupt();
  mode = 'talk'; WorldLink.talking(); $('talk').hidden = false; sfx('pop',.15,.85); showLine();
}
function showLine() { $('who').textContent = NAMES[lines[lineAt][0]] ?? lines[lineAt][0]; $('words').textContent = lines[lineAt][1]; lineT = performance.now(); }
$('talk').addEventListener('pointerup', () => {
  IlpoScene.check();
  if (Deal.open) return Deal.tap();
  if (mode !== 'talk' || performance.now() - lineT < 75) return;
  if(lineAt>=lines.length) return;
  if (++lineAt < lines.length) { cue('page',.4,'valinta'); showLine(); return; }
  const prompt=Chapters.loaded.get(9)?.prompt(talkTo);
  if(prompt?.options) {
    const panel=$('routes');
    $('speech').hidden=true;
    panel.hidden=false;
    panel.replaceChildren(prompt.text);
    prompt.options.forEach((text,i)=>{
      const b=document.createElement('button');
      b.textContent=text;
      let pressed=false;
      b.onpointerdown=()=>{pressed=true;};
      b.onpointercancel=()=>{pressed=false;};
      b.onclick=e=>{
        if(e.detail && !pressed || mode!=='talk' || talkTo!==prompt.id) return;
        $('talk').hidden=true; mode='play';
        WorldLink.finish(talkTo+':'+i);
        if(i!==prompt.right) say('Ei onnistunut. Kokeile uudelleen.',3);
        talkTo=null;
      };
      panel.append(b);
    });
    return;
  }
  if(talkTo==='aamu' || talkTo==='lautta' || talkTo==='sampo' && !game.mill) return showFerry();
  IlpoScene.lower();
  Stage.finished();
  $('talk').hidden = true; mode = 'play';
  sfx('naksu',.1);
  WorldLink.finish(talkTo);
  spoken = { id: talkTo, at: performance.now(), words: JSON.stringify(lines) };
  talkTo = null;
});
function showFerry() {
  $('gain').hidden=$('caption').hidden=true;
  const panel=$('routes'),token=game.ferry,rev=game.rev;
  const key=[token,rev,game.generation].join();
  if(!panel.hidden && panel.dataset.key===key) return;
  panel.dataset.key=key;
  $('speech').hidden=true;
  panel.hidden=false;
  const prompt=talkTo,dawn=prompt==='aamu',mill=prompt==='sampo',c=Chapters.get(dawn?12:mill?8:4),voices=c.choir?.(game);
  panel.replaceChildren(dawn?'Millainen aamu? Päätös on pysyvä.':mill?'Mitä teet Sammolle? Päätös on pysyvä.':voices?'Löydetty '+voices.count+'/8 · Kenet viet kotiin?':'Nimet eivät latautuneet.');
  function option(label,n,locked=false,track) {
    const b=document.createElement('button');
    b.textContent=label;
    b.disabled=locked || !!n && !token;
    if(track!==undefined) b.className='clue';
    // The speech's pointerup can generate a click on a newly visible button.
    let pressed=false;
    b.onpointerdown=()=>{ pressed=true; };
    b.onpointercancel=()=>{ pressed=false; };
    b.onclick=e=>{
      if(e.detail && !pressed) return; // Keep keyboard activation.
      pressed=false;
      if(mode!=='talk' || talkTo!==prompt || game.ferry!==token) return;
      $('talk').hidden=true;
      talkTo=null; mode='play';
      if(n) WorldLink.choose('ending:'+token+':'+n,rev);
      else {
        WorldLink.finish('cancel');
        if(track!==undefined) game.seek=track;
      }
    };
    panel.append(b);
  }
  c.endings.forEach(({label},i)=>{
    if(mill || dawn) return option(label,i+1);
    const seen=game.seen&(1<<i);
    option((game.first===i+1?'★ ':seen?'✓ ':'')+label,i+1,i===2 && voices?.count!==8);
  });
  option('Palaan vielä',0);
  if(voices?.missing.length) panel.append('Seuraa puuttuvaa ääntä');
  for(const {name,index} of voices?.missing||[]) {
    const a=Chapters.atlas.get(1+Math.floor(index/3));
    option(name+' · '+a.name+' · '+a.errands[index%3],0,false,index);
  }
}
let swordLesson=false;
function storyChanged({chapter:previous,q,fire:word,sword,known}) {
  if(game.chapter===1 && game.q===Q.ILPO && q!==game.q) {
    game.elkTip=false;
    delete game.seek;
    msgT=0;
  }
  if (game.sword && !sword) sfx('metalli',.2);
  // Only on getting it, and only until the first own hit has shown it was understood.
  if (!game.sword) swordLesson=false;
  else if (!sword && known) {
    // She calls out while the hero walks past, so nobody has to stop to learn that they alone remember.
    if(game.early && !game.met.includes('martta'))
      tell('Martta: '+DENIAL.martta,3.5,()=>!game.met.includes('martta') && Land.here(game)==='kyla',true);
    swordLesson=true; tell('Sait miekan! Lyö, ja väistä punaista.', 5, ()=>swordLesson, true, true);
  }
  // The stone has just taught the word, so nothing repeats it over the next fight.
  if (game.fire && !word) sfx('nousu', 0.3);
  if(game.chapter>1) {
    if(previous===2 && game.chapter===3) return cards(Chapters.get(2).end);
    if(game.chapter===3 && q===1 && game.q===2) cards(Chapters.get(3).crossing);
    const chapter=Chapters.get(game.chapter);
    if(game.chapter===12 && game.sun && (previous!==12 || q!==game.q)) return cards(chapter.endings[game.sun-1].lines);
    if(game.chapter===8 && game.q===4 && q!==4) return cards(chapter.endings[game.mill-1].lines);
    if(game.chapter===4 && game.q!==q) {
      if(game.q===1) tell('Uusi sana: VASTAA',4,()=>game.q===1);
      if(game.q===2) tell('Pitkospuut nousevat vedestä.',3);
      if(game.q===3) tell('Joutsen on vapaa. Tytti odottaa pohjoisessa.',4,()=>game.q===3);
    }
    if(chapter.end && game.q!==q && game.q===chapter.last) { cards(chapter.end); }
    return;
  }
  if (game.q !== q && game.q === Q.MIEKKA) tell('Miekka… Ilpo lupasi minulle miekan!', 4, ()=>!game.sword);
  if (game.q !== q && game.q === Q.LOPPU) { Chapters.load(2).catch(()=>{}); IlpoScene.ending(); }
}
function cards(list, then) {
  Satchel.interrupt();
  letGo(); mode = 'card'; lines = list; lineAt = 0; afterCard = then || null; lineT = performance.now();
  $('card').classList.remove('storyNight','morning');
  $('card').hidden = false; $('cardText').textContent = list[0];
}
$('card').addEventListener('pointerup', e => {
  if (mode !== 'card' || !IlpoScene.release(e) || performance.now() - lineT < 350) return;
  lineT = performance.now();
  cue('page',.34,'valinta',.84);
  if (++lineAt < lines.length) { $('cardText').textContent = lines[lineAt]; return; }
  $('card').hidden = true; $('card').classList.remove('storyNight','morning');
  mode = 'play'; const done=afterCard; afterCard=null; done?.();
});

// ---- The menu ----
// The start page already shows the hero on the shared map, where the world will have them, so the
// village is built once and not again when the world answers (#1028).
function onMap(g) { g.early=true; g.client=7; Land.enterWorld(g); return g; }
function showMenu() {
  const g = readSave(); sure = false; mode = 'menu'; game = onMap(g || newGame()); kept = '';
  $('menu').hidden = false; $('go').hidden = broken; $('go').textContent = g ? 'Jatka' : 'Aloita'; $('fresh').hidden = !g && !broken;
  $('fresh').textContent = broken ? 'Aloita alusta' : 'Uusi peli';
  $('note').textContent = broken ? 'Tallennettua peliä ei voitu lukea. Se säilyy puhelimessa, mutta seikkailu alkaa alusta.' : g ? 'Taso ' + g.heroes[0].lvl + ' · ' + (c=>c.caption?.(g)??c.goals[g.q])(Chapters.get(g.chapter||1)) : '';
}
function begin(isNew) {
  Picture.latch();
  $('menu').hidden = true;
  if (window.AiPelitOutfits && AiPelitOutfits.isOpen && AiPelitOutfits.isOpen()) AiPelitOutfits.close();
  sfx('valinta',.25,isNew?1.2:.85);
  if (!isNew) { mode = 'play'; WorldLink.start(); return; }
  game = onMap(newGame()); mode='play'; Satchel.intro(); Stage.begin(); $('network').classList.add('first'); WorldLink.start();
}
$('go').addEventListener('click', () => { if (mode === 'menu') begin($('go').textContent === 'Aloita'); });
$('fresh').addEventListener('click', () => {
  if (mode !== 'menu') return;
  if (broken) {
    try {
      localStorage.setItem(KEY + 'tallennus-vanha', sourceSave ?? localStorage.getItem(KEY + 'tallennus'));
    } catch { WorldLink.stop('Tallennus epäonnistui. Tarkista puhelimen vapaa tila.'); return; }
  } else if (!sure) { sure = true; sfx('naksu',.14); $('fresh').textContent = 'Varmasti? Vanha peli häviää'; return; }
  begin(true);
});
if (window.AiPelitAsut3d && window.AiPelitOutfits) {
  const o = AiPelitAsut3d.setup({ default: 'haalari', button: 'asu', change(n) { G3D.dress(n); } });
  window.THREE_LIB.then(() => G3D.dress(o), () => {});
} else $('asu').hidden = true;

// ---- What happened, as sounds and numbers ----
const meltNotice='Risukko suli!';
let msg = '', msgT = 0, nums = [], stepT = 0;
// A short receipt has one row of its own and waits for a warning to pass.
let note = null;
function jot(s,t) { note={s,t}; }
const dead=new Set();
let msgKind='', packLives;
// News waits its turn (Satchel decides) and starts over when something cuts it short.
let headlines=[], headline=null;
// A piece told once goes on from where it was cut, and only the first time. Words about
// fighting stay up when the fight begins.
function tell(t,s,still=()=>true,once=false,fight=false) { headlines.push({t,s,still,once,fight}); }
function nextNews() {
  headlines=headlines.filter(n=>n.still());
  headline=headlines.shift();
  if(headline) say(headline.t,headline.s,'news');
  return !!headline;
}
function holdNews() {
  if(msgKind==='news' && msgT>0 && headline) {
    if(!headline.once) headlines.unshift(headline);
    else if(!headline.cut) headlines.unshift({...headline,cut:true,s:Math.max(1.5,msgT)});
    msgT=0;
  }
  headline=null;
}
// The way from the village into the forest takes nothing from the words the first fight needs.
function forgetNews(moved=false) {
  headlines=headlines.filter(n=>moved && n.fight);
  if(moved && headline?.fight) return;
  headline=null; if(msgKind==='news') msgT=0;
}
function warningActive() { return msgT>0 && msgKind==='pack'; }
function hidePlace(h) { return h.path.danger!==false || Satchel.danger(h); }
function say(t,s,kind='',lives) {
  if(kind==='place' && game && (hidePlace(game.heroes[0]) || msgKind==='news' && msgT>0 || Satchel.busy)) return;
  if(warningActive() && kind!=='pack' && !game.down) return;
  if(kind!=='news') holdNews();
  msg=t; msgT=s; msgKind=kind; packLives=lives;
}
function ageMessage(dt) {
  if(msgT>0 && msgKind==='news' && game) {
    if(mode!=='play') return;
    if(hidePlace(game.heroes[0]) && !headline?.fight || !headline?.still()) return holdNews();
  }
  msgT=Math.max(0,msgT-dt);
  if(!msgT || !game) return;
  const h=game.heroes[0];
  if(['place','region'].includes(msgKind) && hidePlace(h) || msgKind==='region' && mode!=='play') msgT=0;
  if(msgKind==='pack' && (game.down || h.hp<=0 || !game.foes.some(f=>packLives.includes(f.life) && f.hp>0 && f.awake &&
     f.st!=='home' && Math.hypot(f.x-h.x,f.z-h.z)<KIND[f.kind].see*1.7))) msgT=0;
  if(msgKind==='wait' && callGreen()) msgT=0;
  if(msgKind==='steer' && game.foes.some(f=>f.kind==='hirvi' && f.st==='stun')) msgT=0;
}
function happened() {
  const heard=new Set();
  for (const f of game.fx) {
    const [k, x, z, a, soft] = f;
    if(k==='hit' || k==='ouch') stung.set(k==='hit'?f[5]?.life:'me',game.t);
    // A friend's hit is seen on the enemy. The number and the sound are the friend's.
    if(k==='hit' && f[5]?.remote) { G3D.fx(f); continue; }
    if(k==='hit' && a>0) swordLesson=false;
    const key=k==='hit' ? f[5]?.life ?? k : ['fell','wake-foe'].includes(k) ? k+a : k;
    if (!heard.has(key)) {
      // Keep each foe's voice, but play the shared impact only once per update.
      if (k==='hit' && heard.has(k)) soundscape.combat(f);
      else eventSound(f);
      heard.add(key);
      heard.add(k);
    }
    G3D.fx(f);
    if (k === 'hit') {
      const bark=soft && game.foes.some(o=>o.kind==='hirvi' && o.life===f[5]?.life);
      if(bark) nums=nums.filter(n=>!n.bark);
      nums.push({ x, z, y:1.2, ...G3D.landed(f[5]), life:f[5]?.life ?? game.foes.find(o=>KIND[o.kind].ai==='stamp' && Math.hypot(o.x-x,o.z-z)<1)?.life, bark, t: 0.8, s: String(a), c: soft ? '#b9c3d6' : '#ffffff' });
    } else if (k === 'ouch') nums.push({ x, z, t: 0.8, s: '-' + a, c: '#ff6b6b' });
    else if (k === 'level') keep();
    else if (k === 'rest') { say('Tulen ääressä on turvallista', 2.5,'place'); keep(); }
    else if (k === 'area') { letGo(); keep(); }
    else if(k==='loot') $('bag').animate([{scale:'1'},{scale:'1.2',background:'#9d6922'},{scale:'1'}],500);
    else if(k==='hint') say(Deal.brief(x),4,Array.isArray(z)?'pack':'',z);
    else if (k === 'burn') keep();
    else if (k === 'wake-foe' && a!=='hirvi' && KIND[a]?.boss) { say(a==='louhi'?KIND[a].hint:KIND[a].name||'Hiiden hirvi', 3); }
    else if (k === 'down') {
      game.elkTip=x==='hirvi';
      if(!game.elkTip) say('Kaaduit. Palaat tulen ääreen.', 2.2);
    }
    else if (k === 'wake') {
      letGo(); keep();
      if(game.elkTip || game.chapter===1 && game.q===Q.ILPO) continue;
      const h=game.heroes[0],n=Land.chapter(Land.here(game));
      const next=Saga.tasks(n).map(e=>Saga.job(e,h.path,h.lvl)).find(j=>
        !j.round && j.q!==4 && Saga.reachable(game,j.target));
      say(n>=10?Chapters.get(n).caption(game):n===9?Chapters.get(9).caption(game):next?'Tehtävät · '+next.text+' · '+AREAS[next.target.area].name:!game.sword?'Palaa pajalle Hiljalassa.':n===2?'Metsästä rapuja saarella.':'Metsästä susia metsässä.',5);
    }
  }
  if(game.elkTip && game.chapter===1 && game.q===Q.HIRVI) {
    say('Väistä! Hirvi osuu puuhun – lyö!',game.down?2.2:4,'steer');
    if(!game.down) game.elkTip=false;
  }
  // Once the whole update is read: a number leaves with the enemy it belongs to.
  for(const [k,,,,life] of game.fx) if(k==='fell' && life!=null) dead.add(life);
  if(dead.size>256) dead.delete(dead.values().next().value);
  game.fx = [];
}

// ---- The words and buttons over the picture ----
function text(s, x, y, size, color, align, weight) {
  cx.font = `${weight || 700} ${size}px system-ui,sans-serif`; cx.textAlign = align || 'left'; cx.textBaseline = 'middle';
  cx.lineWidth = Math.max(3, size / 5); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(12,16,32,.75)'; cx.strokeText(s, x, y); cx.fillStyle = color; cx.fillText(s, x, y);
}
function bar(x, y, w, h, k, color, lost=k, white=0) {
  cx.fillStyle='rgba(12,16,32,.7)'; cx.beginPath(); cx.roundRect(x-2,y-2,w+4,h+4,h/2+2); cx.fill();
  // Cut from the whole rounded bar, so that even the last few points are as wide as they should be.
  const part=(from,to,c)=>{ if(to<=from) return;
    cx.save(); cx.beginPath(); cx.rect(x+w*from,y,w*(to-from),h); cx.clip();
    cx.fillStyle=c; cx.beginPath(); cx.roundRect(x,y,w,h,h/2); cx.fill(); cx.restore(); };
  k=clamp(k,0,1);
  part(0,k,color);
  if(white>0) part(k,clamp(lost,0,1),`rgba(255,255,255,${white})`);
}
// What a confirmed blow took shows white for a moment. Healing, a new level, a fall or a new
// connection changes the bar without a flash.
const healths=new Map(), stung=new Map();
function health(key,x,y,w,h,f,color) {
  let o=healths.get(key);
  if(!o || o.max!==f.maxHp || game.t<o.at) { o={}; if(healths.size>40) healths.clear(); healths.set(key,o); }
  if(f.hp<o.hp && game.t-(stung.get(key)??-9)<.4) { o.from=game.t-o.at<.45?Math.max(o.from,o.hp/o.max):o.hp/o.max; o.at=game.t; stung.delete(key); }
  Object.assign(o,{hp:f.hp,max:f.maxHp});
  bar(x,y,w,h,f.hp/f.maxHp,color,o.from,o.at===undefined?0:1-(game.t-o.at)/.45);
}
function round(b, fill, icon, label, k, dim) {
  cx.globalAlpha = 0.85; cx.fillStyle = fill; cx.beginPath(); cx.arc(b.x, b.y, b.r, 0, TAU); cx.fill(); cx.globalAlpha = 1;
  if (k !== undefined && k < 1) { cx.strokeStyle = '#fff'; cx.lineWidth = 4; cx.beginPath(); cx.arc(b.x, b.y, b.r - 2, -TAU / 4, -TAU / 4 + TAU * k); cx.stroke(); }
  if (icon) { cx.font = b.r * 0.72 + 'px system-ui'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#fff'; cx.globalAlpha = dim ? .35 : 1; cx.fillText(icon, b.x, b.y - (label ? 5 : 0)); cx.globalAlpha = 1; }
  if (label) text(label, b.x, b.y + (icon ? b.r * 0.58 : 0), icon ? 12 : Math.min(17, b.r * 3.1 / label.length), '#fff', 'center');
}
// The fire's charges as a ring in three parts: a full part is one use, the next one fills.
function charges(x,y,r,word) {
  const part=TAU/HERO.words, gap=.2;
  cx.save(); cx.lineCap='butt';
  for(let i=0;i<HERO.words;i++) {
    const from=-TAU/4+part*i+gap/2, k=clamp(word-i,0,1);
    const arc=(k,color,width)=>{ cx.beginPath(); cx.arc(x,y,r,from,from+(part-gap)*k); cx.strokeStyle=color; cx.lineWidth=width; cx.stroke(); };
    arc(1,'#141a2e',6);
    if(k>0) arc(k,k<1?'#d9b48c':'#ffd45a',4);
  }
  cx.restore();
}
// The stick reads on snow and in the dark: a pale rim and a dark one, inside the same circle.
function drawStick({x,y,x0,y0}) {
  const disc=(x,y,r,fill,...rims)=>{
    cx.beginPath(); cx.arc(x,y,r,0,TAU); cx.fillStyle=fill; cx.fill();
    for(const [inset,color] of rims) { cx.beginPath(); cx.arc(x,y,r-inset,0,TAU); cx.strokeStyle=color; cx.lineWidth=2.5; cx.stroke(); }
  };
  disc(x0,y0,STICK*1.25,'rgba(24,34,62,.3)',[1.25,'rgba(16,22,42,.85)'],[3.75,'rgba(255,255,255,.9)']);
  disc(x,y,22,'rgba(255,255,255,.92)',[1.25,'#10162a']);
}
// The way ahead, as one of two marks: flat on the snow in front of the hero while the goal is
// far, and still above the goal once it is near. One fades out before the other fades in.
const turnBy=a=>Math.atan2(Math.sin(a),Math.cos(a));
function storyArrow(g,lo,was,dt,door) {
  const goal=door||goalSpot(g), way=Land.guide(g,goal);
  if(!way) return null;
  const h=g.heroes[0], dx=way.x-h.x, dz=way.z-h.z, d=Math.hypot(dx,dz);
  if(was && (was.generation!==g.generation || Math.hypot(h.x-was.hx,h.z-was.hz)>4 || Math.hypot(goal.x-was.gx,goal.z-was.gz)>4)) was=null;
  const at=G3D.project(goal.x,2.7,goal.z);
  // The picture moves in on a resting hero: the mark then waits under the top bar.
  if(at && was?.drop && at[1]>lo-60) at[1]=Math.max(at[1],lo);
  const near=way.x===goal.x && way.z===goal.z && d<(was?.drop?6.5:5) && roomFor(at,lo,was?.drop?0:20);
  const target=Math.atan2(dx,dz);
  let {drop,fade,w,dim,run,vx,vz}=was || {drop:near,fade:0,w:target,dim:1,run:0,vx:0,vz:0};
  const off=turnBy(target-w), next=w+clamp(off*(1-Math.exp(-12*dt)),-5*dt,5*dt), reach=Math.min(1.5,d);
  // A turn that would point into a wall on its way is made while the mark is out of sight.
  if(drop!==near || !drop && Math.abs(off)>.1 && !Land.free(g,h,Math.sin(next),Math.cos(next),reach)) {
    fade-=dt/.12;
    if(fade<=0 || drop && !at) { drop=near; fade=0; w=target; }
  } else { w=drop?target:next; fade=Math.min(1,fade+dt/.15); }
  // Somebody already running the right way needs only a hint of it.
  if(was && dt>0) {
    const k=1-Math.exp(-10*dt);
    vx+=((h.x-was.hx)/dt-vx)*k; vz+=((h.z-was.hz)/dt-vz)*k;
  }
  const speed=Math.hypot(vx,vz);
  run=speed>2 && (vx*dx+vz*dz)/(speed*Math.max(d,.01))>.8?run+dt:0;
  dim=run>1?Math.max(.3,dim-dt*1.8):Math.min(1,dim+dt*2.4);
  const mark={drop,w,dim,run,vx,vz,fade,hx:h.x,hz:h.z,gx:goal.x,gz:goal.z,generation:g.generation};
  // Past an oval round the whole hero, so it lies clear of the hat and the weapon.
  const ux=Math.sin(w), uz=Math.cos(w);
  const feet=G3D.project(h.x,0,h.z), step=G3D.project(h.x+ux,0,h.z+uz), hat=G3D.project(h.x,2.4,h.z);
  if(!feet || !step || !hat) return null;
  if(drop) {
    // Right at the goal the button speaks for it: the mark never lies on the hero.
    const by=Math.hypot(at[0]-feet[0],at[1]-clamp(at[1],hat[1],feet[1]));
    return {...mark,x:at[0],y:at[1],a:Math.PI/2,alpha:fade*clamp((by-26)/14,0,1)};
  }
  const px=step[0]-feet[0], py=step[1]-feet[1], half=(feet[1]-hat[1])/2, rx=half*2.9, ry=half*3;
  const A=(px/rx)**2+(py/ry)**2, B=py*half/ry**2, C=(half/ry)**2-1;
  let far=(-B+Math.sqrt(B*B-A*C))/A;
  // The ground shrinks with distance: measure the first guess and correct it.
  const guess=G3D.project(h.x+ux*far,0,h.z+uz*far);
  if(!guess) return null;
  far*=Math.hypot(px,py)*far/Math.hypot(guess[0]-feet[0],guess[1]-feet[1]);
  const mx=h.x+ux*far, mz=h.z+uz*far, on=G3D.project(mx,0,mz);
  return on && {...mark,x:on[0],y:on[1],a:Math.atan2(py,px),mx,mz,alpha:fade*dim};
}
// The mark above a goal must not lie on the controls or outside the picture. It
// needs more room to appear than to stay, so that it never blinks at an edge.
function roomFor(p,lo,more) {
  if(!p || p[0]<34+more || p[0]>W-34-more || p[1]<lo+more || p[1]>H-(LAND?70:190)-more) return false;
  return !LAND || buttons().every(b=>Math.hypot(b.x-p[0],b.y-p[1])>b.r+24+more) &&
    (!stick || Math.hypot(stick.x0-p[0],stick.y0-p[1])>STICK*1.25+24+more && Math.hypot(stick.x-p[0],stick.y-p[1])>46+more);
}
const ARROW=[[13,0],[-8,-10],[-3,0],[-8,10]];
function paintArrow(arrow,color,alpha) {
  const {drop,x,y,w,mx,mz}=arrow, ux=Math.sin(w), uz=Math.cos(w);
  const points=ARROW.map(([f,s])=>drop?[x-s,y+f]:G3D.project(mx+(ux*f+uz*s)*.05,0,mz+(uz*f-ux*s)*.05));
  if(!points.every(Boolean)) return;
  cx.save(); cx.globalAlpha=alpha*arrow.alpha;
  cx.fillStyle=color; cx.strokeStyle='rgba(12,16,32,.8)'; cx.lineWidth=3; cx.lineJoin='round';
  cx.beginPath(); for(const p of points) cx.lineTo(p[0],p[1]);
  cx.closePath(); cx.stroke(); cx.fill(); cx.restore();
}
// The preview follows aim. Only the server can lock a tree.
// Several parts of one picture ask for the same path, and the search is slow on a phone.
let pathOf=[],pathEnd;
function elkPath(g,f) {
  const now=[g,g.t,f,f.x,f.z,f.dx,f.dz];
  if(!f.lane && now.some((v,i)=>v!==pathOf[i])) { pathEnd=elkLane(g,f); pathOf=now; }
  const end=f.lane||pathEnd;
  const remaining=f.st==='act' && !f.lane?14*f.t:56;
  return {length:Math.min(remaining,Math.hypot(end.x-f.x,end.z-f.z)),tree:end.tree};
}
// The ways out of a locked charge, one for each side at most: [side, dx, dz]. Straight aside
// first, then slanting. A way counts only when the hero gets out before the elk arrives, on
// foot or with a roll that is ready, and nothing announced waits on it or where a roll ends.
let leaning={};
function clearWays(g,f,h,x,z) {
  if(leaning.f!==f.life || leaning.n!==f.n) leaning={f:f.life,n:f.n};
  if(h.dodge>0 || WorldLink.silence()>.35) return [];
  const reach=KIND[f.kind].r+.7, off=(h.z-z)*f.dx-(h.x-x)*f.dz;
  const time=(f.st==='wind'?Math.max(0,f.t):0)+contactAt(h.x-x,h.z-z,f.dx,f.dz,reach)/14;
  const others=[...g.foes,...g.shots].filter(o=>o!==f && !o.mine && (o.hp===undefined?o.t>0:
    o.hp>0 && (o.st==='wind' || o.st==='act') && (KIND[o.kind].ai||o.kind)!=='halla'));
  // Seconds until the first of them hits this place, or 9 when none does.
  // Its own body counts too, also right behind it.
  const struck=at=>Math.min(9,...others.map(o=>o.hp && Math.hypot(at.x-o.x,at.z-o.z)<1.3 ?
    (o.st==='wind'?Math.max(0,o.t):0) : FightFrame.landing(g,o,at)??9));
  const ready=h.dodgeCd<=0, roll=HERO.dodgeV*HERO.dodge, ways=[];
  for(const side of [-1,1]) {
    const need=reach+.1-off*side;
    const good=lean=>{
      const size=Math.hypot(1,lean), dx=(-f.dz*side+f.dx*lean)/size, dz=(f.dx*side+f.dz*lean)/size, far=need*size;
      if(far>HERO.speed*time && !(ready && far<=roll && far<HERO.dodgeV*time)) return;
      const angle=Math.atan2(dx,dz);
      if(ready && dodgeWay(g,h,angle)!==angle) return;
      const at={x:h.x,z:h.z}, end=Math.max(far,ready?roll:0), step=.3;
      // Whoever stands in another's way already may leave it, but never enter one.
      let inside=struck(at)<9;
      for(let gone=0;gone<end;gone+=step) {
        const d=Math.min(step,end-gone), was={...at};
        heroWalk(g,at,dx*d,dz*d,HERO.r);
        if(gone<far && Math.hypot(at.x-was.x,at.z-was.z)<d*.98) return;
        const due=struck(at);
        if(due<9 && (!inside || due<(gone+d)/(ready?HERO.dodgeV:HERO.speed))) return;
        inside=due<9;
      }
      // A wall can stop the end of a roll short, or turn it back towards the elk.
      const last={x:h.x,z:h.z};
      heroWalk(g,last,dx*end,dz*end,HERO.r);
      if([at,last].some(o=>struck(o)<9 || Math.abs((o.z-z)*f.dx-(o.x-x)*f.dz)<reach+.09)) return;
      return [side,dx,dz,far];
    };
    const kept=leaning[side], leans=[0,.6,-.6];
    if(kept) leans.unshift(kept);
    for(const lean of leans) {
      const way=good(lean);
      if(way) { leaning[side]=lean; ways.push(way); break; }
    }
  }
  // Across the elk's whole way only when the near side is closed.
  if(ways.length>1 && Math.abs(ways[0][3]-ways[1][3])>1.2) ways.splice(ways[0][3]>ways[1][3]?0:1,1);
  return ways;
}
// The one tree a turning elk is led to. It is chosen once for each charge and kept while
// the aim sweeps past gaps between the trees, so the mark neither jumps nor blinks.
let guide=null;
const inSight=t=>{ const p=G3D.project(t.x,1.5,t.z); return p && p[0]>24 && p[0]<W-24 && p[1]>110 && p[1]<H-110 && p; };
const chargeLocked=f=>f.st==='act' || !!f.lane || f.t<=.35*(f.half?.78:1);
function elkGuide(g,f) {
  if(f.st!=='wind' || f.move!=='charge' || chargeLocked(f) || f.hp<=0 || g.down) { guide=null; return null; }
  if(!guide || guide.f!==f.life || guide.g!==g.generation || f.t>guide.t+.2 || Math.abs(g.t-guide.at)>.5) guide={f:f.life,g:g.generation,turn:0,tree:null};
  guide.t=f.t; guide.at=g.t;
  // The aim's own tree first. If it is out of the picture or there is none, look to both
  // sides, a little further in each picture: every candidate is one a charge that way hits.
  for(let i=0;i<2 && !guide.tree && guide.turn<25;i++) {
    const n=guide.turn++, a=(n%2?1:-1)*Math.ceil(n/2)*.09, s=Math.sin(a), c=Math.cos(a);
    const {tree}=n?elkLane(g,{...f,dx:f.dx*c-f.dz*s,dz:f.dx*s+f.dz*c}):elkPath(g,f);
    if(tree && inSight(tree)) guide.tree=tree;
  }
  return guide.tree;
}
// Shown only beside the words that explain it.
function guideMark(f) {
  const tree=signboard.words.includes(STEER) && elkGuide(game,f), p=tree && inSight(tree);
  if(!p) return;
  cx.save();
  // Quiet while another danger lands first.
  if(FightFrame.place(f)<0) cx.globalAlpha=.5;
  text('◎',p[0],p[1],32,'#ffda55','center');
  cx.restore();
}
const STEER='Ohjaa kohti puuta';
// Where the hero stands in the picture, from the hat to the boots.
function bodyBox(h) {
  const top=G3D.project(h.x,2.1,h.z), foot=G3D.project(h.x,0,h.z);
  return top && foot && {x:(top[0]+foot[0])/2,y:(top[1]+foot[1])/2,w:16,h:Math.abs(foot[1]-top[1])/2};
}
// Where an enemy's body is in the picture: a blow that throws it back moves it there little by little.
const bodyOf=f=>G3D.bodyAt?.(f.life)||f;
// The stars of a stunned enemy: over its back, on the side away from the hero, and never on the hero.
function dizzy(f,h) {
  f=bodyOf(f);
  const d=Math.hypot(f.x-h.x,f.z-h.z)||1, k=.6/d;
  const p=G3D.project(f.x+(f.x-h.x)*k,1.9,f.z+(f.z-h.z)*k), b=p && bodyBox(h);
  if(!b) return p;
  const x=b.w+26-Math.abs(p[0]-b.x), y=b.h+15-Math.abs(p[1]-b.y);
  if(x<=0 || y<=0) return p;
  // The shorter way out, on the enemy's own side.
  return x<y?[p[0]+(p[0]<b.x?-x:x),p[1]]:[p[0],p[1]+(p[1]<b.y?-y:y)];
}
function elkLesson(f,h) {
  const gold='#ffda55', blue='#76efff';
  if(f.st==='stun') {
    const p=f.kind!=='hirvi' && dizzy(f,h);
    if(p) for(let i=0;i<3;i++) {
      const t=game.t*4+i*TAU/3;
      text('★',p[0]+Math.cos(t)*18,p[1]+Math.sin(t)*6,14,gold,'center');
    }
    return {label:'Lyö nyt!'};
  }
  if((f.st==='wind' || f.st==='act') && f.move==='charge') {
    if(!chargeLocked(f)) return {label:STEER};
    // One thing at a time: a tree to aim at while the elk still turns, then which way
    // to step, until the elk can no longer reach the hero.
    const path=elkPath(game,f);
    // Quiet while another danger lands first.
    const quiet=FightFrame.place(f)<0;
    // The same reach as in the world, from where the elk has run to by now.
    const ran=f.st==='act'?Math.min(path.length,14*Math.min(.35,Math.max(0,WorldLink.silence()||0))):0;
    const hit=contactAt(h.x-f.x-f.dx*ran,h.z-f.z-f.dz*ran,f.dx,f.dz,KIND[f.kind].r+.7);
    if(!(hit<=path.length-ran)) return {label:''};
    const p=G3D.project(h.x,1,h.z);
    if(p) {
      cx.save();
      if(quiet) cx.globalAlpha=.5;
      cx.translate(...p);
      cx.beginPath();
      let turned=0;
      for(const [sign,dx,dz,far] of clearWays(game,f,h,f.x+f.dx*ran,f.z+f.dz*ran)) {
        const seen=G3D.project(h.x+dx*far,1,h.z+dz*far), q=G3D.project(h.x+dx*sign,1,h.z+dz*sign);
        if(!seen || !q || seen[0]<12 || seen[0]>W-12 || seen[1]<12 || seen[1]>H-12) continue;
        const angle=Math.atan2(q[1]-p[1],q[0]-p[0]);
        cx.rotate(angle-turned); turned=angle;
        cx.moveTo(sign*42,0); cx.lineTo(sign*64,0);
        cx.moveTo(sign*55,-9); cx.lineTo(sign*64,0); cx.lineTo(sign*55,9);
      }
      cx.lineJoin='round';
      cx.strokeStyle='#132238'; cx.lineWidth=9; cx.stroke();
      cx.strokeStyle=blue; cx.lineWidth=5; cx.stroke();
      cx.restore();
    }
    return {label:'Väistä sivuun!',dodge:true};
  }
  if(f.st==='wind') return {label:'Väistä tömäys!',dodge:f.t<.42 && Math.hypot(f.x-h.x,f.z-h.z)<STOMP+.2};
  if(f.st==='act') return {label:''};
  return {label:'Houkuttele hirvi päin puuta'};
}
function barkShield(x,y) {
  cx.save();
  cx.translate(x,y);
  cx.beginPath();
  cx.moveTo(0,-17); cx.lineTo(15,-11); cx.quadraticCurveTo(15,9,0,17);
  cx.quadraticCurveTo(-15,9,-15,-11); cx.closePath();
  cx.fillStyle='#254568'; cx.fill();
  cx.strokeStyle='#bcf3ff'; cx.lineWidth=3; cx.stroke();
  cx.restore();
}
let lastStoryArrow, doorArrows=new Map(), arrowRest=0;
const underAttack=h=>game.foes.some(f=>f.hp>0 && f.awake && !['idle','home'].includes(f.st) && Math.hypot(f.x-h.x,f.z-h.z)<KIND[f.kind].see*1.7) ||
  game.shots.some(s=>!s.mine && Math.hypot(s.x-h.x,s.z-h.z)<=s.v*s.t+1);
function bossTitle(f,h) {
  if(KIND[f.kind].ai!=='stamp') return KIND[f.kind].name||'Hiiden hirvi';
  return f.opening?(f.side && (h.x>=f.x?1:-1)===f.side?'Vaihda puolta!':'Lyö nyt!'):
    f.casts?(f.side?'Pois punaiselta!':'Ulos kehästä!'):f.side?'Seuraa terää':'Kehä neidon alle';
}
// The row under the hero's health, beside the drink. No button ever comes there.
const stripSpace=()=>({x:SAFE.l+80,w:LAND?190:Math.min(300,W-SAFE.l-SAFE.r-96),y:SAFE.t+63});
// Letters are the slow part on a phone. The dark strip and its words are painted
// once and copied until they change. Plain letters: an outline costs more yet.
const signboard=document.createElement('canvas');
let signKey;
// The six seeds sit in the middle, or as far right as "Lyö nyt!" before them needs.
const seedsAt=(x,w)=>x+Math.min(w-67,Math.max(w/2-32.5,72));
function stripWords(x,y,w,h,title,label,color,strike) {
  const left=Math.floor((x-6)*DPR)/DPR,up=Math.floor((y-1)*DPR)/DPR;
  const key=[x,y,w,h,DPR,title,label,color,strike].join('|');
  if(key!==signKey) {
    signKey=key; signboard.words=[title];
    signboard.width=Math.ceil((w+14)*DPR); signboard.height=Math.ceil((h+2)*DPR);
    const to=signboard.getContext('2d'),middle=x+w/2;
    to.setTransform(DPR,0,0,DPR,-left*DPR,-up*DPR);
    to.fillStyle='rgba(12,20,34,.72)';
    to.beginPath(); to.roundRect(x-6,y-1,w+12,h,9); to.fill();
    const face=(size,weight=700)=>{ to.font=`${weight} ${size}px system-ui,sans-serif`; };
    const text=(s,at,down)=>to.fillText(s,at,down);
    to.textAlign='center'; to.textBaseline='middle';
    face(13); to.fillStyle='#d8ffe9'; text(title,middle,y+9);
    to.fillStyle=color;
    if(strike) { face(13,800); to.textAlign='right'; text(label,seedsAt(x,w)-10,y+37); }
    // The help goes first when the row is short.
    else for(let size=13;label && size>10;size--) {
      face(size);
      if(to.measureText(label).width>w) { if(size===11) label=''; continue; }
      text(label,middle,y+37); break;
    }
    if(label) signboard.words.push(label);
  }
  cx.drawImage(signboard,left,up,signboard.width/DPR,signboard.height/DPR);
}
function bossStrip(f,h,{x,w,y},lesson,strike,dodge) {
  const elk=f.kind==='hirvi',stun=f.st==='stun';
  const help=!elk?'':stun?(strike?'Lyö nyt!':''):lesson?.label||'';
  stripWords(x,y,w,elk?46:34,bossTitle(f,h),help,stun?'#ffda55':dodge?'#76efff':'#fff',stun && strike);
  health(f.life,x+2,y+19,w-4,7,f,!elk && f.st==='stun'?'#ffd45a':'#58c98f');
  if(elk && stun) {
    // Six gold seeds of 0.4 seconds. The health stays green beside them, and they
    // keep one place whether or not "Lyö nyt!" is there.
    const left=FightView.remaining(f)/.4,start=seedsAt(x,w);
    for(let i=0;i<6;i++) {
      cx.beginPath(); cx.arc(start+i*13,y+37,4,0,TAU);
      cx.fillStyle='rgba(12,16,32,.8)'; cx.fill();
      const k=clamp(left-i,0,1);
      if(k) { cx.beginPath(); cx.arc(start+i*13,y+37,4*Math.sqrt(k),0,TAU); cx.fillStyle='#ffda55'; cx.fill(); }
    }
  }
}
// Someone out of the picture throws: an arrow to where it comes from, and the shard
// itself once it is on its way. Until then the thrower still takes aim.
function shotSign(x,y,angle,thrown) {
  cx.save(); cx.translate(x,y); cx.rotate(angle);
  cx.lineJoin='round';
  cx.beginPath(); cx.moveTo(17,0); cx.lineTo(5,-13); cx.lineTo(5,13); cx.closePath();
  cx.strokeStyle='#411428'; cx.lineWidth=5; cx.stroke(); cx.fillStyle='#ff4933'; cx.fill();
  cx.beginPath(); cx.arc(-4,0,12,0,TAU); cx.fillStyle='#411428'; cx.fill();
  cx.strokeStyle='#ff4933'; cx.lineWidth=3; cx.stroke();
  if(!thrown) { cx.restore(); return; }
  cx.beginPath(); cx.moveTo(-12,0); cx.lineTo(-4,-4.5); cx.lineTo(4,0); cx.lineTo(-4,4.5); cx.closePath();
  cx.fillStyle='#e4fbff'; cx.fill();
  cx.restore();
}
// Damage beside the one who was hit, never over a health bar, an instruction, a mark
// or another number. The newest is placed first; when nothing is free the oldest goes.
function damageNumbers(dt,{marks,icon},taken) {
  nums=nums.filter(n=>(n.t-=dt)>0);
  if(!nums.length) return;
  const placed=[...taken], put=(x,y,w,h)=>placed.push({x,y,w,h});
  for(const m of marks) if(!m.star) put(m.x,m.y,17,17);
  if(icon) put(icon.x,icon.y,icon.r+4,icon.pinned?29:20);
  // Never over the hero, nor over a friend's hat.
  const own=bodyBox(game.heroes[0]);
  if(own) put(own.x,own.y,own.w,own.h);
  for(const o of game.others||[]) { const q=o.hp>0 && G3D.project(o.x,1.8,o.z); if(q) put(q[0],q[1],15,15); }
  const labels=[];
  for(let i=nums.length-1;i>=0;i--) {
    const n=nums[i];
    // The number rises from where the blow landed and fades there, wherever the enemy goes.
    const q=G3D.project(n.x,(n.y??1.55)+.45+(.8-n.t)*1.6,n.z);
    if(!q || q[0]<0 || q[0]>W) continue;
    cx.font='800 17px system-ui,sans-serif';
    const r=Math.max(n.bark?19:0,cx.measureText(n.s).width/2+4), half=n.bark?19:11.5;
    // Put older hits above the latest one even if the victim moved.
    const newer=n.life==null?null:labels.findLast(l=>l.life===n.life);
    const base=newer?Math.min(q[1],newer.y-half-newer.h):q[1];
    const center=clamp(q[0],r,W-r);
    const free=(x,y)=>x>=r && x<=W-r && y>=SAFE.t+half && placed.every(o=>Math.abs(x-o.x)>=r+o.w-.01 || Math.abs(y-o.y)>=half+o.h-.01);
    // Where it was a moment ago, then the nearest free place beside or above.
    let at=n.off && [center+n.off[0],base+n.off[1]], cost=0;
    if(!at || !free(...at)) { at=null; cost=Infinity; }
    for(let up=0;up<cost && up<160;up+=5) {
      const y=base-up;
      for(const x of [center,...placed.filter(o=>Math.abs(y-o.y)<half+o.h).flatMap(o=>[o.x-o.w-r,o.x+o.w+r])])
        if(up+Math.abs(x-center)<cost && free(x,y)) { at=[x,y]; cost=up+Math.abs(x-center); }
    }
    if(!at) continue;
    const [x,y]=at;
    n.off=[x-center,y-base];
    labels.push({x,y,h:half,life:n.life}); put(x,y,r,half);
    cx.globalAlpha=Math.min(1,n.t*3)*clamp((n.t-.17)*2.5,0,1)*(dead.has(n.life)?clamp(G3D.fallLeft(n.life)*4,0,1):1);
    if(n.bark) barkShield(x,y);
    text(n.s,x,y,17,n.c,'center',800);
    cx.globalAlpha=1;
  }
}
function hud(dt,refresh=false) {
  if(mode!=='play') FightView.cancel();
  ageMessage(dt);
  if(refresh) Satchel.refresh(dt,true);
  else if(game) Satchel.present(dt);
  if(game) Arrival.frame(dt);
  const guidance=game?ElkTrail.frame(game,game.heroes[0],dt):1;
  if(game && ElkTrail.opened()) { say(meltNotice,2.5,'place'); keep(); }
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  if (G3D.failed) { text('Tämä puhelin ei osaa piirtää 3D:tä.', W / 2, H / 2, 17, '#fff', 'center'); return; }
  if (mode === 'menu' || mode === 'card') return;
  const h = game.heroes[0], top = SAFE.t + 16, bw = Math.min(190, W - SAFE.l - SAFE.r - 286), bx = SAFE.l + 78;
  if(mode==='play') Arrival.paint();
  // A calm talk needs the whole picture. Anything uncertain brings the bars back.
  const calmTalk=Stage.quiet || mode==='talk' && !hidePlace(h) && WorldLink.age()<1;
  if(!calmTalk) {
    health('me',bx, SAFE.t + 12, bw, 13, h, h.hp / h.maxHp > 0.3 ? '#e2475a' : '#ff8a3c');
    text('Taso ' + h.lvl, bx, SAFE.t + 37, 13, '#ffe9a8');
    // Experience is a thin line, so an empty one can't pass for another health bar.
    cx.fillStyle='rgba(255,212,90,.3)'; cx.fillRect(bx,SAFE.t+48,bw,1);
    cx.fillStyle='#ffd45a'; cx.fillRect(bx,SAFE.t+47,bw*clamp(h.xp/xpFor(h.lvl),0,1),3);
  }
  if (Stage.quiet) return;
  if (mode === 'talk') IlpoScene.overlay(dt,h);
  if (mode === 'talk' || mode === 'bag') return;
  const boss = Satchel.boss, y0 = LAND ? top + 6 : top + 86;
  // The way ahead can wait while something attacks. A second of peace brings it back.
  arrowRest=underAttack(h)?1:Math.max(0,arrowRest-dt);
  lastStoryArrow=IlpoScene.handing || IlpoScene.naming || G3D.elkFall() || boss || arrowRest || game.chapter===1 && foeClose()?null:storyArrow(game,y0+30,lastStoryArrow,dt);
  IlpoScene.overlay(dt,h);
  const woods=game.chapter===13 && Land.here(game)==='13:lehto' && Chapters.get(13);
  if(woods) {
    const n=Chapters.noise(h),color=n<2?'#99faff':'#ffdc72';
    const side=bw>=110,x=side?bx+bw:SAFE.l+14,y=SAFE.t+(side?37:126);
    text(['Hiljaa','Hiivin','Juoksen','Melu'][n],x,y,12,color,side?'right':'left');
    const v=h.forest,scene=woods.scene(game);
    if(scene?.gate) {
      const o=v?.helpers?.find(id=>game.others?.some(a=>a.id===id));
      const name=game.others?.find(a=>a.id===o)?.name;
      const at=G3D.project(scene.gate.x,3.8,scene.gate.z-2.65);
      if(at) text(v?.alert?'Kuuli sinut!':v?.open?'Kuulee: '+(name||'käki'):'Kuuntelee',at[0],at[1],14,
        v?.alert?'#ff8b76':v?.open?'#89ffab':'#fff2c5','center');
    }
  }
  const doors=[4,7,13].includes(game.chapter) && game.seek===undefined && !boss && Chapters.get(game.chapter).next(game);
  if(woods && doors && woods.scene(game)?.bird && !h.forest?.open) doors.push(woods.scene(game).bird);
  // Each of several goals keeps its own mark, whatever order they come in.
  const many=doors.length>1 && !(arrowRest || woods && h.forest?.phase==='rush') &&
    (woods || Land.here(game)===game.chapter+':'+Chapters.get(game.chapter).scene(game).land);
  const marks=many?doors.map(o=>[o.x+','+o.z,storyArrow(game,y0+30,doorArrows.get(o.x+','+o.z),dt,o)]):[];
  doorArrows=new Map(marks);
  if(many) marks.forEach(([,m],i)=>m && paintArrow(m,woods?['#6cffff',doors[i].act==='d'?'#ff6155':'#ffd45a'][i]||'#ffd45a':'#ffd45a',guidance));
  else if(lastStoryArrow && !(woods && h.forest?.phase==='rush' && game.seek===undefined)) paintArrow(lastStoryArrow,'#ffd45a',guidance);
  for (const o of [h,...game.others || []]) {
    const effect=o.shield?'Kilpi '+Math.ceil(o.shield):o.wordT>0?Saga.tree[o.action]?.[0]:null;
    const at=effect && G3D.project(o.x,2.9,o.z);
    if(at) text(effect,at[0],at[1],13,'#b1ffed','center');
  }
  for (const o of game.others || []) {
    const at = G3D.project(o.x,2.4,o.z);
    if (at && Math.hypot(o.x-h.x,o.z-h.z)>0.5) text(o.name,at[0],at[1],13,'#b1ffed','center');
  }
  // What the damage numbers go round: the bars and the words, by middle and half size.
  const spots=[{x:bx+bw/2,y:SAFE.t+29,w:bw/2+4,h:22}];
  for (const f of game.foes) if (f.hp < f.maxHp && !KIND[f.kind].boss) { const at=bodyOf(f), q = G3D.project(at.x, f.kind==='halla'?3.1:2.2, at.z); if (q) { health(f.life,q[0]-18,q[1],36,4,f,'#ff7a5c'); spots.push({x:q[0],y:q[1]+2,w:20,h:4}); } }
  for(const f of game.foes) if(!KIND[f.kind].boss && f.st==='stun') elkLesson(f,h);
  const warnings=FightView.markers(h,boss);
  let dodgeCue=warnings.dodge;
  for(const {x,y,angle,star,later,shot,thrown} of warnings.marks) {
    if(star) { FightView.paint(warnings.icon); continue; }
    if(shot) { shotSign(x,y,angle,thrown); continue; }
    cx.save();
    cx.translate(x,y);
    cx.rotate(angle);
    if(later) { cx.globalAlpha=.75; cx.scale(.75,.75); }
    cx.beginPath(); cx.moveTo(13,0); cx.lineTo(-7,-10); cx.lineTo(-7,10); cx.closePath();
    cx.strokeStyle='#411428'; cx.lineWidth=4; cx.stroke();
    cx.fillStyle='#ff4933'; cx.fill();
    cx.restore();
  }
  const highBar = !LAND && boss?.kind === 'louhi';
  // The elk's ground cues never wait for its strip.
  const lesson=boss?.kind==='hirvi' && !game.down && elkLesson(boss,h);
  if(lesson) {
    // Another enemy about to strike comes before the elk's lesson, unless the elk is first.
    if(warnings.dodge && !(['wind','act'].includes(boss.st) && FightFrame.place(boss)>0)) lesson.label='';
    dodgeCue ||= lesson.dodge;
  }
  const strip=boss && !highBar && boss.kind!=='nielu' && (!LAND || boss.kind==='hirvi') && stripSpace();
  if (boss && !strip) {
    const w = Math.min(300, W - 60), y = highBar ? top + 104 : y0 + (LAND ? (boss.kind==='nielu'?56:40) : 68);
    // Leave time for the snapshot to arrive and the roll to reach the world.
    if(boss.kind==='nielu' && boss.st==='wind')
      bar(W/2-w/2,y+15,w,6,Math.min(1,(boss.t0-boss.t)/(boss.t0-.2)),'#ff9348');
    const breath=boss.st==='wind'?(boss.t<.5?'VÄISTÄ!':LAND?'Väistä kun palkki täyttyy':'Nielu · väistä palkin täyttyessä'):
      boss.st==='rest' && h.gleam?'Valo tarttui · lyö!':'Nielu · odota imaisua';
    if(!highBar) text(boss.kind==='nielu'?breath:bossTitle(boss,h),W/2,y-16,14,'#d8ffe9','center');
    health(boss.life,W/2-w/2,y,w,9,boss,boss.st==='stun'?'#ffd45a':'#58c98f');
    spots.push({x:W/2,y:y-6,w:w/2+4,h:22});
  }
  if(strip && FightView.met(boss)) {
    bossStrip(boss,h,strip,lesson,warnings.strike,lesson?.dodge);
    if(lesson) guideMark(boss);
    spots.push({x:strip.x+strip.w/2,y:strip.y+22,w:strip.w/2+6,h:23});
  }
  const row=SAFE.l+75+(W-SAFE.l-SAFE.r-84)/2, taken=!$('tasks').classList.contains('slim');
  if(note && msgT<=0 && !boss && !taken && !Satchel.busy && $('hint').hidden && !warnings.icon && !warnings.marks.length && !warnings.busy) {
    if((note.t-=dt)<=0) note=null;
    else { cx.globalAlpha=Math.min(1,note.t*2); text(note.s,LAND?W/2:row,SAFE.t+(LAND?24:80),15,'#ffe9a8','center'); cx.globalAlpha=1; }
  }
  // The strip has the one instruction of the elk's fight.
  if (msgT > 0 && !(lesson && strip && msgKind==='steer')) { cx.globalAlpha = Math.min(1, msgT * 2); let s = 21;
    const cast=msg===meltNotice && !LAND && buttons().find(b=>b.id==='cast');
    // Upright a message has the notices' own row, so it covers nobody.
    const high=!LAND && !highBar && !cast && boss?.kind!=='hirvi' && !warnings.icon, wide=high?W-SAFE.l-SAFE.r-90:LAND && msgKind==='news'?W/2+10:W-30;
    cx.font = `800 ${s}px system-ui,sans-serif`; while (s > (high?17:13) && cx.measureText(msg).width > wide) cx.font = `800 ${--s}px system-ui,sans-serif`;
    const lines=[''];
    for(const word of msg.split(' ')) {
      if(lines.at(-1) && cx.measureText(lines.at(-1)+' '+word).width>wide) lines.push('');
      lines[lines.length-1]+=(lines.at(-1)?' ':'')+word;
    }
    const y=LAND ? H-SAFE.b-26-(lines.length-1)*(s+3)
      : high ? SAFE.t+(strip || taken?134:80)
      : boss?.kind==='hirvi' || warnings.icon ? Math.min(H*.65,buttons()[0].y-buttons()[0].r-s)
      : cast ? Math.min(H*.65,cast.y-cast.r-s) : H*.65;
    lines.forEach((line,i)=>{
      text(line,high?row:W/2,y+i*(s+3),s,'#ffe9a8','center',800);
      spots.push({x:high?row:W/2,y:y+i*(s+3),w:cx.measureText(line).width/2+4,h:s/2+2});
    });
     cx.globalAlpha = 1; }
  damageNumbers(dt,warnings,spots);
  if (stick) drawStick(stick);
  const story = spotNear(game, h);
  if(story?.id!==spoken.id) spoken={};
  const s = Deal.facing(h,story);
  offerTalk(h,s,dt);
  Deal.hint(h);
  for (const b of buttons()) {
    if(b.id==='hit') Satchel.weaponLabel(b,dt);
    const strike=warnings.strike && b.id==='hit';
    if(!game.down && (strike || dodgeCue && !h.dodgeCd && b.id==='dodge')) {
      cx.beginPath(); cx.arc(b.x,b.y,b.r+5+2*Math.sin(game.t*16),0,TAU);
      cx.strokeStyle=strike?'#ffda55':'#76efff'; cx.lineWidth=4; cx.stroke();
    }
    if (b.id === 'hit') { if (offer) round(b, '#c9962b', '', s.label); else if (game.sword) round(b, h.swing > 0 ? '#ff9a5a' : '#c9422b', Saga.kind(h.path)===2?"🏹":Saga.kind(h.path)===3?"✧":"⚔️", Saga.kind(h.path)===2?"Ammu":Saga.kind(h.path)===3?"Riimu":"Lyö", h.draw?1-h.draw/.26:undefined); }
    else if (b.id === 'dodge') round(b, '#3e5f9e', '💨', 'Väistä', 1 - h.dodgeCd / HERO.dodgeCd);
    else {
      if(ElkTrail.pulse) {
        const k=1-ElkTrail.pulse/.72;
        cx.save(); cx.globalAlpha=Math.sin(k*Math.PI);
        cx.beginPath(); cx.arc(b.x,b.y,b.r+4+9*k,0,TAU);
        cx.strokeStyle='#ffbb43'; cx.lineWidth=5; cx.stroke(); cx.restore();
      }
      const want=Saga.wanted(game,h,.15);
      if(want) {
        const glow=want.word===-2, go=glow || callGreen();
        if(go) { cx.beginPath(); cx.arc(b.x,b.y,b.r+5+2*Math.sin(game.t*16),0,TAU); cx.strokeStyle='#5aff94'; cx.lineWidth=4; cx.stroke(); }
        round(b,go?'#17804a':'#7d6420',glow?'☀':'◎',glow?'Hohde':'Vastaa');
        continue;
      }
      const row=Saga.tree[h.path.special], ok=!row || Saga.usable(h.path);
      // Grey with a dim sign: not yet. Orange: a use is ready. A whole gold rim as well: full.
      const ready=canCast(game,h,h.path.special), full=ready && h.word>=HERO.words;
      round(b, ready?'#e0761f':'#454a5c',h.path.special===-3?'◎':h.path.special===-2?'☀':row?.[3]||'🔥',
        ok?'':Saga.weapons[row[2]],undefined,!ready);
      charges(b.x,b.y,b.r-3,h.word);
      if(full) { cx.beginPath(); cx.arc(b.x,b.y,b.r+2,0,TAU); cx.strokeStyle='#ffe27a'; cx.lineWidth=5; cx.stroke(); }
    }
  }
}

// ---- The loop: whole steps of 1/60 s ----
const DT = 1 / 60;
let last = 0, acc = 0;
function tick(dt) {
  if (mode !== 'play' || !$('network').hidden) return;
  const inp = input();
  const prior=game.heroes[0].swingId;
  WorldLink.tick(inp,dt);
  for (const k in taps) taps[k] = Math.max(0, taps[k] - dt);
  const h = game.heroes[0];
  for(const press of strikes) press.time-=dt;
  if(strikes.length && h.swingId!==prior) strikes.shift();
  while(strikes.length && strikes[0].time<=0) strikes.shift();
  if (h.dodge > HERO.dodge - 0.03) { strikes.length=0; taps.dodge=taps.hit=0; held=null; }
  if (h.wordT > 0.43) taps.cast = 0;
  // A run is heard as each foot lands, as often as before.
  const landed=G3D.running?.(), step=h.move>.3 && h.swing<=0 && game.down<=0 &&
    ((stepT-=dt*h.move)<=(landed===undefined?0:-.16) || landed!==undefined && stepT<.16 && landed!==heardStep);
  heardStep=landed;
  if (step) stepT=.32;
  calm-=dt;
  if (step || (listenIn-=dt)<=0) { terrainSound(h,step); listenIn=.15; }
  if (game.fx.length) happened();
}
// Only these endpoints belong to the display. Never move a simulation object
// backwards, even briefly: drawing can prepare terrain for the next tick.
let previousStep;
function renderStep(dt) {
  const h=game.heroes[0], {x,z,dodge}=h;
  const shots=new Map();
  for(const s of game.shots) if(s.local) shots.set(s,{x:s.x,z:s.z});
  const {area,generation,down}=game;
  tick(dt);
  previousStep=area!==game.area || generation!==game.generation || down || game.down ||
    !!dodge!==!!h.dodge || Math.hypot(x-h.x,z-h.z)>.4 ? null :
    {h,x,z,endX:h.x,endZ:h.z,shots,area,generation};
}
function renderFrame(d,now) {
  const p=previousStep,h=game.heroes[0];
  if(!p || p.h!==h || h.x!==p.endX || h.z!==p.endZ || p.area!==game.area ||
      p.generation!==game.generation || game.down || mode!=='play') {
    previousStep=null;
    return G3D.draw(game,d,now);
  }
  const k=acc/DT;
  const between=(o,a)=>({...o,x:a.x+(o.x-a.x)*k,z:a.z+(o.z-a.z)*k});
  const shots=p.shots.size?game.shots.map(s=>p.shots.has(s)?between(s,p.shots.get(s)):s):game.shots;
  G3D.draw(game,d,now,between(h,p),shots);
}
function frame(now) {
  if (!window.HOLD) {
    if(now-last>800) { Satchel.suspend(); last=now; }
    const d = clamp((now - last) / 1000 || 0,0,.1); last = now; acc += d;
    while (acc >= DT) { acc -= DT; renderStep(DT); }
    WorldLink.draw();
    IlpoScene.frame(d);
    if (G3D.ready && Picture.turn()) {
      const began=performance.now();
      renderFrame(d,now);
      Picture.drawn(began);
      Arrival.keep();
    }
    Picture.played(now,(mode==='play' || mode==='talk') && $('network').hidden && !document.hidden);
    hud(d,true);
  }
  requestAnimationFrame(frame);
}
async function openStory() {
  $('go').disabled=$('fresh').disabled=true;
  let saved;
  try {
    saved=JSON.parse(localStorage.getItem(KEY+'maailma')??localStorage.getItem(KEY+'tallennus'));
  } catch {} // readSave handles corrupt or unavailable storage.
  const n=saved?.story?.chapter;
  const needed=new Set();
  if(n>1) needed.add(n);
  else if((saved?.story?.step??saved?.q)===Q.LOPPU) needed.add(2);
  const rest=saved?.rest?.area;
  if(typeof rest==='string' && Chapters.atlas.has(Land.chapter(rest))) needed.add(Land.chapter(rest));
  if(needed.size) {
    try { await Promise.all([...needed].map(Chapters.load)); }
    catch {
      $('note').textContent='Luku ei latautunut. Yritetään uudelleen…';
      setTimeout(openStory,5000);
      return;
    }
  }
  showMenu();
  $('go').disabled=$('fresh').disabled=false;
  resize();
  requestAnimationFrame(frame);
}
// The first frame needs Satchel from the following script, even on a cold load.
document.addEventListener('DOMContentLoaded',openStory);
