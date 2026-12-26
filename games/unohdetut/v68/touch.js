'use strict';
// When a hit is seen. The blade's sweep and the shot's flight on this phone
// show the touch at once; the world's word adds the number and the sound.
// Looks only: nothing here reaches the world, and a wrong guess just burns out.
const Touch = (() => {
  // One entry for each enemy and swing: 'seen' was a guess, 'told' came from the world.
  const marks=new Map();
  let last=null;
  const key=(life,cue)=>life+'|'+cue;
  function mark(life,cue,state) {
    marks.set(key(life,cue),{life,cue,state,at:game.t});
    if(marks.size>96) marks.delete(marks.keys().next().value);
  }
  // Some enemies decide themselves which blows count. The world tells about those.
  const plain=f=>f.life!=null && f.hp>0 && f.awake && !['stamp','mill'].includes(KIND[f.kind].ai) && !['nielu','salpa'].includes(f.kind);
  function show(h,f,cue,charged,own) {
    if(cue==null || marks.has(key(f.life,cue)) || !WorldLink.live() || h.hp<=0 || game.down) return;
    mark(f.life,cue,'seen');
    const k=KIND[f.kind],dazed=f.st==='stun' && f.t>WorldLink.silence()+.1,bark=!!k.boss && !k.exposed && !dazed;
    const damage=(own ?? h.attack.damage*Saga.multiplier(h.attack.kind,charged))*(bark?.12:!dazed?1:k.boss?1.8:1.5);
    G3D.touch(f.x,f.z,damage,bark,{life:f.life,cue});
  }
  // tip: the end of the drawn sword this picture. The blow reaches as far as the
  // world's rule says, a little past the drawn blade.
  function blade(g,h,tip) {
    const c=h.attack,age=HERO.hit-h.swing;
    if(!c || c.kind>=2 || h.swing<=0 || h.dodge>0 || age<.05) { last=null; return; }
    // The first picture of a strike sweeps from where the cut begins, and its end closes the
    // rule's whole width: a slow phone sees only two or three places of a fast blade.
    const side=(h.combo===1?-1:1)*1.3, third=h.combo===2;
    // The third comes from above and lands on all of it at once.
    if(third && age<.1) return;
    const a=third || age>=.15?h.a-side:Math.atan2(tip.x-h.x,tip.z-h.z);
    if(last?.id!==h.swingId) last={id:h.swingId,a:h.a+side};
    const turn=last && last.id===h.swingId?Math.atan2(Math.sin(a-last.a),Math.cos(a-last.a)):0;
    // A jump in the pose is not a sweep.
    const from=Math.abs(turn)>2.7?a:a-turn, steps=Math.max(1,Math.ceil(Math.abs(turn)/.12));
    last={id:h.swingId,a};
    for(const f of g.foes) {
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz),r=KIND[f.kind].r;
      if(!plain(f) || !Land.permits(g,f) || !meleeContact(h,f,c.reach,third && c.fx===1,d)) continue;
      const width=d<=r?Math.PI:Math.asin(r/d),to=Math.atan2(dx,dz);
      for(let i=1;i<=steps;i++) {
        const off=from+(a-from)*i/steps-to;
        if(Math.abs(Math.atan2(Math.sin(off),Math.cos(off)))<=width) { show(h,f,h.swingId,third); break; }
      }
    }
  }
  // Arrows, staff shots and the fire word alike.
  function shot(f,s) {
    // Aim uses the world's last positions. The spark belongs on the drawn animal.
    const drawn=game.foes.find(o=>o.life===f.life);
    if(drawn && plain(drawn) && (s.type!==2 || game.heroes[0].attack)) show(game.heroes[0],drawn,s.cue,s.full,s.type===2?undefined:s.dmg);
  }
  // Has this blow been shown already? Phone and world may count a held button's
  // repeats differently, so a waiting guess of the same press also answers.
  function told(impact) {
    const {life,cue}=impact||{};
    if(life==null || cue==null) return false;
    const press=String(cue).split('.')[0];
    const old=marks.get(key(life,cue)) ||
      [...marks.values()].find(m=>m.state==='seen' && m.life===life && String(m.cue).split('.')[0]===press && game.t-m.at<.5);
    if(old) old.state='told';
    mark(life,cue,'told');
    return !!old;
  }
  // A friend's sword sends no word to this phone, but the enemy's health does.
  function unseen(before,s) {
    const out=[];
    for(const f of s.foes) {
      const was=before.find(o=>o.life===f.life);
      if(!was || f.life==null || ['stamp','mill'].includes(KIND[f.kind]?.ai)) continue;
      let lost=was.hp-f.hp;
      for(const [kind,,,damage,,impact] of s.fx) if(kind==='hit' && impact?.life===f.life) lost-=damage;
      if(lost>=1) out.push(['hit',f.x,f.z,lost,!!KIND[f.kind].boss && !KIND[f.kind].exposed && f.st!=='stun',{life:f.life,remote:true}]);
    }
    return out;
  }
  return {blade,shot,told,unseen,reset() { marks.clear(); last=null; }};
})();
