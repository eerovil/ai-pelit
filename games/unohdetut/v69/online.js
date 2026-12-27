'use strict';
// Only input changes go up. Enemy and player positions always come from the world.
const WorldLink = (() => {
  let answer=0; // The step that ended the latest talk, until the world has run it.
  let unlock, waiting=0, deadline=0, actionName;
  let updatingUntil=0;
  let socket, retry, watchdog, attempts=0, seq=0, sent='', next=0, slow=false;
  let stood; // The region the hero was last seen in.
  let ready=false, pending={}, previousInput={}, tracks=new Map(), stopped=false;
  const notice = message => {
    if(message) { Satchel.interrupt(); IlpoScene.reset(); }
    $('network').hidden=!message;
    $('network').textContent=message;
    if(!message) $('network').classList.remove('first');
  };
  function stop(message) {
    unlock?.();
    resetPrediction(); Arrival.cancel();
    stopped=true;
    ready=false;
    clearTimeout(watchdog);
    clearTimeout(retry);
    const ws=socket;
    socket=null;
    waiting=0;
    ws?.close();
    letGo();
    notice(message);
  }
  function arm(ws) {
    clearTimeout(watchdog);
    watchdog=setTimeout(()=>{
      if (socket===ws) { ws.close(); offline(ws,0); }
    },waiting?Math.max(0,deadline-performance.now()):12000);
  }
  function offline(ws,code) {
    if (socket!==ws) return;
    clearTimeout(watchdog);
    socket=null;
    Satchel.disconnect();
    waiting=0;
    ready=false;
    letGo();
    if (mode==='talk') {
      $('talk').hidden=true;
      talkTo=null;
      mode='play';
    }
    clearCombat();
    tracks.clear();
    resetPrediction(); Arrival.cancel();
    const permanent={
      4000:'Peli jatkuu toisessa ikkunassa.',
      4002:'Päivitä peli palaamalla pelilistaan.',
      4004:'Paikka vapautettiin toiselle pelaajalle. Avaa peli uudelleen jatkaaksesi.',
      4003:'Maailmaan ei päästy. Palaa pelilistaan ja yritä uudelleen.'
    };
    if(code===4002) {
      updatingUntil ||= Date.now()+15*60000;
      if(Date.now()<updatingUntil) {
        notice('Maailmaa päivitetään. Yritetään pian uudelleen…');
        retry=setTimeout(connect,Math.min(20000,updatingUntil-Date.now()));
        return;
      }
    }
    if (permanent[code]) { stop(permanent[code]); return; }
    let delay=Math.min(30000,(1000+Math.random()*500)*2**Math.min(5,attempts++));
    if (code===4008) {
      const morning=(Math.floor(Date.now()/86400000)+1)*86400000;
      try { localStorage.setItem(KEY+'tauko',String(morning)); } catch {}
      delay=morning-Date.now()+1000;
      notice('Päivän peliaika täyttyi. Maailma aukeaa klo '+new Date(morning).toLocaleTimeString('fi-FI',{hour:'2-digit',minute:'2-digit'})+'.');
    } else notice(code===4001?'Maailma on täynnä. Odotetaan paikkaa…':
      code===4005?'Maailma on tauolla. Yritetään pian uudelleen…':'Yhteys katkesi. Etsitään maailmaa…');
    retry=setTimeout(connect,delay);
  }
  // The phone only receives the visible bag, never the private overflow rows.
  function displayable(s) {
    const b=s.hero?.path;
    return typeof s.save?.open==='boolean' && Number.isSafeInteger(s.save.story?.step) &&
      s.save.story.step>=0 && Number.isSafeInteger(s.save.story.chapter) && s.save.story.chapter>0 &&
      (s.save.story.chapter!==1 || s.save.story.step<Q.HIRVI || s.save.open) &&
      Number.isSafeInteger(s.save.rev) && s.save.rev>=(game.rev??0) &&
      Number.isSafeInteger(s.hero?.lvl) && s.hero.lvl>0 && s.save.story && Chapters.validMill(s.save.story) &&
      [s.fx,s.foes,s.shots,s.others,b?.quests,b?.bag,b?.worn,b?.skills,b?.stats].every(Array.isArray) &&
      b.worn.length===3 && b.stats.length===3 && b.skills.length===Saga.tree.length &&
      b.bag.every(Saga.piece) && b.worn.every((i,slot)=>i===-1 || b.bag[i]?.slot===slot) &&
      typeof b.fires==='string' && (!b.offer || Saga.piece(b.offer));
  }
  function connect() {
    clearTimeout(retry);
    if (stopped) return;
    if (document.hidden) { retry=setTimeout(connect,1000); return; }
    let until;
    try { until=Number(localStorage.getItem(KEY+'tauko')); } catch {}
    if (until>Date.now() && until<=Date.now()+86400000) {
      notice('Päivän peliaika täyttyi. Maailma aukeaa klo '+new Date(until).toLocaleTimeString('fi-FI',{hour:'2-digit',minute:'2-digit'})+'.');
      retry=setTimeout(connect,until-Date.now()+1000);
      return;
    }
    if(updatingUntil && Date.now()>=updatingUntil) return stop('Päivitä peli palaamalla pelilistaan.');
    if(!updatingUntil) notice('Etsitään yhteistä maailmaa…');
    const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/unohdetut');
    arm(ws);
    ws.onclose=e=>offline(ws,e.code);
    ws.onopen=()=>{
      if(updatingUntil || game.chapter>=5 || game.chapter===4 && game.q===4) ws.send(JSON.stringify({v:27,seq:1,probe:true,...(game.chapter>=5?{through:Chapters.atlas.size}:{}),...(game.chapter>=4?{sampo:true}:{})}));
      else join();
    };
    function join() {
      if (ws!==socket) return;
      const name=IlpoScene.playerName();
      seq=0; sent=''; next=0; pending={}; previousInput={};
      const greeting={v:27,tuonela:true,through:Chapters.atlas.size,sampo:true,solid:true,early:true,key:game.key,name,outfit:AiPelitOutfits.current()?.id,save:pack(game)};
      send({},greeting);
    };
    soundscape.reset();
    clearCombat();
    let latest;
    ws.onmessage=async e=>{
      if (ws!==socket) return;
      arm(ws);
      const received=performance.now(), state=JSON.parse(e.data);
      if(state.version===27) {
        if(game.chapter>=6 && state.through!==Chapters.atlas.size || game.chapter===5 && game.q===3 && !state.through || game.chapter>=4 && !state.sampo) { ws.close(4002); return; }
        updatingUntil=0;
        join();
        return;
      }
      if(!displayable(state)) {
        FightView.cancel();
        ElkTrail.reset(); Arrival.cancel(); soundscape.reset(); clearCombat(); latest=null; ready=false; letGo();
        notice('Pelitiedot puuttuvat. Odotetaan maailmaa…');
        return;
      }
      if(state.save.story.chapter===4 && state.save.q===4 && !state.sampo) { ws.close(4002); return; }
      if(state.save.story.chapter>=6 && state.through!==Chapters.atlas.size) { ws.close(4002); return; }
      if(state.save.story.chapter===5 && state.save.q===3 && !state.through) { ws.close(4002); return; }
      if(latest && latest.area===state.area && latest.generation===state.generation) {
        state.fx=latest.fx.concat(state.fx);
        state.result??=latest.result;
      }
      latest=state;
      const n=state.save.story.chapter;
      const arrival=state.area==='maa'
        ? Land.region(Math.floor(state.hero.x/CELL),Math.floor(state.hero.z/CELL)) : state.area;
      const needed=[...new Set([n,Land.chapter(arrival),Land.chapter(state.save.rest?.area||arrival)])].filter(k=>!Chapters.get(k));
      if(needed.length) {
        ready=false;
        notice('Ladataan lukua…');
        try { await Promise.all(needed.map(Chapters.load)); }
        catch {
          if(socket===ws && latest===state) ws.close(4010);
          return;
        }
        if(socket!==ws || latest!==state) return;
      }
      if(!Chapters.validMill(state.save.story) || !Chapters.validKeys(state.save.story,state.hero.path)) {
        ws.close(4002);
        return;
      }
      latest=null;
      ready=true; attempts=0; slow=state.slow;
      notice('');
      receive(state,arrival,received);
    };
  }
  let opening;
  function send(inp,hello) {
    const ws=socket;
    if (!ws || (!ready && !hello) || ws.readyState!==1) return;
    const pause=mode!=='play';
    const m={mx:inp.mx||0,mz:inp.mz||0,
      hit:!!inp.hit && (inp.holding??true) && inp.press===activePress,pause,talk:mode==='talk' && !Deal.open?talkTo:null};
    // A side task is read in the same shelter as the bag.
    if(Satchel.reading() || Deal.open) m.bag=true;
    if(inp.cancel) m.cancel=true;
    if(game.area==='maa') m.blocks=[...(game.ground||[])];
    if (pause || inp.cancel) { game.heroes[0].draw=0; pending={}; pendingAt=null; }
    previousInput=inp;
    if (m.hit) m.press=inp.press;
    if (pending.finish) m.finish=pending.finish;
    const key=JSON.stringify([generation,m]);
    if (!hello && !pending.tap && !pending.dodge && !pending.cast && sent===key) return;
    // Do not batch a bow release with the next press.
    const edge=pending.finish || pending.tap || pause || m.cancel || (previousHeld && !m.hit);
    if (!hello && !edge && performance.now()<next) return;
    previousHeld=m.hit;
    sent=key;
    next=performance.now()+(slow?250:100);
    stamps.set(++seq, pendingAt ?? game.t);
    for (const id of [pending.roll,pending.spell,pending.press]) if (id) sentAt.set(id,seq);
    if(pending.cast) castId=pending.spell;
    if(pending.dodge) rollId=pending.roll;
    pendingAt=null;
    if(m.talk) opening??=seq;
    else {
      if(m.finish && game.chapter>=4) m.opening=opening;
      opening=undefined;
    }
    ws.send(JSON.stringify({...hello,...m,...pending,seq,generation}));
    pending={};
  }
  // The world clock and phone clock have unrelated origins. Anchor the
  // snapshot to the local start of the command it has been running.
  const stamps=new Map(), sentAt=new Map(), cues=new Map(), confirmed=new Set();
  let castId, rollId, previousHeld=false, generation=0, serial=0, press, activePress, aim=[];
  function controls(inp) {
    const out={...inp};
    for (const key of ['mx','mz']) out[key]=Math.round((inp[key]||0)*20)/20;
    // Tiny changes either side of one quantisation boundary can otherwise
    // send ten corrections a second on a straight glide. Predict what we send.
    if((game.chapter>=4 && game.chapter<=8 || game.chapter===11 && Land.here(game)==='11:selka' || game.chapter===13 && Land.here(game)==='13:lehto' || game.chapter===12 && Land.here(game)==='12:aamu') && Math.hypot(out.mx,out.mz)>.8 &&
       Math.hypot(out.mx-previousInput.mx,out.mz-previousInput.mz)<.08) {
      out.mx=previousInput.mx; out.mz=previousInput.mz;
    }
    if (inp.hit && (!previousInput.hit || inp.hitPress!==previousInput.hitPress)) press=++serial;
    if (inp.hit) out.press=press;
    if (inp.dodge) {
      out.roll=previousInput.dodge ? previousInput.roll : ++serial;
      out.angle=previousInput.dodge ? previousInput.angle :
        dodgeWay(game,game.heroes[0],Math.hypot(out.mx,out.mz)>.1 ? Math.atan2(out.mx,out.mz) : game.heroes[0].a);
    }
    if (inp.cast) {
      out.spell=previousInput.cast ? previousInput.spell : ++serial;
      out.word=Saga.wanted(game,game.heroes[0],.15)?.word;
    }
    return out;
  }
  let frames=[], localShots=[], pendingAt=null, correction=null, synced=false;
  function resetPrediction() {
    FightView.cancel();
    ElkTrail.reset();
    stamps.clear(); sentAt.clear();
    cues.clear(); confirmed.clear();
    previousInput={}; pending={}; previousHeld=false; activePress=null;
    opening=undefined; generation=0;
    frames=[];
    localShots=[];
    pendingAt=correction=null;
    synced=false;
  }
  function reconcile(s,reset) {
    const h=game.heroes[0], at=stamps.get(s.seq);
    delete h.forest; delete h.caught; delete h.tow; delete h.bundle; delete h.water; delete h.cut;
    if (reset || !synced || !Number.isFinite(s.age)) {
      Object.assign(h,s.hero);
      if (reset) { resetPrediction(); stamps.set(seq,game.t); }
      synced=true;
      return;
    }
    for (const id of stamps.keys()) if (id<s.seq) stamps.delete(id);
    const target={...s.hero};
    const view=predictionView([]);
    // A long stall can outlive the history. In that case settle towards
    // the actual snapshot until a fresh input gives us a new anchor.
    const from=Math.min(at+s.age,stamps.get(s.seq+1)??Infinity,pendingAt??Infinity);
    if (frames.length && from>=frames[0].t-.001) {
      for (const f of frames) if (f.t>=from-.001) stepHero(view,target,f.inp,f.dt);
    }
    // Never rewind an animation, even if the server missed the press.
    // Reconcile resources and position separately from its local clock.
    const pose={};
    for (const k of ['x','z','a','move','dodge','dx','dz','swing','combo','comboT','did','press','repeat','swingId','attack','draw','recovery']) pose[k]=h[k];
    // A queued action is neither a rejection nor a completed move. Keep
    // its local clock and landing point until the world settles it.
    if (s.waitingRoll) pose.dodgeCd=h.dodgeCd;
    if (s.waitingSpell) Object.assign(pose,{word:h.word,wordT:h.wordT});
    if(s.lastHit && s.lastHit.press===h.press && !s.lastHit.accepted) {
      for(const k of ['swing','combo','comboT','did','press','repeat','swingId','attack','draw','recovery']) pose[k]=s.hero[k];
      activePress=null;
    }
    Object.assign(h,target,pose);
    // Compare landing points, not two samples partway through the same
    // dodge. Packet jitter changes its apparent phase, never its length.
    const landing=body=>{
      const end={x:body.x,z:body.z};
      if (body.dodge>0) heroWalk(game,end,body.dx*body.dodge*HERO.dodgeV,body.dz*body.dodge*HERO.dodgeV,HERO.r);
      return end;
    };
    const a=landing(h), b=landing(target);
    correction=(s.waitingRoll || s.waitingHit) ? null : {x:b.x-a.x,z:b.z-a.z};
    if (s.fx.some(f=>f[0]==='ouch') || (correction && Math.hypot(correction.x,correction.z)>4)) {
      h.x=target.x; h.z=target.z;
      correction=null;
    }
  }
  function predictionView(shots) {
    const view={...game,foes:aim,predict:true,shots,fx:[]};
    const lake=game.chapter===11 && Land.here(game)==='11:selka' && Chapters.get(11);
    if(game.chapter===12 && Land.here(game)==='12:aamu') view.catchTarget=Chapters.get(12).strikeTarget(game);
    if(game.chapter===13 && Land.here(game)==='13:lehto') view.catchTarget=Chapters.get(13).strikeTarget(game);
    if(lake && lake.steps[game.q]?.action==='h') view.catchTarget=lake.course(game.lakeTime);
    return view;
  }
  function predict(inp,dt) {
    const h=game.heroes[0];
    frames.push({t:game.t,inp,dt});
    if (frames.length>120) frames.shift();
    const view=predictionView(localShots);
    const shots=localShots.length;
    stepHero(view,h,inp,dt);
    if (localShots.length>shots && localShots[shots].type===2 && !view.fx.some(f=>f[0]==='cast')) {
      if (soundscape.alternate('bow')) cue('string',.24,'jousi');
      else cue('bow',.55,'jousi');
      cue('arrow',.35,'suhahdus');
    }
    // Send the edge on the frame the local buffer actually fires. Sending
    // earlier can use up the world's entire buffer in transit under jitter.
    for (const [kind] of view.fx) {
      if (kind==='dodge') Object.assign(pending,{dodge:true,angle:inp.angle,roll:inp.roll});
      if (kind==='cast') Object.assign(pending,{cast:true,spell:inp.spell,word:inp.word});
      if (kind==='swing' && activePress!==inp.press) {
        activePress=inp.press;
        Object.assign(pending,{tap:true,press:inp.press});
      }
    }
    if (pending.tap || pending.dodge || pending.cast) pendingAt ??=game.t;
    game.fx.push(...view.fx.filter(f=>!cues.has(f[3])));
    for (const f of view.fx) if (f[3]) cues.set(f[3],game.t);
    view.touched=Touch.shot;
    stepShots(view,dt);
    localShots=view.shots;
    game.shots=game.shots.filter(s=>!s.local);
    for (const shot of localShots) { shot.local=true; game.shots.push(shot); }
    if (correction && h.dodge<=0) {
      const k=1-Math.exp(-dt*15);
      const {x,z}=h;
      // Round a fire or a person the way is longer: only what was really walked is done.
      if (heroWalk(game,h,correction.x*k,correction.z*k,HERO.r)) { correction.x-=h.x-x; correction.z-=h.z-z; }
      else { correction.x*=1-k; correction.z*=1-k; }
    }
  }
  function settleEffects(s) {
    // Match each first press and each repeat separately. The server may
    // start a held swing before the local cooldown has finished.
    game.fx=game.fx.filter(([k,,,id])=>{
      if (!id || !['dodge','swing','cast'].includes(k)) return true;
      confirmed.add(id);
      if (cues.has(id)) return false;
      cues.set(id,game.t);
      return true;
    });
    const flying=new Set(game.shots.map(o=>o.cue));
    // A cast releases immediately. A ranged attack can still be winding up.
    localShots=localShots.filter(o=>{
      if (!confirmed.has(o.cue)) {
        const id=typeof o.cue==='string'?Number(o.cue.split('.')[0]):o.cue;
        return s.waitingHit===id || s.waitingSpell===id || sentAt.get(id)>s.seq ||
          (typeof o.cue==='string' && id===activePress && previousHeld && s.hero.press===id);
      }
      return flying.has(o.cue) || (o.type && s.hero.swingId===o.cue && (!s.hero.did || s.hero.draw));
    });
    game.shots=game.shots.filter(shot=>!cues.has(shot.cue));
    game.shots.push(...localShots);
    for (const [id,n] of sentAt) if (n<=s.seq && id!==s.waitingSpell) sentAt.delete(id);
    for (const [id,t] of cues) if (game.t-t>12) { cues.delete(id); confirmed.delete(id); }
  }
  let retryLand=0, loadingLand=false;
  function preload() {
    const wanted=new Set([game.chapter]);
    // The route from the old forest fires to Pohjola crosses the lake.
    if(game.rest?.area) wanted.add(Land.chapter(game.rest.area));
    if(game.seek!==undefined) wanted.add(1+Math.floor(game.seek/3));
    if(game.chapter>=3 && Land.chapter(Land.here(game))===1) wanted.add(2);
    for(const key of Land.around(game.heroes[0])) for(const n of Land.needed(key)) wanted.add(n);
    Chapters.prune(wanted);
    const missing=[...wanted].filter(n=>!Chapters.get(n));
    if(!missing.length || loadingLand || game.t<retryLand) return;
    retryLand=0;
    loadingLand=true;
    const connection=socket;
    say('Ladataan lähimaastoa…',2);
    Promise.all(missing.map(Chapters.load)).catch(()=>{
      if(connection!==socket || game.area!=='maa') return;
      retryLand=game.t+2;
      say('Maasto ei latautunut. Yritetään uudelleen…',3);
    }).finally(()=>{loadingLand=false;});
  }
  const impacts=new Set(), falls=new Set();
  function clearCombat() {
    if(warningActive()) msgT=0;
    impacts.clear(); Touch.reset();
    falls.clear();
    // A restarted world counts its enemies from one again.
    nums=nums.filter(n=>!dead.has(n.life)); dead.clear();
    G3D.ends.forget();
    G3D.resetCombat?.();
  }
  function fresh(history,id) {
    if(id==null) return true;
    if(history.has(id)) return false;
    history.add(id);
    if(history.size>256) history.delete(history.values().next().value);
    return true;
  }
  let unsettled=true, owed=false, heard=-Infinity;
  function receive(s,arrival,received=performance.now()) {
    // A blow of ours the world has yet to deal is no reason to stop saying "strike".
    owed=document.hidden || s.waitingRoll || s.waitingSpell;
    unsettled=owed || s.waitingHit;
    if(owed || received-game.stunReceived>350) FightView.cancel();
    game.stunReceived=received;
    // The world's first answer is always an arrival, though the map is the same.
    const first=heard===-Infinity, moved=game.area!==s.area || (s.generation??0)!==generation, change=first || moved;
    if(game.area!==s.area || game.generation!==s.generation) clearCombat();
    s.fx=s.fx.filter(([kind,,,,life,impact])=>{
      if(kind==='hit') return fresh(impacts,impact?.id);
      if(kind==='fell') return fresh(falls,life);
      if(impact!=null && ['antler','flight','crash'].includes(kind)) return fresh(impacts,kind+impact);
      return true;
    });
    const reply=waiting && s.result?.seq===waiting;
    if(reply) { waiting=0; arm(socket); }
    if(s.area==='maa') game.client=7;
    // Only the server can complete a conversation.
    const before={chapter:game.chapter,q:game.q,fire:game.fire,sword:game.sword,known:synced};
    const {story:{step:q},met,sword,fire,open,rest,rev}=s.save;
    Object.assign(game,{chapter:s.save.story.chapter,field:s.save.story.field,q,met:met||[],sword,fire,open});
    Object.assign(game,{through:s.through,sampo:s.sampo,solid:s.solid,early:s.early,sun:s.save.story.sun,mill:s.save.story.mill,first:s.save.story.first,seen:s.save.story.seen,ferry:s.ferry,call:s.call,
      waves:s.waves||[],serverTime:s.t,received:performance.now()});
    // Advance continuously between snapshots. Ease packet jitter rather than
    // jumping back on each arrival. A new connection can have a new epoch.
    if(game.chapter>=11 && (change || !synced || game.lakeTime===undefined ||
        Math.abs(game.lakeTime-s.t)>1 || s.age===undefined)) game.lakeTime=s.t;
    if(game.seek!==undefined && s.hero.path.quests[game.seek]===4) delete game.seek;
    game.population=s.population;
    game.lights=s.lights||[];
    Object.assign(game,{rest,rev,area:s.area,down:s.down,foes:s.foes,shots:s.shots,drops:s.drops,fx:s.fx,others:s.others});
    game.foes=s.foes.filter(f=>KIND[f.kind]);
    const elk=game.foes.find(f=>f.kind==='hirvi' && f.st==='stun');
    if(!elk || change || s.down || !aim.some(f=>f.life===elk.life && f.st==='stun' && f.t>=elk.t))
      FightView.cancel();
    // Only two news in a row can show what a friend's sword did.
    if(!change && synced && received-heard<350 && !document.hidden) game.fx.push(...Touch.unseen(aim,game));
    heard=received;
    // Before the picture smooths where the wolf stands.
    for(const f of game.foes) if(f.kind==='susi' && (f.st==='wind' || f.st==='act')) f.end=leapEnd(game,f);
    aim=game.foes.map(f=>({...f}));
    const reset=change || s.down || s.fx.some(f=>f[0]==='wake');
    if (reset) game.fx=game.fx.filter(([k,,,id])=>!['dodge','swing','cast'].includes(k) || !cues.has(id));
    if(reset || document.hidden) G3D.ends.forget();
    for(const {x,z} of G3D.ends.accept(s.t,s.shots,s.hero)) G3D.fx?.(['splinter',x,z]);
    reconcile(s,reset);
    // The world may count a hit before it hears of a dodge. Mark it on the hero the player sees.
    if(!reset) for(const f of s.fx) if(f[0]==='ouch') [f[1],f[2]]=[game.heroes[0].x,game.heroes[0].z];
    game.generation=s.generation;
    if(game.area==='maa') {
      G3D.prepare(game);
      preload();
    }
    arrival??=s.area==='maa'?Land.region(Math.floor(s.hero.x/CELL),Math.floor(s.hero.z/CELL)):s.area;
    if (Number.isFinite(s.age)) {
      generation=s.generation??0;
      settleEffects(s);
    }
    game.registered=!!s.save.registered;
    if ((change || s.down) && mode==='talk') {
      $('talk').hidden=true; talkTo=null; mode='play';
    }
    if (change && mode==='bag') mode='play';
    if (moved) sent='';
    if (change || s.down) {
      tracks.clear(); pending={};
      // A thumb already down when the world first answers goes on steering.
      const thumb=first && !s.down ? stick : null;
      letGo(); stick=thumb;
    }
    const alive=new Set();
    function track(id,body) {
      alive.add(id);
      if (!tracks.has(id)) tracks.set(id,AiPelitSulava.track({keys:['x','z'],jump:4}));
      const tr=tracks.get(id);
      tr.push(s.t,body);
      tr.body=body;
    }
    for (const o of game.others) track(o.id,o);
    for (const f of game.foes) track(f.life??[f.kind,f.x0,f.z0].join(),f);
    for (const id of tracks.keys()) if (!alive.has(id)) tracks.delete(id);
    if (!keep()) game.fx=[];
    else {
      ElkTrail.accept(game,arrival,s.hero.id);
      Arrival.accept(game,arrival,s.hero.id,!s.down && s.hero.hp>0);
      if(reply?!s.result.ok:change) Arrival.cancel();
      else if(reply && actionName?.startsWith('travel:')) Arrival.arrived();
      s.fx=game.fx;
      soundscape.snapshot(s,arrival,reply && s.result.ok && actionName);
      if(change || arrival!==stood) Satchel.moved();
      stood=arrival;
      Satchel.confirm(game.heroes[0].lvl,reply && actionName,s.result?.ok,s.hero);
      IlpoScene.accept(before,reset,arrival);
      storyChanged(before);
      if(reply && s.result.ok && s.result.ending && actionName?.startsWith('ending:') && actionName.endsWith(':'+s.result.ending))
        cards(Chapters.get(4).endings[s.result.ending-1].lines);
      if(mode==='talk' && (talkTo==='aamu' || talkTo==='lautta' || talkTo==='sampo' && !game.mill) && lineAt>=lines.length) showFerry();
      if (game.fx.length) happened();
      IlpoScene.check();
      if(answer && s.seq>=answer) { answer=0; Stage.settled(); }
    }
  }
  function advanceLake(dt) {
    if(game.chapter>=11 && game.lakeTime<game.serverTime+1) {
      const expected=game.serverTime+(performance.now()-game.received)/1000;
      game.lakeTime+=dt*(1+clamp((expected-game.lakeTime)*3,-.15,.15));
    }
  }
  let lastDraw;
  function draw() {
    for (const tr of tracks.values()) Object.assign(tr.body,tr.at());
    if (ready && game.chapter>=11) {
      // Menus stop local input ticks, but the shared chase continues.
      const now=performance.now();
      if(mode!=='play' && lastDraw!==undefined) advanceLake(clamp((now-lastDraw)/1000,0,.1));
      lastDraw=now;
    }
    if (ready && mode!=='play') send({});
  }
  function tick(inp,dt) {
    if (!ready) return;
    if(retryLand && game.t>=retryLand && game.area==='maa') {
      retryLand=0;
      preload();
    }
    inp=game.down ? {} : controls(inp);
    if (!game.down) predict(inp,dt);
    send(inp);
    advanceLake(dt);
    game.t+=dt;
  }
  function start() {
    // One writer for the entire session, including migration and restart.
    // keep() also checks the menu's original value after acquiring this lock.
    if(updatingUntil && Date.now()>=updatingUntil) return stop('Päivitä peli palaamalla pelilistaan.');
    if(!updatingUntil) notice('Etsitään yhteistä maailmaa…');
    if (!navigator.locks) return stop('Päivitä selain, jotta peli voi tallentaa turvallisesti.');
    navigator.locks.request(KEY+'maailma',{ifAvailable:true},lock=>{
      if (!lock) return stop('Peli on auki toisessa ikkunassa. Sulje se ja avaa peli uudelleen.');
      return new Promise(release=>{
        unlock=release;
        join();
      });
    }).catch(()=>stop('Tallennus ei ole käytettävissä.'));
  }
  function join() {
    if (!game.key) game.key=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    if (keep()) connect();
  }
  function releaseControls() {
    unsettled=owed=true;
    FightView.cancel();
    letGo();
    pending={}; pendingAt=null;
    if (ready) {
      send({cancel:true});
      // A background tab may stop drawing before the next permitted send.
      const ws=socket;
      if (document.hidden) setTimeout(()=>{ if (document.hidden && ws===socket) send({}); },260);
    }
  }
  addEventListener('blur',releaseControls);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) releaseControls(); });
  function choose(action,rev=game.rev) {
    if(action.startsWith('travel:')) {
      const n=Land.chapter(action.slice(7).split('/')[0]);
      if(!Chapters.get(n)) {
        const current=socket;
        Chapters.load(n).then(()=>{ if(current===socket && mode==='bag') choose(action,rev); })
          .catch(()=>say('Luku ei latautunut. Yritä uudelleen.',3));
        return;
      }
    }
    if (rev!==game.rev) return say("Tilanne muuttui. Yritä uudelleen.",2);
    if (!ready || waiting || socket.readyState!==1) return;
    if(mode==='bag') send({});
    waiting=++seq;
    deadline=performance.now()+12000;
    actionName=action;
    if(action.startsWith('travel:')) Arrival.leave();
    arm(socket);
    stamps.set(seq,game.t);
    socket.send(JSON.stringify({seq,action,rev,generation}));
  }
  function brush(ready=true) {
    return synced && !sentAt.has(castId) && !pending.cast && !(ready && taps.cast) && !taps.dodge &&
      !localShots.some(s=>!s.type) && !game.shots.some(s=>s.mine && !s.type && s.cue!==undefined) &&
      aimedAtBrush(predictionView([]),game.heroes[0],ready);
  }
  const silence=()=>(performance.now()-game.stunReceived)/1000;
  // May the phone guess what its own blow touches?
  const live=()=>ready && synced && !document.hidden && $('network').hidden && silence()<.35;
  // How long ago the world last told us anything we can still trust.
  function age() {
    const s=(performance.now()-game.stunReceived)/1000;
    return unsettled || !synced || !ready || !$('network').hidden || !(s>=0) ? Infinity : s;
  }
  // Would the next primary attack land before the stun ends? Tracks move the drawn
  // animals, aim still uses the ordered server positions.
  // `going`: the sign is already up. Then the player's own blows do not take it away,
  // as long as one more fits. A new sign needs a little spare reach and time.
  function elkHit(boss,going=false) {
    const h=game.heroes[0], age=(performance.now()-game.stunReceived)/1000;
    if(owed || !$('network').hidden || !synced || waiting || mode!=='play' || !(age>=0 && age<.35) ||
       !game.sword || boss.life==null || game.down || h.hp<=0 || h.dodge || h.wordT || taps.cast || taps.dodge ||
       pending.roll || pending.spell) return false;
    if(going?sentAt.has(castId) || sentAt.has(rollId):
       unsettled || h.draw || held!==null || strikes.length || pendingAt!=null || sentAt.size || !primaryReady(game,h)) return false;
    const spot=spotNear(game,h);
    if(spot && canTalk(spot)) return false;
    const spare=going?0:.2, b=h.path, kind=Saga.kind(b), bow=kind===2;
    // The blow under way comes first.
    const wait=going?Math.max(h.draw?.26:h.recovery||0,h.swing-.08,0):0;
    const g=predictionView([]), origin={x:h.x,z:h.z};
    const mx=previousInput.mx||0,mz=previousInput.mz||0,moving=!!(mx || mz);
    const pace=HERO.speed*.35/Math.max(1,Math.hypot(mx,mz));
    const walk=dt=>heroWalk(g,origin,mx*pace*dt,mz*pace*dt,HERO.r);
    if(moving) for(let left=wait;left>1e-9;left-=.05) walk(Math.min(.05,left));
    const f=primaryTarget(g,origin,kind,b);
    if(!f || f.life!==boss.life || f.st!=='stun' || !f.awake || f.hp<=0) return false;
    if(!going && f.t-age<.5) return false;
    // A new sign has time to be read.
    const time=f.t-age-(slow?.25:.1)-(going?wait:.2);
    const a=origin.a=Math.atan2(f.x-origin.x,f.z-origin.z);
    // Check release origins from a tap through a held draw. Bound the work
    // to the current stun and stop at the first blocker or direct contact.
    function direct(delay) {
      const v=primarySpeed(kind), range=primaryRange(kind,b.skills[4])-spare;
      for(let d=Math.min(v/60,range);;d=Math.min(range,d+v/60)) {
        const s={x:origin.x+Math.sin(a)*d,z:origin.z+Math.cos(a)*d};
        if(delay+d/v>=time || solidAt(g,s.x,s.z)) return false;
        const target=shotContact(g,g,s);
        if(target || d===range) return target===f;
      }
    }
    const near=()=>Math.hypot(f.x-origin.x,f.z-origin.z)+spare;
    for(let i=0;i<=(bow?16:6);i++) {
      if(i && moving) walk(1/60);
      if(bow && (moving || !i) && !direct(moving?i/60:.27)) return false;
      if(!bow && i>=5 && !(kind===3?direct(.1):time>.1 && meleeContact(origin,f,b.skills[1],false,near()))) return false;
    }
    return true;
  }
  return {elkHit,live,silence,age,start,tick,draw,receive,choose,stop,brush,talking:()=>send({}),finish:id=>{if(ready) { pending.finish=id; send({}); answer=seq; }},get waiting(){return waiting;},get ready(){return ready;},get fresh(){return heard===-Infinity;},get owner(){return !!unlock && !stopped;}};
})();
