'use strict';
// Where the people of a talk stand in this phone's own picture, and where the
// view looks during a talk, the opening line and the closing text. Looks only:
// no true place, no rule and nothing sent ever reads this.
const Stage=(()=>{
  const GAP=1.4, SLOPES=[36,47,59].map(a=>a*Math.PI/180), HOLD=.6;
  const ease=x=>x*x*(3-2*x);
  // Tall as drawn, at the top. What is not here and blocks the way counts as a wall.
  const TALL={'~':0,o:1.5,n:.9,f:1.2,H:4.5,'#':4,b:4,F:.8};
  let cast=null, k=0, opening='', hold=0, pair=null, box=null, touch=null, patience=0;

  // Anything uncertain puts the hero back where the world has them.
  const calm=h=>!hidePlace(h) && !game.down && h.hp>0 && !document.hidden && $('network').hidden &&
    WorldLink.age()<1 && !foeClose();
  const letter=(g,x,z)=>{
    const u=Math.floor(x/CELL),v=Math.floor(z/CELL);
    return solidCell(g,u,v)?g.area==='maa'?Land.tile(u,v):letterAt(g.area,u,v):null;
  };
  const free=(g,x,z)=>[[-.45,-.3],[.45,-.3],[-.45,.3],[.45,.3]].every(([a,b])=>letter(g,x+a,z+b)===null);
  // From the knees and the head towards the view: walls hide, crowns only fade.
  function hidden(g,x,z,slope) {
    let worst=0;
    for(const y of [.5,1.9]) for(let s=.6;y+s*Math.tan(slope)<4.6;s+=.4) {
      const l=letter(g,x,z+s);
      if(l!==null && (TALL[l]??3)>y+s*Math.tan(slope)) worst=Math.max(worst,'#b'.includes(l)?2:9);
    }
    return worst;
  }
  // The anvil stands higher than a belt and seems to grow from the head in front of it.
  function behind(g,x,z) {
    if(Land.here(g)!=='kyla') return 0;
    const [u,v]=g.area==='maa'?Land.origins.kyla:[0,0];
    const forge=AREAS.kyla.houses.find(o=>o.id==='paja');
    const a=(forge.x+1.5+u)*CELL+2.45-x, b=z-((forge.z+1.5+v)*CELL+3.32);
    return Math.abs(a)<.95 && b>-.7 && b<3?6:0;
  }
  // Where the hero is on the way to the talk: round the other one, never through.
  function round(c,h,part) {
    const x=c.fx+(c.x-c.fx)*part, z=c.fz+(c.z-c.fz)*part;
    const from=Math.atan2(h.z-c.fz,h.x-c.fx), r=Math.hypot(h.x-c.fx,h.z-c.fz), full=Math.hypot(c.hx-c.x,c.hz-c.z);
    let turn=Math.atan2(c.hz-c.z,c.hx-c.x)-from;
    turn-=2*Math.PI*Math.round(turn/(2*Math.PI));
    if(turn*c.way<0) turn+=2*Math.PI*c.way;
    // Whoever stands too close steps back first.
    const a=from+turn*part, d=r+(full-r)*(full>r?Math.min(1,2*part):part);
    return {x:x+d*Math.cos(a),z:z+d*Math.sin(a),turn:Math.abs(turn)};
  }
  function arrange(g,h,people,id) {
    const spot=Deal.open?Deal.spot:spotNear(g,h);
    if(!spot || spot.id!==id) return null;
    const x=spot.x*CELL,z=spot.z*CELL;
    const near=(f,a,b)=>Math.hypot(f.x-a,f.z-b);
    const actor=people.find(f=>f.visible && near(f.position,x,z)<.8);
    const came=h.x<x?-1:1;
    // Nobody to stand beside, or no room: the hero stays and only the view moves.
    let best={cost:actor?20:1e9,x,z,hx:h.x,hz:h.z};
    best.slope=SLOPES.find(slope=>hidden(g,h.x,h.z,slope)<9 && hidden(g,x,z,slope)<9)??SLOPES[2];
    const gap=id==='ilpo' || id==='paja'?1.65:GAP;
    if(actor) for(const way of [1,-1]) for(const side of [came,-came]) for(const dx of [0,-.5,.5,-1,1]) for(const dz of [0,.5,1]) {
      const at={x:x+dx,z:z+dz,hx:x+dx+side*gap,hz:z+dz+.1,fx:actor.position.x,fz:actor.position.z,way};
      const path=[.2,.4,.6,.8,1].map(k=>round(at,h,k));
      if(!path.every(p=>free(g,p.x,p.z)) || (dx || dz) && !free(g,at.x,at.z)) continue;
      const others=[...people.filter(f=>f.visible && f!==actor).map(f=>f.position),...g.others||[]];
      const crowd=others.some(f=>path.some(p=>near(f,p.x,p.z)<.9) || near(f,at.x,at.z)<.9)?4:0;
      const still=Math.abs(dx)+.6*dz+(side===came?0:.4)+.4*Math.max(0,path[0].turn-1.6)+crowd+behind(g,at.x,at.z)+behind(g,at.hx,at.hz);
      SLOPES.forEach((slope,i)=>{
        const cost=still+1.5*i+hidden(g,at.x,at.z,slope)+hidden(g,at.hx,at.hz,slope);
        if(cost<best.cost) best={...at,cost,slope};
      });
    }
    // Lyyli's first line is about the smithy, so its dark front shows behind the two.
    return {...best,id,actor,side:best.hx<best.x?-1:1,wide:id==='lyyli' && (g.chapter||1)===1 && !g.q};
  }

  // Every text of this talk. The opening and Lyyli's first talk are one scene.
  const script=()=>[...opening || cast?.wide?[[AREAS.kyla.name,INTRO[0]]]:[],
    ...(!opening?lines:game.early?[]:talk('lyyli',game)).map(([who,words])=>[NAMES[who]??who,words])];
  // The tallest of them, laid out in the real box and put back before anything is drawn.
  function tallest(texts) {
    const who=$('who'), words=$('words'), now=[who.textContent,words.textContent];
    const tops=texts.map(([a,b])=>{ who.textContent=a; words.textContent=b; return $('speech').getBoundingClientRect().top; });
    [who.textContent,words.textContent]=now;
    return Math.min(...tops);
  }
  // The open part of the picture is what the words leave above them. It is the same for
  // the whole talk, so the picture stands still when one line is longer than the next.
  function open() {
    const size=W+'x'+H, talking=mode==='talk' || !!opening;
    // After the last line the view starts back from where the words had it.
    if(mode!=='play' || opening || box?.size!==size) {
      const texts=talking?script():[], key=[talking || mode,size,...texts.flat()].join();
      if(box?.key!==key && !(talking && $('speech').hidden && box?.size===size)) {
        const top=talking?tallest(texts):mode==='card'?$('cardText').getBoundingClientRect().top:0;
        box={key:top>0?key:null,size,mid:((LAND?10:SAFE.t+50)+(top>0?top:H*.72))/2};
      }
    }
    return 1-2*box.mid/H;
  }
  // Puts one point in the middle of the open part, seen from the usual south side.
  function view(fov,x,y,z,far,slope) {
    const ray=slope-Math.atan(open()*Math.tan(fov*Math.PI/360));
    const eye=[x,y+far*Math.sin(ray),z+far*Math.cos(ray)];
    return {eye,look:[x,0,eye[2]-eye[1]/Math.tan(slope)]};
  }
  // The closing text: the smithy at night, Onni's cabin by the shore, Lyyli.
  const shots=()=>[[5.6,1.6,5.6,LAND?14:19],LAND?[15,0,10.2,17]:[15,0,12.3,33],[5.4,.8,11.4,8.5]];

  function speech(dt) {
    if(mode!=='talk' || $('speech').hidden || !cast) { pair=null; return; }
    const line=lines[lineAt], speaker=!line || !line[0] || line[1].startsWith('(')?'':line[0];
    if(pair?.id!==cast.id || pair.line!==lineAt) pair={id:cast.id,line:lineAt,speaker,beat:0};
    pair.beat+=dt;
  }
  const walks=()=>!!stick && Math.hypot(stick.x-stick.x0,stick.y-stick.y0)>.18*STICK;
  // The words are laid out unseen while the world answers, so that the picture
  // already stands where it will be when they show.
  function begin() {
    opening='waiting'; patience=3; hold=0; cast=null; k=0;
    $('who').textContent=AREAS.kyla.name; $('words').textContent=INTRO[0];
    $('routes').hidden=true; $('speech').hidden=false;
    $('talk').classList.add('opening','early'); $('talk').hidden=false;
  }
  function leave() {
    if(opening && mode!=='talk') $('talk').hidden=true;
    $('talk').classList.remove('opening','early');
    opening=''; touch=null;
  }
  // A new hero first reads what happened. Walking leaves it at once, a tap goes on.
  function introduce(g,h,people,dt) {
    if(opening==='waiting') {
      const early=mode==='play' && (!WorldLink.ready || !stick && !calm(h) && (patience-=dt)>0);
      if(!early && (mode!=='play' || !calm(h) || g.chapter!==1 || g.q || stick)) return leave();
      // The world's answer may move the village on the map.
      if(!early || cast?.area!==g.area) cast=arrange(g,h,people,'lyyli');
      if(cast) { cast.area=g.area; k=1; }
      if(early) return;
      if(!cast) return leave();
      opening='shown'; $('talk').classList.remove('early');
    }
    Arrival.known();
    if(mode!=='play' || !calm(h) || walks()) leave();
  }
  // While the buttons rest, true keeps a touch from the hidden ones: whoever taps
  // fast through a talk taps once more after its last line.
  function press(e) {
    if(opening==='shown') touch={id:e.pointerId,x:e.clientX,y:e.clientY};
    return !!opening || hold>0;
  }
  // A tap goes on. A drag, or a touch that something cut off, does not.
  function release(e) {
    const from=touch?.id===e.pointerId && touch;
    if(from) touch=null;
    return !!from && e.type==='pointerup' && Math.hypot(e.clientX-from.x,e.clientY-from.y)<12;
  }
  function tapped() {
    if(opening!=='shown') return;
    leave(); Satchel.introduced();
    if(!game.early) return startTalk('lyyli');
    // Lyyli points at the smithy while the hero already walks.
    tell(talk('lyyli',game)[0][1],3,()=>game.q===Q.HERAA && !game.sword);
  }

  function frame(g,h,dt,people,fov) {
    if(opening) introduce(g,h,people,dt);
    const safe=calm(h) || opening==='waiting' && !game.down && !foeClose(), shot=IlpoScene.shot;
    if(!safe) { cast=pair=null; k=hold=0; }
    if(walks()) hold=0;
    hold=mode==='play'?Math.max(0,hold-dt):0;
    if(safe && mode==='talk' && cast?.id!==talkTo) { cast=arrange(g,h,people,talkTo); k=0; }
    speech(dt);
    const wanted=!!cast && (mode==='talk' || !!opening || hold>0 || shot>=0);
    k=clamp(k+(wanted?dt/.4:-dt/.3),0,1);
    if(!k && !wanted) cast=null;
    if(safe && shot>=0 && shot<3) {
      const [x,y,z,far]=shots()[shot],[u,v]=g.area==='maa'?Land.origins.kyla:[0,0];
      return {k:0,part:1,empty:shot<2,alone:shot===2,...view(fov,(x+u)*CELL,y,(z+v)*CELL,far,SLOPES[0])};
    }
    if(!cast || !k) return null;
    // The way back starts from the last line's own view.
    if(mode==='talk') cast.lift=IlpoScene.inspecting;
    const part=ease(k), seen=cast.lift?view(fov,h.x,1.75,h.z,LAND?6:7,SLOPES[1]):
      cast.wide?view(fov,cast.x+(LAND?1.2:.35),LAND?1.6:1.3,cast.z-2,17,(LAND?27:30)*Math.PI/180):
      view(fov,(cast.x+cast.hx)/2,.95,(cast.z+cast.hz)/2,LAND?8:11,cast.slope);
    return {...cast,...seen,k,part,...(cast.fx===undefined?{x:h.x,z:h.z}:(({x,z})=>({x,z}))(round(cast,h,part))),ox:cast.x,oz:cast.z};
  }
  return {frame,begin,press,release,tapped,finished(){hold=HOLD;},settled(){hold=0;},
    get pair(){return pair;},get cast(){return cast;},get opening(){return opening;},
    // While true the play buttons rest. Walking or danger brings them back.
    get quiet(){return !!opening || hold>0;}};
})();
