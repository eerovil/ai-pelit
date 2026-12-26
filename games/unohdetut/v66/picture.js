'use strict';
// One picture for the whole visit (#1017). Before the first play the menu draws its own scene a few
// times and times the drawing itself, never the gap between frames: a phone that shows 30 pictures a
// second by choice is not a slow phone. The level found is kept on this phone, and once play has
// begun nothing changes it. A visit that was slow all the same starts one level lighter next time.
const Picture=(()=>{
  const LAST=3, GUESS=2;                  // the lightest level, and the one for a phone nobody measured
  const BUDGET=2000, LIMIT=11;            // ms: the whole search, and one drawing that leaves room to play
  const WARM=2, TAKES=5, GOOD=2;          // drawings that build shaders, those that count, and how many must be fast
  const WINDOW=1000, SLOW=28, ENOUGH=10, SHARE=.2;
  const NAME='kuva', version=Number(location.pathname.match(/\/v(\d+)\//)?.[1])||0;
  // Phones with 2 GB get the settings measured on the Huawei, and measure nothing.
  const small=navigator.deviceMemory<=2;
  let level=GUESS, shown=null, known=false, decided=false;
  let searching=false, covered=false, deadline=0, run=0, waiting=false, skip=WARM, takes=[];
  let from=0, count=0, windows=0, slow=0;

  function remembered() {
    const kept=window.AiPelitLaite?.get(NAME);
    return kept?.v===version && Number.isInteger(kept.n) && kept.n>=0 && kept.n<=LAST?kept.n:null;
  }
  function decide() {
    decided=true;
    const n=small?LAST:remembered();
    if(n!==null) { level=n; known=!small; return; }
    level=0; searching=true; again();
    cover(true);
  }
  function cover(on) { covered=on; document.body.classList.toggle('finding',on); }
  // Whatever is under way no longer counts: the page was hidden, turned or lost its picture.
  function again() { run++; waiting=false; skip=WARM; takes=[]; }
  function settle(n,sure) { level=n; known=sure; searching=false; again(); }
  // Out of time, or the player starts, before any level has proved itself.
  const giveUp=()=>settle(GUESS,false);
  function took(ms) {
    if(skip) { skip--; return; }
    // Whatever else the phone does can only make a drawing slower, never faster. So the fast ones tell
    // what it can do: a level is too heavy only when hardly any of its drawings was fast enough.
    takes.push(ms);
    if(takes.filter(t=>t<=LIMIT).length>=GOOD) return settle(level,true);
    if(takes.length<TAKES) return;
    if(++level===LAST) return settle(LAST,true);
    again();
  }
  // Before each picture: false while the phone still draws the previous sample.
  function turn() {
    if(!decided) decide();
    if(searching && deadline && performance.now()>deadline) giveUp();
    if(waiting) return false;
    if(shown!==level) { shown=level; G3D.look(level); }
    return true;
  }
  // After each picture, with the time its drawing began.
  function drawn(began) {
    if(!searching) { if(covered && shown===level) cover(false); return; }
    // The first drawing builds the whole scene; the search has its time from there on.
    deadline||=performance.now()+BUDGET;
    const gl=$('g').getContext('webgl2'), fence=!document.hidden && gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(!fence) return;
    gl.flush();
    waiting=true;
    const mine=run, {port1,port2}=new MessageChannel();
    let before=performance.now();
    // Asks in short turns, so a tap gets through at once and nothing waits for the next picture.
    port1.onmessage=()=>{
      const t=performance.now(), stale=mine!==run;
      if(!stale && t<=deadline && gl.getSyncParameter(fence,gl.SYNC_STATUS)!==gl.SIGNALED && !gl.isContextLost()) {
        before=t;
        return port2.postMessage(0);
      }
      gl.deleteSync(fence); port1.close();
      if(stale) return;
      waiting=false;
      if(t>deadline) return giveUp();
      // Late to look: it may have been ready long ago, so this one says nothing.
      if(t-began>LIMIT && before-began<=LIMIT && t-before>4) return;
      took(t-began);
    };
    port2.postMessage(0);
  }
  // The player starts: what is known now holds for the whole visit.
  function latch() { if(!decided) decide(); if(searching) giveUp(); }
  // Whole seconds of play that ran slowly. A hidden page or a long stop is no evidence.
  function played(now,active) {
    if(!active || !from || now-from>2*WINDOW) { from=active?now:0; count=0; return; }
    count++;
    if(now-from<WINDOW) return;
    windows++;
    if(count*1000/(now-from)<SLOW) slow++;
    from=now; count=0;
  }
  // Always from this visit's own level, so saying it twice lowers it once.
  function remember() {
    if(small || !decided || !WorldLink.owner) return;
    const heavy=windows>=ENOUGH && slow/windows>SHARE;
    if(heavy || known) window.AiPelitLaite?.set(NAME,{v:version,n:heavy?Math.min(LAST,level+1):level});
  }
  document.addEventListener('visibilitychange',()=>{ from=0; if(searching) again(); if(document.hidden) remember(); });
  addEventListener('pagehide',remember);
  addEventListener('resize',()=>{ if(searching) again(); });
  $('g').addEventListener('webglcontextlost',()=>{ from=0; if(searching) again(); });
  $('g').addEventListener('webglcontextrestored',()=>{ shown=null; });
  return {turn,drawn,latch,played,get level(){return level;},get searching(){return searching;},get known(){return known;},
    get slow(){return [slow,windows];}};
})();
