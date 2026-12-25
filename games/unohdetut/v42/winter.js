'use strict';
// Local scenery and costume pieces. All distances are in the same metres as the map.
function WinterWood(T, scene, GEO, join, solid, box, cone, rod, peb, hash, ease, burst, DECOR, layer) {
  const white='#eaf4ff', blue='#b6cee6';
  function spruce(dark,light,loaded) {
    const parts=[[rod,'#603f32',0,.52,0,.19,1.15,.19]];
    for(let i=0;i<4;i++) {
      const w=1.12-.205*i, y=1.28+i*.74;
      parts.push([cone,i%2?light:dark,0,y,0,w,1.68,w,0,i*.73]);
      if(i===3 || loaded && i!==2 || !loaded && i===2)
        parts.push([cone,i===3?white:blue,.046,y+.23,-.04,w*.83,1.29,w*.82,0,i*.73,.08]);
      if(i<3) {
        const a=i*2.4, x=w*.66*Math.cos(a), z=w*.66*Math.sin(a);
        parts.push([peb,white,x,y-.41,z,w*.45,.16,w*.38,.12,a,-.12]);
      }
    }
    return join(parts);
  }
  GEO.fir=spruce('#103f42','#1c5a51',true);
  GEO.pine=spruce('#184b50','#2c6e67',false);
  // Keep the elk's impact meshes independent from the taller forest.
  function crown(dark,light) {
    const parts=[[rod,'#5b3928',0,.59,0,.15,1.18,.15]];
    for(let i=0;i<4;i++) {
      const w=1.09-.22*i,y=1.75+i*.85,a=i*.81;
      parts.push([cone,i%2?light:dark,0,y,0,w,2.1,w,0,a]);
      if(i!==2)
        parts.push([cone,i===3?white:blue,.038,y+.31,-.025,w*.88,1.65,w*.86,0,a,.06]);
    }
    return join(parts);
  }
  GEO.spruce=crown('#0c4141','#226858');
  GEO.windfall=join([
    [rod,'#583b33',0,.28,.32,.32,2.24,.32,0,0,1.57],
    [rod,'#ce9965',1.13,.28,.32,.25,.036,.25,0,0,1.57],
    [peb,white,-.16,.54,.32,1.04,.18,.31],
    [rod,'#553b31',-.52,.46,-.46,.42,.98,.42],
    [rod,'#d19762',-.52,.96,-.46,.38,.06,.38],
    [peb,white,-.62,1,-.52,.38,.13,.36],
    [peb,blue,.44,.03,-.39,.8,.39,.69]
  ]);
  GEO.bank=join([[peb,'#d9e7fa',0,0,0,1.4,.31,.74],[peb,white,-.46,.09,0,.92,.25,.64]]);
  function trees(spots,cx,cz,open,r,r2,elk) {
    const x=mid(cx), z=mid(cz);
    // Keep the silhouette over the blocked cell where there is room to walk
    // directly behind it. The elk's isolated targets are always spruces.
    const front=open(cx,cz-1) || open(cx-1,cz-1) || open(cx+1,cz-1);
    const edge=front || open(cx-1,cz) || open(cx+1,cz) || open(cx,cz+1);
    if(!elk && (r>=.06 || !edge || Land.planted(cx,cz))) {
      (spots.spruce??=[]).push([x,z,.83+.27*r2,r2*6,1.02+.42*r]);
      return;
    }
    if(!elk) {
      (spots.windfall??=[]).push([x,z,1,Math.floor(r2*4)*Math.PI/2]);
      return;
    }
    const width=edge?.72+.33*r2:1+.45*r2;
    const height=front?.45+.16*r:edge?.79+.47*r:1.04+.62*r;
    (spots[r>.53?'fir':'pine']??=[]).push([x,z,width,r2*6,height]);
  }

  // The gaps between solid trees can span several phone screens. A high
  // snow-laden branch reaches in from outside the view, never a fake trunk.
  // Both coordinates come from the map, even on long sideways walks.
  const twigs=[[rod,'#463635',-.37,0,0,.059,2.38,.059,0,0,1.51]];
  for(let i=0;i<6;i++) for(const side of [-1,1]) {
    const x=-1.24+i*.41, w=(1.16-i*.138)*(.86+.24*hash(i,side));
    // Flattened sprays, pointed ends beyond a broken ridge of snow.
    const a=side*(.6+.06*i);
    twigs.push([cone,i%2?'#11423c':'#226350',x+.19,-.09,side*w*.52,
        .31,1.52*w,.17,1.75*side,0,-a*side],
      [peb,i%2?white:blue,x+.04,.07,side*w*.38,.24,.14,w*.58,-side*.21,a]);
  }
  // Draw before translucent warning lanes without writing depth over them.
  const needles=solid.clone();
  needles.transparent=true;
  needles.depthWrite=false;
  const boughs=new T.InstancedMesh(join(twigs).translate(.6,0,0),needles,80);
  boughs.renderOrder=-1;
  boughs.frustumCulled=false;
  scene.add(boughs);
  const matrix=new T.Matrix4(), scale=new T.Vector3();
  // Dappled light stays on the snow even on phones without shadow maps.
  // Bake one soft silhouette, then stamp it on the forest floor in world space.
  const canvas=document.createElement('canvas');
  canvas.width=128; canvas.height=256;
  const ink=canvas.getContext('2d');
  ink.fillStyle='#283957';
  ink.filter='blur(3px)';
  ink.beginPath();
  ink.moveTo(64,7);
  for(const side of [1,-1]) {
    for(let i=0;i<12;i++) {
      const row=side===1?i:11-i;
      const w=10+row*4.2, y=18+row*17;
      const points=[[.28,-13],[1,17],[.37,9]];
      for(const [x,z] of side===1?points:points.reverse())
        ink.lineTo(64+side*x*w,y+z);
    }
    if(side===1) { ink.lineTo(69,246); ink.lineTo(59,246); }
  }
  ink.closePath(); ink.fill();
  const shade=layer(new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,opacity:.31,depthWrite:false}),64),1);
  scene.add(shade);
  shade.frustumCulled=false;
  let patch;
  function snowLight(g,h) {
    shade.visible=Land.here(g)==='metsa';
    if(!shade.visible) return;
    const key=Math.floor(h.x/7)+':'+Math.floor(h.z/7);
    if(patch===key) return;
    patch=key;
    shade.count=0;
    for(let i=Math.floor(h.x/7)-3;i<=Math.floor(h.x/7)+3;i++)
      for(let j=Math.floor(h.z/7)-3;j<=Math.floor(h.z/7)+3;j++) {
        const r=hash(i+8,j-5);
        if(r<.28) continue;
        const x=i*7+hash(j,i)*4,z=j*7+3*r;
        if(Land.region(Math.floor(x/CELL),Math.floor(z/CELL))!=='metsa') continue;
        matrix.makeRotationY(-.92+.19*r).scale(scale.set(3.2+r*2,1,6+r*4));
        matrix.setPosition(x,.012,z);
        shade.setMatrixAt(shade.count++,matrix);
      }
    shade.instanceMatrix.needsUpdate=true;
  }
  // Three normally culls a whole band by its bounding sphere. In portrait
  // a 30 m wide strip often passes that test even when every prop is outside.
  // Include shadow casters until real shadows turn off. The bands are static
  // in world coordinates apart from the elk shake (allow for its full bend).
  const view=new T.Frustum(), vp=new T.Matrix4();
  function clip(cam,chunks) {
    view.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),
      cam.coordinateSystem,cam.reversedDepth);
    for(const {place} of chunks.values()) for(const o of place.children) {
      if(!o.userData.band) continue;
      if(!o.boundingBox) {
        o.computeBoundingBox();
        if(o.geometry===GEO.fir || o.geometry===GEO.pine) o.boundingBox.expandByScalar(1.2);
      }
      o.visible=view.intersectsBox(o.boundingBox);
    }
  }
  let visibility=1, generation;
  const v=new T.Vector3();
  // Compare projected trunk-to-tip segments with the actors and the
  // full footprint of an attack, including the first frame of wind-up.
  let cut=0;
  function clearView(g,chunks,cam,h) {
    cut=0;
    const boxes=[];
    function protect(x,z,r,height) {
      v.set(x,0,z).project(cam);
      const left=v.x,bottom=v.y;
      v.set(x,height,z).project(cam);
      const top=v.y,right=v.x;
      v.set(x+r,height,z).project(cam);
      const pad=Math.abs(v.x-right);
      const vertical=pad*cam.aspect;
      boxes.push([Math.min(left,right)-pad,Math.max(left,right)+pad,bottom-vertical,top+vertical,z,r]);
    }
    protect(h.x,h.z,.62,2.25);
    for(const o of g.others||[]) protect(o.x,o.z,.62,2.25);
    for(const f of g.foes) {
      if(f.hp<=0 || Math.abs(f.z-h.z)>25) continue;
      protect(f.x,f.z,KIND[f.kind].r+.25,2.25);
      if(f.st!=='wind') continue;
      if(f.kind==='kanto') protect(f.x,f.z,SLAM+.5,.1);
      if(f.kind==='susi') for(let i=0;i<=4;i++) protect(f.x+i*f.dx,f.z+i*f.dz,1,.1);
    }
    for(const {place} of chunks.values()) for(const o of place.children) {
      const part=o.userData.crowns;
      if(!part || !o.visible) continue;
      const data=o.instanceMatrix.array;
      for(let i=0;i<part.length;i++) {
        const [x,z,width,,height]=part[i];
        if(Math.abs(x-h.x)>32 || Math.abs(z-h.z)>24) continue;
        v.set(x,0,z).project(cam);
        const base=v.y,bx=v.x;
        v.set(x,5.4*height,z).project(cam);
        const top=v.y,tx=v.x;
        v.set(x+1.12*width,5.4*height,z).project(cam);
        const pad=Math.abs(v.x-tx);
        let amount=1;
        const tip=top+pad*cam.aspect*.22;
        for(const [l,r,t,b,az,radius] of boxes) {
          if(z+width<az-radius || b<base-pad*cam.aspect || t>tip) continue;
          const gap=Math.max(l-Math.max(tx,bx),Math.min(tx,bx)-r);
          if(gap>=pad) continue;
          // A branch below the sightline can stay. Perspective makes
          // this linear fraction of projected height conservative.
          const below=(t-base-pad*cam.aspect*.58)/Math.max(.001,tip-base);
          amount=Math.min(amount,Math.max(below,ease((gap-pad*.78)/(.22*pad))));
        }
        if(amount<1) cut++;
        const y=Math.fround(height*Math.max(.008,amount));
        if(data[i*16+5]!==y) { data[i*16+5]=y; o.instanceMatrix.needsUpdate=true; }
      }
    }
  }
  function frame(g,aim,cam,h,dt,chunks) {
    clearView(g,chunks,cam,h);
    snowLight(g,h);
    boughs.count=0;
    boughs.visible=false;
    if(Land.here(g)!=='metsa') { generation=undefined; return; }
    const actors=[h,...(g.others||[])];
    let danger=false;
    for(const f of g.foes) {
      if(f.hp<=0) continue;
      actors.push(f);
      if(!f.awake || !(f.st==='wind' || f.st==='act' || KIND[f.kind].boss)) continue;
      if(f.kind==='susi') for(let i=1;i<=4;i++) actors.push({x:f.x+i*f.dx,z:f.z+i*f.dz});
      v.set(f.x,1,f.z).project(cam);
      if(Math.abs(v.x)<1.2 && Math.abs(v.y)<1.2) danger=true;
    }
    if(generation!==g.generation) visibility=danger?0:1;
    else visibility=clamp(visibility+(danger?-dt/.12:dt/.5),0,1);
    generation=g.generation;
    if(!visibility) return;
    const y=4;
    for(let i=Math.floor(aim.z/4)-4;i<=Math.floor(aim.z/4)+3;i++) for(const side of [-1,1]) {
      const z=i*4+hash(i,side)*1.6+side;
      const p=v.set(aim.x+1,y,z).project(cam);
      if(Math.abs(p.y)>1.3) continue;
      const width=1/p.x, row=p.y;
      // Only scan the narrow strip at each screen edge. Five columns
      // per side cover the largest branch and its fade into the scene.
      const edge=aim.x+side*width;
      for(let j=Math.floor(edge/2)-2;j<=Math.floor(edge/2)+2;j++) {
        const r=hash(i+side*.3,j), x=j*2+r*.85;
        if(Land.region(Math.floor(x/CELL),Math.floor(z/CELL))!=='metsa') continue;
        const offset=side*(x-edge);
        if(offset<=0 || offset>=3) continue;
        // Withdraw at the edges near any player or enemy. Depth varies with
        // the camera zoom, so compare in screen space, including tall heads.
        let clear=1;
        for(const a of actors) {
          if(Math.abs(a.z-z)>9) continue;
          v.set(a.x,1,a.z).project(cam);
          const across=Math.max(ease((.55-side*v.x)*6),ease((side*v.x-1.25)*4));
          const along=ease((Math.abs(v.y-row)-.55)*5);
          clear=Math.min(clear,Math.max(across,along));
        }
        if(!clear) continue;
        const size=Math.min(.76+.78*r,width*.25)*clear*ease(visibility)*ease(offset/.65);
        matrix.makeRotationY((side>0?Math.PI:0)+1.86*(r-.5));
        matrix.scale(scale.setScalar(size));
        matrix.setPosition(x,y,z);
        boughs.setMatrixAt(boughs.count++,matrix);
      }
    }
    boughs.visible=boughs.count>0;
    boughs.instanceMatrix.needsUpdate=true;
  }

  // Use the very same blocked step as the aiming mark. Restore the instance
  // before the next draw, even when the fight has ended or the map changed.
  let recoil=null, shake=null, struck=null;
  function impact(g,chunks) {
    if(recoil) {
      recoil.mesh.setMatrixAt(recoil.i,recoil.base);
      recoil.mesh.instanceMatrix.needsUpdate=true;
      recoil=null;
    }
    shake=null;
    const elk=g.foes.find(f=>f.kind==='hirvi' && f.st==='stun' && f.t>1.92);
    if(!elk) { struck=null; return; }
    const tree=elkPath(g,elk).tree;
    if(!tree) return;
    const {x,z}=tree;
    const place=chunks.get(g.area==='maa'?Land.block(Math.floor(x/CELL),Math.floor(z/CELL)):g.area)?.place;
    if(!place) return;
    for(const mesh of place.children) {
      if(mesh.geometry!==GEO.fir && mesh.geometry!==GEO.pine) continue;
      for(let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,matrix);
        if(matrix.elements[12]!==x || matrix.elements[14]!==z) continue;
        const t=2.4-elk.t;
        if(!struck) burst(x,1.55,z,22,white,2.1);
        struck=true;
        shake=[x,z];
        recoil={mesh,i,base:matrix.clone()};
        const bend=.26*Math.sin(32*t+.8)*Math.exp(-6*t);
        matrix.elements[4]+=elk.dx*bend;
        matrix.elements[6]+=elk.dz*bend;
        mesh.setMatrixAt(i,matrix);
        mesh.instanceMatrix.needsUpdate=true;
        return;
      }
    }
  }

  function glance(f,body,crash) {
    // At a glancing blow the shoulder, not the centre of the animal,
    // clips the tile. Turn into that contact before recoiling.
    if(!shake || !crash) { body.rotation.y=0; return; }
    const a=Math.atan2(shake[0]-f.x,shake[1]-f.z)-f.a;
    body.rotation.y=clamp(Math.atan2(Math.sin(a),Math.cos(a)),-.8,.8)*ease((2.4-f.t)/.1)*crash;
  }

  const wool='#ce281a';
  const scarf=join([[box,wool,0,0,-.08,.12,.046,.17],
    [box,wool,0,0,-.235,.12,.046,.16],
    [box,'#ffc554',0,0,-.33,.12,.046,.045],
    [box,wool,0,0,-.395,.12,.046,.09]]);
  const collar=join([[peb,'#2873cc',0,1.31,0,.37,.18,.23],
    [rod,'#1656ac',0,.86,0,.33,.2,.215],[rod,'#733922',0,.99,0,.29,.076,.195],
    [box,'#ffd582',0,1,.2,.092,.084,.03]]);
  const trousers=new T.MeshStandardMaterial({color:'#233456'});
  const sleeve=new T.SphereGeometry(1,8,6);
  function dress(f) {
    const j=f.userData.joints;
    if(!j || f.userData.outfit!=='haalari') return;
    j.head.position.y=1.65;
    j.head.scale.setScalar(.23);
    for(const side of ['L','R']) {
      const arm=j['arm'+side],elbow=j['elb'+side];
      arm.position.x*=1.14;
      arm.children[0].geometry=elbow.children[0].geometry=sleeve;
      arm.children[0].scale.set(.127,.218,.14);
      elbow.children[0].scale.set(.105,.18,.115);
      j['leg'+side].children[0].material=trousers;
      const sole=j['knee'+side].children[1];
      sole.scale.set(.215,.25,.295);
      sole.position.y=-.295;
    }
    j.body.add(new T.Mesh(collar,solid));
    f.scarf=new T.Mesh(scarf.clone(),solid);
    f.scarf.position.set(.13,1.41,-.205);
    j.body.add(f.scarf);
  }
  function flutter(f,t,run) {
    if(!f.scarf) return;
    f.scarf.position.z=f.coat.visible?-.36:-.205;
    f.scarf.rotation.set(-1.19+run*(.74+.12*Math.sin(15*t)),-.34+.23*run*Math.sin(9*t),.1,'YXZ');
    // Delay the wave towards the tassel. Adjacent ends share the bend.
    const src=scarf.attributes.position,dst=f.scarf.geometry.attributes.position;
    for(let i=0;i<src.count;i++) {
      const d=-src.getZ(i);
      dst.setY(i,src.getY(i)+d*(.09+.18*run)*Math.sin(t*12-d*9));
    }
    dst.needsUpdate=true;
  }
  function limp(u,t) {
    if(u.fall.kind!=='susi') return;
    const sag=ease(t/.24);
    u.body.rotation.x+=(-.31-u.body.rotation.x)*sag;
    u.body.position.y=-.14*sag;
    u.legs.forEach((leg,i)=>{
      const drop=ease((t-.023*i)/.21);
      leg.rotation.x+=((i<2?-.83:.55)-leg.rotation.x)*drop;
      leg.rotation.z+=((i%2?.28:-.46)-leg.rotation.z)*drop;
    });
  }
  function decorate(spots,id,block,x0,z0,nx,nz) {
    // Small things on open ground, only to look at: grass through the snow, stones, twigs, lumps of snow.
    for (let cz = z0; cz < z0+nz; cz++) for (let cx = x0; cx < x0+nx; cx++) {
      const l = letterAt(id, cx, cz); if (!'.wskB,'.includes(l)) continue;
      if(block && (Land.region(cx,cz)==='3:maki' || Land.chapter(Land.region(cx,cz))>=4)) continue;
      const zone=block?Land.region(cx,cz):id;
      if(zone==='metsa' || zone==='korpi') {
        const r=hash(cx,cz), a=hash(cz,cx+3);
        if(l===',' && r>.39) {
          const along=letterAt(id,cx,cz-1)===',' || letterAt(id,cx,cz+1)===',';
          (spots.prints??=[]).push([mid(cx),mid(cz),.85,(along?0:Math.PI/2)+.32*(r-.5)]);
        } else if(l==='.' && r>.34) {
          const k=r>.82?'bank':r>.72?'twig':r>.54?'rose':'straw';
          (spots[k]??=[]).push([mid(cx)+(a-.5)*1.5,mid(cz)+Math.sin(cx+cz)*.6,.65+a*.47,r*6]);
        }
        continue;
      }
      if(block && !block.missing && cx>=-3 && cx<=16 && cz>=-16 && cz<=13) {
        const r=hash(cx,cz);
        if(l===',' && r>.28) {
          const along=letterAt(id,cx,cz-1)===',' || letterAt(id,cx,cz+1)===',';
          (spots.prints??=[]).push([mid(cx),mid(cz),1,(along?0:Math.PI/2)+.32*(r-.5)]);
          continue;
        }
        if(l==='.' && r>.61) {
          const k=cz<-9 || cz>0?'rose':'straw';
          for(let j=0;j<2;j++) (spots[k]??=[]).push([mid(cx)+.76*(j-.5),mid(cz)+.48*Math.sin(j+cx),.71+hash(j,cz)*.6,r*j]);
          continue;
        }
      }
      for (let i = 0; i < (l === ',' ? 1 : 3); i++) {
        const r = hash(cx * 3 + i, cz * 5), r2 = hash(cz * 7 + i, cx * 2), k = l === ',' ? 'pebble' : DECOR[AREAS[id].theme||id][Math.floor(hash(cx + i * 11, cz + 3) * DECOR[AREAS[id].theme||id].length)];
        if (r2 < 0.25 || block && Land.chapter(Land.region(cx,cz))===3 && i>0) continue;
        (spots[k] = spots[k] || []).push([(cx + 0.1 + r * 0.8) * CELL, (cz + 0.1 + r2 * 0.8) * CELL, 0.7 + r * 0.6, r * 6]);
      }
    }
  }
  function packedSnow(x,z,wx,wz,n,a,tiles,stride,x0,z0) {
    // Sample a softly bent trail in world space, including across chunk edges.
    const u=x/CELL-.5+.13*Math.sin(.63*z)+.045*wx, v=z/CELL-.5+.12*Math.sin(.83*x)+.06*wz;
    const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
    const trail=(a,b)=>tiles[(b-z0+1)*stride+a-x0+1]===','?1:0;
    const cover=(trail(i,j)*(1-fx)+trail(i+1,j)*fx)*(1-fz)+
      (trail(i,j+1)*(1-fx)+trail(i+1,j+1)*fx)*fz;
    return 4*clamp((.76*cover+.24*a/4)*(1+.14*(n-.5)),0,1);
  }
  return {packedSnow,clip,decorate,trees,frame,impact,glance,dress,flutter,limp,info:f=>({cut,scarf:f.scarf?.rotation.x,branches:boughs.count,shake,visibility,
    anchors:Array.from({length:boughs.count},(_,i)=>{
      boughs.getMatrixAt(i,matrix);
      return [matrix.elements[12],matrix.elements[14]];
    })})};
}
