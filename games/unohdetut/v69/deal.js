'use strict';
// Side tasks are taken, followed and handed in where the yellow mark stands. The phone only
// asks with the actions the bag uses: the world decides, and nothing is given before it answers.
const Deal=(()=>{
  // `now` is the talk on the screen, `asked` the last person or place tried here.
  let now=null, asked={}, told=null, ended='';
  const spot=(id,t,label,more)=>({id,label,area:t.area,...cell(t),...more});
  const cell=t=>{ const [x,z]=game.area==='maa'?Land.origins[t.area]:[0,0]; return {x:t.x+x,z:t.z+z}; };
  const away=(h,s)=>Math.hypot(s.x*CELL-h.x,s.z*CELL-h.z);
  // Just asked: quiet while the world answers. After that a person stays quiet until the hero has
  // been away, unless the task got ready here or what was asked never happened.
  const quiet=(id,q)=>asked.id===id && (performance.now()-asked.at<1000 || WorldLink.waiting ||
    !(q===3 && asked.q!==3 || asked.sent && q===asked.q));
  // Everybody and everything of the side tasks the hero could turn to here, the nearest first.
  function around(h) {
    if(!game.sword || h.path.danger || Satchel.danger(h)) return [];
    const out=[];
    for(const e of Saga.local(game)) {
      const j=Saga.job(e,h.path,h.lvl), t=j.target;
      if(e.giver && Saga.near(game,e.giver)) out.push(spot('giver'+j.i,e.giver,'Puhu',{e,j}));
      if(j.doing && !j.hunt && e.type!=='tracks' && t && !t.answer && !t.glow && Saga.near(game,t)) {
        const word=t.label.split(' ')[0];
        out.push(spot('place'+j.i+':'+j.q,t,word.endsWith(':')?'Kuuntele':word,{e,j,place:true}));
      }
    }
    // In chapter nine the giver of a key says again what its trail still needs.
    if(Land.here(game)==='9:piha') Chapters.get(9).paths.forEach((p,i)=>{
      const story=Chapters.get(9), stage=story.group.stage(game,i), next=story.next(game,i);
      if(stage>0 && next && next!==p.targets.at(-1) && Saga.near(game,p.targets[0]))
        out.push(spot('path'+i,p.targets[0],'Puhu',{who:p.name,words:p.stake+'.\n'+next.label+'.'}));
    });
    return out.sort((a,b)=>away(h,a)-away(h,b));
  }
  // The story comes first. Once it has said what it had to, the side task gets its turn.
  function facing(h,story=spotNear(game,h)) {
    if(story && !(story.id===spoken.id && performance.now()-spoken.at>=1000 && JSON.stringify(talk(story.id,game))===spoken.words)) return story;
    const all=around(h);
    if(!all.some(s=>s.id===asked.id)) asked={};
    return all.find(s=>!quiet(s.id,s.j?.q)) || story;
  }
  const names=e=>[...new Set(e.targets.map(t=>t.label.split(':')[0]))].join(' ja ');
  // What a talk says and the answers it takes, from the task as it stands.
  function sheet({e,j,who,words,place}) {
    if(place) { const [name,...rest]=j.target.label.split(': '); return {who:name,words:rest.join(': '),then:j.action}; }
    if(!e) return {who,words};
    who=e.giver.name;
    const prize='Palkinto · '+(j.round?'Varuste ja rohto':e.reward)+' + '+j.reward+' KP';
    const todo=j.round || j.hunt?j.verb:e.targets[0].label.includes(':')?'Puhu: '+names(e):e.targets[0].label;
    if(j.q===4) return {who,words:e.choices?.[game.heroes[0].path.verdicts?.[j.i]]?.end||e.end};
    if(!j.q) return {who,words:(j.round?'':e.story+'\n')+'Tehtävä · '+todo+'\n'+prize,take:[['Ota tehtävä',j.action]]};
    if(j.q<3) return {who,words:'Vielä tekemättä: '+(j.text.includes(':')?'Puhu: '+j.text.split(':')[0]:j.text)+(j.hunt && !e.single?' · '+(j.q-1)+'/2':'')};
    if(game.heroes[0].path.offer) return {who,words:'Reppu on täynnä. Tee tilaa ja palaa.'};
    if(e.choices) return {who,words:e.name+'\n'+prize,take:e.choices.map((c,i)=>[c.label,j.action+':'+i,c.end])};
    return {who,words:(j.round?'Hyvin tehty.':e.end)+'\n'+prize,take:[['Ota palkinto',j.action,e.end]]};
  }
  function send(s,action,end='') {
    asked={id:s.id,q:s.j?.q,at:performance.now(),sent:!!action};
    if(action) { ended=end; WorldLink.choose(action); }
  }
  function close(action,end) {
    const s=now; now=null;
    $('deal').replaceChildren(); $('deal').hidden=true; $('talk').querySelector('.tap').hidden=false;
    if(mode==='talk') { $('talk').hidden=true; mode='play'; Stage.finished(); }
    talkTo=null;
    if(action===null) asked={}; else send(s,action,end);
  }
  function start(s) {
    if(s.place && s.label!=='Kuuntele') { offer=null; sfx('naksu',.15); return send(s,s.j.action); }
    const say=sheet(s);
    now={...s,then:say.then,at:performance.now()};
    offer=null; letGo(); Satchel.interrupt();
    talkTo=s.id; lines=[[say.who,say.words]]; lineAt=0; mode='talk';
    $('routes').hidden=true; $('speech').hidden=false;
    $('deal').replaceChildren(...[...say.take||[],...say.take?[['Ei nyt']]:[]].map(([text,action,end])=>{
      const b=document.createElement('button');
      b.type='button'; b.textContent=text; if(action) b.className='take';
      // The second tap of a double tap is not an answer, and one answer closes the talk.
      let pressed=false;
      b.onpointerdown=()=>{ pressed=performance.now()-now?.at>=350; };
      b.onclick=ev=>{ if(now && (pressed || !ev.detail && performance.now()-now.at>=350)) { sfx('naksu',.1); close(action,end); } };
      return b;
    }));
    $('deal').hidden=!say.take; $('talk').querySelector('.tap').hidden=!!say.take;
    WorldLink.talking(); $('talk').hidden=false; sfx('pop',.15,.85); showLine();
  }
  // One line without a question closes with a tap anywhere.
  function tap() {
    if(!now || !$('deal').hidden || performance.now()-lineT<200) return;
    sfx('naksu',.1); close(now.then);
  }
  // Danger, a fall or a lost line ends the talk with nothing asked.
  function check() {
    if(!now) return;
    const h=game.heroes[0];
    if(mode!=='talk' || talkTo!==now.id || game.down || h.hp<=0 || h.path.danger || Satchel.danger(h) || foeClose() || away(h,now)>3.5) close(null);
  }
  // What to press where the big button cannot do the step.
  const press=t=>t.answer?'Seiso renkaassa ja paina Vastaa, kun rengas vihertyy.':
    Saga.hasGlow(game)?'Mene kohteen luo ja paina Hohde.':'Opi Hohde Sallilta Neulaniemessä.';
  // Such a place says so in one line, once for each visit.
  function hint(h) {
    let at=null;
    for(const e of Saga.local(game)) {
      const t=Saga.job(e,h.path,h.lvl).target;
      if(t && (t.answer || t.glow || t.volume) && Saga.near(game,t)) at=[t.label,t.volume?t.label:press(t)];
    }
    const land=Land.here(game), guard=Chapters.loaded.get(9)?.paths[4].targets[2], step=game.chapter===10 && Chapters.get(10).steps[game.q];
    if(land==='9:piha' && guard.active(game) && Saga.near(game,guard)) at=[guard.id,guard.label];
    if(step && step.area===land && !['talk','fight'].includes(step.action) && Saga.near(game,step)) at=[step.id,step.label];
    if(!at) { told=null; return; }
    if(told===at[0] || msgT>0 || offer || mode!=='play' || h.path.danger || foeClose()) return;
    told=at[0]; say(at[1],3);
  }
  // The end was just read in the talk: the message after it only tells what was gained.
  const brief=x=>ended && String(x).startsWith(ended)?String(x).slice(ended.length).trim():x;
  return {facing,start,tap,check,hint,press,brief,around,get open(){return !!now;},get spot(){return now;},get just(){return performance.now()-asked.at<1000;}};
})();
