'use strict';
// Local rendering only. A friend's projectile also has mine set, but the
// server only echoes our own input cue to us.
function RankPictures(T,pool,join,box,cone,trail,cam) {
  const echo=pool(1,()=>new T.Mesh(trail.geometry,trail.material.clone()))[0];
  echo.frustumCulled=false;
  echo.material.vertexColors=false;
  echo.material.color.set('#42fff4');
  const streak=join([-1,1].map(side=>[cone,'#18eaff',side*.15,0,-1.16,.095,2.25,.095,-Math.PI/2]));
  const sparks=join([-1,1].flatMap(side=>[
    [cone,'#ff4407',side*.4,.12,-.38,.22,.85,.22,-.92,0,-side*.44],
    [cone,'#fff380',side*.4,.14,-.34,.12,.65,.12,-.92,0,-side*.44],
    [box,'#ff7014',side*.63,.5,-.83,.16,.16,.16,.7,.5,.5]
  ]));
  const shine=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const tracks=pool(8,()=>new T.Mesh(streak,shine));
  const embers=pool(12,()=>new T.Mesh(sparks,shine));
  const rim=pool(1,()=>new T.Mesh(new T.RingGeometry(.91,1,6),
    new T.MeshBasicMaterial({color:'#ff477b',transparent:true,depthWrite:false,toneMapped:false})))[0];
  let arrows=0,fires=0;
  function draw(h,shots) {
    const skills=h.path.skills;
    echo.visible=!!skills[0] && trail.visible;
    if(echo.visible) {
      echo.position.y=.32;
      echo.material.opacity=trail.material.opacity;
    }
    rim.visible=!!skills[9] && h.hurt>.26;
    if(rim.visible) {
      rim.position.set(h.x,1.05,h.z);
      rim.quaternion.copy(cam.quaternion);
      rim.scale.setScalar(1.05+(.6-h.hurt)*1.8);
      rim.material.opacity=Math.min(1,(h.hurt-.26)*5);
    }
    let a=0,f=0;
    function place(o,x,y,z,yaw) {
      o.visible=true;
      o.position.set(x,y,z);
      o.rotation.y=yaw;
    }
    if(skills[6] && trail.visible)
      place(embers[f++],h.x+1.35*Math.sin(h.a),1.25,h.z+1.35*Math.cos(h.a),h.a);
    for(const s of shots) {
      if(!s.mine || s.cue===undefined) continue;
      const yaw=Math.atan2(s.dx,s.dz);
      if(skills[3] && s.type===2 && a<tracks.length) place(tracks[a++],s.x,.95,s.z,yaw);
      if(skills[6] && f<embers.length) place(embers[f++],s.x,.95,s.z,yaw);
    }
    for(let i=a;i<arrows;i++) tracks[i].visible=false;
    for(let i=f;i<fires;i++) embers[i].visible=false;
    arrows=a; fires=f;
  }
  return {draw,info:()=>[echo.visible,arrows,fires,rim.visible]};
}
