'use strict';
// Only input changes go up. Enemy and player positions always come from the world.
const WorldLink = (() => {
  let unlock, waiting=0;
  let socket, retry, watchdog, attempts=0, seq=0, sent='', next=0, slow=false;
  let ready=false, pending={}, previousInput={}, tracks=new Map(), stopped=false;
  const notice = message => {
    $('network').hidden=!message;
    $('network').textContent=message;
  };
  function stop(message) {
    unlock?.();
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
    },12000);
  }
  function offline(ws,code) {
    if (socket!==ws) return;
    clearTimeout(watchdog);
    socket=null;
    waiting=0;
    ready=false;
    letGo();
    if (mode==='talk') {
      $('talk').hidden=true;
      talkTo=null;
      mode='play';
    }
    tracks.clear();
    const permanent={
      4000:'Peli jatkuu toisessa ikkunassa.',
      4002:'Päivitä peli palaamalla pelilistaan.',
      4004:'Paikka vapautettiin toiselle pelaajalle. Avaa peli uudelleen jatkaaksesi.',
      4003:'Maailmaan ei päästy. Palaa pelilistaan ja yritä uudelleen.'
    };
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
    notice('Etsitään yhteistä maailmaa…');
    const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/unohdetut');
    arm(ws);
    ws.onclose=e=>offline(ws,e.code);
    ws.onopen=()=>{
      if (ws!==socket) return;
      let name='';
      try { name=localStorage.getItem('ai-pelit:_pelaaja:nimi'); } catch {}
      seq=0; sent=''; next=0; pending={}; previousInput={};
      const greeting={v:5,key:game.key,name,outfit:AiPelitOutfits.current()?.id,save:pack(game)};
      send({},greeting);
    };
    let latest;
    ws.onmessage=async e=>{
      if (ws!==socket) return;
      arm(ws);
      const state=JSON.parse(e.data);
      latest=state;
      const n=state.save.story.chapter;
      if(!Chapters.get(n)) {
        ready=false;
        notice('Ladataan lukua…');
        try { await Chapters.load(n); }
        catch {
          if(socket===ws && latest===state) stop('Luku ei latautunut. Avaa peli uudelleen.');
          return;
        }
        if(socket!==ws || latest!==state) return;
      }
      ready=true; attempts=0; slow=state.slow;
      notice('');
      receive(state);
    };
  }
  function send(inp,hello) {
    const ws=socket;
    if (!ws || (!ready && !hello) || ws.readyState!==1) return;
    const pause=mode!=='play';
    const m={mx:Math.round((inp.mx||0)*20)/20,mz:Math.round((inp.mz||0)*20)/20,
      hit:!!inp.hit,pause,talk:mode==='talk'?talkTo:null};
    if (pause) pending={};
    for (const action of ['hit','cast','dodge']) {
      if (!pause && inp[action] && !previousInput[action]) pending[action]=true;
    }
    previousInput=inp;
    if (pending.finish) m.finish=pending.finish;
    if (pending.hit) m.hit=true;
    const key=JSON.stringify(m);
    if (!hello && !pending.dodge && !pending.cast && sent===key) return;
    if (!hello && performance.now()<next) return;
    sent=key;
    next=performance.now()+(slow?250:100);
    ws.send(JSON.stringify({...hello,...m,...pending,seq:++seq}));
    pending={};
  }
  function receive(s) {
    if (waiting && s.result?.seq===waiting) { waiting=0; if (!s.result.ok) say("Tilanne muuttui. Yritä uudelleen.",2); }
    const h=game.heroes[0], change=game.area!==s.area;
    const previous={x:h.x,z:h.z};
    const gap=Math.hypot(s.hero.x-h.x,s.hero.z-h.z);
    const moving=stick || h.dodge>0;
    Object.assign(h,s.hero);
    if (!change && moving && gap<0.9 && !s.down && !s.fx.some(f=>['wake','ouch'].includes(f[0]))) Object.assign(h,previous);
    // Only the server can complete a conversation.
    const before={q:game.q,fire:game.fire,sword:game.sword};
    const {q,met,sword,fire,open,rest,rev}=s.save;
    Object.assign(game,{chapter:s.save.story.chapter,q,met,sword,fire,open});
    Object.assign(game,{rest,rev,area:s.area,down:s.down,foes:s.foes,shots:s.shots,drops:s.drops,fx:s.fx,others:s.others});
    game.registered=!!s.save.registered;
    if (change && mode==='bag') mode='play';
    if (change || s.down) { tracks.clear(); pending={}; letGo(); }
    const alive=new Set();
    function track(id,body) {
      alive.add(id);
      if (!tracks.has(id)) tracks.set(id,AiPelitSulava.track({keys:['x','z'],angles:['a'],jump:4}));
      const tr=tracks.get(id);
      tr.push(s.t,body);
      tr.body=body;
    }
    for (const o of game.others) track(o.id,o);
    for (const f of game.foes) track([f.kind,f.x0,f.z0].join(),f);
    for (const id of tracks.keys()) if (!alive.has(id)) tracks.delete(id);
    if (!keep()) game.fx=[];
    else { storyChanged(before); if (game.fx.length) happened(); }
  }
  function draw() {
    for (const tr of tracks.values()) Object.assign(tr.body,tr.at());
    if (ready && mode!=='play') send({});
  }
  function tick(inp,dt) {
    if (!ready) return;
    send(inp);
    game.t+=dt;
    if (game.down) return;
    // Predict only the local figure. Neither a shot nor a strike can hurt a
    // remote enemy here. The next snapshot resolves hits, recoil and gates.
    const view={...game,predict:true,shots:[],fx:[]};
    stepHero(view,game.heroes[0],inp,dt);
  }
  function start() {
    // One writer for the entire session, including migration and restart.
    // keep() also checks the menu's original value after acquiring this lock.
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
    letGo();
    pending={};
    if (ready) {
      send({});
      // A background tab may stop drawing before the next permitted send.
      if (document.hidden) setTimeout(()=>{ if (document.hidden) send({}); },260);
    }
  }
  addEventListener('blur',releaseControls);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) releaseControls(); });
  function choose(action,rev=game.rev) {
    if (rev!==game.rev) return say("Tilanne muuttui. Yritä uudelleen.",2);
    if (!ready || waiting || socket.readyState!==1) return;
    waiting=++seq;
    socket.send(JSON.stringify({seq,action,rev}));
  }
  return {start,tick,draw,receive,choose,stop,finish:id=>{if(ready) pending.finish=id;},get waiting(){return waiting;},get ready(){return ready;}};
})();
